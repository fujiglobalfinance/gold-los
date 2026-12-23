ALTER TABLE public.gold_rates ADD COLUMN IF NOT EXISTS rate_per_gram_24k numeric;

CREATE OR REPLACE FUNCTION public.current_gold_rates()
RETURNS TABLE (rate_22k numeric, rate_24k numeric, effective_from timestamptz)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  select gr.rate_per_gram, gr.rate_per_gram_24k, gr.effective_from
  from public.gold_rates gr
  where gr.status = 'active'
    and gr.effective_from <= now()
    and (gr.effective_to is null or gr.effective_to > now())
  order by gr.effective_from desc
  limit 1
$$;

REVOKE ALL ON FUNCTION public.current_gold_rates() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.current_gold_rates() TO authenticated, service_role;

INSERT INTO public.system_settings (key, value, description) VALUES
  ('processing_fee_percent', '0.5'::jsonb, 'Processing fee as a percentage of loan amount'),
  ('renewal_fee_percent', '0.25'::jsonb, 'Renewal fee as a percentage of loan amount'),
  ('gst_percent', '18'::jsonb, 'GST percentage applied on fees'),
  ('default_branch_name', '"Bhilwara Head Office"'::jsonb, 'Default branch preselected on new loans')
ON CONFLICT (key) DO NOTHING;