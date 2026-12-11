# Finxora – 25-Minute Live Demo Script (Enreta Services)

---

## Before the Demo Checklist

- **Browser & Zoom:** Google Chrome or Microsoft Edge at **100% zoom** (1366×768 or 1920×1080).
- **Theme:** Start in **Light Mode** (Ledger warm cream `#F6F3EC` & forest green `#1F5C4A`). You can toggle Dark Mode briefly from the header Moon/Sun icon.
- **Clean State:** Open the User Menu (top-right) → click **`Prepare for demo`** (resets seeded data, resets demo clock, sets ERI failure rate to `0%`, portal up, clears dismissed announcements).
- **Close Distractions:** Close Slack, WhatsApp Web, email tabs, and DevTools.
- **Recommended Windows:**
  - **Window 1 (Normal):** Filer Portal (`/filer/login` — log in as Owner `rajesh@sharmaca.in`, password `Demo@123`).
  - **Window 2 (Normal or Incognito):** Super Admin Portal (`/admin/login` — log in as Super Admin `admin@enreta.in`, password `Demo@123`).

---

## 25-Minute Walkthrough

### a) Filer Signup with OTP & 14-Day Trial (2 min)
- **Account:** Public `/filer/register` (no login).
- **Exact Clicks:** On `/filer/login`, click **Create firm account** → fill Name, Firm Name, Mobile, Email, PAN (`ABCDE1234F`), Password (watch strength meter), check privacy consent → Submit → copy the Email & Mobile OTPs shown in the toast → Verify OTP.
- **Notice:** Instant creation of a new CA firm tenant on a **14-day Trial** (3 members, 25 clients, 500 MB) and the Trial banner at the top of the shell; also auto-creates a `Trial` lead in CRM.
- **Talking Point:** *"A new CA firm can self-onboard in under 60 seconds with PAN format validation, OTP verification, and an immediate 14-day trial."*

### b) Owner Dashboard & Needs-Attention List (2 min)
- **Account:** Owner (`rajesh@sharmaca.in` / `Demo@123`, enter 2FA OTP from toast) on `/filer/dashboard`.
- **Exact Clicks:** Review top KPI cards (`Total clients`, `Draft`, `In Review`, `Approved`, `Filed`, `Verified`, `Processed`) → scroll to **Needs attention** (unverified returns with red ≤5d warning, sent-back returns, demands) → toggle header **AY Selector** (`AY 2025-26` / `AY 2026-27`).
- **Notice:** Dense, distraction-free workspace, upcoming statutory due dates, and clickable KPIs that open filtered views.
- **Talking Point:** *"The firm Owner gets a single morning view of filing bottlenecks, pending e-verifications, and team output."*

### c) Client Master: PAN Validation, Bulk Import & Credential Reveal (3 min)
- **Account:** Owner on `/filer/clients`.
- **Exact Clicks:** Click **Add Client** → enter status `Company` with a `P` PAN (`ABCDE1234F`) to show the 4th-character validation error → cancel → click **Bulk Upload** to show template download & valid/error row preview → click into a client (`/filer/clients/:id`) → click **Reveal** on masked portal password → open `/filer/settings/activity-log`.
- **Notice:** 4th-character PAN rule, duplicate PAN check scoped per tenant, encrypted password auto-hides after 20s, and every reveal is audit-logged.
- **Talking Point:** *"Client portal passwords are encrypted at rest, role-restricted, auto-masked after 20 seconds, and every reveal leaves an audit trail."*

### d) Return Wizard: Form Suggestion, Form 16, AIS Reconciliation & Live Tax (5 min)
- **Account:** Owner on `/filer/returns`.
- **Exact Clicks:** Click **Start Return** → pick a client → check "Has capital gains" to see **ITR-2** auto-suggested with reason → Create → inside `/filer/returns/:id`, click **Import Data** (load prefill/AIS or **Form 16** sample PDF) → open **Reconciliation** step (click **Use AIS value** or **Mark as explained**) → edit Salary/80C and watch the sticky **Live tax** panel compare Old vs New Regime → open **Summary** step to see Validation errors/warnings.
- **Notice:** Pure config-driven tax engine (`src/taxEngine/`), live Old vs New savings banner, and clickable validation items.
- **Talking Point:** *"Preparers import Form 16 and AIS in one click, reconcile mismatches before filing, and get live regime comparison with full computation workings."*

### e) Staff Submits → Reviewer Approves (2 min)
- **Account:** Switch to Staff (`amit@sharmaca.in`), then Reviewer (`priya@sharmaca.in`).
- **Exact Clicks:** As Staff on `/filer/returns/:id`, notice **Approve** is hidden → click **Submit for Review** → switch to Reviewer (`priya@sharmaca.in`) → open the `In Review` return → click **Approve** (or **Send Back** requiring a comment).
- **Notice:** RBAC enforced in both UI (`<Can>`) and service layer; Approved returns become read-only.
- **Talking Point:** *"Maker-checker workflow ensures Staff cannot self-approve or file returns without Reviewer/Owner sign-off."*

