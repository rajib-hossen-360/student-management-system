# Bright Future Coaching Center — Student Management System

A multi-tenant coaching center management SaaS platform built for **Bright Future Coaching Center** (Dhaka, Bangladesh). The application delivers end-to-end academic, attendance, fee ledger, admission, examination, notice, and platform administration workflows across six role-based portals with global English (`en`) and Bengali (`bn`) language switching.

> **Live Demo Production URLs (Vercel + Neon PostgreSQL)**
> - **Frontend Application:** https://student-management-frontend-sepia-eight.vercel.app
> - **Backend REST API:** https://student-management-backend-sooty.vercel.app/api/v1
> - **Health Check:** https://student-management-backend-sooty.vercel.app/api/v1/health

---

## Implemented Modules & Capabilities (Phases 1–5 + Global i18n)

### Core Platform & Security Architecture
- **Multi-Tenant PostgreSQL Isolation:** Tenant-scoped relational schema using composite foreign keys referencing `(tenantId, ...)` and SQL `CHECK` constraints (`chk_user_super_admin_tenant`), paired with server-derived JWT context (never trusting client-supplied `tenantId`).
- **Backend-Verified 6-Role RBAC:** JWT (`HS256`) authentication with `bcryptjs` password hashing, per-request active user/tenant re-verification (`TOKEN_STALE` invalidation), IP + normalized-account authentication rate limiting, `helmet` security headers on the API, strict origin CORS enforcement, and CSP/security headers on the Next.js frontend.
- **Global English / Bengali (`en` | `bn`) i18n:** Cookie-persisted (`bfcc_locale`) global `LanguageProvider` with SSR `<html lang="en|bn">` hydration (zero English flash in Bengali mode), compact `বাংলা | English` toggle across landing, login, dashboard, and 403 views, and locale-aware date, number, and BDT (`৳`) formatting.

### Functional Modules
1. **Platform Super Admin Console (`/platform`, `/platform/tenants`):** SaaS-wide coaching center overview, subscription plan distribution (`STARTER`, `PROFESSIONAL`, `COMPLETE`), tenant directory, and tenant activation/deactivation (without direct access to private tenant operational endpoints).
2. **Role-Aware Dashboards (`/dashboard`):** Live PostgreSQL KPI cards, attendance & monthly revenue Recharts visualizations, recent admissions, notices, and role-tailored views for owners, staff, teachers, students, and guardians (with real-time linked-student switching for multi-student guardians).
3. **Student Management (`/students`, `/students/[id]`):** Paginated directory, search/filtering, auto-generated `BFCC-YYYY-XXXX` codes, optional student photo URL, multi-batch enrollment (`StudentBatch`), guardian linking (`GuardianStudent`), soft archive, and privacy guards hiding `feeSummary` from `TEACHER` users.
4. **Teacher Management (`/teachers`, `/teachers/[id]`):** Faculty profiles, auto-generated `TCH-XXX` codes, qualifications, subjects, status management, soft archive, and batch-scoped access.
5. **Course Management (`/courses`, `/courses/[id]`):** Course CRUD, category, duration, admission/monthly fees, associated batches, and student overviews.
6. **Batches & Class Routine (`/batches`, `/batches/[id]`):** Batch creation, capacity tracking, teacher/student assignment/removal, weekly day/time/subject/teacher/room routine scheduler with conflict validation, and privacy scoping preventing `STUDENT` users from viewing classmates' private roster/contact records.
7. **Attendance Management (`/attendance`):** Batch-and-date attendance sheet (`PRESENT`, `LATE`, `ABSENT`, `ON_LEAVE`), bulk marking (`Mark All Present`), enrollment verification before recording, duplicate prevention, individual & combined guardian attendance reports, and filters by batch, student, and date range.
8. **Fee Management, Financial Ledger & Printable Receipts (`/fees`):** Course-specific monthly fee generation using institution `defaultFeeDueDay`, discount application, Cash/bKash/Nagad/Bank Transfer recording, append-only `PAYMENT` / `REVERSAL` / `ADJUSTMENT` (`CREDIT`/`DEBIT`) ledger with transactional balance recalculation, unique receipt numbers (`receiptPrefix`), and `@media print` isolated bilingual receipt modal.
9. **Admission Management (`/admissions`):** Enquiries CRUD, search/filtering, lead status tracking, enquiry-to-application conversion (`ADM-YYYY-XXXX`, e.g., `ADM-2026-0001`), review workflow (`PENDING`, `UNDER_REVIEW`, `APPROVED`, `REJECTED`, `ADMITTED`), duplicate-student checks, and transactional enrollment into Student + Batch + optional admission fee bill.
10. **Examinations, Marks & Merit Lists (`/exams`):** Exam CRUD, marks sheet & server validation against `totalMarks`, automated grade & percentage calculation, batch merit lists with tie ranking, controlled publish/unpublish (`PUBLISHED` lock), audited post-publish corrections (`EXAM_RESULT_CORRECT`), and student/guardian scoped result views.
11. **Notice Board (`/notices`):** Categorized notices (`GENERAL`, `ACADEMIC`, `EXAM`, `FEE`, `HOLIDAY`, `ADMISSION`), audience targeting (`ALL`, `STUDENTS`, `TEACHERS`, `GUARDIANS`), publish toggle, and pinning.
12. **Institution Settings (`/settings`):** Center contact info, `logoText` / `logoUrl` wired into `AppShell`, `receiptPrefix`, and `defaultFeeDueDay` wired into fee generation.

