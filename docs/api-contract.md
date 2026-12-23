# Fuji Gold Loan Management System — API & RPC Contract Reference

**Project:** Fuji Global Finance  
**Date:** September 10, 2026

---

## Server Function & RPC Endpoints

### 1. Application Management (`src/lib/loans.functions.ts`)

#### `createLoanApplication`

- **Method:** `POST`
- **Auth:** Required (`loan.create` permission)
- **Database Action:** Calls `rpc_submit_loan_application`
- **Input Schema:** `loanDraftSchema` (customer details, address, kyc array, ornaments array, asset photos array, loan terms, bank details, charges array, submit boolean)
- **Response:** `{ ok: true, data: { applicationId: string, loanId: string } }` or `{ ok: false, error: string }`

---

### 2. Loan Servicing & Financial Actions (`src/lib/servicing.functions.ts`)

#### `getLoanPosition`

- **Method:** `POST`
- **Auth:** Required (`loan.view` permission)
- **Input Schema:** `{ applicationId: string }`
- **Response:** `{ position: { loanId, status, sanctionedAmount, principalRepaid, principalOutstanding, interestCollected, feesCollected, interestAccrued, settlementAmount }, transactions: [...] }`

#### `decideLoan`

- **Method:** `POST`
- **Auth:** Required (`loan.approve` permission)
- **Input Schema:** `{ applicationId: string, decision: "approve" | "reject", sanctionedAmount?: number, roi?: number, tenureMonths?: number, remarks?: string }`
- **Database Action:** Calls `rpc_approve_loan` or `rpc_reject_loan`
- **Response:** `{ ok: true, message: string }` or `{ ok: false, error: string }`

#### `disburseLoan`

- **Method:** `POST`
- **Auth:** Required (`loan.disburse` permission)
- **Input Schema:** `{ applicationId: string, mode: "cash" | "neft" | "rtgs" | "imps", reference?: string, denominations?: array }`
- **Database Action:** Calls `rpc_disburse_loan`
- **Response:** `{ ok: true, message: string }` or `{ ok: false, error: string }`

#### `recordInterestPayment`

- **Method:** `POST`
- **Auth:** Required (`repayment.create` permission)
- **Input Schema:** `{ applicationId: string, amount: number, paymentMode: "cash" | "bank_transfer", reference?: string, denominations?: array }`
- **Database Action:** Calls `rpc_record_interest_collection`
- **Response:** `{ ok: true, message: string, receiptNumber: string }` or `{ ok: false, error: string }`

#### `recordPartPayment`

- **Method:** `POST`
- **Auth:** Required (`repayment.create` permission)
- **Input Schema:** `{ applicationId: string, principalAmount: number, paymentMode: "cash" | "bank_transfer", reference?: string, denominations?: array }`
- **Database Action:** Calls `rpc_record_part_payment`
- **Response:** `{ ok: true, message: string }` or `{ ok: false, error: string }`

#### `recordForeclosure`

- **Method:** `POST`
- **Auth:** Required (`repayment.create` permission)
- **Input Schema:** `{ applicationId: string, payments: array }`
- **Database Action:** Calls `rpc_record_foreclosure`
- **Response:** `{ ok: true, message: string }` or `{ ok: false, error: string }`
