import { createHmac, randomUUID, timingSafeEqual } from "crypto";
import { and, desc, eq, like, ne } from "drizzle-orm";
import { after } from "next/server";
import { getDb } from "@/db/client";
import { donations } from "@/db/schema";
import type {
  DonationFrequency,
  DonationMethod,
  DonationStatus,
} from "@/features/donations/schemas";
import { donationThanksEmail } from "@/features/email/branded";
import { sendAcknowledgementEmail } from "@/features/submissions/email";

export type DonationRecord = {
  id: string;
  reference: string;
  paystackEventId: string | null;
  amountMinor: number;
  currency: string;
  frequency: DonationFrequency;
  status: DonationStatus;
  method: DonationMethod;
  donorName: string | null;
  donorEmail: string | null;
  isAnonymous: boolean;
  channel: string | null;
  transferReference: string | null;
  donorNote: string | null;
  emailSentAt: string | null;
  emailLastError: string | null;
  paidAt: string | null;
  createdAt: string;
  updatedAt: string;
};

type MemoryStore = { items: DonationRecord[] };

const globalStore = globalThis as typeof globalThis & {
  __ggiDonations?: MemoryStore;
};

function store(): MemoryStore {
  if (!globalStore.__ggiDonations) {
    globalStore.__ggiDonations = { items: [] };
  }
  return globalStore.__ggiDonations;
}

