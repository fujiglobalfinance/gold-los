# Fuji Gold Loan Management System — Row Level Security (RLS) Policy Guide

**Project:** Fuji Global Finance  
**Date:** September 10, 2026

---

## Security Principles

1. **Defense-in-Depth:** Every table in the `public` schema has Row Level Security (`ALTER TABLE ... ENABLE ROW LEVEL SECURITY`) strictly enforced.
2. **Zero Insecure Catch-All Policies:** Generic policies such as `auth.uid() IS NOT NULL` are forbidden. Every policy must evaluate specific RBAC permissions (`public.has_permission(...)`) or identity ownership (`sales_person_id = auth.uid()`).
3. **Internal Security Helper Encapsulation:** Security DEFINER functions (`can_view_loan`, `can_edit_loan`, `is_super_user`) validate ownership and permissions cleanly.

---

## RLS Policies Summary

### 1. `profiles`

- **SELECT:** `id = auth.uid() OR public.is_super_user()`
- **INSERT:** `public.is_super_user()`
- **UPDATE:** `id = auth.uid() OR public.is_super_user()`

### 2. `customers`

- **SELECT:** `public.has_permission(auth.uid(), 'loan.view')`
- **INSERT:** `public.has_permission(auth.uid(), 'loan.create')`
- **UPDATE:** `public.has_permission(auth.uid(), 'loan.edit')`

### 3. `loan_applications`

- **SELECT:** `public.has_permission(auth.uid(), 'loan.view_all') OR sales_person_id = auth.uid()`
- **INSERT:** `public.has_permission(auth.uid(), 'loan.create') AND sales_person_id = auth.uid()`
- **UPDATE:** `public.can_edit_loan(id) OR public.has_permission(auth.uid(), 'loan.approve') OR public.has_permission(auth.uid(), 'loan.disburse')`

### 4. `loan_assets`, `loan_asset_photos`, `loan_bank_details`, `loan_charges`

- **SELECT:** `public.can_view_loan(loan_application_id)`
- **INSERT/UPDATE/DELETE:** `public.can_edit_loan(loan_application_id)`

### 5. `loan_transactions` & `loan_transaction_allocations`

- **SELECT:** `public.can_view_loan(loan_application_id)`
- **INSERT:** `created_by = auth.uid() AND (public.has_permission(auth.uid(), 'repayment.create') OR public.has_permission(auth.uid(), 'loan.disburse'))`
- **UPDATE/DELETE:** Disabled (ledger is append-only).

### 6. Master Tables (`branch_master`, `bank_master`, `item_master`, `charge_master`, `gold_rates`, `system_settings`)

- **SELECT:** `authenticated` staff.
- **ALL (INSERT/UPDATE/DELETE):** `public.is_super_user()`
