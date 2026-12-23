# Fuji Gold Loan Management System — Database Migration Plan

**Project:** Fuji Global Finance  
**Date:** September 10, 2026

---

## Phased Migration Execution Plan

All database changes are packaged strictly as idempotent, sequential Supabase CLI migration scripts in `supabase/migrations/`.

### Migration Schedule

1. **`20260910000001_phase2_schema_foundations.sql`** (Phase 2):
   - Create missing domain master tables (`rpg_rates`, `loan_asset_releases`, `loan_renewals`, `loan_approvals`, `loan_disbursements`).
   - Add cash denomination JSONB columns and constraints on `loan_transactions`.
   - Add NOT NULL, CHECK constraints, and UNIQUE indexes on `loan_id` & `packet_number`.

2. **`20260910000002_phase3_rbac_auth.sql`** (Phase 3):
   - Refine auth profiles triggers, username format validation, and RBAC helper functions.
   - Configure Edge Function secrets for SMS/OTP provider.

3. **`20260910000003_phase5_gold_valuation.sql`** (Phase 5):
   - Create PL/pgSQL functions for gold calculation rules: `calculate_asset_net_weight()`, `calculate_asset_22c_weight()`, `calculate_asset_value()`.

4. **`20260910000004_phase6_loan_rpc.sql`** (Phase 6–14):
   - Create atomic PL/pgSQL RPC procedures for lifecycle & ledger transactions: `rpc_submit_loan_application`, `rpc_approve_loan`, `rpc_reject_loan`, `rpc_disburse_loan`, `rpc_record_interest_collection`, `rpc_record_part_payment`, `rpc_record_part_release`, `rpc_record_foreclosure`, `rpc_renew_loan`.

5. **`20260910000005_phase16_reporting.sql`** (Phase 16):
   - Create aggregated views and functions for dashboard metrics and operational export reports.
