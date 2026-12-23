-- ============================================================================
-- Fuji Gold Loan Management System — Migration 20260910000004
-- Phase 4.5: Loan Status Enum Expansion & Security Hardening
-- ============================================================================

-- 1. Expand public.loan_status enum with missing operational states
ALTER TYPE public.loan_status ADD VALUE IF NOT EXISTS 'pending_disbursal';
ALTER TYPE public.loan_status ADD VALUE IF NOT EXISTS 'partially_paid';
ALTER TYPE public.loan_status ADD VALUE IF NOT EXISTS 'pending_foreclosure';
ALTER TYPE public.loan_status ADD VALUE IF NOT EXISTS 'renewed';
ALTER TYPE public.loan_status ADD VALUE IF NOT EXISTS 'expired';
ALTER TYPE public.loan_status ADD VALUE IF NOT EXISTS 'cancelled';

-- 2. Audit Log Append-Only Protection Policy Hardening
-- Explicitly block UPDATE and DELETE on audit_logs for all authenticated users
DROP POLICY IF EXISTS "audit update block" ON public.audit_logs;
DROP POLICY IF EXISTS "audit delete block" ON public.audit_logs;

CREATE POLICY "audit update block" ON public.audit_logs FOR UPDATE TO authenticated USING (false) WITH CHECK (false);
CREATE POLICY "audit delete block" ON public.audit_logs FOR DELETE TO authenticated USING (false);

-- 3. Strict State Transition Validation Helper
CREATE OR REPLACE FUNCTION public.is_valid_loan_state_transition(_old_status public.loan_status, _new_status public.loan_status)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT CASE
    WHEN _old_status = 'draft' AND _new_status IN ('submitted', 'cancelled') THEN true
    WHEN _old_status = 'submitted' AND _new_status IN ('under_review', 'approved', 'rejected', 'cancelled') THEN true
    WHEN _old_status = 'under_review' AND _new_status IN ('approved', 'rejected', 'cancelled') THEN true
    WHEN _old_status = 'approved' AND _new_status IN ('pending_disbursal', 'disbursed', 'cancelled') THEN true
    WHEN _old_status = 'pending_disbursal' AND _new_status IN ('disbursed', 'cancelled') THEN true
    WHEN _old_status = 'disbursed' AND _new_status IN ('active', 'closed') THEN true
    WHEN _old_status = 'active' AND _new_status IN ('partially_paid', 'pending_foreclosure', 'foreclosed', 'closed', 'renewed', 'expired') THEN true
    WHEN _old_status = 'partially_paid' AND _new_status IN ('active', 'pending_foreclosure', 'foreclosed', 'closed', 'renewed', 'expired') THEN true
    WHEN _old_status = 'pending_foreclosure' AND _new_status IN ('foreclosed', 'closed', 'active') THEN true
    ELSE false
  END;
$$;

REVOKE ALL ON FUNCTION public.is_valid_loan_state_transition(public.loan_status, public.loan_status) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_valid_loan_state_transition(public.loan_status, public.loan_status) TO authenticated, service_role;
