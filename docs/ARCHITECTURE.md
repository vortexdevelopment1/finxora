# Finxora – Frontend Architecture

Finxora is structured as a modular, feature-based React SPA with strict separation between **UI components**, **business services**, **pure tax computation**, and **browser-local mock persistence**.

---

## 1. System Layers

```mermaid
flowchart TB
    UI["Pages & Components (features/filer, features/admin, features/public)"]
    Guards["Guards & Contexts (RouteGuard, AuthContext, AppContext, usePermission, useAdminPermission)"]
    Services["Domain Services (clientService, returnService, billingService, filingService, noticeService, ticketService, leadService)"]
    Pure["Pure Modules (src/taxEngine/, src/utils/clock.js)"]
    Mocks["Swappable Mock Adapters (eri/eriClient.js, payments/mockGateway.js, messagingService.js)"]
    Store["Browser Persistence (db.js -> localStorage 'finxora_*', blobStore.js -> IndexedDB)"]

    UI --> Guards --> Services
    Services --> Pure
    Services --> Mocks
    Services --> Store
    Mocks --> Store
```

### Key Architectural Foundations
1. **Tenancy Isolation (`tenantId`):** Every Filer service reads `tenantId` from the active `authService.getSession()` — no Filer UI screen passes `tenantId` manually. Two independent CA firms (`tenant_sharma`, `tenant_mehta`) are seeded to demonstrate strict isolation.
2. **Dual-Portal RBAC:**
   - **Filer Portal:** `src/constants/permissions.js` + `usePermission()` + `<Can>` + `RouteGuard` (`Owner`, `Reviewer`, `Staff`, plus Owner-configurable toggles).
   - **Admin Portal:** `src/services/admin/staffRoleService.js` (15 modules × 7 actions + data scope `All records` / `My team` / `Assigned to me`) + `useAdminPermission()` + `<AdminCan>`.
3. **Pure Tax Engine (`src/taxEngine/`):** Zero React or `localStorage` dependencies. Rules live in year-wise config files (`AY2025-26.js`, `AY2026-27.js`, `TY2026-27.js`) and `computeTax` / `compareRegimes` produce line-by-line `workings[]`.
4. **Swappable Integration Adapters:**
   - `src/services/eri/eriClient.js`: Simulates ITD/ERI latency, configurable failure rates, portal-down mode, and masked API telemetry logs.
   - `src/services/payments/mockGateway.js`: Simulates order creation, UPI/Card/NetBanking/Wallet checkout, idempotent webhook processing, and GST invoicing.
   - `src/services/messagingService.js`: Simulates Email and WhatsApp delivery with template rendering and HTML escaping.
5. **Cross-Cutting Controls:**
   - **Demo Clock (`src/utils/clock.js`):** Offset-based `now()` driving ticket SLAs, 7-day auto-close, demo reminders, and subscription expiry demos.
   - **Second-User Approval Queue (`staffRoleService.js`):** Gates sensitive actions (`View Filer client data`, `Issue Refund`, `Change Tenant Plan`, `Approve Coupon > 30%`, `Approve Lead Discount`) when `requireApproval` is enabled.
   - **Append-Only Audit Log (`src/services/auditService.js`):** Exposes only `log`, `getAuditLogs` (tenant-scoped), and `getPlatformAuditLogs` (Admin-only) — no update or delete methods exist.

---

## 2. Moving to a Real Backend

### Service-to-API Mapping

| Frontend Service | Future Backend Endpoints |
| --- | --- |
| `authService.js` | `POST /api/auth/login`, `/signup`, `/verify-otp`, `/2fa`, `/refresh`, `/logout-all` |
| `clientService.js` | `GET/POST/PATCH/DELETE /api/clients`, `POST /api/clients/bulk`, `POST /api/clients/:id/consent` |
| `returnService.js` + `filingService.js` | `GET/POST/PATCH /api/returns`, `POST /api/returns/:id/submit`, `/approve`, `/file`, `/e-verify` |
| `eri/eriClient.js` | Server-side ERI Proxy (`POST /api/eri/submit`, `/ais`, `/26as`, `/prefill`, `/intimation`) |
| `documentService.js` + `blobStore.js` | `POST /api/documents/presign`, `GET/DELETE /api/documents/:id` (S3 / GCS object storage) |
| `noticeService.js` & `taskService.js` | `/api/notices/*`, `/api/tasks/*` |
| `billingService.js` & `mockGateway.js` | `/api/billing/orders`, `POST /api/webhooks/razorpay` (or Stripe/Cashfree), `/api/billing/invoices/:id/pdf` |
| `ticketService.js` & `leadService.js` | `/api/admin/tickets/*`, `/api/admin/leads/*`, `/api/public/leads` |
| `auditService.js` | `GET /api/audit-logs` (server-enforced append-only Postgres table) |

### What Must Move to the Server
- **Authentication & Secrets:** Password hashing (bcrypt/Argon2), JWT/httpOnly cookie sessions, real OTP/2FA delivery, and client portal credential encryption keys (KMS / Vault — never in frontend JS).
- **Authorization & Tenancy:** Row-level `tenant_id` filtering and RBAC/admin permission checks enforced on every API route.
- **Audit Trail:** Server-captured IP, actor, and immutable DB insert-only logs.
- **External Integrations:** ERI digital signature / API keys, Razorpay/payment webhook signature verification, and SMTP/WhatsApp Business API credentials.

### What Can Be Reused As-Is
- **`src/taxEngine/`:** Pure JavaScript computation and year-wise rule configs can run identically in the browser (live preview) and in Node.js (server-side validation).
- **UI Kit & Feature Views:** All Ledger-themed components (`src/components/ui/`), layouts (`PortalShell`), validation schemas (`ajv`), PDF generators (`jspdf`), and Excel/CSV parsers.
