-- Fix rpc_submit_loan_application:
-- 1. Match customer_addresses unique index (customer_id, address_type) in ON CONFLICT
-- 2. Use actual enum types public.interest_frequency and public.disbursal_mode
-- 3. Insert into actual loan_assets columns (weight_22c, amount instead of non-existent value)
-- 4. Guard UUID casts with nullif(trim(...), '') and populate ltv_percent, submitted_at, audit_logs

CREATE OR REPLACE FUNCTION public.rpc_submit_loan_application(p_sales_person_id uuid, p_draft jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_application_id uuid;
  v_existing_id uuid;
  v_customer_id uuid;
  v_status public.loan_status;
  v_submit boolean;
  v_loan_id text;
  v_packet_number text;
  v_rpg numeric;
  v_ornament_rpg numeric;
  v_tenure integer;
  v_roi numeric;
  v_loan_amount numeric;
  v_tot_charges numeric := 0;
  v_tot_deductible_charges numeric := 0;
  v_tot_gross numeric := 0;
  v_tot_stone numeric := 0;
  v_tot_net numeric := 0;
  v_tot_22c numeric := 0;
  v_tot_gold_val numeric := 0;
  v_ltv numeric := 0;
  v_ornaments jsonb;
  v_ornament jsonb;
  v_charges jsonb;
  v_charge jsonb;
  v_kyc_items jsonb;
  v_kyc jsonb;
  v_photos jsonb;
  v_photo jsonb;
  v_bank jsonb;
  v_charge_val numeric;
  v_charge_amt numeric;
  v_deduct boolean;
  v_sr integer := 0;
  v_gross numeric;
  v_stone numeric;
  v_net numeric;
  v_carat integer;
  v_22c numeric;
  v_gold_val numeric;
  v_cust_first text;
  v_cust_middle text;
  v_cust_last text;
  v_cust_mobile text;
  v_case_type public.loan_case_type;
  v_prev_loan_id text;
  v_prev_closure_amt numeric := 0;
  v_loan_date date;
  v_branch_id uuid;
  v_interest_freq public.interest_frequency;
  v_disbursal_mode public.disbursal_mode;
BEGIN
  v_submit := coalesce((p_draft->>'submit')::boolean, false);
  v_status := CASE WHEN v_submit THEN 'submitted'::public.loan_status ELSE 'draft'::public.loan_status END;

  v_loan_id := nullif(trim(p_draft->'loan'->>'loanId'), '');
  IF v_loan_id IS NULL THEN
    v_loan_id := public.next_loan_id();
  END IF;

  v_packet_number := nullif(trim(p_draft->'loan'->>'packetNumber'), '');
  IF v_packet_number IS NULL THEN
    v_packet_number := public.next_packet_number();
  END IF;

  v_rpg := coalesce((p_draft->'loan'->>'goldRatePerGram')::numeric, 0);
  v_tenure := coalesce((p_draft->'loan'->>'tenureMonths')::integer, 12);
  v_roi := coalesce((p_draft->'loan'->>'roi')::numeric, 12);
  v_loan_amount := coalesce((p_draft->'loan'->>'loanAmount')::numeric, 0);
  v_case_type := coalesce(nullif(trim(p_draft->'loan'->>'caseType'), '')::public.loan_case_type, 'fresh'::public.loan_case_type);
  v_prev_loan_id := nullif(trim(p_draft->'loan'->>'previousLoanId'), '');
  v_prev_closure_amt := coalesce((p_draft->'loan'->>'previousLoanClosureAmount')::numeric, 0);
  v_loan_date := coalesce(nullif(trim(p_draft->'loan'->>'loanDate'), '')::date, CURRENT_DATE);
  v_branch_id := nullif(trim(p_draft->'loan'->>'branchId'), '')::uuid;
  v_interest_freq := coalesce(
    nullif(trim(p_draft->'loan'->>'interestFrequency'), '')::public.interest_frequency,
    'monthly'::public.interest_frequency
  );
  v_disbursal_mode := coalesce(
    nullif(trim(p_draft->'loan'->>'disbursalMode'), '')::public.disbursal_mode,
    'cash'::public.disbursal_mode
  );

  -- 1. Calculate totals from ornaments
  v_ornaments := p_draft->'ornaments';
  IF v_ornaments IS NOT NULL AND jsonb_array_length(v_ornaments) > 0 THEN
    FOR v_ornament IN SELECT * FROM jsonb_array_elements(v_ornaments)
    LOOP
      v_gross := coalesce((v_ornament->>'grossWeight')::numeric, 0);
      v_stone := coalesce((v_ornament->>'stoneWeight')::numeric, 0);
      v_net := round(greatest(0, v_gross - v_stone)::numeric, 3);
      v_carat := coalesce((v_ornament->>'carat')::integer, 22);
      v_ornament_rpg := coalesce(nullif((v_ornament->>'ratePerGram')::numeric, 0), v_rpg);
      v_22c := round((v_net * (v_carat::numeric / 22.0))::numeric, 3);
      v_gold_val := round((v_22c * v_ornament_rpg)::numeric, 2);

      v_tot_gross := v_tot_gross + v_gross;
      v_tot_stone := v_tot_stone + v_stone;
      v_tot_net := v_tot_net + v_net;
      v_tot_22c := v_tot_22c + v_22c;
      v_tot_gold_val := v_tot_gold_val + v_gold_val;
    END LOOP;
  END IF;

  v_tot_gross := round(v_tot_gross, 3);
  v_tot_stone := round(v_tot_stone, 3);
  v_tot_net := round(v_tot_net, 3);
  v_tot_22c := round(v_tot_22c, 3);
  v_tot_gold_val := round(v_tot_gold_val, 2);
  v_ltv := CASE WHEN v_tot_gold_val > 0 THEN round((v_loan_amount / v_tot_gold_val) * 100, 2) ELSE 0 END;

  -- 2. Calculate charges
  v_charges := p_draft->'charges';
  IF v_charges IS NOT NULL AND jsonb_array_length(v_charges) > 0 THEN
    FOR v_charge IN SELECT * FROM jsonb_array_elements(v_charges)
    LOOP
      v_charge_val := coalesce((v_charge->>'value')::numeric, 0);
      v_deduct := coalesce((v_charge->>'deductAtDisbursement')::boolean, true);
      IF (v_charge->>'chargeType') = 'percentage' THEN
        v_charge_amt := round(((v_loan_amount * v_charge_val) / 100.0)::numeric, 2);
      ELSE
        v_charge_amt := round(v_charge_val, 2);
      END IF;
      v_tot_charges := v_tot_charges + v_charge_amt;
      IF v_deduct THEN
        v_tot_deductible_charges := v_tot_deductible_charges + v_charge_amt;
      END IF;
    END LOOP;
  END IF;

  -- 3. Upsert Customer
  v_cust_first := trim(p_draft->'customer'->>'firstName');
  v_cust_middle := nullif(trim(p_draft->'customer'->>'middleName'), '');
  v_cust_last := trim(p_draft->'customer'->>'lastName');
  v_cust_mobile := trim(p_draft->'customer'->>'mobile');

  IF v_cust_mobile = '' OR v_cust_mobile IS NULL THEN
    v_cust_mobile := '0000000000';
  END IF;

  SELECT id INTO v_customer_id FROM public.customers WHERE mobile = v_cust_mobile LIMIT 1;

  IF v_customer_id IS NULL THEN
    INSERT INTO public.customers (
      first_name, middle_name, last_name, father_name, mother_name, spouse_name,
      date_of_birth, gender, marital_status, education, occupation_type,
      purpose_of_loan, purpose_other, mobile, photo_path, created_by,
      nominee_name, nominee_relation, nominee_mobile, nominee_address
    ) VALUES (
      coalesce(nullif(v_cust_first, ''), 'Applicant'),
      v_cust_middle,
      coalesce(v_cust_last, ''),
      nullif(trim(p_draft->'customer'->>'fatherName'), ''),
      nullif(trim(p_draft->'customer'->>'motherName'), ''),
      nullif(trim(p_draft->'customer'->>'spouseName'), ''),
      nullif(trim(p_draft->'customer'->>'dateOfBirth'), '')::date,
      coalesce(nullif(trim(p_draft->'customer'->>'gender'), '')::public.gender_type, 'male'::public.gender_type),
      coalesce(nullif(trim(p_draft->'customer'->>'maritalStatus'), '')::public.marital_status, 'single'::public.marital_status),
      nullif(trim(p_draft->'customer'->>'education'), ''),
      nullif(trim(p_draft->'customer'->>'occupationType'), ''),
      nullif(trim(p_draft->'customer'->>'purposeOfLoan'), ''),
      nullif(trim(p_draft->'customer'->>'purposeOther'), ''),
      v_cust_mobile,
      nullif(trim(p_draft->'customer'->>'photoPath'), ''),
      p_sales_person_id,
      nullif(trim(p_draft->'nominee'->>'name'), ''),
      nullif(trim(p_draft->'nominee'->>'relation'), ''),
      nullif(trim(p_draft->'nominee'->>'mobile'), ''),
      nullif(trim(p_draft->'nominee'->>'address'), '')
    ) RETURNING id INTO v_customer_id;
  ELSE
    UPDATE public.customers SET
      first_name = coalesce(nullif(v_cust_first, ''), first_name),
      middle_name = coalesce(v_cust_middle, middle_name),
      last_name = coalesce(nullif(v_cust_last, ''), last_name),
      father_name = coalesce(nullif(trim(p_draft->'customer'->>'fatherName'), ''), father_name),
      mother_name = coalesce(nullif(trim(p_draft->'customer'->>'motherName'), ''), mother_name),
      spouse_name = coalesce(nullif(trim(p_draft->'customer'->>'spouseName'), ''), spouse_name),
      date_of_birth = coalesce(nullif(trim(p_draft->'customer'->>'dateOfBirth'), '')::date, date_of_birth),
      gender = coalesce(nullif(trim(p_draft->'customer'->>'gender'), '')::public.gender_type, gender),
      marital_status = coalesce(nullif(trim(p_draft->'customer'->>'maritalStatus'), '')::public.marital_status, marital_status),
      education = coalesce(nullif(trim(p_draft->'customer'->>'education'), ''), education),
      occupation_type = coalesce(nullif(trim(p_draft->'customer'->>'occupationType'), ''), occupation_type),
      purpose_of_loan = coalesce(nullif(trim(p_draft->'customer'->>'purposeOfLoan'), ''), purpose_of_loan),
      purpose_other = coalesce(nullif(trim(p_draft->'customer'->>'purposeOther'), ''), purpose_other),
      photo_path = coalesce(nullif(trim(p_draft->'customer'->>'photoPath'), ''), photo_path),
      nominee_name = coalesce(nullif(trim(p_draft->'nominee'->>'name'), ''), nominee_name),
      nominee_relation = coalesce(nullif(trim(p_draft->'nominee'->>'relation'), ''), nominee_relation),
      nominee_mobile = coalesce(nullif(trim(p_draft->'nominee'->>'mobile'), ''), nominee_mobile),
      nominee_address = coalesce(nullif(trim(p_draft->'nominee'->>'address'), ''), nominee_address),
      updated_at = now()
    WHERE id = v_customer_id;
  END IF;

  -- 4. Upsert Address (matches unique index customer_addresses_customer_type_uidx)
  IF p_draft->'address' IS NOT NULL THEN
    INSERT INTO public.customer_addresses (customer_id, address_type, line1, city, district, state, pincode)
    VALUES (
      v_customer_id,
      'current',
      coalesce(nullif(trim(p_draft->'address'->>'line1'), ''), ''),
      coalesce(nullif(trim(p_draft->'address'->>'city'), ''), ''),
      nullif(trim(p_draft->'address'->>'district'), ''),
      coalesce(nullif(trim(p_draft->'address'->>'state'), ''), 'Rajasthan'),
      coalesce(nullif(trim(p_draft->'address'->>'pincode'), ''), '')
    )
    ON CONFLICT (customer_id, address_type) DO UPDATE SET
      line1 = EXCLUDED.line1,
      city = EXCLUDED.city,
      district = EXCLUDED.district,
      state = EXCLUDED.state,
      pincode = EXCLUDED.pincode,
      updated_at = now();
  END IF;

  -- 5. Upsert Loan Application
  SELECT id INTO v_existing_id FROM public.loan_applications WHERE loan_id = v_loan_id LIMIT 1;

  IF v_existing_id IS NULL THEN
    INSERT INTO public.loan_applications (
      loan_id, packet_number, customer_id, branch_id, sales_person_id,
      status, case_type, previous_loan_id, previous_loan_closure_amount,
      gold_ownership, loan_amount, tenure_months, roi, interest_frequency, disbursal_mode,
      gold_rate_per_gram, remarks, total_gross_weight, total_stone_weight, total_net_weight,
      total_22c_weight, total_gold_value, ltv_percent, total_charges, net_disbursement,
      maturity_date, loan_date, submitted_at,
      nominee_name, nominee_relation, nominee_mobile, nominee_address
    ) VALUES (
      v_loan_id,
      v_packet_number,
      v_customer_id,
      v_branch_id,
      p_sales_person_id,
      v_status,
      v_case_type,
      v_prev_loan_id,
      v_prev_closure_amt,
      coalesce(nullif(trim(p_draft->'loan'->>'goldOwnership'), ''), 'Self-Purchased'),
      v_loan_amount,
      v_tenure,
      v_roi,
      v_interest_freq,
      v_disbursal_mode,
      v_rpg,
      nullif(trim(p_draft->'loan'->>'remarks'), ''),
      v_tot_gross,
      v_tot_stone,
      v_tot_net,
      v_tot_22c,
      v_tot_gold_val,
      v_ltv,
      v_tot_charges,
      round(greatest(0, v_loan_amount - v_tot_deductible_charges - v_prev_closure_amt), 2),
      (v_loan_date + (v_tenure * 30)),
      v_loan_date,
      CASE WHEN v_submit THEN now() ELSE NULL END,
      nullif(trim(p_draft->'nominee'->>'name'), ''),
      nullif(trim(p_draft->'nominee'->>'relation'), ''),
      nullif(trim(p_draft->'nominee'->>'mobile'), ''),
      nullif(trim(p_draft->'nominee'->>'address'), '')
    ) RETURNING id INTO v_application_id;
  ELSE
    v_application_id := v_existing_id;
    UPDATE public.loan_applications SET
      packet_number = v_packet_number,
      customer_id = v_customer_id,
      branch_id = v_branch_id,
      sales_person_id = p_sales_person_id,
      status = v_status,
      case_type = v_case_type,
      previous_loan_id = v_prev_loan_id,
      previous_loan_closure_amount = v_prev_closure_amt,
      gold_ownership = coalesce(nullif(trim(p_draft->'loan'->>'goldOwnership'), ''), 'Self-Purchased'),
      loan_amount = v_loan_amount,
      tenure_months = v_tenure,
      roi = v_roi,
      interest_frequency = v_interest_freq,
      disbursal_mode = v_disbursal_mode,
      gold_rate_per_gram = v_rpg,
      remarks = nullif(trim(p_draft->'loan'->>'remarks'), ''),
      total_gross_weight = v_tot_gross,
      total_stone_weight = v_tot_stone,
      total_net_weight = v_tot_net,
      total_22c_weight = v_tot_22c,
      total_gold_value = v_tot_gold_val,
      ltv_percent = v_ltv,
      total_charges = v_tot_charges,
      net_disbursement = round(greatest(0, v_loan_amount - v_tot_deductible_charges - v_prev_closure_amt), 2),
      maturity_date = (v_loan_date + (v_tenure * 30)),
      loan_date = v_loan_date,
      submitted_at = CASE WHEN v_submit THEN coalesce(submitted_at, now()) ELSE submitted_at END,
      nominee_name = nullif(trim(p_draft->'nominee'->>'name'), ''),
      nominee_relation = nullif(trim(p_draft->'nominee'->>'relation'), ''),
      nominee_mobile = nullif(trim(p_draft->'nominee'->>'mobile'), ''),
      nominee_address = nullif(trim(p_draft->'nominee'->>'address'), ''),
      updated_at = now()
    WHERE id = v_application_id;
  END IF;

  -- 6. Replace Ornaments
  DELETE FROM public.loan_assets WHERE loan_application_id = v_application_id;
  IF v_ornaments IS NOT NULL AND jsonb_array_length(v_ornaments) > 0 THEN
    v_sr := 0;
    FOR v_ornament IN SELECT * FROM jsonb_array_elements(v_ornaments)
    LOOP
      v_sr := v_sr + 1;
      v_gross := coalesce((v_ornament->>'grossWeight')::numeric, 0);
      v_stone := coalesce((v_ornament->>'stoneWeight')::numeric, 0);
      v_net := round(greatest(0, v_gross - v_stone)::numeric, 3);
      v_carat := coalesce((v_ornament->>'carat')::integer, 22);
      v_ornament_rpg := coalesce(nullif((v_ornament->>'ratePerGram')::numeric, 0), v_rpg);
      v_22c := round((v_net * (v_carat::numeric / 22.0))::numeric, 3);
      v_gold_val := round((v_22c * v_ornament_rpg)::numeric, 2);

      INSERT INTO public.loan_assets (
        loan_application_id, sr_no, item_name, other_ornament_name,
        carat, quantity, rate_per_gram, gross_weight, stone_weight,
        net_weight, weight_22c, amount
      ) VALUES (
        v_application_id,
        v_sr,
        coalesce(nullif(trim(v_ornament->>'itemName'), ''), 'Other'),
        nullif(trim(v_ornament->>'otherOrnamentName'), ''),
        v_carat,
        coalesce((v_ornament->>'quantity')::integer, 1),
        v_ornament_rpg,
        v_gross,
        v_stone,
        v_net,
        v_22c,
        v_gold_val
      );
    END LOOP;
  END IF;

  -- 7. Replace Charges
  DELETE FROM public.loan_charges WHERE loan_application_id = v_application_id;
  IF v_charges IS NOT NULL AND jsonb_array_length(v_charges) > 0 THEN
    FOR v_charge IN SELECT * FROM jsonb_array_elements(v_charges)
    LOOP
      v_charge_val := coalesce((v_charge->>'value')::numeric, 0);
      IF (v_charge->>'chargeType') = 'percentage' THEN
        v_charge_amt := round(((v_loan_amount * v_charge_val) / 100.0)::numeric, 2);
      ELSE
        v_charge_amt := round(v_charge_val, 2);
      END IF;

      INSERT INTO public.loan_charges (
        loan_application_id, charge_master_id, name, charge_type, value, amount, deduct_at_disbursement
      ) VALUES (
        v_application_id,
        nullif(trim(v_charge->>'chargeMasterId'), '')::uuid,
        coalesce(nullif(trim(v_charge->>'name'), ''), 'Charge'),
        coalesce(nullif(trim(v_charge->>'chargeType'), '')::public.charge_type, 'flat'::public.charge_type),
        v_charge_val,
        v_charge_amt,
        coalesce((v_charge->>'deductAtDisbursement')::boolean, true)
      );
    END LOOP;
  END IF;

  -- 8. Replace Bank Details
  DELETE FROM public.loan_bank_details WHERE loan_application_id = v_application_id;
  v_bank := p_draft->'bank';
  IF v_bank IS NOT NULL AND (v_bank->>'accountNumber') IS NOT NULL AND trim(v_bank->>'accountNumber') <> '' THEN
    INSERT INTO public.loan_bank_details (
      loan_application_id, bank_id, bank_name, branch_name, ifsc_code,
      account_number, account_holder_name
    ) VALUES (
      v_application_id,
      nullif(trim(v_bank->>'bankId'), '')::uuid,
      nullif(trim(v_bank->>'bankName'), ''),
      nullif(trim(v_bank->>'branchName'), ''),
      nullif(trim(v_bank->>'ifscCode'), ''),
      trim(v_bank->>'accountNumber'),
      nullif(trim(v_bank->>'accountHolderName'), '')
    );
  END IF;

  -- 9. Replace Photos
  DELETE FROM public.loan_asset_photos WHERE loan_application_id = v_application_id;
  v_photos := p_draft->'assetPhotos';
  IF v_photos IS NOT NULL AND jsonb_array_length(v_photos) > 0 THEN
    FOR v_photo IN SELECT * FROM jsonb_array_elements(v_photos)
    LOOP
      IF (v_photo->>'filePath') IS NOT NULL AND trim(v_photo->>'filePath') <> '' THEN
        INSERT INTO public.loan_asset_photos (loan_application_id, file_path, caption, uploaded_by)
        VALUES (
          v_application_id,
          trim(v_photo->>'filePath'),
          coalesce(nullif(trim(v_photo->>'caption'), ''), 'Ornament photo'),
          p_sales_person_id
        );
      END IF;
    END LOOP;
  END IF;

  -- 10. Replace KYC
  DELETE FROM public.customer_kyc WHERE customer_id = v_customer_id;
  v_kyc_items := p_draft->'kyc';
  IF v_kyc_items IS NOT NULL AND jsonb_array_length(v_kyc_items) > 0 THEN
    FOR v_kyc IN SELECT * FROM jsonb_array_elements(v_kyc_items)
    LOOP
      IF (v_kyc->>'documentType') IS NOT NULL AND trim(v_kyc->>'documentType') <> '' THEN
        INSERT INTO public.customer_kyc (
          customer_id, document_type, document_number, document_name, file_path
        ) VALUES (
          v_customer_id,
          trim(v_kyc->>'documentType'),
          coalesce(nullif(trim(v_kyc->>'documentNumber'), ''), '—'),
          nullif(trim(v_kyc->>'documentName'), ''),
          nullif(trim(v_kyc->>'filePath'), '')
        );
      END IF;
    END LOOP;
  END IF;

  -- 11. Audit Log Entry
  INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, after_data)
  VALUES (
    p_sales_person_id,
    CASE WHEN v_submit THEN 'loan_submitted' ELSE 'loan_drafted' END,
    'loan_applications',
    v_application_id::text,
    jsonb_build_object('loan_id', v_loan_id, 'status', v_status)
  );

  RETURN jsonb_build_object(
    'ok', true,
    'applicationId', v_application_id,
    'loanId', v_loan_id,
    'packetNumber', v_packet_number,
    'status', v_status
  );
END;
$function$;

GRANT EXECUTE ON FUNCTION public.rpc_submit_loan_application(uuid, jsonb) TO authenticated, service_role;
