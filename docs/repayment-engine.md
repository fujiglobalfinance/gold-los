# Fuji Gold Loan Management System — Repayment Calculation Engine

**Project:** Fuji Global Finance  
**Date:** September 10, 2026  
**Status:** Verified & Hardened Phase 7.1 Financial Integrity Review

---

## 1. Authoritative Financial Source of Truth

The repayment engine generates schedules strictly from the **server-authoritative database state**:

- **Principal Source:** Calculated dynamically as `loan_applications.loan_amount - SUM(loan_transaction_allocations.principal)`.
- **ROI Source:** Read directly from `loan_applications.roi`.
- **Tenure Source:** Read directly from `loan_applications.tenure_months`.
- **Disbursement Date Source:** Read directly from `loan_applications.disbursed_at` (falling back to `current_date`).
- **Loan Status Source:** Enforced via `loan_applications.status` (must be active or partially_paid for recalculations).

_No stale frontend state or manually passed outstanding balance is ever used as a financial source of truth._

---

## 2. Repayment Formula & Numerical Precision

- **Formula:** $\text{Monthly Interest} = \text{ROUND}\left(\frac{\text{Outstanding Principal} \times \text{ROI}}{1200.0}, 2\right)$
- **Installment Composition:**
  - Installments $1 \dots N-1$: Principal = 0.00, Interest = Monthly Interest, Total Due = Monthly Interest.
  - Installment $N$ (Final Bullet): Principal = Outstanding Principal, Interest = Monthly Interest, Total Due = Outstanding Principal + Monthly Interest.
- **Precision:** All monetary fields use PostgreSQL `NUMERIC(14,2)` with standard half-up rounding (`ROUND(..., 2)`).

---

## 3. Date Interval Calculation

- **Interval:** Fixed 30-day periods (`interval_days = 30`).
- **PostgreSQL Date Arithmetic:**
  $$\text{v\_due\_date} = \text{v\_start\_date} + (30 \times v\_i)$$
- **Example:** Disbursement on `05/09/2026`:
  - Installment 1: `05/10/2026` (+30 days)
  - Installment 2: `04/11/2026` (+60 days)
  - Installment 3: `04/12/2026` (+90 days)

---

## 4. Schedule Versioning & Concurrency Protection

To ensure single-active schedule versioning and prevent duplicate versions under concurrent calls:

1. **Row Locking:** `rpc_generate_repayment_schedule` executes `SELECT * FROM loan_applications WHERE id = p_application_id FOR UPDATE`, serializing all concurrent schedule operations per loan.
2. **Atomic Version Counter:** `version = COALESCE(MAX(version), 0) + 1`.
3. **Single Active Partial Unique Index:**
   ```sql
   CREATE UNIQUE INDEX one_current_schedule_per_loan
   ON public.repayment_schedules (loan_application_id)
   WHERE (is_current = true);
   ```
4. **Retirement:** Previous schedules are marked `is_current = false` prior to inserting the new `is_current = true` record.

---

## 5. Security & User Identity Handling

- **RPC Authorization:** Functions verify permissions via `public.has_permission(v_acting_user, 'repayment.create')` or `loan.disburse`.
- **Identity Spoofing Prevention:** Handled via `public.validate_user_identity(p_user_id)`:
  - If executed within an authenticated JWT session (`auth.uid()`), the function verifies `auth.uid() == p_user_id`.
  - Mismatches throw an exception (`User identity mismatch`).

---

## 6. Integration Points for Future Phases

- **Part Payment (Phase 7):** Triggers `rpc_record_part_payment`, posting ledger entry to `loan_transactions` + `loan_transaction_allocations`, reducing principal, setting status to `partially_paid`, and automatically calling `rpc_generate_repayment_schedule`.
- **Rescheduling & ROI Change (Phase 12 Integration):** Phase 12 will update `loan_applications.roi` or `tenure_months` via an authorized RPC, and then invoke `rpc_generate_repayment_schedule(p_application_id, p_user_id)`.
- **Part Release (Phase 13 Integration):** Part release of pledged ornaments will update asset collateral records, verify LTV ceiling ($\le 100\%$ gold asset value), update loan amount if principal is partially settled, and call `rpc_generate_repayment_schedule(p_application_id, p_user_id)`.
