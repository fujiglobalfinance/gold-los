# Fuji Gold Loan Management System — Backend Assessment

**Project:** Fuji Global Finance  
**Application:** Fuji Gold Loan Management System  
**Date:** September 10, 2026  
**Author:** Backend Architect & Senior PostgreSQL/Supabase Engineer

---

## Executive Summary

This document presents a comprehensive assessment of the existing backend architecture, database schema, Supabase configuration, security posture, and data-access contracts for the Fuji Gold Loan Management System.

The existing frontend built with Lovable is fully preserved as the visual and user-experience contract. The objective of this phase is to establish an enterprise-grade, concurrency-safe, financially atomic PostgreSQL/Supabase backend foundation.

---

## A. Current Architecture

```
┌─────────────────────────────────────────────────────────┐
│                    Lovable Frontend                     │
│    (TanStack Start + React 19 + Vite + Tailwind CSS)    │
└──────────────────────────┬──────────────────────────────┘
                           │
             TanStack Start Server Functions
             (src/lib/*.functions.ts API Layer)
                           │
             ┌─────────────┴─────────────┐
             │ Supabase JS Client (v2)   │
             └─────────────┬─────────────┘
                           │ HTTPS / PostgREST / RLS
                           ▼
             ┌───────────────────────────┐
             │       Supabase Cloud      │
             │   (xcrljbeaqsxailqefgsz)  │
             ├───────────────────────────┤
             │ - PostgreSQL 15+          │
             │ - Supabase Auth (JWT)     │
             │ - Row Level Security      │
             │ - Storage Private Buckets │
             └───────────────────────────┘
```

- **Frontend:** TanStack Start full-stack framework with React 19.
- **Server API Layer:** `createServerFn` handlers in `src/lib/*.functions.ts` acting as the server-side API bridge between frontend components and Supabase.
- **Data Access:** Supabase JS Client (`@supabase/supabase-js` v2) utilizing both authenticated client connections and `supabaseAdmin` service-role client for privileged operations.
- **Database Engine:** PostgreSQL hosted on Supabase Cloud.

---

## B. Existing Supabase Configuration

- **Project ID:** `xcrljbeaqsxailqefgsz`
- **Supabase URL:** `https://xcrljbeaqsxailqefgsz.supabase.co`
- **Environment Variables:** Configured in `.env` (`VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_PROJECT_ID`).
- **Migrations Tracked:** 10 SQL migrations in `supabase/migrations/`:
  1. `20260905112755_...`: Enums, `profiles`, `roles`, `permissions`, `user_roles`, `role_permissions`, `branch_master`, `bank_master`, `item_master`, `charge_master`, `gold_rates`, `system_settings`, sequence generators (`loan_number_seq`, `packet_number_seq`).
  2. `20260905112825_...`: Security DEFINER function execute permissions setup.
  3. `20260905112959_...`: Core business tables (`customers`, `customer_addresses`, `customer_kyc`, `loan_applications`, `loan_assets`, `loan_asset_photos`, `loan_bank_details`, `loan_charges`, `loan_accounts`, `repayment_schedules`, `repayment_schedule_items`, `loan_transactions`, `loan_transaction_allocations`, `loan_documents`, `document_templates`, `audit_logs`).
  4. `20260905113042_...`: Storage objects RLS policies.
  5. `20260905113218_...`: `password_reset_otps` table for username-based password recovery.
  6. `20260908085047_...`: 24K gold rate support (`rate_per_gram_24k`), `current_gold_rates()` function, default fee percentages in system settings.
  7. `20260908092245_...`: Function permissions revokes/grants refinement & RLS policy for reset OTPs.
  8. `20260908100817_...`: Active charge master entries (`Processing Fees`, `Renewal Charges`), unique indexes for `loan_id` and `packet_number`.
  9. `20260908111406_...`: Execution grants for `is_super_user()` and `has_role()`.
  10. `20260908124728_...`: Execution grants for `can_view_loan()`, `can_edit_loan()`, `current_permissions()`.

---

## C. Existing Tables

