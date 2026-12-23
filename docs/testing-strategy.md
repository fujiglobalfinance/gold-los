# Fuji Gold Loan Management System — Backend Testing Strategy

**Project:** Fuji Global Finance  
**Date:** September 10, 2026

---

## Non-Browser Automated Verification Strategy

In accordance with user directives, no browser testing or visual web automation will be used. All verification will be strictly performed via static typechecking, database migrations, RPC procedure unit testing, and server API integration tests.

### Test Categories & Suites

1. **Static Analysis & Type Verification:**
   - Command: `npx tsc --noEmit`
   - Validates that TypeScript database types (`src/integrations/supabase/types.ts`) align 100% with Supabase database schema and API contracts.

2. **Database Migration Syntax & Idempotency:**
   - Dry-run validation of all PL/pgSQL scripts to ensure zero syntax errors, valid foreign key references, and proper column types.

3. **Financial Math & Ledger Calculation Unit Tests:**
   - Gold Weight Calculations (Gross, Stone, Net, 22C).
   - Fee Calculations (Processing Fee %, Renewal Fee %, 18% GST).
   - Cash Denomination Validation (Sum verification).
   - Interest & Accrual Math (Principal × ROI × Days / 36500).

4. **Security & Authorization (RLS) Tests:**
   - Verify unauthenticated or unauthorized role attempts to mutate restricted tables (e.g. Sales Person attempting to approve or disburse) return explicit permission denied errors.

5. **Concurrency & Sequence Safety Tests:**
   - Simulate concurrent creation calls to verify sequence atomic uniqueness and check duplicate Loan ID error handling.
