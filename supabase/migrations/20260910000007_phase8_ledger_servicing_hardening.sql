-- ============================================================================
-- Fuji Gold Loan Management System — Migration 20260910000007
-- Phase 8: Repayment Servicing & Transaction Ledger Hardening
-- ============================================================================

-- 1. Immutable Ledger Hardening: Explicit Update and Delete Block Policies
DROP POLICY IF EXISTS "loan_transactions update block" ON public.loan_transactions;
DROP POLICY IF EXISTS "loan_transactions delete block" ON public.loan_transactions;
DROP POLICY IF EXISTS "loan_transaction_allocations update block" ON public.loan_transaction_allocations;
DROP POLICY IF EXISTS "loan_transaction_allocations delete block" ON public.loan_transaction_allocations;

CREATE POLICY "loan_transactions update block"
  ON public.loan_transactions FOR UPDATE TO authenticated USING (false) WITH CHECK (false);

CREATE POLICY "loan_transactions delete block"
  ON public.loan_transactions FOR DELETE TO authenticated USING (false);

CREATE POLICY "loan_transaction_allocations update block"
  ON public.loan_transaction_allocations FOR UPDATE TO authenticated USING (false) WITH CHECK (false);

CREATE POLICY "loan_transaction_allocations delete block"
  ON public.loan_transaction_allocations FOR DELETE TO authenticated USING (false);


