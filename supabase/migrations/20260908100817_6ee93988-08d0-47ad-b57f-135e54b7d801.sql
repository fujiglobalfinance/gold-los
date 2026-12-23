UPDATE public.charge_master SET status = 'inactive', updated_at = now() WHERE name ILIKE '%document%';

INSERT INTO public.charge_master (name, charge_type, value, deduct_at_disbursement, status)
SELECT 'Processing Fees', 'percentage', 0.5, true, 'active'
WHERE NOT EXISTS (SELECT 1 FROM public.charge_master WHERE name ILIKE '%processing%');

INSERT INTO public.charge_master (name, charge_type, value, deduct_at_disbursement, status)
SELECT 'Renewal Charges', 'percentage', 0.25, true, 'active'
WHERE NOT EXISTS (SELECT 1 FROM public.charge_master WHERE name ILIKE '%renewal%');

UPDATE public.charge_master SET status = 'active', charge_type = 'percentage', updated_at = now()
WHERE name ILIKE '%processing%' OR name ILIKE '%renewal%';

CREATE UNIQUE INDEX IF NOT EXISTS loan_applications_loan_id_key ON public.loan_applications (loan_id);
CREATE UNIQUE INDEX IF NOT EXISTS loan_applications_packet_number_key ON public.loan_applications (packet_number);