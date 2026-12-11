# Finxora Manual Testing Guide – Filer Portal (`/filer`)

Har screen ke liye neeche diye gaye test cases step-by-step chalayein. Sabhi Filer accounts ka password **`Demo@123`** hai.

---

## Filer Login – `/filer/login`
**Kaun use karta hai:** Public (bina login ke).
**Is screen ka kaam:** Email ya mobile + password se Filer portal mein sign in karna. Owners ke liye 2FA OTP step aata hai.
**Screen par kya hai:** Email/Mobile input, Password input, `Sign In` button, `Forgot password?` link, `Create firm account` link, aur `Demo Accounts` panel (one-click `Owner`, `Reviewer`, `Staff`, `Super Admin` buttons).
**Kaise kaam karta hai:** Valid credentials daalne par Reviewer/Staff seedhe `/filer/dashboard` par jaate hain. Owner ke liye mock 2FA OTP toast mein aata hai aur OTP verify karne par dashboard khulta hai. 5 galat password par account 15 min ke liye lock ho jaata hai.
**Test cases:**
- [ ] TC-FLOGIN-01: `rajesh@sharmaca.in` + `Demo@123` daalkar `Sign In` karein → toast mein aaya 2FA OTP daalein → Expected: `/filer/dashboard` khulta hai.
- [ ] TC-FLOGIN-02: 5 baar galat password daalein → Expected: `Account locked for 15 minutes after 5 failed login attempts.` error dikhta hai.
- [ ] TC-FLOGIN-03: `Demo Accounts` mein `Staff` par click karein → Expected: Bina 2FA ke seedhe `/filer/dashboard` khulta hai (`My work (Staff scope)`).
- [ ] TC-FLOGIN-04: Admin account (`admin@enreta.in`) se Filer login try karein → Expected: Login block hota hai (portals separate hain).
- [ ] TC-FLOGIN-05: `Create firm account` link par click karein → Expected: `/filer/register` khulta hai.
**Role-wise difference:** Owner ko 2FA OTP lagta hai; Reviewer/Staff ko nahi.
**Demo controls related:** `Prepare for demo` locked accounts ko reset kar deta hai.

---

## Filer Signup – `/filer/register`
**Kaun use karta hai:** Public (nayi CA firm onboarding).
**Is screen ka kaam:** Nayi CA firm aur Owner user banakar 14-day Trial start karna.
**Screen par kya hai:** Name, Firm Name, Mobile, Email, PAN, Password (strength meter ke saath), Referral Code (optional), Privacy consent checkbox, OTP verification step.
**Kaise kaam karta hai:** Form submit karne par toast mein Email OTP aur Mobile OTP dikhta hai. OTP verify karte hi naya tenant (`Trial` plan, 14 days), Owner user, aur CRM mein `Trial` stage ka lead ban jaata hai.
**Test cases:**
- [ ] TC-FSIGNUP-01: Valid details + PAN `ABCDE1234F` + consent tick karke submit karein → toast se dono OTP daalein → Expected: `/filer/dashboard` par `Trial – 14 days left` banner dikhta hai.
- [ ] TC-FSIGNUP-02: Galat PAN (`12345`) daalein → Expected: PAN format validation error aata hai.
- [ ] TC-FSIGNUP-03: Privacy consent uncheck rakhkar submit karein → Expected: Form submit nahi hota.
- [ ] TC-FSIGNUP-04: Galat OTP daalein → Expected: `Invalid Email OTP.` ya `Invalid Mobile OTP.` error aata hai.
- [ ] TC-FSIGNUP-05: Signup ke baad Admin `/admin/leads` check karein → Expected: Nayi firm ka `Trial` lead dikhta hai.
**Role-wise difference:** Sirf public non-logged-in users ke liye.
**Demo controls related:** Koi nahi.

---

