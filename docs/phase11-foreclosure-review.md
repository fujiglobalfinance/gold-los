# Fuji Gold Loan Management System — Phase 11 Foreclosure & Loan Closure Review

**Project:** Fuji Global Finance  
**Date:** September 10, 2026  
**Status:** Completed Phase 11 Technical Hardening

---

## 1. Foreclosure Eligibility & Workflow

Foreclosure settlement is available for live loans in status `active`, `disbursed`, `partially_paid`, or `pending_foreclosure`.

### Foreclosure Lifecycle Steps

1. **Authoritative Quote Calculation:** Quote is derived server-side via `public.get_loan_balance_position(p_application_id)`. Requesting a quote **never** mutates the ledger or posts transactions.
2. **Payment Collection:** Payments are processed via `public.rpc_record_foreclosure_payment`. Multiple payments against the same foreclosure quote are supported.
3. **Allocation Priority:**
   1. Outstanding Interest Accrued ($\text{LEAST}(\text{payment\_amount}, \text{accrued\_interest})$)
   2. Outstanding Principal ($\text{payment\_amount} - \text{interest\_allocated}$)
4. **Loan Closure:** When the aggregate payments satisfy the full settlement requirement ($\text{Remaining Settlement} = 0$), the loan is atomically updated to status `closed` in `loan_applications` and `loan_accounts`.

---

## 2. Server-Authoritative Atomic RPC Procedure (`rpc_record_foreclosure_payment`)

```sql
CREATE OR REPLACE FUNCTION public.rpc_record_foreclosure_payment(
  p_application_id uuid,
  p_user_id uuid,
  p_amount numeric,
  p_mode public.payment_mode,
  p_reference text,
  p_denominations jsonb
)
RETURNS jsonb
```

### Execution Steps

1. **Identity & Permission Check:** Validates `public.validate_user_identity(p_user_id)` and `public.has_permission(v_acting_user, 'repayment.create')`.
2. **Row Locking:** Executes `SELECT * FROM loan_applications WHERE id = p_application_id FOR UPDATE` to serialize concurrent payment operations.
3. **State Guard:** Asserts loan status is in `('active', 'disbursed', 'partially_paid', 'pending_foreclosure')`.
4. **Server-Side Settlement Calculation:** Computes `outstanding_principal`, `accrued_interest`, and `settlement_amount`.
5. **Over-payment Guard:** Asserts $\text{payment\_amount} \le \text{settlement\_amount}$. Payment exceeding total settlement is rejected.
6. **Cash & Non-Cash Validation:**
   - Cash: Validates cash denomination total equals payment amount.
   - Non-Cash: Mandates reference UTR and executes duplicate reference check.
7. **Allocation:** Splits payment into interest and principal portions.
8. **Ledger Posting:** Inserts immutable row into `loan_transactions` (type `foreclosure`) and `loan_transaction_allocations`.
9. **Closure / Partial Status Update:**
   - If $\text{Remaining Settlement} = 0$: Updates loan status to `closed`, sets `closed_at = NOW()`, records completed record in `loan_foreclosure_history`, and writes `loan_closed` audit log.
   - If $\text{Remaining Settlement} > 0$: Loan remains `partially_paid`, records partial entry in `loan_foreclosure_history`, and writes `foreclosure_partial_payment` audit log.

---

## 3. Multiple Foreclosure Payments Support

Customers may satisfy a foreclosure quote using multiple installments (e.g. cash deposit + bank transfer).

- Each payment is independently recorded in `loan_transactions` with its mode, reference, denomination split, and allocation.
- The remaining settlement balance is re-derived dynamically from the ledger after each payment.
- The loan is set to status `closed` **only** after the remaining settlement balance reaches ₹0.00.

---

## 4. Security, Immutability & Audit Trail

- **`loan_foreclosure_history` Table:** RLS enabled with explicit `USING (false)` block policies on `UPDATE` and `DELETE` for authenticated users.
- **Ledger Immutability:** `loan_transactions` and `loan_transaction_allocations` block `UPDATE` and `DELETE`.
- **Receipt Generation:** Every payment generates a unique receipt number via `generate_receipt_number()`.
