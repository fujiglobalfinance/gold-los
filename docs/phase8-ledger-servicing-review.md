# Fuji Gold Loan Management System — Phase 8 Repayment Servicing & Transaction Ledger Hardening

**Project:** Fuji Global Finance  
**Date:** September 10, 2026  
**Status:** Completed Phase 8 Technical Hardening

---

## 1. Single Authoritative DB Balance Derivation (`get_loan_balance_position`)

To prevent conflicting balance calculations across client components, all loan balances are computed dynamically in PostgreSQL from the immutable transaction allocations ledger:

```sql
SELECT
  coalesce(SUM(lta.principal), 0) AS principal_repaid,
  coalesce(SUM(lta.interest), 0)  AS interest_collected,
  coalesce(SUM(lta.fees), 0)      AS fees_collected,
  coalesce(SUM(lta.penalty), 0)   AS penalties_collected
FROM public.loan_transactions lt
JOIN public.loan_transaction_allocations lta ON lta.transaction_id = lt.id
WHERE lt.loan_application_id = p_application_id;
```

### Derived Monetary Metrics

- **Sanctioned Amount:** Read directly from `loan_applications.loan_amount`.
- **Outstanding Principal:** $\max(0, \text{ROUND}(\text{Sanctioned Amount} - \text{Principal Repaid}, 2))$.
- **Interest Accrued:** $\text{ROUND}\left(\frac{\text{Outstanding Principal} \times \text{ROI} \times \text{Unpaid Days}}{36500.0}, 2\right)$.
- **Settlement Amount:** $\text{ROUND}(\text{Outstanding Principal} + \text{Interest Accrued}, 2)$.

---

## 2. Transaction Lifecycle & Allocation Rules

Every financial transaction posted to `loan_transactions` must have an accompanying entry in `loan_transaction_allocations`:

| Transaction Type       | `txn_type`     | Direction | Allocation Split                                                |
| ---------------------- | -------------- | :-------: | --------------------------------------------------------------- |
| Disbursement Payout    | `disbursement` |    +1     | 100% Net Disbursed Principal                                    |
| Interest Collection    | `repayment`    |    -1     | 100% Interest (`principal = 0, interest = p_amount`)            |
| Part Payment           | `prepayment`   |    -1     | 100% Principal Reduction (`principal = p_amount, interest = 0`) |
| Fee Charge             | `fee`          |    +1     | 100% Fee                                                        |
| Penalty Charge         | `penalty`      |    +1     | 100% Penalty                                                    |
| Foreclosure Settlement | `foreclosure`  |    -1     | Full Principal + Outstanding Interest Settlement                |

---

## 3. Idempotency & Duplicate Reference Protection

1. **Non-Cash Payment Idempotency:** Bank transfer payments (`payment_mode IN ('bank_transfer', 'neft', 'rtgs', 'imps')`) mandate a reference/UTR number.
2. **Duplicate Reference Check:** PL/pgSQL stored procedures `rpc_record_interest_collection` and `rpc_record_part_payment` evaluate:
   ```sql
   IF EXISTS (
     SELECT 1 FROM public.loan_transactions
     WHERE loan_application_id = p_application_id AND reference = v_clean_ref
   ) THEN
     RAISE EXCEPTION 'A transaction with reference number "%" has already been recorded for this loan.', v_clean_ref;
   END IF;
   ```
   This prevents duplicate payment posting if a user submits a form multiple times with the same UTR number.
3. **Cash Denomination Guard:** Cash payments mandate denomination details matching the exact receipt amount:
   $$\sum (\text{denomination} \times \text{count}) = \text{payment\_amount}$$

---

## 4. Concurrency Control & Parent Row Locking

1. **Row-Level Serialization:** Every financial RPC procedure (`rpc_record_interest_collection`, `rpc_record_part_payment`, `rpc_disburse_loan`, `rpc_generate_repayment_schedule`) executes:
   ```sql
   SELECT * FROM public.loan_applications WHERE id = p_application_id FOR UPDATE;
   ```
2. **Result:** Concurrent payment or schedule generation calls for the same loan application are serialized safely at the database engine level. Operations on separate loan IDs execute in parallel without cross-blocking.

---

## 5. Security & User Authorization Architecture

- **Session User Validation:** Every financial stored procedure executes `public.validate_user_identity(p_user_id)` to assert `auth.uid() == p_user_id` when executing in an authenticated user session.
- **RBAC Permission Check:** Stored procedures check permissions directly via `public.has_permission(v_acting_user, 'repayment.create')` or `'loan.disburse'`.
- **Service-Role Safety:** Server actions using `supabaseAdmin` service-role client credentials pass `p_user_id` to the RPCs. Permission checks execute inside the stored procedure, ensuring service role execution cannot bypass business authorization.

---

## 6. Audit Trail & Immutability

- **Audit Logs:** Every financial transaction creates an append-only entry in `public.audit_logs` capturing `actor_id`, `action`, `entity_id`, and `after_data` payload.
- **Ledger Immutability:** `loan_transactions` and `loan_transaction_allocations` have RLS enabled with explicit `USING (false)` block policies on `UPDATE` and `DELETE` queries.
