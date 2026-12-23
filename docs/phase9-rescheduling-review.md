# Fuji Gold Loan Management System — Phase 9 Loan Rescheduling & Repayment Plan Change Review

**Project:** Fuji Global Finance  
**Date:** September 10, 2026  
**Status:** Completed Phase 9 Technical Hardening

---

## 1. Rescheduling Business Workflow & Rules

Loan rescheduling allows an authorized user (Credit Manager / Super User) to modify repayment terms for active, disbursed, or partially paid loans.

### Supported Modifications

1. **Rate of Interest (ROI):** Revised annual percentage rate ($0 \le \text{ROI} \le 100$).
2. **Loan Tenure:** Revised duration in months ($1 \le \text{Tenure} \le 120$).
3. **Loan Amount (if top-up/reduction approved):** Must validate against pledged collateral ceiling ($\text{Loan Amount} \le \text{Total Gold Value}$).
4. **Mandatory Reason:** A non-empty reason string must be supplied for audit tracking.

---

## 2. Server-Authoritative Atomic RPC Procedure (`rpc_reschedule_loan`)

Rescheduling is executed via `public.rpc_reschedule_loan` PL/pgSQL stored procedure:

```sql
SELECT * FROM public.loan_applications WHERE id = p_application_id FOR UPDATE;
```

### Procedure Steps

1. **Identity & Permission Guard:** Evaluates `public.validate_user_identity(p_user_id)` and `public.has_permission(v_acting_user, 'loan.edit')`.
2. **Row Locking:** Locks parent row in `loan_applications` with `FOR UPDATE` to prevent concurrent race conditions.
3. **State Guard:** Verifies `status IN ('active', 'disbursed', 'partially_paid')`.
4. **Collateral Valuation Ceiling Check:** Validates `new_loan_amount <= total_gold_value`.
5. **Audit History Insertion:** Inserts an immutable audit record into `public.loan_rescheduling_history`.
6. **Header Update:** Updates `loan_applications` (`roi`, `tenure_months`, `loan_amount`, `maturity_date`) and `loan_accounts`.
7. **Audit Log Insertion:** Writes before/after snapshot to `public.audit_logs`.
8. **Schedule Regeneration:** Invokes `rpc_generate_repayment_schedule(p_application_id, v_acting_user)`, which:
   - Marks previous schedule `is_current = false`.
   - Inserts new schedule version $N+1$ with `is_current = true`.
   - Calculates monthly interest using the BUSINESS-LOCKED formula:
     $$\text{Monthly Interest} = \text{ROUND}\left(\frac{\text{Outstanding Principal} \times \text{New ROI}}{1200.0}, 2\right)$$
   - Leaves historical transactions and past schedules untouched.

---

## 3. Effective Date Behavior

- **Prospectivity:** Rescheduling becomes effective immediately upon execution for all future unpaid interest cycles.
- **Historical Immutability:** Settled historical transactions and past schedule versions remain permanently unchanged in the database.

---

## 4. Ledger & Balance Integrity

- **Zero Ledger Mutation:** Rescheduling creates zero rows in `loan_transactions` or `loan_transaction_allocations`.
- **Dynamic Balance Derivation:** `public.get_loan_balance_position(p_application_id)` continues to compute outstanding principal dynamically as:
  $$\text{Outstanding Principal} = \text{ROUND}(\text{Loan Amount} - \text{SUM}(\text{allocations.principal}), 2)$$
- **Accrued Interest:** Calculated server-side using the revised ROI for remaining unpaid days.

---

## 5. Security & RLS Immutability

- `loan_rescheduling_history` table has RLS enabled with explicit `USING (false)` block policies on `UPDATE` and `DELETE` for authenticated users.
- Stored procedure executes with `SECURITY DEFINER` and internal `validate_user_identity` and `has_permission` checks, eliminating service-role authorization bypass vulnerabilities.