---

## Six User Roles & Demo-Only Access

> **Notice:** The accounts below are **fictional demo credentials** seeded solely for evaluating Bright Future Coaching Center. Disable `NEXT_PUBLIC_ENABLE_DEMO_LOGIN` (`"false"` or unset) before deploying to real customer workspaces.

| Role | Scope & Portal | Demo Email |
|---|---|---|
| `SUPER_ADMIN` | Platform SaaS console & tenant governance (`tenantId: null`) | `superadmin@edupulse.demo` |
| `CENTER_OWNER` | Full coaching center academics, finance, admissions & settings | `owner@brightfuture.demo` |
| `ADMIN_STAFF` | Front desk student/batch ops, admissions, attendance & fee collection | `staff@brightfuture.demo` |
| `TEACHER` | Scoped to assigned batches, class routines, attendance & exam marks | `teacher@brightfuture.demo` |
| `STUDENT` | Personal profile, routine, attendance, fee ledger & published results | `student@brightfuture.demo` |
| `GUARDIAN` | Linked students selector, attendance, fees & published results (`2` students seeded) | `guardian@brightfuture.demo` |

- **Default Seeded Demo Password:** `Demo@2026!` (override during seeding via `DEMO_USER_PASSWORD`; override frontend demo cards via `NEXT_PUBLIC_DEMO_PASSWORD` when `NEXT_PUBLIC_ENABLE_DEMO_LOGIN="true"`).
- Every demo card on `/login` authenticates through `POST /api/v1/auth/login` with backend `bcryptjs` + JWT verification.

---

## Technology Stack

- **Frontend:** Next.js `^15.3.0` (App Router), React `^19.0.0`, TypeScript `^5.8.2`, Tailwind CSS `^4.0.14`, Radix UI primitives + custom `ui/` components, Recharts `^2.15.1`, React Hook Form `^7.54.2`, Zod `^3.24.2`, Lucide React, Sonner.
- **Backend:** Node.js `24.x`, Express.js `^4.21.2`, TypeScript `^5.8.2`, `jsonwebtoken`, `bcryptjs`, `helmet`, `cors`, `morgan`, Zod `^3.24.2`.
- **Database & ORM:** PostgreSQL `18` (local PostgreSQL `bfcc_demo` + production Neon PostgreSQL), Prisma ORM `^7.10.1`, `@prisma/adapter-pg`, `pg` `^8.14.1`.
- **Testing & Quality:** Vitest `^3.0.9`, Supertest, ESLint `^9.23.0`, `tsc --noEmit`.

---

## Repository Folder Structure

