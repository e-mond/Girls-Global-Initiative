import { expect, test } from "@playwright/test";
import {
  getNotificationPreferences,
  listStaffNotifications,
  markNotificationsRead,
  updateNotificationPreferences,
} from "../../features/admin/notifications-service";
import { createDonation } from "../../features/donations/service";
import { createContact } from "../../features/submissions/service";

test.describe("admin notifications service and API security", () => {
  test("unauthenticated notification endpoints return 401", async ({
    request,
  }) => {
    const getRes = await request.get("/api/admin/notifications");
    expect(getRes.status()).toBe(401);

    const readRes = await request.post("/api/admin/notifications/read", {
      data: { all: true },
    });
    expect(readRes.status()).toBe(401);

    const prefRes = await request.get("/api/admin/notifications/preferences");
    expect(prefRes.status()).toBe(401);

    const putPrefRes = await request.put("/api/admin/notifications/preferences", {
      data: {
        submissions: false,
        donations: true,
        newsletter: true,
        content: true,
        account: true,
      },
    });
    expect(putPrefRes.status()).toBe(401);
  });

  test("notification service persists read state and respects preferences", async () => {
    const userId = `test-user-${Date.now()}`;
    await createContact({
      fullName: "Test Visitor",
      email: "visitor@example.com",
      subject: "School invitation",
      message: "Please visit our school in Enchi.",
    });
    await createDonation({
      reference: `GGI-NOTIF-${Date.now()}`,
      amountMinor: 10000,
      frequency: "one_time",
      donorName: "Supporter",
      donorEmail: "supporter@example.com",
      isAnonymous: false,
      status: "pending_verification",
      method: "direct",
    });

    const initial = await listStaffNotifications({
      userId,
      role: "editor",
      limit: 30,
    });
    expect(initial.items.length).toBeGreaterThan(0);
    expect(initial.unreadCount).toBe(initial.items.length);

    const firstId = initial.items[0].id;
    const afterOne = await markNotificationsRead({
      userId,
      role: "editor",
      ids: [firstId],
    });
    expect(afterOne.unreadCount).toBe(initial.unreadCount - 1);
    expect(["database", "memory"]).toContain(afterOne.persistence);

    // User isolation: another staff user still sees firstId as unread.
    const otherUser = await listStaffNotifications({
      userId: `${userId}-other`,
      role: "administrator",
      limit: 30,
    });
    const otherMatch = otherUser.items.find((item) => item.id === firstId);
    expect(otherMatch?.isRead).toBe(false);

    // Preferences: disable submissions and verify submission notices are excluded.
    await updateNotificationPreferences(userId, {
      submissions: false,
      donations: true,
      newsletter: true,
      content: true,
      account: true,
    });
    const savedPrefs = await getNotificationPreferences(userId);
    expect(savedPrefs.preferences.submissions).toBe(false);
    expect(["database", "memory"]).toContain(savedPrefs.persistence);

    const filtered = await listStaffNotifications({
      userId,
      role: "editor",
      limit: 30,
    });
    expect(filtered.items.some((item) => item.kind === "submission")).toBe(
      false,
    );

    const afterAll = await markNotificationsRead({
      userId,
      role: "editor",
      all: true,
    });
    expect(afterAll.unreadCount).toBe(0);
  });
});

test.describe("homepage events carousel and gallery integration", () => {
  test("homepage renders events carousel with See All Events and Gallery section with View Full Gallery", async ({
    page,
  }) => {
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await expect(
      page.getByRole("region", { name: /GGI events/i }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: /See All Events/i }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: /View Full Gallery/i }),
    ).toBeVisible();
  });

  test("public visitor end-to-end navigation across homepage, events, gallery lightbox, reports, donate, and contact", async ({
    page,
  }) => {
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await page.getByRole("link", { name: /See All Events/i }).click();
    await expect(page).toHaveURL(/\/events/);

    await page.goto("/gallery", { waitUntil: "networkidle" });
    const photoBtn = page
      .getByRole("button", { name: /View larger photograph:/i })
      .first();
    await expect(photoBtn).toBeVisible();
    await expect(async () => {
      await photoBtn.click();
      await expect(page.getByRole("dialog")).toBeVisible({ timeout: 1500 });
    }).toPass({ timeout: 15_000 });
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toBeHidden();

    await page.goto("/reports", { waitUntil: "domcontentloaded" });
    await expect(
      page.getByRole("heading", { name: /Programme reports/i }),
    ).toBeVisible();

    await page.goto("/get-involved/donate", { waitUntil: "domcontentloaded" });
    await expect(
      page.getByRole("heading", { name: /Donate and support a girl/i }),
    ).toBeVisible();

    await page.goto("/contact", { waitUntil: "domcontentloaded" });
    await expect(page.locator("form")).toBeVisible();
  });
});

test.describe("responsive viewport checks (320px, 390px, 768px, 1440px)", () => {
  const routes = [
    "/",
    "/gallery",
    "/events",
    "/news",
    "/reports",
    "/get-involved/donate",
    "/contact",
    "/admin/login",
  ];
  const viewports = [
    { name: "small-phone", width: 320, height: 640 },
    { name: "phone-360", width: 360, height: 740 },
    { name: "phone-375", width: 375, height: 812 },
    { name: "phone-390", width: 390, height: 844 },
    { name: "phone-430", width: 430, height: 932 },
    { name: "tablet", width: 768, height: 1024 },
    { name: "laptop", width: 1024, height: 768 },
    { name: "desktop-1280", width: 1280, height: 800 },
    { name: "desktop", width: 1440, height: 900 },
    { name: "wide-desktop", width: 1920, height: 1080 },
  ];

  for (const vp of viewports) {
    test(`no horizontal overflow at ${vp.name} (${vp.width}px)`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      for (const route of routes) {
        await page.goto(route, { waitUntil: "domcontentloaded" });
        const overflow = await page.evaluate(
          () =>
            document.documentElement.scrollWidth >
            document.documentElement.clientWidth,
        );
        expect(overflow, `Overflow detected on ${route} at ${vp.width}px`).toBe(
          false,
        );
      }
    });
  }
});
