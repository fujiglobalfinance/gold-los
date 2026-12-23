-- ============================================================================
-- Fuji Gold Loan Management System — Migration 20260910000006
-- Phase 7.1: Repayment & Financial Integrity Hardening
-- ============================================================================

-- 1. State Machine Hardening: BEFORE UPDATE Trigger on loan_applications
CREATE OR REPLACE FUNCTION public.trg_enforce_loan_state_transition()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF OLD.status IS DISTINCT FROM NEW.status THEN
    IF NOT public.is_valid_loan_state_transition(OLD.status, NEW.status) THEN
      RAISE EXCEPTION 'Illegal loan state transition from % to %.', OLD.status, NEW.status;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS check_loan_state_transition ON public.loan_applications;
CREATE TRIGGER check_loan_state_transition
  BEFORE UPDATE ON public.loan_applications
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_enforce_loan_state_transition();


-- 2. Current Schedule Single-Active Partial Unique Index
CREATE UNIQUE INDEX IF NOT EXISTS one_current_schedule_per_loan
  ON public.repayment_schedules (loan_application_id)
  WHERE (is_current = true);


-- 3. Security Helper: User Identity Validation Function
CREATE OR REPLACE FUNCTION public.validate_user_identity(p_user_id uuid)
RETURNS uuid
LANGUAGE plpgsql
STABLE
SET search_path = public
AS $$
DECLARE
  v_session_user uuid;
BEGIN
  v_session_user := auth.uid();
  IF v_session_user IS NOT NULL AND v_session_user != '00000000-0000-0000-0000-000000000000'::uuid THEN
    IF p_user_id IS NOT NULL AND p_user_id != v_session_user THEN
      RAISE EXCEPTION 'User identity mismatch: authenticated session user % cannot execute operation as user %.', v_session_user, p_user_id;
    END IF;
    RETURN v_session_user;
  END IF;
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'User ID is mandatory for financial operations.';
  END IF;
  RETURN p_user_id;
END;
$$;