```text
.
├── backend/
│   ├── prisma/
│   │   ├── migrations/              # Versioned SQL migrations + composite FKs & CHECK constraints
│   │   ├── constraints.sql          # Reference SQL constraints
│   │   ├── schema.prisma            # 18 relational models (tenant-scoped)
│   │   └── seed.ts                  # Idempotent Bright Future demo seed script
│   ├── src/
│   │   ├── config/                  # env.ts (Zod env validation), prisma.ts (PrismaPg pool)
│   │   ├── middleware/              # auth.ts (JWT/RBAC/tenant), errorHandler.ts, rateLimit.ts, validate.ts
│   │   ├── modules/                 # admissions, attendance, auth, batches, courses, dashboard,
│   │   │                            # exams, fees, notices, platform, students, teachers, tenants
│   │   ├── types/                   # Express AuthContext augmentation
│   │   ├── utils/                   # audit.ts, codes.ts, errors.ts, pagination.ts, response.ts, tenantScope.ts
│   │   ├── app.ts                   # Express app factory, helmet, CORS, health & API routers
│   │   └── server.ts                # Local listener + Vercel Serverless default app export
│   ├── tests/                       # phase3.security, phase4.modules, phase5.admissions_exams, guardian.switching
│   ├── prisma.config.ts             # Prisma 7 config (uses DIRECT_URL with DATABASE_URL fallback)
│   ├── package.json
│   └── vercel.json
├── frontend/
│   ├── src/
│   │   ├── app/                     # Next.js App Router pages (/, /login, /platform, /platform/tenants,
│   │   │                            # /dashboard, /students, /teachers, /courses, /batches,
│   │   │                            # /attendance, /fees, /admissions, /exams, /notices, /settings)
│   │   ├── components/              # layout/ (AppShell, RoleGuard), modules/, shared/, ui/
│   │   ├── i18n/                    # Global EN/BN dictionaries (en.ts, bn.ts), format helpers, types
│   │   ├── lib/                     # api.ts, auth-context.tsx, formatters.ts, rbac.ts, utils.ts
│   │   ├── providers/               # language-provider.tsx
│   │   └── types/                   # Domain TypeScript interfaces
│   ├── next.config.ts               # CSP + HTTP security headers
│   ├── package.json
│   └── vercel.json
└── README.md
```

---

## Backend API Overview (`/api/v1`)

- **Health & Auth:** `GET /health`, `POST /auth/login` (rate-limited), `GET /auth/me`, `POST /auth/change-password` (rate-limited), `POST /auth/logout`
- **Platform (`SUPER_ADMIN` only):** `GET /platform/overview`, `GET /platform/tenants`, `GET/PATCH /platform/tenants/:id`
- **Dashboard & Settings:** `GET /dashboard/overview`, `GET/PATCH /tenants/current`
- **Students & Teachers:** `GET/POST /students`, `GET /students/guardians/options`, `GET/PATCH/DELETE /students/:id`, `POST/PATCH /students/:id/batches`, `POST/DELETE /students/:id/guardians/:guardianUserId`, `GET/POST /teachers`, `GET/PATCH/DELETE /teachers/:id`
- **Courses & Batches:** `GET/POST /courses`, `GET/PATCH/DELETE /courses/:id`, `GET/POST /batches`, `GET/PATCH/DELETE /batches/:id`, `PUT /batches/:id/routine`, `POST /batches/:id/students`
- **Attendance:** `GET /attendance/sheet`, `GET /attendance`, `POST /attendance/bulk`, `GET /attendance/report`
- **Fees & Ledger:** `GET /fees`, `GET /fees/summary`, `POST /fees/generate`, `PATCH /fees/:id/discount`, `POST /fees/:id/payments`, `POST /fees/:id/adjustments`, `GET /fees/payments`, `GET /fees/payments/:paymentId/receipt`, `POST /fees/payments/:paymentId/reverse`
- **Admissions:** `GET /admissions/overview`, `GET/POST /admissions/inquiries`, `GET/PATCH/DELETE /admissions/inquiries/:id`, `POST /admissions/inquiries/:id/convert-application`, `GET/POST /admissions/applications`, `GET/PATCH/DELETE /admissions/applications/:id`, `POST /admissions/applications/:id/review`, `POST /admissions/applications/:id/enroll`
- **Exams & Notices:** `GET /exams/results/my`, `GET/POST /exams`, `GET/PATCH/DELETE /exams/:id`, `GET /exams/:id/marks-sheet`, `POST /exams/:id/marks`, `POST /exams/:id/publish`, `PATCH /exams/:id/results/:resultId/correct`, `GET /exams/:id/merit-list`, `GET/POST /notices`, `PATCH/DELETE /notices/:id`

---

## Environment Variables (Safe Templates)

Copy [backend/.env.example](backend/.env.example) to `backend/.env` and [frontend/.env.example](frontend/.env.example) to `frontend/.env.local`. Never commit `.env*` files with real credentials.

### Backend (`backend/.env`)

| Variable | Description | Example Placeholder |
|---|---|---|
| `NODE_ENV` | `development` \| `test` \| `production` | `development` |
| `PORT` | Local HTTP port (ignored on Vercel Functions) | `4000` |
| `DATABASE_URL` | Runtime PostgreSQL URL (Neon pooled endpoint in prod) | `postgresql://USER:PASS@HOST/neondb?sslmode=verify-full` |
| `DIRECT_URL` | Unpooled PostgreSQL URL for Prisma CLI migrations | `postgresql://USER:PASS@DIRECT_HOST/neondb?sslmode=verify-full` |
| `JWT_SECRET` | Random secret (`>= 16` chars, `32+` recommended) | `replace-with-random-secret` |
| `JWT_EXPIRES_IN` | JWT expiration duration | `7d` |
| `CORS_ORIGIN` | Comma-separated allowed frontend origin(s) | `https://student-management-frontend-sepia-eight.vercel.app` |
| `DEMO_USER_PASSWORD` | Optional seed password override (defaults to `Demo@2026!`) | `replace-with-demo-password` |

