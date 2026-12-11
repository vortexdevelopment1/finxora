# Finxora Manual Testing Guide – Cross-Cutting Checks & Coverage

---

## 1. Permission Matrix Test

| Action | Owner | Reviewer | Staff | Kaise Test Karein |
| --- | --- | --- | --- | --- |
| Manage Billing (`/filer/billing`) | Allowed | Blocked | Blocked | Reviewer/Staff se `/filer/billing` kholein → `Access Denied`. |
| Manage Team (`/filer/settings/team`) | Allowed | Blocked | Blocked | Reviewer/Staff se `/filer/settings/team` kholein → `Access Denied`. |
| View Activity Log (`/filer/settings/activity-log`) | Allowed | Blocked | Blocked | Staff se `/filer/settings/activity-log` kholein → `Access Denied`. |
| Create / Edit Client (`/filer/clients`) | Allowed | Allowed | Allowed | `Add Client` button sabko dikhta hai. |
| Delete Client (`/filer/clients`) | Allowed | Allowed | Blocked | Staff ko row mein `Delete` icon nahi dikhta. |
| Reveal Client Password (`/filer/clients/:id`) | Allowed | Configurable | Blocked | Owner Team toggle OFF hone par Reviewer/Staff ko `Reveal` nahi dikhta. |
| Prepare & Submit Return (`/filer/returns/:id`) | Allowed | Allowed | Allowed | `Submit for Review` sabko dikhta hai. |
| Approve / Send Back Return | Allowed | Allowed | Blocked | Staff ko `Approve` / `Send Back` buttons nahi dikhte. |
| File Return (`/filer/returns/:id`, queue) | Allowed | Allowed | Configurable | Owner toggle `Staff can file returns` OFF par Staff ko `File Return` nahi dikhta. |
| View All Firm Reports (`/filer/reports`) | Allowed | Allowed | Own Only | Staff ko sirf apne returns ka data dikhta hai. |

### Key Admin Role Checks
- **DevOps (`arjun.dev@enreta.in`):** `/admin/filers` → **Blocked** (`Access Denied`); `/admin/eri-monitor`, `/admin/audit-logs`, `/admin/settings` → **Allowed**.
- **Marketing (`pooja.mkt@enreta.in`):** `/admin/leads` → **Blocked** (`Marketing Role – Reports Only`); `/admin/leads/reports` → **Allowed** (Source/UTM only).
- **Support Agent (`divya.sup@enreta.in`):** `/admin/tickets` → sirf apne assigned tickets dikhte hain; `/admin/plans` → **Blocked**.
- **Sales Executive (`kavita.sales@enreta.in`):** `/admin/leads` → sirf apne assigned leads dikhte hain; `/admin/leads/settings` edit → **Blocked**.

---

## 2. Tenant Isolation Test (Sharma vs Mehta)

- [ ] **TC-ISO-01:** `rajesh@sharmaca.in` (Sharma & Associates) se `/filer/clients` par ek naya client `TEST SHARMA CLIENT` banayein → Sign out → `vikram@mehtatax.in` (Mehta Tax Consultants) se login karein → `/filer/clients`, `/filer/returns`, `/filer/notices`, `/filer/documents`, `/filer/tasks`, `/filer/settings/activity-log` check karein → **Expected:** `TEST SHARMA CLIENT` ya Sharma ka koi bhi data Mehta ko kabhi nahi dikhta.
- [ ] **TC-ISO-02:** Same PAN (e.g. `ABCDE1234F`) Sharma mein add karein aur phir Mehta mein bhi add karein → **Expected:** Dono alag tenants mein same PAN allowed hai; sirf ek hi tenant ke andar duplicate PAN block hota hai.

---

## 3. Auth, Security & Account Lifecycle Checks

- [ ] **TC-SEC-01 (2FA):** Owner (`rajesh@sharmaca.in`) aur Super Admin (`admin@enreta.in`) login par 2FA OTP maanga jaata hai (toast mein dikhta hai); Staff/Reviewer ko nahi.
- [ ] **TC-SEC-02 (Lockout):** 5 baar galat password daalne par account 15 min ke liye lock hota hai.
- [ ] **TC-SEC-03 (Session Timeout):** `/admin/settings` mein `Session Timeout (Minutes)` ko `1` karein → Filer portal par 1 min inactivity par auto-logout hota hai (warning modal ke saath).
- [ ] **TC-SEC-04 (Suspended Firm):** `/admin/filers` par firm suspend karne par us firm ke kisi bhi user ka login block hota hai.
- [ ] **TC-SEC-05 (Closed Account):** `/admin/filers/:id` par `Close Account` karne par Owner 30 din tak read-only login karke `Export All Data (ZIP)` kar sakta hai; Staff/Reviewer turant block hote hain.

