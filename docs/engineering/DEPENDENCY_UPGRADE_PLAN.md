# Dependency Upgrade Plan — Unresolved Production Advisories

**Branch:** `feature/audit-and-remediation` (PR #61)  
**Date:** 29 December 2026  
**Status:** Unresolved upstream advisories — requires separate major-version upgrade branches and explicit owner approval.

---

## 1. Summary

After patching `zod` (`4.6.7`), `dompurify` (`3.5.2`), and `semver` (`7.8.6`), `npm audit --omit=dev` reports **6 vulnerable package instances** spanning **23 unique GHSA advisories**. None of these can be resolved with non-breaking updates without breaking `@opennextjs/cloudflare@1.20.13` or `next-auth@5.0.0-beta.32` compatibility.

---

## 2. Track A — Next.js `15.5.28` + `postcss` + `source-map-js` (8 Unique Advisories)

### Affected Packages & Advisories
- **`next@15.5.28`** (direct dependency — 3 moderate):
  - `GHSA-7qx7-33qx-rqx2`: SVG rejection bypass in `next/image` optimization.
  - `GHSA-f3mh-rxg3-f5g2`: HttpOnly cookie exposure through internal response header on Edge runtime routes.
  - `GHSA-pc58-hwjq-p385`: Cross-client response injection and disclosure in self-hosted Next.js applications forwarding fetched responses.
- **`postcss@8.4.31`** (transitive via `next@15.5.28` — 4 advisories):
  - `GHSA-qx2v-qp2m-jg93`, `GHSA-6g55-p6wh-862q`, `GHSA-fxqj-rqcc-2cmp`, `GHSA-r28c-9q8g-f849`.
- **`source-map-js@1.2.1`** (transitive via `next → postcss` — 1 high):
  - `GHSA-68fv-2mgg-jv7q`.

### Code-Path Exposure in GGI
- **Image optimization (`GHSA-7qx7-33qx-rqx2`):** GGI's `detectImageMimeType()` magic-byte check rejects SVG uploads at ingress, and production images on Cloudflare use the `IMAGES` binding rather than Node `sharp` SVG proxying.
- **Edge headers & response forwarding (`GHSA-f3mh-rxg3-f5g2`, `GHSA-pc58-hwjq-p385`):** `middleware.ts` only gates `/admin/*` and `/api/admin/*` redirects/401s and does not forward untrusted upstream responses.
- **PostCSS & `source-map-js`:** Executed at build time only for Tailwind CSS compilation; never parses untrusted user CSS at runtime.

### Isolated Upgrade Plan (`feature/upgrade-nextjs-16`)
1. Verify `@opennextjs/cloudflare` release notes for full Next.js `16.x` Worker runtime support (addressing the prior `1101` / `preview-props.json` regression documented in `progress-tracker.md`).
2. Upgrade `next`, `eslint-config-next`, and `@opennextjs/cloudflare` together in a dedicated branch.
3. Run `npm run lint`, `npm run type-check`, `npm run test`, `npm run test:e2e`, `npm run build`, `npm run cf:build`, and `opennextjs-cloudflare preview` smoke tests before merging.

---

## 3. Track B — `nodemailer@8.0.11` + `next-auth@5.0.0-beta.32` (15 Unique Advisories)

### Affected Packages & Advisories
- **`nodemailer@8.0.11`** (direct dependency, and transitive via `next-auth@5.0.0-beta.32` → `@auth/core@0.41.3` — 15 advisories: 3 high, 12 moderate):
  - `GHSA-p6gq-j5cr-w38f`, `GHSA-8m3c-c648-2xjj`, `GHSA-wmmp-3585-3rmp`, `GHSA-2x7j-588g-ccc2`, `GHSA-cc9r-2j5m-2m83`, `GHSA-6vj9-mwq6-2f5v`, `GHSA-8vvx-rff5-p5rq`, `GHSA-v53p-9fqp-m79j`, `GHSA-39m8-27wv-hr27`, `GHSA-8c8m-p3m8-cjg8`, `GHSA-m943-m63m-w62w`, `GHSA-85x2-q946-cp5h`, `GHSA-4ffr-jq9g-5ffx`, `GHSA-g73g-hqqh-jr95`, `GHSA-4g23-2xm8-66gc`.
- **`@auth/core@0.41.3` & `next-auth@5.0.0-beta.32`:** 0 direct advisories (flagged transitively via `nodemailer`).

### Code-Path Exposure in GGI
- `features/submissions/email.ts` calls `nodemailer.createTransport(...)` and `transporter.sendMail({ from, to, subject, text, html, replyTo, headers })`.
- GGI does **not** pass message-level `raw` options, does **not** call `MailMessage.resolveContent()`, does **not** perform DKIM signing, and validates recipient addresses with Zod `z.string().email()` before sending.
- `auth.ts` uses the `Credentials` provider only (Auth.js email magic-link provider is not enabled).

### Isolated Upgrade Plan (`feature/upgrade-nodemailer-11`)
1. Upgrade `nodemailer` to `^11.4.1` and update `next-auth` / `@auth/core` once an Auth.js release supports `nodemailer@11` cleanly without peer conflicts.
2. Verify all transactional email helpers (`submissionAckEmail`, `donationThanksEmail`, `newsletterConfirmEmail`, `passwordResetEmail`, `staffInviteEmail`) and SMTP delivery in staging.