### Frontend (`frontend/.env.local`)

| Variable | Description | Example Placeholder |
|---|---|---|
| `NEXT_PUBLIC_API_URL` | Backend `/api/v1` base URL | `http://localhost:4000/api/v1` |
| `NEXT_PUBLIC_DEFAULT_TENANT_SLUG` | Default coaching center slug | `bright-future` |
| `NEXT_PUBLIC_ENABLE_DEMO_LOGIN` | Show one-click demo cards (`"true"` only in demo envs; disabled by default) | `false` |
| `NEXT_PUBLIC_DEMO_PASSWORD` | Optional demo card password when `NEXT_PUBLIC_ENABLE_DEMO_LOGIN="true"` | `replace-with-demo-password` |

---

## Local Development, Migration & Seeding

### 1. Local PostgreSQL (`bfcc_demo`)
1. Create a local PostgreSQL database named `bfcc_demo`.
2. Configure `backend/.env` and `frontend/.env.local` using the `.env.example` templates.
3. Install dependencies, run versioned Prisma migrations, and seed demo records:
   ```bash
   cd backend
   npm install
   npx prisma migrate dev
   npx prisma db seed
   ```
   *(Seed populates 1 tenant, 6 demo accounts, 3 courses, 8 teachers, 5 batches, 50 initial students, attendance, fee records/payments, exams/results, 12 inquiries, and notices. Do not run `prisma migrate reset` or `prisma db push` on populated environments.)*

### 2. Neon PostgreSQL Setup
- Use Neon's **pooled** connection string (`-pooler`) with `sslmode=verify-full` for `DATABASE_URL`.
- Use Neon's **direct (unpooled)** connection string with `sslmode=verify-full` for `DIRECT_URL` (read by `backend/prisma.config.ts`).
- Apply versioned migrations safely without resetting data:
  ```bash
  cd backend
  npx prisma migrate deploy
  npx prisma migrate status
  ```

### 3. Build, Lint, Typecheck & Test Commands

```bash
# Backend verification (backend/)
npm run typecheck
npm run lint
npm test          # Runs 4 Vitest suites (35 security, RBAC, CRUD, Phase 5 & guardian tests)
npm run build
npm run dev       # Local dev server on http://localhost:4000

# Frontend verification (frontend/)
npm run typecheck
npm run lint
npm run build
npm run dev       # Local Next.js server on http://localhost:3000
```

---

## Vercel Deployment Workflow

Frontend and backend deploy independently from the same GitHub repository (`main` branch):
- **`student-management-backend`:** Root Directory `backend`, Framework Preset `Express`, Node.js `24.x`. Production env vars: `DATABASE_URL`, `DIRECT_URL`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `CORS_ORIGIN`, `NODE_ENV`.
- **`student-management-frontend`:** Root Directory `frontend`, Framework Preset `Next.js`, Node.js `24.x`. Production env vars: `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_DEFAULT_TENANT_SLUG`, `NEXT_PUBLIC_ENABLE_DEMO_LOGIN` (`"true"` for this public demo).
- **Preview Deployments Note:** Preview env vars are intentionally left unconfigured until an isolated Neon preview database branch and preview secrets are provisioned, preventing preview builds from writing to production `neondb`.
- Migrations are never run automatically inside Vercel builds; run `npx prisma migrate deploy` explicitly against `DIRECT_URL` before deploying backend schema changes.

---

## Demo Presentation Readiness vs. Commercial SaaS Readiness

- **Demo Presentation Readiness — READY:** All Phases 1–5 modules, six role-based portals, Guardian linked-student switching, global Bengali/English i18n, live Vercel production deployments, security hardening baselines (rate limiting, CORS `403`, frontend CSP & headers, demo login feature flag), and Neon PostgreSQL integrity constraints are implemented, tested, and verified for live coaching center owner demonstrations.
- **Commercial Multi-Tenant SaaS Readiness — CONDITIONALLY READY:** Prior to onboarding external paying institutions, upgrade the in-memory rate limiter to a distributed store, migrate client auth from `localStorage` tokens to `HttpOnly` cookie sessions, harden CSP nonces if required, resolve deferred major dependency upgrades, configure isolated Preview environments, and integrate real payment gateways / SMS-email providers.

