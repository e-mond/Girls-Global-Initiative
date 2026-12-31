# GGI End-to-End Test Report

**Branch:** `feature/upgrade-nextjs-16`  
**Verification Date:** 2026-12-31  
**Target Server:** Local Next.js production server (`node node_modules/next/dist/bin/next start -H 127.0.0.1 -p 3000`)

---

## Verification Summary Table

| Check | Command | Exit Code | Result | Count / Scope |
|---|---|---|---|---|
| ESLint | `npm.cmd run lint` | `0` | **PASSED** | `eslint .` — **0 errors, 0 warnings** |
| TypeScript | `npm.cmd run type-check` | `0` | **PASSED** | Strict mode (`tsc --noEmit`) |
| Next.js Production Build | `npm.cmd run build` | `0` | **PASSED** | `Next.js 16.5.3 (Turbopack)`, 97 routes |
| Playwright Suite | `npx.cmd playwright test --reporter=list` | `0` | **PASSED** | **93 passed, 0 failed, 0 skipped, 0 flaky** |
| Cypress E2E Suite | `npm.cmd run test:e2e` | `0` | **PASSED** | **1 passed, 0 failed, 0 skipped** (`cypress/e2e/home.cy.ts`) |
| Cloudflare OpenNext Build | `npm.cmd run cf:build` | `0` | **PASSED** | `.open-next\worker.js` (`@opennextjs/cloudflare@1.21.2`) |
| Production Dependency Audit | `npm.cmd audit --omit=dev` | `1` | **FAILED (Known)** | 3 vulnerable instances / 15 unique GHSAs (`nodemailer@8.0.11` / `next-auth` peer constraint) |
| Secret Scan | `git grep -nE ... -- app components features lib db docs` | `1` (no match) | **PASSED** | 0 secret patterns found in tracked source |

---

## Responsive & Live Smoke Coverage
- **10-Viewport Responsive Matrix (`320`, `360`, `375`, `390`, `430`, `768`, `1024`, `1280`, `1440`, `1920`):** All 10 viewports pass with 0px horizontal overflow.
- **Live Production Probe (`https://girlsglobalinitiative.org`):** `GET /api/health` (`200 OK`), `GET /api/ready` (`200 OK`, `database: "ok"`, `authSecret: "ok"`, `smtp: "ok"`, `paystack: "missing"`), and homepage renders Events carousel (`See All Events`) & Gallery section (`View Full Gallery`).
