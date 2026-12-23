# Fuji Gold Loan Management System — Backend Architecture Document

**Project:** Fuji Global Finance  
**Application:** Fuji Gold Loan Management System  
**Version:** 1.0.0 Enterprise Backend Specification  
**Date:** September 10, 2026  
**Status:** Approved Architectural Blueprint

---

## 1. System Technology Stack & Boundaries

The architecture strictly adheres to a serverless, database-first PostgreSQL + Supabase design pattern:

```
┌────────────────────────────────────────────────────────┐
│                   Frontend Layer                       │
│    Lovable (TanStack Start + React 19 + Tailwind CSS)  │
└──────────────────────────┬─────────────────────────────┘
                           │ API Requests
                           ▼
┌────────────────────────────────────────────────────────┐
│             TanStack Start Server Layer                │
│    (Server-side action wrappers & validation layer)    │
└──────────────────────────┬─────────────────────────────┘
                           │ Supabase Auth Context (JWT)
                           ▼
┌────────────────────────────────────────────────────────┐
│               Database & Storage Layer                 │
│                   Supabase Cloud                       │
├────────────────────────────────────────────────────────┤
│ - PostgreSQL Database with RLS & Stored Procedures     │
│ - Supabase Auth Engine (JWT, Custom Profiles, RBAC)    │
│ - Private Storage Buckets (Signed URLs)                │
└────────────────────────────────────────────────────────┘
```

### Stack Components

- **Frontend Framework:** TanStack Start (React 19 + TypeScript + Vite).
- **Backend Infrastructure:** Supabase Cloud (PostgreSQL 15+).
- **Authentication:** Supabase Auth with custom `profiles` schema and SMS/OTP Edge Function.
- **Authorization:** Database Row Level Security (RLS) + Role-Based Access Control (RBAC).
- **Business & Financial Logic:** Centralized PL/pgSQL RPC Stored Procedures & Atomic Functions.
- **File Storage:** Private Supabase Storage Buckets (`customer-photos`, `kyc-documents`, `gold-photos`, `loan-documents`).

---

## 2. Core Business Domain Modules

The backend contains 35 modular business domains:

1. **Authentication & Identity Mapping**
2. **Users & Profiles Management**
3. **Roles Master**
4. **Permissions Master**
5. **User-Role & Role-Permission RBAC Mappings**
6. **Customers Master**
7. **Customer Addresses**
8. **Customer KYC Verification Metadata**
9. **Gold Ornaments & Assets**
10. **Gold Asset Photographs**
11. **Gold Rates Master & History**
12. **RPG (Rate Per Gram) Master & History**
13. **Loan Applications State Machine**
14. **Loan Accounts Financial Identity**
15. **Loan Charge Configuration & Postings**
16. **Repayment Schedule Versioning**
17. **Repayment Schedule Items**
18. **Transaction Ledger & Balances**
19. **Transaction Allocations**
20. **Loan Approvals Workflow & Audit**
21. **Loan Disbursements Execution**
22. **Interest Collection Engine**
23. **Part Payment & Schedule Regeneration**
24. **Part Release of Gold Assets**
25. **Foreclosure Engine & Settlement**
26. **Loan Renewal Engine**
27. **Statements Engine**
28. **Loan Documents & Receipts**
29. **Document Templates Engine**
30. **Audit History & Logs**
31. **Branches Master**
32. **Bank Master**
33. **Item Master**
34. **System Settings & Business Rules Configuration**
35. **Dashboard & Operational Reporting Aggregations**

---

## 3. Database Entity Relationship Diagram & Schema Design

### Key Database Tables

