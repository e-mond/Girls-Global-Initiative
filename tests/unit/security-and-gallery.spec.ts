import { expect, test } from "@playwright/test";
import {
  detectImageMimeType,
  resolveSafeMediaPath,
} from "../../features/content/media-service";
import { verifyPaystackSignature } from "../../features/donations/service";
import { toCsv } from "../../features/exports/csv";
import { siteSettingsSchema } from "../../features/settings/schemas";

test.describe("media upload security", () => {
  test("detectImageMimeType validates magic bytes and rejects disguised HTML/SVG", () => {
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
    const png = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0,
    ]);
    const html = Buffer.from("<script>alert(1)</script>");
    const svg = Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'></svg>");

    expect(detectImageMimeType(jpeg)).toBe("image/jpeg");
    expect(detectImageMimeType(png)).toBe("image/png");
    expect(detectImageMimeType(html)).toBeNull();
    expect(detectImageMimeType(svg)).toBeNull();
  });

  test("resolveSafeMediaPath blocks path traversal", () => {
    expect(resolveSafeMediaPath("valid-id.jpg")).toBeTruthy();
    expect(resolveSafeMediaPath("../../.env.local")).toBeNull();
    expect(resolveSafeMediaPath("../secret.txt")).toBeNull();
  });
});

test.describe("CSV formula neutralization", () => {
  test("neutralizes leading formula triggers while keeping negative numbers", () => {
    const csv = toCsv(
      ["name", "amount"],
      [
        ["=CMD|' /C calc'!A0", "-25.00"],
        ["+SUM(1,2)", "100"],
        ["@A1", "50"],
      ],
    );
    expect(csv).toContain("'=CMD|' /C calc'!A0");
    expect(csv).toContain("'+SUM(1,2)");
    expect(csv).toContain("'@A1");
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

test.describe("Paystack webhook signature", () => {
  test("rejects missing or invalid signature", () => {
    expect(verifyPaystackSignature('{"event":"charge.success"}', null)).toBe(
      false,
    );
    expect(
      verifyPaystackSignature('{"event":"charge.success"}', "invalid-sig"),
    ).toBe(false);
  });
});

test.describe("admin API access control", () => {
  test("returns 401 for unauthenticated privileged endpoints", async ({
    request,
  }) => {
    for (const path of [
      "/api/admin/media",
      "/api/admin/content/gallery_items",
      "/api/admin/submissions/contact",
      "/api/admin/donations",
    ]) {
      const response = await request.get(path);
      expect(response.status()).toBe(401);
    }
  });
});

test.describe("gallery archive and lightbox", () => {
  test("renders masonry gallery, category filters, and accessible lightbox", async ({
    page,
  }) => {
    await page.goto("/gallery", { waitUntil: "domcontentloaded" });
    await expect(
      page.getByRole("heading", { name: /Moments from the work with girls/i }),
    ).toBeVisible();

    const firstPhotoBtn = page
      .getByRole("button", { name: /View larger photograph:/i })
      .first();
    await expect(firstPhotoBtn).toBeVisible();
    await firstPhotoBtn.click();

    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(
      dialog.getByRole("button", { name: /Close photograph viewer/i }),
    ).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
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