REVOKE ALL ON FUNCTION public.validate_user_identity(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.validate_user_identity(uuid) TO authenticated, service_role;


-- 4. Hardened Multi-Version Repayment Schedule Recalculation RPC
CREATE OR REPLACE FUNCTION public.rpc_generate_repayment_schedule(
  p_application_id uuid,
  p_user_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_acting_user uuid;
  v_loan public.loan_applications%ROWTYPE;
  v_max_version integer := 0;
  v_new_version integer := 1;
  v_schedule_id uuid;
  v_principal_repaid numeric := 0;
  v_outstanding_principal numeric;
  v_monthly_interest numeric;
  v_start_date date;
  v_due_date date;
  v_i integer;
BEGIN
  -- Authenticated User Identity Check
  v_acting_user := public.validate_user_identity(p_user_id);

  -- Permission Check
  IF NOT (public.has_permission(v_acting_user, 'loan.disburse') OR public.has_permission(v_acting_user, 'repayment.create') OR public.has_permission(v_acting_user, 'loan.create')) THEN
    RAISE EXCEPTION 'You do not have permission to generate repayment schedules.';
  END IF;

  -- Row Locking on Parent Loan Application
  SELECT * INTO v_loan FROM public.loan_applications WHERE id = p_application_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Loan application not found.';
  END IF;

  -- Calculate total principal repaid from transaction allocations
  SELECT coalesce(SUM(lta.principal), 0) INTO v_principal_repaid
  FROM public.loan_transactions lt
  JOIN public.loan_transaction_allocations lta ON lta.transaction_id = lt.id
  WHERE lt.loan_application_id = p_application_id;

  v_outstanding_principal := GREATEST(0, round(v_loan.loan_amount - v_principal_repaid, 2));

  -- Get current max schedule version with explicit query
  SELECT coalesce(MAX(version), 0) INTO v_max_version
  FROM public.repayment_schedules
  WHERE loan_application_id = p_application_id;

  v_new_version := v_max_version + 1;

  -- Retire previous current schedules
  UPDATE public.repayment_schedules
  SET is_current = false
  WHERE loan_application_id = p_application_id AND is_current = true;

  v_start_date := coalesce(v_loan.disbursed_at::date, current_date);

  -- Insert new versioned schedule header
  INSERT INTO public.repayment_schedules (
    loan_application_id, version, is_current, start_date, interval_days, generated_by
  ) VALUES (
    p_application_id, v_new_version, true, v_start_date, 30, v_acting_user
  ) RETURNING id INTO v_schedule_id;

  -- Generate Installments (30-day intervals)
  v_monthly_interest := round((v_outstanding_principal * v_loan.roi) / 1200.0, 2);

  FOR v_i IN 1..v_loan.tenure_months LOOP
    v_due_date := v_start_date + (30 * v_i);

    INSERT INTO public.repayment_schedule_items (
      schedule_id, installment_no, due_date, principal, interest, fees, total_due, closing_principal, status
    ) VALUES (
      v_schedule_id, v_i, v_due_date,
      CASE WHEN v_i = v_loan.tenure_months THEN v_outstanding_principal ELSE 0 END,
      v_monthly_interest, 0,
      (CASE WHEN v_i = v_loan.tenure_months THEN v_outstanding_principal ELSE 0 END) + v_monthly_interest,
      v_outstanding_principal, 'pending'
    );
  END LOOP;

  INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, after_data)
  VALUES (v_acting_user, 'schedule_regenerated', 'repayment_schedules', v_schedule_id::text, jsonb_build_object('version', v_new_version, 'outstanding_principal', v_outstanding_principal));

  RETURN jsonb_build_object('ok', true, 'scheduleId', v_schedule_id, 'version', v_new_version, 'outstandingPrincipal', v_outstanding_principal);
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_generate_repayment_schedule(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_generate_repayment_schedule(uuid, uuid) TO authenticated, service_role;


-- 5. Harden Part Payment RPC to also trigger schedule regeneration
CREATE OR REPLACE FUNCTION public.rpc_record_part_payment(
  p_application_id uuid,
  p_user_id uuid,
  p_principal_amount numeric,
  p_mode public.payment_mode,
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
  v_txn_id uuid;
  v_denom_sum numeric := 0;
  v_denom jsonb;
  v_sched_res jsonb;
BEGIN
  -- Authenticated User Identity Check
  v_acting_user := public.validate_user_identity(p_user_id);

  IF NOT public.has_permission(v_acting_user, 'repayment.create') THEN
    RAISE EXCEPTION 'You do not have permission to record part payments.';
  END IF;

  SELECT * INTO v_loan FROM public.loan_applications WHERE id = p_application_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Loan application not found.';
  END IF;

  IF p_principal_amount <= 0 THEN
    RAISE EXCEPTION 'Part payment amount must be positive.';
  END IF;

  IF p_mode = 'cash' THEN
    IF p_denominations IS NULL OR jsonb_array_length(p_denominations) = 0 THEN
      RAISE EXCEPTION 'Cash denominations are required for cash part payment.';
    END IF;
    FOR v_denom IN SELECT * FROM jsonb_array_elements(p_denominations) LOOP
      v_denom_sum := v_denom_sum + ((v_denom->>'denomination')::numeric * (v_denom->>'count')::numeric);
    END LOOP;
    IF v_denom_sum != p_principal_amount THEN
      RAISE EXCEPTION 'Cash denomination total (₹%) does not match part payment amount (₹%).', v_denom_sum, p_principal_amount;
    END IF;
  ELSE
    IF p_reference IS NULL OR trim(p_reference) = '' THEN
      RAISE EXCEPTION 'Reference/UTR number is required for bank transfer part payment.';
    END IF;
  END IF;

  -- Post Ledger Entry
  INSERT INTO public.loan_transactions (
    loan_application_id, txn_type, txn_date, amount, direction, payment_mode, reference, narration, cash_denominations, created_by
  ) VALUES (
    p_application_id, 'prepayment', current_date, p_principal_amount, -1, p_mode,
    nullif(trim(p_reference),''), 'Part Payment Principal Reduction', coalesce(p_denominations, '[]'::jsonb), v_acting_user
  ) RETURNING id INTO v_txn_id;

  -- Post Allocation (100% Principal split)
  INSERT INTO public.loan_transaction_allocations (transaction_id, principal, interest, fees, penalty)
  VALUES (v_txn_id, p_principal_amount, 0, 0, 0);

  -- Update loan application status to partially_paid if active
  IF v_loan.status = 'active' THEN
    UPDATE public.loan_applications SET status = 'partially_paid', updated_at = now() WHERE id = p_application_id;
  END IF;

  INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, after_data)
  VALUES (v_acting_user, 'part_payment_recorded', 'loan_transactions', v_txn_id::text, jsonb_build_object('principal_repaid', p_principal_amount));

  -- Automatically regenerate repayment schedule for updated outstanding principal
  v_sched_res := public.rpc_generate_repayment_schedule(p_application_id, v_acting_user);

  RETURN jsonb_build_object(
    'ok', true,
    'message', 'Part payment of ₹' || p_principal_amount || ' applied to principal successfully.',
    'newScheduleVersion', v_sched_res->'version',
    'outstandingPrincipal', v_sched_res->'outstandingPrincipal'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_record_part_payment(uuid, uuid, numeric, public.payment_mode, text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_record_part_payment(uuid, uuid, numeric, public.payment_mode, text, jsonb) TO authenticated, service_role;
