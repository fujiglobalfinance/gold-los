-- ============================================================================
-- Fuji Gold Loan Management System — Migration 20260910000008
-- Phase 9: Loan Rescheduling & Repayment Plan Change Hardening
-- ============================================================================

-- 1. Create Rescheduling Audit History Table
CREATE TABLE IF NOT EXISTS public.loan_rescheduling_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  loan_application_id uuid NOT NULL REFERENCES public.loan_applications(id) ON DELETE CASCADE,
  previous_loan_amount numeric(14,2) NOT NULL,
  new_loan_amount numeric(14,2) NOT NULL,
  previous_roi numeric(6,3) NOT NULL,
  new_roi numeric(6,3) NOT NULL,
  previous_tenure_months integer NOT NULL,
  new_tenure_months integer NOT NULL,
  reason text NOT NULL,
  rescheduled_by uuid NOT NULL REFERENCES auth.users(id),
  rescheduled_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS lrh_loan_idx ON public.loan_rescheduling_history(loan_application_id);

GRANT SELECT ON public.loan_rescheduling_history TO authenticated;
GRANT ALL ON public.loan_rescheduling_history TO service_role;

ALTER TABLE public.loan_rescheduling_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "rescheduling history update block" ON public.loan_rescheduling_history;
DROP POLICY IF EXISTS "rescheduling history delete block" ON public.loan_rescheduling_history;

CREATE POLICY "rescheduling history update block"
  ON public.loan_rescheduling_history FOR UPDATE TO authenticated USING (false) WITH CHECK (false);

CREATE POLICY "rescheduling history delete block"
  ON public.loan_rescheduling_history FOR DELETE TO authenticated USING (false);


-- 2. Server-Authoritative Atomic Rescheduling RPC Procedure
CREATE OR REPLACE FUNCTION public.rpc_reschedule_loan(
  p_application_id uuid,
  p_user_id uuid,
  p_new_roi numeric,
  p_new_tenure_months integer,
  p_new_loan_amount numeric,
  p_reason text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_acting_user uuid;
  v_loan public.loan_applications%ROWTYPE;
  v_new_roi numeric;
  v_new_tenure integer;
  v_new_amount numeric;
  v_clean_reason text;
  v_start_date date;
  v_new_maturity date;
  v_sched_res jsonb;
  v_hist_id uuid;
BEGIN
  -- Authenticated User Identity Check
  v_acting_user := public.validate_user_identity(p_user_id);

  -- RBAC Permission Check
  IF NOT (public.has_permission(v_acting_user, 'loan.edit') OR public.has_permission(v_acting_user, 'loan.approve')) THEN
    RAISE EXCEPTION 'You do not have permission to reschedule loans.';
  END IF;

  -- Row Locking on Parent Loan Application
  SELECT * INTO v_loan FROM public.loan_applications WHERE id = p_application_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Loan application not found.';
  END IF;

  -- Eligible State Guard
  IF v_loan.status NOT IN ('active', 'disbursed', 'partially_paid') THEN
    RAISE EXCEPTION 'Loan in status % is not eligible for rescheduling.', v_loan.status;
  END IF;

  v_clean_reason := nullif(trim(p_reason), '');
  IF v_clean_reason IS NULL THEN
    RAISE EXCEPTION 'Mandatory rescheduling reason is required.';
  END IF;

  -- Parameter Validation
  v_new_roi := round(coalesce(p_new_roi, v_loan.roi), 3);
  v_new_tenure := coalesce(p_new_tenure_months, v_loan.tenure_months);
  v_new_amount := round(coalesce(p_new_loan_amount, v_loan.loan_amount), 2);

  IF v_new_roi < 0 OR v_new_roi > 100 THEN
    RAISE EXCEPTION 'Rate of Interest (ROI) must be between 0 and 100%%.';
  END IF;

  IF v_new_tenure < 1 OR v_new_tenure > 120 THEN
    RAISE EXCEPTION 'Tenure must be between 1 and 120 months.';
  END IF;

  -- Collateral Value Ceiling Validation (Loan Amount <= Total Gold Value)
  IF v_new_amount > v_loan.total_gold_value THEN
    RAISE EXCEPTION 'New loan amount (₹%) cannot exceed total pledged gold value (₹%).', v_new_amount, v_loan.total_gold_value;
  END IF;

  v_start_date := coalesce(v_loan.disbursed_at::date, v_loan.created_at::date, current_date);
  v_new_maturity := (v_start_date + (v_new_tenure || ' months')::interval)::date;

  -- Record Permanent Immutable Rescheduling Audit History
  INSERT INTO public.loan_rescheduling_history (
    loan_application_id, previous_loan_amount, new_loan_amount,
    previous_roi, new_roi, previous_tenure_months, new_tenure_months,
    reason, rescheduled_by
  ) VALUES (
    p_application_id, v_loan.loan_amount, v_new_amount,
    v_loan.roi, v_new_roi, v_loan.tenure_months, v_new_tenure,
    v_clean_reason, v_acting_user
  ) RETURNING id INTO v_hist_id;

  -- Update Loan Application Header
  UPDATE public.loan_applications SET
    roi = v_new_roi,
    tenure_months = v_new_tenure,
    loan_amount = v_new_amount,
    maturity_date = v_new_maturity,
    updated_at = now()
  WHERE id = p_application_id;

  -- Update Loan Account Maturity Date
  UPDATE public.loan_accounts SET
    maturity_date = v_new_maturity,
    updated_at = now()
  WHERE loan_application_id = p_application_id;

  -- Record Audit Log Entry
  INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, before_data, after_data)
  VALUES (
    v_acting_user, 'loan_rescheduled', 'loan_applications', p_application_id::text,
    jsonb_build_object('roi', v_loan.roi, 'tenure_months', v_loan.tenure_months, 'loan_amount', v_loan.loan_amount),
    jsonb_build_object('roi', v_new_roi, 'tenure_months', v_new_tenure, 'loan_amount', v_new_amount, 'reason', v_clean_reason, 'maturity_date', v_new_maturity)
  );

  -- Trigger Repayment Schedule Regeneration (creates Version N+1 with updated ROI/Tenure/Principal)
  v_sched_res := public.rpc_generate_repayment_schedule(p_application_id, v_acting_user);

  RETURN jsonb_build_object(
    'ok', true,
    'message', v_loan.loan_id || ' rescheduled successfully until ' || v_new_maturity || '.',
    'historyId', v_hist_id,
    'newScheduleVersion', v_sched_res->'version',
    'outstandingPrincipal', v_sched_res->'outstandingPrincipal',
    'maturityDate', v_new_maturity
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_reschedule_loan(uuid, uuid, numeric, integer, numeric, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_reschedule_loan(uuid, uuid, numeric, integer, numeric, text) TO authenticated, service_role;
