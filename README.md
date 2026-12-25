# HisaabKitaab 3.0 — Production Group Ledger & Expense Splitter

[![CI](https://github.com/MZunurainTahir/HisaabKitaabProject-/actions/workflows/ci.yml/badge.svg)](https://github.com/MZunurainTahir/HisaabKitaabProject-/actions)
![React](https://img.shields.io/badge/React-18-61DAFB?logo=react)
![Express](https://img.shields.io/badge/Express-4-000000?logo=express)
![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL_&_Storage-3ECF8E?logo=supabase)
![Vite](https://img.shields.io/badge/Vite-5-646CFF?logo=vite)

**HisaabKitaab 3.0** is an enterprise-hardened, full-stack expense-splitting and group financial ledger powered by **Supabase PostgreSQL**, **Supabase Storage**, **Express**, and **React 18 + Recharts**.

> **Live Frontend URL:** https://hisaab-kitaab-project.vercel.app  
> **Live Backend URL:** https://server-lovat-gamma.vercel.app  
> **Repository:** https://github.com/MZunurainTahir/HisaabKitaabProject-

---

## Core Features

1. **Enterprise Authentication & Security Hardening**
   - Sign Up with **First Name**, **Last Name**, **Email** (lowercase normalized + uniqueness check), **Strong Password** (8+ chars, upper, lower, number, symbol + live 5-rule strength meter + show/hide toggle), **Confirm Password**, **Date of Birth** (valid calendar date, no future dates, 13+ minimum age enforcement), **Terms & Privacy consent**, and **CAPTCHA Verification**.
   - **CAPTCHA**: Supports Cloudflare Turnstile / hCaptcha via `VITE_CAPTCHA_SITE_KEY` & `CAPTCHA_SECRET_KEY`, with a built-in cryptographic **HMAC-SHA256 SVG Math Challenge** fallback featuring single-use nonce replay protection in PostgreSQL.
   - Rate limiting (`express-rate-limit`), account brute-force lockout (5 failed attempts -> 15-minute lock), `bcrypt` hashing, `helmet` security headers & CSP, strict Zod `.strict()` schema validation, IDOR checks, and centralized JSON error handling (`{ error, code, details }`).

2. **Executive Dashboard & Recharts Analytics**
   - Real-time KPI cards: **Total You Owe**, **Total You Are Owed**, **Net Balance**, **Your Monthly Spend**.
   - Interactive Recharts visualizations: Spending by Category (Donut), Monthly Spend Trend (AreaChart), Net Balance Across Groups (BarChart).
   - Filterable cross-group activity feed.

3. **Groups, Invites & Role-Aware Access Control (RBAC)**
   - Create, edit, archive/unarchive, and delete groups across categories (`Trips`, `Hostel`, `Friends`, `Office`, `Events`, `Family`, `Other`).
   - Invite by email or shareable invite link (`/invite/:code`) with strict RBAC roles: `OWNER`, `ADMIN`, `MEMBER`, `VIEWER`.

4. **Smart Expense Splitting Engine & Supabase Storage Receipts**
   - Integer-paisa/cent accounting eliminates floating-point drift.
   - All 4 split modes (`Equal`, `Exact Amounts`, `Percentages`, `Shares`) with deterministic server-side rounding reconciliation.
   - Multi-currency support (`PKR`, `USD`, `AED`, `SAR`, `GBP`, `EUR`) and optional receipt attachment uploads (JPG/PNG/WebP/PDF) to Supabase Storage.

5. **Debt Simplification & Immutable Settlements**
   - Greedy minimum-cash-flow debt simplification (`simplifyDebts`).
   - Record partial or full settlements, confirm/reject workflow (`pending` -> `confirmed` / `rejected`), and immutable settlement history ledger.

6. **Search, Multi-Filter, Server-Side Pagination & Exports**
   - Debounced search, group/category/payer/date-range/min-max amount/status filters, sorting, and server-side pagination.
   - Export formula-injection-safe **CSV** statements and print/save **PDF** reports.

7. **Profile & Settings**
   - Edit First/Last Name, DOB, default currency, Light/Dark theme, upload avatar to Supabase Storage, and change password securely.

---

## Architecture Overview

```text
client/ (React 18, Vite 5, Recharts, Zod, React Router v6)
  ├── vercel.json            # SPA rewrite /(.*) -> /index.html
  └── src/
       ├── pages/            # Landing, Auth, Dashboard, Groups, GroupDetail, Ledger, Profile, Invite
       ├── components/       # AppLayout, CaptchaWidget, ExpenseForm, ExpenseList, Payments, Members
       └── api.js / auth.jsx # JWT & session persistence + unified error parsing

server/ (Node.js 22+, Express 4, pg, @supabase/supabase-js, Multer, Zod, Helmet)
  ├── api/index.js           # Vercel Serverless entrypoint
  ├── vercel.json            # Serverless rewrite /(.*) -> /api/index.js
  ├── scripts/migrate.js     # Applies supabase/migrations/*.sql + initializes Storage buckets
  ├── scripts/seed.js        # Seeds demo users and Hunza & Skardu Expedition group
  └── src/
       ├── createApp.js      # Express app factory (CORS, Helmet, API router, static client fallback)
       ├── repo/postgres.js  # Parameterized pg.Pool repository
       ├── repo/memory.js    # In-memory repository for fast contract tests
       └── lib/              # balances.js, splits.js, permissions.js, captcha.js, storage.js, money.js

supabase/
  └── migrations/
       └── 001_initial_schema.sql  # Idempotent tables, constraints, triggers, indexes, and RLS policies
```

---

## Screenshots

| Landing Page | Sign Up (DOB + Strength + CAPTCHA) |
|---|---|
| ![Landing](screenshots/01-landing.png) | ![Sign Up](screenshots/02-signup-with-captcha-dob.png) |

| Sign In | Executive Dashboard |
|---|---|
| ![Sign In](screenshots/03-login.png) | ![Dashboard](screenshots/04-dashboard-analytics.png) |

| Groups & RBAC Members | Expense Split Modes |
|---|---|
| ![Members](screenshots/05-groups-and-members.png) | ![Expense Split](screenshots/06-add-expense-split-modes.png) |

| Debt Simplification & Settlements | Search, Filter & Export |
|---|---|
| ![Settlements](screenshots/07-simplified-settlements.png) | ![Search & Export](screenshots/08-search-filter-export.png) |

| Profile & Settings | Mobile Dashboard |
|---|---|
| ![Profile](screenshots/09-profile-settings.png) | <img src="screenshots/10-mobile-dashboard.png" alt="Mobile Dashboard" width="280"> |

---

## Supabase & Local Setup

1. **Install dependencies**
   ```bash
   npm run install:all
   ```
2. **Configure environment variables**
   - Copy `server/.env.example` to `server/.env` (or root `.env`) and `client/.env.example` to `client/.env`.
3. **Run database migration & create Storage buckets**
   ```bash
   npm --prefix server run migrate
   ```
4. **(Optional) Seed demo data**
   ```bash
   SEED_PASSWORD=Demo@2026! npm --prefix server run seed
   ```
5. **Run tests & build**
   ```bash
   npm test
   npm run build
   ```
6. **Start locally**
   ```bash
   # Unified API + built frontend on http://localhost:5000
   npm start
   # Or run Vite dev server (5173) + API (5000) separately:
   npm --prefix server run dev
   npm --prefix client run dev
   ```

---

## Environment Variables

### Server (`server/.env.example`)
| Variable | Required | Description |
|---|---|---|
| `DATABASE_URL` | Yes | Supabase PostgreSQL transaction-mode pooler URL (port `6543`) |
| `DIRECT_URL` | Migrations | Supabase PostgreSQL session-mode URL (port `5432`) |
| `SUPABASE_URL` | Storage | Supabase project URL (`https://<ref>.supabase.co`) |
| `SUPABASE_SERVICE_ROLE_KEY` | Storage | Supabase service/secret key for server-side Storage uploads |
| `JWT_SECRET` | Yes | Random 32+ char secret for HS256 JWT signing |
| `CLIENT_ORIGIN` | Yes | Comma-separated allowed origins (production Vercel URL, `http://localhost:5173`) |
| `CAPTCHA_PROVIDER` | Optional | `svg` (default), `turnstile`, or `hcaptcha` |
| `CAPTCHA_SECRET_KEY` | Optional | Turnstile/hCaptcha secret key (or HMAC secret for SVG challenge) |

### Client (`client/.env.example`)
| Variable | Required | Description |
|---|---|---|
| `VITE_API_URL` | Prod | Deployed backend URL on Vercel (empty in local dev for Vite proxy) |
| `VITE_CAPTCHA_PROVIDER` | Optional | `svg` (default), `turnstile`, or `hcaptcha` |
| `VITE_CAPTCHA_SITE_KEY` | Optional | Public Turnstile/hCaptcha site key (Config env var, never secret) |
