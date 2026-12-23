# Phase 12.2 — Renewal Business Model Decision & Financial Architecture Review

## 1. Executive Summary & Current Architecture

The Fuji Gold Loan Management System currently tracks loan lifecycle states via `loan_applications` and `loan_accounts`, financial history via `loan_transactions` and `loan_transaction_allocations`, and pledged ornaments via `loan_assets`.

In Phase 12, the basic renewal workflow was established:

- Initiating a renewal creates a new loan application in `'draft'` state.
- Customer profile, address, KYC, and bank details are prefilled.
- Active pledged assets (`status = 'pledged'`) are cloned into new `loan_assets` rows linked to the new loan application ID.
- Lineage is recorded in `public.loan_renewals` (`old_loan_application_id` → `new_loan_application_id`).
- When the new loan application is approved and disbursed via `rpc_disburse_loan`, the status of the old loan application and account is set to `'renewed'`.

---

## 2. The Current Financial & Collateral Problem

### Financial Double-Exposure

Assume an existing loan (`FG0GL100101`) has an outstanding principal balance of ₹90,000. A renewal is initiated and a new loan (`FG0GL100102`) of ₹100,000 is approved and disbursed.

Upon disbursement:

- `FG0GL100101` status becomes `'renewed'`.
- **No financial transaction** is created on `FG0GL100101`'s ledger.
- `get_loan_balance_position('FG0GL100101')` **continues to report ₹90,000 principal outstanding**.
- `get_loan_balance_position('FG0GL100102')` reports ₹100,000 principal outstanding.
- **Total Portfolio Exposure**: The database reports ₹190,000 outstanding across the two linked loans.

### Collateral Double-Pledge

- `FG0GL100101` asset records in `loan_assets` remain in `status = 'pledged'`.
- `FG0GL100102` asset records in `loan_assets` are created with `status = 'pledged'`.
- **Result**: The exact same physical gold ornaments are simultaneously flagged as active pledged collateral for two loans.

---

## 3. Analysis of Candidate Renewal Models

### Model A — Internal Old-Loan Settlement (Net Offset / Top-Up Disbursement)

In Model A, disbursing the new loan internally settles the old loan balance. The new loan sanctioned amount is split into an old loan settlement portion and a customer net payout.

- **Example**: New Loan = ₹100,000; Old Loan Payoff = ₹90,000; Customer Payout = ₹10,000.
- **Pros**: Seamless customer experience (no cash required from borrower to renew). Old loan balance becomes ₹0 upon renewal disbursement.
- **Cons**: Requires atomic internal transaction posting (posting a synthetic repayment/payoff entry to old loan ledger upon new loan disbursement).

### Model B — Customer Settles Old Loan First (Strict Payoff Prior to Renewal)

In Model B, renewal requires the borrower to fully pay off the old loan (principal + interest accrued) before the new loan can be disbursed.

- **Example**: Customer pays ₹90,000 to close `FG0GL100101`. `FG0GL100101` becomes `'closed'`. `FG0GL100102` is then disbursed for ₹100,000.
- **Pros**: Clean financial separation. No internal offset logic required; standard foreclosure/repayment RPCs apply.
- **Cons**: High cash barrier for customers who rely on gold loan renewals as continuous liquidity without having lump sum cash to pay off old principal first.

### Model D — Refinance + Top-Up Payout

In Model D, the new loan is explicitly created as a Refinance Loan. The ledger records a `refinance_payoff` entry on the old loan and a `disbursement` entry on the new loan.

- **Example**: Old loan payoff = ₹90,000; Top-up amount = ₹10,000.
- **Pros**: Explicit financial audit trail distinguishing net cash payout from old loan refinancing.
- **Cons**: Requires introducing a new financial transaction type (`refinance_payoff`) into the ledger architecture.

---

## 4. Comprehensive 23-Dimension Model Comparison Matrix

