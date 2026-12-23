# Fuji Gold Loan Management System — Storage Security Architecture

**Project:** Fuji Global Finance  
**Date:** September 10, 2026

---

## Private Storage Buckets

All sensitive binary assets and documents are stored exclusively in **private** Supabase Storage buckets. No bucket is public.

| Bucket Name       | Public?   | Max File Size | Allowed MIME Types                           | File Path Structure                             |
| ----------------- | --------- | ------------- | -------------------------------------------- | ----------------------------------------------- |
| `customer-photos` | **FALSE** | 5 MB          | `image/jpeg`, `image/png`, `image/webp`      | `customers/{customer_id}/photo/{file_id}.jpg`   |
| `kyc-documents`   | **FALSE** | 5 MB          | `image/jpeg`, `image/png`, `application/pdf` | `customers/{customer_id}/kyc/{document_id}.pdf` |
| `loan-assets`     | **FALSE** | 5 MB          | `image/jpeg`, `image/png`, `image/webp`      | `loans/{loan_id}/gold/{asset_id}/{file_id}.jpg` |
| `loan-documents`  | **FALSE** | 5 MB          | `application/pdf`                            | `loans/{loan_id}/documents/{doc_id}.pdf`        |

---

## Signed URL Access Pattern

1. Frontend components never receive public HTTP URLs for storage objects.
2. When viewing customer photos, KYC documents, or ornament images, TanStack Start server functions generate temporary **Signed URLs** with a strict 15-minute expiration time using `supabaseAdmin.storage.from(bucket).createSignedUrl(path, 900)`.
3. Client browser renders preview via signed URL without exposing permanent access tokens.
