# Finxora Manual Testing Guide – Admin Portal (`/admin`) & Public Pages

Sabhi Admin demo accounts ka password **`Demo@123`** hai. Filer users `/admin` nahi khol sakte.

---

## Public Lead Pages – `/request-demo` & `/contact`
**Kaun use karta hai:** Public (bina login ke).
**Is screen kaam:** Website se demo request aur contact inquiries capture karna aur URL ke UTM params save karna.
**Screen par kya hai:** Name, CA Firm Name, Mobile, Email, City, State, Approx. Clients, Plan of Interest, Message, `Book Demo` / `Send Message` button.
**Kaise kaam karta hai:** Submit karne par CRM (`crm_leads`) mein lead ban jaati hai (ya duplicate milne par merge ho jaati hai), `region` state se derive hota hai, aur `utm_source` / `utm_campaign` / `utm_medium` save hote hain.
**Test cases:**
- [ ] TC-PUB-01: `/request-demo?utm_source=google&utm_campaign=itr26` kholein → form bharkar `Book Demo` dabayein → Expected: Lead ID (e.g. `LD-1043`) dikhta hai.
- [ ] TC-PUB-02: `/admin/leads` par jaakar us lead ko kholein → Expected: `Demo request` source aur `utm_campaign: itr26` dikhta hai.
- [ ] TC-PUB-03: Required `Firm Name` khaali chhodkar submit karein → Expected: Form submit nahi hota.
- [ ] TC-PUB-04: `/contact` par same email se form bharein → Expected: Existing lead mein timeline merge ho jaati hai.
- [ ] TC-PUB-05: `Filer Sign In` link par click karein → Expected: `/filer/login` khulta hai.
**Role-wise difference:** Public page, sabhi ke liye same.
**Demo controls related:** Koi nahi.

---

## Admin Login – `/admin/login`
**Kaun use karta hai:** Public (Enreta internal staff).
**Is screen kaam:** Enreta team ke internal roles se login karna. Super Admin ke liye 2FA OTP step aata hai.
**Screen par kya hai:** Email/Mobile input, Password input, `Sign In` button, aur `Demo Accounts` panel (sabhi 13 Admin accounts ke one-click buttons).
**Test cases:**
- [ ] TC-ALOGIN-01: `admin@enreta.in` + `Demo@123` daalkar `Sign In` karein → toast se 2FA OTP daalein → Expected: `/admin/dashboard` khulta hai.
- [ ] TC-ALOGIN-02: `divya.sup@enreta.in` (Support Agent) se login karein → Expected: Bina 2FA ke `/admin/dashboard` khulta hai aur sidebar mein sirf `Dashboard`, `Approvals`, `Tickets` dikhte hain.
- [ ] TC-ALOGIN-03: Filer account (`rajesh@sharmaca.in`) se Admin login try karein → Expected: Login block hota hai.
- [ ] TC-ALOGIN-04: 5 galat password daalein → Expected: 15-min account lock hota hai.
- [ ] TC-ALOGIN-05: `/design-system` kholein → Expected: Ledger Light/Dark component preview dikhta hai.
**Role-wise difference:** Super Admin ko 2FA OTP lagta hai; baaki staff roles ko nahi.
**Demo controls related:** `Prepare for demo`.

---

