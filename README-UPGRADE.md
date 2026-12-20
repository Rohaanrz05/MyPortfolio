# MyPortfolio v2 - upgrade notes

Run it: `npm ci && npm start` (Node 20.18.0). First boot migrates `portfolio.db` in place.

## Faults found and fixed
| Fault | Cause | Fix |
|---|---|---|
| "ACTIVE CUSTOM BUTTONS" always empty | `/api/portfolio` was defined twice; the first copy (no buttons) won | one route, `lib/portfolio.js` |
| CV / profile saves failed silently | first `PUT /api/profile` wrote to non-existent columns (`author_btn_text`), and the admin UI never checked `res.ok` | one validated route; UI shows real errors |
| Block 02 could not edit/reorder/draft | only POST/DELETE existed; no `sort_order`/`is_active` columns | full CRUD + reorder + draft toggle, migrated columns |
| `/#cv` did not open the Career Vault | hash was written but never read | `routeFromHash()` on load + `hashchange` |
| Header collisions | 8 tabs + CTA at the 1280px breakpoint; custom buttons were injected into the nav | compact tabs, inline nav from 1440px, drawer below, buttons moved to hero/drawer |
| Clipped CV preview | hand-built HTML card | pdf.js viewer (all pages, zoom, fit, print, download), iframe fallback |
| `package.json` / lockfile mismatch | root `main: server.js` did not exist; lock listed `cors`/`dotenv` not in package.json | single manifest, regenerated lock, `engines: 20.18.0` |
| Admin dashboard in the DOM behind a CSS overlay | overlay only | dashboard is a `<template>`, mounted after server-confirmed login |
| Hardcoded secret + `admin / admin123` | `server.js`, `database.js` | `SESSION_SECRET` env; default password detected and rotated on first boot |
| Unrestricted uploads (any type, no size cap), multer 1.x | - | 5 MB, png/jpg/webp/gif/pdf only, multer 2.x |
| XSS via `innerHTML` in admin lists | - | DOM `textContent` builders; URL scheme allowlist server-side |
| `tags` never saved for projects | form omitted the field | saved |

## Environment variables
`SESSION_SECRET` (required in production), `ADMIN_USER`, `ADMIN_PASS` (10+ chars; sets/resets the admin), `NODE_ENV=production` (secure cookies, HSTS; needs HTTPS or a proxy that sets `X-Forwarded-Proto`), `PORT`, `DB_PATH`, `UPLOAD_DIR`, `ALLOWED_ORIGINS`.

## Migration / seed steps
1. Back up `portfolio.db`.
2. Set `SESSION_SECRET` and `ADMIN_PASS` on the host, then deploy. Without `ADMIN_PASS`, the first boot rotates `admin123` to a random password **printed once in the server log**.
3. Start: the migration adds `nav_buttons.sort_order` and `is_active` and numbers existing buttons. Existing data is untouched; seeds only run on empty tables.
4. Change the password any time: `ADMIN_PASS='...' npm run set-admin`.
5. Block 02 -> Quick add -> "Daedalus & Co." (Author Portal is already seeded).
6. Static fallback (GitHub Pages): `npm run export-static`, then publish `Admin panel/public/`. The page reads `data/portfolio.json` when `/api` is unreachable; the admin studio needs the Node host.

## Verification checklist
**/#cv** - opens Career Vault directly; page indicator reads "Page 1 / 1"; zoom +/-, Fit width, Print (only the resume prints), Download, Open all work; Block 01 set to a Drive link -> source status shows "Google Drive file" and the viewer either renders it or switches to "Preview mode"; blank -> "Using bundled cv.pdf".
**/admin/** - before the pull, DevTools shows `#studio` empty and `inert`; Space/Enter on the lamp, click, or drag lights it; wrong password shakes the card; correct password -> light bloom -> studio; Log out -> lamp dims and the studio is emptied; `/api/buttons` returns 401 when logged out.
**Block 02** - add, edit, toggle draft, reorder (drag or arrows), delete; reload keeps order; public site hides drafts; `javascript:` URLs are rejected; duplicate URLs are rejected.
**Header** - no collisions at 1280, 1366, 1440, 1920 and 390 px.

## Needs your input
`cv.pdf` and `CV .JPG.pdf` are images, so their text cannot be edited here. `cv.pdf` still says "3rd Semester (Ongoing)" and the alternate CV says "1st semester (ongoing)" and "HSSC with AI majors"; your database says 5th semester. The Career Vault shows a live profile snapshot from the database beside the PDF. Send updated CV text (or a new PDF) and I will replace both.
