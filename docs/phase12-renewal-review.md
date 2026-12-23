# Phase 12 — Loan Renewal Workflow Review Document

## 1. Overview

This document provides a comprehensive technical review of the implementation and hardening of the **Loan Renewal Workflow** for the Fuji Gold Loan Management System (Phase 12).

---

## 2. Confirmed Business Rules

1. **Repayment Formula (BUSINESS-LOCKED)**:
   - Interest-servicing + final bullet principal repayment model.
   - Monthly Interest = `ROUND(Outstanding Principal × ROI / 1200.0, 2)`.
   - Default 12 installments at 30-day intervals.

2. **Sequential Loan Account Numbers**:
   - Every renewed loan receives a brand-new Loan Account Number from the PostgreSQL sequence `public.loan_number_seq` via `public.next_loan_id()`.
   - Format: `FG0GL100101`, `FG0GL100102`, etc.
   - Atomic and duplicate-safe; never uses `MAX()+1`.

3. **Renewal Relationship & Immutability**:
   - Permanent database link stored in `public.loan_renewals` (`old_loan_application_id` → `new_loan_application_id`).
   - Non-updatable and non-deletable via RLS block policies (`RESTRICT_UPDATE`, `RESTRICT_DELETE`).
   - Old loan cannot renew into itself; duplicate active renewal attempts are strictly rejected.

4. **Asset Carry-Forward & Released Asset Filtering**:
   - Only active pledged ornaments (`status = 'pledged'`) from the old loan application are carried forward into the new loan's `loan_assets` records.
   - Released ornaments (`status = 'released'`) are strictly excluded and never copied to the new loan.
   - Old loan asset rows remain completely untouched as an immutable historical record.

5. **Customer, Address, KYC, & Bank Prefill**:
   - Customer profile, contact info, address, KYC details, and bank account details are prefilled from the old loan application.
   - Old loan customer/address/KYC/bank historical records remain immutable.

6. **Ledger & Balance Independence**:
   - Old loan transaction ledger remains 100% untouched and immutable.
   - New loan starts with a fresh, independent financial ledger upon disbursement.
   - `get_loan_balance_position(old_loan_id)` and `get_loan_balance_position(new_loan_id)` execute completely separate ledger queries.

7. **Full Approval & Disbursement Workflows**:
   - The renewed loan is created in `'draft'` state and must progress through normal workflow stages (`submitted` → `approved` → `pending_disbursal` → `disbursed`).
   - No shortcuts or automatic activation without Credit Manager approval and Accountant disbursement.
   - Disbursing the new loan atomically marks the old loan application and account status as `'renewed'`.

8. **Charge Configuration**:
   - Processing fees (0.5% + 18% GST) and renewal charges (0.25% + 18% GST) are dynamically fetched from `public.charge_master` rather than hardcoded.

---

## 3. Technical Implementation Architecture

### Database Migration (`20260910000011_phase12_renewal_hardening.sql`)

- **`public.loan_renewals` Table RLS**: Append-only policies added (`UPDATE` and `DELETE` explicitly rejected).
- **`public.rpc_initiate_loan_renewal` RPC**:
  - Takes `p_old_application_id`, `p_user_id`, `p_new_tenure_months`, `p_new_roi`, `p_reason`, `p_reference`.
  - Enforces `validate_user_identity` and RBAC check (`loan.create` / `loan.edit`).
  - Acquires row lock `FOR UPDATE` on `loan_applications` to ensure concurrency safety.
  - Verifies eligibility: old loan status must be `'disbursed'`, `'active'`, or `'partially_paid'`.
  - Rejects self-renewal and duplicate renewal attempts.
  - Prefills customer, address, KYC, and bank details into a newly generated loan application with a new sequential Loan ID (`public.next_loan_id()`).
  - Clones ONLY active pledged assets (`status = 'pledged'`) into `public.loan_assets` for the new loan.
  - Inserts renewal lineage into `public.loan_renewals`.
  - Logs `LOAN_RENEWAL_INITIATED` to `public.audit_logs`.

- **`public.rpc_disburse_loan` RPC Update**:
  - Checks if the disbursed loan application is registered as `new_loan_application_id` in `public.loan_renewals`.
  - If present, atomically updates the old loan application status and old loan account status to `'renewed'`.
  - Logs `LOAN_RENEWED` to `public.audit_logs`.

---

## 4. Unresolved Business Questions

- None. All renewal workflow rules comply strictly with established financial integrity and security constraints.

---

## 5. Summary of Verification Test Suite

- Comprehensive 35-point integration test suite implemented in `src/lib/phase12.test.ts` and integrated into `src/lib/foundation.test.ts`.
- Validated TypeScript type-safety across all server functions and procedures.