## Super Admin Dashboard – `/admin/dashboard`
**Kaun use karta hai:** Sabhi Admin roles jinke paas `Dashboard` `View` hai.
**Is screen kaam:** Platform health, subscriptions, revenue, ERI telemetry, Support KPIs, aur CRM Sales KPIs ek jagah dikhana.
**Screen par kya hai:**
- **11 Platform KPI Cards:**
  1. `Total Filer Accounts`: Platform par total tenants (`tenants.length`). Naya signup/conversion par `+1` badhta hai.
  2. `Active Paid`: Paid active firms (not Trial/Grace/Expired). Upgrade/conversion par badhta hai.
  3. `On Trial`: Trial plan firms. Naye self-signup par badhta hai.
  4. `In Grace`: Grace period wali firms.
  5. `Expired`: Grace ke baad Read-Only firms.
  6. `New Signups (Mo)`: Is mahine sign up hui firms.
  7. `MRR`: Monthly Recurring Revenue (`sum(yearlyPrice) / 12` active paid firms ka).
  8. `ARR`: Annual Recurring Revenue (`sum(yearlyPrice)` active paid firms ka). Plan price badalne ya firm upgrade hone par badalta hai.
  9. `Renewals (30d)`: Agle 30 din mein expire hone wali firms.
  10. `Filed (AY)`: Selected AY mein poore platform par filed returns.
  11. `ERI Success Rate`: `eri_logs` se success %.
- **3 Recharts Charts:** `Sign-ups per Week`, `Revenue per Month (₹)`, `Accounts by Plan`.
- **Lists:** `Expiring Soon` aur `Failed Payments`.
- **Support KPIs (sirf `Tickets` `View` walo ko):** `Support Open Tickets`, `Support Overdue SLAs`, `Support FR SLA %`, `Support Avg CSAT`.
- **CRM Sales KPIs (clickable, sirf `Leads` `View` walo ko):** `New Leads (Mo)`, `Demos (Wk)`, `Won (Mo)`, `Revenue Won (Mo)`, `Lead Conv %`, `Overdue Follow-ups`.
**Test cases:**
- [ ] TC-ADASH-01: `admin@enreta.in` se `Total Filer Accounts` note karein → `/admin/leads/:id` par ek lead convert karein → `/admin/dashboard` wapas kholein → Expected: `Total Filer Accounts` aur `Active Paid` `+1` badh jaate hain.
- [ ] TC-ADASH-02: `New Leads (Mo)` KPI card par click karein → Expected: `/admin/leads` khulta hai.
- [ ] TC-ADASH-03: `Overdue Follow-ups` KPI card par click karein → Expected: `/admin/leads?overdue=1` khulta hai.
- [ ] TC-ADASH-04: `pooja.mkt@enreta.in` (Marketing) se login karein → Expected: Support KPIs nahi dikhte, sirf authorized KPIs dikhte hain.
- [ ] TC-ADASH-05: Header AY selector badlein → Expected: `Filed (AY)` count update hota hai.
**Role-wise difference:** Support KPIs aur CRM Sales KPIs respective module `View` permission par gated hain.
**Demo controls related:** `Prepare for demo`, `Demo Clock`.

---

## Approvals Queue – `/admin/approvals`
**Kaun use karta hai:** Admin staff (`Dashboard` `View`).
**Is screen kaam:** Sensitive actions (Support client access, Refund, Plan override, Coupon >30%, Lead discount >15%) ke liye second-user approval lena.
**Screen par kya hai:** Pending/Resolved requests table (`Action`, `Target`, `Requester`, `Reason`, `Status`, `Approve` / `Reject` buttons).
**Test cases:**
- [ ] TC-APR-01: `asha.ops@enreta.in` se pending request `apr_seed_1` par khud `Approve` try karein (agar khud request ki ho) → Expected: `Second-user approval required` error aata hai.
- [ ] TC-APR-02: `admin@enreta.in` se `apr_seed_1` aur `apr_seed_lead_disc` par `Approve` dabayein → Expected: Status `Approved` hota hai aur lead ka discount offer approve ho jaata hai.
- [ ] TC-APR-03: Kisi request ko `Reject` karein → Expected: Status `Rejected` hota hai aur side-effect apply nahi hota.
- [ ] TC-APR-04: `/admin/settings` par `Require second-user approval` OFF karein → Expected: Naye sensitive actions direct apply hote hain.
- [ ] TC-APR-05: Approval ke baad `/admin/audit-logs` check karein → Expected: `admin_approval_resolved` entry dikhti hai.
**Role-wise difference:** Requester khud apni request approve nahi kar sakta.
**Demo controls related:** Koi nahi.