## Forgot Password – `/filer/forgot-password`
**Kaun use karta hai:** Public.
**Is screen kaam:** Registered email par mock OTP bhejkar password reset karna.
**Screen par kya hai:** Email input, `Send OTP` button, OTP + New Password fields, `Reset Password` button.
**Kaise kaam karta hai:** Email daalne par toast mein demo OTP dikhta hai; OTP aur naya password daalne par user password update ho jaata hai.
**Test cases:**
- [ ] TC-FPWD-01: `amit@sharmaca.in` daalkar OTP bhejein → toast OTP aur naya password daalein → Expected: Password reset hota hai aur naye password se login hota hai.
- [ ] TC-FPWD-02: Unregistered email daalein → Expected: Error message dikhta hai.
- [ ] TC-FPWD-03: Galat OTP daalein → Expected: Reset fail hota hai.
- [ ] TC-FPWD-04: Weak password daalein → Expected: Validation error dikhta hai.
- [ ] TC-FPWD-05: Back to login link dabayein → Expected: `/filer/login` khulta hai.
**Role-wise difference:** Sabhi Filer users ke liye same.
**Demo controls related:** `Prepare for demo` password wapas `Demo@123` kar deta hai.

---

## Practice Dashboard – `/filer/dashboard`
**Kaun use karta hai:** Owner, Reviewer, Staff.
**Is screen kaam:** Firm (ya Staff ke khud ke kaam) ka poora daily overview dikhana — returns status, urgent deadlines, CPC refunds, notices aur tasks.
**Screen par kya hai:**
- **7 KPI Cards:**
  1. `Total Clients`: Firm ke total clients (`clientService.getClients().length`). Client add/delete karne par badalta hai.
  2. `Draft`: Selected AY mein `Draft` returns ki ginti. Naya return start karne par badhta hai.
  3. `In Review`: Selected AY mein `In Review` returns ki ginti. Staff ke `Submit for Review` karne par badhta hai.
  4. `Approved`: Selected AY mein `Approved` returns ki ginti. Reviewer ke `Approve` karne par badhta hai.
  5. `Filed`: Selected AY mein `Filed` returns ki ginti. Filing Queue complete hone par badhta hai.
  6. `Verified`: Selected AY mein `Verified` returns ki ginti. `E-Verify` karne par badhta hai.
  7. `Processed`: Selected AY mein `Processed` returns ki ginti. `Refresh Status` se CPC processing ke baad badhta hai.
- **Needs Attention Card:** Filed-not-verified returns (red badge jab ≤ 5 days bache hon), Sent-back returns, Filing queue failures, Failed refunds, Raised demands.
- **Upcoming Due Dates (Next 60 Days):** Statutory due dates (`dueDates.js`) aur bache hue din.
- **Refunds & Demands Card:** Total refund issued (`₹`), count, failed refunds, total demand.
- **3 Recharts Charts:** `Returns Filed / Week (12 Weeks)`, `Regime Split (Old vs New)`, `Returns by ITR Form`.
- **Bottom Widgets:** `Recent Firm Activity` (last 10 audit entries), `Open Notices` (due soon first), `Team Tasks` / `My Tasks`.
**Kaise kaam karta hai:** Har KPI card clickable hai aur click karne par `/filer/returns?status=...` (ya `/filer/clients`) kholta hai. Header ka AY selector badalne par saare counts aur charts us AY ke hisaab se update hote hain.
**Test cases:**
- [ ] TC-FDASH-01: Owner (`rajesh@sharmaca.in`) se login karein → `Draft` KPI note karein → `/filer/returns` par ek naya return banayein → `/filer/dashboard` par wapas aayein → Expected: `Draft` KPI count `+1` badh gaya hai.
- [ ] TC-FDASH-02: `Approved` KPI card par click karein → Expected: `/filer/returns?status=Approved` khulta hai.
- [ ] TC-FDASH-03: Header AY selector ko `AY 2025-26` se `AY 2026-27` par badlein → Expected: Counts aur charts `AY 2026-27` ke hisaab se update hote hain.
- [ ] TC-FDASH-04: `Staff` (`amit@sharmaca.in`) se login karein → Expected: Subtitle mein `My work (Staff scope)` dikhta hai aur sirf Amit ke assigned returns/tasks count hote hain.
- [ ] TC-FDASH-05: `Needs Attention` list mein kisi item par click karein → Expected: Us return ya notice ka detail page khulta hai.
**Role-wise difference:** Owner/Reviewer poori firm ka data dekhte hain; Staff sirf apna assigned kaam (`My work`) dekhta hai.
**Demo controls related:** `Prepare for demo` saare seeded counts restore karta hai.