function serialize(row: {
  id: string;
  reference: string;
  paystackEventId: string | null;
  amountMinor: number;
  currency: string;
  frequency: DonationFrequency;
  status: DonationStatus;
  method: DonationMethod;
  donorName: string | null;
  donorEmail: string | null;
  isAnonymous: boolean;
  channel: string | null;
  transferReference: string | null;
  donorNote: string | null;
  emailSentAt: Date | null;
  emailLastError: string | null;
  paidAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}): DonationRecord {
  return {
    id: row.id,
    reference: row.reference,
    paystackEventId: row.paystackEventId,
    amountMinor: row.amountMinor,
    currency: row.currency,
    frequency: row.frequency,
    status: row.status,
    method: row.method,
    donorName: row.donorName,
    donorEmail: row.donorEmail,
    isAnonymous: row.isAnonymous,
    channel: row.channel,
    transferReference: row.transferReference,
    donorNote: row.donorNote,
    emailSentAt: row.emailSentAt ? row.emailSentAt.toISOString() : null,
    emailLastError: row.emailLastError,
    paidAt: row.paidAt ? row.paidAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function paystackConfigured(): boolean {
  return Boolean(process.env.PAYSTACK_SECRET_KEY?.trim());
}

export { getSiteOrigin as siteOrigin } from "@/lib/seo/site-origin";

/**
 * Human-readable donation / receipt reference.
 * Examples: GGI-20261012-0007, GGI-MOMO-20261012-0003
 */
export async function createReference(
  kind: "paystack" | "direct" = "paystack",
): Promise<string> {
  const now = new Date();
  const yyyy = now.getUTCFullYear();
  const mm = String(now.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(now.getUTCDate()).padStart(2, "0");
  const datePart = `${yyyy}${mm}${dd}`;
  const label = kind === "direct" ? "GGI-MOMO" : "GGI";
  const dayPrefix = `${label}-${datePart}-`;

  const sequence = await nextDailyReferenceSequence(dayPrefix);
  return `${dayPrefix}${String(sequence).padStart(4, "0")}`;
}

async function nextDailyReferenceSequence(dayPrefix: string): Promise<number> {
  const db = getDb();
  if (!db) {
    const count = store().items.filter((item) =>
      item.reference.startsWith(dayPrefix),
    ).length;
    return count + 1;
  }

  const rows = await db
    .select({ reference: donations.reference })
    .from(donations)
    .where(like(donations.reference, `${dayPrefix}%`));
  let max = 0;
  for (const row of rows) {
    const tail = row.reference.slice(dayPrefix.length);
    const n = Number.parseInt(tail, 10);
    if (Number.isFinite(n) && n > max) max = n;
  }
  return max + 1;
}

export function organisationTransferDetails(): {
  bankName: string | null;
  accountName: string | null;
  accountNumber: string | null;
  mobileMoney: string | null;
  notes: string | null;
  configured: boolean;
} {
  const bankName = process.env.ORG_BANK_NAME?.trim() || null;
  const accountName = process.env.ORG_ACCOUNT_NAME?.trim() || null;
  const accountNumber = process.env.ORG_ACCOUNT_NUMBER?.trim() || null;
  const mobileMoney = process.env.ORG_MOBILE_MONEY?.trim() || null;
  const notes = process.env.ORG_TRANSFER_NOTES?.trim() || null;
  return {
    bankName,
    accountName,
    accountNumber,
    mobileMoney,
    notes,
    configured: Boolean(bankName || accountNumber || mobileMoney),
  };
}

export async function createDonation(input: {
  reference: string;
  amountMinor: number;
  frequency: DonationFrequency;
  donorName: string | null;
  donorEmail: string | null;
  isAnonymous: boolean;
  status?: DonationStatus;
  method?: DonationMethod;
  channel?: string | null;
  transferReference?: string | null;
  donorNote?: string | null;
}): Promise<DonationRecord> {
  const db = getDb();
  const now = new Date();
  const status = input.status ?? "pending";
  const method = input.method ?? "paystack";

  if (!db) {
    const record: DonationRecord = {
      id: randomUUID(),
      reference: input.reference,
      paystackEventId: null,
      amountMinor: input.amountMinor,
      currency: "GHS",
      frequency: input.frequency,
      status,
      method,
      donorName: input.donorName,
      donorEmail: input.donorEmail,
      isAnonymous: input.isAnonymous,
      channel: input.channel ?? null,
      transferReference: input.transferReference ?? null,
      donorNote: input.donorNote ?? null,
      emailSentAt: null,
      emailLastError: null,
      paidAt: status === "success" ? now.toISOString() : null,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };
    store().items.unshift(record);
    return record;
  }

  const [row] = await db
    .insert(donations)
    .values({
      reference: input.reference,
      amountMinor: input.amountMinor,
      frequency: input.frequency,
      donorName: input.donorName,
      donorEmail: input.donorEmail,
      isAnonymous: input.isAnonymous,
      status,
      method,
      channel: input.channel ?? null,
      transferReference: input.transferReference ?? null,
      donorNote: input.donorNote ?? null,
      paidAt: status === "success" ? now : null,
    })
    .returning();

  return serialize(row as never);
}

export async function findDonationByReference(
  reference: string,
): Promise<DonationRecord | null> {
  const db = getDb();
  if (!db) {
    return store().items.find((item) => item.reference === reference) ?? null;
  }
  const [row] = await db
    .select()
    .from(donations)
    .where(eq(donations.reference, reference))
    .limit(1);
  return row ? serialize(row as never) : null;
}

export async function findDonationById(
  id: string,
): Promise<DonationRecord | null> {
  const db = getDb();
  if (!db) {
    return store().items.find((item) => item.id === id) ?? null;
  }
  const [row] = await db
    .select()
    .from(donations)
    .where(eq(donations.id, id))
    .limit(1);
  return row ? serialize(row as never) : null;
}

export async function claimDonationSuccess(input: {
  reference: string;
  paystackEventId?: string | null;
  channel?: string | null;
  paidAt?: Date | null;
}): Promise<{ record: DonationRecord | null; transitioned: boolean }> {
  const db = getDb();
  const now = input.paidAt ?? new Date();

  if (!db) {
    const found = store().items.find(
      (item) => item.reference === input.reference,
    );
    if (!found) return { record: null, transitioned: false };
    if (found.status === "success") return { record: found, transitioned: false };
    found.status = "success";
    found.paystackEventId = input.paystackEventId ?? found.paystackEventId;
    found.channel = input.channel ?? found.channel;
    found.paidAt = now.toISOString();
    found.updatedAt = now.toISOString();
    return { record: found, transitioned: true };
  }

  const [row] = await db
    .update(donations)
    .set({
      status: "success",
      paystackEventId: input.paystackEventId ?? null,
      channel: input.channel ?? null,
      paidAt: now,
      updatedAt: now,
    })
    .where(
      and(
        eq(donations.reference, input.reference),
        ne(donations.status, "success"),
      ),
    )
    .returning();

  if (row) {
    return { record: serialize(row as never), transitioned: true };
  }

  const existing = await findDonationByReference(input.reference);
  return { record: existing, transitioned: false };
}

export async function markDonationSuccess(input: {
  reference: string;
  paystackEventId?: string | null;
  channel?: string | null;
  paidAt?: Date | null;
}): Promise<DonationRecord | null> {
  const { record } = await claimDonationSuccess(input);
  return record;
}

/** Mark a Paystack checkout as failed or abandoned (never overrides success). */
export async function markDonationOutcome(input: {
  reference: string;
  status: "failed" | "abandoned";
  channel?: string | null;
}): Promise<DonationRecord | null> {
  const db = getDb();
  const now = new Date();

  if (!db) {
    const found = store().items.find(
      (item) => item.reference === input.reference,
    );
    if (!found) return null;
    if (found.status === "success") return found;
    found.status = input.status;
    found.channel = input.channel ?? found.channel;
    found.updatedAt = now.toISOString();
    return found;
  }

  const existing = await findDonationByReference(input.reference);
  if (!existing) return null;
  if (existing.status === "success") return existing;

  const [row] = await db
    .update(donations)
    .set({
      status: input.status,
      channel: input.channel ?? existing.channel,
      updatedAt: now,
    })
    .where(eq(donations.reference, input.reference))
    .returning();

  return serialize(row as never);
}

export async function markDonationEmailResult(input: {
  id: string;
  sent: boolean;
  error?: string | null;
}): Promise<DonationRecord | null> {
  const db = getDb();
  const now = new Date();

  if (!db) {
    const found = store().items.find((item) => item.id === input.id);
    if (!found) return null;
    found.emailSentAt = input.sent ? now.toISOString() : found.emailSentAt;
    found.emailLastError = input.sent ? null : (input.error ?? "Email could not be sent.");
    found.updatedAt = now.toISOString();
    return found;
  }

  const [row] = await db
    .update(donations)
    .set({
      emailSentAt: input.sent ? now : null,
      emailLastError: input.sent
        ? null
        : (input.error ?? "Email could not be sent."),
      updatedAt: now,
    })
    .where(eq(donations.id, input.id))
    .returning();

  return row ? serialize(row as never) : null;
}

/** Soft-fail thank-you email — never rolls back payment status. */
export async function sendDonationThankYou(
  record: DonationRecord,
  options?: { force?: boolean },
): Promise<{ sent: boolean; reason?: string }> {
  if (!record.donorEmail) {
    return { sent: false, reason: "No donor email." };
  }
  if (record.emailSentAt && !options?.force) {
    return { sent: true };
  }

  const amountLabel = `${record.currency} ${(record.amountMinor / 100).toFixed(2)}`;
  const mail = donationThanksEmail({
    donorName: record.isAnonymous ? null : record.donorName,
    amountLabel,
    reference: record.reference,
  });
  const result = await sendAcknowledgementEmail({
    to: record.donorEmail,
    subject: mail.subject,
    text: mail.text,
    html: mail.html,
  });

  await markDonationEmailResult({
    id: record.id,
    sent: result.sent,
    error: result.reason,
  });

  return result;
}

/** Defer SMTP so Worker responses return before Nodemailer finishes (Error 1102). */
export function scheduleDonationThankYou(
  record: DonationRecord,
  options?: { force?: boolean },
): void {
  after(() => {
    void sendDonationThankYou(record, options);
  });
}

export async function setDonationVerification(input: {
  id: string;
  status: "success" | "rejected";
}): Promise<DonationRecord | { error: string }> {
  const existing = await findDonationById(input.id);
  if (!existing) return { error: "Donation not found." };
  if (existing.method !== "direct") {
    return { error: "Only direct-transfer notifications can be verified here." };
  }
  if (existing.status !== "pending_verification") {
    return { error: "This notification is not awaiting verification." };
  }

  const db = getDb();
  const now = new Date();

  if (!db) {
    existing.status = input.status;
    existing.paidAt =
      input.status === "success" ? now.toISOString() : existing.paidAt;
    existing.channel = existing.channel ?? "direct_transfer";
    existing.updatedAt = now.toISOString();
    return existing;
  }

  const [row] = await db
    .update(donations)
    .set({
      status: input.status,
      paidAt: input.status === "success" ? now : null,
      channel: "direct_transfer",
      updatedAt: now,
    })
    .where(eq(donations.id, input.id))
    .returning();

  return serialize(row as never);
}

export async function listDonations(): Promise<DonationRecord[]> {
  const db = getDb();
  if (!db) return [...store().items];
  const rows = await db
    .select()
    .from(donations)
    .orderBy(desc(donations.createdAt));
  return rows.map((row) => serialize(row as never));
}

export function verifyPaystackSignature(
  rawBody: string,
  signature: string | null,
): boolean {
  const secret =
    process.env.PAYSTACK_WEBHOOK_SECRET?.trim() ||
    process.env.PAYSTACK_SECRET_KEY?.trim();
  if (!secret || !signature) return false;
  const hash = createHmac("sha512", secret).update(rawBody).digest("hex");
  try {
    const a = Buffer.from(hash);
    const b = Buffer.from(signature);
    return a.length === b.length && timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export async function initializePaystackTransaction(input: {
  email: string;
  amountMinor: number;
  reference: string;
  callbackUrl: string;
  metadata: Record<string, unknown>;
}): Promise<{ authorizationUrl: string } | { error: string }> {
  const secret = process.env.PAYSTACK_SECRET_KEY?.trim();
  if (!secret) {
    return { error: "Paystack is not configured yet." };
  }

  try {
    const response = await fetch(
      "https://api.paystack.co/transaction/initialize",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${secret}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: input.email,
          amount: String(input.amountMinor),
          currency: "GHS",
          reference: input.reference,
          callback_url: input.callbackUrl,
          metadata: input.metadata,
        }),
      },
    );
    const json = (await response.json()) as {
      status?: boolean;
      message?: string;
      data?: { authorization_url?: string };
    };
    if (!response.ok || !json.status || !json.data?.authorization_url) {
      return {
        error: "Could not start checkout. Please try again or use transfer.",
      };
    }
    return { authorizationUrl: json.data.authorization_url };
  } catch {
    return {
      error: "Could not reach Paystack. Please try again or use transfer.",
    };
  }
}

export type PaystackVerifyOutcome =
  | "success"
  | "failed"
  | "abandoned"
  | "pending"
  | "unknown";

export function mapPaystackGatewayStatus(
  status: string | undefined,
): PaystackVerifyOutcome {
  switch ((status ?? "").toLowerCase()) {
    case "success":
      return "success";
    case "failed":
    case "reversed":
      return "failed";
    case "abandoned":
      return "abandoned";
    case "ongoing":
    case "processing":
    case "queued":
    case "pending":
      return "pending";
    default:
      return "unknown";
  }
}

export async function verifyPaystackTransaction(
  reference: string,
  expected?: { amountMinor: number; currency: string },
): Promise<{
  outcome: PaystackVerifyOutcome;
  success: boolean;
  channel?: string;
  paidAt?: string;
}> {
  const secret = process.env.PAYSTACK_SECRET_KEY?.trim();
  if (!secret) {
    return { outcome: "unknown", success: false };
  }

  try {
    const response = await fetch(
      `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
      {
        headers: { Authorization: `Bearer ${secret}` },
      },
    );
    const json = (await response.json()) as {
      status?: boolean;
      data?: {
        status?: string;
        channel?: string;
        paid_at?: string;
        amount?: number;
        currency?: string;
        reference?: string;
      };
    };
    const outcome = mapPaystackGatewayStatus(json.data?.status);
    if (outcome === "success" && expected) {
      const paidAmount = Number(json.data?.amount);
      const paidCurrency = (json.data?.currency ?? "GHS").toUpperCase();
      const returnedRef = json.data?.reference;
      if (
        !Number.isFinite(paidAmount) ||
        paidAmount !== expected.amountMinor ||
        paidCurrency !== expected.currency.toUpperCase() ||
        (returnedRef && returnedRef !== reference)
      ) {
        console.error("[donations] Paystack verify amount/currency mismatch", {
          reference,
          expectedAmount: expected.amountMinor,
          paidAmount,
          expectedCurrency: expected.currency,
          paidCurrency,
        });
        return { outcome: "failed", success: false };
      }
    }
    return {
      outcome,
      success: outcome === "success",
      channel: json.data?.channel,
      paidAt: json.data?.paid_at,
    };
  } catch {
    return { outcome: "unknown", success: false };
  }
}