---

## Filer Accounts & Detail – `/admin/filers` & `/admin/filers/:id`
**Kaun use karta hai:** Roles with `Filer Accounts` permission (`Super Admin`, `Operations`, `Support Mgr`, `Onboarding`, `Finance`, `Sales Mgr`). **DevOps (`arjun.dev@enreta.in`) ko `Access Denied` milta hai.**
**Is screen kaam:** CA firm accounts dekhna, suspend/reactivate karna, validity badhana, account close karna (30-day export), aur 30-min support access lena.
**Screen par kya hai (`/admin/filers`):** Search, Plan/Status filters, Filers Table (`Firm`, `PAN`, `Plan`, `Status`, `Clients`, `Members`, `Suspend`/`Reactivate`).
**Screen par kya hai (`/admin/filers/:id`):** Usage cards, `Plan / Overrides`, `Extend Validity`, `Close Account`, `Request Support Access` / `View Client Data (30m Grant)`, Members & Invoices tables, `Converted from lead` link.
**Test cases:**
- [ ] TC-FILER-01: `/admin/filers` par Sharma & Associates ko `Suspend` karein → Filer portal par `rajesh@sharmaca.in` se login karein → Expected: `This firm account has been suspended` error aata hai.
- [ ] TC-FILER-02: `/admin/filers/tenant_sharma` par `Extend Validity` (+30 days + reason) karein → Expected: Expiry 30 din badhti hai aur audit log hota hai.
- [ ] TC-FILER-03: `Close Account` (+ reason) karein → Expected: `Account Closed` banner dikhta hai aur Owner 30 din tak `Export All Data (ZIP)` kar sakta hai.
- [ ] TC-FILER-04: `Request Support Access` dabayein → `admin@enreta.in` se approve karein → `View Client Data` dabayein → Expected: Client list dikhti hai par portal password kabhi decrypt nahi hota.
- [ ] TC-FILER-05: `arjun.dev@enreta.in` (DevOps) se `/admin/filers` kholein → Expected: `Access Denied`.
**Role-wise difference:** Edit/Suspend/Extend/Close sirf `Filer Accounts` `Edit` walo ko milta hai.
**Demo controls related:** `Prepare for demo` suspended/closed state reset karta hai.

---

## Plans & Coupons – `/admin/plans`
**Kaun use karta hai:** `Plans & Pricing` / `Coupons` permission (`Super Admin`, `Operations`, `Finance`, `Marketing`).
**Is screen kaam:** Plan prices/limits live edit karna aur coupons create/track karna.
**Screen par kya hai:** Plans Table (`Edit` button), `Create Coupon` button, Coupons Table (`Code`, `Discount`, `Valid Until`, `Uses`, `Discounted`, `Last Used`, `Status`).
**Test cases:**
- [ ] TC-PLAN-01: `Professional` plan par `Edit` dabayein → Price `19999` save karein → Filer `/filer/billing` kholein → Expected: Checkout mein naya rate `₹19,999` dikhta hai.
- [ ] TC-PLAN-02: `Create Coupon` mein `40%` discount coupon `MEGA40` banayein → Expected: Status `Pending Approval` dikhta hai aur Filer checkout par reject hota hai jab tak approve na ho.
- [ ] TC-PLAN-03: `10%` coupon `SAVE10` banayein → Expected: Seedhe `Active` hota hai.
- [ ] TC-PLAN-04: Coupon use hone ke baad `Uses`, `Discounted`, `Last Used` columns dekhein → Expected: Updated stats dikhte hain.
- [ ] TC-PLAN-05: `divya.sup@enreta.in` (Support Agent) se `/admin/plans` kholein → Expected: `Access Denied`.
**Role-wise difference:** `Marketing` coupons bana sakta hai par plan price edit nahi kar sakta.
**Demo controls related:** Koi nahi.

