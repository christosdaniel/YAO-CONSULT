-- Storage deletes only rows the caller can select, so managers need a select policy to remove photo files.
create policy "managers see product photos" on storage.objects for select to authenticated
  using (bucket_id = 'product-photos' and (select private.can_manage()));