---

## Clients List – `/filer/clients`
**Kaun use karta hai:** Owner, Reviewer, Staff.
**Is screen kaam:** Firm ke sabhi clients ko search, filter, add, bulk upload, aur bulk assign karna.
**Screen par kya hai:** Search box (name/PAN), filters (Status, Group, Assigned member, `Assigned to me`, Return status), `Bulk Upload` button, `Add Client` button, dense Table (`Name`, `PAN`, `Status`, `Group`, `Assigned To`, `Return Status`, `Updated`), Bulk Actions bar (`Assign to member`, `Add to group`), row `Edit` / `Delete` actions, usage indicator (`18 / 500 clients`).
**Kaise kaam karta hai:** `Add Client` modal mein PAN 4th-character check (e.g. `P`=Individual, `C`=Company) aur tenant duplicate check hota hai. `Bulk Upload` CSV/XLSX parse karke valid aur error rows dikhata hai.
**Test cases:**
- [ ] TC-CLI-01: `Add Client` dabayein → Individual status + valid PAN `ABCPD1234E` + mobile/email bharein → Save karein → Expected: Client list mein dikhta hai aur usage `19 / 500 clients` ho jaata hai.
- [ ] TC-CLI-02: Status `Company` chunein aur PAN `ABCPD1234E` (4th letter `P`) daalein → Expected: `4th character of PAN must be C for Company` error aata hai.
- [ ] TC-CLI-03: `Bulk Upload` par click karein → template download karke CSV upload karein → Expected: Valid rows normal aur invalid rows red mein reason ke saath dikhti hain.
- [ ] TC-CLI-04: `Staff` (`amit@sharmaca.in`) se login karein → Expected: Row mein `Delete` button nahi dikhta (sirf Owner/Reviewer ko dikhta hai).
- [ ] TC-CLI-05: Search mein non-existent naam `ZZZZZ` daalein → Expected: Empty state `No clients found` dikhta hai.
**Role-wise difference:** Staff client delete nahi kar sakta; Owner/Reviewer delete kar sakte hain (confirm modal + audit log).
**Demo controls related:** Trial plan par limit `25 clients` hoti hai.

---

## Client Profile – `/filer/clients/:id`
**Kaun use karta hai:** Owner, Reviewer, Staff.
**Is screen kaam:** Ek client ki poori details, portal password, ERI consent, returns, documents, notices aur bank accounts dekhna.
**Screen par kya hai:** Header (Name, PAN, Status, Group, Consent badge, `Edit`, `Start Return`, `Request taxpayer consent` buttons), Tabs: `Overview`, `Returns`, `Documents`, `Notices`, `Bank Accounts`, `Activity`, aur same group ke baaki clients ke links.
**Kaise kaam karta hai:** `Reveal` button masked portal password ko 20 seconds ke liye dikhata hai aur audit log mein entry daalta hai. `Request taxpayer consent` mock OTP toast mein dikhakar consent ko `Active` karta hai.
**Test cases:**
- [ ] TC-CLIPROF-01: Owner se client kholein → `Reveal` dabayein → Expected: Password 20s ke liye dikhta hai aur `/filer/settings/activity-log` mein `Viewed portal credentials` log hota hai.
- [ ] TC-CLIPROF-02: `Staff` se wahi client kholein → Expected: `Reveal` button nahi dikhta (`credentials.view` nahi hai).
- [ ] TC-CLIPROF-03: `Request taxpayer consent` dabayein → toast OTP daalein → Expected: Consent badge `Active` ho jaata hai.
- [ ] TC-CLIPROF-04: `Returns` tab kholein → kisi return par click karein → Expected: `/filer/returns/:id` wizard khulta hai.
- [ ] TC-CLIPROF-05: `Start Return` dabayein → Expected: Start Return modal preselected client ke saath khulta hai.
**Role-wise difference:** Credentials reveal sirf Owner (ya Reviewer jab Owner toggle ON ho) ko milta hai.
**Demo controls related:** Koi nahi.

---

