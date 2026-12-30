import { expect, test } from "@playwright/test";
import {
  detectImageMimeType,
  isAllowedImage,
  resolveSafeMediaPath,
} from "../../features/content/media-service";
import {
  claimDonationSuccess,
  createDonation,
  markDonationSuccess,
  verifyPaystackSignature,
} from "../../features/donations/service";
import { toCsv } from "../../features/exports/csv";
import {
  canAccessAdmin,
  canManageSettings,
  canManageUsers,
} from "../../features/governance/rbac";
import { validateRemotePdfUrl } from "../../features/reports/extract-pdf";
import { siteSettingsSchema } from "../../features/settings/schemas";

test.describe("media upload security", () => {
  test("detectImageMimeType validates magic bytes and rejects disguised HTML/SVG", () => {
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
    const png = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0,
    ]);
    const webp = Buffer.from("RIFF\x00\x00\x00\x00WEBP");
    const gif = Buffer.from("GIF89a\x00\x00\x00\x00\x00\x00");
    const html = Buffer.from("<script>alert(1)</script>");
    const svg = Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'></svg>");

    expect(detectImageMimeType(jpeg)).toBe("image/jpeg");
    expect(detectImageMimeType(png)).toBe("image/png");
    expect(detectImageMimeType(webp)).toBe("image/webp");
    expect(detectImageMimeType(gif)).toBe("image/gif");
    expect(detectImageMimeType(html)).toBeNull();
    expect(detectImageMimeType(svg)).toBeNull();
  });

  test("isAllowedImage rejects oversized uploads and invalid MIME types", () => {
    expect(isAllowedImage("image/svg+xml", 1024)).toContain("Only JPEG");
    expect(isAllowedImage("image/jpeg", 5 * 1024 * 1024 + 1)).toContain("5MB");
    expect(isAllowedImage("image/png", 1024)).toBeNull();
  });

  test("resolveSafeMediaPath blocks path traversal and null bytes", () => {
    expect(resolveSafeMediaPath("valid-id.jpg")).toBeTruthy();
    expect(resolveSafeMediaPath("../../.env.local")).toBeNull();
    expect(resolveSafeMediaPath("../secret.txt")).toBeNull();
    expect(resolveSafeMediaPath("valid.jpg\0.png")).toBeNull();
  });
});

test.describe("SSRF protection on remote PDF extraction", () => {
  test("blocks private IPv4, loopback, metadata, IPv6 private/link-local, unapproved hosts, and lookalike domains", () => {
    for (const bad of [
      "http://res.cloudinary.com/demo/report.pdf",
      "https://localhost/report.pdf",
      "https://127.0.0.1/report.pdf",
      "https://169.254.169.254/latest/meta-data/",
      "https://10.0.0.1/internal.pdf",
      "https://172.16.0.5/internal.pdf",
      "https://192.168.1.1/internal.pdf",
      "https://100.64.0.1/internal.pdf",
      "https://[::1]/report.pdf",
      "https://[fe80::1]/report.pdf",
      "https://[fd00::1]/report.pdf",
      "https://[::ffff:127.0.0.1]/report.pdf",
      "https://metadata.internal/report.pdf",
      "https://res.cloudinary.com:8443/report.pdf",
      "https://user:pass@res.cloudinary.com/report.pdf",
      "https://example.com/report.pdf",
      "https://res.cloudinary.com.attacker.test/report.pdf",
      "https://evil-girlsglobalinitiative.org/report.pdf",
      "https://girlsglobalinitiative.org.evil.com/report.pdf",
    ]) {
      expect(() => validateRemotePdfUrl(bad)).toThrow();
    }

    expect(
      validateRemotePdfUrl("https://res.cloudinary.com/ggi/raw/upload/report.pdf")
        .hostname,
    ).toBe("res.cloudinary.com");
    expect(
      validateRemotePdfUrl("https://girlsglobalinitiative.org/reports/annual.pdf")
        .hostname,
    ).toBe("girlsglobalinitiative.org");
    expect(
      validateRemotePdfUrl("https://www.girlsglobalinitiative.org/reports/annual.pdf")
        .hostname,
    ).toBe("www.girlsglobalinitiative.org");
  });
});

test.describe("CSV formula neutralization", () => {
  test("neutralizes leading formula triggers while keeping negative numbers", () => {
    const csv = toCsv(
      ["name", "amount", "note"],
      [
        ["=CMD|' /C calc'!A0", "-25.00", "\t=1+1"],
        ["+SUM(1,2)", "100", "-cmd|'/c calc'!A0"],
        ["@A1", "50", "normal text"],
      ],
    );
    expect(csv).toContain("'=CMD|' /C calc'!A0");
    expect(csv).toContain("'+SUM(1,2)");
    expect(csv).toContain("'@A1");
    expect(csv).toContain("'\t=1+1");
    expect(csv).toContain("'-cmd|'/c calc'!A0");
    expect(csv).toContain("-25.00");
  });
});

test.describe("settings URL validation", () => {
  test("blocks javascript: and data: embed URLs", () => {
    expect(
      siteSettingsSchema.safeParse({
        storyVideoEmbedUrl: "javascript:alert(1)",
      }).success,
    ).toBe(false);
    expect(
      siteSettingsSchema.safeParse({
        founderVideoEmbedUrl: "data:text/html,<script>alert(1)</script>",
      }).success,
    ).toBe(false);
    expect(
      siteSettingsSchema.safeParse({
        storyVideoEmbedUrl: "https://www.youtube.com/embed/abc123",
      }).success,
    ).toBe(true);
  });
});