---

## Known Limitations

### Functional Demo Scope Boundaries
- **Public Website:** Only a single demonstration landing page (`/`) and `/login` are exposed publicly. A multi-page marketing site, blog, and public online admission form are outside the current demo scope.
- **Payments & Messaging:** Payments are recorded manually into the accounting ledger; no live payment gateway (bKash/Nagad/SSLCommerz) API keys or real SMS/email delivery providers are integrated.

### Technical, Security & Operational Limitations
1. **In-Memory Rate Limiting Scope:** [backend/src/middleware/rateLimit.ts](backend/src/middleware/rateLimit.ts) enforces IP + normalized-email fixed windows in bounded per-instance memory (`Map`). Because Vercel Serverless Functions execute across independent cold/warm instances, rate-limit counters are not distributed globally across concurrent instances. Upgrade to a shared distributed store (e.g., Upstash Redis / Vercel KV) for commercial scale.
2. **Client JWT Token Storage:** The Next.js SPA stores the JWT Bearer token in browser `localStorage` (`bfcc_auth_token`) rather than `HttpOnly` cookies. Migrate to `HttpOnly; Secure; SameSite=Lax` cookies with CSRF protection before commercial multi-tenant launch.
3. **CSP `'unsafe-inline'` Directives:** [frontend/next.config.ts](frontend/next.config.ts) enforces `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, and `Content-Security-Policy`, while currently permitting `'unsafe-inline'` in `script-src` (required for Next.js App Router inline RSC payload bootstrap scripts) and `style-src` (required for Recharts, Radix UI, and Sonner inline style attributes). Moving to per-request dynamic nonces via Next.js middleware removes `'unsafe-inline'` from `script-src`.
4. **Non-Fatal Neon `sslmode` Driver Warning:** Production Vercel `DATABASE_URL` / `DIRECT_URL` retain `sslmode=require`, which causes `pg` (`^8.14.1`) to emit a non-fatal `SECURITY WARNING` to `stderr` on serverless cold starts noting its upcoming `pg@9` alias change. Using `sslmode=verify-full` is verified compatible with Neon, `pg@8.14.1`, and `@prisma/adapter-pg` without warnings.
5. **Major Dependency Upgrades Deferred:** Semver-major and breaking minor upgrades listed in the roadmap below were intentionally deferred to preserve API and runtime stability.
6. **Preview Environment Configuration Pending:** Vercel `Preview` environment variables remain unset on both `student-management-backend` and `student-management-frontend` until an isolated Neon preview database branch and separate preview secrets are provisioned.
7. **Demo Mode Feature Flag:** `NEXT_PUBLIC_ENABLE_DEMO_LOGIN` is enabled strictly for the public evaluation deployment; omit or set it to `"false"` in customer production builds so demo cards and demo password notes do not appear.

---

## Planned Dependency Upgrade Roadmap (Deferred)

Major/minor upgrades were intentionally excluded from the hardening release to avoid breaking production APIs. Execute each upgrade in a dedicated branch with full Vitest + Playwright E2E regression:

| Package | Current | Target Advisory Fix | Compatibility Notes & Required Testing |
|---|---|---|---|
| `zod` (BE & FE) | `^3.24.2` | `zod@^4.x` (`GHSA-mrhx-c7xc-m3w5`) | Major schema API adjustments (`z.flatten()`, `@hookform/resolvers` v5 alignment); re-run all backend schema validation + frontend form validation tests. |
| `next` & `eslint-config-next` | `^15.3.0` | `16.5.2+` (resolves `postcss` & `next` advisories) | Major App Router & config review (`cookies()`, headers, React 19 peer compatibility); re-run `next build`, SSR cookie i18n checks, and full browser matrix. |
| `vitest` (BE devDependency) | `^3.0.9` | `vitest@^5.x` (`tinypool` / `@vitest/mocker`) | Dev/test runner only (not in production bundle); update test runner config cleanly and re-run all 4 suites. |
| `prisma` / `@prisma/client` / `@prisma/adapter-pg` | `^7.10.1` | Latest Prisma 7.x patch when `effect` / `@prisma/config` dependency is updated upstream | Stay on Prisma 7.x (`prisma.config.ts` + `@prisma/adapter-pg`); avoid `prisma@6` downgrade or unverified `prisma@8` RCs; re-verify Neon migrations & SQL CHECK constraints. |
