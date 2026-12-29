import { NextResponse } from "next/server";
import { checkRateLimit, clientIp } from "@/features/submissions/rate-limit";
import {
  findDonationByReference,
  markDonationOutcome,
  markDonationSuccess,
  scheduleDonationThankYou,
  verifyPaystackTransaction,
} from "@/features/donations/service";

type RouteContext = { params: Promise<{ reference: string }> };

/** Soft verify used by the thanks page when webhook is delayed. */
export async function GET(request: Request, context: RouteContext) {
  const limited = checkRateLimit(`donation:verify:${clientIp(request)}`, 20, 60_000);
  if (!limited.ok) {
    return NextResponse.json(
      { error: { message: "Too many requests. Please try again shortly." } },
      {
        status: 429,
        headers: { "Retry-After": String(limited.retryAfterSec) },
      },
    );
  }

  const { reference } = await context.params;
  if (!reference || reference.length > 64) {
    return NextResponse.json(
      { error: { message: "Reference required." } },
      { status: 400 },
    );
  }

  let record = await findDonationByReference(reference);
  if (!record) {
    return NextResponse.json(
      { error: { message: "Donation not found." } },
      { status: 404 },
    );
  }

  if (
    record.status !== "success" &&
    record.status !== "failed" &&
    record.status !== "abandoned" &&
    record.status !== "rejected" &&
    record.frequency === "one_time" &&
    record.method === "paystack"
  ) {
    const verified = await verifyPaystackTransaction(reference, {
      amountMinor: record.amountMinor,
      currency: record.currency,
    });
    if (verified.outcome === "success") {
      record =
        (await markDonationSuccess({
          reference,
          channel: verified.channel ?? null,
          paidAt: verified.paidAt ? new Date(verified.paidAt) : new Date(),
        })) ?? record;
      if (record.status === "success" && !record.emailSentAt) {
        scheduleDonationThankYou(record);
      }
    } else if (
      verified.outcome === "failed" ||
      verified.outcome === "abandoned"
    ) {
      record =
        (await markDonationOutcome({
          reference,
          status: verified.outcome,
          channel: verified.channel ?? null,
        })) ?? record;
    }
  }

  return NextResponse.json({
    data: {
      reference: record.reference,
      status: record.status,
      amountMinor: record.amountMinor,
      currency: record.currency,
      frequency: record.frequency,
      method: record.method,
      isAnonymous: record.isAnonymous,
      donorName: record.isAnonymous ? null : record.donorName,
      emailSent: Boolean(record.emailSentAt),
    },
  });
}
