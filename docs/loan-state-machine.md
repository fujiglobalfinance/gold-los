# Fuji Gold Loan Management System — Loan Lifecycle State Machine

**Project:** Fuji Global Finance  
**Date:** September 10, 2026  
**Status:** Verified Phase 7.1 State Machine Audit & Trigger Enforcement

---

## State Diagram

```mermaid
stateDiagram-v2
    [*] --> DRAFT : Sales Person creates initial application
    DRAFT --> SUBMITTED : Sales Person submits application
    DRAFT --> CANCELLED : Application cancelled
    SUBMITTED --> UNDER_REVIEW : Credit Manager opens review
    SUBMITTED --> REJECTED : Credit Manager rejects loan
    SUBMITTED --> APPROVED : Credit Manager approves loan
    UNDER_REVIEW --> APPROVED : Credit Manager approves loan
    UNDER_REVIEW --> REJECTED : Credit Manager rejects loan
    APPROVED --> PENDING_DISBURSAL : Marked ready for payout
    APPROVED --> DISBURSED : Accountant disburses funds directly
    PENDING_DISBURSAL --> DISBURSED : Accountant disburses funds
    DISBURSED --> ACTIVE : Account activated
    ACTIVE --> PARTIALLY_PAID : Part payment received
    PARTIALLY_PAID --> ACTIVE : Ongoing interest/part repayments
    ACTIVE --> PENDING_FORECLOSURE : Foreclosure initiated
    PARTIALLY_PAID --> PENDING_FORECLOSURE : Foreclosure initiated
    PENDING_FORECLOSURE --> FORECLOSED : Settlement completed
    ACTIVE --> FORECLOSED : Direct settlement completed
    ACTIVE --> CLOSED : Full maturity repayment completed
    ACTIVE --> RENEWED : Loan renewed into new Loan ID
    ACTIVE --> EXPIRED : Loan tenure expired overdue
    REJECTED --> [*]
    CLOSED --> [*]
    FORECLOSED --> [*]
    RENEWED --> [*]
    EXPIRED --> [*]
    CANCELLED --> [*]
```

---

## Complete Legal State Transition Matrix

| From Status                      | To Status             | Action / Trigger              | Required Role / Permission            | Authoritative Enforcement        |
| -------------------------------- | --------------------- | ----------------------------- | ------------------------------------- | -------------------------------- |
| None                             | `DRAFT`               | Save initial draft            | Sales Person (`loan.create`)          | `rpc_submit_loan_application`    |
| `DRAFT`                          | `SUBMITTED`           | Submit loan application       | Sales Person (`loan.create`)          | `rpc_submit_loan_application`    |
| `DRAFT` / `SUBMITTED`            | `CANCELLED`           | Cancel application            | Sales Person (`loan.edit`)            | State Transition Function        |
| `SUBMITTED`                      | `UNDER_REVIEW`        | Open credit review            | Credit Manager (`loan.approve`)       | State Transition Function        |
| `SUBMITTED` / `UNDER_REVIEW`     | `APPROVED`            | Approve & sanction loan       | Credit Manager (`loan.approve`)       | `rpc_approve_loan`               |
| `SUBMITTED` / `UNDER_REVIEW`     | `REJECTED`            | Reject with mandatory remarks | Credit Manager (`loan.approve`)       | `rpc_approve_loan`               |
| `APPROVED`                       | `PENDING_DISBURSAL`   | Queue for accountant payout   | Credit Manager (`loan.approve`)       | `rpc_approve_loan`               |
| `APPROVED` / `PENDING_DISBURSAL` | `DISBURSED`           | Accountant disburses funds    | Accountant (`loan.disburse`)          | `rpc_disburse_loan`              |
| `DISBURSED`                      | `ACTIVE`              | Account activated             | System / Accountant (`loan.disburse`) | `rpc_disburse_loan`              |
| `ACTIVE`                         | `PARTIALLY_PAID`      | Part payment received         | Accountant (`repayment.create`)       | `rpc_record_part_payment`        |
| `PARTIALLY_PAID`                 | `ACTIVE`              | Interest payment posted       | Accountant (`repayment.create`)       | `rpc_record_interest_collection` |
| `ACTIVE` / `PARTIALLY_PAID`      | `PENDING_FORECLOSURE` | Foreclosure notice issued     | Accountant (`repayment.create`)       | State Transition Function        |
| `PENDING_FORECLOSURE` / `ACTIVE` | `FORECLOSED`          | Foreclosure payment completed | Accountant (`repayment.create`)       | `rpc_record_foreclosure`         |
| `ACTIVE` / `PARTIALLY_PAID`      | `CLOSED`              | Full loan closure at maturity | Accountant (`repayment.create`)       | `rpc_record_interest_collection` |
| `ACTIVE` / `PARTIALLY_PAID`      | `RENEWED`             | Renewed into new Loan ID      | Sales Person (`loan.create`)          | `rpc_renew_loan`                 |
| `ACTIVE` / `PARTIALLY_PAID`      | `EXPIRED`             | Tenure expired overdue        | System Cron Job                       | System Job                       |

---

## Authoritative State Transition Trigger & Security Enforcement

1. **Trigger Enforcement:** `check_loan_state_transition` BEFORE UPDATE trigger on `public.loan_applications` invokes `public.is_valid_loan_state_transition(OLD.status, NEW.status)`.
2. **Rejection:** Any attempt to perform an illegal state transition (e.g. `DRAFT -> APPROVED`, `SUBMITTED -> DISBURSED`, `REJECTED -> DISBURSED`) throws a PostgreSQL exception and aborts the transaction.
3. **RLS & RPC Protection:** Direct status modification via client UPDATE queries is blocked by RLS policies. State changes can only be initiated through SECURITY DEFINER RPC functions with active RBAC permission checks (`public.has_permission`).
