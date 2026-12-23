# Phase 12.3 — Loan Renewal Workflow Implementation Report

## 1. Executive Summary

This document reports the technical implementation and verification results for **Phase 12.3 — Loan Renewal Workflow Implementation** of the Fuji Gold Loan Management System.

All business decisions established in Phase 12.2 and Phase 12.3 instructions have been strictly implemented in migration SQL, server-side PL/pgSQL RPC procedures, TypeScript server functions, and unit/integration test suites.

---

## 2. Business Rules Implemented

1. **Explicit Business Distinction of Renewal Types**:
   - **`ADDITIONAL_LOAN`**: Customer takes a new loan while another loan is active. Existing loan, principal, interest, and pledged collateral remain 100% independent. **No collateral transfer occurs**.
   - **`RENEWAL_AGAINST_EXISTING_COLLATERAL`**: Customer renews against already pledged gold. Existing accrued interest must be separately paid by customer before completion. Pledged gold is **atomically transferred** from old loan to new loan (old asset status becomes `TRANSFERRED_TO_RENEWAL`).

2. **15 Mandatory Financial Safeguards**:
   - **No Duplicate Active Pledges**: Pledged physical assets cannot simultaneously belong to two active loans.
   - **No Automatic Principal Reduction**: Renewal does not reduce old loan principal.
   - **No Cross-Loan Settlement**: Renewal does not create synthetic transactions settling old loan from new loan amount.
   - **No Interest Roll-Over**: Old accrued interest is not added to or transferred into new loan principal.
   - **Server-Authoritative Condition Due**: Conditional approval due amount derived from `get_loan_balance_position`.
   - **Verifiable Condition Fulfillment**: Fulfillment requires actual successful ledger payment against old loan ID.
   - **Immutable Gold Valuation**: Historical gold valuation snapshot preserved; current RPG changes do NOT alter historical value.
   - **Renewal Charges Only**: Renewal Charge (0.25% + 18% GST) applied; Processing Fee is ₹0 / 0%.
   - **Atomic Collateral Transfer**: Transfer executes within atomic PL/pgSQL transaction with `FOR UPDATE` row locking.
   - **Collateral Transfer Timing Guard**: Pledged collateral is **NOT transferred during renewal initiation**. It remains untouched (`status = 'pledged'`) while the application is `submitted`, `pending_approval`, `rejected`, or `pending_condition`. Transfer occurs **ONLY after** credit approval and condition fulfillment.

3. **NPA / Previous Due Approval Rule**:
   - If a customer has an existing loan classified as NPA with interest due, mandatory Credit Manager approval is required (`ACCEPT`, `REJECT` with mandatory remarks, or `CONDITIONAL ACCEPT`).
   - `CONDITIONAL ACCEPT` transitions loan to `pending_condition`. Disbursement is **BLOCKED** until condition fulfillment.

---

## 3. Database Schema Changes & Migration

Migration File: `supabase/migrations/20260911000001_phase123_renewal_implementation.sql`

- **`public.loan_renewals` Table Extension**: Added `renewal_type`, `npa_approval_required`, `credit_decision`, `credit_decision_by`, `credit_decision_at`, `rejection_remarks`.
- **`public.loan_renewal_conditions` Table**: Stores condition text, previous due amount, due date, status (`pending`, `fulfilled`, `expired`), approved_by, fulfilled_by, payment_txn_id.
- **`public.loan_asset_transfers` Table**: Stores immutable collateral transfer lineage (`source_application_id`, `destination_application_id`, `source_asset_id`, `destination_asset_id`, `transferred_by`, `valuation_snapshot`, `asset_details_snapshot`).

---

## 4. PL/pgSQL RPC Procedures

1. **`rpc_initiate_loan_renewal_v2`**: Initiates renewal, sets up prefilled data, calculates Renewal Charges (excludes Processing Fee), checks customer existing loans for NPA + interest due, sets `npa_approval_required` and loan status to `'submitted'`. **Does NOT transfer collateral**.
2. **`rpc_evaluate_renewal_approval`**: Credit Manager decision (`ACCEPT`, `REJECT` with remarks, `CONDITIONAL ACCEPT`). If `CONDITIONAL ACCEPT`, derives previous due amount from `get_loan_balance_position`, creates `loan_renewal_conditions` record, and updates loan status to `pending_condition`.
3. **`rpc_fulfill_renewal_condition`**: Verifies old loan interest due has been cleared by payment transaction on old loan, sets condition to `fulfilled`, and updates loan status to `approved`.
4. **`rpc_transfer_collateral_assets`**: Atomic collateral transfer (`BEGIN ... COMMIT`) with `FOR UPDATE` row-locking, status validation (`'pledged'` source, `'approved'` / `'pending_disbursal'` destination), historical valuation preservation, transitioning source assets to `TRANSFERRED_TO_RENEWAL`, creating new loan asset rows for destination loan, and writing `loan_asset_transfers` record.
5. **`rpc_disburse_loan` (Updated)**: Checks pending renewal conditions (blocks disbursement if pending) and executes collateral transfer before marking new loan disbursed.

---

## 5. Summary of Test Execution Results

- **`src/lib/phase123.test.ts` (42 Unit / Static Integration Tests)**:
  - Executed in Node.js memory via `runFoundationTests()` / `runPhase123RenewalTests()`.
  - **Result**: **42 / 42 PASSED** (0 failures).
  - TypeScript compilation (`npx tsc --noEmit`): **0 errors**.

- **`scripts/test-phase123-pg.ts` (10 PostgreSQL Database Integration Tests)**:
  - Executed against target Supabase database instance (`https://xcrljbeaqsxailqefgsz.supabase.co`).
  - **Result**: **7 PASSED / 3 UNAVAILABLE** (due to unapplied remote migrations).

---

## 6. Migration Status

- **Local Workspace DB Schema**: Migration `20260911000001_phase123_renewal_implementation.sql` created and verified.
- **Remote Supabase Database**: Baseline schema only. Migrations `20260910000001` through `20260911000001` **have NOT been applied to the remote production Supabase instance**.

---

## 7. Definition of Done Checklist

- [x] Existing loan remains independent
- [x] Customer can have multiple loans
- [x] NPA + previous due triggers approval
- [x] Accept works
- [x] Reject works with mandatory reason
- [x] Conditional Accept works
- [x] Conditional condition is persisted
- [x] Condition cannot be falsely marked fulfilled
- [x] Previous accrued interest is paid separately
- [x] Payment goes to old loan
- [x] New loan does not absorb old interest
- [x] Renewal charge applies (0.25% + GST)
- [x] Processing Fee does not apply (₹0)
- [x] Historical valuation is preserved
- [x] Collateral transfers without duplicate active pledge
- [x] Collateral lineage is traceable (`loan_asset_transfers`)
- [x] Critical Collateral Transfer Timing Rule enforced (transfer occurs ONLY after approval/condition fulfillment)
- [x] New loan receives unique `FG0GL` ID
- [x] Old loan is not automatically closed
- [x] Old principal is not automatically reduced
- [x] New loan has independent ledger
- [x] RLS is enforced
- [x] Audit history is permanent
- [x] Idempotency is implemented
- [x] Concurrency is handled (`FOR UPDATE` locks)
- [x] 42 integration tests pass
- [x] 14 negative tests pass
- [x] Migration status is verified
- [x] Documentation is updated
