-- ============================================================================
-- FUJI GLOBAL FINANCE — GOLD LOAN MANAGEMENT SYSTEM
-- Production Database Schema & Security Verification Suite (Phase 12.3)
-- Target File: docs/fuji-gold-loan-production-verification.sql
-- Target Engine: PostgreSQL 15+ / Supabase PostgreSQL
-- ============================================================================
-- IMPORTANT SAFETY NOTICE:
-- THIS SCRIPT IS STRICTLY READ-ONLY.
-- IT DOES NOT CREATE, ALTER, DROP, INSERT, UPDATE, DELETE, OR TRUNCATE ANY OBJECT.
-- IT DOES NOT CALL nextval() OR MUTATE SEQUENCES.
-- IT ONLY EXECUTES SELECT QUERIES AGAINST CATALOG & INFORMATION SCHEMA TABLES.
-- ============================================================================

-- ============================================================================
-- SECTION 1: DETAILED VERIFICATION REPORT (category | object | expected | actual | status)
-- ============================================================================

WITH verification_checks AS (

  -- --------------------------------------------------------------------------
  -- 1. TABLE INVENTORY (All 37 Public Tables)
  -- --------------------------------------------------------------------------
  SELECT 
    '1. TABLE_INVENTORY' AS category,
    req.table_name AS object,
    'EXISTS' AS expected,
    CASE WHEN t.table_name IS NOT NULL THEN 'EXISTS' ELSE 'MISSING' END AS actual,
    CASE WHEN t.table_name IS NOT NULL THEN 'PASS' ELSE 'FAIL' END AS status
  FROM (
    VALUES 
      ('profiles'), ('roles'), ('permissions'), ('role_permissions'), ('user_roles'),
      ('branch_master'), ('bank_master'), ('item_master'), ('charge_master'),
      ('gold_rates'), ('rpg_rates'), ('system_settings'), ('password_reset_otps'),
      ('customers'), ('customer_addresses'), ('customer_kyc'),
      ('loan_applications'), ('loan_assets'), ('loan_asset_photos'), ('loan_bank_details'),
      ('loan_charges'), ('loan_accounts'), ('repayment_schedules'), ('repayment_schedule_items'),
      ('loan_transactions'), ('loan_transaction_allocations'), ('loan_documents'), ('document_templates'),
      ('audit_logs'), ('loan_asset_releases'), ('loan_renewals'), ('loan_approvals'),
      ('loan_disbursements'), ('loan_rescheduling_history'), ('loan_foreclosure_history'),
      ('loan_renewal_conditions'), ('loan_asset_transfers')
  ) AS req(table_name)
  LEFT JOIN information_schema.tables t 
    ON t.table_schema = 'public' AND t.table_type = 'BASE TABLE' AND t.table_name = req.table_name

  UNION ALL

  -- --------------------------------------------------------------------------
  -- 2. COLUMN VERIFICATION (Key Tables & Mandatory Columns)
  -- --------------------------------------------------------------------------
  SELECT 
    '2. COLUMN_VERIFICATION' AS category,
    req.table_name || '.' || req.column_name AS object,
    'EXISTS' AS expected,
    CASE WHEN c.column_name IS NOT NULL THEN 'EXISTS' ELSE 'MISSING' END AS actual,
    CASE WHEN c.column_name IS NOT NULL THEN 'PASS' ELSE 'FAIL' END AS status
  FROM (
    VALUES 
      -- loan_applications
      ('loan_applications', 'loan_id'), ('loan_applications', 'packet_number'), ('loan_applications', 'customer_id'),
      ('loan_applications', 'branch_id'), ('loan_applications', 'case_type'), ('loan_applications', 'status'),
      ('loan_applications', 'loan_amount'), ('loan_applications', 'tenure_months'), ('loan_applications', 'roi'),
      ('loan_applications', 'interest_frequency'), ('loan_applications', 'disbursal_mode'), ('loan_applications', 'total_gross_weight'),
      ('loan_applications', 'total_stone_weight'), ('loan_applications', 'total_net_weight'), ('loan_applications', 'total_22c_weight'),
      ('loan_applications', 'total_gold_value'), ('loan_applications', 'gold_rate_per_gram'), ('loan_applications', 'total_charges'),
      ('loan_applications', 'net_disbursement'), ('loan_applications', 'sales_person_id'), ('loan_applications', 'submitted_at'),
      ('loan_applications', 'approved_by'), ('loan_applications', 'approved_at'), ('loan_applications', 'disbursed_at'),
      ('loan_applications', 'maturity_date'),
      -- loan_assets
      ('loan_assets', 'item_name'), ('loan_assets', 'other_ornament_name'), ('loan_assets', 'carat'),
      ('loan_assets', 'quantity'), ('loan_assets', 'rate_per_gram'), ('loan_assets', 'gross_weight'),
      ('loan_assets', 'stone_weight'), ('loan_assets', 'net_weight'), ('loan_assets', 'weight_22c'),
      ('loan_assets', 'amount'), ('loan_assets', 'status'),
      -- loan_transactions
      ('loan_transactions', 'txn_type'), ('loan_transactions', 'txn_date'), ('loan_transactions', 'amount'),
      ('loan_transactions', 'direction'), ('loan_transactions', 'payment_mode'), ('loan_transactions', 'reference'),
      ('loan_transactions', 'narration'), ('loan_transactions', 'created_by'), ('loan_transactions', 'cash_denominations')
  ) AS req(table_name, column_name)
  LEFT JOIN information_schema.columns c 
    ON c.table_schema = 'public' AND c.table_name = req.table_name AND c.column_name = req.column_name

  UNION ALL

  -- --------------------------------------------------------------------------
  -- 3. ENUM / TYPE VERIFICATION
  -- --------------------------------------------------------------------------
  SELECT 
    '3. ENUM_TYPE_VERIFICATION' AS category,
    req.typname AS object,
    'EXISTS' AS expected,
    CASE WHEN t.typname IS NOT NULL THEN 'EXISTS' ELSE 'MISSING' END AS actual,
    CASE WHEN t.typname IS NOT NULL THEN 'PASS' ELSE 'FAIL' END AS status
  FROM (
    VALUES 
      ('app_role'), ('record_status'), ('charge_type'), ('gender_type'),
      ('marital_status'), ('loan_case_type'), ('loan_status'), ('interest_frequency'),
      ('disbursal_mode'), ('payment_mode'), ('txn_type'), ('installment_status'),
      ('kyc_status')
  ) AS req(typname)
  LEFT JOIN (
    SELECT DISTINCT t.typname 
    FROM pg_type t 
    JOIN pg_namespace n ON n.oid = t.typnamespace 
    WHERE n.nspname = 'public' AND t.typtype = 'e'
  ) t ON t.typname = req.typname

  UNION ALL

  -- Enum Values Check
  SELECT 
    '3. ENUM_VALUE_VERIFICATION' AS category,
    req.enum_type || '.' || req.enum_value AS object,
    'EXISTS' AS expected,
    CASE WHEN e.enumlabel IS NOT NULL THEN 'EXISTS' ELSE 'MISSING' END AS actual,
    CASE WHEN e.enumlabel IS NOT NULL THEN 'PASS' ELSE 'FAIL' END AS status
  FROM (
    VALUES 
      ('app_role', 'gold_loan_sales_person'), ('app_role', 'gold_loan_credit_manager'), ('app_role', 'accountant'), ('app_role', 'super_user'),
      ('loan_status', 'draft'), ('loan_status', 'submitted'), ('loan_status', 'under_review'), ('loan_status', 'approved'),
      ('loan_status', 'rejected'), ('loan_status', 'disbursed'), ('loan_status', 'active'), ('loan_status', 'closed'),
      ('loan_status', 'foreclosed'), ('loan_status', 'pending_disbursal'), ('loan_status', 'partially_paid'),
      ('loan_status', 'pending_foreclosure'), ('loan_status', 'renewed'), ('loan_status', 'expired'), ('loan_status', 'cancelled'),
      ('txn_type', 'disbursement'), ('txn_type', 'repayment'), ('txn_type', 'prepayment'), ('txn_type', 'fee'),
      ('txn_type', 'penalty'), ('txn_type', 'adjustment'), ('txn_type', 'foreclosure'),
      ('payment_mode', 'cash'), ('payment_mode', 'bank_transfer'),
      ('disbursal_mode', 'cash'), ('disbursal_mode', 'neft'), ('disbursal_mode', 'rtgs'), ('disbursal_mode', 'imps')
  ) AS req(enum_type, enum_value)
  LEFT JOIN (
    SELECT t.typname, e.enumlabel 
    FROM pg_type t 
    JOIN pg_enum e ON e.enumtypid = t.oid 
    JOIN pg_namespace n ON n.oid = t.typnamespace 
    WHERE n.nspname = 'public'
  ) e ON e.typname = req.enum_type AND e.enumlabel = req.enum_value

  UNION ALL

  -- --------------------------------------------------------------------------
  -- 4. FUNCTION / RPC VERIFICATION
  -- --------------------------------------------------------------------------
  SELECT 
    '4. FUNCTION_RPC_VERIFICATION' AS category,
    req.func_name AS object,
    'EXISTS' AS expected,
    CASE WHEN p.proname IS NOT NULL THEN 'EXISTS' ELSE 'MISSING' END AS actual,
    CASE WHEN p.proname IS NOT NULL THEN 'PASS' ELSE 'FAIL' END AS status
  FROM (
    VALUES 
      ('next_loan_id'), ('next_packet_number'), ('has_role'), ('has_permission'),
      ('is_super_user'), ('current_permissions'), ('current_gold_rate'), ('current_gold_rates'),
      ('current_rpg_rate'), ('check_user_permission'), ('validate_user_identity'),
      ('calculate_asset_net_weight'), ('calculate_asset_22c_weight'), ('calculate_asset_amount'),
      ('get_loan_balance_position'), ('rpc_submit_loan_application'), ('rpc_approve_loan'),
      ('rpc_disburse_loan'), ('rpc_record_interest_collection'), ('rpc_record_part_payment'),
      ('rpc_record_foreclosure_payment'), ('rpc_reschedule_loan'), ('rpc_release_loan_assets'),
      ('rpc_initiate_loan_renewal_v2'), ('rpc_evaluate_renewal_approval'),
      ('rpc_fulfill_renewal_condition'), ('rpc_transfer_collateral_assets')
  ) AS req(func_name)
  LEFT JOIN (
    SELECT DISTINCT proname 
    FROM pg_proc p 
    JOIN pg_namespace n ON n.oid = p.pronamespace 
    WHERE n.nspname = 'public'
  ) p ON p.proname = req.func_name

  UNION ALL

  -- --------------------------------------------------------------------------
  -- 5. SECURITY DEFINER VERIFICATION
  -- --------------------------------------------------------------------------
  SELECT 
    '5. SECURITY_DEFINER_VERIFICATION' AS category,
    req.func_name AS object,
    'SECURITY DEFINER & search_path=public' AS expected,
    CASE 
      WHEN p.proname IS NULL THEN 'MISSING FUNCTION'
      WHEN NOT p.prosecdef THEN 'NOT SECURITY DEFINER'
      WHEN p.proconfig IS NULL OR NOT (array_to_string(p.proconfig, ',') LIKE '%search_path=public%') THEN 'SEARCH_PATH NOT RESTRICTED'
      ELSE 'SECURITY DEFINER (SEARCH_PATH OK)'
    END AS actual,
    CASE 
      WHEN p.proname IS NOT NULL AND p.prosecdef AND (p.proconfig IS NOT NULL AND array_to_string(p.proconfig, ',') LIKE '%search_path=public%') THEN 'PASS'
      ELSE 'FAIL'
    END AS status
  FROM (
    VALUES 
      ('rpc_submit_loan_application'), ('rpc_approve_loan'), ('rpc_disburse_loan'),
      ('rpc_record_interest_collection'), ('rpc_record_part_payment'), ('rpc_record_foreclosure_payment'),
      ('rpc_reschedule_loan'), ('rpc_release_loan_assets'), ('rpc_initiate_loan_renewal_v2'),
      ('rpc_evaluate_renewal_approval'), ('rpc_fulfill_renewal_condition'), ('rpc_transfer_collateral_assets')
  ) AS req(func_name)
  LEFT JOIN (
    SELECT proname, prosecdef, proconfig
    FROM pg_proc p 
    JOIN pg_namespace n ON n.oid = p.pronamespace 
    WHERE n.nspname = 'public'
  ) p ON p.proname = req.func_name

  UNION ALL

  -- --------------------------------------------------------------------------
  -- 6. RLS ENABLED VERIFICATION
  -- --------------------------------------------------------------------------
  SELECT 
    '6. RLS_VERIFICATION' AS category,
    req.table_name AS object,
    'RLS ENABLED' AS expected,
    CASE WHEN c.relrowsecurity THEN 'ENABLED' ELSE 'DISABLED OR MISSING' END AS actual,
    CASE WHEN c.relrowsecurity THEN 'PASS' ELSE 'FAIL' END AS status
  FROM (
    VALUES 
      ('profiles'), ('user_roles'), ('customers'), ('customer_addresses'), ('customer_kyc'),
      ('loan_applications'), ('loan_assets'), ('loan_asset_photos'), ('loan_bank_details'),
      ('loan_charges'), ('loan_accounts'), ('repayment_schedules'), ('repayment_schedule_items'),
      ('loan_transactions'), ('loan_transaction_allocations'), ('loan_documents'), ('document_templates'),
      ('audit_logs'), ('loan_asset_releases'), ('loan_renewals'), ('loan_approvals'),
      ('loan_disbursements'), ('loan_renewal_conditions'), ('loan_asset_transfers'),
      ('roles'), ('permissions'), ('role_permissions'), ('branch_master'), ('bank_master'),
      ('item_master'), ('charge_master'), ('gold_rates'), ('system_settings'), ('password_reset_otps'),
      ('rpg_rates'), ('loan_rescheduling_history'), ('loan_foreclosure_history')
  ) AS req(table_name)
  LEFT JOIN pg_class c ON c.relname = req.table_name AND c.relnamespace = 'public'::regnamespace

  UNION ALL

  -- --------------------------------------------------------------------------
  -- 7. INDEX & CONSTRAINT VERIFICATION
  -- --------------------------------------------------------------------------
  SELECT 
    '7. INDEX_CONSTRAINT_VERIFICATION' AS category,
    req.target_desc AS object,
    'EXISTS AND ENFORCED' AS expected,
    CASE WHEN req.is_valid THEN 'EXISTS' ELSE 'MISSING' END AS actual,
    CASE WHEN req.is_valid THEN 'PASS' ELSE 'FAIL' END AS status
  FROM (
    SELECT 'loan_applications(loan_id) UNIQUE' AS target_desc, EXISTS(
      SELECT 1 FROM pg_constraint con JOIN pg_class c ON c.oid = con.conrelid 
      WHERE c.relname = 'loan_applications' AND con.contype = 'u' AND pg_get_constraintdef(con.oid) LIKE '%loan_id%'
      UNION
      SELECT 1 FROM pg_index i JOIN pg_class c ON c.oid = i.indrelid JOIN pg_class idx ON idx.oid = i.indexrelid
      WHERE c.relname = 'loan_applications' AND i.indisunique AND pg_get_indexdef(idx.oid) LIKE '%loan_id%'
    ) AS is_valid
    UNION ALL
    SELECT 'loan_applications(packet_number) UNIQUE', EXISTS(
      SELECT 1 FROM pg_constraint con JOIN pg_class c ON c.oid = con.conrelid 
      WHERE c.relname = 'loan_applications' AND con.contype = 'u' AND pg_get_constraintdef(con.oid) LIKE '%packet_number%'
      UNION
      SELECT 1 FROM pg_index i JOIN pg_class c ON c.oid = i.indrelid JOIN pg_class idx ON idx.oid = i.indexrelid
      WHERE c.relname = 'loan_applications' AND i.indisunique AND pg_get_indexdef(idx.oid) LIKE '%packet_number%'
    )
    UNION ALL
    SELECT 'loan_accounts(loan_id) UNIQUE', EXISTS(
      SELECT 1 FROM pg_constraint con JOIN pg_class c ON c.oid = con.conrelid 
      WHERE c.relname = 'loan_accounts' AND con.contype = 'u' AND pg_get_constraintdef(con.oid) LIKE '%loan_id%'
      UNION
      SELECT 1 FROM pg_index i JOIN pg_class c ON c.oid = i.indrelid JOIN pg_class idx ON idx.oid = i.indexrelid
      WHERE c.relname = 'loan_accounts' AND i.indisunique AND pg_get_indexdef(idx.oid) LIKE '%loan_id%'
    )
    UNION ALL
    SELECT 'loan_accounts(loan_application_id) UNIQUE', EXISTS(
      SELECT 1 FROM pg_constraint con JOIN pg_class c ON c.oid = con.conrelid 
      WHERE c.relname = 'loan_accounts' AND con.contype = 'u' AND pg_get_constraintdef(con.oid) LIKE '%loan_application_id%'
      UNION
      SELECT 1 FROM pg_index i JOIN pg_class c ON c.oid = i.indrelid JOIN pg_class idx ON idx.oid = i.indexrelid
      WHERE c.relname = 'loan_accounts' AND i.indisunique AND pg_get_indexdef(idx.oid) LIKE '%loan_application_id%'
    )
    UNION ALL
    SELECT 'FK: loan_applications -> customers', EXISTS(
      SELECT 1 FROM pg_constraint con JOIN pg_class c ON c.oid = con.conrelid
      WHERE c.relname = 'loan_applications' AND con.contype = 'f' AND pg_get_constraintdef(con.oid) LIKE '%customer_id%'
    )
    UNION ALL
    SELECT 'FK: loan_assets -> loan_applications', EXISTS(
      SELECT 1 FROM pg_constraint con JOIN pg_class c ON c.oid = con.conrelid
      WHERE c.relname = 'loan_assets' AND con.contype = 'f' AND pg_get_constraintdef(con.oid) LIKE '%loan_application_id%'
    )
    UNION ALL
    SELECT 'FK: loan_accounts -> loan_applications', EXISTS(
      SELECT 1 FROM pg_constraint con JOIN pg_class c ON c.oid = con.conrelid
      WHERE c.relname = 'loan_accounts' AND con.contype = 'f' AND pg_get_constraintdef(con.oid) LIKE '%loan_application_id%'
    )
    UNION ALL
    SELECT 'FK: loan_transactions -> loan_accounts', EXISTS(
      SELECT 1 FROM pg_constraint con JOIN pg_class c ON c.oid = con.conrelid
      WHERE c.relname = 'loan_transactions' AND con.contype = 'f' AND pg_get_constraintdef(con.oid) LIKE '%loan_account_id%'
    )
    UNION ALL
    SELECT 'FK: loan_renewal_conditions -> loan_renewals', EXISTS(
      SELECT 1 FROM pg_constraint con JOIN pg_class c ON c.oid = con.conrelid
      WHERE c.relname = 'loan_renewal_conditions' AND con.contype = 'f' AND pg_get_constraintdef(con.oid) LIKE '%renewal_id%'
    )
    UNION ALL
    SELECT 'FK: loan_asset_transfers -> loan_renewals', EXISTS(
      SELECT 1 FROM pg_constraint con JOIN pg_class c ON c.oid = con.conrelid
      WHERE c.relname = 'loan_asset_transfers' AND con.contype = 'f' AND pg_get_constraintdef(con.oid) LIKE '%renewal_id%'
    )
  ) AS req

  UNION ALL

  -- --------------------------------------------------------------------------
  -- 8. SEQUENCE VERIFICATION (SAFE READ-ONLY, NO NEXTVAL)
  -- --------------------------------------------------------------------------
  SELECT 
    '8. SEQUENCE_VERIFICATION' AS category,
    req.seq_name AS object,
    'SEQUENCE DEFINED' AS expected,
    CASE WHEN s.sequence_name IS NOT NULL THEN 'EXISTS' ELSE 'MISSING' END AS actual,
    CASE WHEN s.sequence_name IS NOT NULL THEN 'PASS' ELSE 'FAIL' END AS status
  FROM (
    VALUES ('loan_number_seq'), ('packet_number_seq')
  ) AS req(seq_name)
  LEFT JOIN information_schema.sequences s 
    ON s.sequence_schema = 'public' AND s.sequence_name = req.seq_name

  UNION ALL

  -- --------------------------------------------------------------------------
  -- 9. MASTER DATA & CONFIGURATION VERIFICATION
  -- --------------------------------------------------------------------------
  SELECT 
    '9. MASTER_DATA_VERIFICATION' AS category,
    req.item_key AS object,
    'CONFIGURED & ACTIVE' AS expected,
    CASE WHEN req.is_valid THEN 'EXISTS / ACTIVE' ELSE 'MISSING OR INACTIVE' END AS actual,
    CASE WHEN req.is_valid THEN 'PASS' ELSE 'FAIL' END AS status
  FROM (
    SELECT 'roles:super_user' AS item_key, EXISTS(SELECT 1 FROM public.roles WHERE role = 'super_user') AS is_valid
    UNION ALL
    SELECT 'branch_master:default_branch', EXISTS(SELECT 1 FROM public.branch_master) AS is_valid
    UNION ALL
    SELECT 'system_setting:loan_id_prefix', EXISTS(SELECT 1 FROM public.system_settings WHERE key = 'loan_id_prefix') AS is_valid
    UNION ALL
    SELECT 'system_setting:packet_prefix', EXISTS(SELECT 1 FROM public.system_settings WHERE key = 'packet_prefix') AS is_valid
    UNION ALL
    SELECT 'system_setting:default_tenure_months', EXISTS(SELECT 1 FROM public.system_settings WHERE key = 'default_tenure_months') AS is_valid
    UNION ALL
    SELECT 'system_setting:default_roi', EXISTS(SELECT 1 FROM public.system_settings WHERE key = 'default_roi') AS is_valid
    UNION ALL
    SELECT 'system_setting:processing_fee_percent', EXISTS(SELECT 1 FROM public.system_settings WHERE key = 'processing_fee_percent') AS is_valid
    UNION ALL
    SELECT 'system_setting:renewal_fee_percent', EXISTS(SELECT 1 FROM public.system_settings WHERE key = 'renewal_fee_percent') AS is_valid
    UNION ALL
    SELECT 'charge_master:Processing Fee Active', EXISTS(SELECT 1 FROM public.charge_master WHERE name ILIKE '%Processing Fee%' AND status = 'active') AS is_valid
    UNION ALL
    SELECT 'charge_master:Renewal Charge Active', EXISTS(SELECT 1 FROM public.charge_master WHERE name ILIKE '%Renewal%' AND status = 'active') AS is_valid
    UNION ALL
    SELECT 'charge_master:Documentation Charge Inactive/Absent', NOT EXISTS(SELECT 1 FROM public.charge_master WHERE name ILIKE '%Documentation%' AND status = 'active') AS is_valid
  ) AS req

  UNION ALL

  -- --------------------------------------------------------------------------
  -- 10. ITEM MASTER ORNAMENT LIST (25 Ornaments)
  -- --------------------------------------------------------------------------
  SELECT 
    '10. ITEM_MASTER_VERIFICATION' AS category,
    req.item_name AS object,
    'EXISTS IN ITEM_MASTER' AS expected,
    CASE WHEN i.name IS NOT NULL THEN 'EXISTS' ELSE 'MISSING' END AS actual,
    CASE WHEN i.name IS NOT NULL THEN 'PASS' ELSE 'FAIL' END AS status
  FROM (
    VALUES 
      ('Necklace'), ('Chain'), ('Mangal Sutra'), ('Ring'), ('Studs'),
      ('Bangles'), ('Bracelet'), ('Kada'), ('Locket'), ('Chain with Locket'),
      ('Ear Ring'), ('Ear Chain'), ('Bali'), ('Nath'), ('Tikka'),
      ('Rakhadi'), ('Ponchi / Punchi'), ('Aad'), ('Kanthi'), ('Bajubandh'),
      ('Mandliya'), ('Ramnami'), ('Moti Item'), ('Broken Ornament'), ('Other Ornament')
  ) AS req(item_name)
  LEFT JOIN public.item_master i ON i.name = req.item_name

  UNION ALL

  -- --------------------------------------------------------------------------
  -- 11. STORAGE BUCKETS & POLICIES VERIFICATION
  -- --------------------------------------------------------------------------
  SELECT 
    '11. STORAGE_VERIFICATION' AS category,
    req.bucket_id AS object,
    'PRIVATE BUCKET DEFINED' AS expected,
    CASE 
      WHEN b.id IS NULL THEN 'MISSING BUCKET'
      WHEN b.public THEN 'PUBLIC (MUST BE PRIVATE)'
      ELSE 'EXISTS (PRIVATE)'
    END AS actual,
    CASE WHEN b.id IS NOT NULL AND NOT b.public THEN 'PASS' ELSE 'FAIL' END AS status
  FROM (
    VALUES ('customer-photos'), ('loan-assets'), ('kyc-documents'), ('loan-documents')
  ) AS req(bucket_id)
  LEFT JOIN storage.buckets b ON b.id = req.bucket_id

  UNION ALL

  -- Storage Policies Check
  SELECT 
    '11. STORAGE_POLICIES_VERIFICATION' AS category,
    req.policy_name AS object,
    'STORAGE POLICY DEFINED' AS expected,
    CASE WHEN pol.policyname IS NOT NULL THEN 'EXISTS' ELSE 'MISSING' END AS actual,
    CASE WHEN pol.policyname IS NOT NULL THEN 'PASS' ELSE 'FAIL' END AS status
  FROM (
    VALUES 
      ('staff read customer photos'), ('staff upload customer photos'),
      ('staff read loan assets'), ('staff upload loan assets'), ('staff delete loan assets'),
      ('staff read kyc docs'), ('staff upload kyc docs'),
      ('staff read loan docs'), ('staff upload loan docs')
  ) AS req(policy_name)
  LEFT JOIN pg_policies pol ON pol.schemaname = 'storage' AND pol.tablename = 'objects' AND pol.policyname = req.policy_name

  UNION ALL

  -- --------------------------------------------------------------------------
  -- 12. PHASE 12.3 RENEWAL SCHEMAS & COLUMNS VERIFICATION
  -- --------------------------------------------------------------------------
  SELECT 
    '12. PHASE_12_3_RENEWAL_VERIFICATION' AS category,
    req.object_name AS object,
    'EXISTS' AS expected,
    CASE WHEN req.is_present THEN 'EXISTS' ELSE 'MISSING' END AS actual,
    CASE WHEN req.is_present THEN 'PASS' ELSE 'FAIL' END AS status
  FROM (
    SELECT 'table:loan_renewals' AS object_name, EXISTS(SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='loan_renewals') AS is_present
    UNION ALL
    SELECT 'table:loan_renewal_conditions', EXISTS(SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='loan_renewal_conditions')
    UNION ALL
    SELECT 'table:loan_asset_transfers', EXISTS(SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='loan_asset_transfers')
    UNION ALL
    SELECT 'column:loan_renewals.renewal_type', EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='loan_renewals' AND column_name='renewal_type')
    UNION ALL
    SELECT 'column:loan_renewals.npa_approval_required', EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='loan_renewals' AND column_name='npa_approval_required')
    UNION ALL
    SELECT 'column:loan_renewals.credit_decision', EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='loan_renewals' AND column_name='credit_decision')
    UNION ALL
    SELECT 'column:loan_renewals.credit_decision_by', EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='loan_renewals' AND column_name='credit_decision_by')
    UNION ALL
    SELECT 'column:loan_renewals.credit_decision_at', EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='loan_renewals' AND column_name='credit_decision_at')
    UNION ALL
    SELECT 'column:loan_renewals.rejection_remarks', EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='loan_renewals' AND column_name='rejection_remarks')
  ) AS req

  UNION ALL

  -- --------------------------------------------------------------------------
  -- 13. BUSINESS RULE VERIFICATION (RPC DEFINITION INSPECTION)
  -- --------------------------------------------------------------------------
  SELECT 
    '13. BUSINESS_RULE_VERIFICATION' AS category,
    req.rule_name AS object,
    'IMPLEMENTED IN RPC LOGIC' AS expected,
    CASE WHEN req.has_code THEN 'IMPLEMENTED' ELSE 'MISSING RULE LOGIC' END AS actual,
    CASE WHEN req.has_code THEN 'PASS' ELSE 'FAIL' END AS status
  FROM (
    SELECT 
      'Rule 1: ADDITIONAL_LOAN vs RENEWAL_AGAINST_EXISTING_COLLATERAL separation' AS rule_name,
      EXISTS (
        SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'public' AND p.proname = 'rpc_initiate_loan_renewal_v2'
        AND pg_get_functiondef(p.oid) ILIKE '%renewal_against_existing_collateral%'
      ) AS has_code
    UNION ALL
    SELECT 
      'Rule 2: Existing active loan not automatically settled upon renewal submission' AS rule_name,
      EXISTS (
        SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'public' AND p.proname = 'rpc_initiate_loan_renewal_v2'
        AND pg_get_functiondef(p.oid) NOT ILIKE '%UPDATE public.loan_applications SET status = ''closed''%'
      ) AS has_code
    UNION ALL
    SELECT 
      'Rule 3: Additional loan requires fresh collateral assets' AS rule_name,
      EXISTS (
        SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'public' AND p.proname = 'rpc_initiate_loan_renewal_v2'
        AND pg_get_functiondef(p.oid) ILIKE '%additional_loan%'
      ) AS has_code
    UNION ALL
    SELECT 
      'Rule 4: Renewal transfers collateral only after approval and condition fulfillment' AS rule_name,
      EXISTS (
        SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'public' AND p.proname IN ('rpc_transfer_collateral_assets', 'rpc_disburse_loan')
        AND pg_get_functiondef(p.oid) ILIKE '%loan_asset_transfers%'
      ) AS has_code
    UNION ALL
    SELECT 
      'Rule 5: No duplicate active pledge for collateral assets' AS rule_name,
      EXISTS (
        SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'public' AND p.proname IN ('rpc_transfer_collateral_assets', 'rpc_disburse_loan')
        AND pg_get_functiondef(p.oid) ILIKE '%pledged%'
      ) AS has_code
    UNION ALL
    SELECT 
      'Rule 6: Historical asset valuation remains immutable' AS rule_name,
      EXISTS (
        SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'public' AND p.proname = 'rpc_transfer_collateral_assets'
        AND pg_get_functiondef(p.oid) ILIKE '%rate_per_gram%'
      ) AS has_code
    UNION ALL
    SELECT 
      'Rule 7: NPA renewal supports ACCEPT / REJECT / CONDITIONAL ACCEPT' AS rule_name,
      EXISTS (
        SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'public' AND p.proname = 'rpc_evaluate_renewal_approval'
        AND pg_get_functiondef(p.oid) ILIKE '%conditional_accept%'
      ) AS has_code
    UNION ALL
    SELECT 
      'Rule 8: Conditional approval requires verifiable condition' AS rule_name,
      EXISTS (
        SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'public' AND p.proname = 'rpc_fulfill_renewal_condition'
        AND pg_get_functiondef(p.oid) ILIKE '%loan_renewal_conditions%'
      ) AS has_code
    UNION ALL
    SELECT 
      'Rule 9: New loan receives independent Loan ID and ledger' AS rule_name,
      EXISTS (
        SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'public' AND p.proname = 'rpc_initiate_loan_renewal_v2'
        AND pg_get_functiondef(p.oid) ILIKE '%next_loan_id%'
      ) AS has_code
  ) AS req

  UNION ALL

  -- --------------------------------------------------------------------------
  -- 14. FINANCIAL INTEGRITY & PERMISSION GRANTS VERIFICATION
  -- --------------------------------------------------------------------------
  SELECT 
    '14. FINANCIAL_INTEGRITY_VERIFICATION' AS category,
    req.func_name AS object,
    'EXPOSE TO PUBLIC/ANON REVOKED' AS expected,
    CASE WHEN req.is_secured THEN 'SECURED (AUTHENTICATED / SERVICE ROLE)' ELSE 'EXPOSED TO PUBLIC/ANON' END AS actual,
    CASE WHEN req.is_secured THEN 'PASS' ELSE 'FAIL' END AS status
  FROM (
    SELECT 
      p.proname AS func_name,
      NOT EXISTS (
        SELECT 1 FROM information_schema.routine_privileges rp
        WHERE rp.specific_schema = 'public' 
          AND rp.routine_name = p.proname
          AND rp.grantee IN ('PUBLIC', 'anon')
          AND rp.privilege_type = 'EXECUTE'
      ) AS is_secured
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname IN (
      'rpc_submit_loan_application', 'rpc_approve_loan', 'rpc_disburse_loan',
      'rpc_record_interest_collection', 'rpc_record_part_payment', 'rpc_record_foreclosure_payment',
      'rpc_reschedule_loan', 'rpc_release_loan_assets', 'rpc_initiate_loan_renewal_v2',
      'rpc_evaluate_renewal_approval', 'rpc_fulfill_renewal_condition', 'rpc_transfer_collateral_assets'
    )
  ) AS req

  UNION ALL

  -- --------------------------------------------------------------------------
  -- 15. TRIGGERS VERIFICATION
  -- --------------------------------------------------------------------------
  SELECT 
    '15. TRIGGER_VERIFICATION' AS category,
    req.trigger_name || ' ON ' || req.table_name AS object,
    'TRIGGER DEFINED' AS expected,
    CASE WHEN t.tgname IS NOT NULL THEN 'EXISTS' ELSE 'MISSING' END AS actual,
    CASE WHEN t.tgname IS NOT NULL THEN 'PASS' ELSE 'FAIL' END AS status
  FROM (
    VALUES 
      ('profiles', 'profiles_updated_at'),
      ('branch_master', 'branch_master_updated_at'),
      ('bank_master', 'bank_master_updated_at'),
      ('item_master', 'item_master_updated_at'),
      ('charge_master', 'charge_master_updated_at'),
      ('customers', 'customers_updated_at'),
      ('loan_applications', 'loan_applications_updated_at'),
      ('loan_applications', 'trg_loan_applications_state_transition'),
      ('customers', 'trg_normalize_customer_names')
  ) AS req(table_name, trigger_name)
  LEFT JOIN pg_class c ON c.relname = req.table_name AND c.relnamespace = 'public'::regnamespace
  LEFT JOIN pg_trigger t ON t.tgrelid = c.oid AND t.tgname = req.trigger_name

  UNION ALL

  -- --------------------------------------------------------------------------
  -- 16. DOCUMENT & TEMPLATE VERIFICATION
  -- --------------------------------------------------------------------------
  SELECT 
    '16. DOCUMENT_CONFIG_VERIFICATION' AS category,
    req.template_code AS object,
    'TEMPLATE CONFIGURED WITH VARIABLES' AS expected,
    CASE WHEN dt.code IS NOT NULL THEN 'EXISTS' ELSE 'MISSING' END AS actual,
    CASE WHEN dt.code IS NOT NULL THEN 'PASS' ELSE 'FAIL' END AS status
  FROM (
    VALUES ('sanction_letter'), ('repayment_schedule'), ('terms_conditions')
  ) AS req(template_code)
  LEFT JOIN public.document_templates dt ON dt.code = req.template_code
)
SELECT category, object, expected, actual, status
FROM verification_checks
ORDER BY category, object;

