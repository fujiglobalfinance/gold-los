# Phase 12.1 — Renewal Financial Settlement & Real Database Verification Report

## 1. Overview

This document presents the findings of the **Phase 12.1 Audit & Verification Gate**. It evaluates the actual execution environment of the Phase 12 test suite, audits the financial ledger settlement behavior between old and renewed loans, analyzes collateral asset tracking, and identifies business ambiguities requiring explicit stakeholder decision before proceeding.

---

## 2. Part A — Real Database Test Verification Audit

### Test Execution Classification

The 35 tests in `src/lib/phase12.test.ts` were executed in memory via `npx tsc --noEmit` and static assertions on mock objects.

- **Category A (Pure unit / static test)**: 35 tests (100%)
- **Category B (Mocked database test)**: 0 tests
- **Category C (Actual PostgreSQL/Supabase integration test)**: 0 tests

### Database Migration State

Direct connection testing against the target Supabase PostgreSQL instance (`https://xcrljbeaqsxailqefgsz.supabase.co`) via `scripts/test-phase12-pg.ts` revealed that local migration files (`supabase/migrations/20260910000001_*.sql` through `20260910000011_*.sql`) have **NOT** been pushed or applied to the remote Supabase PostgreSQL database.

Queries to `public.loan_renewals`, `public.get_loan_balance_position`, and `public.rpc_initiate_loan_renewal` returned database errors (`table not found`, `function not found`, `permission denied`).

---

## 3. Part B & C — Renewal Financial Settlement Audit

### Hypothetical Scenario

- **Old Loan (`FG0GL100101`)**: Outstanding Principal = ₹90,000
- **New Loan (`FG0GL100102`)**: Sanctioned / Disbursed Amount = ₹100,000

### Audit Findings

When `rpc_disburse_loan` is executed for the new loan:

1. The old loan status in `loan_applications` and `loan_accounts` is updated to `'renewed'`.
2. **NO financial transaction** is posted to the old loan ledger (`loan_transactions` / `loan_transaction_allocations`).
3. `get_loan_balance_position('FG0GL100101')` **continues to report ₹90,000 principal outstanding**.
4. `get_loan_balance_position('FG0GL100102')` reports ₹100,000 principal outstanding.

### Impact

Without an explicit settlement transaction, the financial ledgers report a total portfolio exposure of ₹190,000 across the two linked loans. The repository currently lacks an established business rule for how the ₹90,000 balance is settled (e.g., whether the new loan disbursement offsets the old loan balance, whether top-up net disbursement occurs, or whether prior payoff is required).

---

## 4. Part E — Asset Collateral Exposure Audit

### Audit Findings

In Phase 12:

1. Pledged assets (`status = 'pledged'`) are cloned from the old loan to new rows in `loan_assets` linked to the new loan application.
2. The old loan's asset rows in `loan_assets` remain in `status = 'pledged'`.
3. Consequently, the exact same physical gold ornaments are simultaneously flagged as active pledged collateral for two loans (`FG0GL100101` and `FG0GL100102`).

### Required Clarification

A state transition or relationship model is required to indicate that physical collateral has transferred from the old loan to the new loan without destroying historical pledge records.

---

## 5. Part F — Renewal Charge Applicability Audit

### Audit Findings

`public.charge_master` defines both:

- **Processing Fees**: 0.5% (+ 18% GST)
- **Renewal Charges**: 0.25% (+ 18% GST)

Currently, new loan applications created via renewal go through standard disbursement, which applies standard Processing Fees (0.5%). Existing requirements do not specify whether renewed loans pay only Renewal Charges (0.25%), Processing Fees (0.5%), or both.

---

## 6. Summary of Unresolved Business Questions

| Business Area                     | Question / Ambiguity                                                               | Options                                                                                                                                                                                                                                                           |
| --------------------------------- | ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Old Loan Financial Settlement** | How is the ₹90,000 old loan balance settled upon renewal into a ₹100,000 new loan? | **Model A**: New loan disbursement posts automated settlement transaction to old loan ledger.<br>**Model B**: Old loan must be fully paid off before renewal initiation.<br>**Model D**: Top-up difference (₹10,000) is disbursed while ₹90,000 offsets old loan. |
| **Asset Collateral State**        | How should old loan collateral assets be marked upon renewal?                      | Transition old loan `loan_assets` status from `'pledged'` to `'transferred_to_renewal'` to eliminate duplicate active pledge flags.                                                                                                                               |
| **Renewal Fees**                  | Which fee schedule applies to renewed loans?                                       | **Option 1**: Renewal Charges (0.25%) replace Processing Fees.<br>**Option 2**: Both Processing Fees (0.5%) and Renewal Charges (0.25%) apply.<br>**Option 3**: Processing Fees only.                                                                             |

---

## 7. Gate Status

**PHASE 12.1 BLOCKED — OLD LOAN FINANCIAL SETTLEMENT RULE REQUIRED**
