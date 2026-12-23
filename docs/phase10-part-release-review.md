# Fuji Gold Loan Management System — Phase 10 Part Release of Pledged Gold Assets Review

**Project:** Fuji Global Finance  
**Date:** September 10, 2026  
**Status:** Completed Phase 10 Technical Hardening

---

## 1. Business Workflow & Collateral Sufficiency Rule

Part release allows an authorized user (Sales Person / Credit Manager / Super User) to release one or more pledged gold ornaments for an active loan, provided collateral cover remains sufficient.

### Authoritative Collateral Rule

$$\text{Remaining Gold Value} \ge \text{Current Outstanding Principal}$$

- **No Hardcoded 75% LTV Cap:** The system enforces that remaining pledged ornaments must have an aggregate appraisal value $\ge$ current outstanding principal derived from the ledger.
- **Over-Collateralization Exception:** If releasing an asset would cause the remaining gold value to drop below the current outstanding principal, the transaction is rejected with the exception:
  `"The ornaments left with us (₹X) would be worth less than the outstanding principal (₹Y). Collect a part payment first."`
- **Total Release Prevention:** Releasing all ornaments requires closing/foreclosing the loan account.

---

## 2. Asset Lifecycle & Permanent Snapshot Preservation

1. **Asset Status Update (Never Deleted):** Released assets are updated in place on `loan_assets`:
   - `status = 'released'`
   - `released_at = NOW()`
   - `released_by = v_acting_user`
   - `release_reason = p_reason`
   - `release_reference = p_reference`
2. **Immutable Release Snapshot (`loan_asset_releases`):** Every release creates an immutable record in `public.loan_asset_releases` capturing:
   - Asset ID & Loan Application ID
   - Original ornament description & carat
   - Gross, stone, net, and 22C weights
   - Original rate per gram & gold value snapshot at pledge
   - Release date, released by user, reason, and reference

---

## 3. Server-Authoritative Atomic RPC Procedure (`rpc_release_loan_assets`)

```sql
CREATE OR REPLACE FUNCTION public.rpc_release_loan_assets(
  p_application_id uuid,
  p_asset_ids uuid[],
  p_user_id uuid,
  p_reason text,
  p_reference text
)
RETURNS jsonb
```

### Execution Steps

1. **Identity & Permission Guard:** Executes `public.validate_user_identity(p_user_id)` and `public.has_permission(v_acting_user, 'loan.edit')`.
2. **Row Locking:** Locks parent loan application row in `loan_applications` with `FOR UPDATE`.
3. **Asset Locking & Re-Release Prevention:** Executes `SELECT ... FROM loan_assets WHERE id = ANY(p_asset_ids) FOR UPDATE`. Throws exception if any requested asset is already marked `status = 'released'`.
4. **Remaining Asset Count Guard:** Asserts that at least one active pledged asset remains.
5. **Outstanding Principal Derivation:** Computes current outstanding principal dynamically from `loan_transactions` allocations.
6. **Collateral Cover Verification:** Computes total value of unreleased pledged assets and asserts $\text{Remaining Gold Value} \ge \text{Outstanding Principal}$.
7. **Snapshot & Status Update:** Inserts rows into `loan_asset_releases` and sets `status = 'released'` on target `loan_assets` rows.
8. **Application Header Update:** Updates `total_gross_weight`, `total_stone_weight`, `total_net_weight`, `total_22c_weight`, `total_gold_value`, and `ltv_percent` on `loan_applications`.
9. **Audit Trail:** Writes audit event to `public.audit_logs`.

---

## 4. Financial & Schedule Impact

- **Zero Ledger Mutation:** Asset release creates zero financial transactions in `loan_transactions` or `loan_transaction_allocations`.
- **Zero Schedule Mutation:** Because loan principal, ROI, and tenure are unchanged by asset release alone, existing repayment schedules remain unchanged.
- **Balance Calculation:** `public.get_loan_balance_position(p_application_id)` continues to compute outstanding principal and accrued interest with absolute mathematical accuracy.

---

## 5. Security & RLS Immutability

- `loan_asset_releases` table has RLS enabled with explicit `USING (false)` block policies on `UPDATE` and `DELETE` queries.
- Stored procedure executes with `SECURITY DEFINER` and internal identity/permission checks.
