# Fuji Gold Loan Management System — RBAC Specification

**Project:** Fuji Global Finance  
**Date:** September 10, 2026

---

## Roles Overview

| Role Code                  | Display Name             | Description                                                                                               |
| -------------------------- | ------------------------ | --------------------------------------------------------------------------------------------------------- |
| `gold_loan_sales_person`   | Gold Loan Sales Person   | Creates, updates, and submits gold loan applications and customer records.                                |
| `gold_loan_credit_manager` | Gold Loan Credit Manager | Evaluates applications, conducts credit review, sanctions or rejects loans.                               |
| `accountant`               | Accountant               | Disburses approved loans, records collection transactions, handles foreclosure.                           |
| `super_user`               | Super User               | Full administrative capabilities across user management, rates, masters, system settings, and audit logs. |

---

## Permission Matrix

| Permission Code     | Module     | Description                                              | Sales Person | Credit Manager | Accountant | Super User |
| ------------------- | ---------- | -------------------------------------------------------- | :----------: | :------------: | :--------: | :--------: |
| `loan.view`         | Loans      | View loan applications and accounts                      |      ✅      |       ✅       |     ✅     |     ✅     |
| `loan.view_all`     | Loans      | View loans created by all users                          |      ❌      |       ✅       |     ✅     |     ✅     |
| `loan.create`       | Loans      | Create new loan applications                             |      ✅      |       ✅       |     ❌     |     ✅     |
| `loan.edit`         | Loans      | Edit draft/submitted loan applications                   |      ✅      |       ✅       |     ❌     |     ✅     |
| `loan.approve`      | Loans      | Approve or reject loan applications                      |      ❌      |       ✅       |     ❌     |     ✅     |
| `loan.disburse`     | Loans      | Disburse approved loans                                  |      ❌      |       ❌       |     ✅     |     ✅     |
| `loan.rpg_override` | Loans      | Override rate per gram on gold assets                    |      ❌      |       ✅       |     ❌     |     ✅     |
| `repayment.create`  | Servicing  | Record interest collections, part payments, foreclosures |      ❌      |       ❌       |     ✅     |     ✅     |
| `dashboard.view`    | Dashboard  | View dashboard aggregations                              |      ✅      |       ✅       |     ✅     |     ✅     |
| `superuser.access`  | Super User | Access Super User portal                                 |      ❌      |       ❌       |     ❌     |     ✅     |
| `master.manage`     | Super User | Manage master data (branches, banks, items, charges)     |      ❌      |       ❌       |     ❌     |     ✅     |
| `user.manage`       | Super User | Manage users, profiles, and role assignments             |      ❌      |       ❌       |     ❌     |     ✅     |
| `audit.view`        | Super User | View system security audit logs                          |      ❌      |       ❌       |     ❌     |     ✅     |

---

## Database RBAC Functions

- `public.has_role(_user_id uuid, _role app_role)`: Returns boolean indicating whether the user possesses the given role.
- `public.has_permission(_user_id uuid, _code text)`: Returns boolean indicating whether the user possesses the given permission.
- `public.is_super_user()`: Returns boolean indicating whether current authenticated user is a `super_user`.
- `public.current_permissions()`: Returns array of active permission codes for `auth.uid()`.
