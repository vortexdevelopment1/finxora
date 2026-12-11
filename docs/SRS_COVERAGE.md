# Finxora – SRS Coverage Matrix

Honest status mapping for every SRS section against the current Finxora frontend demo.

- **Built:** Implemented end-to-end in UI + service layer (browser-local persistence).
- **Mocked:** Works in the demo using simulated external gateways/data (ERI, OTP, payments, email/WhatsApp).
- **Partial:** Core workflow built, with simplified/basic support for edge cases.
- **Not in demo:** Out of scope for this frontend-only demonstration.

---

## Section 4 – Filer Portal Functional Modules

| SRS | Module | Status | Route(s) | Notes |
| --- | --- | --- | --- | --- |
| **4.1** | Filer Authentication, Signup, OTP, 2FA & Lockout | **Mocked** | `/filer/login`, `/filer/register`, `/filer/forgot-password` | Signup, OTP (shown in toast), Owner 2FA, 5-attempt lockout, 30-min inactivity timeout, and Logout All Devices work via `localStorage`. |
| **4.2** | Multi-Tenancy, RBAC & Team Management | **Built** | `/filer/settings/team`, `/filer/settings/activity-log` | Strict `tenantId` filtering, Owner/Reviewer/Staff RBAC (`permissions.js`), Owner toggles, plan member limits, and invite links. |
| **4.3** | Filer Dashboard & Due Dates | **Built** | `/filer/dashboard` | Role-scoped KPIs, Needs Attention list, statutory due dates, Recharts charts, notices/tasks widgets, and recent activity. |
| **4.4** | Client Master & Bulk Import | **Built** | `/filer/clients`, `/filer/clients/:id` | 4th-char PAN rule, tenant-scoped duplicate PAN check, CSV/XLSX bulk upload, AES-GCM masked credentials (demo key), mock ERI consent OTP. |
| **4.5** | Return Preparation Wizard (ITR-1 to ITR-7) | **Partial** | `/filer/returns`, `/filer/returns/:id` | ITR-1..4 full wizard + autosave + cross-tab lock + Maker-Checker workflow; ITR-5/6/7 have basic demo-level P&L/flat-rate support. |
| **4.6** | Tax Computation Engine & Regime Comparator | **Built** | `/filer/tax-computation`, `/filer/returns/:id` | Pure `src/taxEngine/` for `AY 2025-26`, `AY 2026-27`, `TY 2026-27` with 87A, marginal relief, surcharge, cess, 234A/B/C/F, workings, and PDF export. |
| **4.7** | Data Import (Form 16, AIS, 26AS, Prefill, CG) | **Mocked** | `/filer/returns/:id` | Form 16 PDF regex parser (`pdfjs-dist`), broker CSV/XLSX capital gains w/ grandfathering, and deterministic mocked AIS/26AS/Prefill. |
| **4.8** | AIS / 26AS Reconciliation & Validation Engine | **Built** | `/filer/returns/:id` | Category-wise AIS/26AS reconciliation (±₹100 tolerance), rule-based error/warning validation, and `ajv` ITR JSON schema validation. |
| **4.9** | E-Filing, Bulk Queue, E-Verify & 143(1) Intimation | **Mocked** | `/filer/filing-queue`, `/filer/returns/:id` | Simulated ERI client with configurable failure rate, 3x auto-retry, persistent bulk queue, Aadhaar OTP/EVC/DSC/ITR-V, and 143(1) PDF. |
| **4.10** | Notices Register & Response | **Mocked** | `/filer/notices`, `/filer/notices/:id` | Auto-created `139(9)` / demand notices, mocked portal fetch, response/154 filing, and linked revised return creation. |
| **4.11** | Documents Repository | **Built** | `/filer/documents`, `/filer/clients/:id` | IndexedDB blob storage, drag-and-drop upload (PDF/JPG/PNG/XLSX/CSV), auto-saved generated PDFs, preview, and plan storage limits. |
| **4.12** | Tasks & Kanban Board | **Built** | `/filer/tasks` | List and drag-and-drop Kanban board, filters, quick-create from client/return/notice, Staff scoped to assigned tasks. |
| **4.13** | Notifications & Mock Email/WhatsApp Messaging | **Mocked** | `/filer/notifications`, `/filer/settings/notifications`, `/filer/settings/messages` | In-app bell, deduped reminder job, per-event channel preferences, and mocked Email/WhatsApp delivery log. |
| **4.14** | Filer Reports & Exports | **Built** | `/filer/reports` | Year-wise filing, refund/demand, team productivity, pending verification, and notices reports with Excel & PDF exports. |
| **4.15** | Subscription, Billing, Coupons & GST Invoices | **Mocked** | `/filer/billing`, `/filer/subscription` | Pro-rata upgrades, CGST+SGST/IGST, coupon/referral discounts, mock gateway, sequential GST invoice PDFs, grace & read-only mode. |