| Table Name                     | Primary Purpose                            | Key Fields                                                                                                                                                          |
| ------------------------------ | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `profiles`                     | User profiles linked to Auth               | `id` (FK auth.users), `username`, `first_name`, `last_name`, `mobile`, `email`, `branch_id`, `status`                                                               |
| `roles`                        | System roles master                        | `id`, `role` (enum: `gold_loan_sales_person`, `gold_loan_credit_manager`, `accountant`, `super_user`), `name`, `description`                                        |
| `permissions`                  | Granular security permissions              | `id`, `code` (e.g. `loan.create`, `loan.approve`), `module`, `description`                                                                                          |
| `role_permissions`             | RBAC role-to-permission mapping            | `id`, `role`, `permission_code`                                                                                                                                     |
| `user_roles`                   | User-to-role assignment                    | `id`, `user_id` (FK auth.users), `role`                                                                                                                             |
| `branch_master`                | Company branch office master               | `id`, `code`, `name`, `city`, `state`, `status`                                                                                                                     |
| `bank_master`                  | Commercial bank master                     | `id`, `name`, `short_code`, `status`                                                                                                                                |
| `item_master`                  | Gold ornament category master              | `id`, `name`, `sort_order`, `status`                                                                                                                                |
| `charge_master`                | Configurable charge fee structure          | `id`, `name`, `charge_type` (percentage/flat), `value`, `deduct_at_disbursement`, `status`                                                                          |
| `gold_rates`                   | Historical and active gold market rates    | `id`, `rate_per_gram` (22K), `rate_per_gram_24k`, `effective_from`, `effective_to`, `status`                                                                        |
| `system_settings`              | Dynamic business rules & config            | `key`, `value` (jsonb), `description`                                                                                                                               |
| `customers`                    | Borrower demographic master                | `id`, `first_name`, `middle_name`, `last_name`, `father_name`, `mother_name`, `spouse_name`, `date_of_birth`, `gender`, `marital_status`, `mobile`, `photo_path`    |
| `customer_addresses`           | Borrower address details                   | `id`, `customer_id`, `address_type`, `line1`, `line2`, `landmark`, `city`, `district`, `state`, `pincode`                                                           |
| `customer_kyc`                 | KYC identification metadata                | `id`, `customer_id`, `document_type`, `document_number`, `document_name`, `file_path`, `verification_status`, `verified_by`                                         |
| `loan_applications`            | Main loan application entity               | `id`, `loan_id`, `packet_number`, `customer_id`, `branch_id`, `case_type`, `status`, `loan_amount`, `tenure_months`, `roi`, `gold_rate_per_gram`                    |
| `loan_assets`                  | Pledged gold ornaments                     | `id`, `loan_application_id`, `sr_no`, `item_name`, `other_ornament_name`, `carat`, `quantity`, `gross_weight`, `stone_weight`, `net_weight`, `weight_22c`, `amount` |
| `loan_asset_photos`            | Gold asset photograph metadata             | `id`, `loan_application_id`, `file_path`, `caption`                                                                                                                 |
| `loan_bank_details`            | Borrower bank payout details               | `id`, `loan_application_id`, `bank_id`, `bank_name`, `ifsc_code`, `account_number`, `account_holder_name`                                                           |
| `loan_charges`                 | Applied loan charges breakdown             | `id`, `loan_application_id`, `charge_master_id`, `name`, `charge_type`, `value`, `amount`, `deduct_at_disbursement`                                                 |
| `loan_accounts`                | Active/Disbursed loan ledger identity      | `id`, `loan_application_id`, `loan_id`, `disbursed_amount`, `disbursement_date`, `maturity_date`, `status`                                                          |
| `repayment_schedules`          | Versioned repayment header                 | `id`, `loan_application_id`, `version`, `is_current`, `start_date`, `interval_days`                                                                                 |
| `repayment_schedule_items`     | Individual installment schedule lines      | `id`, `schedule_id`, `installment_no`, `due_date`, `principal`, `interest`, `fees`, `total_due`, `closing_principal`, `status`, `paid_amount`                       |
| `loan_transactions`            | Authoritative financial transaction ledger | `id`, `loan_application_id`, `txn_type`, `txn_date`, `amount`, `direction`, `payment_mode`, `reference`, `narration`, `created_by`                                  |
| `loan_transaction_allocations` | Transaction payment splits                 | `id`, `transaction_id`, `schedule_item_id`, `principal`, `interest`, `fees`, `penalty`                                                                              |
| `loan_documents`               | Generated/uploaded loan docs               | `id`, `loan_application_id`, `doc_type`, `file_path`, `generated`                                                                                                   |
| `document_templates`           | Printable document templates               | `id`, `code`, `name`, `body`, `file_path`, `variables`                                                                                                              |
| `audit_logs`                   | Immutable audit trail                      | `id`, `actor_id`, `action`, `entity`, `entity_id`, `before_data`, `after_data`, `ip_address`                                                                        |
| `password_reset_otps`          | Server-managed OTP codes for reset         | `id`, `user_id`, `username`, `mobile`, `code_hash`, `attempts`, `expires_at`, `consumed_at`                                                                         |

