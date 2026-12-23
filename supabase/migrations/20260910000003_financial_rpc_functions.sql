-- ============================================================================
-- Fuji Gold Loan Management System — Migration 20260910000003
-- Phase 5 to 14: Server-Authoritative Financial Calculation Engine & Atomic RPC Procedures
-- ============================================================================

-- Helper: Atomic Receipt Number Generator
CREATE SEQUENCE IF NOT EXISTS public.receipt_number_seq START WITH 10001 INCREMENT BY 1;

CREATE OR REPLACE FUNCTION public.generate_receipt_number()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN 'RCT-' || to_char(now(), 'YYYYMMDD') || '-' || nextval('public.receipt_number_seq')::text;
END;
$$;

REVOKE ALL ON FUNCTION public.generate_receipt_number() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.generate_receipt_number() TO authenticated, service_role;


-- 1. RPC: Submit / Draft Loan Application
CREATE OR REPLACE FUNCTION public.rpc_submit_loan_application(
  p_sales_person_id uuid,
  p_draft jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_customer_id uuid;
  v_application_id uuid;
  v_loan_id text;
  v_packet_number text;
  v_ornaments jsonb;
  v_ornament jsonb;
  v_photos jsonb;
  v_photo jsonb;
  v_charges jsonb;
  v_charge jsonb;
  v_bank jsonb;
  v_cust jsonb;
  v_addr jsonb;
  v_kyc_list jsonb;
  v_kyc_item jsonb;
  
  v_gross numeric := 0;
  v_stone numeric := 0;
  v_net numeric := 0;
  v_weight_22c numeric := 0;
  v_ornament_val numeric := 0;
  
  v_tot_gross numeric := 0;
  v_tot_stone numeric := 0;
  v_tot_net numeric := 0;
  v_tot_22c numeric := 0;
  v_tot_gold_val numeric := 0;
  v_tot_charges numeric := 0;
  
  v_loan_amount numeric;
  v_roi numeric;
  v_tenure integer;
  v_rpg numeric;
  v_submit boolean;
  v_status public.loan_status;
  v_idx integer := 1;
BEGIN
  -- Permission Check
  IF NOT public.has_permission(p_sales_person_id, 'loan.create') THEN
    RAISE EXCEPTION 'You do not have permission to create loan applications.';
  END IF;

  v_cust := p_draft->'customer';
  v_addr := p_draft->'address';
  v_kyc_list := coalesce(p_draft->'kyc', '[]'::jsonb);
  v_ornaments := coalesce(p_draft->'ornaments', '[]'::jsonb);
  v_photos := coalesce(p_draft->'assetPhotos', '[]'::jsonb);
  v_charges := coalesce(p_draft->'charges', '[]'::jsonb);
  v_bank := p_draft->'bank';
  v_submit := coalesce((p_draft->>'submit')::boolean, false);
  
  v_loan_amount := (p_draft->'loan'->>'loanAmount')::numeric;
  v_roi := (p_draft->'loan'->>'roi')::numeric;
  v_tenure := (p_draft->'loan'->>'tenureMonths')::integer;
  v_rpg := (p_draft->'loan'->>'goldRatePerGram')::numeric;
  
  v_loan_id := trim(p_draft->'loan'->>'loanId');
  v_packet_number := trim(p_draft->'loan'->>'packetNumber');

  -- Customer Upsert by Mobile
  SELECT id INTO v_customer_id FROM public.customers WHERE mobile = trim(v_cust->>'mobile');
  IF v_customer_id IS NULL THEN
    INSERT INTO public.customers (
      first_name, middle_name, last_name, father_name, mother_name, spouse_name,
      date_of_birth, gender, marital_status, education, occupation_type,
      purpose_of_loan, purpose_other, mobile, photo_path, created_by
    ) VALUES (
      trim(v_cust->>'firstName'), nullif(trim(v_cust->>'middleName'), ''), nullif(trim(v_cust->>'lastName'), ''),
      nullif(trim(v_cust->>'fatherName'), ''), nullif(trim(v_cust->>'motherName'), ''), nullif(trim(v_cust->>'spouseName'), ''),
      (v_cust->>'dateOfBirth')::date, (v_cust->>'gender')::public.gender_type, (v_cust->>'maritalStatus')::public.marital_status,
      nullif(trim(v_cust->>'education'), ''), nullif(trim(v_cust->>'occupationType'), ''), nullif(trim(v_cust->>'purposeOfLoan'), ''),
      nullif(trim(v_cust->>'purposeOther'), ''), trim(v_cust->>'mobile'), nullif(trim(v_cust->>'photoPath'), ''), p_sales_person_id
    ) RETURNING id INTO v_customer_id;
  ELSE
    UPDATE public.customers SET
      first_name = trim(v_cust->>'firstName'),
      middle_name = nullif(trim(v_cust->>'middleName'), ''),
      last_name = nullif(trim(v_cust->>'lastName'), ''),
      father_name = nullif(trim(v_cust->>'fatherName'), ''),
      mother_name = nullif(trim(v_cust->>'motherName'), ''),
      spouse_name = nullif(trim(v_cust->>'spouseName'), ''),
      date_of_birth = (v_cust->>'dateOfBirth')::date,
      gender = (v_cust->>'gender')::public.gender_type,
      marital_status = (v_cust->>'maritalStatus')::public.marital_status,
      education = nullif(trim(v_cust->>'education'), ''),
      occupation_type = nullif(trim(v_cust->>'occupationType'), ''),
      purpose_of_loan = nullif(trim(v_cust->>'purposeOfLoan'), ''),
      purpose_other = nullif(trim(v_cust->>'purposeOther'), ''),
      photo_path = coalesce(nullif(trim(v_cust->>'photoPath'), ''), photo_path),
      updated_at = now()
    WHERE id = v_customer_id;
  END IF;

  -- Address Upsert
  DELETE FROM public.customer_addresses WHERE customer_id = v_customer_id;
  INSERT INTO public.customer_addresses (customer_id, line1, city, district, state, pincode)
  VALUES (v_customer_id, trim(v_addr->>'line1'), trim(v_addr->>'city'), nullif(trim(v_addr->>'district'),''), trim(v_addr->>'state'), trim(v_addr->>'pincode'));

  -- KYC Upsert
  FOR v_kyc_item IN SELECT * FROM jsonb_array_elements(v_kyc_list) LOOP
    IF NOT EXISTS (SELECT 1 FROM public.customer_kyc WHERE customer_id = v_customer_id AND document_type = trim(v_kyc_item->>'documentType')) THEN
      INSERT INTO public.customer_kyc (customer_id, document_type, document_number, document_name, file_path)
      VALUES (v_customer_id, trim(v_kyc_item->>'documentType'), trim(v_kyc_item->>'documentNumber'), nullif(trim(v_kyc_item->>'documentName'),''), nullif(trim(v_kyc_item->>'filePath'),''));
    END IF;
  END LOOP;

  -- Loan ID Uniqueness Validation
  IF v_loan_id IS NULL OR v_loan_id = '' THEN
    v_loan_id := public.next_loan_id();
  ELSIF EXISTS (SELECT 1 FROM public.loan_applications WHERE loan_id = v_loan_id) THEN
    RAISE EXCEPTION 'This Loan ID is already in use. A loan already exists with this ID.';
  END IF;

  -- Packet Number Uniqueness Validation
  IF v_packet_number IS NULL OR v_packet_number = '' THEN
    v_packet_number := public.next_packet_number();
  ELSIF EXISTS (SELECT 1 FROM public.loan_applications WHERE packet_number = v_packet_number) THEN
    RAISE EXCEPTION 'Packet number already exists. Please choose a unique packet number.';
  END IF;

  -- Calculate Ornaments Totals Server-Side
  FOR v_ornament IN SELECT * FROM jsonb_array_elements(v_ornaments) LOOP
    v_gross := (v_ornament->>'grossWeight')::numeric;
    v_stone := (v_ornament->>'stoneWeight')::numeric;
    IF v_stone > v_gross THEN
      RAISE EXCEPTION 'Stone weight cannot exceed gross weight for ornament %', v_ornament->>'itemName';
    END IF;
    v_net := public.calculate_asset_net_weight(v_gross, v_stone);
    v_weight_22c := public.calculate_asset_22c_weight(v_net, (v_ornament->>'carat')::integer);
    v_ornament_val := public.calculate_asset_amount(v_weight_22c, (v_ornament->>'ratePerGram')::numeric);

    v_tot_gross := v_tot_gross + v_gross;
    v_tot_stone := v_tot_stone + v_stone;
    v_tot_net := v_tot_net + v_net;
    v_tot_22c := v_tot_22c + v_weight_22c;
    v_tot_gold_val := v_tot_gold_val + v_ornament_val;
  END LOOP;

  IF v_loan_amount > v_tot_gold_val THEN
    RAISE EXCEPTION 'Loan amount cannot be more than the eligible amount from the ornaments appraised.';
  END IF;

  -- Calculate Charges
  FOR v_charge IN SELECT * FROM jsonb_array_elements(v_charges) LOOP
    IF v_charge->>'chargeType' = 'percentage' THEN
      v_tot_charges := v_tot_charges + round((v_loan_amount * (v_charge->>'value')::numeric) / 100.0, 2);
    ELSE
      v_tot_charges := v_tot_charges + (v_charge->>'value')::numeric;
    END IF;
  END LOOP;

  v_status := CASE WHEN v_submit THEN 'submitted'::public.loan_status ELSE 'draft'::public.loan_status END;

  -- Insert Loan Application Header
  INSERT INTO public.loan_applications (
    loan_id, packet_number, customer_id, branch_id, case_type, status,
    loan_amount, tenure_months, roi, interest_frequency, disbursal_mode,
    total_gross_weight, total_stone_weight, total_net_weight, total_22c_weight,
    total_gold_value, ltv_percent, total_charges, net_disbursement,
    gold_rate_per_gram, sales_person_id, submitted_at, remarks
  ) VALUES (
    v_loan_id, v_packet_number, v_customer_id, (p_draft->'loan'->>'branchId')::uuid,
    (p_draft->'loan'->>'caseType')::public.loan_case_type, v_status,
    v_loan_amount, v_tenure, v_roi, (p_draft->'loan'->>'interestFrequency')::public.interest_frequency,
    (p_draft->'loan'->>'disbursalMode')::public.disbursal_mode,
    v_tot_gross, v_tot_stone, v_tot_net, v_tot_22c, v_tot_gold_val,
    round((v_loan_amount / NULLIF(v_tot_gold_val, 0)) * 100, 2),
    v_tot_charges, round(v_loan_amount - v_tot_charges, 2), v_rpg,
    p_sales_person_id, CASE WHEN v_submit THEN now() ELSE NULL END,
    nullif(trim(p_draft->'loan'->>'remarks'), '')
  ) RETURNING id INTO v_application_id;

  -- Insert Assets
  v_idx := 1;
  FOR v_ornament IN SELECT * FROM jsonb_array_elements(v_ornaments) LOOP
    v_gross := (v_ornament->>'grossWeight')::numeric;
    v_stone := (v_ornament->>'stoneWeight')::numeric;
    v_net := public.calculate_asset_net_weight(v_gross, v_stone);
    v_weight_22c := public.calculate_asset_22c_weight(v_net, (v_ornament->>'carat')::integer);
    v_ornament_val := public.calculate_asset_amount(v_weight_22c, (v_ornament->>'ratePerGram')::numeric);

    INSERT INTO public.loan_assets (
      loan_application_id, sr_no, item_name, other_ornament_name, carat, quantity,
      rate_per_gram, gross_weight, stone_weight, net_weight, weight_22c, amount
    ) VALUES (
      v_application_id, v_idx, trim(v_ornament->>'itemName'), nullif(trim(v_ornament->>'otherOrnamentName'),''),
      (v_ornament->>'carat')::integer, (v_ornament->>'quantity')::integer, (v_ornament->>'ratePerGram')::numeric,
      v_gross, v_stone, v_net, v_weight_22c, v_ornament_val
    );
    v_idx := v_idx + 1;
  END LOOP;

  -- Insert Photos
  FOR v_photo IN SELECT * FROM jsonb_array_elements(v_photos) LOOP
    INSERT INTO public.loan_asset_photos (loan_application_id, file_path, caption, uploaded_by)
    VALUES (v_application_id, trim(v_photo->>'filePath'), nullif(trim(v_photo->>'caption'),''), p_sales_person_id);
  END LOOP;

  -- Insert Charges
  FOR v_charge IN SELECT * FROM jsonb_array_elements(v_charges) LOOP
    v_ornament_val := CASE WHEN v_charge->>'chargeType' = 'percentage' THEN round((v_loan_amount * (v_charge->>'value')::numeric)/100.0, 2) ELSE (v_charge->>'value')::numeric END;
    INSERT INTO public.loan_charges (loan_application_id, charge_master_id, name, charge_type, value, amount, deduct_at_disbursement)
    VALUES (v_application_id, nullif(v_charge->>'chargeMasterId','')::uuid, trim(v_charge->>'name'), (v_charge->>'chargeType')::public.charge_type, (v_charge->>'value')::numeric, v_ornament_val, coalesce((v_charge->>'deductAtDisbursement')::boolean, true));
  END LOOP;

  -- Insert Bank Details
  IF v_bank IS NOT NULL AND (v_bank->>'accountNumber') IS NOT NULL AND (v_bank->>'accountNumber') != '' THEN
    INSERT INTO public.loan_bank_details (
      loan_application_id, bank_id, bank_name, ifsc_code, branch_name, account_number, account_holder_name
    ) VALUES (
      v_application_id, nullif(v_bank->>'bankId','')::uuid, nullif(trim(v_bank->>'bankName'),''), nullif(trim(v_bank->>'ifscCode'),''),
      nullif(trim(v_bank->>'branchName'),''), trim(v_bank->>'accountNumber'), nullif(trim(v_bank->>'accountHolderName'),'')
    );
  END IF;

  -- Audit Log Entry
  INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, after_data)
  VALUES (p_sales_person_id, CASE WHEN v_submit THEN 'loan_submitted' ELSE 'loan_drafted' END, 'loan_applications', v_application_id::text, jsonb_build_object('loan_id', v_loan_id, 'status', v_status));

  RETURN jsonb_build_object('ok', true, 'applicationId', v_application_id, 'loanId', v_loan_id, 'packetNumber', v_packet_number);