## Returns List – `/filer/returns`
**Kaun use karta hai:** Owner, Reviewer, Staff.
**Is screen kaam:** Selected AY ke sabhi returns dekhna, filter karna, naya return start karna, aur Approved returns ko bulk file karna.
**Screen par kya hai:** Status count chips (`Draft`, `In Review`, `Approved`, `Filed`, `Verified`, `Processed`, `Defective`), Filters (Status, ITR Form, Member), `Start Return` button, `File Selected` button (Approved returns select karne par), aur Returns Table.
**Kaise kaam karta hai:** `Start Return` questionnaire ke hisaab se ITR-1..7 suggest karta hai aur duplicate `(clientId + ay + returnType)` ko block karta hai.
**Test cases:**
- [ ] TC-RET-01: `Start Return` dabayein → Client chunein → "Has capital gains" tick karein → Expected: `ITR-2` suggest hota hai aur create karne par `/filer/returns/:id` khulta hai.
- [ ] TC-RET-02: Same client, same AY, same `Original` type ka doosra return banane ki koshish karein → Expected: Duplicate return error aata hai.
- [ ] TC-RET-03: Status chip `Approved` par click karein → checkbox select karke `File Selected` dabayein → Expected: `/filer/filing-queue` khulta hai.
- [ ] TC-RET-04: `Staff` se login karke `/filer/returns` kholein → Expected: `File Selected` sirf tab dikhta hai jab Owner ne `Staff can file returns` ON kiya ho.
- [ ] TC-RET-05: Aisa filter lagayein jismein 0 returns hon → Expected: Empty table message dikhta hai.
**Role-wise difference:** Staff sirf apne returns dekhta hai; Owner/Reviewer sabke.
**Demo controls related:** Tax Config mein agar koi AY disable kar diya jaaye toh `Start Return` mein woh AY nahi dikhta.

---

## Return Wizard – `/filer/returns/:id`
**Kaun use karta hai:** Owner, Reviewer, Staff.
**Is screen kaam:** Step-by-step ITR-1..7 bharna, Form 16/AIS/26AS import karna, mismatch reconcile karna, live Old vs New tax dekhna, submit/approve/file/e-verify karna.
**Screen par kya hai:** Left step list (`Import`, `Personal Info`, `Salary`, `House Property`, `Business`, `Capital Gains`, `Other Sources`, `Deductions`, `Taxes Paid`, `Bank & Refund`, `Reconciliation`, `Summary`), Toolbar (`Import Data`, `View JSON`, `Comments`, `Create Task`), Right sticky `Live tax` panel (Old vs New + regime toggle), Action buttons (`Save`, `Submit for Review`, `Approve`, `Send Back`, `Reopen`, `File Return`, `E-Verify`, `Refresh Status`, `Send to client`).
**Kaise kaam karta hai:** Har 5 second mein autosave hota hai. Dusra user khole toh cross-tab record lock (`Being edited by...`) read-only banner dikhata hai.
**Test cases:**
- [ ] TC-WIZ-01: `Draft` return par `Import Data` → `Form 16` chunein → sample Form 16 apply karein → Expected: Salary fields fill hoti hain aur `Live tax` update hota hai.
- [ ] TC-WIZ-02: `Reconciliation` step par mismatch row par `Use AIS value` ya `Mark as explained` click karein → Expected: Unexplained mismatch count kam hota hai.
- [ ] TC-WIZ-03: `Summary` step par validation error (e.g. missing bank IFSC) par click karein → Expected: Wizard seedhe us step par jump karta hai.
- [ ] TC-WIZ-04: `Staff` (`amit@sharmaca.in`) se open karein → `Submit for Review` dabayein → Expected: Status `In Review` hota hai; Staff ko `Approve` button nahi dikhta.
- [ ] TC-WIZ-05: `Reviewer` (`priya@sharmaca.in`) se `Send Back` bina comment ke try karein → Expected: Comment required error aata hai; comment ke saath `Draft` ho jaata hai.
**Role-wise difference:** Staff approve nahi kar sakta; Approved return read-only hota hai (sirf Owner `Reopen` kar sakta hai).
**Demo controls related:** `Failure Rate`, `Portal Down`, `Fast-Forward CPC`.

---

