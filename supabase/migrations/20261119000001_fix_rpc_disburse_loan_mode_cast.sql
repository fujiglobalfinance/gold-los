-- Migration: Fix rpc_disburse_loan disbursal_mode type mismatch
-- 1. Add 'split' to public.disbursal_mode enum if not present
-- 2. Drop deprecated 5-argument overload of rpc_disburse_loan
-- 3. Replace 8-argument rpc_disburse_loan with explicit public.disbursal_mode cast for loan_disbursements & loan_applications

ALTER TYPE public.disbursal_mode ADD VALUE IF NOT EXISTS 'split';

DROP FUNCTION IF EXISTS public.rpc_disburse_loan(uuid, uuid, public.disbursal_mode, text, jsonb);

CREATE OR REPLACE FUNCTION public.rpc_disburse_loan(
  p_application_id uuid,
  p_disburser_id uuid,
  p_mode text,
  p_reference text,
  p_denominations jsonb,
  p_cash_amount numeric DEFAULT NULL::numeric,
  p_bank_amount numeric DEFAULT NULL::numeric,
  p_disbursement_date date DEFAULT CURRENT_DATE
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
  v_disb_date date;
  v_cash numeric := 0;
  v_bank numeric := 0;
  v_disbursal_mode public.disbursal_mode;
BEGIN
  v_acting_user := public.validate_user_identity(p_disburser_id);
  v_disb_date := coalesce(p_disbursement_date, current_date);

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

  -- Cast p_mode safely to public.disbursal_mode
  BEGIN
    v_disbursal_mode := p_mode::public.disbursal_mode;
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'Invalid disbursal mode: %', p_mode;
  END;

  -- Disbursement Guard: Check pending renewal conditions
  SELECT * INTO v_cond FROM public.loan_renewal_conditions WHERE new_application_id = p_application_id AND status = 'pending';
  IF FOUND THEN
    RAISE EXCEPTION 'Disbursement blocked: Renewal condition % is pending customer interest payment.', v_cond.condition_text;
  END IF;

  IF p_mode = 'split' THEN
    v_cash := coalesce(p_cash_amount, 0);
    v_bank := coalesce(p_bank_amount, 0);
    IF round(v_cash + v_bank, 2) != round(v_loan.net_disbursement, 2) THEN
      RAISE EXCEPTION 'Split total (Cash: ₹%, Bank: ₹% = ₹%) does not equal net disbursement (₹%).', v_cash, v_bank, (v_cash + v_bank), v_loan.net_disbursement;
    END IF;

    -- Validate cash denominations if cash > 0
    IF v_cash > 0 THEN
      IF p_denominations IS NULL OR jsonb_array_length(p_denominations) = 0 THEN
        RAISE EXCEPTION 'Cash denominations are mandatory for cash portion of split disbursement.';
      END IF;
      FOR v_denom IN SELECT * FROM jsonb_array_elements(p_denominations) LOOP
        v_denom_sum := v_denom_sum + ((v_denom->>'denomination')::numeric * (v_denom->>'count')::numeric);
      END LOOP;
      IF v_denom_sum != v_cash THEN
        RAISE EXCEPTION 'Cash denomination total (₹%) does not match cash portion (₹%).', v_denom_sum, v_cash;
      END IF;
    END IF;

    -- Validate reference if bank > 0
    IF v_bank > 0 AND (p_reference IS NULL OR trim(p_reference) = '') THEN
      RAISE EXCEPTION 'Transaction reference/UTR number is mandatory for bank transfer portion.';
    END IF;

  ELSIF p_mode = 'cash' THEN
    v_cash := v_loan.net_disbursement;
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
    v_bank := v_loan.net_disbursement;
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
    disbursal_mode = v_disbursal_mode,
    disbursed_at = v_disb_date,
    maturity_date = (v_disb_date + (v_loan.tenure_months || ' months')::interval)::date,
    updated_at = now()
  WHERE id = p_application_id;

  -- If this loan is a Top-Up or Renewal, close the previous loan and its account
  IF v_loan.previous_loan_id IS NOT NULL AND trim(v_loan.previous_loan_id) != '' THEN
    UPDATE public.loan_applications SET
      status = 'closed',
      updated_at = now(),
      remarks = coalesce(remarks, '') || ' [Closed via ' || v_loan.case_type::text || ' into ' || v_loan.loan_id || ']'
    WHERE loan_id = trim(v_loan.previous_loan_id);

    UPDATE public.loan_accounts SET
      status = 'closed',
      updated_at = now()
    WHERE loan_id = trim(v_loan.previous_loan_id);

    INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, after_data)
    VALUES (
      v_acting_user,
      'loan_closed_via_' || v_loan.case_type::text,
      'loan_applications',
      v_loan.previous_loan_id,
      jsonb_build_object('closed_by_loan', v_loan.loan_id, 'reason', v_loan.case_type::text)
    );
  END IF;

  -- Upsert Loan Account
  IF EXISTS (SELECT 1 FROM public.loan_accounts WHERE loan_application_id = p_application_id) THEN
    UPDATE public.loan_accounts SET
      disbursed_amount = v_loan.loan_amount,
      disbursement_date = v_disb_date,
      maturity_date = (v_disb_date + (v_loan.tenure_months || ' months')::interval)::date,
      status = 'active',
      updated_at = now()
    WHERE loan_application_id = p_application_id
    RETURNING id INTO v_account_id;
  ELSE
    INSERT INTO public.loan_accounts (
      loan_application_id, loan_id, disbursed_amount, disbursement_date, maturity_date, emi_amount, status
    ) VALUES (
      p_application_id, v_loan.loan_id, v_loan.loan_amount, v_disb_date,
      (v_disb_date + (v_loan.tenure_months || ' months')::interval)::date,
      round((v_loan.loan_amount * v_loan.roi) / 1200.0, 2), 'active'
    ) RETURNING id INTO v_account_id;
  END IF;

  -- Create Repayment Schedule Header Version 1
  INSERT INTO public.repayment_schedules (
    loan_application_id, version, is_current, start_date, interval_days, generated_by
  ) VALUES (
    p_application_id, 1, true, v_disb_date, 30, v_acting_user
  ) RETURNING id INTO v_schedule_id;

  -- Generate Installments
  v_monthly_interest := round((v_loan.loan_amount * v_loan.roi) / 1200.0, 2);
  FOR v_i IN 1..v_loan.tenure_months LOOP
    v_due_date := v_disb_date + (30 * v_i);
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

  -- Ledger Posting
  IF p_mode = 'split' THEN
    IF v_cash > 0 THEN
      INSERT INTO public.loan_transactions (
        loan_application_id, txn_type, txn_date, amount, direction, payment_mode, reference, narration, cash_denominations, created_by
      ) VALUES (
        p_application_id, 'disbursement'::public.txn_type, v_disb_date, v_cash, 1,
        'cash'::public.payment_mode, null, 'Loan Disbursement (Cash Portion)', coalesce(p_denominations, '[]'::jsonb), v_acting_user
      );
    END IF;
    IF v_bank > 0 THEN
      INSERT INTO public.loan_transactions (
        loan_application_id, txn_type, txn_date, amount, direction, payment_mode, reference, narration, cash_denominations, created_by
      ) VALUES (
        p_application_id, 'disbursement'::public.txn_type, v_disb_date, v_bank, 1,
        'bank_transfer'::public.payment_mode, nullif(trim(p_reference),''), 'Loan Disbursement (Bank Portion)', '[]'::jsonb, v_acting_user
      );
    END IF;
  ELSE
    INSERT INTO public.loan_transactions (
      loan_application_id, txn_type, txn_date, amount, direction, payment_mode, reference, narration, cash_denominations, created_by
    ) VALUES (
      p_application_id, 'disbursement'::public.txn_type, v_disb_date, v_loan.net_disbursement, 1,
      CASE WHEN p_mode = 'cash' THEN 'cash'::public.payment_mode ELSE 'bank_transfer'::public.payment_mode END,
      nullif(trim(p_reference),''), 'Loan Disbursement', coalesce(p_denominations, '[]'::jsonb), v_acting_user
    );
  END IF;

  INSERT INTO public.loan_disbursements (
    loan_application_id, disbursed_amount, disbursal_mode, reference, cash_denominations, disbursed_by
  ) VALUES (
    p_application_id, v_loan.net_disbursement, v_disbursal_mode, nullif(trim(p_reference),''), coalesce(p_denominations, '[]'::jsonb), v_acting_user
  );

  INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, after_data)
  VALUES (v_acting_user, 'loan_disbursed', 'loan_applications', p_application_id::text, jsonb_build_object('net_disbursement', v_loan.net_disbursement, 'mode', p_mode, 'cashAmount', v_cash, 'bankAmount', v_bank));

  RETURN jsonb_build_object('ok', true, 'message', v_loan.loan_id || ' disbursed successfully.');
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_disburse_loan(uuid, uuid, text, text, jsonb, numeric, numeric, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_disburse_loan(uuid, uuid, text, text, jsonb, numeric, numeric, date) TO authenticated, service_role;
