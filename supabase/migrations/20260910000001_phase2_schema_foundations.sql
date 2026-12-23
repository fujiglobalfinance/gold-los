-- ============================================================================
-- Fuji Gold Loan Management System — Migration 20260910000001
-- Phase 2: Core Database Schema Foundations & Extensions
-- ============================================================================

-- 1. Rate Per Gram (RPG) Master & History Table
CREATE TABLE IF NOT EXISTS public.rpg_rates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  rate_per_gram numeric(12,2) NOT NULL CHECK (rate_per_gram > 0),
  carat integer NOT NULL DEFAULT 22 CHECK (carat BETWEEN 1 AND 24),
  effective_from timestamptz NOT NULL DEFAULT now(),
  effective_to timestamptz,
  status public.record_status NOT NULL DEFAULT 'active',
  created_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS rpg_rates_active_idx ON public.rpg_rates (status, effective_from DESC);
GRANT SELECT, INSERT, UPDATE ON public.rpg_rates TO authenticated;
GRANT ALL ON public.rpg_rates TO service_role;
ALTER TABLE public.rpg_rates ENABLE ROW LEVEL SECURITY;

CREATE POLICY "staff read rpg rates" ON public.rpg_rates FOR SELECT TO authenticated USING (true);
CREATE POLICY "super user write rpg rates" ON public.rpg_rates FOR ALL TO authenticated USING (public.is_super_user()) WITH CHECK (public.is_super_user());

-- Helper function to fetch current active RPG rate
CREATE OR REPLACE FUNCTION public.current_rpg_rate()
RETURNS numeric
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT rate_per_gram FROM public.rpg_rates
  WHERE status = 'active'
    AND effective_from <= now()
    AND (effective_to IS NULL OR effective_to > now())
  ORDER BY effective_from DESC LIMIT 1
$$;

REVOKE ALL ON FUNCTION public.current_rpg_rate() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.current_rpg_rate() TO authenticated, service_role;

-- 2. Loan Asset Release Log (Part Release Tracking)
CREATE TABLE IF NOT EXISTS public.loan_asset_releases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  loan_application_id uuid NOT NULL REFERENCES public.loan_applications(id) ON DELETE CASCADE,
  asset_id uuid NOT NULL REFERENCES public.loan_assets(id) ON DELETE CASCADE,
  released_by uuid NOT NULL REFERENCES auth.users(id),
  release_date timestamptz NOT NULL DEFAULT now(),
  reason text,
  reference_transaction_id uuid REFERENCES public.loan_transactions(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS loan_asset_releases_loan_idx ON public.loan_asset_releases (loan_application_id);
GRANT SELECT, INSERT ON public.loan_asset_releases TO authenticated;
GRANT ALL ON public.loan_asset_releases TO service_role;
ALTER TABLE public.loan_asset_releases ENABLE ROW LEVEL SECURITY;

CREATE POLICY "read asset releases" ON public.loan_asset_releases FOR SELECT TO authenticated
  USING (public.can_view_loan(loan_application_id));
CREATE POLICY "create asset releases" ON public.loan_asset_releases FOR INSERT TO authenticated
  WITH CHECK (public.has_permission(auth.uid(), 'repayment.create'));

-- Add asset release status column to loan_assets if not exists
ALTER TABLE public.loan_assets ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'pledged' CHECK (status IN ('pledged', 'released'));

-- 3. Loan Renewals Lineage Table
CREATE TABLE IF NOT EXISTS public.loan_renewals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  old_loan_application_id uuid NOT NULL REFERENCES public.loan_applications(id),
  new_loan_application_id uuid NOT NULL REFERENCES public.loan_applications(id),
  renewed_by uuid NOT NULL REFERENCES auth.users(id),
  renewal_date timestamptz NOT NULL DEFAULT now(),
  reason text,
  reference text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (old_loan_application_id, new_loan_application_id)
);

CREATE INDEX IF NOT EXISTS loan_renewals_old_idx ON public.loan_renewals (old_loan_application_id);
CREATE INDEX IF NOT EXISTS loan_renewals_new_idx ON public.loan_renewals (new_loan_application_id);
GRANT SELECT, INSERT ON public.loan_renewals TO authenticated;
GRANT ALL ON public.loan_renewals TO service_role;
ALTER TABLE public.loan_renewals ENABLE ROW LEVEL SECURITY;

CREATE POLICY "read renewals" ON public.loan_renewals FOR SELECT TO authenticated
  USING (public.can_view_loan(old_loan_application_id) OR public.can_view_loan(new_loan_application_id));
CREATE POLICY "create renewals" ON public.loan_renewals FOR INSERT TO authenticated
  WITH CHECK (public.has_permission(auth.uid(), 'loan.create'));