## Bulk Filing Queue – `/filer/filing-queue`
**Kaun use karta hai:** Owner, Reviewer (Staff sirf toggle ON hone par).
**Is screen kaam:** Multiple Approved returns ko 2-at-a-time ERI par file karna aur progress track karna.
**Screen par kya hai:** Overall progress bar, Queue table (Client, Form, State: `Queued`/`Running`/`Retrying`/`Filed`/`Failed`, Ack No), `Retry Failed` aur `Cancel Queued` buttons.
**Kaise kaam karta hai:** Queue `localStorage` mein save rehti hai; page reload karne par bhi resume hoti hai. Failure par 3 baar auto-retry (2s/4s/8s) karta hai.
**Test cases:**
- [ ] TC-QUEUE-01: Demo Controls mein `Failure Rate` `0%` rakhkar 2 Approved returns file karein → Expected: Dono `Filed` hote hain aur 15-digit Ack No milta hai.
- [ ] TC-QUEUE-02: `Portal Down` ON karke file karein → Expected: 3 retries ke baad `Failed` dikhta hai aur `Retry Failed` button aata hai.
- [ ] TC-QUEUE-03: Queue chalte waqt page refresh (F5) karein → Expected: Queue reload ke baad wapas resume hoti hai.
- [ ] TC-QUEUE-04: Non-Approved return ko queue mein daalne ki koshish karein → Expected: Pre-filing check error block karta hai.
- [ ] TC-QUEUE-05: `Cancel Queued` dabayein → Expected: Queued items cancel ho jaate hain.
**Role-wise difference:** Permission `returns.file` check hoti hai.
**Demo controls related:** `Failure Rate`, `Portal Down`.

---

## Tax Calculator – `/filer/tax-computation`
**Kaun use karta hai:** Owner, Reviewer, Staff.
**Is screen kaam:** Bina return banaye quick Old vs New regime tax calculate karna aur Computation PDF download karna.
**Screen par kya hai:** Left form (`Load Sample Return`, Age Group, Salary, House Property, Business, Capital Gains, Other Sources, Deductions), Right Old vs New cards, Recommended banner, expandable `How this was calculated` workings, `Rates pending verification` badge, `Reset` aur `Download Computation PDF` buttons.
**Kaise kaam karta hai:** `src/taxEngine/compareRegimes` live call hota hai. Admin ne agar Tax Config mein year verify kar diya ho toh warning badge hat jaata hai.
**Test cases:**
- [ ] TC-TAX-01: `AY 2026-27` chunein aur Salary Gross `1275000` daalein → Expected: New Regime taxable income `12,00,000` aur tax `0` dikhta hai.
- [ ] TC-TAX-02: `Load Sample Return` se ek sample chunein → Expected: Form auto-fill hota hai aur Recommended banner dikhta hai.
- [ ] TC-TAX-03: `How this was calculated` expand karein → Expected: Line-by-line workings dikhti hain.
- [ ] TC-TAX-04: `Download Computation PDF` dabayein → Expected: Ledger-colored PDF download hota hai.
- [ ] TC-TAX-05: Admin `/admin/tax-configuration` par `AY 2026-27` ko `Mark Verified` karein → yahan refresh karein → Expected: `Rates pending verification` badge hat jaata hai.
**Role-wise difference:** Sabhi Filer roles ke liye same.
**Demo controls related:** Koi nahi.

---

## Notices Register & Detail – `/filer/notices` & `/filer/notices/:id`
**Kaun use karta hai:** Owner, Reviewer, Staff (assigned only).
**Is screen kaam:** Income Tax notices (`139(9)`, `143(1)(a)`, `142(1)`, `143(2)`, `148`, `154`, `Demand`) track aur respond karna.
**Screen par kya hai (`/filer/notices`):** Filters (Status, Section), `Fetch All (Portal)` button, `Add Notice` button, Notices Table (Client, PAN, Section, AY, Issue Date, Due Date red ≤7d / Overdue, Status, Assignee).
**Screen par kya hai (`/filer/notices/:id`):** Summary, Timeline, Assign Member, Add Response + Attachments, `File Response`, `File Rectification u/s 154`, `File Revised Return`, `Close Notice`.
**Test cases:**
- [ ] TC-NOT-01: M8 mein kisi return ko `Defective u/s 139(9)` mark karein → `/filer/notices` kholein → Expected: Ek `139(9)` notice auto-create hua dikhta hai.
- [ ] TC-NOT-02: `Fetch All (Portal)` dabayein → Expected: Mock ERI portal se naye notices fetch hote hain.
- [ ] TC-NOT-03: `/filer/notices/:id` par response likhkar `File Response` dabayein → Expected: Status `Response filed` hota hai aur reference number milta hai.
- [ ] TC-NOT-04: `File Revised Return` dabayein → Expected: Us notice se linked ek `Revised` return ban jaata hai.
- [ ] TC-NOT-05: `Staff` (`amit@sharmaca.in`) se `/filer/notices` kholein → Expected: Sirf Amit ko assigned notices hi dikhte hain.
**Role-wise difference:** Owner/Reviewer sabhi notices dekhte aur assign karte hain; Staff sirf assigned notices dekhta hai.
**Demo controls related:** `Failure Rate`, `Portal Down`.