---

## Subscriptions & Payments – `/admin/subscriptions` & `/admin/payments`
**Kaun use karta hai:** `Subscriptions & Payments` (`Super Admin`, `Operations`, `Finance`).
**Is screen kaam:** Platform ke saare payment orders, failed payments, GST invoice PDFs aur refunds manage karna.
**Screen par kya hai:** Tabs (`All Orders`, `Failed Payments`), Status filter, `Export Excel` button, Orders Table (`CA Firm`, `Plan`, `Type`, `Amount`, `Status`, `Invoice` download, `Refund` button).
**Test cases:**
- [ ] TC-PAY-01: `Failed Payments` tab par click karein → Expected: Sirf `Failed` status wale orders dikhte hain.
- [ ] TC-PAY-02: `Export Excel` dabayein → Expected: `finxora-payments-*.xlsx` download hoti hai.
- [ ] TC-PAY-03: Paid order ke `Refund` button par click karein → Expected: Approval queue mein `Issue Refund` request jaati hai.
- [ ] TC-PAY-04: Invoice number par click karein → Expected: GST Invoice PDF download hota hai.
- [ ] TC-PAY-05: `kavita.sales@enreta.in` se `/admin/payments` kholein → Expected: `Access Denied`.
**Role-wise difference:** Refund sirf `Approve` permission walo ko milta hai.
**Demo controls related:** Koi nahi.

---

## Staff Users & Roles – `/admin/staff` & `/admin/roles-permissions`
**Kaun use karta hai:** `Super Admin`, `Operations Manager`.
**Is screen kaam:** Enreta ke internal staff accounts aur 15-module × 7-action role permissions manage karna.
**Screen par kya hai (`/admin/staff`):** `Create Staff User` modal, Staff Table (Roles, Team, Manager, Status, `Activate`/`Deactivate`, `Reset Password`).
**Screen par kya hai (`/admin/roles-permissions`):** Roles list (`Create Role`, `Edit`, `Clone`, `Delete`), 15×7 checkbox grid with row/column select.
**Test cases:**
- [ ] TC-STAFF-01: `/admin/roles-permissions` par `Super Admin` role edit/delete try karein → Expected: System role block message dikhta hai.
- [ ] TC-STAFF-02: Kisi assigned role (e.g. `Operations Manager`) ko delete try karein → Expected: Assigned users hone par delete block hota hai.
- [ ] TC-STAFF-03: `Support Agent` role ko `Clone` karke delete karein → Expected: Unassigned cloned role delete ho jaata hai.
- [ ] TC-STAFF-04: `/admin/staff` par `Create Staff User` se naya staff banayein → Expected: List mein add hota hai.
- [ ] TC-STAFF-05: `Reset Password` dabayein → Expected: Password `Demo@123` par reset hota hai.
**Role-wise difference:** Sirf `Staff Users` / `Roles` permission wale dekh sakte hain.
**Demo controls related:** Koi nahi.

---

## ERI API Monitor – `/admin/eri-monitor`
**Kaun use karta hai:** `Super Admin`, `Support Manager`, `Technical/DevOps`.
**Is screen kaam:** Mock ERI gateway ki success rate, latency, error codes aur masked API logs dekhna aur Portal Status toggle karna.
**Test cases:**
- [ ] TC-ERI-01: Filer portal par 1 return file karein → `/admin/eri-monitor` kholein → Expected: `submitReturn` call log dikhta hai aur PAN masked rehta hai.
- [ ] TC-ERI-02: `Portal Status` switch OFF (Down) karein → Filer return file try karein → Expected: `PORTAL_UNAVAILABLE` error aata hai.
- [ ] TC-ERI-03: Log row par `View` click karein → Expected: Request/Response JSON modal khulta hai (bina password/OTP ke).
- [ ] TC-ERI-04: Error code ya endpoint se search karein → Expected: Logs filter hote hain.
- [ ] TC-ERI-05: `pooja.mkt@enreta.in` se `/admin/eri-monitor` kholein → Expected: `Access Denied`.
**Role-wise difference:** DevOps yahan full monitoring kar sakta hai.
**Demo controls related:** `Failure Rate`, `Portal Down`.