| #   | Dimension                       | Model A (Internal Offset)                                         | Model B (Customer Payoff First)                          | Model D (Refinance + Top-Up)                                      |
| --- | ------------------------------- | ----------------------------------------------------------------- | -------------------------------------------------------- | ----------------------------------------------------------------- |
| 1   | **Customer Cash Flow**          | Receives net difference (₹10,000)                                 | Pays full payoff (₹90,000), receives new loan (₹100,000) | Receives top-up payout (₹10,000)                                  |
| 2   | **Old Loan Ledger**             | Receives automated `renewal_settlement` payoff entry              | Receives standard `foreclosure` / `repayment` cash entry | Receives `refinance_settlement` payoff entry                      |
| 3   | **New Loan Ledger**             | Records full disbursement (₹100,000)                              | Records full disbursement (₹100,000)                     | Records full disbursement (₹100,000) with top-up flag             |
| 4   | **Loan Balances**               | Old = ₹0, New = ₹100,000                                          | Old = ₹0, New = ₹100,000                                 | Old = ₹0, New = ₹100,000                                          |
| 5   | **Transaction Types Required**  | `renewal_settlement` (non-cash offset)                            | Standard `repayment` / `foreclosure`                     | `refinance_settlement`                                            |
| 6   | **Transaction Allocations**     | Payoff allocated to Interest then Principal on old loan           | Standard allocation rules apply                          | Allocated to Interest then Principal on old loan                  |
| 7   | **Receipt Requirements**        | Non-cash settlement voucher                                       | Standard cash/non-cash receipt                           | Refinance settlement voucher                                      |
| 8   | **Disbursement Amount**         | Gross: ₹100,000; Net Cash: ₹10,000 (minus charges)                | Net Cash: ₹100,000 (minus charges)                       | Gross: ₹100,000; Net Cash: ₹10,000 (minus charges)                |
| 9   | **Top-Up Amount**               | Explicitly calculated: `New Loan - Old Settlement`                | Not applicable (independent transactions)                | Explicitly calculated and tracked                                 |
| 10  | **Old Loan Status**             | `renewed`                                                         | `closed` / `foreclosed`                                  | `renewed`                                                         |
| 11  | **New Loan Status**             | `disbursed` / `active`                                            | `disbursed` / `active`                                   | `disbursed` / `active`                                            |
| 12  | **Interest Treatment**          | Accrued interest on old loan deducted from new disbursement       | Accrued interest paid in cash prior to closure           | Accrued interest rolled into refinancing settlement               |
| 13  | **Outstanding Calculation**     | `get_loan_balance_position` returns ₹0 for old loan               | `get_loan_balance_position` returns ₹0 for old loan      | `get_loan_balance_position` returns ₹0 for old loan               |
| 14  | **Audit Trail**                 | Linked via `loan_renewals` and `renewal_settlement` txn           | Linked via `loan_renewals` and separate payment txns     | Linked via `loan_renewals` and `refinance_settlement`             |
| 15  | **Reporting Impact**            | Distinguishes gross lending volume from net cash outlay           | Reports full repayment + full new loan disbursement      | Reports refinancing volume separately from fresh lending          |
| 16  | **Accounting / Reconciliation** | Cash drawer reconciles against net cash payout                    | Cash drawer reconciles against full inflow + outflow     | Cash drawer reconciles against net cash payout                    |
| 17  | **Collateral State**            | Collateral atomically transferred to new loan                     | Collateral released from old loan, pledged to new loan   | Collateral atomically transferred to new loan                     |
| 18  | **Part Payment Interaction**    | Reduces old loan balance before renewal                           | Reduces old loan balance before renewal                  | Reduces old loan balance before renewal                           |
| 19  | **Foreclosure Interaction**     | Blocked once renewal is initiated/disbursed                       | Renewal not possible if foreclosed                       | Blocked once renewal is initiated/disbursed                       |
| 20  | **Rescheduling Interaction**    | Cancels active rescheduling on old loan                           | Cancels active rescheduling on old loan                  | Cancels active rescheduling on old loan                           |
| 21  | **Renewal-to-Renewal Chain**    | Supported: `Loan 1` → `Loan 2` → `Loan 3`                         | Supported: `Loan 1` → `Loan 2` → `Loan 3`                | Supported: `Loan 1` → `Loan 2` → `Loan 3`                         |
| 22  | **Failure / Rollback**          | Atomic DB transaction rolls back both disbursement and settlement | Independent step failures leave old loan in paid status  | Atomic DB transaction rolls back both disbursement and settlement |
| 23  | **Concurrency Implications**    | `FOR UPDATE` lock on `loan_applications` prevents race            | `FOR UPDATE` lock on `loan_applications` prevents race   | `FOR UPDATE` lock on `loan_applications` prevents race            |

