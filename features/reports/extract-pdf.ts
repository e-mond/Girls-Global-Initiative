import { readFile } from "fs/promises";
import path from "path";
import { structureReportFromText } from "@/features/reports/structure-from-text";
import type { ExtractedReportDraft } from "@/features/reports/types";

function resolveLocalPdfPath(source: string): string | null {
  const publicRoot = path.resolve(process.cwd(), "public");
  try {
    let relative: string | null = null;
    if (source.startsWith("/") && !source.startsWith("//")) {
      relative = source.replace(/^\/+/, "");
    } else {
      const url = new URL(source);
      if (
        url.hostname.includes("girlsglobalinitiative.org") ||
        url.hostname === "localhost"
      ) {
        relative = url.pathname.replace(/^\/+/, "");
      }
    }
    if (!relative) return null;
    const resolved = path.resolve(publicRoot, relative);
    if (!resolved.startsWith(publicRoot + path.sep)) {
      return null;
    }
    return resolved;
  } catch {
    // not a URL
  }
  return null;
}

export function isDisallowedRemoteHost(hostname: string): boolean {
  const bare = hostname.toLowerCase().replace(/^\[|\]$/g, "").split("%")[0] ?? "";
  if (
    !bare ||
    bare === "localhost" ||
    bare === "0.0.0.0" ||
    bare === "::" ||
    bare === "::1" ||
    bare.endsWith(".local") ||
    bare.endsWith(".internal")
  ) {
    return true;
  }

  // Block IPv6 private, link-local, unique-local, and IPv4-mapped ranges.
  if (bare.includes(":")) {
    if (
      bare.startsWith("fe80:") ||
      bare.startsWith("fe9") ||
      bare.startsWith("fea") ||
      bare.startsWith("feb") ||
      bare.startsWith("fc") ||
      bare.startsWith("fd") ||
      bare.startsWith("::ffff:") ||
      bare === "::1" ||
      bare === "::"
    ) {
      return true;
    }
    return false;
  }

  // Block IPv4 loopback, private, CGNAT, link-local (169.254.169.254), and reserved ranges.
  const ipv4 = bare.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const [, a, b] = ipv4.map(Number);
    if (
      a === 10 ||
      a === 127 ||
      a === 0 ||
      a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168)
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Exact-match trusted hostnames for remote report PDF extraction.
 * Additional trusted hosts can be configured via REPORTS_ALLOWED_PDF_HOSTS
 * (comma-separated exact hostnames, no wildcards).
 */
const DEFAULT_TRUSTED_PDF_HOSTS = new Set([
  "res.cloudinary.com",
  "girlsglobalinitiative.org",
  "www.girlsglobalinitiative.org",
]);

export function allowedRemotePdfHosts(): Set<string> {
  const hosts = new Set(DEFAULT_TRUSTED_PDF_HOSTS);
  const extra = process.env.REPORTS_ALLOWED_PDF_HOSTS ?? "";
  for (const entry of extra.split(",")) {
    const clean = entry.trim().toLowerCase();
    if (clean && !clean.includes("*") && !clean.includes("/")) {
      hosts.add(clean);
    }
  }
  return hosts;
}

export function validateRemotePdfUrl(source: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(source);
  } catch {
    throw new Error("Provide a valid PDF path or HTTPS URL.");
  }
  if (parsed.username || parsed.password) {
    throw new Error("Remote PDF URLs must not include credentials.");
  }
  if (parsed.port && parsed.port !== "443") {
    throw new Error("Remote PDF URLs must use standard HTTPS port 443.");
  }
  const hostname = parsed.hostname.toLowerCase();
  if (parsed.protocol !== "https:" || isDisallowedRemoteHost(hostname)) {
    throw new Error("Remote PDF sources must use a public HTTPS URL.");
  }
  if (!allowedRemotePdfHosts().has(hostname)) {
    throw new Error(
      "Remote PDF URL host is not in the trusted PDF source allowlist.",
    );
  }
  return parsed;
}

const MAX_REMOTE_PDF_BYTES = 25 * 1024 * 1024;

