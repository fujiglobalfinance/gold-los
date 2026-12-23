-- ============================================================================
-- Fuji Gold Loan Management System — Migration 20260910000009
-- Phase 10: Part Release of Pledged Gold Assets Hardening
-- ============================================================================

-- 1. Add Asset Release Status and Metadata Columns to loan_assets
ALTER TABLE public.loan_assets
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'pledged',
  ADD COLUMN IF NOT EXISTS released_at timestamptz,
  ADD COLUMN IF NOT EXISTS released_by uuid REFERENCES auth.users(id),
  ADD COLUMN IF NOT EXISTS release_reason text,
  ADD COLUMN IF NOT EXISTS release_reference text;

CREATE INDEX IF NOT EXISTS loan_assets_status_idx ON public.loan_assets(loan_application_id, status);


-- 2. Create Immutable Loan Asset Releases Snapshot Table
CREATE TABLE IF NOT EXISTS public.loan_asset_releases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  loan_application_id uuid NOT NULL REFERENCES public.loan_applications(id) ON DELETE CASCADE,
  asset_id uuid NOT NULL REFERENCES public.loan_assets(id),
  item_name text NOT NULL,
  other_ornament_name text,
  carat integer NOT NULL,
  quantity integer NOT NULL,
  gross_weight numeric(12,3) NOT NULL,
  stone_weight numeric(12,3) NOT NULL,
  net_weight numeric(12,3) NOT NULL,
  weight_22c numeric(12,3) NOT NULL,
  rate_per_gram numeric(12,2) NOT NULL,
  gold_value numeric(14,2) NOT NULL,
  release_date date NOT NULL DEFAULT current_date,
  released_by uuid NOT NULL REFERENCES auth.users(id),
  reason text,
  reference text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS lar_loan_idx ON public.loan_asset_releases(loan_application_id);
CREATE INDEX IF NOT EXISTS lar_asset_idx ON public.loan_asset_releases(asset_id);

GRANT SELECT ON public.loan_asset_releases TO authenticated;
GRANT ALL ON public.loan_asset_releases TO service_role;

ALTER TABLE public.loan_asset_releases ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "asset releases update block" ON public.loan_asset_releases;
DROP POLICY IF EXISTS "asset releases delete block" ON public.loan_asset_releases;

CREATE POLICY "asset releases update block"
  ON public.loan_asset_releases FOR UPDATE TO authenticated USING (false) WITH CHECK (false);

CREATE POLICY "asset releases delete block"
  ON public.loan_asset_releases FOR DELETE TO authenticated USING (false);


