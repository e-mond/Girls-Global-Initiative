import { z } from "zod";
import { staffRoleSchema } from "@/features/governance/rbac";
import { CONTACT_EMAIL } from "@/content/contact-details";
import { SOCIAL_HREFS } from "@/content/social-links";

export const createStaffUserSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(200),
  role: staffRoleSchema,
});

export const updateStaffUserSchema = z.object({
  id: z.string().uuid(),
  name: z.string().trim().min(2).max(120).optional(),
  role: staffRoleSchema.optional(),
  status: z.enum(["active", "disabled"]).optional(),
  resendInvite: z.boolean().optional(),
});

function isSafeHttpOrRelativeUrl(value: string): boolean {
  if (!value) return true;
  if (value.startsWith("/")) return !value.startsWith("//");
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

const safeOptionalUrl = (max: number, defaultValue = "") =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .default(defaultValue)
    .refine(isSafeHttpOrRelativeUrl, {
      message: "Enter a valid https:// URL or relative path starting with /.",
    });

export const siteSettingsSchema = z.object({
  socialFacebook: safeOptionalUrl(300),
  socialInstagram: safeOptionalUrl(300),
  socialTiktok: safeOptionalUrl(300),
  socialLinkedin: safeOptionalUrl(300),
  footerContactEmail: z
    .string()
    .trim()
    .max(200)
    .optional()
    .default("")
    .refine((value) => !value || z.string().email().safeParse(value).success, {
      message: "Enter a valid contact email or leave blank.",
    }),
  seoDefaultTitle: z.string().trim().max(120).optional().default(""),
  seoDefaultDescription: z.string().trim().max(300).optional().default(""),
  ctaDonateUrl: safeOptionalUrl(300, "/get-involved/donate"),
  ctaVolunteerUrl: safeOptionalUrl(300, "/get-involved/volunteer"),
  ctaPartnerUrl: safeOptionalUrl(300, "/partner"),
  storyVideoEmbedUrl: safeOptionalUrl(500),
  founderVideoEmbedUrl: safeOptionalUrl(500),
});

export type SiteSettings = z.infer<typeof siteSettingsSchema>;

/** Defaults aligned with content-reference canonical profiles. */
export const SITE_SETTINGS_DEFAULTS: SiteSettings = {
  socialFacebook: SOCIAL_HREFS.facebook,
  socialInstagram: SOCIAL_HREFS.instagram,
  socialTiktok: SOCIAL_HREFS.tiktok,
  socialLinkedin: SOCIAL_HREFS.linkedin,
  footerContactEmail: CONTACT_EMAIL,
  seoDefaultTitle: "",
  seoDefaultDescription: "",
  ctaDonateUrl: "/get-involved/donate",
  ctaVolunteerUrl: "/get-involved/volunteer",
  ctaPartnerUrl: "/partner",
  storyVideoEmbedUrl: "",
  founderVideoEmbedUrl: "",
};
