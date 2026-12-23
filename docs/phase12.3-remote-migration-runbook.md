# Phase 12.3 — Remote Migration Deployment Runbook

## 1. Overview & Scope

This runbook provides step-by-step instructions for deploying the complete database schema and PL/pgSQL RPC procedures to the remote **Fuji Gold Loan Management System** Supabase project (`xcrljbeaqsxailqefgsz`).

---

## 2. Remote Project Identifier & Baseline State

- **Supabase Project Reference**: `xcrljbeaqsxailqefgsz`
- **Database Endpoint**: `https://xcrljbeaqsxailqefgsz.supabase.co`
- **Current Remote State**: Baseline schema (Migrations `20260910000001` through `20260911000001` unapplied).
- **Target Schema Version**: `20260911000001_phase123_renewal_implementation.sql`

---

## 3. Migration Dependency & Execution Order (22 Files)

All migrations in `supabase/migrations/` must be applied in strict chronological order:

| Seq | Migration File Name                                       | Phase / Scope                                |
| --- | --------------------------------------------------------- | -------------------------------------------- |
| 1   | `20260905112755_709d55a8-bfa1-474c-a342-480f7ffa10e7.sql` | Base Tables & Types                          |
| 2   | `20260905112825_d068be36-dede-434a-9962-bc89213194a4.sql` | Base Functions                               |
| 3   | `20260905112959_ce0e2cc9-1a1e-4924-839d-00130593cd7e.sql` | Base Views & Policies                        |
| 4   | `20260905113042_b3cf9e74-d4b0-475f-bac2-f8e4d1634c38.sql` | Base Triggers                                |
| 5   | `20260905113218_eba7cb51-282d-4c2c-901c-c695aaded134.sql` | Base Schema Tweaks                           |
| 6   | `20260908085047_f5c67c76-4fc8-4256-ab90-ca2f940e6558.sql` | System Settings & Fees                       |
| 7   | `20260908092245_14826172-37bf-41c8-bd6d-4a592ef4ac2f.sql` | Customer & Bank Extensions                   |
| 8   | `20260908100817_6ee93988-08d0-47ad-b57f-135e54b7d801.sql` | Active Charge Master Entries                 |
| 9   | `20260908111406_4e07b9bb-59fe-495f-bb7e-836023424188.sql` | Customer Profile Tweaks                      |
| 10  | `20260908124728_34eb0b23-9987-49aa-a80d-f94dcfa1e95b.sql` | Packet Number Sequence Trigger               |
| 11  | `20260910000001_phase2_schema_foundations.sql`            | Phase 2 Foundations & Lineage Tables         |
| 12  | `20260910000002_phase3_rbac_auth.sql`                     | Phase 3 RBAC Permissions & Auth Functions    |
| 13  | `20260910000003_financial_rpc_functions.sql`              | Phase 3 Financial RPCs & Ledger Allocation   |
| 14  | `20260910000004_phase45_status_enum_security.sql`         | Phase 4.5 Status Enums & State Machine       |
| 15  | `20260910000005_phase7_repayment_engine.sql`              | Phase 7 Repayment Schedule Procedures        |
| 16  | `20260910000006_phase71_integrity_hardening.sql`          | Phase 7.1 Financial Integrity & RPG Rates    |
| 17  | `20260910000007_phase8_ledger_servicing_hardening.sql`    | Phase 8 Servicing & Interest Allocation RPCs |
| 18  | `20260910000008_phase9_rescheduling_hardening.sql`        | Phase 9 Loan Rescheduling RPCs               |
| 19  | `20260910000009_phase10_part_release_hardening.sql`       | Phase 10 Part Release of Assets RPCs         |
| 20  | `20260910000010_phase11_foreclosure_hardening.sql`        | Phase 11 Foreclosure & Loan Closure RPCs     |
| 21  | `20260910000011_phase12_renewal_hardening.sql`            | Phase 12 Renewal Hardening RPCs              |
| 22  | `20260911000001_phase123_renewal_implementation.sql`      | Phase 12.3 Renewal Workflow RPCs & Lineage   |

---

## 4. Consolidated Deployment Artifact

All 22 migration scripts have been safely concatenated into a single non-destructive deployment file:

- **Location**: [`/docs/phase12.3-remote-deployment.sql`](file:///c:/Users/Admin/Downloads/Fuji%20Gold%20Finance%20Hub/docs/phase12.3-remote-deployment.sql)
- **Size**: ~190 KB
- **Safety**: Uses `CREATE TABLE IF NOT EXISTS`, `CREATE OR REPLACE FUNCTION`, `ALTER TYPE ... ADD VALUE IF NOT EXISTS`, and `DROP POLICY IF EXISTS`. Does **NOT** drop tables or delete production data.

---

## 5. Deployment Options & Step-by-Step Instructions

### Option A: Supabase Dashboard SQL Editor (Recommended)

1. Open the [Supabase Dashboard](https://supabase.com/dashboard/project/xcrljbeaqsxailqefgsz).
2. Navigate to **SQL Editor**.
3. Create a **New Query**.
4. Open local file [`docs/phase12.3-remote-deployment.sql`](file:///c:/Users/Admin/Downloads/Fuji%20Gold%20Finance%20Hub/docs/phase12.3-remote-deployment.sql), copy the entire SQL script, and paste it into the editor.
5. Click **Run**.

### Option B: Supabase CLI with Access Token

If `SUPABASE_ACCESS_TOKEN` is available:

```bash
export SUPABASE_ACCESS_TOKEN="<your-access-token>"
npx supabase db push --project-ref xcrljbeaqsxailqefgsz
```

### Option C: Direct PostgreSQL Connection (`psql`)

If `DATABASE_URL` / Postgres connection password is available:

```bash
psql "postgres://postgres:[PASSWORD]@db.xcrljbeaqsxailqefgsz.supabase.co:5432/postgres" -f docs/phase12.3-remote-deployment.sql
```

---

## 6. Post-Migration Verification Queries

Run the following SQL queries in the SQL Editor after execution to verify successful deployment:

### 1. Verify Core & Renewal Tables

```sql
SELECT table_name
FROM information_schema.tables
WHERE table_schema = 'public'
  AND table_name IN ('loan_renewals', 'loan_renewal_conditions', 'loan_asset_transfers', 'loan_applications', 'loan_accounts', 'loan_assets', 'loan_transactions', 'rpg_rates')
ORDER BY table_name;
-- Expected Result: All 8 tables present.
```

### 2. Verify Key Phase 12.3 RPC Procedures

```sql
SELECT routine_name
FROM information_schema.routines
WHERE routine_schema = 'public'
  AND routine_name IN ('rpc_initiate_loan_renewal_v2', 'rpc_evaluate_renewal_approval', 'rpc_fulfill_renewal_condition', 'rpc_transfer_collateral_assets', 'rpc_disburse_loan', 'get_loan_balance_position', 'next_loan_id')
ORDER BY routine_name;
-- Expected Result: All 7 RPC routines present.
```

### 3. Verify Integration Test Runner (`scripts/test-phase123-pg.ts`)

Run:

```bash
npx tsx scripts/test-phase123-pg.ts
```

Expected output: **10 / 10 DB TESTS PASSED**.

---

## 7. Rollback Considerations & Safety Guarantees

- The consolidated deployment script is **strictly additive and idempotent**.
- It does **NOT** contain `DROP TABLE`, `TRUNCATE`, or `DELETE` statements on business tables.
- If an unexpected error occurs mid-execution during SQL Editor deployment, the PostgreSQL transaction safely rolls back uncommitted statements.
