# Fuji Gold Loan Management System — Financial Ledger Specification

**Project:** Fuji Global Finance  
**Date:** September 10, 2026  
**Status:** Verified Phase 8 Financial Ledger Architecture

---

## 1. Technical Architecture: Loan Servicing Transaction Ledger

The financial transaction architecture of the Fuji Gold Loan Management System is structured as a **Loan Servicing Transaction Ledger** optimized for Gold Loan LMS operations, providing full auditability, explicit transaction allocations, and single-source dynamic balance derivation.

```
           ┌─────────────────────────────────────────┐
           │           loan_transactions             │
           │  (id, loan_application_id, txn_type,    │
           │   txn_date, amount, direction, mode)    │
           └────────────────────┬────────────────────┘
                                │ 1:M
                                ▼
           ┌─────────────────────────────────────────┐
           │      loan_transaction_allocations       │
           │  (id, transaction_id, schedule_item_id, │
           │   principal, interest, fees, penalty)   │
           └─────────────────────────────────────────┘
```

---

## 2. Supported Transaction Types (`txn_type`) & Allocation Rules

- **`disbursement`**: Loan principal payout (+1 direction). Allocation: 100% Principal.
- **`repayment`**: Regular interest collection (-1 direction). Allocation: 100% Interest (`principal = 0, interest = p_amount`).
- **`prepayment`**: Principal reduction part payment (-1 direction). Allocation: 100% Principal (`principal = p_amount, interest = 0`).
- **`fee`**: Processing or renewal charge posting (+1 direction). Allocation: 100% Fees.
- **`penalty`**: Overdue penalty charge (+1 direction). Allocation: 100% Penalty.
- **`adjustment`**: Credit/Debit financial adjustment.
- **`refund`**: Excess payment refund.
- **`foreclosure`**: Final settlement payout closing loan account.

---

## 3. Database Authoritative Balance Calculation Procedure

The live financial position of any loan application is computed in PostgreSQL via `public.get_loan_balance_position(p_application_id)`:

1. **Total Principal Repaid:** `SUM(lta.principal)` across all transactions for the loan.
2. **Outstanding Principal:** $\max(0, \text{ROUND}(\text{Sanctioned Amount} - \text{Total Principal Repaid}, 2))$.
3. **Total Interest Collected:** `SUM(lta.interest)`.
4. **Total Fees & Penalties Collected:** `SUM(lta.fees)` and `SUM(lta.penalty)`.
5. **Accrued Interest:** Calculated server-side based on:
   $$\text{Interest Accrued} = \text{ROUND}\left(\frac{\text{Outstanding Principal} \times \text{ROI} \times \text{Unpaid Days}}{36500.0}, 2\right)$$
6. **Settlement Amount:** $\text{ROUND}(\text{Outstanding Principal} + \text{Interest Accrued}, 2)$.

---

## 4. Security & Ledger Immutability

1. **Append-Only Ledger:** Historical rows in `loan_transactions` and `loan_transaction_allocations` are NEVER deleted, modified, or overwritten. RLS policies enforce `USING (false)` for all `UPDATE` and `DELETE` queries by authenticated users.
2. **Idempotency Guard:** Non-cash transactions enforce unique reference checks per loan application to reject duplicate payments.
3. **Cash Denomination Check:** Cash transactions validate that the sum of cash denominations matches the payment amount.
4. **Concurrency Safety:** `SELECT * FROM loan_applications WHERE id = p_application_id FOR UPDATE` row locking prevents race conditions during transaction posting and schedule generation.