---

## Documents Repository – `/filer/documents`
**Kaun use karta hai:** Owner, Reviewer, Staff.
**Is screen kaam:** Client → AY → Category folder view mein files upload, preview, download aur manage karna.
**Screen par kya hai:** Storage usage bar (vs plan limit), Client/AY/Category filters, Search, Drag-and-drop upload box, Documents Table, Preview modal (PDF/Image), `Download`, `Delete` (Owner/Reviewer only).
**Test cases:**
- [ ] TC-DOC-01: Valid PDF (< max MB) upload karein → Expected: List mein add hota hai aur storage bar badhta hai.
- [ ] TC-DOC-02: `.exe` file ya 5 MB se badi file upload karein → Expected: Clear validation error ke saath reject hoti hai.
- [ ] TC-DOC-03: Admin Settings mein `Max Document Upload Size (MB)` ko `2` karein → 3 MB file upload karein → Expected: `File exceeds max size of 2 MB` error aata hai.
- [ ] TC-DOC-04: `Staff` se login karein → Expected: `Delete` button nahi dikhta.
- [ ] TC-DOC-05: Kisi PDF par `Preview` click karein → Expected: PDF inline modal mein khulta hai.
**Role-wise difference:** Delete sirf Owner/Reviewer kar sakte hain.
**Demo controls related:** Koi nahi.

---

## Team Tasks – `/filer/tasks`
**Kaun use karta hai:** Owner, Reviewer, Staff.
**Is screen kaam:** Return/notice/client tasks ko List ya Kanban board par track karna.
**Screen par kya hai:** `List` / `Kanban` view toggle, Filters (`My Tasks`, Member, Client, `Overdue`, `Due This Week`), `New Task` button, 4 Kanban columns (`To do`, `In progress`, `Waiting on client`, `Done`).
**Test cases:**
- [ ] TC-TASK-01: `New Task` dabayein → Title, Client, Due Date bharein → Save karein → Expected: Task list aur `To do` column mein dikhta hai.
- [ ] TC-TASK-02: `Kanban` view mein task ko `To do` se `In progress` mein drag/move karein → Expected: Status update hota hai.
- [ ] TC-TASK-03: `Overdue` filter tick karein → Expected: Sirf past due date wale tasks dikhte hain.
- [ ] TC-TASK-04: `Staff` (`amit@sharmaca.in`) se kholein → Expected: Sirf Amit ko assigned tasks dikhte hain.
- [ ] TC-TASK-05: Task detail/comment add karein → Expected: Comment save hota hai.
**Role-wise difference:** Owner/Reviewer sabke tasks dekhte hain; Staff sirf apne.
**Demo controls related:** Koi nahi.

---

## Reports – `/filer/reports`
**Kaun use karta hai:** Owner, Reviewer, Staff (own work only).
**Is screen kaam:** 5 compliance aur productivity reports dekhna aur Excel/PDF export karna.
**Screen par kya hai:** Report Tabs (`Year-wise Filing`, `Refund & Demand`, `Team Productivity`, `Pending Verification`, `Notices`), Filters (AY, Member, Form, Status, Date range), Totals row, `Export Excel` aur `Export PDF` buttons.
**Test cases:**
- [ ] TC-REP-01: `Year-wise Filing` tab par `Export Excel` dabayein → Expected: `.xlsx` file download hoti hai aur row count table ke barabar hota hai.
- [ ] TC-REP-02: `Export PDF` dabayein → Expected: Ledger-styled PDF firm name ke saath download hota hai.
- [ ] TC-REP-03: `Team Productivity` tab kholein → Expected: Member-wise Prepared/Reviewed/Filed counts dikhte hain.
- [ ] TC-REP-04: `Notices` tab kholein → Expected: Section aur overdue breakdown dikhta hai.
- [ ] TC-REP-05: `Staff` (`amit@sharmaca.in`) se kholein → Expected: Sirf Amit ke khud ke returns ka data dikhta hai.
**Role-wise difference:** Staff sirf apna data dekhta hai; Owner/Reviewer poori firm ka.
**Demo controls related:** Koi nahi.

