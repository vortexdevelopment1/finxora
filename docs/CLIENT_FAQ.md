# Finxora – Client FAQ (Enreta Services)

### 1. Is this connected to the live Income Tax Department (ITD) portal?
No. This is a frontend-only SaaS demo. E-filing, AIS/26AS/Prefill fetches, Aadhaar OTP e-verification, and CPC 143(1) intimations are simulated by a swappable mock ERI adapter (`src/services/eri/eriClient.js`).

### 2. Where is the data stored right now?
All firm records, clients, returns, billing orders, tickets, and CRM leads are stored locally in your browser's `localStorage` (`finxora_*` keys), and uploaded/generated PDFs are stored in browser `IndexedDB`. Nothing is sent to an external server.

### 3. How will live ERI (E-Return Intermediary) integration work in production?
Enreta must obtain/use an authorized ERI registration and ITD API credentials. Our `eriClient.js` boundary is isolated from the UI, so it can be replaced with backend REST calls to a secure server-side ERI proxy without rewriting the Return Wizard or Filing Queue.

### 4. Can we change subscription plan prices and limits without a developer?
Yes. Super Admin or Finance staff can edit plan yearly prices, member/client/storage limits, and feature switches live from `/admin/plans`, and changes reflect immediately in Filer checkout.

### 5. How secure are client Income Tax portal passwords?
In this demo, passwords are encrypted in the browser using Web Crypto AES-GCM with a static demo key and masked by default (auto-hiding 20 seconds after reveal, with an audit log entry). In production, encryption keys and decryption must move to a backend KMS/Vault so no key ever exists in frontend code.

### 6. Are the income tax slabs and calculations production-verified?
`AY 2025-26` and `AY 2026-27` slabs, standard deductions, 87A rebate + marginal relief, surcharge, cess, and capital gains rates are implemented in `src/taxEngine/rules/`, and `TY 2026-27` is a placeholder awaiting Finance Act 2026 confirmation. All years start with `"Rates pending verification"` until Enreta's Tax Content & Compliance team marks them verified in `/admin/tax-configuration`.

### 7. Can one CA firm ever see another CA firm's clients or returns?
No. Every Filer service filters strictly by the logged-in user's session `tenantId` (verified by Vitest tenancy isolation tests). In production, this will be backed by database-level tenant isolation and JWT claims.

### 8. What happens if an Enreta Support Agent needs to troubleshoot a firm's data?
When `"Require approval"` is enabled in `/admin/settings`, Support staff must request access on `/admin/filers/:id`, a second admin must approve it in `/admin/approvals`, and the grant automatically expires after 30 minutes. Every view is audit-logged, and client portal passwords are never revealed. `Technical/DevOps` users are blocked from Filer data entirely.

### 9. Does the demo support GST invoicing and Indian tax compliance?
Yes. Checkout calculates pro-rata upgrades, applies coupons/referrals, splits CGST 9% + SGST 9% (intra-state) vs IGST 18% (inter-state), generates sequential financial-year invoice numbers (`FINX/2026-27/0001`), and exports a Ledger-styled GST invoice PDF.

### 10. What happens when a CA firm's subscription expires or their account is closed?
After expiry, the firm enters a configurable grace period (default 7 days), then switches to Read-Only mode (viewing/downloading allowed; creating/editing/filing/uploading blocked at the service layer). Closed accounts give the Firm Owner 30 days of read-only access to download a full ZIP export (`clients.csv`, `returns.json`, and documents) before login is blocked.

### 11. Can we customize Email/WhatsApp templates and run platform announcements?
Yes. `/admin/templates` provides versioned templates with live preview, unknown-variable warnings, and one-click restore. `/admin/announcements` lets you publish targeted banners by plan, firm, and date range.

### 12. What is needed to go live with a real backend?
1. Backend API + PostgreSQL database with multi-tenant `tenant_id` isolation.
2. Production authentication (hashed passwords, JWT/httpOnly cookies, SMS/email OTP) and KMS/Vault for client credentials.
3. Server-side ERI integration & DSC signing flow.
4. Live payment gateway (Razorpay/Cashfree) with webhook signature verification.
5. Object storage (S3/GCS) for documents and SMTP/WhatsApp Business API integration.

### 13. How long will it take to build the backend and go live?
The timeline depends on the final production scope, ERI sandbox/production approval from ITD, and payment gateway KYC. Because the frontend UI, `src/taxEngine/`, RBAC matrix, and service contracts are already built, the core engineering work focuses on: database schema & migrations, auth/KMS, ERI proxy, payment webhooks, and deployment/security testing.