### f) Filing, Auto-Retry, Aadhaar OTP E-Verify & 143(1) Intimation (4 min)
- **Account:** Owner (`rajesh@sharmaca.in`).
- **Exact Clicks:** Open User Menu → under **ERI Demo Controls**, set **Failure Rate** to `50%` → on `/filer/returns`, select Approved returns and click **File Selected** (`/filer/filing-queue`) to show auto-retry backoff → set Failure Rate back to `0%` → on a `Filed` return click **E-Verify** → choose **Aadhaar OTP** (enter OTP from toast) → enable **Fast-Forward CPC** in Demo Controls → click **Refresh Status** → view **143(1) Intimation** comparison & download PDF/ITR-V.
- **Notice:** Persistent bulk queue, 15-digit acknowledgement number, 30-day e-verification countdown, and side-by-side "As filed vs As per CPC" 143(1) table.
- **Talking Point:** *"Our ERI integration handles transient portal failures with automatic retries, tracks the 30-day verification window, and reconciles CPC 143(1) intimations."*

### g) Notices, Tasks & Documents (2 min)
- **Account:** Owner on `/filer/notices`, `/filer/tasks`, `/filer/documents`.
- **Exact Clicks:** Show a `139(9)` / `143(1)(a)` notice on `/filer/notices` → open `/filer/tasks` and toggle **Kanban** view → open `/filer/documents` to show client/AY/category folders, PDF preview, and plan storage usage bar.
- **Notice:** Defective returns auto-create `139(9)` notices; generated ITR-Vs and intimations auto-save into IndexedDB Documents.
- **Talking Point:** *"Notices, client documents, and team tasks stay linked to the exact return and assessment year."*

### h) Billing: Upgrade with Coupon, GST Invoice & Read-Only Mode (2 min)
- **Account:** Owner on `/filer/billing`.
- **Exact Clicks:** Click **Upgrade** on Enterprise → apply coupon `FINX20` → show CGST+SGST (or IGST) breakdown → complete mock payment → download GST Invoice PDF → in Demo Controls set **Sub Expiry (days)** to `-10` to show the red **Read-Only Mode** banner (mutating actions blocked, downloads still allowed) → reset via **Prepare for demo** or `30d`.
- **Notice:** Sequential FY GST invoice (`FINX/2026-27/0001`), Indian words total, and service-level `assertWritable()` enforcement.
- **Talking Point:** *"Subscriptions enforce plan limits, generate GST-compliant invoices automatically, and gracefully transition expired firms to read-only export mode."*

### i) Super Admin: Live Plan Price, Suspend Firm, Approvals, Tax Config & Audit Log (2 min)
- **Account:** Super Admin (`admin@enreta.in`) in Window 2.
- **Exact Clicks:** `/admin/plans` (edit Professional price → show it reflects immediately in Filer checkout) → `/admin/filers` (open a firm, show **Suspend** & **Request Support Access** 30-min approval flow) → `/admin/approvals` → `/admin/tax-configuration` (show `AY 2026-27` rules & **Enable for filing** toggles) → `/admin/audit-logs` (filter & Excel export).
- **Notice:** Second-user approval queue, DevOps blocked from client data, and append-only platform audit trail.
- **Talking Point:** *"Enreta's operations team can adjust pricing, manage tax rules, and grant time-boxed support access with full second-user approval."*

### j) Support SLA Escalation (Demo Clock) & CRM Lead Conversion (1–2 min)
- **Account:** Super Admin (`admin@enreta.in`).
- **Exact Clicks:** `/admin/tickets` (open an Urgent ticket, show SLA timers) → open User Menu → click **Demo Clock `+4h`** → refresh `/admin/tickets` to show auto-escalation to `Escalated` → `/admin/leads` (Kanban) → open a `Negotiation` / `Won` lead (`/admin/leads/:id`) → show **Schedule Demo** (`.ics` download) and **Convert to Filer Account** (creates tenant + Invited Owner + GST invoice).
- **Notice:** Demo clock drives SLA breaches and 7-day auto-close; CRM converts leads to paying Filer tenants in one click.
- **Talking Point:** *"Support SLAs and CRM lead-to-customer conversion are built directly into the same back-office platform."*

---

## If Something Goes Wrong (Recovery Cheatsheet)

- **State looks messy / expired / suspended:** Open User Menu → click **`Prepare for demo`** (resets everything while keeping you signed in).
- **ERI filing keeps failing:** Open User Menu → set **Failure Rate** to `0%` and uncheck **Portal Down**.
- **Approval request won't let you approve:** Second-user rule blocks approving your own request — switch to `admin@enreta.in` (or `asha.ops@enreta.in`) on `/admin/login`.
- **Stuck in Read-Only mode:** Set **Sub Expiry (days)** in Demo Controls to `30` or click **`Prepare for demo`**.
- **Accidental blank screen:** Click **Go to dashboard** or **Reload** on the ErrorBoundary screen.