```mermaid
erDiagram
    PROFILES ||--o{ USER_ROLES : has
    ROLES ||--o{ USER_ROLES : assigned
    ROLES ||--o{ ROLE_PERMISSIONS : maps
    PERMISSIONS ||--o{ ROLE_PERMISSIONS : includes

    CUSTOMERS ||--o{ CUSTOMER_ADDRESSES : has
    CUSTOMERS ||--o{ CUSTOMER_KYC : owns
    CUSTOMERS ||--o{ LOAN_APPLICATIONS : requests

    LOAN_APPLICATIONS ||--o{ LOAN_ASSETS : pledges
    LOAN_ASSETS ||--o{ LOAN_ASSET_PHOTOS : captures
    LOAN_APPLICATIONS ||--o{ LOAN_CHARGES : incurs
    LOAN_APPLICATIONS ||--o| LOAN_BANK_DETAILS : specifies
    LOAN_APPLICATIONS ||--o| LOAN_ACCOUNTS : generates
    LOAN_APPLICATIONS ||--o{ LOAN_APPROVALS : tracks
    LOAN_APPLICATIONS ||--o{ LOAN_DISBURSEMENTS : post

    LOAN_APPLICATIONS ||--o{ REPAYMENT_SCHEDULES : generates
    REPAYMENT_SCHEDULES ||--o{ REPAYMENT_SCHEDULE_ITEMS : contains

    LOAN_APPLICATIONS ||--o{ LOAN_TRANSACTIONS : posts
    LOAN_TRANSACTIONS ||--o{ LOAN_TRANSACTION_ALLOCATIONS : splits
    REPAYMENT_SCHEDULE_ITEMS ||--o{ LOAN_TRANSACTION_ALLOCATIONS : allocates
```

### Table Definitions Overview

- **`profiles`**: User profile identity linked to `auth.users(id)`.
- **`roles`**, **`permissions`**, **`user_roles`**, **`role_permissions`**: Granular RBAC tables enforcing permissions (`loan.create`, `loan.approve`, `loan.disburse`, `repayment.create`, `dashboard.view`, etc.).
- **`customers`**, **`customer_addresses`**, **`customer_kyc`**: Borrower KYC and demographic record.
- **`loan_applications`**: Central loan record with state tracking (`DRAFT`, `SUBMITTED`, `UNDER_REVIEW`, `APPROVED`, `REJECTED`, `PENDING_DISBURSAL`, `DISBURSED`, `ACTIVE`, `CLOSED`, `FORECLOSED`, `RENEWED`).
- **`loan_assets`**, **`loan_asset_photos`**, **`loan_asset_releases`**: Gold ornament details, weights (Gross, Stone, Net, 22C), calculated appraisal values, asset photographs, and release logs.
- **`loan_accounts`**: Active loan financial identity with transaction ledger reference.
- **`loan_transactions`**, **`loan_transaction_allocations`**: Immutable double-entry financial ledger capturing every debit/credit event, allocation across Principal, Interest, Fees, Penalty, and Cash Denominations.
- **`rpg_rates`**, **`gold_rates`**: Market rate per gram and 24K benchmark pricing history.
- **`charge_master`**, **`loan_charges`**: Configurable processing fees, renewal charges, GST rates.
- **`loan_renewals`**: Lineage table linking old loan accounts (`FG0GL100101`) to newly opened loan accounts (`FG0GL100102`).
- **`audit_logs`**: Immutable security audit trail recording actor, IP, entity, action, before/after JSON data.

---

## 4. Concurrency & Identifier Management

### Loan Account Number (`FG0GL100101`)

- **Prefix:** `FG0GL` (configurable via `system_settings`).
- **Sequence:** `loan_number_seq` (starts at `100101`).
- **Enforcement:** Generated server-side using atomic PostgreSQL sequence increment `nextval()`. Unique index `loan_applications_loan_id_key` prevents duplicates.
- **Validation Error Handling:** If a manual ID is submitted, PostgreSQL RPC validates format (`^FG0GL[0-9]{6,}$`) and checks uniqueness, raising exception code `LOAN_ID_ALREADY_EXISTS` ("This Loan ID is already in use. A loan already exists with this ID.").

### Packet Number (`PKT000101` / Custom Numeric Suffix)

- **Sequence:** `packet_number_seq`.
- **Format Check:** Numeric-only or standard packet prefix format.
- **Enforcement:** Database `UNIQUE` constraint guarantees no duplicate packet allocation across active loans.

---

## 5. Security & Authorization (RBAC + RLS)

### Roles & Permissions