---

## 5. Collateral Transfer Architecture Options

### Option 1: Collateral Relationship Transfer (State Transition)

- **Mechanism**: When old loan status becomes `'renewed'`, update old loan `loan_assets` status from `'pledged'` to `'transferred_to_renewal'`.
- **Pros**: Eliminates duplicate active pledge flags while keeping old asset rows historically intact.
- **Cons**: Mutates `status` column on old `loan_assets` rows.

### Option 2: Snapshot + Explicit Release/Transfer Event

- **Mechanism**: Clone pledged assets into new `loan_assets` rows for new loan application. Record an entry in `loan_asset_releases` for old loan with reason `'RENEWAL_TRANSFER'`. Update old asset status to `'released_for_renewal'`.
- **Pros**: Leverages existing `loan_asset_releases` infrastructure (established in Phase 10). Preserves asset history.
- **Cons**: Requires defining `'released_for_renewal'` release reason.

### Option 3: Dedicated Collateral Lineage Table

- **Mechanism**: Create `public.loan_asset_lineages` (`old_asset_id`, `new_asset_id`, `transfer_date`).
- **Pros**: Strict relational tracking of collateral across renewal chains.
- **Cons**: Adds additional schema complexity.

---

## 6. Remote Database Deployment & Migration Dependencies

### Findings from Phase 12.1 Audit

- Target remote Supabase instance (`https://xcrljbeaqsxailqefgsz.supabase.co`) currently contains baseline schema only.
- Migrations `20260910000001_*.sql` through `20260910000011_*.sql` **have NOT been applied to remote Supabase database**.
- **Rule**: Do NOT apply migrations to remote database until business model decision is finalized. Production/remote DB must not be used as an untested sandbox.

---

## 7. Testing Classification Matrix

| Test Suite                              | Environment        | Test Type                      | Classification                                 | Status                                                |
| --------------------------------------- | ------------------ | ------------------------------ | ---------------------------------------------- | ----------------------------------------------------- |
| `src/lib/phase12.test.ts` (35 tests)    | Node.js Memory     | Static assertion on JS objects | **Category A (Pure Unit / Static)**            | Executed cleanly in memory                            |
| `scripts/test-phase12-pg.ts` (21 tests) | Remote Supabase DB | Real SQL / RPC execution       | **Category C (Actual PostgreSQL Integration)** | **FAILED / UNAVAILABLE** (Remote DB lacks migrations) |

---

## 8. Explicit Business Decisions Required

Before Phase 13 or Phase 12 financial implementation can begin, the following business decisions MUST be formally established by project stakeholders:

1. **Old-Loan Settlement Model**:
   - Shall the system adopt **Model A** (automated internal settlement of old loan upon new loan disbursement), **Model B** (mandating borrower payoff of old loan prior to renewal), or **Model D** (explicit refinancing + top-up payout)?
2. **Collateral Transfer Mechanism**:
   - Shall old loan ornaments transition to status `'transferred_to_renewal'`, be recorded in `loan_asset_releases` with reason `'RENEWAL_TRANSFER'`, or use a dedicated lineage table?
3. **Renewal Fee Applicability**:
   - When renewing a loan, does the customer pay **only Renewal Charges (0.25%)**, **only Processing Fees (0.5%)**, or **both**?
4. **Renewal Valuation & Rate**:
   - Does a renewed loan use the **historical gold rate / pledged valuation** of the old loan or recalculate LTV based on the **current daily Rate Per Gram (RPG)**?
5. **Accrued Interest Payout / Netting**:
   - Should unpaid accrued interest on the old loan be deducted from the new loan disbursement cash payout or collected in cash prior to renewal approval?

---

## 9. Gate Status

**PHASE 12.2 COMPLETE — BUSINESS DECISION REQUIRED**
