# Finxora – SaaS Income Tax Return (ITR) Filing Demo

Finxora is a multi-tenant, frontend-only SaaS demonstration of an Indian Income Tax Return (ITR) filing platform built for **Enreta Services Private Limited**. It includes two role-gated portals in a single application: a **Filer Portal** (`/filer`) for CA firms and tax practitioners, and a **Super Admin Portal** (`/admin`) for Enreta's internal operations, support, finance, compliance, and sales teams.

> **Demo Disclaimer:** This is a frontend-only demonstration using browser-local mock persistence (`localStorage` + `IndexedDB`). It is **not** connected to the Income Tax Department (ITD), ERI, UIDAI, or any live payment gateway.

---

## Tech Stack

- **Framework:** React 19 (JSX) + Vite 8 + React Router DOM 7
- **Styling:** Tailwind CSS v4 (`@theme` Ledger Light/Dark design tokens) + Lucide React icons
- **Charts & Exports:** Recharts, `jspdf` + `jspdf-autotable`, SheetJS (`xlsx`), `jszip`
- **Imports & Validation:** `papaparse` (CSV), `pdfjs-dist` (Form 16 PDF text extraction), `ajv` (ITR JSON schema validation)
- **Testing & Linting:** Vitest 5, `@testing-library/react`, `jsdom`, `oxlint`

---

## Install & Run

Run all commands inside the `frontend/` directory:

```bash
cd frontend
npm install       # Install dependencies
npm run dev       # Start Vite dev server (default http://localhost:5173)
npm test          # Run Vitest suite (15 files, 95 tests)
npm run lint      # Run oxlint
npm run build     # Build production bundle into dist/
```

---

## Folder Structure (2 Levels)

```text
frontend/
├── docs/                  # Project progress, architecture, demo script & handover docs
├── public/                # Static assets
├── dist/                  # Vite production build output
└── src/
    ├── app/               # Router configuration (React.lazy) and route smoke tests
    ├── assets/            # App assets
    ├── components/        # Reusable Ledger UI kit, ErrorBoundary, NotFoundPage, RouteGuard
    ├── constants/         # Routes, RBAC permissions, billing config, statutory due dates
    ├── contexts/          # AppContext (AY, theme), AuthContext (session, timeout), ToastContext
    ├── features/          # Feature modules split by portal (filer/, admin/, public/)
    ├── hooks/             # usePermission and useAdminPermission hooks
    ├── layouts/           # PortalShell, FilerLayout, AdminLayout
    ├── services/          # Mock backend services (db, seed, auth, clients, returns, eri, billing, support, crm, admin)
    ├── styles/            # Ledger theme CSS tokens (variables.css)
    ├── taxEngine/         # Pure framework-free Indian tax computation engine & year-wise rules
    └── utils/             # Demo clock (clock.js)
```

---

## Demo Accounts

All seeded demo accounts use password **`Demo@123`** (or one-click login from the Demo Accounts panel on `/filer/login` and `/admin/login`).

### Filer Portal (`/filer/login`)

| Firm | Role | Login Email | Password | What This Role Can Do |
| --- | --- | --- | --- | --- |
| Sharma & Associates | **Owner** (2FA OTP shown in toast) | `rajesh@sharmaca.in` | `Demo@123` | Full firm access: clients, credentials reveal, returns prepare/approve/file, notices, docs, tasks, reports, team management, billing/invoices, activity log, Demo Controls |
| Sharma & Associates | **Reviewer** | `priya@sharmaca.in` | `Demo@123` | All firm clients, returns prepare/approve/file, notices, documents, tasks, all firm reports; credentials reveal only if Owner toggle is enabled |
| Sharma & Associates | **Staff** | `amit@sharmaca.in` | `Demo@123` | Create/edit clients, prepare & submit returns (cannot approve), file only if Owner toggle is enabled, assigned notices & tasks only, own-work dashboard/reports |
| Mehta Tax Consultants | **Owner** (2FA OTP shown in toast) | `vikram@mehtatax.in` | `Demo@123` | Same Owner capabilities, isolated to Mehta Tax Consultants (`tenant_mehta`) |
| Mehta Tax Consultants | **Reviewer** | `sneha@mehtatax.in` | `Demo@123` | Reviewer capabilities isolated to `tenant_mehta` (credentials reveal enabled) |
| Mehta Tax Consultants | **Staff** | `karan@mehtatax.in` | `Demo@123` | Staff capabilities isolated to `tenant_mehta` |

### Super Admin Portal (`/admin/login`)

| Role | Name | Login Email | Password | What This Role Can Do |
| --- | --- | --- | --- | --- |
| **Super Admin** (2FA OTP shown in toast) | Enreta Super Admin | `admin@enreta.in` | `Demo@123` | Full access to all 15 admin modules, approvals, Demo Controls |
| **Admin/Operations Manager** | Asha Menon | `asha.ops@enreta.in` | `Demo@123` | Dashboard, Filer Accounts, Subscriptions, Plans, Coupons, Tickets, Leads, Staff, Roles, Audit Log, Settings |
| **Sales Manager** | Rohan Joshi | `rohan.sales@enreta.in` | `Demo@123` | All Leads, Lead Assignment Rules, Monthly Targets, CRM Reports, Dashboard |
| **Sales Executive** | Kavita Rao | `kavita.sales@enreta.in` | `Demo@123` | Own assigned leads (`Assigned to me`), log calls/meetings/demos/offers, read-only own targets |
| **Sales Executive** | Sandeep Kulkarni | `sandeep.sales@enreta.in` | `Demo@123` | Own assigned leads (`Assigned to me`), log calls/meetings/demos/offers, read-only own targets |
| **Support Manager** | Suresh Iyer | `suresh.sup@enreta.in` | `Demo@123` | All Support Tickets, SLA/Assignment Rules, Support Reports, ERI Monitor, Filer Accounts (View) |
| **Support Agent** (L1) | Divya Pillai | `divya.sup@enreta.in` | `Demo@123` | Only tickets assigned to her (`Assigned to me`) |
| **Support Agent** (L1) | Arjun Nair | `arjun.sup@enreta.in` | `Demo@123` | Only tickets assigned to him (`Assigned to me`) |
| **Onboarding/Customer Success** | Nikhil Verma | `nikhil.cs@enreta.in` | `Demo@123` | Filer Accounts (View/Edit), Tickets, Leads (View) |
| **Finance/Accounts** (Billing Support) | Meena Shah | `meena.fin@enreta.in` | `Demo@123` | Subscriptions & Payments, Refunds (approval-gated), Plans, Coupons, Billing tickets |
| **Tax Content & Compliance** | CA Siddharth | `siddharth.tax@enreta.in` | `Demo@123` | Tax Configuration (including **Mark Verified**), Templates & Announcements |
| **Marketing** | Pooja Bhatia | `pooja.mkt@enreta.in` | `Demo@123` | Coupons, Templates & Announcements, Lead-Source & Campaign/UTM Report only (blocked from leads list) |
| **Technical/DevOps** | Arjun Dev | `arjun.dev@enreta.in` | `Demo@123` | ERI Monitor, Audit Log, Settings (strictly blocked from Filer tenant/client data) |