| Role                         | Key Capabilities                                                                                                                                        |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Gold Loan Sales Person**   | Create loan application, view permitted loans, upload customer/KYC/gold photos, submit application, initiate renewal.                                   |
| **Gold Loan Credit Manager** | View pending approvals, inspect full application & pledged gold, approve/sanction loan amount, reject with mandatory remarks, view approval history.    |
| **Accountant**               | View approved loans & pending disbursals, execute disbursement with cash denomination / reference ID, collect repayments/interest, perform foreclosure. |
| **Super User**               | Full access to system configuration, user/role management, charge masters, gold rates, audit logs, and reports.                                         |

### Row Level Security (RLS) Strategy

- RLS enabled on all 30+ tables.
- Standard access checks encapsulated via helper functions:
  - `has_role(_user_id, _role)`
  - `has_permission(_user_id, _code)`
  - `is_super_user()`
  - `can_view_loan(_loan_id)`
  - `can_edit_loan(_loan_id)`
- Direct client `INSERT`/`UPDATE` bypasses are prohibited for financial calculations; client calls stored RPC functions.

---

## 6. Financial Ledger & Calculation Engine

### Formula Contracts

1. **Net Weight:** `Gross Weight - Stone Weight` (Enforced `Stone Weight <= Gross Weight`).
2. **22C Equivalent Weight:** `Net Weight × Carat / 22`.
3. **Appraised Gold Value:** `22C Weight × Applicable RPG`.
4. **Eligible Loan Amount:** `Sum of Asset Values` (capped by system LTV setting).
5. **Processing Charge:** `Loan Amount × Processing Fee %`.
6. **GST:** `Processing Charge × 18%`.
7. **Net Payable at Disbursement:** `Loan Amount - (Processing Charge + GST)` (if deduct at disbursement enabled).

### Cash Denomination Verification

For all `CASH` transactions (Disbursal, Interest Collection, Part Payment, Foreclosure):

- Mandatory input array: `[{ denomination: 500, count: 10 }, { denomination: 200, count: 5 }, ...]`
- Database RPC calculates: `Calculated Cash = SUM(denomination × count)`.
- If `Calculated Cash != Transaction Amount`, transaction rolls back with error `"Cash denomination sum does not match transaction amount."`

For non-cash modes (`NEFT`, `RTGS`, `IMPS`, `Bank Transfer`):

- Mandatory string validation for `Reference / UTR / Transaction ID`.

---

## 7. Storage Security Blueprint

- Storage Buckets:
  - `customer-photos` (Private)
  - `kyc-documents` (Private)
  - `gold-photos` (Private)
  - `loan-documents` (Private)
- Signed URLs with short expiration (e.g. 15 minutes) are generated server-side for viewing documents in UI previews.
- Maximum file size: **5 MB**. Supported MIME types: `image/jpeg`, `image/png`, `image/webp`, `application/pdf`.

---

## 8. Database RPC Function Suite

Centralized PostgreSQL RPC functions handle all critical operations:

1. `rpc_submit_loan_application(p_draft jsonb)`
2. `rpc_approve_loan(p_application_id uuid, p_sanctioned_amount numeric, p_roi numeric, p_remarks text)`
3. `rpc_reject_loan(p_application_id uuid, p_remarks text)`
4. `rpc_disburse_loan(p_application_id uuid, p_mode text, p_reference text, p_denominations jsonb)`
5. `rpc_record_interest_collection(p_application_id uuid, p_amount numeric, p_mode text, p_reference text, p_denominations jsonb)`
6. `rpc_record_part_payment(p_application_id uuid, p_principal_amount numeric, p_mode text, p_reference text, p_denominations jsonb)`
7. `rpc_release_loan_asset(p_application_id uuid, p_asset_id uuid, p_reason text)`
8. `rpc_record_foreclosure(p_application_id uuid, p_payments jsonb)`
9. `rpc_renew_loan(p_old_application_id uuid, p_new_loan_draft jsonb)`

---

## 9. Verification & Acceptance Criteria

- **Zero Unhandled Errors:** All database exceptions return structured business error JSON `{ ok: false, code, message }`.
- **Financial Atomicity:** Every financial event is transactional (`ROLLBACK` on failure).
- **Concurrency Safety:** Parallel requests cannot issue duplicate Loan IDs or Packet Numbers.
- **Frontend Compatibility:** Lovable UI remains 100% functional without visual or structural alterations.