test.describe("Paystack webhook signature and idempotency", () => {
  test("rejects missing or invalid signature", () => {
    expect(verifyPaystackSignature('{"event":"charge.success"}', null)).toBe(
      false,
    );
    expect(
      verifyPaystackSignature('{"event":"charge.success"}', "invalid-sig"),
    ).toBe(false);
  });

  test("webhook endpoint rejects invalid signatures with 401", async ({
    request,
  }) => {
    const res = await request.post("/api/donations/webhook", {
      data: { event: "charge.success", data: { reference: "GGI-20261229-0001" } },
      headers: { "x-paystack-signature": "bad-signature" },
    });
    expect(res.status()).toBe(401);
  });

  test("markDonationSuccess is idempotent on duplicate calls", async () => {
    const ref = `GGI-TEST-${Date.now()}`;
    await createDonation({
      reference: ref,
      amountMinor: 5000,
      frequency: "one_time",
      donorName: "Test Donor",
      donorEmail: "donor@example.com",
      isAnonymous: false,
    });
    const first = await markDonationSuccess({
      reference: ref,
      paystackEventId: "evt_1",
      channel: "card",
    });
    const second = await markDonationSuccess({
      reference: ref,
      paystackEventId: "evt_2",
      channel: "mobile_money",
    });
    expect(first?.status).toBe("success");
    expect(second?.status).toBe("success");
    expect(second?.paystackEventId).toBe("evt_1");
  });

  test("claimDonationSuccess allows only one concurrent transition to success", async () => {
    const ref = `GGI-CONC-${Date.now()}`;
    await createDonation({
      reference: ref,
      amountMinor: 10000,
      frequency: "one_time",
      donorName: "Concurrent Donor",
      donorEmail: "conc@example.com",
      isAnonymous: false,
    });
    const [a, b] = await Promise.all([
      claimDonationSuccess({ reference: ref, paystackEventId: "evt_a" }),
      claimDonationSuccess({ reference: ref, paystackEventId: "evt_b" }),
    ]);
    const transitions = [a.transitioned, b.transitioned].filter(Boolean);
    expect(transitions).toHaveLength(1);
    expect(a.record?.status).toBe("success");
    expect(b.record?.status).toBe("success");
  });
});

test.describe("admin RBAC and API access control", () => {
  test("enforces role boundaries for editor vs administrator", () => {
    expect(canAccessAdmin("editor")).toBe(true);
    expect(canManageUsers("editor")).toBe(false);
    expect(canManageSettings("editor")).toBe(false);
    expect(canManageUsers("administrator")).toBe(true);
    expect(canManageSettings("administrator")).toBe(true);
  });

  test("returns 401 for unauthenticated privileged endpoints", async ({
    request,
  }) => {
    for (const path of [
      "/api/admin/media",
      "/api/admin/content/gallery_items",
      "/api/admin/submissions/contact",
      "/api/admin/donations",
      "/api/admin/users",
      "/api/admin/settings",
      "/api/admin/audit",
    ]) {
      const response = await request.get(path);
      expect(response.status()).toBe(401);
    }
  });
});

test.describe("gallery archive and lightbox", () => {
  test("renders masonry gallery, category filtering, keyboard lightbox, focus restore, and scroll lock", async ({
    page,
  }) => {
    await page.goto("/gallery", { waitUntil: "networkidle" });
    await expect(
      page.getByRole("heading", { name: /Moments from the work with girls/i }),
    ).toBeVisible();

    const allButton = page.getByRole("button", { name: /^All \(/i });
    if (await allButton.isVisible()) {
      const categoryButtons = page.locator(
        '[aria-label="Filter gallery by category"] button',
      );
      const count = await categoryButtons.count();
      if (count > 1) {
        const secondBtn = categoryButtons.nth(1);
        await expect(async () => {
          await secondBtn.click();
          await expect(secondBtn).toHaveAttribute("aria-pressed", "true", {
            timeout: 1500,
          });
        }).toPass({ timeout: 15_000 });
        await allButton.click();
        await expect(allButton).toHaveAttribute("aria-pressed", "true");
      }
    }

    const firstPhotoBtn = page
      .getByRole("button", { name: /View larger photograph:/i })
      .first();
    await expect(firstPhotoBtn).toBeVisible();
    await expect(async () => {
      await firstPhotoBtn.click();
      await expect(page.getByRole("dialog")).toBeVisible({ timeout: 1500 });
    }).toPass({ timeout: 15_000 });

    const dialog = page.getByRole("dialog");
    await expect(
      dialog.getByRole("button", { name: /Close photograph viewer/i }),
    ).toBeVisible();

    const bodyOverflowOpen = await page.evaluate(
      () => document.body.style.overflow,
    );
    expect(bodyOverflowOpen).toBe("hidden");

    const nextBtn = dialog.getByRole("button", { name: /Next photograph/i });
    if (await nextBtn.isVisible()) {
      await page.keyboard.press("ArrowRight");
      await expect(dialog.getByText(/Photograph 2 of/i)).toBeVisible();
      await page.keyboard.press("ArrowLeft");
      await expect(dialog.getByText(/Photograph 1 of/i)).toBeVisible();
    }

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(firstPhotoBtn).toBeFocused();
  });

  test("gallery renders cleanly without horizontal overflow on mobile", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/gallery", { waitUntil: "domcontentloaded" });
    const overflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth >
        document.documentElement.clientWidth,
    );
    expect(overflow).toBe(false);
  });
});