---

## Section 5 – Super Admin Portal Modules

| SRS | Module | Status | Route(s) | Notes |
| --- | --- | --- | --- | --- |
| **5.1** | Admin Auth, Staff Users, Roles & Approval Queue | **Built** | `/admin/login`, `/admin/staff`, `/admin/roles-permissions`, `/admin/approvals` | 15 modules × 7 actions, 11 seeded SRS roles, immutable Super Admin, DevOps blocked from Filer data, second-user approvals. |
| **5.2** | Super Admin Dashboard | **Built** | `/admin/dashboard` | Platform KPIs, Recharts weekly signups/monthly revenue/plan charts, Support KPIs, and clickable CRM Sales KPIs. |
| **5.3** | Filer Account Management & Support Access | **Built** | `/admin/filers`, `/admin/filers/:id` | Search/filter, suspend/reactivate, extend validity, close account (30-day ZIP export), and approval-gated 30-min support access. |
| **5.4** | Plans, Coupons, Subscriptions & Payments | **Built** | `/admin/plans`, `/admin/subscriptions`, `/admin/payments` | Live plan editor, >30% approval-gated coupons + usage stats, failed payments tab, Excel export, and approval-gated refunds. |
| **5.5** | ERI API Monitoring | **Mocked** | `/admin/eri-monitor` | Success rate, error code breakdown, latency, hourly telemetry, masked request/response logs, and Portal Status toggle. |
| **5.6** | Tax Configuration & Filing Controls | **Built** | `/admin/tax-configuration` | Read-only rule viewer, DB-backed Mark Verified (Tax Content / Super Admin), and AY/ITR form filing enable toggles. |
| **5.7** | Templates, Announcements & Platform Settings | **Built** | `/admin/templates`, `/admin/announcements`, `/admin/settings` | Versioned templates w/ restore, targeted Filer banners, and live settings (session timeout, upload MB, grace days, discount limit). |
| **5.8** | Platform Audit Trail | **Built** | `/admin/audit-logs` | Append-only platform-wide log with actor/tenant/action/date filters and Excel export. |

---

## Section 6 – Support Helpdesk & CRM Modules

| SRS | Module | Status | Route(s) | Notes |
| --- | --- | --- | --- | --- |
| **6.1** | Filer Help Centre & Support Tickets | **Built** | `/filer/help`, `/filer/support`, `/filer/support/:id` | Searchable FAQs, guides, coming-soon videos, raise ticket w/ attachments, 7-day reopen, CSAT rating, internal notes hidden. |
| **6.2** | Admin Support Queue, SLAs & Escalations | **Built** | `/admin/tickets`, `/admin/tickets/:id`, `/admin/tickets/settings` | Demo-clock SLA timers (pause in Waiting for Customer), 80% at-risk, breach escalation, 7-day auto-close, merge, ordered assignment rules. |
| **6.3** | Support Reports | **Built** | `/admin/tickets/reports` | Open/overdue counts, FR & resolution SLA %, agent performance, CSAT, and Excel export. |
| **6.4** | CRM Lead Capture, Deduplication & Pipeline | **Built** | `/request-demo`, `/contact`, `/admin/leads`, `/admin/leads/:id`, `/admin/leads/settings` | Public UTM forms, self-signup Trial hook, normalized duplicate detection, ordered assignment, calls/meetings/demos/`.ics`/offers/conversion. |
| **6.5** | CRM Targets & Sales Reports | **Built** | `/admin/leads/targets`, `/admin/leads/reports` | Monthly executive targets (copy last month), pro-rated targets vs actuals, funnel %, revenue chart, Marketing-only source report. |

---

## Sections 7–10 – Non-Functional & Cross-Cutting

| SRS | Area | Status | Route / Location | Notes |
| --- | --- | --- | --- | --- |
| **7** | Security & Encryption | **Partial** | `src/services/crypto.js`, `authService.js` | Demo AES-GCM key in frontend code; real password hashing, KMS keys, and JWT/httpOnly cookies require a backend. |
| **8** | UI/UX, Ledger Theme & Accessibility | **Built** | `src/styles/variables.css`, `Modal.jsx`, `ErrorBoundary.jsx` | Ledger light/dark tokens, responsive layout, focus-trapped modals, `ErrorBoundary`, and 404 pages. |
| **9** | Performance & Code Splitting | **Built** | `src/app/router.jsx` | Route-level `React.lazy` + `Suspense` reduced initial JS bundle by 64% (`2,913 kB` → `1,038 kB`). |
| **10** | Testing & Documentation | **Built** | `src/services/__tests__/`, `src/app/__tests__/`, `docs/` | 15 Vitest files (95 tests including 7-role route smoke tests), `oxlint` (0 errors), and handover documentation. |