END;
$$;


-- 2. RPC: Approve or Reject Loan
CREATE OR REPLACE FUNCTION public.rpc_approve_loan(
  p_application_id uuid,
  p_approver_id uuid,
  p_decision text,
  p_sanctioned_amount numeric,
  p_roi numeric,
  p_tenure_months integer,
  p_remarks text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_loan public.loan_applications%ROWTYPE;
  v_sanctioned numeric;
BEGIN
  IF NOT public.has_permission(p_approver_id, 'loan.approve') THEN
    RAISE EXCEPTION 'You do not have permission to approve loans.';
  END IF;

  SELECT * INTO v_loan FROM public.loan_applications WHERE id = p_application_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Loan application not found.';
  END IF;

  IF v_loan.status NOT IN ('submitted', 'under_review') THEN
    RAISE EXCEPTION 'Only submitted applications can be reviewed/decided.';
  END IF;

  IF p_decision = 'reject' THEN
    IF p_remarks IS NULL OR trim(p_remarks) = '' THEN
      RAISE EXCEPTION 'Mandatory rejection remarks are required.';
    END IF;

    UPDATE public.loan_applications SET
      status = 'rejected',
      approved_by = p_approver_id,
      approved_at = now(),
      remarks = trim(p_remarks),
      updated_at = now()
    WHERE id = p_application_id;

    INSERT INTO public.loan_approvals (loan_application_id, decision, remarks, decided_by)
    VALUES (p_application_id, 'reject', trim(p_remarks), p_approver_id);

    INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, after_data)
    VALUES (p_approver_id, 'loan_rejected', 'loan_applications', p_application_id::text, jsonb_build_object('remarks', p_remarks));

    RETURN jsonb_build_object('ok', true, 'message', v_loan.loan_id || ' rejected successfully.');
  END IF;

  -- Sanction Approval
  v_sanctioned := coalesce(p_sanctioned_amount, v_loan.loan_amount);
  IF v_sanctioned > v_loan.total_gold_value THEN
    RAISE EXCEPTION 'Sanctioned amount cannot exceed total gold value (₹%).', v_loan.total_gold_value;
  END IF;

  UPDATE public.loan_applications SET
    status = 'approved',
    loan_amount = v_sanctioned,
    roi = coalesce(p_roi, v_loan.roi),
    tenure_months = coalesce(p_tenure_months, v_loan.tenure_months),
    approved_by = p_approver_id,
    approved_at = now(),
    remarks = nullif(trim(p_remarks), ''),
    updated_at = now()
  WHERE id = p_application_id;

  INSERT INTO public.loan_approvals (loan_application_id, decision, sanctioned_amount, roi, tenure_months, remarks, decided_by)
  VALUES (p_application_id, 'approve', v_sanctioned, coalesce(p_roi, v_loan.roi), coalesce(p_tenure_months, v_loan.tenure_months), nullif(trim(p_remarks),''), p_approver_id);

  INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, after_data)
  VALUES (p_approver_id, 'loan_approved', 'loan_applications', p_application_id::text, jsonb_build_object('sanctioned_amount', v_sanctioned));

  RETURN jsonb_build_object('ok', true, 'message', v_loan.loan_id || ' approved successfully.');