---

## Support Tickets, Detail, Settings & Reports – `/admin/tickets`, `/admin/support`, `/admin/tickets/:id`, `/admin/tickets/settings`, `/admin/tickets/reports`
**Kaun use karta hai:** `Super Admin`, `Operations`, `Support Manager`, `Support Agent` (`Assigned to me` only), `Onboarding`, `Finance` (Billing).
**Is screen kaam:** Multi-channel support queue, SLA timers, auto-assignment rules, internal notes, merge, aur CSAT/SLA reports chalana.
**Screen par kya hai (`/admin/tickets`):** Tabs (`All`, `Unassigned`, `My Tickets`, `At Risk`, `Overdue`), Team filter (`L1`, `Billing`), `Simulate Email`, `Simulate WhatsApp`, `Create Ticket`, SLA pills (`FR`, `Res` green/amber/red).
**Screen par kya hai (`/admin/tickets/:id`):** `Public Reply` vs `Internal Note`, `Insert Saved Reply`, Status/Priority/Team/Assignee controls, `Merge Duplicate`, Firm Context + `View as Support (Approval Flow)`.
**Screen par kya hai (`/admin/tickets/settings` & `/admin/tickets/reports`):** Ordered Assignment Rules, SLA Policies (hours), Saved Replies CRUD, Reports + `Export Excel`.
**Test cases:**
- [ ] TC-TKT-01: `divya.sup@enreta.in` (Support Agent) se `/admin/tickets` kholein → Expected: Sirf Divya ko assigned tickets dikhte hain.
- [ ] TC-TKT-02: `suresh.sup@enreta.in` (Support Manager) se Demo Clock `+4h` dabayein → Expected: Urgent ticket `Escalated` ho jaata hai.
- [ ] TC-TKT-03: `/admin/tickets/:id` par status `Waiting for Customer` karein → Demo Clock `+4h` karein → Expected: SLA `Paused` dikhta hai aur % nahi badhta.
- [ ] TC-TKT-04: `Merge Duplicate` dabayein → target ticket chunein → Expected: Duplicate ticket `Closed` hota hai aur link save hota hai.
- [ ] TC-TKT-05: `/admin/tickets/reports` par `Export Excel` dabayein → Expected: `finxora-support-reports.xlsx` download hoti hai.
**Role-wise difference:** Support Agent sirf apne tickets dekhta hai; Support Manager sabhi tickets aur reassignment kar sakta hai.
**Demo controls related:** `Demo Clock (+1h / +4h / +1d / Reset)`, `Sim Email Tkt`, `Sim WA Tkt`.

---

