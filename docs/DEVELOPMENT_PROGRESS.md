# Finxora – Development Progress Tracker

- **Project Name:** Finxora (Enreta Services Private Limited)
- **Current Phase:** Module 12 Part B2 Complete (M0–M12 Complete)
- **Next Module:** Production Backend Integration / Demo Review

## Completed Modules

- [x] **M0 & M1:** React + Vite + Tailwind v4, Ledger theme (light & dark), full UI kit, `FilerLayout` & `AdminLayout`
- [x] **M2 & M3:** Auth, RBAC (`permissions.js`, `RouteGuard`, `<Can>`), Tenancy, Team (`/filer/settings/team`), Audit Log (`/filer/settings/activity-log`)
- [x] **M4 – Client Master:** Web Crypto (`crypto.js`), `clientService.js`, 18 seeded clients/tenant, `/filer/clients`, `/filer/clients/:id`, Bulk CSV/XLSX upload, global `/` search
- [x] **M6 – Tax Engine & Tax Calculator:** Pure `src/taxEngine/` (10 Vitest tests), `/filer/tax-computation`, Ledger PDF export
- [x] **M5 – Return Preparation Wizard:** `returnService.js`, `StartReturnModal`, `/filer/returns`, `/filer/returns/:id` (autosave, cross-tab lock, workflow, draft PDF), 5 Vitest tests
- [x] **M8 – Mock ERI Integration:** `eriClient.js`, `filingService.js`, `/filer/filing-queue`, E-Verify, 143(1) Intimation, `/admin/eri-monitor`, Demo Controls, 5 Vitest tests
- [x] **M10 – Filer Dashboard, Notifications, Messaging & Reports:** `/filer/dashboard`, Bell + `/filer/notifications`, `messagingService.js`, `/filer/reports` (Excel + PDF), 5 Vitest tests
- [x] **M9 – Notices, Documents & Tasks:** `/filer/notices`, `/filer/notices/:id`, `blobStore.js` (IndexedDB), `/filer/documents`, `/filer/tasks` (List + Kanban), 5 Vitest tests
- [x] **M7 – Data Import, Reconciliation & Validation:** `form16Parser.js`, `capitalGains.js`, `reconciliation.js`, Validation Engine (`rules.js`, `validateReturn.js`), Extended `itrJson.js` (`ajv`), 7 Vitest tests
- [x] **M11 – Subscription, Billing & GST Invoices:** `billingConfig.js`, DB-backed `plans.js`, `billingService.js`, `mockGateway.js`, `/filer/billing`, `gstInvoicePdf.js`, `assertWritable()` read-only guard, 6 Vitest tests
- [x] **M12 Part A – Super Admin Back-Office (Complete):**
  - **Section A (Staff Roles, Users & Approvals):** `staffRoleService.js` (15 modules × 7 actions, 11 seeded SRS roles, DevOps restricted from Filer data, immutable Super Admin, role delete guard), `/admin/roles-permissions`, `/admin/staff`, `/admin/approvals`, `useAdminPermission`, `<AdminCan>`, `RouteGuard`, permission-filtered `AdminLayout`, Vitest suite (`m12PartAAdmin.test.js`)
  - **Section B (Admin Dashboard):** `/admin/dashboard` (`AdminDashboardPage.jsx` w/ KPIs, 3 Recharts charts, expiring soon & failed payments)
  - **Section C (Filer Accounts + Leftovers):** `adminFilerService.js`, `/admin/filers`, `/admin/filers/:id` (usage, plan/overrides, 30-min approval-gated support access without password decryption, extend validity, close account w/ 30-day read-only ZIP export, suspend/reactivate + login block)
  - **Section D (Plans, Coupons, Subscriptions & Payments + Leftovers):** `adminBillingService.js`, `/admin/plans` (live plan editor, >30% approval-gated coupons + usage stats), `/admin/subscriptions` & `/admin/payments` (orders, Failed Payments tab, Excel export, invoice PDF download, approval-gated refunds), Vitest suite (`m12SectionCD.test.js`)
  - **Section E (Templates, Announcements & Platform Settings):** `adminTemplateService.js` (`/admin/templates` w/ variable chips, unknown-var warning, version restore; `/admin/announcements` w/ audience & date-range Filer banners + per-user dismissal), `platformSettingsService.js` (`/admin/settings` wired to session timeout, upload limit, grace period, requireApproval, maintenance banner)
  - **Section F (Tax Configuration):** `taxConfigService.js`, `/admin/tax-configuration` (read-only rule viewer, DB-backed Mark Verified for Tax Content/Super Admin, AY/ITR form filing toggles synced with Filer AY selector & Start Return)
  - **Section G (Platform Audit Trail):** Append-only `auditService.js` (`getPlatformAuditLogs`), `/admin/audit-logs` (actor/tenant/action/date filters + Excel export), Vitest suite (`m12LeftoversEFG.test.js`)