END;
$$;


-- 3. RPC: Disburse Loan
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
  v_loan public.loan_applications%ROWTYPE;
  v_account_id uuid;
  v_schedule_id uuid;
  v_txn_id uuid;
  v_denom_sum numeric := 0;
  v_denom jsonb;
  v_monthly_interest numeric;
  v_due_date date;
  v_i integer;
BEGIN
  IF NOT public.has_permission(p_disburser_id, 'loan.disburse') THEN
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

  -- Update Loan Application Status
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

  -- Create Repayment Schedule Header
  INSERT INTO public.repayment_schedules (
    loan_application_id, version, is_current, start_date, interval_days, generated_by
  ) VALUES (
    p_application_id, 1, true, current_date, 30, p_disburser_id
  ) RETURNING id INTO v_schedule_id;

  -- Generate Installments
  v_monthly_interest := round((v_loan.loan_amount * v_loan.roi) / 1200.0, 2);
  FOR v_i IN 1..v_loan.tenure_months LOOP
    v_due_date := (current_date + (v_i || ' months')::interval)::date;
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
  INSERT INTO public.loan_transactions (
    loan_application_id, txn_type, txn_date, amount, direction, payment_mode, reference, narration, cash_denominations, created_by
  ) VALUES (
    p_application_id, 'disbursement', current_date, v_loan.net_disbursement, 1,
    CASE WHEN p_mode = 'cash' THEN 'cash'::public.payment_mode ELSE 'bank_transfer'::public.payment_mode END,
    nullif(trim(p_reference),''), 'Loan Disbursement', coalesce(p_denominations, '[]'::jsonb), p_disburser_id
  ) RETURNING id INTO v_txn_id;

  -- Disbursement Audit Record
  INSERT INTO public.loan_disbursements (
    loan_application_id, disbursed_amount, disbursal_mode, reference, cash_denominations, disbursed_by
  ) VALUES (
    p_application_id, v_loan.net_disbursement, p_mode, nullif(trim(p_reference),''), coalesce(p_denominations, '[]'::jsonb), p_disburser_id
  );

  INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, after_data)
  VALUES (p_disburser_id, 'loan_disbursed', 'loan_applications', p_application_id::text, jsonb_build_object('net_disbursement', v_loan.net_disbursement, 'mode', p_mode));

  RETURN jsonb_build_object('ok', true, 'message', v_loan.loan_id || ' disbursed successfully.');