-- 4. Formal Audit Log Tables for Loan Approvals & Disbursements
CREATE TABLE IF NOT EXISTS public.loan_approvals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  loan_application_id uuid NOT NULL REFERENCES public.loan_applications(id) ON DELETE CASCADE,
  decision text NOT NULL CHECK (decision IN ('approve', 'reject')),
  sanctioned_amount numeric(14,2),
  roi numeric(6,3),
  tenure_months integer,
  remarks text,
  decided_by uuid NOT NULL REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS loan_approvals_loan_idx ON public.loan_approvals (loan_application_id);
GRANT SELECT, INSERT ON public.loan_approvals TO authenticated;
GRANT ALL ON public.loan_approvals TO service_role;
ALTER TABLE public.loan_approvals ENABLE ROW LEVEL SECURITY;

CREATE POLICY "read approvals" ON public.loan_approvals FOR SELECT TO authenticated
  USING (public.can_view_loan(loan_application_id));
CREATE POLICY "create approvals" ON public.loan_approvals FOR INSERT TO authenticated
  WITH CHECK (public.has_permission(auth.uid(), 'loan.approve'));

CREATE TABLE IF NOT EXISTS public.loan_disbursements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  loan_application_id uuid NOT NULL REFERENCES public.loan_applications(id) ON DELETE CASCADE,
  disbursed_amount numeric(14,2) NOT NULL CHECK (disbursed_amount > 0),
  disbursal_mode public.disbursal_mode NOT NULL,
  reference text,
  cash_denominations jsonb DEFAULT '[]'::jsonb,
  disbursed_by uuid NOT NULL REFERENCES auth.users(id),
  disbursed_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS loan_disbursements_loan_idx ON public.loan_disbursements (loan_application_id);
GRANT SELECT, INSERT ON public.loan_disbursements TO authenticated;
GRANT ALL ON public.loan_disbursements TO service_role;
ALTER TABLE public.loan_disbursements ENABLE ROW LEVEL SECURITY;

CREATE POLICY "read disbursements" ON public.loan_disbursements FOR SELECT TO authenticated
  USING (public.can_view_loan(loan_application_id));
CREATE POLICY "create disbursements" ON public.loan_disbursements FOR INSERT TO authenticated
  WITH CHECK (public.has_permission(auth.uid(), 'loan.disburse'));

-- 5. Extend Transaction Ledger with Cash Denominations
ALTER TABLE public.loan_transactions ADD COLUMN IF NOT EXISTS cash_denominations jsonb DEFAULT '[]'::jsonb;

-- 6. Name Normalization Trigger for Customers
CREATE OR REPLACE FUNCTION public.normalize_customer_names()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.first_name IS NOT NULL THEN
    NEW.first_name = initcap(trim(NEW.first_name));
  END IF;
  IF NEW.middle_name IS NOT NULL THEN
    NEW.middle_name = initcap(trim(NEW.middle_name));
  END IF;
  IF NEW.last_name IS NOT NULL THEN
    NEW.last_name = initcap(trim(NEW.last_name));
  END IF;
  IF NEW.father_name IS NOT NULL THEN
    NEW.father_name = initcap(trim(NEW.father_name));
  END IF;
  IF NEW.mother_name IS NOT NULL THEN
    NEW.mother_name = initcap(trim(NEW.mother_name));
  END IF;
  IF NEW.spouse_name IS NOT NULL THEN
    NEW.spouse_name = initcap(trim(NEW.spouse_name));
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS customers_normalize_names ON public.customers;
CREATE TRIGGER customers_normalize_names
  BEFORE INSERT OR UPDATE ON public.customers
  FOR EACH ROW
  EXECUTE FUNCTION public.normalize_customer_names();

-- 7. Gold Valuation & Calculation Stored Functions
CREATE OR REPLACE FUNCTION public.calculate_asset_net_weight(_gross numeric, _stone numeric)
RETURNS numeric
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT GREATEST(0, round(coalesce(_gross, 0) - coalesce(_stone, 0), 3))
$$;

CREATE OR REPLACE FUNCTION public.calculate_asset_22c_weight(_net_weight numeric, _carat integer)
RETURNS numeric
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT round((coalesce(_net_weight, 0) * coalesce(_carat, 22)::numeric) / 22.0, 3)
$$;

CREATE OR REPLACE FUNCTION public.calculate_asset_amount(_weight_22c numeric, _rpg numeric)
RETURNS numeric
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT round(coalesce(_weight_22c, 0) * coalesce(_rpg, 0), 2)
$$;

REVOKE ALL ON FUNCTION public.calculate_asset_net_weight(numeric, numeric) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.calculate_asset_22c_weight(numeric, integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.calculate_asset_amount(numeric, numeric) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.calculate_asset_net_weight(numeric, numeric) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.calculate_asset_22c_weight(numeric, integer) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.calculate_asset_amount(numeric, numeric) TO authenticated, service_role;
