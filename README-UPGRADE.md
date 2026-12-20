# MyPortfolio — Full-Stack Developer Portfolio & Admin Control Center

A full-stack personal portfolio and content-management system combining a public showcase frontend, an Express/Node backend API, an authenticated Admin Control Center (**Rohaan's Control Center**), SQLite persistence via `better-sqlite3`, CLI credential seeding, and static/JSON fallback delivery.

---

## Table of Contents

- [Overview & Runtime Model](#overview--runtime-model)
- [Repository Layout](#repository-layout)
- [Core Subsystems](#core-subsystems)
- [Environment Variables](#environment-variables)
- [Local Development Setup](#local-development-setup)
- [Admin Credentials & Authentication](#admin-credentials--authentication)
- [Content Hydration & Data Sources](#content-hydration--data-sources)
- [Deployment Architectures](#deployment-architectures)
- [Troubleshooting & Known Pitfalls](#troubleshooting--known-pitfalls)
- [Security & Git Hygiene](#security--git-hygiene)

---

## Overview & Runtime Model

This repository is structured around two operational concerns:

1. **Public Portfolio Delivery:** Serves the portfolio UI (`public/index.html`), resume/CV assets, and structured portfolio data. Dynamic DOM slots (such as `#dyn-hero-bio`) hydrate from JSON/API data when available, with HTML fallback markup in place.
2. **Admin Control Center:** Provides authenticated CRUD/management workflows backed by `Admin panel/server.js`, `Admin panel/database.js`, and a SQLite database (`portfolio.db`).

Because SQLite relies on local disk writes and `better-sqlite3` / `bcrypt` include native components, **where you run the backend determines whether writes persist**.

---

## Repository Layout

```text
MyPortfolio/
├── Admin panel/
│   ├── admin/                  # Admin UI views, styles, and client scripts
│   ├── lib/                    # Shared server/domain helpers
│   ├── public/
│   │   ├── data/               # JSON portfolio snapshots (static/fallback data)
│   │   ├── index.html          # Main portfolio markup & fallback copy
│   │   ├── cv.pdf              # Resume PDF asset
│   │   └── CV JPG.pdf          # Alternate resume asset (verify naming/usage)
│   ├── scripts/
│   │   └── set-admin.js        # CLI utility to validate & seed admin credentials
│   ├── database.js             # SQLite connection, schema init & ensureAdmin()
│   ├── portfolio.db            # Local SQLite database file (if tracked/present)
│   ├── server.js               # Express app, auth middleware, API & static routes
│   └── package.json            # Admin panel dependencies & npm scripts
├── package.json                # Root manifest (build/engines/deployment config)
├── package-lock.json           # Root dependency lockfile (keep aligned with manifests)
└── vercel.json                 # Platform routing/build overrides (if applicable)
