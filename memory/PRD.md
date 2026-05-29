# S & U MEK Engineers ERP — PRD

## Original Problem Statement
Custom ERP for S & U MEK Engineers Pvt. Ltd. (precision engineering / aerospace / defense manufacturer). Operating backbone is the 16-stage end-to-end workflow from RFQ receipt through customer feedback. Configurable job roles, departments, approvals; hybrid deployment (factory LAN + cloud for directors); role-based access; document revision control; audit logs; HR/payroll; accounts. Modern Linear/Notion/Monday-style dashboard.

## Architecture
- **Frontend**: React 19, React Router 7, Tailwind, Shadcn UI primitives, IBM Plex Sans, Lucide icons. Axios with `withCredentials: true`.
- **Backend**: FastAPI + Motor (MongoDB), all routes under `/api`. JWT auth (PyJWT + bcrypt) using httpOnly cookies (SameSite=None, Secure) with Bearer fallback. Audit log on every action, login brute-force lockout (5 fails / 15 min, keyed by email).
- **Data**: MongoDB collections (UUID `id` field, `_id` excluded everywhere) — users, rfqs, feasibility, costings, quotations, pos, jobs, dfm, purchase_requisitions, vendors, vendor_pos, grns, stock, stores_movements, production_jobs, machines, calibrations, inspections, ncrs, dispatches, feedbacks, employees, attendance, payroll, invoices, vendor_bills, documents, comments, approvals, audit_logs, login_attempts.

## User Personas / Roles (configurable)
director, admin, ppc_owner, design_owner, production_owner, qc_owner, stores_owner, procurement_owner, accounts_owner, hr_owner, machine_operator, inspector

## Core Requirements (static)
- 16-stage workflow w/ sign-off at every major gate (Director approval to advance)
- 10-tile operations dashboard (RFQs pending, Quotations pending, Active projects, Jobs delayed, Procurement pending, Production bottlenecks, QC pending, Dispatch pending, NCR open, Director approvals)
- Document control with revision/approval
- Audit log + login history
- HR + Payroll w/ approval flow
- Accounts (invoices + vendor bills)
- Optional QR/barcode fields (manual-friendly in V1)

## What's Been Implemented (2026-02 V1)
- ✅ JWT auth: login/logout/me/refresh, bcrypt, brute-force lockout (X-Forwarded-For aware, email-keyed), admin + 12 demo users seeded
- ✅ 16-module REST API + frontend pages (RFQs/Feasibility/Costings/Quotations/POs/Jobs/DFM/Procurement-PR-Vendors-VendorPOs-GRNs/Stores/Production/Machines+Calibrations/QC-Inspections-NCRs/Dispatch/Feedback)
- ✅ Generic approvals + comments + documents endpoints (work for any entity)
- ✅ Dashboard with 10 live KPI tiles aggregating across collections
- ✅ Admin page: users list, role change, activate/deactivate
- ✅ Audit log page (admin/director only)
- ✅ HR (employees), Attendance, Payroll w/ Director approve
- ✅ Accounts (customer invoices, vendor bills)
- ✅ Linear/Notion-style UI, IBM Plex Sans, 1px borders, no AI-slop colors, data-testid on every control
- ✅ Demo seed data so the dashboard is non-empty on first open
- ✅ Backend test suite at `/app/backend/tests/test_erp_backend.py` (18/20 passing, all critical paths)

