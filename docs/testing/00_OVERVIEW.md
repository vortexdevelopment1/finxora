# Finxora Manual Testing Guide – Overview

Yeh guide kisi bhi non-developer tester ke liye banayi gayi hai taaki woh Finxora ke har screen ko haath se kholkar test kar sake.

---

## 1. App Kaise Start Karein

1. Terminal kholein aur `frontend` folder mein jaayein:
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
2. Browser mein URL kholein: **`http://localhost:5173`** (yeh apne aap `/filer/login` par redirect karega).
3. Admin portal kholne ke liye **`http://localhost:5173/admin/login`** par jaayein.
4. Sabhi demo accounts ka password **`Demo@123`** hai. Login page par **Demo Accounts** panel se ek click mein bhi login kar sakte hain.
5. Testing shuru karne se pehle User Menu (top-right) kholkar **`Prepare for demo`** button dabayein (yeh demo data, demo clock, ERI failure rate `0%`, aur announcements ko clean state mein le aata hai).

---

## 2. Sabhi Demo Accounts ki Table

### Filer Portal (`/filer/login`)

| Portal | Role | Login Email | Firm | Password |
| --- | --- | --- | --- | --- |
| Filer | **Owner** (2FA OTP toast mein dikhta hai) | `rajesh@sharmaca.in` | Sharma & Associates | `                ` |
| Filer | **Reviewer** | `priya@sharmaca.in` | Sharma & Associates | `Demo@123` |
| Filer | **Staff** | `amit@sharmaca.in` | Sharma & Associates | `Demo@123` |
| Filer | **Owner** (2FA OTP toast mein dikhta hai) | `vikram@mehtatax.in` | Mehta Tax Consultants | `Demo@123` |
| Filer | **Reviewer** | `sneha@mehtatax.in` | Mehta Tax Consultants | `Demo@123` |
| Filer | **Staff** | `karan@mehtatax.in` | Mehta Tax Consultants | `Demo@123` |

### Admin Portal (`/admin/login`)

| Portal | Role | Login Email | Name / Team | Password |
| --- | --- | --- | --- | --- |
| Admin | **Super Admin** (2FA OTP toast mein dikhta hai) | `admin@enreta.in` | Enreta Super Admin | `Demo@123` |
| Admin | **Admin/Operations Manager** | `asha.ops@enreta.in` | Asha Menon (Operations) | `Demo@123` |
| Admin | **Sales Manager** | `rohan.sales@enreta.in` | Rohan Joshi (Sales) | `Demo@123` |
| Admin | **Sales Executive** | `kavita.sales@enreta.in` | Kavita Rao (Sales) | `Demo@123` |
| Admin | **Sales Executive** | `sandeep.sales@enreta.in` | Sandeep Kulkarni (Sales) | `Demo@123` |
| Admin | **Support Manager** | `suresh.sup@enreta.in` | Suresh Iyer (Support) | `Demo@123` |
| Admin | **Support Agent** (L1) | `divya.sup@enreta.in` | Divya Pillai (Support) | `Demo@123` |
| Admin | **Support Agent** (L1) | `arjun.sup@enreta.in` | Arjun Nair (Support) | `Demo@123` |
| Admin | **Onboarding/Customer Success** | `nikhil.cs@enreta.in` | Nikhil Verma (CS) | `Demo@123` |
| Admin | **Finance/Accounts** (Billing Support) | `meena.fin@enreta.in` | Meena Shah (Finance) | `Demo@123` |
| Admin | **Tax Content & Compliance** | `siddharth.tax@enreta.in` | CA Siddharth (Compliance) | `Demo@123` |
| Admin | **Marketing** | `pooja.mkt@enreta.in` | Pooja Bhatia (Marketing) | `Demo@123` |
| Admin | **Technical/DevOps** | `arjun.dev@enreta.in` | Arjun Dev (Engineering) | `Demo@123` |

---

## 3. Role Guide (Kaun Kya Dekhta Hai & Kya Block Hai)

### Filer Portal Roles
- **Owner:** CA firm ka partner/malik hota hai jo poori firm, billing aur team chalata hai. Sidebar mein sabhi items dikhte hain (`Dashboard`, `Clients`, `Returns`, `Tax Calculator`, `Notices`, `Documents`, `Tasks`, `Reports`, `Notifications`, `Team`, `Messages Log`, `Alert Settings`, `Activity Log`, `Billing`, `Help Centre`, `My Support`, `Settings`). Kuch bhi block nahi hai.
- **Reviewer:** Senior manager hota hai jo staff ke returns check aur approve karta hai. Sidebar mein `Team`, `Activity Log`, aur `Billing` **nahi** dikhte. Woh team invite, billing, aur activity log nahi khol sakta; client credentials sirf tab dekh sakta hai jab Owner ne toggle ON kiya ho.
- **Staff:** Junior preparer hota hai jo sirf assigned clients/returns par kaam karta hai. Sidebar mein `Team`, `Activity Log`, aur `Billing` **nahi** dikhte. Woh returns **Approve** nahi kar sakta, client **Delete** nahi kar sakta, aur un-assigned notices/tasks nahi dekh sakta. Returns tabhi file kar sakta hai jab Owner ne `Staff can file returns` ON kiya ho.