---

## Notifications, Alert Settings & Messages Log – `/filer/notifications`, `/filer/settings/notifications`, `/filer/settings/messages`
**Kaun use karta hai:** Owner, Reviewer, Staff.
**Is screen kaam:** In-app alerts dekhna, per-event channel preferences set karna, aur bheje gaye mock Email/WhatsApp logs dekhna.
**Screen par kya hai:** Header Bell icon + `/filer/notifications` (Type & Unread filters, `Mark all read`), `/filer/settings/notifications` (per-event `In-app`, `Email`, `WhatsApp` toggles), `/filer/settings/messages` (Channel, Masked Recipient, Template, Status, Time).
**Test cases:**
- [ ] TC-NOTIF-01: Header Bell icon par click karein → Expected: Latest 10 notifications dikhti hain.
- [ ] TC-NOTIF-02: `/filer/notifications` par `Mark all read` dabayein → Expected: Bell unread count `0` ho jaata hai.
- [ ] TC-NOTIF-03: `/filer/settings/notifications` par `Return Filed` ke liye `Email` OFF karein → Expected: Save hone par agla Return Filed message Email channel par block hota hai.
- [ ] TC-NOTIF-04: Kisi Filed return par `Send to client` dabayein → `/filer/settings/messages` kholein → Expected: Masked recipient aur status (`Delivered`/`Read`/`Failed`) dikhta hai.
- [ ] TC-NOTIF-05: Unread filter ON karein jab 0 unread hon → Expected: Empty state dikhta hai.
**Role-wise difference:** Notifications user/tenant-scoped hoti hain.
**Demo controls related:** Koi nahi.

---

## Team Settings & Activity Log – `/filer/settings/team`, `/filer/settings/activity-log`
**Kaun use karta hai:** **Owner only** (Reviewer/Staff ko `Access Denied` milta hai).
**Is screen kaam:** Team members invite/manage karna, firm permissions toggles set karna, aur tenant audit log dekhna.
**Screen par kya hai (`/filer/settings/team`):** Usage indicator (`3 / 10 members`), `Invite Member` button, Members table (Role dropdown, `Deactivate`/`Reactivate`), Firm toggles (`Reviewer can view client credentials`, `Staff can file returns`).
**Screen par kya hai (`/filer/settings/activity-log`):** Tenant-scoped immutable audit log table.
**Test cases:**
- [ ] TC-TEAM-01: Owner se `Invite Member` dabayein → Name, Email, Role bharein → Expected: `Invited` status ke saath user banta hai aur modal mein invite link dikhta hai.
- [ ] TC-TEAM-02: `Reviewer can view client credentials` ON karein → Reviewer se login karke client password reveal check karein → Expected: Ab Reviewer reveal kar sakta hai.
- [ ] TC-TEAM-03: Trial firm par 3 members poore hone par 4th invite karein → Expected: Plan limit upgrade message ke saath block hota hai.
- [ ] TC-TEAM-04: `Reviewer` ya `Staff` se URL `/filer/settings/team` kholein → Expected: `Access Denied` page dikhta hai.
- [ ] TC-TEAM-05: `/filer/settings/activity-log` kholein → Expected: Sirf apni firm ke audit entries dikhte hain (doosri firm ya Admin entries kabhi nahi).
**Role-wise difference:** Sirf Owner access kar sakta hai.
**Demo controls related:** Koi nahi.

---

