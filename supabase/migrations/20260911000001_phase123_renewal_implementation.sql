-- ============================================================================
-- Fuji Gold Loan Management System — Migration 20260911000001
-- Phase 12.3: Loan Renewal Workflow Implementation
-- ============================================================================

-- 1. Schema Extensions for Loan Renewals Table
ALTER TABLE public.loan_renewals
  ADD COLUMN IF NOT EXISTS renewal_type text NOT NULL DEFAULT 'renewal_against_existing_collateral',
  ADD COLUMN IF NOT EXISTS npa_approval_required boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS credit_decision text NULL,
  ADD COLUMN IF NOT EXISTS credit_decision_by uuid REFERENCES auth.users(id),
  ADD COLUMN IF NOT EXISTS credit_decision_at timestamptz NULL,
  ADD COLUMN IF NOT EXISTS rejection_remarks text NULL;

ALTER TABLE public.loan_renewals
  ADD CONSTRAINT check_renewal_type CHECK (renewal_type IN ('additional_loan', 'renewal_against_existing_collateral')),
  ADD CONSTRAINT check_credit_decision CHECK (credit_decision IS NULL OR credit_decision IN ('accepted', 'rejected', 'conditional_accept'));


-- 2. Loan Renewal Conditions Table
CREATE TABLE IF NOT EXISTS public.loan_renewal_conditions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  renewal_id uuid NOT NULL REFERENCES public.loan_renewals(id) ON DELETE CASCADE,
  new_application_id uuid NOT NULL REFERENCES public.loan_applications(id) ON DELETE CASCADE,
  old_application_id uuid NOT NULL REFERENCES public.loan_applications(id) ON DELETE CASCADE,
  condition_text text NOT NULL,
  previous_due_amount numeric NOT NULL CHECK (previous_due_amount >= 0),
  due_date date NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'fulfilled', 'expired')),
  approved_by uuid NOT NULL REFERENCES auth.users(id),
  fulfilled_by uuid NULL REFERENCES auth.users(id),
  fulfilled_at timestamptz NULL,
  payment_txn_id uuid NULL REFERENCES public.loan_transactions(id),
  remarks text NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS loan_renewal_conditions_new_app_idx ON public.loan_renewal_conditions(new_application_id);
CREATE INDEX IF NOT EXISTS loan_renewal_conditions_old_app_idx ON public.loan_renewal_conditions(old_application_id);

GRANT SELECT, INSERT, UPDATE ON public.loan_renewal_conditions TO authenticated;
GRANT ALL ON public.loan_renewal_conditions TO service_role;
ALTER TABLE public.loan_renewal_conditions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "read renewal conditions" ON public.loan_renewal_conditions;
CREATE POLICY "read renewal conditions" ON public.loan_renewal_conditions FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "renewal conditions update block" ON public.loan_renewal_conditions;
CREATE POLICY "renewal conditions update block" ON public.loan_renewal_conditions FOR UPDATE TO authenticated USING (false) WITH CHECK (false);

DROP POLICY IF EXISTS "renewal conditions delete block" ON public.loan_renewal_conditions;
CREATE POLICY "renewal conditions delete block" ON public.loan_renewal_conditions FOR DELETE TO authenticated USING (false);


-- 3. Loan Asset Transfers Table (Immutable Collateral Lineage)
CREATE TABLE IF NOT EXISTS public.loan_asset_transfers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_application_id uuid NOT NULL REFERENCES public.loan_applications(id),
  destination_application_id uuid NOT NULL REFERENCES public.loan_applications(id),
  source_asset_id uuid NOT NULL REFERENCES public.loan_assets(id),
  destination_asset_id uuid NOT NULL REFERENCES public.loan_assets(id),
  transferred_by uuid NOT NULL REFERENCES auth.users(id),
  transfer_reason text NOT NULL DEFAULT 'RENEWAL_TRANSFER',
  old_asset_status text NOT NULL DEFAULT 'transferred_to_renewal',
  new_asset_status text NOT NULL DEFAULT 'pledged',
  valuation_snapshot jsonb NOT NULL,
  asset_details_snapshot jsonb NOT NULL,
  transferred_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS loan_asset_transfers_src_idx ON public.loan_asset_transfers(source_application_id);
