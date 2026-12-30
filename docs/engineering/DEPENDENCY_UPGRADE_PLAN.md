# Dependency Upgrade Plan — Production Advisories

**Repository:** `e-mond/Girls-Global-Initiative`  
**Updated:** 30 December 2026  
**Status:** Track A (`next@15.5.31` + `source-map-js`) partially resolved; remaining 5 vulnerable instances (19 unique GHSAs) require separate major-version upgrade branches and explicit owner approval.

---

## 1. Summary

Following the non-breaking update of `next` and `eslint-config-next` to `15.5.31` and `npm audit fix` (without `--force`), **4** advisories were resolved:
- **Resolved:** `next` direct advisories (`GHSA-7qx7-33qx-rqx2`, `GHSA-f3mh-rxg3-f5g2`, `GHSA-pc58-hwjq-p385`) and `source-map-js` (`GHSA-68fv-2mgg-jv7q`, high).
- **Remaining:** `npm audit --omit=dev` reports **5 vulnerable package instances** spanning **19 unique GHSA advisories**, all requiring breaking major upgrades (`next@16.5.3` or `nodemailer@11.4.1`).

---

## 2. Track A — `postcss` inside `next@15.5.31` (4 Unique Advisories)

### Affected Packages & Advisories
- **`postcss@<=8.5.22`** (bundled inside `node_modules/next/node_modules/postcss` — 4 high):
  - `GHSA-qx2v-qp2m-jg93`, `GHSA-6g55-p6wh-862q`, `GHSA-fxqj-rqcc-2cmp`, `GHSA-r28c-9q8g-f849`.
- **`next@15.5.31`** (direct dependency): **0** direct advisories remaining; flagged only transitively via its bundled `postcss`.

### Code-Path Exposure in GGI
- **PostCSS:** Executed at build time only for Tailwind CSS compilation; never parses untrusted user CSS at runtime.

### Isolated Upgrade Plan (`feature/upgrade-nextjs-16`)
1. Upgrade `next`, `eslint-config-next`, and `@opennextjs/cloudflare` together in a dedicated branch after verifying Next.js `16.x` Worker runtime compatibility.
2. Run `npm run lint`, `npm run type-check`, `npm run test`, `npm run test:e2e`, `npm run build`, `npm run cf:build`, and `opennextjs-cloudflare preview` smoke tests before merging.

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
2. Verify all transactional email helpers and SMTP delivery in staging.
