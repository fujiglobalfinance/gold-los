-- ============================================================================
-- Fuji Gold Loan Management System — Migration 20260910000002
-- Phase 3 & 4: Authentication, RBAC & Storage Security Refinements
-- ============================================================================

-- 1. Ensure default seed RPG rate exists matching current active gold rate
INSERT INTO public.rpg_rates (rate_per_gram, carat, status)
SELECT 6500.00, 22, 'active'
WHERE NOT EXISTS (SELECT 1 FROM public.rpg_rates WHERE status = 'active');

-- 2. Enhanced RBAC Permission Check Functions
CREATE OR REPLACE FUNCTION public.check_user_permission(_user_id uuid, _code text)
RETURNS boolean
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Super user bypass check
  IF EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = 'super_user') THEN
    RETURN true;
  END IF;

  RETURN EXISTS (
    SELECT 1 FROM public.user_roles ur
    JOIN public.role_permissions rp ON rp.role = ur.role
    WHERE ur.user_id = _user_id AND rp.permission_code = _code
  );
END;
$$;

REVOKE ALL ON FUNCTION public.check_user_permission(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.check_user_permission(uuid, text) TO authenticated, service_role;

-- 3. Storage Bucket Security Policies Refinement for Signed URLs
-- Ensure buckets exist and RLS policies allow authenticated staff to read private signed objects
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES 
  ('loan-assets', 'loan-assets', false, 5242880, ARRAY['image/jpeg','image/png','image/webp']),
  ('customer-photos', 'customer-photos', false, 5242880, ARRAY['image/jpeg','image/png','image/webp']),
  ('kyc-documents', 'kyc-documents', false, 5242880, ARRAY['image/jpeg','image/png','image/webp','application/pdf']),
  ('loan-documents', 'loan-documents', false, 10485760, ARRAY['application/pdf'])
ON CONFLICT (id) DO UPDATE SET public = false;

-- Re-apply storage policies cleanly
DROP POLICY IF EXISTS "staff read loan files" ON storage.objects;
DROP POLICY IF EXISTS "staff upload loan files" ON storage.objects;
DROP POLICY IF EXISTS "staff update loan files" ON storage.objects;
DROP POLICY IF EXISTS "staff delete loan files" ON storage.objects;

CREATE POLICY "staff read loan files" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id IN ('loan-assets','customer-photos','kyc-documents','loan-documents') AND public.has_permission(auth.uid(),'loan.view'));

CREATE POLICY "staff upload loan files" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id IN ('loan-assets','customer-photos','kyc-documents','loan-documents') AND (public.has_permission(auth.uid(),'loan.create') OR public.has_permission(auth.uid(),'loan.edit')));

CREATE POLICY "staff update loan files" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id IN ('loan-assets','customer-photos','kyc-documents','loan-documents') AND public.has_permission(auth.uid(),'loan.edit'))
  WITH CHECK (bucket_id IN ('loan-assets','customer-photos','kyc-documents','loan-documents') AND public.has_permission(auth.uid(),'loan.edit'));

CREATE POLICY "staff delete loan files" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id IN ('loan-assets','customer-photos','kyc-documents','loan-documents') AND public.has_permission(auth.uid(),'loan.edit'));