-- 2. Single Authoritative Database Balance Derivation Procedure
CREATE OR REPLACE FUNCTION public.get_loan_balance_position(p_application_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_loan public.loan_applications%ROWTYPE;
  v_principal_repaid numeric := 0;
  v_interest_collected numeric := 0;
  v_fees_collected numeric := 0;
  v_penalties_collected numeric := 0;
  v_last_interest_date date;
  v_outstanding_principal numeric;
  v_accrual_from_date date;
  v_accrual_days integer;
  v_accrued_interest numeric;
  v_settlement_amount numeric;
BEGIN
  SELECT * INTO v_loan FROM public.loan_applications WHERE id = p_application_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Loan application not found.');
  END IF;

  -- Derive all totals dynamically from immutable ledger transaction allocations
  SELECT
    coalesce(SUM(lta.principal), 0),
    coalesce(SUM(lta.interest), 0),
    coalesce(SUM(lta.fees), 0),
    coalesce(SUM(lta.penalty), 0)
  INTO
    v_principal_repaid,
    v_interest_collected,
    v_fees_collected,
    v_penalties_collected
  FROM public.loan_transactions lt
  JOIN public.loan_transaction_allocations lta ON lta.transaction_id = lt.id
  WHERE lt.loan_application_id = p_application_id;

  -- Get date of last interest collection transaction if available
  SELECT MAX(lt.txn_date) INTO v_last_interest_date
  FROM public.loan_transactions lt
  JOIN public.loan_transaction_allocations lta ON lta.transaction_id = lt.id
  WHERE lt.loan_application_id = p_application_id AND lta.interest > 0;

  v_outstanding_principal := GREATEST(0, round(v_loan.loan_amount - v_principal_repaid, 2));
  v_accrual_from_date := coalesce(v_last_interest_date, v_loan.disbursed_at::date, v_loan.created_at::date);
  v_accrual_days := GREATEST(0, current_date - v_accrual_from_date);
  v_accrued_interest := round((v_outstanding_principal * v_loan.roi * v_accrual_days) / 36500.0, 2);
  v_settlement_amount := round(v_outstanding_principal + v_accrued_interest, 2);

  RETURN jsonb_build_object(
    'ok', true,
    'applicationId', v_loan.id,
    'loanId', v_loan.loan_id,
    'status', v_loan.status,
    'sanctionedAmount', v_loan.loan_amount,
    'principalRepaid', v_principal_repaid,
    'principalOutstanding', v_outstanding_principal,
    'interestCollected', v_interest_collected,
    'feesCollected', v_fees_collected,
    'penaltiesCollected', v_penalties_collected,
    'interestAccrued', v_accrued_interest,
    'accrualFromDate', v_accrual_from_date,
    'accrualDays', v_accrual_days,
    'settlementAmount', v_settlement_amount,
    'maturityDate', v_loan.maturity_date
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_loan_balance_position(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_loan_balance_position(uuid) TO authenticated, service_role;


-- 3. Hardened Interest Collection RPC Procedure
CREATE OR REPLACE FUNCTION public.rpc_record_interest_collection(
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
  v_txn_id uuid;
  v_receipt_no text;
  v_denom_sum numeric := 0;
  v_denom jsonb;
  v_clean_ref text;
BEGIN
  -- Authenticated User Identity Check
  v_acting_user := public.validate_user_identity(p_user_id);

  -- RBAC Permission Check
  IF NOT public.has_permission(v_acting_user, 'repayment.create') THEN
    RAISE EXCEPTION 'You do not have permission to record repayments.';
  END IF;

  -- Row Locking on Parent Loan Application
  SELECT * INTO v_loan FROM public.loan_applications WHERE id = p_application_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Loan application not found.';
  END IF;

  IF v_loan.status NOT IN ('active', 'partially_paid', 'disbursed') THEN
    RAISE EXCEPTION 'Repayments cannot be recorded for loans in status %.', v_loan.status;
  END IF;

  IF p_amount <= 0 THEN
    RAISE EXCEPTION 'Interest collection amount must be positive.';
  END IF;

  v_clean_ref := nullif(trim(p_reference), '');

  -- Mode Validation & Idempotency / Duplicate Reference Protection
  IF p_mode = 'cash' THEN
    IF p_denominations IS NULL OR jsonb_array_length(p_denominations) = 0 THEN
      RAISE EXCEPTION 'Cash denominations are mandatory for cash interest collection.';
    END IF;
    FOR v_denom IN SELECT * FROM jsonb_array_elements(p_denominations) LOOP
      v_denom_sum := v_denom_sum + ((v_denom->>'denomination')::numeric * (v_denom->>'count')::numeric);
    END LOOP;
    IF v_denom_sum != p_amount THEN
      RAISE EXCEPTION 'Cash denomination total (₹%) does not match payment amount (₹%).', v_denom_sum, p_amount;
    END IF;
  ELSE
    IF v_clean_ref IS NULL THEN
      RAISE EXCEPTION 'Transaction reference / UTR number is mandatory for bank transfer interest collection.';
    END IF;
    -- Idempotency Protection: Duplicate reference check per loan
    IF EXISTS (
      SELECT 1 FROM public.loan_transactions
      WHERE loan_application_id = p_application_id
        AND reference = v_clean_ref
    ) THEN
      RAISE EXCEPTION 'A transaction with reference number "%" has already been recorded for this loan.', v_clean_ref;
    END IF;
  END IF;

  v_receipt_no := public.generate_receipt_number();

  -- Post Immutable Ledger Entry
  INSERT INTO public.loan_transactions (
    loan_application_id, txn_type, txn_date, amount, direction, payment_mode, reference, narration, cash_denominations, created_by
  ) VALUES (
    p_application_id, 'repayment', current_date, p_amount, -1, p_mode,
    coalesce(v_clean_ref, v_receipt_no), 'Interest Collection - ' || v_receipt_no, coalesce(p_denominations, '[]'::jsonb), v_acting_user
  ) RETURNING id INTO v_txn_id;

  -- Post Allocation (100% Interest split)
  INSERT INTO public.loan_transaction_allocations (transaction_id, principal, interest, fees, penalty)
  VALUES (v_txn_id, 0, p_amount, 0, 0);

  -- Audit Trail Entry
  INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, after_data)
  VALUES (v_acting_user, 'interest_collected', 'loan_transactions', v_txn_id::text, jsonb_build_object('amount', p_amount, 'receiptNumber', v_receipt_no, 'paymentMode', p_mode));

  RETURN jsonb_build_object(
    'ok', true,
    'message', 'Interest payment of ₹' || p_amount || ' recorded successfully.',
    'receiptNumber', v_receipt_no,
    'transactionId', v_txn_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_record_interest_collection(uuid, uuid, numeric, public.payment_mode, text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_record_interest_collection(uuid, uuid, numeric, public.payment_mode, text, jsonb) TO authenticated, service_role;


-- 4. Hardened Part Payment RPC Procedure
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
  v_principal_repaid numeric := 0;
  v_outstanding_principal numeric;
  v_txn_id uuid;
  v_denom_sum numeric := 0;
  v_denom jsonb;
  v_clean_ref text;
  v_sched_res jsonb;
BEGIN
  -- Authenticated User Identity Check
  v_acting_user := public.validate_user_identity(p_user_id);

  -- RBAC Permission Check
  IF NOT public.has_permission(v_acting_user, 'repayment.create') THEN
    RAISE EXCEPTION 'You do not have permission to record part payments.';
  END IF;

  -- Row Locking on Parent Loan Application
  SELECT * INTO v_loan FROM public.loan_applications WHERE id = p_application_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Loan application not found.';
  END IF;

  IF v_loan.status NOT IN ('active', 'partially_paid', 'disbursed') THEN
    RAISE EXCEPTION 'Part payments cannot be recorded for loans in status %.', v_loan.status;
  END IF;

  IF p_principal_amount <= 0 THEN
    RAISE EXCEPTION 'Part payment amount must be positive.';
  END IF;

  -- Calculate current principal outstanding
  SELECT coalesce(SUM(lta.principal), 0) INTO v_principal_repaid
  FROM public.loan_transactions lt
  JOIN public.loan_transaction_allocations lta ON lta.transaction_id = lt.id
  WHERE lt.loan_application_id = p_application_id;

  v_outstanding_principal := GREATEST(0, round(v_loan.loan_amount - v_principal_repaid, 2));

  -- Over-payment Validation
  IF p_principal_amount > v_outstanding_principal THEN
    RAISE EXCEPTION 'Part payment amount (₹%) cannot exceed outstanding principal (₹%).', p_principal_amount, v_outstanding_principal;
  END IF;

  v_clean_ref := nullif(trim(p_reference), '');

  -- Mode Validation & Idempotency / Duplicate Reference Protection
  IF p_mode = 'cash' THEN
    IF p_denominations IS NULL OR jsonb_array_length(p_denominations) = 0 THEN
      RAISE EXCEPTION 'Cash denominations are mandatory for cash part payment.';
    END IF;
    FOR v_denom IN SELECT * FROM jsonb_array_elements(p_denominations) LOOP
      v_denom_sum := v_denom_sum + ((v_denom->>'denomination')::numeric * (v_denom->>'count')::numeric);
    END LOOP;
    IF v_denom_sum != p_principal_amount THEN
      RAISE EXCEPTION 'Cash denomination total (₹%) does not match part payment amount (₹%).', v_denom_sum, p_principal_amount;
    END IF;
  ELSE
    IF v_clean_ref IS NULL THEN
      RAISE EXCEPTION 'Transaction reference / UTR number is mandatory for bank transfer part payment.';
    END IF;
    -- Idempotency Protection: Duplicate reference check per loan
    IF EXISTS (
      SELECT 1 FROM public.loan_transactions
      WHERE loan_application_id = p_application_id
        AND reference = v_clean_ref
    ) THEN
      RAISE EXCEPTION 'A transaction with reference number "%" has already been recorded for this loan.', v_clean_ref;
    END IF;
  END IF;

  -- Post Immutable Ledger Entry
  INSERT INTO public.loan_transactions (
    loan_application_id, txn_type, txn_date, amount, direction, payment_mode, reference, narration, cash_denominations, created_by
  ) VALUES (
    p_application_id, 'prepayment', current_date, p_principal_amount, -1, p_mode,
    v_clean_ref, 'Part Payment Principal Reduction', coalesce(p_denominations, '[]'::jsonb), v_acting_user
  ) RETURNING id INTO v_txn_id;

  -- Post Allocation (100% Principal split)
  INSERT INTO public.loan_transaction_allocations (transaction_id, principal, interest, fees, penalty)
  VALUES (v_txn_id, p_principal_amount, 0, 0, 0);

  -- Update loan application status to partially_paid if active
  IF v_loan.status = 'active' OR v_loan.status = 'disbursed' THEN
    UPDATE public.loan_applications SET status = 'partially_paid', updated_at = now() WHERE id = p_application_id;
  END IF;

  -- Audit Trail Entry
  INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, after_data)
  VALUES (v_acting_user, 'part_payment_recorded', 'loan_transactions', v_txn_id::text, jsonb_build_object('principal_repaid', p_principal_amount, 'paymentMode', p_mode));

  -- Automatically regenerate versioned repayment schedule reflecting updated principal
  v_sched_res := public.rpc_generate_repayment_schedule(p_application_id, v_acting_user);

  RETURN jsonb_build_object(
    'ok', true,
    'message', 'Part payment of ₹' || p_principal_amount || ' applied to principal successfully.',
    'newScheduleVersion', v_sched_res->'version',
    'outstandingPrincipal', v_sched_res->'outstandingPrincipal',
    'transactionId', v_txn_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_record_part_payment(uuid, uuid, numeric, public.payment_mode, text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_record_part_payment(uuid, uuid, numeric, public.payment_mode, text, jsonb) TO authenticated, service_role;