---

## D. Existing Relationships

- `profiles.id` ──1:1── `auth.users.id`
- `user_roles.user_id` ──M:1── `auth.users.id`
- `role_permissions.permission_code` ──M:1── `permissions.code`
- `customer_addresses.customer_id` ──M:1── `customers.id`
- `customer_kyc.customer_id` ──M:1── `customers.id`
- `loan_applications.customer_id` ──M:1── `customers.id`
- `loan_applications.branch_id` ──M:1── `branch_master.id`
- `loan_applications.sales_person_id` ──M:1── `auth.users.id`
- `loan_assets.loan_application_id` ──M:1── `loan_applications.id`
- `loan_bank_details.loan_application_id` ──1:1── `loan_applications.id`
- `loan_charges.loan_application_id` ──M:1── `loan_applications.id`
- `loan_accounts.loan_application_id` ──1:1── `loan_applications.id`
- `repayment_schedules.loan_application_id` ──M:1── `loan_applications.id`
- `repayment_schedule_items.schedule_id` ──M:1── `repayment_schedules.id`
- `loan_transactions.loan_application_id` ──M:1── `loan_applications.id`
- `loan_transaction_allocations.transaction_id` ──M:1── `loan_transactions.id`
- `loan_transaction_allocations.schedule_item_id` ──M:1── `repayment_schedule_items.id`

---

## E. Existing Authentication

- Uses **Supabase Auth** (`auth.users`).
- UX supports **Username Login** mapped via `profiles.username`.
- Password recovery uses `password_reset_otps` (code stored as SHA-256 hash `code_hash`).
- Password is never stored or exposed in plaintext.

---

## F. Existing RLS

- Row Level Security (RLS) is **enabled** on all public tables.
- Helper functions `is_super_user()`, `has_permission()`, `can_view_loan()`, `can_edit_loan()` encapsulate access rules.
- Granular permissions (`loan.view`, `loan.view_all`, `loan.create`, `loan.edit`, `loan.approve`, `loan.disburse`, `repayment.create`, `dashboard.view`, `superuser.access`, `master.manage`, `user.manage`, `audit.view`) govern role capabilities.

---

## G. Existing Storage

- Supabase Storage buckets configured:
  - `loan-assets` (private)
  - `customer-photos` (private)
  - `kyc-documents` (private)
- Storage RLS policies ensure only authenticated staff with appropriate permissions can read or upload objects.

---

## H. Existing Frontend/Backend Contracts

- Frontend API functions (`src/lib/loans.functions.ts`, `servicing.functions.ts`, `masters.functions.ts`, `auth.functions.ts`, `dashboard.functions.ts`, `reports.functions.ts`) wrap server requests via TanStack Start `createServerFn`.
- Inputs are strictly validated with Zod schemas.
- Data returns structured objects (`{ ok: true, data }` or `{ ok: false, error: string }`).

---

## I. Problems Found & Gaps Identified

1. **Race Condition & Concurrency Vulnerability in Loan Account Numbering:**
   Currently `next_loan_id()` function exists in PostgreSQL, but frontend forms allow direct editing or supply of `loanId`. If two sales officers submit simultaneously, collisions or manual overwrite risks exist. Final atomic enforcement inside PostgreSQL RPC with strict locking and uniqueness error translation is required.

2. **Packet Number Concurrency & Format Enforcement:**
   Packet numbers can currently be input as strings. Database-level validation is needed to enforce positive numeric format, uniqueness checks, and guard against accidental overwrites.

3. **Lack of PostgreSQL Database RPC Atomicity for Financial Operations:**
   Financial lifecycle mutations (Loan Approval, Disbursement, Interest Collection, Part Payment, Part Release, Foreclosure, Renewal) currently perform multi-step database queries in JavaScript server code (`servicing.functions.ts`). If a server error or disconnection occurs mid-execution, partial writes occur. All financial state transitions MUST be encapsulated inside atomic PostgreSQL stored procedures (RPC functions) using explicit database transactions.