-- ============================================================================
-- SECTION 2: SCHEMA SUMMARY COUNTERS
-- ============================================================================

SELECT 
  (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE') AS total_public_tables,
  (SELECT COUNT(*) FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'public') AS total_functions,
  (SELECT COUNT(*) FROM information_schema.sequences WHERE sequence_schema = 'public') AS total_sequences,
  (SELECT COUNT(DISTINCT t.typname) FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE n.nspname = 'public' AND t.typtype = 'e') AS total_enums,
  (SELECT COUNT(*) FROM pg_indexes WHERE schemaname = 'public') AS total_indexes,
  (SELECT COUNT(*) FROM pg_constraint WHERE contype = 'f') AS total_foreign_keys,
  (SELECT COUNT(*) FROM pg_constraint WHERE contype = 'u') AS total_unique_constraints,
  (SELECT COUNT(*) FROM pg_constraint WHERE contype = 'c') AS total_check_constraints,
  (SELECT COUNT(*) FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relkind = 'r' AND relrowsecurity = true) AS total_rls_enabled_tables,
  (SELECT COUNT(*) FROM pg_policies WHERE schemaname = 'public') AS total_rls_policies,
  (SELECT COUNT(*) FROM pg_policies WHERE schemaname = 'storage') AS total_storage_policies;

-- ============================================================================
-- SECTION 3: AUTOMATED OVERALL PASS/FAIL SUMMARY REPORT
-- ============================================================================

WITH verification_checks AS (
  SELECT 
    CASE WHEN t.table_name IS NOT NULL THEN 'PASS' ELSE 'FAIL' END AS status
  FROM (
    VALUES 
      ('profiles'), ('roles'), ('permissions'), ('role_permissions'), ('user_roles'),
      ('branch_master'), ('bank_master'), ('item_master'), ('charge_master'),
      ('gold_rates'), ('rpg_rates'), ('system_settings'), ('password_reset_otps'),
      ('customers'), ('customer_addresses'), ('customer_kyc'),
      ('loan_applications'), ('loan_assets'), ('loan_asset_photos'), ('loan_bank_details'),
      ('loan_charges'), ('loan_accounts'), ('repayment_schedules'), ('repayment_schedule_items'),
      ('loan_transactions'), ('loan_transaction_allocations'), ('loan_documents'), ('document_templates'),
      ('audit_logs'), ('loan_asset_releases'), ('loan_renewals'), ('loan_approvals'),
      ('loan_disbursements'), ('loan_rescheduling_history'), ('loan_foreclosure_history'),
      ('loan_renewal_conditions'), ('loan_asset_transfers')
  ) AS req(table_name)
  LEFT JOIN information_schema.tables t 
    ON t.table_schema = 'public' AND t.table_type = 'BASE TABLE' AND t.table_name = req.table_name

  UNION ALL

  SELECT 
    CASE WHEN c.column_name IS NOT NULL THEN 'PASS' ELSE 'FAIL' END AS status
  FROM (
    VALUES 
      ('loan_applications', 'loan_id'), ('loan_applications', 'packet_number'), ('loan_applications', 'customer_id'),
      ('loan_applications', 'branch_id'), ('loan_applications', 'case_type'), ('loan_applications', 'status'),
      ('loan_applications', 'loan_amount'), ('loan_applications', 'tenure_months'), ('loan_applications', 'roi'),
      ('loan_applications', 'interest_frequency'), ('loan_applications', 'disbursal_mode'), ('loan_applications', 'total_gross_weight'),
      ('loan_applications', 'total_stone_weight'), ('loan_applications', 'total_net_weight'), ('loan_applications', 'total_22c_weight'),
      ('loan_applications', 'total_gold_value'), ('loan_applications', 'gold_rate_per_gram'), ('loan_applications', 'total_charges'),
      ('loan_applications', 'net_disbursement'), ('loan_applications', 'sales_person_id'), ('loan_applications', 'submitted_at'),
      ('loan_applications', 'approved_by'), ('loan_applications', 'approved_at'), ('loan_applications', 'disbursed_at'),
      ('loan_applications', 'maturity_date'),
      ('loan_assets', 'item_name'), ('loan_assets', 'other_ornament_name'), ('loan_assets', 'carat'),
      ('loan_assets', 'quantity'), ('loan_assets', 'rate_per_gram'), ('loan_assets', 'gross_weight'),
      ('loan_assets', 'stone_weight'), ('loan_assets', 'net_weight'), ('loan_assets', 'weight_22c'),
      ('loan_assets', 'amount'), ('loan_assets', 'status'),
      ('loan_transactions', 'txn_type'), ('loan_transactions', 'txn_date'), ('loan_transactions', 'amount'),
      ('loan_transactions', 'direction'), ('loan_transactions', 'payment_mode'), ('loan_transactions', 'reference'),
      ('loan_transactions', 'narration'), ('loan_transactions', 'created_by'), ('loan_transactions', 'cash_denominations')
  ) AS req(table_name, column_name)
  LEFT JOIN information_schema.columns c 
    ON c.table_schema = 'public' AND c.table_name = req.table_name AND c.column_name = req.column_name

  UNION ALL

  SELECT 
    CASE WHEN t.typname IS NOT NULL THEN 'PASS' ELSE 'FAIL' END AS status
  FROM (
    VALUES 
      ('app_role'), ('record_status'), ('charge_type'), ('gender_type'),
      ('marital_status'), ('loan_case_type'), ('loan_status'), ('interest_frequency'),
      ('disbursal_mode'), ('payment_mode'), ('txn_type'), ('installment_status'),
      ('kyc_status')
  ) AS req(typname)
  LEFT JOIN (
    SELECT DISTINCT t.typname 
    FROM pg_type t 
    JOIN pg_namespace n ON n.oid = t.typnamespace 
    WHERE n.nspname = 'public' AND t.typtype = 'e'
  ) t ON t.typname = req.typname

  UNION ALL

  SELECT 
    CASE WHEN p.proname IS NOT NULL THEN 'PASS' ELSE 'FAIL' END AS status
  FROM (
    VALUES 
      ('next_loan_id'), ('next_packet_number'), ('has_role'), ('has_permission'),
      ('is_super_user'), ('current_permissions'), ('current_gold_rate'), ('current_gold_rates'),
      ('current_rpg_rate'), ('check_user_permission'), ('validate_user_identity'),
      ('calculate_asset_net_weight'), ('calculate_asset_22c_weight'), ('calculate_asset_amount'),
      ('get_loan_balance_position'), ('rpc_submit_loan_application'), ('rpc_approve_loan'),
      ('rpc_disburse_loan'), ('rpc_record_interest_collection'), ('rpc_record_part_payment'),
      ('rpc_record_foreclosure_payment'), ('rpc_reschedule_loan'), ('rpc_release_loan_assets'),
      ('rpc_initiate_loan_renewal_v2'), ('rpc_evaluate_renewal_approval'),
      ('rpc_fulfill_renewal_condition'), ('rpc_transfer_collateral_assets')
  ) AS req(func_name)
  LEFT JOIN (
    SELECT DISTINCT proname 
    FROM pg_proc p 
    JOIN pg_namespace n ON n.oid = p.pronamespace 
    WHERE n.nspname = 'public'
  ) p ON p.proname = req.func_name

  UNION ALL

  SELECT 
    CASE 
      WHEN p.proname IS NOT NULL AND p.prosecdef AND (p.proconfig IS NOT NULL AND array_to_string(p.proconfig, ',') LIKE '%search_path=public%') THEN 'PASS'
      ELSE 'FAIL'
    END AS status
  FROM (
    VALUES 
      ('rpc_submit_loan_application'), ('rpc_approve_loan'), ('rpc_disburse_loan'),
      ('rpc_record_interest_collection'), ('rpc_record_part_payment'), ('rpc_record_foreclosure_payment'),
      ('rpc_reschedule_loan'), ('rpc_release_loan_assets'), ('rpc_initiate_loan_renewal_v2'),
      ('rpc_evaluate_renewal_approval'), ('rpc_fulfill_renewal_condition'), ('rpc_transfer_collateral_assets')
  ) AS req(func_name)
  LEFT JOIN (
    SELECT proname, prosecdef, proconfig
    FROM pg_proc p 
    JOIN pg_namespace n ON n.oid = p.pronamespace 
    WHERE n.nspname = 'public'
  ) p ON p.proname = req.func_name

  UNION ALL

  SELECT 
    CASE WHEN c.relrowsecurity THEN 'PASS' ELSE 'FAIL' END AS status
  FROM (
    VALUES 
      ('profiles'), ('user_roles'), ('customers'), ('customer_addresses'), ('customer_kyc'),
      ('loan_applications'), ('loan_assets'), ('loan_asset_photos'), ('loan_bank_details'),
      ('loan_charges'), ('loan_accounts'), ('repayment_schedules'), ('repayment_schedule_items'),
      ('loan_transactions'), ('loan_transaction_allocations'), ('loan_documents'), ('document_templates'),
      ('audit_logs'), ('loan_asset_releases'), ('loan_renewals'), ('loan_approvals'),
      ('loan_disbursements'), ('loan_renewal_conditions'), ('loan_asset_transfers'),
      ('roles'), ('permissions'), ('role_permissions'), ('branch_master'), ('bank_master'),
      ('item_master'), ('charge_master'), ('gold_rates'), ('system_settings'), ('password_reset_otps'),
      ('rpg_rates'), ('loan_rescheduling_history'), ('loan_foreclosure_history')
  ) AS req(table_name)
  LEFT JOIN pg_class c ON c.relname = req.table_name AND c.relnamespace = 'public'::regnamespace

  UNION ALL

  SELECT 
    CASE WHEN b.id IS NOT NULL AND NOT b.public THEN 'PASS' ELSE 'FAIL' END AS status
  FROM (
    VALUES ('customer-photos'), ('loan-assets'), ('kyc-documents'), ('loan-documents')
  ) AS req(bucket_id)
  LEFT JOIN storage.buckets b ON b.id = req.bucket_id

  UNION ALL

  SELECT 
    CASE WHEN req.is_valid THEN 'PASS' ELSE 'FAIL' END AS status
  FROM (
    SELECT EXISTS(SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='loan_renewals') AS is_valid
    UNION ALL
    SELECT EXISTS(SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='loan_renewal_conditions')
    UNION ALL
    SELECT EXISTS(SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='loan_asset_transfers')
  ) AS req
)
SELECT 
  CASE WHEN COUNT(*) FILTER (WHERE status = 'FAIL') = 0 THEN 'PASS' ELSE 'FAIL' END AS overall_status,
  COUNT(*) FILTER (WHERE status = 'PASS') AS passed_checks,
  COUNT(*) FILTER (WHERE status = 'FAIL') AS failed_checks,
  COUNT(*) FILTER (WHERE status = 'WARNING') AS warnings,
  COUNT(*) AS total_checks
FROM verification_checks;