END;
$$;


-- 4. RPC: Record Interest Collection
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
  v_loan public.loan_applications%ROWTYPE;
  v_txn_id uuid;
  v_receipt_no text;
  v_denom_sum numeric := 0;
  v_denom jsonb;
BEGIN
  IF NOT public.has_permission(p_user_id, 'repayment.create') THEN
    RAISE EXCEPTION 'You do not have permission to record repayments.';
  END IF;

  SELECT * INTO v_loan FROM public.loan_applications WHERE id = p_application_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Loan application not found.';
  END IF;

  IF p_amount <= 0 THEN
    RAISE EXCEPTION 'Interest collection amount must be positive.';
  END IF;

  IF p_mode = 'cash' THEN
    IF p_denominations IS NULL OR jsonb_array_length(p_denominations) = 0 THEN
      RAISE EXCEPTION 'Cash denominations are required for cash interest collection.';
    END IF;
    FOR v_denom IN SELECT * FROM jsonb_array_elements(p_denominations) LOOP
      v_denom_sum := v_denom_sum + ((v_denom->>'denomination')::numeric * (v_denom->>'count')::numeric);
    END LOOP;
    IF v_denom_sum != p_amount THEN
      RAISE EXCEPTION 'Cash denomination total (₹%) does not match payment amount (₹%).', v_denom_sum, p_amount;
    END IF;
  ELSE
    IF p_reference IS NULL OR trim(p_reference) = '' THEN
      RAISE EXCEPTION 'Reference/UTR number is required for bank transfer interest collection.';
    END IF;
  END IF;

  v_receipt_no := public.generate_receipt_number();

  -- Post Ledger Entry
  INSERT INTO public.loan_transactions (
    loan_application_id, txn_type, txn_date, amount, direction, payment_mode, reference, narration, cash_denominations, created_by
  ) VALUES (
    p_application_id, 'repayment', current_date, p_amount, -1, p_mode,
    coalesce(nullif(trim(p_reference),''), v_receipt_no), 'Interest Collection - ' || v_receipt_no, coalesce(p_denominations, '[]'::jsonb), p_user_id
  ) RETURNING id INTO v_txn_id;

  -- Post Allocation (100% Interest split)
  INSERT INTO public.loan_transaction_allocations (transaction_id, principal, interest, fees, penalty)
  VALUES (v_txn_id, 0, p_amount, 0, 0);

  INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, after_data)
  VALUES (p_user_id, 'interest_collected', 'loan_transactions', v_txn_id::text, jsonb_build_object('amount', p_amount, 'receipt', v_receipt_no));

  RETURN jsonb_build_object('ok', true, 'message', 'Interest payment of ₹' || p_amount || ' recorded successfully.', 'receiptNumber', v_receipt_no);