CREATE INDEX IF NOT EXISTS loan_asset_transfers_dst_idx ON public.loan_asset_transfers(destination_application_id);
CREATE UNIQUE INDEX IF NOT EXISTS loan_asset_transfers_src_asset_idx ON public.loan_asset_transfers(source_asset_id);

GRANT SELECT ON public.loan_asset_transfers TO authenticated;
GRANT ALL ON public.loan_asset_transfers TO service_role;
ALTER TABLE public.loan_asset_transfers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "read asset transfers" ON public.loan_asset_transfers;
CREATE POLICY "read asset transfers" ON public.loan_asset_transfers FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "asset transfers insert block" ON public.loan_asset_transfers;
CREATE POLICY "asset transfers insert block" ON public.loan_asset_transfers FOR INSERT TO authenticated WITH CHECK (false);

DROP POLICY IF EXISTS "asset transfers update block" ON public.loan_asset_transfers;
CREATE POLICY "asset transfers update block" ON public.loan_asset_transfers FOR UPDATE TO authenticated USING (false) WITH CHECK (false);

DROP POLICY IF EXISTS "asset transfers delete block" ON public.loan_asset_transfers;
CREATE POLICY "asset transfers delete block" ON public.loan_asset_transfers FOR DELETE TO authenticated USING (false);


