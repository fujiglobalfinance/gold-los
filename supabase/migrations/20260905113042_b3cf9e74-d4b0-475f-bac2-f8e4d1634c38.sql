create policy "staff read loan files" on storage.objects for select to authenticated
  using (bucket_id in ('loan-assets','customer-photos','kyc-documents') and public.has_permission(auth.uid(),'loan.view'));
create policy "staff upload loan files" on storage.objects for insert to authenticated
  with check (bucket_id in ('loan-assets','customer-photos','kyc-documents') and public.has_permission(auth.uid(),'loan.create'));
create policy "staff update loan files" on storage.objects for update to authenticated
  using (bucket_id in ('loan-assets','customer-photos','kyc-documents') and public.has_permission(auth.uid(),'loan.edit'))
  with check (bucket_id in ('loan-assets','customer-photos','kyc-documents') and public.has_permission(auth.uid(),'loan.edit'));
create policy "staff delete loan files" on storage.objects for delete to authenticated
  using (bucket_id in ('loan-assets','customer-photos','kyc-documents') and public.has_permission(auth.uid(),'loan.edit'));