---

## 10-Minute Executive Short Version

Keep these 6 steps:
1. **b)** Owner Dashboard & Needs-Attention (`2 min`)
2. **d)** Return Wizard: Form 16 + AIS Reconciliation + Live Old vs New Tax (`3 min`)
3. **f)** Bulk Filing Queue + Aadhaar OTP E-Verify + 143(1) Intimation (`2 min`)
4. **h)** Billing Upgrade with `FINX20` Coupon + GST Invoice (`1 min`)
5. **i)** Super Admin: Live Plan Price + Tax Config + Audit Log (`1 min`)
6. **j)** Support SLA (`+4h` Demo Clock) + CRM Lead Conversion (`1 min`)

---

## Mere liye notes (Hinglish)

### Har Step ka Simple Summary
- **a) Signup:** Naya CA firm signup dikhao — OTP toast mein hi aata hai, daalte hi 14-day Trial chalu ho jaata hai aur CRM mein ek `Trial` lead bhi ban jaati hai.
- **b) Dashboard:** Rajesh Sharma (Owner) se login karke dikhao ki ek hi screen pe sab dikhta hai — kitne Draft, kitne In Review, aur kis return ka e-verify pending hai (red badge ≤5 din).
- **c) Clients:** Company status ke saath `P` wala PAN daal ke dikhao ki system turant 4th-letter error pakadta hai. Phir client profile pe masked password **Reveal** karke Activity Log mein entry dikhao.
- **d) Return Wizard:** Start Return mein questionnaire se ITR-2 suggest hota hai. Wizard mein Form 16 / AIS import karo, Reconciliation tab mein mismatch fix karo, aur right side mein Live Tax Old vs New savings dikhao.
- **e) Maker-Checker:** Staff (`amit@sharmaca.in`) sirf Submit kar sakta hai, Approve button usko dikhta hi nahi. Reviewer (`priya@sharmaca.in`) aake Approve karta hai.
- **f) E-Filing & E-Verify:** Demo Controls mein Failure Rate `50%` karke dikhao ki ERI fail hone par queue khud 3 baar retry karti hai. Phir `0%` karke Aadhaar OTP se e-verify aur Fast-Forward CPC se 143(1) intimation PDF dikhao.
- **g) Notices, Tasks, Docs:** Defective return se 139(9) notice apne aap banta hai; Kanban task board aur client-wise document folders dikhao.
- **h) Billing:** `FINX20` coupon laga ke upgrade karo aur GST invoice PDF download karo. Phir Sub Expiry `-10d` karke Read-Only mode dikhao aur `Prepare for demo` se wapas normal kar do.
- **i) Super Admin:** Plans mein price badal ke dikhao, Tax Config mein AY toggle aur Audit Log mein immutable trail dikhao.
- **j) Support & CRM:** Demo Clock `+4h` karke ticket escalate hote hue dikhao, aur CRM lead ko ek click mein Filer Account + Invoice mein convert karke dikhao.

### 5 Tricky Questions & Kaise Answer Karein
1. **"Kya yeh abhi Income Tax Portal se live connected hai?"**
   - **Answer:** *"Nahi sir, yeh frontend demo hai — ERI, Aadhaar OTP, aur payment gateway abhi realistic mock adapters par chal rahe hain, lekin architecture aisa banaya hai ki backend API aate hi sirf `eriClient.js` aur `mockGateway.js` swap honge, baaki poora UI aur tax engine same rahega."*
2. **"Tax rates aur AY 2026-27 / TY 2026-27 kitne accurate hain?"**
   - **Answer:** *"AY 2025-26 aur AY 2026-27 ke slabs aur 87A rules config files mein dale gaye hain, aur har saal par 'Rates pending verification' flag hai taaki Enreta ki Tax Compliance team Admin portal se verify karke sign-off kar sake."*
3. **"Client ke Income Tax portal passwords kitne safe hain?"**
   - **Answer:** *"Demo mein Web Crypto AES-GCM se encrypt aur masked rakha hai, par production mein encryption key aur decryption backend KMS/Vault par shift hogi — frontend mein koi key nahi rahegi."*
4. **"Agar client ka data leak ho gaya ya ek CA firm ne doosri firm ka data dekh liya toh?"**
   - **Answer:** *"Har service session ke `tenantId` se filter hoti hai aur Vitest mein cross-tenant isolation tests pass hain. Production mein yehi isolation database row-level security / backend middleware par enforce hogi."*
5. **"Isko production-ready backend ke saath live karne mein kitna time lagega?"**
   - **Answer:** *"Exact date scope aur ERI sandbox approval par depend karti hai, par frontend, tax engine, RBAC design, aur workflows ready hain — main backend kaam PostgreSQL schema, auth/KMS, payment webhook, aur ERI integration hai."*
