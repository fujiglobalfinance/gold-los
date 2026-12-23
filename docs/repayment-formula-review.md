# Fuji Gold Loan Management System — Repayment Formula Review & Business Logic Clarification

**Project:** Fuji Global Finance  
**Date:** September 10, 2026  
**Status:** Completed Phase 7.2 Technical Assessment

---

## 1. Executive Summary

This document performs an authoritative technical review and mathematical comparison between two repayment schedule models:

1. **Model A (Literal Wording / Flat Amortization Formula):** $\text{EMI Amount} = \frac{\text{Loan Amount} \times \text{ROI}}{12}$
2. **Model B (Currently Implemented Model):** Monthly Interest = $\frac{\text{Outstanding Principal} \times \text{ROI}}{1200}$ with bullet principal repayment on the final installment.

---

## 2. Mathematical Comparison & Numerical Example

### Test Parameters

- **Sanctioned Loan Amount:** ₹100,000
- **Rate of Interest (ROI):** 12.0% per annum
- **Tenure:** 12 months

---

### Model A: Flat Amortization Formula ($\text{Loan Amount} \times \text{ROI} / 12$)

If ROI is expressed as a decimal ($12\% = 0.12$):
$$\text{Monthly Amount} = \frac{100,000 \times 0.12}{12} = ₹1,000.00$$

If this monthly amount is paid for 12 months ($12 \times ₹1,000 = ₹12,000$), it covers **only the annual interest** on ₹100,000, leaving the ₹100,000 principal unpaid unless a final bullet payment of ₹100,000 is made.

If Model A was intended as a Standard Amortizing EMI (reducing balance where principal + interest are paid monthly in equal installments):
$$\text{Monthly Amortizing EMI} = \frac{P \times r \times (1+r)^n}{(1+r)^n - 1} = \frac{100,000 \times 0.01 \times (1.01)^{12}}{(1.01)^{12} - 1} = ₹8,884.88$$

---

### Model B: Currently Implemented Interest-Servicing Model (Standard Gold Loan)

$$\text{Monthly Interest} = \text{ROUND}\left(\frac{\text{Outstanding Principal} \times \text{ROI}}{1200.0}, 2\right)$$
$$\text{Monthly Interest} = \frac{100,000 \times 12}{1200} = ₹1,000.00$$

- **Installments 1 to 11:**
  - Principal Due: **₹0.00**
  - Interest Due: **₹1,000.00**
  - Total Monthly Due: **₹1,000.00**
- **Installment 12 (Final Bullet):**
  - Principal Due: **₹100,000.00**
  - Interest Due: **₹1,000.00**
  - Total Final Due: **₹101,000.00**

---

### Side-by-Side Numerical Comparison Table

| Feature / Metric                  | Model A (Reducing Balance Amortizing EMI) | Model A (Flat Equal Principal + Interest) | Model B (Current Implemented Gold Loan Model) |
| --------------------------------- | ----------------------------------------- | ----------------------------------------- | --------------------------------------------- |
| **Monthly Payment (Months 1–11)** | ₹8,884.88                                 | ₹9,333.33                                 | **₹1,000.00**                                 |
| **Final Payment (Month 12)**      | ₹8,884.88                                 | ₹9,333.33                                 | **₹101,000.00**                               |
| **Monthly Principal Portion**     | Amortized (~₹7,884 to ₹8,796)             | ₹8,333.33                                 | **₹0.00**                                     |
| **Final Principal Portion**       | ~₹8,796.91                                | ₹8,333.37                                 | **₹100,000.00**                               |
| **Total Interest Paid**           | ₹6,618.55                                 | ₹12,000.00                                | **₹12,000.00**                                |
| **Total Customer Cash Outflow**   | ₹106,618.55                               | ₹112,000.00                               | **₹112,000.00**                               |

---

## 3. Repository Evidence Analysis

A comprehensive audit of the repository files yields explicit evidence regarding the intended business model:

1. **`src/lib/gold.ts` (Line 113 Docstring & Implementation):**
   ```typescript
   /**
    * Interest-servicing schedule: interest every period on fixed intervals from the
    * loan date, principal repaid with the final instalment (standard gold loan).
    */
   export function buildSchedule(opts: ...): ScheduleRow[] { ... }
   ```
2. **`src/routes/_authenticated/loans.$loanId.tsx` (Line 245):**
   - Renders a section titled `"Interest schedule"`.
   - Displays columns: `#`, `Due date`, `Interest`, `Principal`, `Total due`.
3. **`src/components/app/loan-servicing.tsx` (Lines 48–52, 180–190):**
   - Button actions: `"Collect interest"`, `"Part payment"`, `"Foreclose"`.
   - Metrics displayed: `"Principal outstanding"`, `"Interest accrued"`, `"Interest collected"`.
4. **`supabase/migrations/20260910000003_financial_rpc_functions.sql`:**
   - `rpc_record_interest_collection` allocates 100% of collection to interest (`principal = 0, interest = p_amount`).
   - `rpc_record_part_payment` allocates 100% of collection to principal reduction (`principal = p_principal_amount, interest = 0`).

### Technical Conclusion on Business Intent

The existing repository implementation (Lovable frontend UI components + helper functions + PostgreSQL stored procedures) consistently establishes **Model B (Monthly Interest Servicing with Final Bullet Principal)** as the intended business model for the Fuji Gold Loan Management System.