## CRM Leads, Detail, Rules, Targets & Reports – `/admin/leads`, `/admin/crm`, `/admin/leads/:id`, `/admin/leads/settings`, `/admin/leads/targets`, `/admin/leads/reports`
**Kaun use karta hai:** `Super Admin`, `Operations`, `Sales Manager`, `Sales Executive` (`Assigned to me`), `Onboarding` (View), `Marketing` (**sirf `/admin/leads/reports`**).
**Is screen kaam:** Sales pipeline (Kanban/List), duplicate detection, calls/meetings/demos/`.ics`/offers, lead-to-customer conversion, monthly targets, aur funnel reports chalana.
**Test cases:**
- [ ] TC-CRM-01: `/admin/leads` par `Add Lead` mein existing firm `Bansal & Co.` daalein → Expected: `Possible Duplicate Detected` dialog aata hai (`Merge into Existing` ya `Create Anyway` w/ reason).
- [ ] TC-CRM-02: `/admin/leads/:id` par `Schedule Demo` dabayein → `Download .ics` click karein → Expected: Stage `Demo Scheduled` hota hai aur `.ics` file download hoti hai.
- [ ] TC-CRM-03: `Offer & Discount` tab par `25%` discount save karein → Expected: `Pending approval` dikhta hai aur `Convert to Filer Account` block rehta hai jab tak Sales Manager/Super Admin approve na kare.
- [ ] TC-CRM-04: Approved `Negotiation`/`Won` lead par `Convert to Filer Account` dabayein → Expected: Tenant, `Invited` Owner, Subscription, aur GST Invoice ek saath bante hain; dobara convert button gayab ho jaata hai.
- [ ] TC-CRM-05: `/admin/leads/targets` par `Copy Last Month` dabayein aur `/admin/leads/reports` par funnel % + `Export Excel` check karein → Expected: Targets copy hote hain aur Excel download hoti hai.
- [ ] TC-CRM-06: `pooja.mkt@enreta.in` (Marketing) se `/admin/leads` kholein → Expected: Leads list blocked (`Marketing Role – Reports Only`); `/admin/leads/reports` par sirf Source & UTM report dikhta hai.
**Role-wise difference:** Sales Exec sirf apne leads aur read-only own targets dekhta hai; Marketing sirf Source report dekhta hai.
**Demo controls related:** `Sim WA Lead`, `Sim Email Lead`.

---

## Templates, Announcements, Tax Config, Audit Log & Settings – `/admin/templates`, `/admin/announcements`, `/admin/tax-configuration` (`/admin/tax-config`), `/admin/audit-logs` (`/admin/audit-log`), `/admin/settings`
**Kaun use karta hai:** Respective module permission (`Templates & Announcements`, `Tax Configuration`, `Audit Log`, `Settings`).
**Is screen kaam:** Messaging templates version/restore karna, Filer banners publish karna, Tax rules verify/toggle karna, immutable audit log dekhna, aur platform settings badalna.
**Test cases:**
- [ ] TC-ADM-01: `/admin/templates` par `{{unknownVar}}` likhein → Expected: Unknown variable warning dikhta hai; `Save New Version` ke baad `v1` par `Restore` kaam karta hai.
- [ ] TC-ADM-02: `/admin/announcements` par `Trial` plan ke liye banner publish karein → Expected: Sirf Trial firm ko banner dikhta hai, Paid firm ko nahi.
- [ ] TC-ADM-03: `/admin/tax-configuration` par `siddharth.tax@enreta.in` se `Mark Verified` (reason ke saath) karein aur `AY 2025-26` toggle OFF karein → Expected: `Start Return` mein `AY 2025-26` hat jaata hai par purane returns viewable rehte hain.
- [ ] TC-ADM-04: `/admin/audit-logs` par filters lagakar `Export Excel` dabayein → Expected: Platform-wide immutable log export hota hai.
- [ ] TC-ADM-05: `/admin/settings` par `Session Timeout (Minutes)` aur `Max Document Upload Size (MB)` badlein → Expected: Filer portal par turant apply hota hai.
**Role-wise difference:** `Mark Verified` sirf `Tax Content & Compliance` ya `Super Admin` kar sakta hai.
**Demo controls related:** Koi nahi.

---

## Admin Placeholders & 404 – `/admin/revenue`, `/admin/api-monitoring`, `/admin/*`
**Kaun use karta hai:** Respective Admin roles.
**Test cases:**
- [ ] TC-A404-01: `/admin/revenue` aur `/admin/api-monitoring` kholein → Expected: `ModulePlaceholder` page dikhta hai.
- [ ] TC-A404-02: `/admin/unknown-xyz` kholein → Expected: `404 • Admin Portal – Page not found` dikhta hai.
**Role-wise difference:** `Reports` / `ERI Monitor` permissions check hoti hain.
**Demo controls related:** Koi nahi.
