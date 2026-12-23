-- ============================================================================
-- Fuji Gold Loan Management System — Migration 20260910000011
-- Phase 12: Loan Renewal Workflow Hardening
-- ============================================================================

-- 1. Hardened RLS Block Policies on loan_renewals Table
DROP POLICY IF EXISTS "renewals update block" ON public.loan_renewals;
DROP POLICY IF EXISTS "renewals delete block" ON public.loan_renewals;

CREATE POLICY "renewals update block"
  ON public.loan_renewals FOR UPDATE TO authenticated USING (false) WITH CHECK (false);

CREATE POLICY "renewals delete block"
  ON public.loan_renewals FOR DELETE TO authenticated USING (false);


-- 2. Server-Authoritative Loan Renewal Initiation RPC
CREATE OR REPLACE FUNCTION public.rpc_initiate_loan_renewal(
  p_old_application_id uuid,
  p_user_id uuid,
  p_new_tenure_months integer,
  p_new_roi numeric,
  p_reason text,
  p_reference text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_acting_user uuid;
  v_old_loan public.loan_applications%ROWTYPE;
  v_new_application_id uuid;
  v_new_loan_id text;
  v_new_packet_no text;
  v_new_tenure integer;
  v_new_roi numeric;
  v_clean_reason text;
  v_clean_ref text;
  v_bank public.loan_bank_details%ROWTYPE;
  v_asset public.loan_assets%ROWTYPE;
  v_idx integer := 1;
BEGIN
  -- Authenticated User Identity Check
  v_acting_user := public.validate_user_identity(p_user_id);

  -- RBAC Permission Check
  IF NOT (public.has_permission(v_acting_user, 'loan.create') OR public.has_permission(v_acting_user, 'loan.edit')) THEN
    RAISE EXCEPTION 'You do not have permission to initiate loan renewals.';
  END IF;

  -- Row Locking on Parent Old Loan Application
  SELECT * INTO v_old_loan FROM public.loan_applications WHERE id = p_old_application_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Original loan application not found.';
  END IF;

  -- Eligible Old Loan Status Guard
  IF v_old_loan.status NOT IN ('active', 'disbursed', 'partially_paid') THEN
    RAISE EXCEPTION 'Loan in status % is not eligible for renewal.', v_old_loan.status;
  END IF;

  -- Check for existing renewal relationship (Prevent Duplicate Renewals)
  IF EXISTS (
    SELECT 1 FROM public.loan_renewals
    WHERE old_loan_application_id = p_old_application_id
  ) THEN
    RAISE EXCEPTION 'Loan % has already been renewed.', v_old_loan.loan_id;
  END IF;

  v_clean_reason := nullif(trim(p_reason), '');
  v_clean_ref := nullif(trim(p_reference), '');

  v_new_tenure := coalesce(p_new_tenure_months, v_old_loan.tenure_months);
  v_new_roi := coalesce(p_new_roi, v_old_loan.roi);

  -- Generate DB-Safe Sequential Loan ID and Packet Number
  v_new_loan_id := public.next_loan_id();
  v_new_packet_no := public.next_packet_number();

  -- Prevent Self-Renewal Collision
  IF v_new_loan_id = v_old_loan.loan_id THEN
    RAISE EXCEPTION 'Generated new Loan ID cannot match original Loan ID.';
  END IF;

  -- Create Fresh Loan Application (Status: submitted for approval workflow)
  INSERT INTO public.loan_applications (
    loan_id, packet_number, customer_id, branch_id, case_type, status,
    loan_amount, tenure_months, roi, interest_frequency, disbursal_mode,
    total_gross_weight, total_stone_weight, total_net_weight, total_22c_weight,
    total_gold_value, ltv_percent, total_charges, net_disbursement,
    gold_rate_per_gram, sales_person_id, submitted_at, remarks
  ) VALUES (
    v_new_loan_id, v_new_packet_no, v_old_loan.customer_id, v_old_loan.branch_id, 'topup'::public.loan_case_type, 'submitted'::public.loan_status,
    v_old_loan.loan_amount, v_new_tenure, v_new_roi, v_old_loan.interest_frequency, v_old_loan.disbursal_mode,
    v_old_loan.total_gross_weight, v_old_loan.total_stone_weight, v_old_loan.total_net_weight, v_old_loan.total_22c_weight,
    v_old_loan.total_gold_value, v_old_loan.ltv_percent, v_old_loan.total_charges, v_old_loan.net_disbursement,
    v_old_loan.gold_rate_per_gram, v_acting_user, now(),
    coalesce(v_clean_reason, 'Renewal of Loan ' || v_old_loan.loan_id)
  ) RETURNING id INTO v_new_application_id;

  -- Clone Active Pledged Assets (excluding released assets) to New Loan
  v_idx := 1;
  FOR v_asset IN
    SELECT * FROM public.loan_assets
    WHERE loan_application_id = p_old_application_id AND status = 'pledged'
    ORDER BY sr_no
  LOOP
    INSERT INTO public.loan_assets (
      loan_application_id, sr_no, item_name, other_ornament_name, carat, quantity,
      rate_per_gram, gross_weight, stone_weight, net_weight, weight_22c, amount, status
    ) VALUES (
      v_new_application_id, v_idx, v_asset.item_name, v_asset.other_ornament_name, v_asset.carat, v_asset.quantity,
      v_asset.rate_per_gram, v_asset.gross_weight, v_asset.stone_weight, v_asset.net_weight, v_asset.weight_22c, v_asset.amount, 'pledged'
    );
    v_idx := v_idx + 1;
  END LOOP;

  -- Clone Bank Details to New Loan if recorded
  SELECT * INTO v_bank FROM public.loan_bank_details WHERE loan_application_id = p_old_application_id;
  IF FOUND THEN
    INSERT INTO public.loan_bank_details (
      loan_application_id, bank_id, bank_name, ifsc_code, branch_name, account_number, account_holder_name
    ) VALUES (
      v_new_application_id, v_bank.bank_id, v_bank.bank_name, v_bank.ifsc_code, v_bank.branch_name, v_bank.account_number, v_bank.account_holder_name
    );
  END IF;

  -- Record Permanent Renewal Lineage Relationship
  INSERT INTO public.loan_renewals (
    old_loan_application_id, new_loan_application_id, renewed_by, reason, reference
  ) VALUES (
    p_old_application_id, v_new_application_id, v_acting_user, v_clean_reason, v_clean_ref
  );

  -- Permanent Audit Log Entry
  INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, before_data, after_data)
  VALUES (
    v_acting_user, 'loan_renewal_initiated', 'loan_applications', v_new_application_id::text,
    jsonb_build_object('old_loan_id', v_old_loan.loan_id, 'old_application_id', p_old_application_id),
    jsonb_build_object('new_loan_id', v_new_loan_id, 'new_application_id', v_new_application_id, 'status', 'submitted')
  );

  RETURN jsonb_build_object(
    'ok', true,
    'message', 'Renewal initiated successfully. New Loan Application ' || v_new_loan_id || ' submitted for approval.',
    'newApplicationId', v_new_application_id,
    'newLoanId', v_new_loan_id,
    'oldLoanId', v_old_loan.loan_id,
    'status', 'submitted'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_initiate_loan_renewal(uuid, uuid, integer, numeric, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_initiate_loan_renewal(uuid, uuid, integer, numeric, text, text) TO authenticated, service_role;


-- 3. Update rpc_disburse_loan to Mark Old Loan as 'renewed' upon Disbursement
CREATE OR REPLACE FUNCTION public.rpc_disburse_loan(
  p_application_id uuid,
  p_disburser_id uuid,
  p_mode public.disbursal_mode,
  p_reference text,
  p_denominations jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_acting_user uuid;
  v_loan public.loan_applications%ROWTYPE;
  v_account_id uuid;
  v_schedule_id uuid;
  v_txn_id uuid;
  v_denom_sum numeric := 0;
  v_denom jsonb;
  v_monthly_interest numeric;
  v_due_date date;
  v_i integer;
  v_old_loan_id uuid;
BEGIN
  -- Authenticated User Identity Check
  v_acting_user := public.validate_user_identity(p_disburser_id);

  IF NOT public.has_permission(v_acting_user, 'loan.disburse') THEN
    RAISE EXCEPTION 'You do not have permission to disburse loans.';
  END IF;

  SELECT * INTO v_loan FROM public.loan_applications WHERE id = p_application_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Loan application not found.';
  END IF;

  IF v_loan.status NOT IN ('approved', 'pending_disbursal') THEN
    RAISE EXCEPTION 'Only approved loans can be disbursed.';
  END IF;

  -- Validate Cash Denomination vs Net Disbursement
  IF p_mode = 'cash' THEN
    IF p_denominations IS NULL OR jsonb_array_length(p_denominations) = 0 THEN
      RAISE EXCEPTION 'Cash denominations details are mandatory for cash disbursement.';
    END IF;
    FOR v_denom IN SELECT * FROM jsonb_array_elements(p_denominations) LOOP
      v_denom_sum := v_denom_sum + ((v_denom->>'denomination')::numeric * (v_denom->>'count')::numeric);
    END LOOP;
    IF v_denom_sum != v_loan.net_disbursement THEN
      RAISE EXCEPTION 'Cash denomination total (₹%) does not match net disbursement amount (₹%).', v_denom_sum, v_loan.net_disbursement;
    END IF;
  ELSE
    IF p_reference IS NULL OR trim(p_reference) = '' THEN
      RAISE EXCEPTION 'Transaction reference/UTR number is mandatory for non-cash disbursement.';
    END IF;
  END IF;

  -- Update New Loan Application Status to 'disbursed'
  UPDATE public.loan_applications SET
    status = 'disbursed',
    disbursed_at = now(),
    maturity_date = (current_date + (v_loan.tenure_months || ' months')::interval)::date,
    updated_at = now()
  WHERE id = p_application_id;

  -- Upsert Loan Account
  INSERT INTO public.loan_accounts (
    loan_application_id, loan_id, disbursed_amount, disbursement_date, maturity_date, emi_amount, status
  ) VALUES (
    p_application_id, v_loan.loan_id, v_loan.loan_amount, current_date,
    (current_date + (v_loan.tenure_months || ' months')::interval)::date,
    round((v_loan.loan_amount * v_loan.roi) / 1200.0, 2), 'active'
  ) ON CONFLICT (loan_application_id) DO UPDATE SET
    disbursed_amount = EXCLUDED.disbursed_amount,
    disbursement_date = EXCLUDED.disbursement_date,
    maturity_date = EXCLUDED.maturity_date,
    status = 'active',
    updated_at = now()
  RETURNING id INTO v_account_id;

  -- Create Repayment Schedule Header Version 1
  INSERT INTO public.repayment_schedules (
    loan_application_id, version, is_current, start_date, interval_days, generated_by
  ) VALUES (
    p_application_id, 1, true, current_date, 30, v_acting_user
  ) RETURNING id INTO v_schedule_id;

  -- Generate Installments (30-day intervals, Interest-only + Bullet Principal)
  v_monthly_interest := round((v_loan.loan_amount * v_loan.roi) / 1200.0, 2);
  FOR v_i IN 1..v_loan.tenure_months LOOP
    v_due_date := current_date + (30 * v_i);
    INSERT INTO public.repayment_schedule_items (
      schedule_id, installment_no, due_date, principal, interest, fees, total_due, closing_principal, status
    ) VALUES (
      v_schedule_id, v_i, v_due_date,
      CASE WHEN v_i = v_loan.tenure_months THEN v_loan.loan_amount ELSE 0 END,
      v_monthly_interest, 0,
      (CASE WHEN v_i = v_loan.tenure_months THEN v_loan.loan_amount ELSE 0 END) + v_monthly_interest,
      v_loan.loan_amount, 'pending'
    );
  END LOOP;

  -- Ledger Posting for New Loan Disbursement
  INSERT INTO public.loan_transactions (
    loan_application_id, txn_type, txn_date, amount, direction, payment_mode, reference, narration, cash_denominations, created_by
  ) VALUES (
    p_application_id, 'disbursement', current_date, v_loan.net_disbursement, 1,
    CASE WHEN p_mode = 'cash' THEN 'cash'::public.payment_mode ELSE 'bank_transfer'::public.payment_mode END,
    nullif(trim(p_reference),''), 'Loan Disbursement', coalesce(p_denominations, '[]'::jsonb), v_acting_user
  ) RETURNING id INTO v_txn_id;

  INSERT INTO public.loan_disbursements (
    loan_application_id, disbursed_amount, disbursal_mode, reference, cash_denominations, disbursed_by
  ) VALUES (
    p_application_id, v_loan.net_disbursement, p_mode, nullif(trim(p_reference),''), coalesce(p_denominations, '[]'::jsonb), v_acting_user
  );

  -- If this disbursement belongs to a renewed loan, update old loan status to 'renewed'
  SELECT old_loan_application_id INTO v_old_loan_id
  FROM public.loan_renewals
  WHERE new_loan_application_id = p_application_id;

  IF v_old_loan_id IS NOT NULL THEN
    UPDATE public.loan_applications SET status = 'renewed', updated_at = now() WHERE id = v_old_loan_id;
    UPDATE public.loan_accounts SET status = 'renewed', updated_at = now() WHERE loan_application_id = v_old_loan_id;
    
    INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, after_data)
    VALUES (v_acting_user, 'old_loan_renewed_on_disbursement', 'loan_applications', v_old_loan_id::text, jsonb_build_object('new_application_id', p_application_id));
  END IF;

  INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, after_data)
  VALUES (v_acting_user, 'loan_disbursed', 'loan_applications', p_application_id::text, jsonb_build_object('net_disbursement', v_loan.net_disbursement, 'mode', p_mode));

  RETURN jsonb_build_object('ok', true, 'message', v_loan.loan_id || ' disbursed successfully.');
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_disburse_loan(uuid, uuid, public.disbursal_mode, text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_disburse_loan(uuid, uuid, public.disbursal_mode, text, jsonb) TO authenticated, service_role;
