-- ============================================================================
-- Fuji Gold Loan Management System — Migration 20260910000010
-- Phase 11: Foreclosure & Loan Closure Hardening
-- ============================================================================

-- 1. Create Immutable Foreclosure History Table
CREATE TABLE IF NOT EXISTS public.loan_foreclosure_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  loan_application_id uuid NOT NULL REFERENCES public.loan_applications(id) ON DELETE CASCADE,
  settlement_amount numeric(14,2) NOT NULL,
  principal_outstanding numeric(14,2) NOT NULL,
  interest_outstanding numeric(14,2) NOT NULL,
  fees_outstanding numeric(14,2) NOT NULL DEFAULT 0,
  penalties_outstanding numeric(14,2) NOT NULL DEFAULT 0,
  amount_paid numeric(14,2) NOT NULL,
  status text NOT NULL DEFAULT 'partial',
  finalized_at timestamptz,
  finalized_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS lfh_loan_idx ON public.loan_foreclosure_history(loan_application_id);

GRANT SELECT ON public.loan_foreclosure_history TO authenticated;
GRANT ALL ON public.loan_foreclosure_history TO service_role;

ALTER TABLE public.loan_foreclosure_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "foreclosure history update block" ON public.loan_foreclosure_history;
DROP POLICY IF EXISTS "foreclosure history delete block" ON public.loan_foreclosure_history;

CREATE POLICY "foreclosure history update block"
  ON public.loan_foreclosure_history FOR UPDATE TO authenticated USING (false) WITH CHECK (false);

CREATE POLICY "foreclosure history delete block"
  ON public.loan_foreclosure_history FOR DELETE TO authenticated USING (false);


