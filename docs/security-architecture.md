# Fuji Gold Loan Management System — Security Architecture Blueprint

**Project:** Fuji Global Finance  
**Date:** September 10, 2026  
**Status:** Phase 7.1 Security Architecture Verified

---

## 1. Identity & Token Flow Architecture

```
┌────────────────────────────────────────────────────────┐
│                   Frontend Client                      │
│   Stores Supabase Auth JWT in secure HTTP-only cookies  │
└──────────────────────────┬─────────────────────────────┘
                           │ Authorization: Bearer <JWT>
                           ▼
┌────────────────────────────────────────────────────────┐
│            TanStack Start Server Layer                 │
│         (src/integrations/supabase/auth-middleware)    │
│  1. Extracts JWT token from request headers/cookies   │
│  2. Calls supabase.auth.getUser() to verify session    │
│  3. Populates context.userId & authenticated client    │
└──────────────────────────┬─────────────────────────────┘
                           │ RPC execution with p_user_id / auth.uid()
                           ▼
┌────────────────────────────────────────────────────────┐
│               PostgreSQL Database Layer                │
│  1. RLS Policies evaluate auth.uid() & roles           │
│  2. validate_user_identity(p_user_id) checks session   │
│  3. PL/pgSQL RPC procedures execute                    │
│     has_permission(v_acting_user, 'permission')        │
│  4. Transaction ROLLBACK on permission/identity failure│
└──────────────────────────┴─────────────────────────────┘
```

---

## 2. User Identity Spoofing Protection

- **Identity Guard Function:** `public.validate_user_identity(p_user_id uuid)`
- **Behavior:**
  - Extracts active JWT session user via `auth.uid()`.
  - If `auth.uid()` is present and non-nil, verifies that `auth.uid() == p_user_id`.
  - If `p_user_id` differs from `auth.uid()`, raises an immediate exception: `User identity mismatch: authenticated session user X cannot execute operation as user Y.`
  - If executed under service-role / administrative context where `auth.uid()` is null, validates that `p_user_id` is supplied and authorized.

---

## 3. Role-Based Access Controls (RBAC Enforcement Matrix)

| Operational Action         |  Sales Person  | Credit Manager | Accountant | Super User | Database Enforcement                                |
| -------------------------- | :------------: | :------------: | :--------: | :--------: | --------------------------------------------------- |
| Create Application         |       ✅       |       ✅       |     ❌     |     ✅     | `has_permission(v_acting_user, 'loan.create')`      |
| Edit Application           | ✅ (Own Draft) |       ✅       |     ❌     |     ✅     | `can_edit_loan(id)`                                 |
| Approve / Reject Loan      |       ❌       |       ✅       |     ❌     |     ✅     | `has_permission(v_acting_user, 'loan.approve')`     |
| Disburse Loan              |       ❌       |       ❌       |     ✅     |     ✅     | `has_permission(v_acting_user, 'loan.disburse')`    |
| Collect Repayment          |       ❌       |       ❌       |     ✅     |     ✅     | `has_permission(v_acting_user, 'repayment.create')` |
| Manage Masters / Users     |       ❌       |       ❌       |     ❌     |     ✅     | `is_super_user()`                                   |
| View Audit Logs            |       ❌       |       ❌       |     ❌     |     ✅     | `has_permission(auth.uid(), 'audit.view')`          |
| Update / Delete Audit Logs |       ❌       |       ❌       |     ❌     |     ❌     | Blocked for ALL (`USING (false)`)                   |

---

## 4. Threat Mitigation & Hardening Rules

1. **No User Spoofing:** Passing a fake `p_user_id` in RPC calls is blocked at the database boundary via `validate_user_identity(p_user_id)`.
2. **State Machine Bypass Protection:** BEFORE UPDATE trigger `check_loan_state_transition` on `loan_applications` blocks any direct status mutation that violates `is_valid_loan_state_transition(OLD.status, NEW.status)`.
3. **Audit Log Immutability:** `audit_logs` table RLS policies explicitly forbid `UPDATE` and `DELETE` for all authenticated users (`USING (false)`).
4. **Private Storage Isolation:** All storage objects are private (`public = false`). Pre-signed URLs are generated with short-lived 15-minute expiration times after verifying user permissions.
