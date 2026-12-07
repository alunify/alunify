-- Alunify update: organization types (grooming, vet, rescue) and vaccine record uploads.
-- Run this once in Supabase: SQL Editor > New query > paste > Run. It is safe to run twice.

alter table public.organizations add column if not exists org_type text not null default 'grooming' check (org_type in ('grooming','vet','rescue'));

-- Vaccine record files: private Storage bucket. Each file lives in a folder named after the organization,
-- and the policies below only let people in that organization read, add or remove files in their own folder.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('vax-records', 'vax-records', false, 8388608,
  array['image/jpeg','image/png','image/webp','image/heic','application/pdf'])
on conflict (id) do nothing;

drop policy if exists "vax records read" on storage.objects;
drop policy if exists "vax records add" on storage.objects;
drop policy if exists "vax records remove" on storage.objects;
create policy "vax records read" on storage.objects for select to authenticated
  using (bucket_id = 'vax-records' and (storage.foldername(name))[1] = public.my_active_org()::text);
create policy "vax records add" on storage.objects for insert to authenticated
  with check (bucket_id = 'vax-records' and (storage.foldername(name))[1] = public.my_active_org()::text);
create policy "vax records remove" on storage.objects for delete to authenticated
  using (bucket_id = 'vax-records' and (storage.foldername(name))[1] = public.my_active_org()::text);