-- 3. Atomic Server-Authoritative Part Release RPC Procedure
CREATE OR REPLACE FUNCTION public.rpc_release_loan_assets(
  p_application_id uuid,
  p_asset_ids uuid[],
  p_user_id uuid,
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
  v_loan public.loan_applications%ROWTYPE;
  v_asset public.loan_assets%ROWTYPE;
  v_principal_repaid numeric := 0;
  v_outstanding_principal numeric;
  v_rem_gold_val numeric := 0;
  v_rem_gross numeric := 0;
  v_rem_stone numeric := 0;
  v_rem_net numeric := 0;
  v_rem_22c numeric := 0;
  v_releasing_count integer := 0;
  v_remaining_count integer := 0;
  v_clean_reason text;
  v_clean_ref text;
  v_asset_id uuid;
BEGIN
  -- Authenticated User Identity Check
  v_acting_user := public.validate_user_identity(p_user_id);

  -- RBAC Permission Check
  IF NOT public.has_permission(v_acting_user, 'loan.edit') THEN
    RAISE EXCEPTION 'You do not have permission to release ornaments.';
  END IF;

  IF p_asset_ids IS NULL OR array_length(p_asset_ids, 1) = 0 THEN
    RAISE EXCEPTION 'At least one ornament must be selected for release.';
  END IF;

  -- Row Locking on Parent Loan Application
  SELECT * INTO v_loan FROM public.loan_applications WHERE id = p_application_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Loan application not found.';
  END IF;

  IF v_loan.status NOT IN ('active', 'disbursed', 'partially_paid') THEN
    RAISE EXCEPTION 'Ornaments cannot be released for loans in status %.', v_loan.status;
  END IF;

  v_clean_reason := nullif(trim(p_reason), '');
  v_clean_ref := nullif(trim(p_reference), '');

  -- Validate and Lock Releasing Assets
  FOREACH v_asset_id IN ARRAY p_asset_ids LOOP
    SELECT * INTO v_asset FROM public.loan_assets
    WHERE id = v_asset_id AND loan_application_id = p_application_id FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Ornament % does not belong to this loan application.', v_asset_id;
    END IF;

    IF v_asset.status = 'released' THEN
      RAISE EXCEPTION 'Ornament "%" (%) is already released.', v_asset.item_name, v_asset_id;
    END IF;
  END LOOP;

  -- Calculate Remaining Pledged Assets Count
  SELECT count(*) INTO v_remaining_count
  FROM public.loan_assets
  WHERE loan_application_id = p_application_id
    AND status = 'pledged'
    AND id != ALL(p_asset_ids);

  IF v_remaining_count = 0 THEN
    RAISE EXCEPTION 'All ornaments cannot be released. Foreclose the loan instead.';
  END IF;

  -- Calculate Current Outstanding Principal from Immutable Ledger
  SELECT coalesce(SUM(lta.principal), 0) INTO v_principal_repaid
  FROM public.loan_transactions lt
  JOIN public.loan_transaction_allocations lta ON lta.transaction_id = lt.id
  WHERE lt.loan_application_id = p_application_id;

  v_outstanding_principal := GREATEST(0, round(v_loan.loan_amount - v_principal_repaid, 2));

  -- Calculate Remaining Collateral Totals
  SELECT
    coalesce(SUM(amount), 0),
    coalesce(SUM(gross_weight), 0),
    coalesce(SUM(stone_weight), 0),
    coalesce(SUM(net_weight), 0),
    coalesce(SUM(weight_22c), 0)
  INTO
    v_rem_gold_val,
    v_rem_gross,
    v_rem_stone,
    v_rem_net,
    v_rem_22c
  FROM public.loan_assets
  WHERE loan_application_id = p_application_id
    AND status = 'pledged'
    AND id != ALL(p_asset_ids);

  -- Collateral Sufficiency Rule: Remaining Collateral Value >= Outstanding Principal
  IF v_outstanding_principal > round(v_rem_gold_val, 2) THEN
    RAISE EXCEPTION 'The ornaments left with us (₹%) would be worth less than the outstanding principal (₹%). Collect a part payment first.', v_rem_gold_val, v_outstanding_principal;
  END IF;

  -- Process Releases: Snapshot to loan_asset_releases and Update status to 'released'
  FOREACH v_asset_id IN ARRAY p_asset_ids LOOP
    SELECT * INTO v_asset FROM public.loan_assets WHERE id = v_asset_id;

    INSERT INTO public.loan_asset_releases (
      loan_application_id, asset_id, item_name, other_ornament_name, carat, quantity,
      gross_weight, stone_weight, net_weight, weight_22c, rate_per_gram, gold_value,
      released_by, reason, reference
    ) VALUES (
      p_application_id, v_asset.id, v_asset.item_name, v_asset.other_ornament_name, v_asset.carat, v_asset.quantity,
      v_asset.gross_weight, v_asset.stone_weight, v_asset.net_weight, v_asset.weight_22c, v_asset.rate_per_gram, v_asset.amount,
      v_acting_user, v_clean_reason, v_clean_ref
    );

    UPDATE public.loan_assets SET
      status = 'released',
      released_at = now(),
      released_by = v_acting_user,
      release_reason = v_clean_reason,
      release_reference = v_clean_ref
    WHERE id = v_asset_id;

    v_releasing_count := v_releasing_count + 1;
  END LOOP;

  -- Update Loan Application Collateral Header Totals
  UPDATE public.loan_applications SET
    total_gross_weight = round(v_rem_gross, 3),
    total_stone_weight = round(v_rem_stone, 3),
    total_net_weight = round(v_rem_net, 3),
    total_22c_weight = round(v_rem_22c, 3),
    total_gold_value = round(v_rem_gold_val, 2),
    ltv_percent = CASE WHEN v_rem_gold_val > 0 THEN round((v_outstanding_principal / v_rem_gold_val) * 100, 2) ELSE 0 END,
    updated_at = now()
  WHERE id = p_application_id;

  -- Record Permanent Audit Trail Entry
  INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, after_data)
  VALUES (
    v_acting_user, 'ornaments_released', 'loan_applications', p_application_id::text,
    jsonb_build_object('releasedAssetIds', p_asset_ids, 'releasedCount', v_releasing_count, 'remainingGoldValue', v_rem_gold_val, 'reason', v_clean_reason, 'reference', v_clean_ref)
  );

  RETURN jsonb_build_object(
    'ok', true,
    'message', v_releasing_count || ' ornament(s) released successfully.',
    'releasedCount', v_releasing_count,
    'remainingGoldValue', v_rem_gold_val,
    'outstandingPrincipal', v_outstanding_principal
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_release_loan_assets(uuid, uuid[], uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_release_loan_assets(uuid, uuid[], uuid, text, text) TO authenticated, service_role;