END;
$$;


-- 5. RPC: Record Part Payment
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
  v_loan public.loan_applications%ROWTYPE;
  v_txn_id uuid;
  v_denom_sum numeric := 0;
  v_denom jsonb;
BEGIN
  IF NOT public.has_permission(p_user_id, 'repayment.create') THEN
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
    nullif(trim(p_reference),''), 'Part Payment Principal Reduction', coalesce(p_denominations, '[]'::jsonb), p_user_id
  ) RETURNING id INTO v_txn_id;

  -- Post Allocation (100% Principal split)
  INSERT INTO public.loan_transaction_allocations (transaction_id, principal, interest, fees, penalty)
  VALUES (v_txn_id, p_principal_amount, 0, 0, 0);

  INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, after_data)
  VALUES (p_user_id, 'part_payment_recorded', 'loan_transactions', v_txn_id::text, jsonb_build_object('principal_repaid', p_principal_amount));

  RETURN jsonb_build_object('ok', true, 'message', 'Part payment of ₹' || p_principal_amount || ' applied to principal successfully.');
END;
$$;


-- Grants Execution to authenticated users
GRANT EXECUTE ON FUNCTION public.rpc_submit_loan_application(uuid, jsonb) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.rpc_approve_loan(uuid, uuid, text, numeric, numeric, integer, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.rpc_disburse_loan(uuid, uuid, public.disbursal_mode, text, jsonb) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.rpc_record_interest_collection(uuid, uuid, numeric, public.payment_mode, text, jsonb) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.rpc_record_part_payment(uuid, uuid, numeric, public.payment_mode, text, jsonb) TO authenticated, service_role;