---

## 4. Subscription States Checklist

| State | Kaise Trigger Karein | Kya Works Hai | Kya Blocked Hai |
| --- | --- | --- | --- |
| **Trial** | Naya signup (`/filer/register`) | Sabhi features (3 members, 25 clients, 500 MB limit) | Limit cross karne par invite/upload/client add block |
| **Active** | Seeded firms (`Prepare for demo`) | Sabhi plan features | Plan limits ke upar actions |
| **Grace** | Demo Controls `Sub Expiry (days)` = `-3` | Full read/write + red Grace warning banner | Koi write block nahi |
| **Read-Only** | Demo Controls `Sub Expiry (days)` = `-10` | View, PDF/Excel download, Billing renew | Client/return create/edit, file, e-verify, import, upload (`assertWritable()`) |

---

## 5. Demo Controls Reference (User Menu)

| Control | Kya Karta Hai | Kab Use Karein | Kaise Reset Karein |
| --- | --- | --- | --- |
| `Failure Rate` (`0%` / `10%` / `50%`) | Mock ERI calls ki failure probability set karta hai | Auto-retry demo dikhane ke liye | `0%` chunein ya `Prepare for demo` |
| `Portal Down` | ERI gateway ko down (`PORTAL_UNAVAILABLE`) karta hai | Error handling / ERI monitor dikhane ke liye | Uncheck karein ya `Prepare for demo` |
| `Fast-Forward CPC` | Filed return ko seedhe `Refresh Status` karne deta hai | Demo mein turant 143(1)/Refund dikhane ke liye | Uncheck karein ya `Prepare for demo` |
| `Sub Expiry (days)` | Active firm ki expiry `30, 7, 1, 0, -3, -10` days set karta hai | Trial/Grace/Read-only banners dikhane ke liye | `30d` chunein ya `Prepare for demo` |
| `Trigger auto-renew now` | Mock UPI AutoPay renewal chalata hai | Auto-renew demo ke liye | `Prepare for demo` |
| `Demo Clock (+1h / +4h / +1d / Reset)` | `clock.now()` ko aage badhata hai + SLAs evaluate karta hai | Ticket SLA escalation / 7-day auto-close dikhane ke liye | `Reset` dabayein |
| `Sim Email Tkt` / `Sim WA Tkt` | Random firm ke liye inbound ticket banata hai | Admin Support queue live dikhane ke liye | `Prepare for demo` |
| `Sim WA Lead` / `Sim Email Lead` | Naya inbound CRM lead banata hai | Admin Leads pipeline live dikhane ke liye | `Prepare for demo` |
| `Prepare for demo` | Data, clock, ERI (`0%`), announcements sab clean karta hai (login rakhta hai) | Har client demo se pehle | Khud hi reset button hai |
| `Reset demo data` | Sab kuch reset karke sign out karta hai | Fresh login flow dikhane ke liye | Dobara login karein |

---

## 6. Dark Mode & Mobile (`390px`) Checklist

Har page par Header ka Moon/Sun icon dabakar Dark Mode aur Chrome DevTools mein `390×844` mobile view check karein:
- [ ] **No white boxes / unreadable text:** `/filer/dashboard`, `/filer/clients`, `/filer/returns`, `/filer/returns/:id`, `/filer/tax-computation`, `/filer/notices`, `/filer/documents`, `/filer/tasks`, `/filer/billing`, `/filer/support`, `/admin/dashboard`, `/admin/filers`, `/admin/tickets`, `/admin/leads`.
- [ ] **Responsive tables & no page overflow:** Wide tables (`Clients`, `Returns`, `Notices`, `Admin Filers`, `Tickets`, `Audit Log`) apne container ke andar horizontally scroll hote hain; poora page horizontal scroll nahi karta.
- [ ] **Mobile drawer:** `390px` par hamburger menu sidebar kholta aur band karta hai.