- [x] **M12 Part B1 – Customer Support & Helpdesk:**
  - `clock.js` (`now()` w/ DB offset + Demo Controls `+1h / +4h / +1d / Reset`)
  - `ticketService.js` (SLA engine w/ pause in Waiting for Customer, 80% at-risk & 100% breach auto-escalation + deduped notifications, 7-day reopen & auto-close, ordered Round-robin/Least-open assignment rules, merge, CSAT, saved replies, IndexedDB attachments, strict internal-note stripping for Filer, Support Agent `Assigned to me` scope)
  - Filer side: `/filer/help` (`FilerHelpPage.jsx`), `/filer/support` (`FilerSupportPage.jsx`), `/filer/support/:id` (`FilerTicketDetailPage.jsx`)
  - Admin side: `/admin/tickets` (`AdminTicketsPage.jsx`), `/admin/tickets/:id` (`AdminTicketDetailPage.jsx`), `/admin/tickets/settings` (`AdminTicketSettingsPage.jsx`), `/admin/tickets/reports` (`AdminTicketReportsPage.jsx`), Support KPIs on `AdminDashboardPage.jsx`, 22 seeded tickets & L1/Billing teams
  - Vitest suite (`m12SupportHelpdesk.test.js`)

- [x] **M12 Part B2 – Lead & Sales Management (CRM – Complete):**
  - **Sections A–D:** `leadService.js` (duplicate detection + merge/override, ordered Round-robin/Least-open assignment rules w/ Sales Manager fallback, Sales Exec `Assigned to me` scope, self-signup `Trial` lead hook, bulk CSV/XLSX import, `Sim WA Lead` / `Sim Email Lead`), `/request-demo` & `/contact` w/ UTM capture, `/admin/leads` (Kanban + List), `/admin/leads/settings`
  - **Sections E, F, H:** Log Call/Meeting/Note, Send Email/WhatsApp via `messagingService` (`{{leadName}}`, `{{firmName}}`, `{{agentName}}`, `{{demoTime}}`), Schedule Demo w/ downloadable IST `.ics` & 1h-before reminder, Offer & >15% discount approval queue, Convert to Filer Account (tenant + Invited Owner + subscription + GST invoice + bidirectional link + double-conversion guard + `Trial` → `Won` on first payment), 42 seeded leads
  - **Section G (Targets, Reports & Dashboard KPIs):** `/admin/leads/targets` (`AdminLeadTargetsPage.jsx` w/ Copy Last Month & audit log, Sales Exec read-only progress bars on `/admin/leads`), `/admin/leads/reports` (`AdminLeadReportsPage.jsx` w/ filters, Excel export, funnel %, pro-rated targets vs actuals, revenue chart, lost reasons, Marketing-only source/campaign report), clickable Sales KPIs on `AdminDashboardPage.jsx`, Vitest suite (`m12CrmLeads.test.js` – 13 tests)

## Pending Modules

- None (All M0–M12 modules complete)