## What's Been Implemented (2026-02 V4 — Reports + PDFs + Customer Portal + 2FA)
- ✅ **Reports module** (`/reports`): 6 reports with Recharts visuals — Machine OEE (Availability × Performance × Quality), Supplier Performance (on-time %, overdue count), Stock Ageing (0-30d/31-90d/91-180d/>180d buckets), NCR Pareto (by severity + root cause), Project Cost (material + labour roll-up from PRs/Vendor POs/operation logs), Tool Life / Calibration (overdue / due soon / OK)
- ✅ **Printable HTML / PDF** for Quotation, Job Card (route card), FAIR (AS9102-style), Payslip — opens styled HTML with auto "Print / Save as PDF" button (uses browser print-to-PDF; zero new deps)
- ✅ **Notifications**: `notifications` collection + bell icon in topbar with unread badge + dropdown; fired on customer-RFQ submission → PPC/Director, quotation approval → Accounts/PPC, dispatch approval → Accounts/Stores; backend logs an `EMAIL_SINK` line for every notification (ready for Resend/SendGrid plug-in later)
- ✅ **Customer Self-Service Portal** at `/customer` (dark-emerald theme to differentiate from vendor): Submit RFQ, My RFQs, Active Orders with progress %, Dispatches, Invoices. Admin/Accounts/Director can provision a customer login via `POST /api/customers/create-login`. Seeded `buyer@hal.in / Customer@12345`
- ✅ **2FA (TOTP)** for Director + Admin: `/api/auth/2fa/setup` returns secret + otpauth URL → QR via api.qrserver.com → `/verify` → enabled. Login becomes 2-step (password → OTP). Compatible with Google/Microsoft/**Zoho** Authenticator
- ✅ **IP allowlist** for Director role via `IP_ALLOWLIST` env var (comma-separated). Empty = no restriction (current default). Enforced at login for role=director.
- ✅ Auto-redirect on login by role: vendor → `/vendor`, customer → `/customer`, internal → `/`
- ✅ Sidebar adds: Reports & Analytics, Profile & 2FA

## What's Been Implemented (2026-02 V3 — Aerospace Depth)
- ✅ **Lots & traceability**: `lots` + `lot_movements` collections with forward/backward genealogy API (`/api/lots/{id}/genealogy`)
- ✅ **QC hold/release** at lot level — QC owner/inspector required to release
- ✅ **Route cards + operation logs**: job-level operation sequencing, shopfloor start/complete logging with qty_ok / qty_rej, progress bar per card
- ✅ **FAIR (First Article Inspection Report)** AS9102-style: characteristic-level pass/fail auto-computed from nominal ± tolerance vs measured; overall result; QC sign-off
- ✅ **CAPA workflow** (Corrective + Preventive Action) linked to NCR/Complaint/Audit triggers; status: open → in_progress → verified → closed
- ✅ **Configurable approval rules engine**: 10 default rules seeded (RFQ feasibility, Quotation, Vendor PO, Route Card release, Dispatch, FAIR, Payroll, Document, CAPA close, Lot release) — Admin → Approval Rules tab to add/edit/delete
- ✅ **Document revision lock**: approved documents become `locked: true`; only new revision (`/documents/{id}/new-revision`) can supersede them
- ✅ **Dashboard expanded to 14 KPI tiles** adding Lots on QC Hold, FAIR Pending, CAPA Open, Calibration Due (30d)
- ✅ Sidebar restructured: Route Cards added to Operations, Lots & Traceability + FAIR added to Execution

## What's Been Implemented (2026-02 V2 — Vendor Self-Service Portal)
- ✅ New `vendor` role with `vendor_id` linkage to vendors collection
- ✅ Vendor portal at `/vendor` (distinct dark-navy layout): My POs, Certificates, Profile
- ✅ Vendor flows: acknowledge PO (with notes), notify dispatch (courier + tracking), upload material test certificates
- ✅ Generic file upload endpoint (`/api/files/upload` + `/api/files/{id}`) writing to env-configurable `UPLOAD_DIR` — internal-server friendly
- ✅ Admin / Procurement Owner can provision a vendor login from the Vendors tab ("Create login" button) — returns initial password to share securely
- ✅ Auto-redirect by role on login (vendors → `/vendor`, internal users → `/`)
- ✅ Seed: 1 vendor user (vendor@aluindia.in / Vendor@12345) with 2 demo POs tied to first vendor

## Backlog (P0 / P1 / P2)
### P0 (next iteration)
- File upload endpoint w/ local-server-friendly storage path (env-configurable `UPLOAD_DIR`); link to documents collection
- PDF generation for Quotation, Job Card, Payslip (deferred from V1)
- Configurable approval-rule engine (currently director/admin-only on transition; UI to set per-stage rule)

### P1
- Reports module (RFQ status, project cost, machine utilisation, attendance, payroll, NCR Pareto)
- Notifications/escalations (overdue jobs, calibration due, low stock alerts)
- Customer portal (RFQ submission + status view)
- Vendor portal (PO ack, dispatch, certificates)

### P2
- Barcode/QR scanner hardware integration
- AI-assisted costing (LLM suggests rate from past data)
- LDAP/Active Directory sync for factory users
- Backup/restore CLI for local-server deployments
- Per-IP rate limiting via X-Forwarded-For + machine ID

## Test Credentials
See `/app/memory/test_credentials.md`.