## Subscription & Billing – `/filer/billing` (alias `/filer/subscription`)
**Kaun use karta hai:** **Owner only** (Reviewer/Staff ko `Access Denied`).
**Is screen kaam:** Plan usage dekhna, upgrade/renew karna, coupon lagana, aur GST invoice PDF download karna.
**Screen par kya hai:** `Current Subscription` card, Usage bars (Members, Clients, Storage, Returns), `Firm Referral Code`, `Available Plans` cards (`Upgrade`/`Renew`/`Current`), Billing History table + `Download Invoice` PDF.
**Test cases:**
- [ ] TC-BILL-01: `Enterprise` par `Upgrade` dabayein → Coupon `FINX20` lagayein → `Success` se pay karein → Expected: Plan `Enterprise` hota hai aur Billing History mein GST Invoice PDF download hota hai.
- [ ] TC-BILL-02: Checkout mein `Failure` outcome chunein → Expected: Clear error aur `Retry payment` dikhta hai, plan upgrade nahi hota.
- [ ] TC-BILL-03: Demo Controls mein `Sub Expiry (days)` ko `-10` karein → Expected: Red `Read-Only Mode` banner aata hai aur client/return create block ho jaata hai (downloads chalte rehte hain).
- [ ] TC-BILL-04: `Sub Expiry (days)` ko `-3` karein → Expected: `Grace Period` warning banner dikhta hai (writes allowed).
- [ ] TC-BILL-05: `Reviewer` ya `Staff` se `/filer/billing` kholein → Expected: `Access Denied` dikhta hai.
**Role-wise difference:** Sirf Owner access kar sakta hai.
**Demo controls related:** `Sub Expiry (days)`, `Trigger auto-renew now`.

---

## Help Centre & My Support – `/filer/help`, `/filer/support`, `/filer/support/:id`
**Kaun use karta hai:** Owner, Reviewer, Staff.
**Is screen kaam:** FAQs search karna, support ticket raise karna, reply karna, 7 din ke andar reopen karna aur CSAT rating dena.
**Screen par kya hai:** `/filer/help` (Searchable 16 FAQs, Topic Guides, Video Tutorials w/ `Coming soon` badge, Contact placeholders), `/filer/support` (`Raise Ticket` modal w/ Category, Priority, Attachments, My Tickets table), `/filer/support/:id` (Public thread — internal notes hidden, Reply, `Reopen Ticket`, 1–5 star CSAT).
**Test cases:**
- [ ] TC-HELP-01: `/filer/help` search mein `Aadhaar` likhein → Expected: Sirf Aadhaar-related FAQs filter hote hain.
- [ ] TC-SUP-01: `/filer/support` par `Raise Ticket` dabayein → Category, Priority, Subject, Description + PDF attach karein → Expected: Ticket ID (e.g. `TKT-1023`) list mein aati hai.
- [ ] TC-SUP-02: Admin `/admin/tickets/:id` par ek **Internal Note** add karein → Filer `/filer/support/:id` par dekhein → Expected: Internal note Filer ko bilkul nahi dikhta.
- [ ] TC-SUP-03: Resolved ticket par 3 din ke andar `Reopen Ticket` dabayein → Expected: Ticket wapas `In Progress` hota hai.
- [ ] TC-SUP-04: Resolved ticket par 5-star CSAT + comment submit karein → Expected: Rating save hoti hai.
**Role-wise difference:** Sabhi Filer users raise/view kar sakte hain (tenant-scoped).
**Demo controls related:** `Demo Clock (+1h / +4h / +1d / Reset)`.

---

## Filer Placeholders & 404 – `/filer/income`, `/filer/itr-preparation`, `/filer/settings`, `/filer/*`
**Kaun use karta hai:** Owner, Reviewer, Staff.
**Is screen kaam:** Future modules ke liye placeholder pages aur unknown URLs ke liye 404 page dikhana.
**Test cases:**
- [ ] TC-F404-01: `/filer/income` ya `/filer/itr-preparation` ya `/filer/settings` kholein → Expected: `ModulePlaceholder` page bina error ke khulta hai.
- [ ] TC-F404-02: `/filer/unknown-page` kholein → Expected: `404 • Filer Portal – Page not found` aur `Go to dashboard` button dikhta hai.
**Role-wise difference:** Sabhi Filer users ke liye same.
**Demo controls related:** Koi nahi.