async function readPdfBuffer(source: string): Promise<Buffer> {
  const local = resolveLocalPdfPath(source);
  if (local) {
    try {
      return await readFile(local);
    } catch {
      // fall through to remote fetch
    }
  }

  const parsed = validateRemotePdfUrl(source);

  const response = await fetch(parsed.toString(), {
    redirect: "error",
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) {
    throw new Error("Could not download the source PDF.");
  }
  const contentLength = Number(response.headers.get("content-length") ?? "0");
  if (Number.isFinite(contentLength) && contentLength > MAX_REMOTE_PDF_BYTES) {
    throw new Error("PDFs larger than 25MB cannot be processed in one pass.");
  }
  const contentType = response.headers.get("content-type") ?? "";
  if (
    !contentType.includes("pdf") &&
    !source.toLowerCase().endsWith(".pdf")
  ) {
    throw new Error("The source URL did not return a PDF file.");
  }
  const buffer = Buffer.from(await response.arrayBuffer());
  if (buffer.byteLength > MAX_REMOTE_PDF_BYTES) {
    throw new Error("PDFs larger than 25MB cannot be processed in one pass.");
  }
  if (buffer.byteLength < 5 || buffer.subarray(0, 5).toString("ascii") !== "%PDF-") {
    throw new Error("The source file is not a valid PDF document.");
  }
  return buffer;
}

function tablesToMarkdown(
  pages: Array<{ tables?: string[][][] }> | undefined,
): string {
  if (!pages?.length) return "";
  const blocks: string[] = [];
  for (const page of pages) {
    for (const table of page.tables ?? []) {
      if (!table.length) continue;
      const rows = table
        .map((row) =>
          `| ${row.map((cell) => String(cell ?? "").replace(/\|/g, "\\|").trim()).join(" | ")} |`,
        )
        .filter((row) => row.replace(/[|\s]/g, "").length > 0);
      if (rows.length < 2) continue;
      const colCount = Math.max(
        ...table.map((row) => row.length),
        1,
      );
      const separator = `| ${Array.from({ length: colCount }, () => "---").join(" | ")} |`;
      blocks.push([rows[0], separator, ...rows.slice(1)].join("\n"));
    }
  }
  return blocks.join("\n\n");
}

/**
 * Extract text (and tables where available) from a PDF source and shape a draft.
 * Heavy work — call from Node scripts or Node-runtime admin routes only.
 * OCR for scanned PDFs is not automatic; short extracts are flagged for review.
 */
export async function extractReportFromPdfSource(
  source: string,
): Promise<ExtractedReportDraft> {
  const buffer = await readPdfBuffer(source.trim());
  if (buffer.byteLength < 64) {
    throw new Error("The PDF file appears empty.");
  }
  if (buffer.byteLength > 25 * 1024 * 1024) {
    throw new Error("PDFs larger than 25MB cannot be processed in one pass.");
  }

  const { PDFParse } = await import("pdf-parse");
  const parser = new PDFParse({ data: new Uint8Array(buffer) });

  try {
    const textResult = await parser.getText();
    let tableMarkdown = "";
    try {
      const tableResult = await parser.getTable();
      tableMarkdown = tablesToMarkdown(tableResult.pages);
    } catch {
      // Tables are best-effort; text extraction remains authoritative.
    }

    const text = (textResult.text ?? "").trim();
    const pageCount = textResult.total ?? textResult.pages?.length ?? 0;

    if (!text) {
      return {
        title: "Programme report",
        summary:
          "No selectable text was found. This PDF may be scanned — upload OCR output or enter content manually for review.",
        publishedOn: "",
        body: "## Programme overview\n\nNo selectable text could be extracted from this PDF. Administrator review and manual entry are required.",
        extractionNotes:
          "FAILED_TEXT_LAYER: No extractable text. OCR is required for scanned PDFs.",
        extractedRaw: "",
        pageCount,
        uncertain: true,
      };
    }

    const combined = tableMarkdown
      ? `${text}\n\n## Extracted tables\n\n${tableMarkdown}`
      : text;

    return structureReportFromText(combined, { pageCount });
  } finally {
    await parser.destroy().catch(() => undefined);
  }
}