---

## 7. `"Prepare for demo"` vs `"Reset demo data"` – Kya Reset Hota Hai

1. `db.clearAll()` (`finxora_*` keys clear).
2. `blobStore.clearAllBlobs()` (IndexedDB uploaded/generated PDFs clear).
3. `seedDatabase()` (2 firms, 19 users, 36 clients, returns, notices, tasks, 22 tickets, 42 leads, plans, coupons, targets, sample Form 16 PDFs).
4. `Prepare for demo` iske saath `clock.resetClock()`, `setEriConfig({ failureRate: 0, portalDown: false, fastForward: false })`, `announcement_dismissals = {}` bhi karta hai aur current user ko logged-in rakhta hai.

---

## 8. Bug Log Template

| TC ID | Screen | Steps to Reproduce | Expected Result | Actual Result | Screenshot | Status |
| --- | --- | --- | --- | --- | --- | --- |
| `TC-___-__` | | | | | | Open / Fixed |

---

## 9. Final Route Coverage Matrix (Every Route in `router.jsx`)

| Route in `router.jsx` | Covered In File & Section |
| --- | --- |
| `/` (redirect → `/filer/login`) | `00_OVERVIEW.md` §1 |
| `/filer/login` | `01_FILER_PORTAL.md` – Filer Login |
| `/filer/register` | `01_FILER_PORTAL.md` – Filer Signup |
| `/filer/forgot-password` | `01_FILER_PORTAL.md` – Forgot Password |
| `/admin/login` | `02_ADMIN_PORTAL.md` – Admin Login |
| `/request-demo` | `02_ADMIN_PORTAL.md` – Public Lead Pages |
| `/contact` | `02_ADMIN_PORTAL.md` – Public Lead Pages |
| `/filer` (index → `/filer/dashboard`) | `01_FILER_PORTAL.md` – Practice Dashboard |
| `/filer/dashboard` | `01_FILER_PORTAL.md` – Practice Dashboard |
| `/filer/clients` | `01_FILER_PORTAL.md` – Clients List |
| `/filer/clients/:id` | `01_FILER_PORTAL.md` – Client Profile |
| `/filer/returns` | `01_FILER_PORTAL.md` – Returns List |
| `/filer/returns/:id` | `01_FILER_PORTAL.md` – Return Wizard |
| `/filer/filing-queue` | `01_FILER_PORTAL.md` – Bulk Filing Queue |
| `/filer/tax-computation` | `01_FILER_PORTAL.md` – Tax Calculator |
| `/filer/notices` | `01_FILER_PORTAL.md` – Notices Register & Detail |
| `/filer/notices/:id` | `01_FILER_PORTAL.md` – Notices Register & Detail |
| `/filer/documents` | `01_FILER_PORTAL.md` – Documents Repository |
| `/filer/tasks` | `01_FILER_PORTAL.md` – Team Tasks |
| `/filer/reports` | `01_FILER_PORTAL.md` – Reports |
| `/filer/notifications` | `01_FILER_PORTAL.md` – Notifications, Alert Settings & Messages Log |
| `/filer/settings/notifications` | `01_FILER_PORTAL.md` – Notifications, Alert Settings & Messages Log |
| `/filer/settings/messages` | `01_FILER_PORTAL.md` – Notifications, Alert Settings & Messages Log |
| `/filer/settings/team` | `01_FILER_PORTAL.md` – Team Settings & Activity Log |
| `/filer/settings/activity-log` | `01_FILER_PORTAL.md` – Team Settings & Activity Log |
| `/filer/billing` | `01_FILER_PORTAL.md` – Subscription & Billing |
| `/filer/subscription` | `01_FILER_PORTAL.md` – Subscription & Billing |
| `/filer/help` | `01_FILER_PORTAL.md` – Help Centre & My Support |
| `/filer/support` | `01_FILER_PORTAL.md` – Help Centre & My Support |
| `/filer/support/:id` | `01_FILER_PORTAL.md` – Help Centre & My Support |
| `/filer/income` | `01_FILER_PORTAL.md` – Filer Placeholders & 404 |
| `/filer/itr-preparation` | `01_FILER_PORTAL.md` – Filer Placeholders & 404 |
| `/filer/settings` | `01_FILER_PORTAL.md` – Filer Placeholders & 404 |
| `/filer/*` | `01_FILER_PORTAL.md` – Filer Placeholders & 404 |
| `/admin` (index → `/admin/dashboard`) | `02_ADMIN_PORTAL.md` – Super Admin Dashboard |
| `/admin/dashboard` | `02_ADMIN_PORTAL.md` – Super Admin Dashboard |
| `/admin/approvals` | `02_ADMIN_PORTAL.md` – Approvals Queue |
| `/admin/filers` | `02_ADMIN_PORTAL.md` – Filer Accounts & Detail |
| `/admin/filers/:id` | `02_ADMIN_PORTAL.md` – Filer Accounts & Detail |
| `/admin/plans` | `02_ADMIN_PORTAL.md` – Plans & Coupons |
| `/admin/subscriptions` | `02_ADMIN_PORTAL.md` – Subscriptions & Payments |
| `/admin/payments` | `02_ADMIN_PORTAL.md` – Subscriptions & Payments |
| `/admin/staff` | `02_ADMIN_PORTAL.md` – Staff Users & Roles |
| `/admin/roles-permissions` | `02_ADMIN_PORTAL.md` – Staff Users & Roles |
| `/admin/eri-monitor` | `02_ADMIN_PORTAL.md` – ERI API Monitor |
| `/admin/tickets` | `02_ADMIN_PORTAL.md` – Support Tickets, Detail, Settings & Reports |
| `/admin/support` | `02_ADMIN_PORTAL.md` – Support Tickets, Detail, Settings & Reports |
| `/admin/tickets/:id` | `02_ADMIN_PORTAL.md` – Support Tickets, Detail, Settings & Reports |
| `/admin/tickets/settings` | `02_ADMIN_PORTAL.md` – Support Tickets, Detail, Settings & Reports |
| `/admin/tickets/reports` | `02_ADMIN_PORTAL.md` – Support Tickets, Detail, Settings & Reports |
| `/admin/leads` | `02_ADMIN_PORTAL.md` – CRM Leads, Detail, Rules, Targets & Reports |
| `/admin/crm` | `02_ADMIN_PORTAL.md` – CRM Leads, Detail, Rules, Targets & Reports |
| `/admin/leads/:id` | `02_ADMIN_PORTAL.md` – CRM Leads, Detail, Rules, Targets & Reports |
| `/admin/leads/settings` | `02_ADMIN_PORTAL.md` – CRM Leads, Detail, Rules, Targets & Reports |
| `/admin/leads/targets` | `02_ADMIN_PORTAL.md` – CRM Leads, Detail, Rules, Targets & Reports |
| `/admin/leads/reports` | `02_ADMIN_PORTAL.md` – CRM Leads, Detail, Rules, Targets & Reports |
| `/admin/templates` | `02_ADMIN_PORTAL.md` – Templates, Announcements, Tax Config, Audit Log & Settings |
| `/admin/announcements` | `02_ADMIN_PORTAL.md` – Templates, Announcements, Tax Config, Audit Log & Settings |
| `/admin/tax-configuration` | `02_ADMIN_PORTAL.md` – Templates, Announcements, Tax Config, Audit Log & Settings |
| `/admin/tax-config` | `02_ADMIN_PORTAL.md` – Templates, Announcements, Tax Config, Audit Log & Settings |
| `/admin/audit-logs` | `02_ADMIN_PORTAL.md` – Templates, Announcements, Tax Config, Audit Log & Settings |
| `/admin/audit-log` | `02_ADMIN_PORTAL.md` – Templates, Announcements, Tax Config, Audit Log & Settings |
| `/admin/settings` | `02_ADMIN_PORTAL.md` – Templates, Announcements, Tax Config, Audit Log & Settings |
| `/admin/revenue` | `02_ADMIN_PORTAL.md` – Admin Placeholders & 404 |
| `/admin/api-monitoring` | `02_ADMIN_PORTAL.md` – Admin Placeholders & 404 |
| `/admin/*` | `02_ADMIN_PORTAL.md` – Admin Placeholders & 404 |
| `/design-system` | `02_ADMIN_PORTAL.md` – Admin Login (`TC-ALOGIN-05`) |
| `*` (root 404) | `01_FILER_PORTAL.md` & `02_ADMIN_PORTAL.md` |