-- 2. Server-Authoritative Atomic Foreclosure Payment & Closure RPC Procedure
CREATE OR REPLACE FUNCTION public.rpc_record_foreclosure_payment(
  p_application_id uuid,
  p_user_id uuid,
  p_amount numeric,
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
  v_principal_repaid numeric := 0;
  v_last_interest_date date;
  v_outstanding_principal numeric;
  v_accrual_from_date date;
  v_accrual_days integer;
  v_accrued_interest numeric;
  v_settlement_amount numeric;
  v_alloc_interest numeric := 0;
  v_alloc_principal numeric := 0;
  v_rem_settlement numeric;
  v_txn_id uuid;
  v_receipt_no text;
  v_denom_sum numeric := 0;
  v_denom jsonb;
  v_clean_ref text;
  v_is_closed boolean := false;
BEGIN
  -- Authenticated User Identity Check
  v_acting_user := public.validate_user_identity(p_user_id);

  -- RBAC Permission Check
  IF NOT public.has_permission(v_acting_user, 'repayment.create') THEN
    RAISE EXCEPTION 'You do not have permission to record repayments or foreclosures.';
  END IF;

  -- Row Locking on Parent Loan Application
  SELECT * INTO v_loan FROM public.loan_applications WHERE id = p_application_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Loan application not found.';
  END IF;

  -- Eligible Loan State Check
  IF v_loan.status NOT IN ('active', 'disbursed', 'partially_paid', 'pending_foreclosure') THEN
    RAISE EXCEPTION 'Loan in status % cannot accept foreclosure payments.', v_loan.status;
  END IF;

  IF p_amount <= 0 THEN
    RAISE EXCEPTION 'Foreclosure payment amount must be positive.';
  END IF;

  -- Dynamic Server-Side Authoritative Balance Derivation
  SELECT coalesce(SUM(lta.principal), 0) INTO v_principal_repaid
  FROM public.loan_transactions lt
  JOIN public.loan_transaction_allocations lta ON lta.transaction_id = lt.id
  WHERE lt.loan_application_id = p_application_id;

  SELECT MAX(lt.txn_date) INTO v_last_interest_date
  FROM public.loan_transactions lt
  JOIN public.loan_transaction_allocations lta ON lta.transaction_id = lt.id
  WHERE lt.loan_application_id = p_application_id AND lta.interest > 0;

  v_outstanding_principal := GREATEST(0, round(v_loan.loan_amount - v_principal_repaid, 2));
  v_accrual_from_date := coalesce(v_last_interest_date, v_loan.disbursed_at::date, v_loan.created_at::date);
  v_accrual_days := GREATEST(0, current_date - v_accrual_from_date);
  v_accrued_interest := round((v_outstanding_principal * v_loan.roi * v_accrual_days) / 36500.0, 2);
  v_settlement_amount := round(v_outstanding_principal + v_accrued_interest, 2);

  -- Over-payment Guard: Payment cannot exceed current total settlement required
  IF p_amount > v_settlement_amount THEN
    RAISE EXCEPTION 'Payment amount (₹%) cannot exceed total foreclosure settlement required (₹%).', p_amount, v_settlement_amount;
  END IF;

  v_clean_ref := nullif(trim(p_reference), '');

  -- Cash Denomination & Reference Idempotency Check
  IF p_mode = 'cash' THEN
    IF p_denominations IS NULL OR jsonb_array_length(p_denominations) = 0 THEN
      RAISE EXCEPTION 'Cash denominations are mandatory for cash foreclosure payment.';
    END IF;
    FOR v_denom IN SELECT * FROM jsonb_array_elements(p_denominations) LOOP
      v_denom_sum := v_denom_sum + ((v_denom->>'denomination')::numeric * (v_denom->>'count')::numeric);
    END LOOP;
    IF v_denom_sum != p_amount THEN
      RAISE EXCEPTION 'Cash denomination total (₹%) does not match payment amount (₹%).', v_denom_sum, p_amount;
    END IF;
  ELSE
    IF v_clean_ref IS NULL THEN
      RAISE EXCEPTION 'Transaction reference / UTR number is mandatory for bank transfer foreclosure payment.';
    END IF;
    -- Idempotency Check
    IF EXISTS (
      SELECT 1 FROM public.loan_transactions
      WHERE loan_application_id = p_application_id AND reference = v_clean_ref
    ) THEN
      RAISE EXCEPTION 'A transaction with reference number "%" has already been recorded for this loan.', v_clean_ref;
    END IF;
  END IF;

  -- Payment Allocation Priority: 1) Interest accrued, 2) Principal
  v_alloc_interest := LEAST(p_amount, v_accrued_interest);
  v_alloc_principal := round(p_amount - v_alloc_interest, 2);

  v_receipt_no := public.generate_receipt_number();

  -- Post Immutable Ledger Entry
  INSERT INTO public.loan_transactions (
    loan_application_id, txn_type, txn_date, amount, direction, payment_mode, reference, narration, cash_denominations, created_by
  ) VALUES (
    p_application_id, 'foreclosure', current_date, p_amount, -1, p_mode,
    coalesce(v_clean_ref, v_receipt_no), 'Foreclosure Payment - ' || v_receipt_no, coalesce(p_denominations, '[]'::jsonb), v_acting_user
  ) RETURNING id INTO v_txn_id;

  -- Post Allocation
  INSERT INTO public.loan_transaction_allocations (transaction_id, principal, interest, fees, penalty)
  VALUES (v_txn_id, v_alloc_principal, v_alloc_interest, 0, 0);

  v_rem_settlement := round(v_settlement_amount - p_amount, 2);

  IF v_rem_settlement = 0 THEN
    v_is_closed := true;

    -- Update Loan Header to Closed / Foreclosed
    UPDATE public.loan_applications SET
      status = 'closed',
      updated_at = now()
    WHERE id = p_application_id;

    -- Update Loan Account
    UPDATE public.loan_accounts SET
      status = 'closed',
      closed_at = now(),
      updated_at = now()
    WHERE loan_application_id = p_application_id;

    -- Insert Completed Foreclosure History Record
    INSERT INTO public.loan_foreclosure_history (
      loan_application_id, settlement_amount, principal_outstanding, interest_outstanding,
      amount_paid, status, finalized_at, finalized_by
    ) VALUES (
      p_application_id, v_settlement_amount, v_outstanding_principal, v_accrued_interest,
      p_amount, 'completed', now(), v_acting_user
    );

    INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, after_data)
    VALUES (v_acting_user, 'loan_closed', 'loan_applications', p_application_id::text, jsonb_build_object('settlementAmount', v_settlement_amount, 'receiptNumber', v_receipt_no));
  ELSE
    -- Partial Foreclosure Payment: Loan remains active/partially_paid
    UPDATE public.loan_applications SET
      status = 'partially_paid',
      updated_at = now()
    WHERE id = p_application_id;

    INSERT INTO public.loan_foreclosure_history (
      loan_application_id, settlement_amount, principal_outstanding, interest_outstanding,
      amount_paid, status
    ) VALUES (
      p_application_id, v_settlement_amount, v_outstanding_principal, v_accrued_interest,
      p_amount, 'partial'
    );

    INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, after_data)
    VALUES (v_acting_user, 'foreclosure_partial_payment', 'loan_transactions', v_txn_id::text, jsonb_build_object('amountPaid', p_amount, 'remainingSettlement', v_rem_settlement));
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'message', CASE WHEN v_is_closed THEN v_loan.loan_id || ' settled and closed successfully.' ELSE 'Partial foreclosure payment of ₹' || p_amount || ' recorded. Remaining: ₹' || v_rem_settlement END,
    'receiptNumber', v_receipt_no,
    'transactionId', v_txn_id,
    'isClosed', v_is_closed,
    'remainingSettlement', v_rem_settlement
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_record_foreclosure_payment(uuid, uuid, numeric, public.payment_mode, text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_record_foreclosure_payment(uuid, uuid, numeric, public.payment_mode, text, jsonb) TO authenticated, service_role;
