# Finxora – Known Limitations & Demo Boundaries

This document lists everything that is mocked, simplified, or out of production scope in the current frontend-only demonstration.

---

## 1. Mocked / Non-Production Components

1. **No Backend Server or Database:** All state is stored in browser `localStorage` (`finxora_*` keys) and `IndexedDB` (`finxora_blobs`). Clearing browser site data or switching browsers resets state.
2. **Demo Encryption Key in Frontend Code:** `src/services/crypto.js` uses a static demo AES-GCM key in client-side JavaScript to illustrate masked client portal passwords. In production, encryption keys and decryption must reside exclusively on the server (KMS / Vault).
3. **Mocked ITD / ERI Integration (`src/services/eri/eriClient.js`):**
   - Return submission, 15-digit acknowledgement numbers, AIS/26AS/Prefill data, CPC `143(1)` intimations, and notice fetches are simulated locally.
   - E-verification (Aadhaar OTP, Bank/Demat EVC, Net Banking, DSC) uses mocked OTPs shown in toast notifications.
4. **Mocked Payment Gateway (`src/services/payments/mockGateway.js`):**
   - UPI, Card, Net Banking, Wallet, and UPI AutoPay mandates are simulated with a demo outcome selector (`Success`, `Failure`, `Pending`). No real money is charged.
5. **Mocked Email & WhatsApp (`src/services/messagingService.js`):**
   - Outbound OTPs, receipts, ticket replies, and CRM demo invites are logged locally in `localStorage` with simulated delivery status; no real emails or WhatsApp messages are sent.
6. **Tax Rules Marked Pending Verification:**
   - `AY 2025-26`, `AY 2026-27`, and especially `TY 2026-27` default to `verified: false` (`"Rates pending verification"` badge) until Enreta's Tax Content & Compliance team verifies and signs off against Finance Act notifications.
   - ITR-5, ITR-6, and ITR-7 use simplified demo-level flat-rate computation; capital loss set-off/carry-forward is displayed for information only.
7. **Browser-Side Client/Staff Permission Enforcement:**
   - RBAC (`permissions.js`, `staffRoleService.js`) and tenancy filtering (`tenantId`) are enforced in frontend services and UI guards; real multi-tenant security requires server-side enforcement.

---

## 2. Out of V1 Demo Scope

- Real ERI registration, digital signature (DSC) USB token bridge, and ITD schema XSD/JSON submission.
- Live payment gateway (Razorpay/Cashfree/Stripe) and automated GST e-invoicing (IRP/IRN).
- Automated bank feed / broker OAuth integrations (currently CSV/XLSX import).
- Multi-branch CA firm hierarchies and automated Tally/Zoho Books sync.

---

## 3. Remaining `oxlint` Warnings (0 Errors, 98 Warnings)

`npm run lint` passes with **0 errors** and **98 warnings** across 164 files. These warnings are safe and left as-is:
- **`react(only-export-components)`** in `router.jsx`, `RouteLoader.jsx`, and `contexts/` (`AuthContext.jsx`, `AppContext.jsx`, `ToastContext.jsx`): Vite Fast Refresh advisories caused by exporting hooks/config alongside components; zero runtime or production build impact.
- **`react-hooks(exhaustive-deps)`** on `useMemo(..., [..., tick])` across list/detail pages: `tick` is an intentional manual-refresh counter used to re-read synchronous `localStorage` data after mutations.
- **`react(set-state-in-effect)` / `react(preserve-manual-memoization)`** in `ReturnWizardPage.jsx`, `FilingQueuePage.jsx`, `ClientProfilePage.jsx`, `ClientFormModal.jsx`, and `TaxCalculatorPage.jsx`: existing mount/sync effects left untouched to preserve wizard lock and queue auto-resume behaviour.
