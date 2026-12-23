-- ============================================================================
-- Fuji Gold Loan Management System — Migration 20260910000005
-- Phase 7: Repayment Schedule Recalculation Engine
-- ============================================================================

-- PL/pgSQL Procedure: Multi-Version Repayment Schedule Recalculation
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
  -- Permission check
  IF NOT (public.has_permission(p_user_id, 'loan.disburse') OR public.has_permission(p_user_id, 'repayment.create') OR public.has_permission(p_user_id, 'loan.create')) THEN
    RAISE EXCEPTION 'You do not have permission to generate repayment schedules.';
  END IF;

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

  -- Get current max schedule version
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
    p_application_id, v_new_version, true, v_start_date, 30, p_user_id
  ) RETURNING id INTO v_schedule_id;

  -- Generate Installments
  v_monthly_interest := round((v_outstanding_principal * v_loan.roi) / 1200.0, 2);

  FOR v_i IN 1..v_loan.tenure_months LOOP
    v_due_date := (v_start_date + (v_i || ' months')::interval)::date;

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
  VALUES (p_user_id, 'schedule_regenerated', 'repayment_schedules', v_schedule_id::text, jsonb_build_object('version', v_new_version, 'outstanding_principal', v_outstanding_principal));

  RETURN jsonb_build_object('ok', true, 'scheduleId', v_schedule_id, 'version', v_new_version, 'outstandingPrincipal', v_outstanding_principal);
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_generate_repayment_schedule(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_generate_repayment_schedule(uuid, uuid) TO authenticated, service_role;
