import fs from "fs";

const baseContent = fs.readFileSync("docs/phase12.3-remote-deployment.sql", "utf-8");

const storageSql = `

-- ============================================================================
-- STORAGE BUCKETS & STORAGE RLS POLICIES
-- ============================================================================

INSERT INTO storage.buckets (id, name, public, avif_autodetection, file_size_limit, allowed_mime_types)
VALUES 
  ('customer-photos', 'customer-photos', false, false, 10485760, ARRAY['image/jpeg', 'image/png']),
  ('loan-assets', 'loan-assets', false, false, 10485760, ARRAY['image/jpeg', 'image/png']),
  ('kyc-documents', 'kyc-documents', false, false, 15728640, ARRAY['image/jpeg', 'image/png', 'application/pdf']),
  ('loan-documents', 'loan-documents', false, false, 20971520, ARRAY['image/jpeg', 'image/png', 'application/pdf'])
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "staff read customer photos" ON storage.objects;
CREATE POLICY "staff read customer photos" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'customer-photos');

DROP POLICY IF EXISTS "staff upload customer photos" ON storage.objects;
CREATE POLICY "staff upload customer photos" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'customer-photos');

DROP POLICY IF EXISTS "staff read loan assets" ON storage.objects;
CREATE POLICY "staff read loan assets" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'loan-assets');

DROP POLICY IF EXISTS "staff upload loan assets" ON storage.objects;
CREATE POLICY "staff upload loan assets" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'loan-assets');

DROP POLICY IF EXISTS "staff delete loan assets" ON storage.objects;
CREATE POLICY "staff delete loan assets" ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'loan-assets');

DROP POLICY IF EXISTS "staff read kyc docs" ON storage.objects;
CREATE POLICY "staff read kyc docs" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'kyc-documents');

DROP POLICY IF EXISTS "staff upload kyc docs" ON storage.objects;
CREATE POLICY "staff upload kyc docs" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'kyc-documents');

DROP POLICY IF EXISTS "staff read loan docs" ON storage.objects;
CREATE POLICY "staff read loan docs" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'loan-documents');

DROP POLICY IF EXISTS "staff upload loan docs" ON storage.objects;
CREATE POLICY "staff upload loan docs" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'loan-documents');

`;

const header = `-- ============================================================================
-- FUJI GLOBAL FINANCE — GOLD LOAN MANAGEMENT SYSTEM
-- Fresh-Install Production Database Deployment Package
-- Target Engine: PostgreSQL 15+ / Supabase PostgreSQL
-- Version: Phase 12.3 Production Release
-- Idempotent, Additive, and Safe for Fresh Supabase Database Setup
-- ============================================================================

`;

const fullSql = header + baseContent + storageSql;

fs.writeFileSync("docs/fuji-gold-loan-production.sql", fullSql, "utf-8");
console.log(`Generated docs/fuji-gold-loan-production.sql (${fullSql.length} bytes).`);
