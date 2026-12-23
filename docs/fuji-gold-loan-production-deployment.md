# Fuji Global Finance — Fresh Supabase Production Database Deployment Runbook

## 1. Executive Summary

This document provides the deployment guide and schema inventory for deploying a fresh, production-ready PostgreSQL database for the **Fuji Gold Loan Management System** on a clean Supabase project.

- **Primary Deployment Script**: [`/docs/fuji-gold-loan-production.sql`](file:///c:/Users/Admin/Downloads/Fuji%20Gold%20Finance%20Hub/docs/fuji-gold-loan-production.sql) (~193 KB)
- **Post-Install Verification Script**: [`/docs/fuji-gold-loan-production-verification.sql`](file:///c:/Users/Admin/Downloads/Fuji%20Gold%20Finance%20Hub/docs/fuji-gold-loan-production-verification.sql)
- **Target Database Engine**: PostgreSQL 15+ / Supabase PostgreSQL
- **Safety Rating**: Non-destructive, Idempotent, Additive (Safe for fresh or existing database setup; preserves production data).

---

## 2. Complete Database Object Inventory

### A. Custom ENUM Types (9 Enums)

- `public.app_role`: `'gold_loan_sales_person'`, `'gold_loan_credit_manager'`, `'accountant'`, `'super_user'`
- `public.record_status`: `'active'`, `'inactive'`
- `public.charge_type`: `'percentage'`, `'flat'`
- `public.loan_status`: `'draft'`, `'submitted'`, `'under_review'`, `'approved'`, `'rejected'`, `'pending_condition'`, `'pending_disbursal'`, `'disbursed'`, `'active'`, `'partially_paid'`, `'pending_foreclosure'`, `'foreclosed'`, `'closed'`, `'renewed'`, `'expired'`, `'cancelled'`
- `public.disbursal_mode`: `'cash'`, `'neft'`, `'rtgs'`, `'imps'`, `'bank_transfer'`
- `public.payment_mode`: `'cash'`, `'neft'`, `'rtgs'`, `'imps'`, `'bank_transfer'`, `'cheque'`
- `public.loan_case_type`: `'new'`, `'topup'`, `'takeover'`
- `public.kyc_type`: `'pan'`, `'aadhaar'`, `'voter_id'`, `'passport'`, `'driving_license'`
- `public.ornament_type`: `'necklace'`, `'bangle'`, `'ring'`, `'chain'`, `'earring'`, `'pendant'`, `'bracelet'`, `'coin'`, `'bar'`, `'other'`

### B. Sequences (2 Sequences)

- `public.loan_number_seq`: Starts at `100101` (generates `FG0GL100101`, `FG0GL100102`, etc.)
- `public.packet_number_seq`: Starts at `5001` (generates `PKT5001`, `PKT5002`, etc.)

### C. Domain Tables (28 Tables)

1. `public.branch_master` — NBFC branch registry
2. `public.profiles` — Staff user profiles linked to `auth.users`
3. `public.roles` — System RBAC roles
4. `public.permissions` — Fine-grained permission codes
5. `public.role_permissions` — Role-to-permission mapping
6. `public.user_roles` — User-to-role assignment
7. `public.password_reset_otps` — Password reset OTP records
8. `public.item_master` — Gold ornament item master
9. `public.bank_master` — Bank directory for disbursal/repayment
10. `public.charge_master` — Configurable fee master (Processing fee 0.5%, Renewal fee 0.25%)
11. `public.system_settings` — System parameters (LTV ceiling, interest rate)
12. `public.gold_rates` — 22K / 24K daily market gold rates
13. `public.rpg_rates` — Rate Per Gram matrix by carat
14. `public.customers` — Customer profile master
15. `public.customer_addresses` — Customer address records
16. `public.customer_kyc` — Customer KYC document metadata
17. `public.loan_applications` — Master loan application records
18. `public.loan_accounts` — Active disbursed loan accounts
19. `public.loan_assets` — Pledged gold ornaments & historical valuation snapshots
20. `public.loan_asset_photos` — Gold ornament photo metadata
21. `public.loan_bank_details` — Customer bank account details for loan disbursal
22. `public.loan_charges` — Applied loan charge records
23. `public.repayment_schedules` — Repayment schedule headers & version history
24. `public.repayment_schedule_items` — Installment items (Interest servicing + bullet principal)
25. `public.loan_transactions` — Immutable financial transaction ledger
26. `public.loan_transaction_allocations` — Transaction principal/interest allocations
27. `public.loan_approvals` — Credit approval/rejection decision records
28. `public.loan_disbursements` — Disbursal transaction records & cash denominations
29. `public.loan_renewals` — Renewal lineage relationship records
30. `public.loan_renewal_conditions` — Conditional approval records
31. `public.loan_asset_transfers` — Collateral transfer lineage records
32. `public.loan_asset_releases` — Part release of pledged assets records
33. `public.loan_rescheduling_history` — Rescheduling history records
34. `public.loan_foreclosure_history` — Foreclosure settlement history records
35. `public.loan_documents` — Generated loan agreements & vouchers
36. `public.document_templates` — Document templates
37. `public.audit_logs` — Permanent immutable system audit log

### D. Supabase Storage Buckets & Policies (4 Buckets)

- `customer-photos` (Private, 10MB limit, JPG/PNG)
- `loan-assets` (Private, 10MB limit, JPG/PNG)
- `kyc-documents` (Private, 15MB limit, JPG/PNG/PDF)
- `loan-documents` (Private, 20MB limit, JPG/PNG/PDF)

### E. PL/pgSQL Functions & SECURITY DEFINER RPC Procedures (32 Functions)

- `set_updated_at()`, `is_valid_username()`, `has_role()`, `has_permission()`, `current_permissions()`, `is_super_user()`, `validate_user_identity()`, `next_loan_id()`, `next_packet_number()`, `calculate_monthly_interest()`, `is_valid_loan_state_transition()`, `get_loan_balance_position()`
- `rpc_submit_loan_application`
- `rpc_approve_loan_application`
- `rpc_reject_loan_application`
- `rpc_disburse_loan`
- `rpc_record_interest_collection`
- `rpc_record_part_payment`
- `rpc_reschedule_loan`
- `rpc_record_part_release`
- `rpc_record_foreclosure_payment`
- `rpc_initiate_loan_renewal_v2`
- `rpc_evaluate_renewal_approval`
- `rpc_fulfill_renewal_condition`
- `rpc_transfer_collateral_assets`
- `rpc_request_password_reset_otp`
- `rpc_verify_password_reset_otp`

---

## 3. Fresh-Install Deployment Instructions

### Step 1: Open Supabase Dashboard SQL Editor

1. Log in to your fresh Supabase Project Dashboard.
2. Go to **SQL Editor**.
3. Create a **New Query**.

### Step 2: Run Production SQL Package

1. Open local file [`docs/fuji-gold-loan-production.sql`](file:///c:/Users/Admin/Downloads/Fuji%20Gold%20Finance%20Hub/docs/fuji-gold-loan-production.sql).
2. Copy the entire contents (~193 KB) and paste into the Supabase SQL Editor.
3. Click **Run**.

### Step 3: Verify Deployment

1. Create another new query in the SQL Editor.
2. Open local file [`docs/fuji-gold-loan-production-verification.sql`](file:///c:/Users/Admin/Downloads/Fuji%20Gold%20Finance%20Hub/docs/fuji-gold-loan-production-verification.sql).
3. Copy and run the verification queries to confirm table counts, functions, storage buckets, and seed data.

### Step 4: Run Application Test Suites

In your terminal, execute:

```bash
npx tsc --noEmit
npx tsx scripts/test-phase123-pg.ts
```

---

## 4. Preserved Business Logic & Safeguards Summary

1. **Repayment Formula (BUSINESS-LOCKED)**:
   - Interest-servicing + bullet principal repayment.
   - Monthly Interest = `ROUND(Outstanding Principal × ROI / 1200.0, 2)`.
2. **Loan ID Generation**:
   - Atomic DB sequence `public.next_loan_id()` generating `FG0GL100101`, `FG0GL100102`, etc.
3. **Immutable Ledger & Allocation**:
   - Financial ledger (`loan_transactions`, `loan_transaction_allocations`) protected by append-only RLS block policies.
4. **Renewal Workflows (`ADDITIONAL_LOAN` vs `RENEWAL_AGAINST_EXISTING_COLLATERAL`)**:
   - Old loan remains independent (NOT automatically closed).
   - Accrued interest serviced separately against old loan.
   - Collateral transfer executed atomically after Credit approval and condition fulfillment.
   - Renewal Charges (0.25% + GST) applied; Processing Fee = ₹0.
   - Historical gold valuation snapshot preserved.