-- 4. Server-Authoritative Loan Renewal Initiation RPC (v2)
-- Note: Does NOT transfer collateral during initiation!
CREATE OR REPLACE FUNCTION public.rpc_initiate_loan_renewal_v2(
  p_old_application_id uuid,
  p_user_id uuid,
  p_renewal_type text,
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
  v_renewal_type text;
  v_bank public.loan_bank_details%ROWTYPE;
  v_asset public.loan_assets%ROWTYPE;
  v_renewal_charge_rate numeric := 0.0025; -- 0.25% default renewal rate
  v_renewal_charge_amount numeric := 0;
  v_gst_amount numeric := 0;
  v_total_charges numeric := 0;
  v_net_disbursement numeric := 0;
  v_npa_required boolean := false;
  v_old_loan_rec RECORD;
  v_old_pos jsonb;
  v_interest_due numeric := 0;
BEGIN
  -- Authenticated User Identity Check
  v_acting_user := public.validate_user_identity(p_user_id);

  -- RBAC Permission Check
  IF NOT (public.has_permission(v_acting_user, 'loan.create') OR public.has_permission(v_acting_user, 'loan.edit')) THEN
    RAISE EXCEPTION 'You do not have permission to initiate loan renewals.';
  END IF;

  v_renewal_type := coalesce(nullif(trim(p_renewal_type), ''), 'renewal_against_existing_collateral');
  IF v_renewal_type NOT IN ('additional_loan', 'renewal_against_existing_collateral') THEN
    RAISE EXCEPTION 'Invalid renewal type: %', v_renewal_type;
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

  -- Prevent duplicate active renewal initiation for same source loan
  IF v_renewal_type = 'renewal_against_existing_collateral' AND EXISTS (
    SELECT 1 FROM public.loan_renewals r
    JOIN public.loan_applications a ON a.id = r.new_loan_application_id
    WHERE r.old_loan_application_id = p_old_application_id
      AND a.status NOT IN ('rejected', 'cancelled')
  ) THEN
    RAISE EXCEPTION 'An active renewal process already exists for Loan %.', v_old_loan.loan_id;
  END IF;

  v_clean_reason := nullif(trim(p_reason), '');
  v_clean_ref := nullif(trim(p_reference), '');

  v_new_tenure := coalesce(p_new_tenure_months, v_old_loan.tenure_months);
  v_new_roi := coalesce(p_new_roi, v_old_loan.roi);

  -- Read configured Renewal Charge rate from charge_master if present
  SELECT coalesce(value_numeric, 0.25) / 100.0 INTO v_renewal_charge_rate
  FROM public.charge_master
  WHERE name ILIKE '%renewal%' AND is_active = true
  LIMIT 1;

  IF v_renewal_type = 'renewal_against_existing_collateral' THEN
    -- Renewal Charge applies; Processing Fee is ₹0
    v_renewal_charge_amount := round(v_old_loan.loan_amount * v_renewal_charge_rate, 2);
    v_gst_amount := round(v_renewal_charge_amount * 0.18, 2);
    v_total_charges := v_renewal_charge_amount + v_gst_amount;
    v_net_disbursement := v_old_loan.loan_amount - v_total_charges;
  ELSE
    -- Additional Loan: Standard charges apply
    v_total_charges := v_old_loan.total_charges;
    v_net_disbursement := v_old_loan.net_disbursement;
  END IF;

  -- Evaluate NPA + Previous Due Approval Requirement across customer's loans
  FOR v_old_loan_rec IN
    SELECT id, status FROM public.loan_applications
    WHERE customer_id = v_old_loan.customer_id AND status IN ('active', 'disbursed', 'partially_paid')
  LOOP
    v_old_pos := public.get_loan_balance_position(v_old_loan_rec.id);
    v_interest_due := coalesce((v_old_pos->>'interestAccrued')::numeric, 0) + coalesce((v_old_pos->>'interestOutstanding')::numeric, 0);
    -- Check if NPA or has overdue interest
    IF v_old_loan_rec.status = 'npa' OR (v_interest_due > 0 AND v_old_loan_rec.status IN ('partially_paid', 'active')) THEN
      v_npa_required := true;
    END IF;
  END LOOP;

  -- Generate DB-Safe Sequential Loan ID and Packet Number
  v_new_loan_id := public.next_loan_id();
  v_new_packet_no := public.next_packet_number();

  -- Create Fresh Loan Application (Status: submitted)
  INSERT INTO public.loan_applications (
    loan_id, packet_number, customer_id, branch_id, case_type, status,
    loan_amount, tenure_months, roi, interest_frequency, disbursal_mode,
    total_gross_weight, total_stone_weight, total_net_weight, total_22c_weight,
    total_gold_value, ltv_percent, total_charges, net_disbursement,
    gold_rate_per_gram, sales_person_id, submitted_at, remarks
  ) VALUES (
    v_new_loan_id, v_new_packet_no, v_old_loan.customer_id, v_old_loan.branch_id,
    CASE WHEN v_renewal_type = 'renewal_against_existing_collateral' THEN 'topup'::public.loan_case_type ELSE 'new'::public.loan_case_type END,
    'submitted'::public.loan_status,
    v_old_loan.loan_amount, v_new_tenure, v_new_roi, v_old_loan.interest_frequency, v_old_loan.disbursal_mode,
    v_old_loan.total_gross_weight, v_old_loan.total_stone_weight, v_old_loan.total_net_weight, v_old_loan.total_22c_weight,
    v_old_loan.total_gold_value, v_old_loan.ltv_percent, v_total_charges, v_net_disbursement,
    v_old_loan.gold_rate_per_gram, v_acting_user, now(),
    coalesce(v_clean_reason, 'Renewal Application ' || v_new_loan_id || ' (' || v_renewal_type || ')')
  ) RETURNING id INTO v_new_application_id;

  -- Clone Bank Details
  SELECT * INTO v_bank FROM public.loan_bank_details WHERE loan_application_id = p_old_application_id;
  IF FOUND THEN
    INSERT INTO public.loan_bank_details (
      loan_application_id, bank_id, bank_name, ifsc_code, branch_name, account_number, account_holder_name
    ) VALUES (
      v_new_application_id, v_bank.bank_id, v_bank.bank_name, v_bank.ifsc_code, v_bank.branch_name, v_bank.account_number, v_bank.account_holder_name
    );
  END IF;

  -- Record Renewal Lineage (Note: Collateral is NOT transferred yet!)
  INSERT INTO public.loan_renewals (
    old_loan_application_id, new_loan_application_id, renewed_by, reason, reference,
    renewal_type, npa_approval_required
  ) VALUES (
    p_old_application_id, v_new_application_id, v_acting_user, v_clean_reason, v_clean_ref,
    v_renewal_type, v_npa_required
  );

  -- Record Persisted Renewal Charges
  IF v_renewal_type = 'renewal_against_existing_collateral' THEN
    INSERT INTO public.loan_charges (
      loan_application_id, charge_type, amount, gst_amount, total_amount, created_by
    ) VALUES (
      v_new_application_id, 'Renewal Charges', v_renewal_charge_amount, v_gst_amount, v_total_charges, v_acting_user
    );
  END IF;

  -- Audit Log Entry
  INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, before_data, after_data)
  VALUES (
    v_acting_user, 'loan_renewal_initiated_v2', 'loan_applications', v_new_application_id::text,
    jsonb_build_object('old_loan_id', v_old_loan.loan_id, 'old_application_id', p_old_application_id, 'renewal_type', v_renewal_type),
    jsonb_build_object('new_loan_id', v_new_loan_id, 'new_application_id', v_new_application_id, 'status', 'submitted', 'npa_approval_required', v_npa_required)
  );

  RETURN jsonb_build_object(
    'ok', true,
    'message', 'Renewal application ' || v_new_loan_id || ' initiated successfully.',
    'newApplicationId', v_new_application_id,
    'newLoanId', v_new_loan_id,
    'oldLoanId', v_old_loan.loan_id,
    'renewalType', v_renewal_type,
    'npaApprovalRequired', v_npa_required,
    'status', 'submitted'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_initiate_loan_renewal_v2(uuid, uuid, text, integer, numeric, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_initiate_loan_renewal_v2(uuid, uuid, text, integer, numeric, text, text) TO authenticated, service_role;


-- 5. Server-Authoritative Credit Manager Renewal Approval RPC
CREATE OR REPLACE FUNCTION public.rpc_evaluate_renewal_approval(
  p_new_application_id uuid,
  p_approver_id uuid,
  p_decision text, -- 'accepted', 'rejected', 'conditional_accept'
  p_condition_text text,
  p_due_date date,
  p_remarks text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_acting_user uuid;
  v_renewal public.loan_renewals%ROWTYPE;
  v_new_loan public.loan_applications%ROWTYPE;
  v_old_pos jsonb;
  v_due_amount numeric := 0;
  v_decision text;
  v_cond_id uuid;
BEGIN
  -- Authenticated User Identity Check
  v_acting_user := public.validate_user_identity(p_approver_id);

  -- RBAC Permission Check
  IF NOT public.has_permission(v_acting_user, 'loan.approve') THEN
    RAISE EXCEPTION 'You do not have permission to evaluate credit approval.';
  END IF;

  v_decision := lower(trim(p_decision));
  IF v_decision NOT IN ('accepted', 'rejected', 'conditional_accept') THEN
    RAISE EXCEPTION 'Invalid approval decision: %', p_decision;
  END IF;

  SELECT * INTO v_renewal FROM public.loan_renewals WHERE new_loan_application_id = p_new_application_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Renewal record not found for application %', p_new_application_id;
  END IF;

  SELECT * INTO v_new_loan FROM public.loan_applications WHERE id = p_new_application_id FOR UPDATE;
  IF v_new_loan.status NOT IN ('submitted', 'under_review') THEN
    RAISE EXCEPTION 'Loan in status % cannot be approved/rejected.', v_new_loan.status;
  END IF;

  IF v_decision = 'rejected' THEN
    IF p_remarks IS NULL OR trim(p_remarks) = '' THEN
      RAISE EXCEPTION 'Rejection remarks are mandatory when rejecting a renewal.';
    END IF;

    UPDATE public.loan_applications SET status = 'rejected', updated_at = now() WHERE id = p_new_application_id;
    UPDATE public.loan_renewals SET
      credit_decision = 'rejected', credit_decision_by = v_acting_user, credit_decision_at = now(), rejection_remarks = trim(p_remarks)
    WHERE id = v_renewal.id;

    INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, after_data)
    VALUES (v_acting_user, 'renewal_rejected', 'loan_applications', p_new_application_id::text, jsonb_build_object('remarks', p_remarks));

    RETURN jsonb_build_object('ok', true, 'status', 'rejected', 'message', 'Renewal application rejected.');
  
  ELSIF v_decision = 'accepted' THEN
    UPDATE public.loan_applications SET status = 'approved', updated_at = now() WHERE id = p_new_application_id;
    UPDATE public.loan_renewals SET
      credit_decision = 'accepted', credit_decision_by = v_acting_user, credit_decision_at = now()
    WHERE id = v_renewal.id;

    INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, after_data)
    VALUES (v_acting_user, 'renewal_accepted', 'loan_applications', p_new_application_id::text, jsonb_build_object('decision', 'accepted'));

    RETURN jsonb_build_object('ok', true, 'status', 'approved', 'message', 'Renewal application accepted and approved.');

  ELSIF v_decision = 'conditional_accept' THEN
    IF p_condition_text IS NULL OR trim(p_condition_text) = '' THEN
      RAISE EXCEPTION 'Condition text is mandatory for conditional acceptance.';
    END IF;
    IF p_due_date IS NULL OR p_due_date < current_date THEN
      RAISE EXCEPTION 'Valid future due date is mandatory for conditional acceptance.';
    END IF;

    -- Derive server-authoritative previous due amount from old loan ledger position
    v_old_pos := public.get_loan_balance_position(v_renewal.old_loan_application_id);
    v_due_amount := coalesce((v_old_pos->>'interestAccrued')::numeric, 0) + coalesce((v_old_pos->>'interestOutstanding')::numeric, 0);

    INSERT INTO public.loan_renewal_conditions (
      renewal_id, new_application_id, old_application_id, condition_text, previous_due_amount, due_date, status, approved_by, remarks
    ) VALUES (
      v_renewal.id, p_new_application_id, v_renewal.old_loan_application_id, trim(p_condition_text), v_due_amount, p_due_date, 'pending', v_acting_user, trim(p_remarks)
    ) RETURNING id INTO v_cond_id;

    UPDATE public.loan_applications SET status = 'pending_condition'::public.loan_status, updated_at = now() WHERE id = p_new_application_id;
    UPDATE public.loan_renewals SET
      credit_decision = 'conditional_accept', credit_decision_by = v_acting_user, credit_decision_at = now()
    WHERE id = v_renewal.id;

    INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, after_data)
    VALUES (v_acting_user, 'renewal_conditionally_accepted', 'loan_applications', p_new_application_id::text,
      jsonb_build_object('condition_id', v_cond_id, 'previous_due_amount', v_due_amount, 'due_date', p_due_date));

    RETURN jsonb_build_object(
      'ok', true,
      'status', 'pending_condition',
      'conditionId', v_cond_id,
      'previousDueAmount', v_due_amount,
      'message', 'Renewal conditionally accepted. Pending customer payment of ₹' || v_due_amount || '.'
    );
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_evaluate_renewal_approval(uuid, uuid, text, text, date, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_evaluate_renewal_approval(uuid, uuid, text, text, date, text) TO authenticated, service_role;


-- 6. Server-Authoritative Renewal Condition Fulfillment RPC
CREATE OR REPLACE FUNCTION public.rpc_fulfill_renewal_condition(
  p_condition_id uuid,
  p_user_id uuid,
  p_payment_txn_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_acting_user uuid;
  v_cond public.loan_renewal_conditions%ROWTYPE;
  v_txn public.loan_transactions%ROWTYPE;
  v_old_pos jsonb;
  v_remaining_interest numeric := 0;
BEGIN
  v_acting_user := public.validate_user_identity(p_user_id);

  SELECT * INTO v_cond FROM public.loan_renewal_conditions WHERE id = p_condition_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Renewal condition record not found.';
  END IF;

  IF v_cond.status = 'fulfilled' THEN
    RETURN jsonb_build_object('ok', true, 'message', 'Condition already fulfilled.');
  END IF;

  -- Validate Payment Transaction against Old Loan
  SELECT * INTO v_txn FROM public.loan_transactions WHERE id = p_payment_txn_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Payment transaction record not found.';
  END IF;

  IF v_txn.loan_application_id != v_cond.old_application_id THEN
    RAISE EXCEPTION 'Payment transaction % belongs to a different loan.', p_payment_txn_id;
  END IF;

  -- Verify Old Loan Interest Balance Position
  v_old_pos := public.get_loan_balance_position(v_cond.old_application_id);
  v_remaining_interest := coalesce((v_old_pos->>'interestAccrued')::numeric, 0) + coalesce((v_old_pos->>'interestOutstanding')::numeric, 0);

  IF v_remaining_interest > 0 THEN
    RAISE EXCEPTION 'Old loan interest due (₹%) is not fully cleared. Condition cannot be fulfilled.', v_remaining_interest;
  END IF;

  -- Update Condition Record
  UPDATE public.loan_renewal_conditions SET
    status = 'fulfilled', fulfilled_by = v_acting_user, fulfilled_at = now(), payment_txn_id = p_payment_txn_id, updated_at = now()
  WHERE id = p_condition_id;

  -- Transition New Loan Application Status to 'approved'
  UPDATE public.loan_applications SET status = 'approved', updated_at = now() WHERE id = v_cond.new_application_id;

  INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, after_data)
  VALUES (v_acting_user, 'renewal_condition_fulfilled', 'loan_applications', v_cond.new_application_id::text,
    jsonb_build_object('condition_id', p_condition_id, 'payment_txn_id', p_payment_txn_id));

  RETURN jsonb_build_object('ok', true, 'status', 'approved', 'message', 'Renewal condition fulfilled. Application updated to approved.');
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_fulfill_renewal_condition(uuid, uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_fulfill_renewal_condition(uuid, uuid, uuid) TO authenticated, service_role;


-- 7. Atomic Collateral Transfer RPC (BEGIN ... COMMIT)
-- Executes ONLY after approval & condition fulfillment!
CREATE OR REPLACE FUNCTION public.rpc_transfer_collateral_assets(
  p_new_application_id uuid,
  p_user_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_acting_user uuid;
  v_renewal public.loan_renewals%ROWTYPE;
  v_new_loan public.loan_applications%ROWTYPE;
  v_src_asset public.loan_assets%ROWTYPE;
  v_new_asset_id uuid;
  v_transferred_count integer := 0;
  v_idx integer := 1;
BEGIN
  v_acting_user := public.validate_user_identity(p_user_id);

  SELECT * INTO v_renewal FROM public.loan_renewals WHERE new_loan_application_id = p_new_application_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Renewal lineage record not found for application %', p_new_application_id;
  END IF;

  IF v_renewal.renewal_type != 'renewal_against_existing_collateral' THEN
    RETURN jsonb_build_object('ok', true, 'message', 'No collateral transfer required for additional loan.', 'transferredCount', 0);
  END IF;

  SELECT * INTO v_new_loan FROM public.loan_applications WHERE id = p_new_application_id FOR UPDATE;
  IF v_new_loan.status NOT IN ('approved', 'pending_disbursal', 'disbursed') THEN
    RAISE EXCEPTION 'Collateral transfer requires approved/pending_disbursal loan status. Current status: %', v_new_loan.status;
  END IF;

  -- Lock Source Assets FOR UPDATE and Transfer Atomically
  FOR v_src_asset IN
    SELECT * FROM public.loan_assets
    WHERE loan_application_id = v_renewal.old_loan_application_id AND status = 'pledged'
    ORDER BY sr_no
    FOR UPDATE
  LOOP
    -- Create Destination Asset Row for New Loan with Historical Valuation Snapshot
    INSERT INTO public.loan_assets (
      loan_application_id, sr_no, item_name, other_ornament_name, carat, quantity,
      rate_per_gram, gross_weight, stone_weight, net_weight, weight_22c, amount, status
    ) VALUES (
      p_new_application_id, v_idx, v_src_asset.item_name, v_src_asset.other_ornament_name, v_src_asset.carat, v_src_asset.quantity,
      v_src_asset.rate_per_gram, v_src_asset.gross_weight, v_src_asset.stone_weight, v_src_asset.net_weight, v_src_asset.weight_22c, v_src_asset.amount, 'pledged'
    ) RETURNING id INTO v_new_asset_id;

    -- Update Source Asset Status to 'transferred_to_renewal'
    UPDATE public.loan_assets SET status = 'transferred_to_renewal', updated_at = now() WHERE id = v_src_asset.id;

    -- Record Immutable Transfer Lineage Entry
    INSERT INTO public.loan_asset_transfers (
      source_application_id, destination_application_id, source_asset_id, destination_asset_id,
      transferred_by, transfer_reason, old_asset_status, new_asset_status, valuation_snapshot, asset_details_snapshot
    ) VALUES (
      v_renewal.old_loan_application_id, p_new_application_id, v_src_asset.id, v_new_asset_id,
      v_acting_user, 'RENEWAL_TRANSFER', 'transferred_to_renewal', 'pledged',
      jsonb_build_object('rate_per_gram', v_src_asset.rate_per_gram, 'amount', v_src_asset.amount, 'weight_22c', v_src_asset.weight_22c),
      jsonb_build_object('item_name', v_src_asset.item_name, 'gross_weight', v_src_asset.gross_weight, 'carat', v_src_asset.carat)
    );

    v_transferred_count := v_transferred_count + 1;
    v_idx := v_idx + 1;
  END LOOP;

  IF v_transferred_count = 0 THEN
    RAISE EXCEPTION 'No active pledged assets available for transfer on old loan.';
  END IF;

  INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, after_data)
  VALUES (v_acting_user, 'collateral_transferred', 'loan_applications', p_new_application_id::text,
    jsonb_build_object('transferred_count', v_transferred_count, 'old_application_id', v_renewal.old_loan_application_id));

  RETURN jsonb_build_object('ok', true, 'transferredCount', v_transferred_count, 'message', v_transferred_count || ' collateral asset(s) transferred successfully.');
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_transfer_collateral_assets(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_transfer_collateral_assets(uuid, uuid) TO authenticated, service_role;


-- 8. Updated rpc_disburse_loan to ensure Collateral Transfer is executed before disbursement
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
  v_renewal public.loan_renewals%ROWTYPE;
  v_cond public.loan_renewal_conditions%ROWTYPE;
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
    RAISE EXCEPTION 'Only approved loans can be disbursed. Current status: %', v_loan.status;
  END IF;

  -- Disbursement Guard: Check pending renewal conditions
  SELECT * INTO v_cond FROM public.loan_renewal_conditions WHERE new_application_id = p_application_id AND status = 'pending';
  IF FOUND THEN
    RAISE EXCEPTION 'Disbursement blocked: Renewal condition % is pending customer interest payment.', v_cond.condition_text;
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

  -- Execute Collateral Transfer if renewal against existing collateral
  SELECT * INTO v_renewal FROM public.loan_renewals WHERE new_loan_application_id = p_application_id;
  IF FOUND AND v_renewal.renewal_type = 'renewal_against_existing_collateral' THEN
    PERFORM public.rpc_transfer_collateral_assets(p_application_id, v_acting_user);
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

  INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, after_data)
  VALUES (v_acting_user, 'loan_disbursed', 'loan_applications', p_application_id::text, jsonb_build_object('net_disbursement', v_loan.net_disbursement, 'mode', p_mode));

  RETURN jsonb_build_object('ok', true, 'message', v_loan.loan_id || ' disbursed successfully.');
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_disburse_loan(uuid, uuid, public.disbursal_mode, text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_disburse_loan(uuid, uuid, public.disbursal_mode, text, jsonb) TO authenticated, service_role;