4. **Structured Cash Denomination Ledger Support:**
   `loan_transactions` does not currently store structured cash denomination details (`₹500 x N`, `₹200 x N`, etc.) required for physical vault auditability during cash disbursals and cash collections.

5. **Missing Domain Entities & Reference Master Tables:**
   - `rpg_rates`: Rate Per Gram master/history table distinct from 24K gold rates.
   - `loan_asset_releases`: Asset release tracking table to mark individual ornaments as released without destroying audit history.
   - `loan_renewals`: Link table connecting expired/renewed loan accounts to newly generated loan account numbers.
   - `loan_approvals` & `loan_disbursements`: Dedicated audit step records capturing decision remarks, exact timestamps, and disburser identity.

6. **Address Data Schema Refinement:**
   The user prompt requires standardizing borrower addresses to: `Full Address`, `State`, `District`, `City/Town`, `Pincode` (without arbitrary `line2` / `landmark`).

---

## J. Proposed Architecture

The proposed architecture keeps the entire existing Lovable UI intact while establishing PostgreSQL RPC functions for every critical business operation.

```
┌────────────────────────────────────────────────────────┐
│                   Lovable Frontend                     │
│          (UI components - unchanged visually)          │
└──────────────────────────┬─────────────────────────────┘
                           │ Zod-validated input
                           ▼
┌────────────────────────────────────────────────────────┐
│            TanStack Start Server Layer                 │
│         (src/lib/*.functions.ts RPC callers)          │
└──────────────────────────┬─────────────────────────────┘
                           │ RPC execution with Auth JWT
                           ▼
┌────────────────────────────────────────────────────────┐
│               PostgreSQL Database Layer                │
│                                                        │
│  ┌──────────────────────────────────────────────────┐  │
│  │ RPC Functions (Atomic Transactions):             │  │
│  │  - rpc_submit_loan_application()                 │  │
│  │  - rpc_approve_loan_application()                │  │
│  │  - rpc_disburse_loan()                           │  │
│  │  - rpc_record_interest_collection()              │  │
│  │  - rpc_record_part_payment()                     │  │
│  │  - rpc_record_part_release()                     │  │
│  │  - rpc_record_foreclosure()                      │  │
│  │  - rpc_renew_loan()                              │  │
│  └──────────────────────────────────────────────────┘  │
│  ┌──────────────────────────────────────────────────┐  │
│  │ Normalized Schema + Constraints + RLS + Triggers │  │
│  └──────────────────────────────────────────────────┘  │
└────────────────────────────────────────────────────────┘
```

---

## K. Migration Strategy

1. **Incremental Non-Destructive Schema Extension:** Apply migration scripts to add missing tables (`rpg_rates`, `loan_asset_releases`, `loan_renewals`, `loan_approvals`, `loan_disbursements`), add cash denomination JSONB columns to `loan_transactions`, and enforce numeric/CHECK constraints.
2. **Atomic PostgreSQL RPC Functions:** Deploy PL/pgSQL RPC procedures for state transitions, financial calculations, sequence generation, and ledger postings.
3. **Server Layer Integration:** Update `src/lib/*.functions.ts` to execute PostgreSQL RPC functions.
4. **TypeScript Type Synchronization:** Regenerate `types.ts` from Supabase schema.

---

## L. Risks & Mitigation

| Risk                                               | Impact                                    | Mitigation Strategy                                                                                                                       |
| -------------------------------------------------- | ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Race condition during concurrent Loan ID creation  | Duplicate Loan IDs generated              | Use PostgreSQL sequence + `SELECT ... FOR UPDATE` row locking + UNIQUE index constraint                                                   |
| Financial calculation mismatch between client & DB | Incorrect interest or charge calculations | Centralize all financial calculations (net weight, 22C weight, RPG amount, GST, interest, repayment schedule) inside PostgreSQL functions |
| Cash transaction vault mismatch                    | Discrepancy in cash ledger                | Enforce strict server-side validation where sum of cash denominations MUST equal transaction amount                                       |
| Breaking Lovable frontend components               | UI render errors                          | Retain all existing API signatures, field names, and return types expected by Lovable components                                          |