### Admin Portal Roles
- **Super Admin:** Enreta ka top admin jo sab kuch manage karta hai. Sidebar ke sabhi items dikhte hain (`Dashboard`, `Approvals`, `Filer Accounts`, `Plans & Coupons`, `Subscriptions`, `Staff Users`, `Roles`, `Tickets`, `Leads`, `Tax Config`, `ERI Monitor`, `Templates`, `Announcements`, `Audit Log`, `Settings`). Kuch bhi block nahi hai.
- **Admin/Operations Manager:** Daily operations aur subscriptions dekhta hai. Sidebar mein `Dashboard`, `Approvals`, `Filer Accounts`, `Plans & Coupons`, `Subscriptions`, `Staff Users`, `Roles`, `Tickets`, `Leads`, `Audit Log`, `Settings` dikhte hain. `Tax Config` aur `Templates`/`Announcements` edit nahi kar sakta.
- **Sales Manager:** Sales team aur targets manage karta hai. Sidebar mein `Dashboard`, `Approvals`, `Filer Accounts`, `Leads` dikhte hain. Billing, Support Tickets, Tax Config, aur Staff/Roles nahi khol sakta.
- **Sales Executive:** Sirf apne assigned leads par kaam karta hai. Sidebar mein `Dashboard`, `Approvals`, `Leads` dikhte hain. Doosre execs ke leads, targets edit, ya rules edit nahi kar sakta.
- **Support Manager:** Poori support queue, SLAs aur escalations dekhta hai. Sidebar mein `Dashboard`, `Approvals`, `Filer Accounts`, `Tickets`, `ERI Monitor` dikhte hain. Plans/Billing, Leads, aur Tax Config nahi khol sakta.
- **Support Agent:** Sirf apne assigned tickets solve karta hai. Sidebar mein `Dashboard`, `Approvals`, `Tickets` dikhte hain. Unassigned ya doosron ke tickets nahi dekh sakta.
- **Onboarding/Customer Success:** Nayi CA firms ko setup mein madad karta hai. Sidebar mein `Dashboard`, `Approvals`, `Filer Accounts`, `Tickets`, `Leads` dikhte hain. Billing refunds, Tax Config, aur Audit Log nahi khol sakta.
- **Finance/Accounts:** Payments, GST invoices, refunds aur coupons sambhalta hai. Sidebar mein `Dashboard`, `Approvals`, `Filer Accounts`, `Plans & Coupons`, `Subscriptions` dikhte hain. Support/Leads/Tax Config/Audit Log nahi khol sakta.
- **Tax Content & Compliance:** Tax slabs, rules verification aur templates manage karta hai. Sidebar mein `Dashboard`, `Approvals`, `Tax Config`, `Templates`, `Announcements` dikhte hain. Filer client data, billing, aur tickets nahi khol sakta.
- **Marketing:** Campaigns, coupons aur source attribution dekhta hai. Sidebar mein `Dashboard`, `Approvals`, `Leads`, `Templates`, `Announcements` dikhte hain. `/admin/leads` (individual leads list) **blocked** hai — sirf `/admin/leads/reports` khol sakta hai.
- **Technical/DevOps:** ERI gateway, logs aur platform settings monitor karta hai. Sidebar mein `Dashboard`, `Approvals`, `ERI Monitor`, `Audit Log`, `Settings` dikhte hain. `Filer Accounts` aur Filer client data **strictly blocked** hai.

---

## 4. Poora Business Flow (Ek Kahani ke Roop Mein)

1. **Signup & Trial:** Naya CA (`/filer/register`) par firm banata hai → Email/Mobile OTP verify karta hai → 14-day Trial chalu hota hai aur CRM mein `Trial` lead ban jaati hai.
2. **Team Setup:** Firm Owner (`rajesh@sharmaca.in`) `/filer/settings/team` par Reviewer/Staff invite karta hai aur toggles set karta hai.
3. **Client Master:** Owner ya Staff `/filer/clients` par clients add ya **Bulk Upload** karta hai; Owner `/filer/clients/:id` par **Request taxpayer consent** aur **Reveal** password check karta hai.
4. **Return Preparation:** Staff (`amit@sharmaca.in`) `/filer/returns` par **Start Return** click karta hai, **Import Data** (Form 16 / AIS) aur **Reconciliation** karta hai, aur **Submit for Review** dabata hai.
5. **Review & Approval:** Reviewer (`priya@sharmaca.in`) `/filer/returns/:id` par review karke **Approve** karta hai (ya comment ke saath **Send Back**).
6. **E-Filing & Bulk Queue:** Owner `/filer/returns` par Approved returns select karke **File Selected** (`/filer/filing-queue`) chalata hai → 15-digit Ack aur ITR-V PDF banta hai.
7. **E-Verify & CPC Refund/Notice:** Owner **E-Verify** (Aadhaar OTP) karta hai, phir **Refresh Status** dabakar CPC 143(1) intimation ya `Defective u/s 139(9)` notice dekhta hai.
8. **Notices, Tasks & Docs:** `/filer/notices` par auto-created notice dikhta hai, `/filer/tasks` par Kanban task banta hai, aur `/filer/documents` par saare PDFs save rehte hain.
9. **Client Communication:** Owner return par **Send to client** dabakar Email/WhatsApp bhejta hai jo `/filer/settings/messages` mein log hota hai.
10. **Billing & Renewal:** Owner `/filer/billing` par `FINX20` coupon lagakar upgrade karta hai aur GST invoice PDF download karta hai.
11. **Support Ticket:** Owner `/filer/support` par ticket raise karta hai; Support Agent (`divya.sup@enreta.in`) `/admin/tickets/:id` par reply karta hai aur SLA monitor hota hai.
12. **Admin Monitoring:** Super Admin (`admin@enreta.in`) `/admin/eri-monitor`, `/admin/approvals`, aur `/admin/audit-logs` par poora platform dekhta hai.
13. **CRM Lead to Customer:** Public user `/request-demo` bharta hai → Sales Exec (`kavita.sales@enreta.in`) `/admin/leads/:id` par demo schedule aur offer deta hai → Sales Manager (`rohan.sales@enreta.in`) discount approve karta hai → **Convert to Filer Account** se naya tenant + invoice ban jaata hai.
