# Dependency Upgrade Plan — Production Advisories

**Repository:** `e-mond/Girls-Global-Initiative`  
**Updated:** 31 December 2026  
**Status:** Track A (`next@16.5.3` + `@opennextjs/cloudflare@1.21.2`) **Implemented & Verified**; Track B (`nodemailer@8.0.11` / `next-auth`) **Deferred** pending Auth.js `nodemailer@11` support.

---

## 1. Summary

- **Resolved:**
  - `next@16.5.3` + `eslint-config-next@16.5.3` + `@opennextjs/cloudflare@1.21.2` resolved **all** `next`, `postcss`, and `source-map-js` production advisories (**0** Next.js/PostCSS advisories remaining).
- **Remaining (`npm audit --omit=dev`):** **3 vulnerable package instances** (`nodemailer`, `@auth/core`, `next-auth`) spanning **15 unique GHSA advisories**, all originating from `nodemailer@8.0.11`.

---

## 2. Track A — Next.js `16.5.3` + `@opennextjs/cloudflare@1.21.2` (COMPLETE)
- **Status:** **Implemented & Verified**
- Upgraded `next` & `eslint-config-next` to `16.5.3` and `@opennextjs/cloudflare` to `1.21.2` (`peerDependencies` officially support `next >= 16.5.2`).
- Migrated `eslint.config.mjs` to native ESLint flat config and resolved all 24 React 19 `react-hooks/set-state-in-effect` / ref-access findings (`0` lint errors, `0` warnings).
- Verified `tsc --noEmit`, `next build` (97 routes), `cf:build`, Playwright (`93/93`), and Cypress (`1/1`).

---

## 3. Track B — `nodemailer@8.0.11` + `next-auth@5.0.0-beta.32` (15 Unique Advisories — DEFERRED)

### Affected Packages & Advisories
- **`nodemailer@8.0.11`** (direct dependency, and transitive via `next-auth@5.0.0-beta.32` → `@auth/core@0.41.3` — 15 advisories: 3 high, 12 moderate):
  - `GHSA-p6gq-j5cr-w38f`, `GHSA-8m3c-c648-2xjj`, `GHSA-wmmp-3585-3rmp`, `GHSA-2x7j-588g-ccc2`, `GHSA-cc9r-2j5m-2m83`, `GHSA-6vj9-mwq6-2f5v`, `GHSA-8vvx-rff5-p5rq`, `GHSA-v53p-9fqp-m79j`, `GHSA-39m8-27wv-hr27`, `GHSA-8c8m-p3m8-cjg8`, `GHSA-m943-m63m-w62w`, `GHSA-85x2-q946-cp5h`, `GHSA-4ffr-jq9g-5ffx`, `GHSA-g73g-hqqh-jr95`, `GHSA-4g23-2xm8-66gc`.
- **Compatibility Constraint:** Both `@auth/core@0.41.3` and `next-auth@5.0.0-beta.32` declare `"nodemailer": "^7.0.7 || ^8.0.5"` in `peerDependencies`. Upgrading `nodemailer` to `11.4.1` without an Auth.js update requires forcing incompatible peer dependencies.

### Code-Path Exposure & Mitigation in GGI
- `features/submissions/email.ts` calls `nodemailer.createTransport(...)` and `transporter.sendMail({ from, to, subject, text, html, replyTo, headers })`.
- GGI does **not** pass message-level `raw` options, does **not** call `MailMessage.resolveContent()`, does **not** perform DKIM signing, and validates recipient addresses with Zod `z.string().email()` before sending.
- `auth.ts` uses the `Credentials` provider only (Auth.js email magic-link provider is not enabled).
