-- Alunify database setup
-- Where: Supabase dashboard > SQL Editor > New query. Paste all of this and click Run.
-- Run it once, on a new project. This file is not part of the website; do not upload it to GitHub Pages.

-- ============ Tables ============
create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  code text not null unique,
  status text not null default 'active' check (status in ('active','paused','terminated')),
  org_type text not null default 'grooming' check (org_type in ('grooming','vet','rescue')),
  created_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  org_id uuid references public.organizations(id) on delete cascade,
  email text not null,
  name text not null,
  role text not null check (role in ('owner','admin','staff')),
  status text not null default 'pending' check (status in ('pending','active','inactive','declined')),
  groomer boolean not null default false,
  skills text not null default '',
  small boolean not null default false,
  created_at timestamptz not null default now(),
  check ((role = 'owner' and org_id is null) or (role <> 'owner' and org_id is not null))
);
create index profiles_org_idx on public.profiles (org_id);

create table public.invites (
  id uuid primary key default gen_random_uuid(),
  org_id uuid references public.organizations(id) on delete cascade,
  email text not null,
  name text not null default '',
  role text not null check (role in ('owner','admin','staff')),
  groomer boolean not null default true,
  skills text not null default '',
  small boolean not null default false,
  created_at timestamptz not null default now(),
  check ((role = 'owner' and org_id is null) or (role <> 'owner' and org_id is not null))
);
create unique index invites_email_key on public.invites (lower(email));

-- One row per organization holds its pets, appointments, and sent messages.
create table public.org_data (
  org_id uuid primary key references public.organizations(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  version integer not null default 0,
  updated_by uuid,
  updated_at timestamptz not null default now()
);

create table public.audit_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor uuid,
  msg text not null
);

-- ============ Helper functions used by the access rules ============
create or replace function public.is_owner() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'owner' and status = 'active');
$$;

create or replace function public.my_org() returns uuid
language sql stable security definer set search_path = public as $$
  select org_id from public.profiles where id = auth.uid() and status = 'active';
$$;

create or replace function public.my_role() returns text
language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid() and status = 'active';
$$;

-- The caller's organization, but only while both the person and the organization are active.
create or replace function public.my_active_org() returns uuid
language sql stable security definer set search_path = public as $$
  select p.org_id from public.profiles p join public.organizations o on o.id = p.org_id
  where p.id = auth.uid() and p.status = 'active' and o.status = 'active';
$$;

-- ============ Access rules (row level security) ============
alter table public.organizations enable row level security;
alter table public.profiles enable row level security;
alter table public.invites enable row level security;
alter table public.org_data enable row level security;
alter table public.audit_log enable row level security;

create policy org_select on public.organizations for select to authenticated
  using (public.is_owner() or id = public.my_org());
create policy org_insert on public.organizations for insert to authenticated
  with check (public.is_owner());
create policy org_update on public.organizations for update to authenticated
  using (public.is_owner()) with check (public.is_owner());
create policy org_delete on public.organizations for delete to authenticated
  using (public.is_owner());

create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_owner() or (org_id is not null and org_id = public.my_active_org()));
-- No insert, update, or delete rules on profiles: changes go through the functions below.

create policy invites_select on public.invites for select to authenticated
  using (public.is_owner() or (org_id = public.my_active_org() and public.my_role() = 'admin'));
create policy invites_insert on public.invites for insert to authenticated
  with check (
    (public.is_owner() and role in ('admin','staff'))
    or (org_id = public.my_active_org() and public.my_role() = 'admin' and role = 'staff')
  );
create policy invites_delete on public.invites for delete to authenticated
  using (public.is_owner() or (org_id = public.my_active_org() and public.my_role() = 'admin'));

-- Only people in an active organization can read or write that organization's data.
-- The platform owner is deliberately not included, so client and pet details stay private.
create policy org_data_select on public.org_data for select to authenticated
  using (org_id = public.my_active_org());
create policy org_data_update on public.org_data for update to authenticated
  using (org_id = public.my_active_org()) with check (org_id = public.my_active_org());

create policy audit_select on public.audit_log for select to authenticated
  using (public.is_owner());
create policy audit_insert on public.audit_log for insert to authenticated
  with check (public.is_owner() and actor = auth.uid());

-- ============ Permissions ============
grant select, insert, update, delete on public.organizations to authenticated;
grant select on public.profiles to authenticated;
grant select, insert, delete on public.invites to authenticated;
grant select, update on public.org_data to authenticated;
grant select, insert on public.audit_log to authenticated;

-- ============ Every new organization gets an empty data row ============
create or replace function public.create_org_data() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.org_data (org_id) values (new.id);
  return new;
end $$;
create trigger org_data_on_create after insert on public.organizations
  for each row execute function public.create_org_data();

-- ============ Sign-up: invited email, or member code with approval ============
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  inv public.invites%rowtype;
  org public.organizations%rowtype;
  nm text;
  jc text;
begin
  nm := coalesce(nullif(trim(new.raw_user_meta_data->>'name'), ''), split_part(new.email, '@', 1));
  jc := upper(trim(coalesce(new.raw_user_meta_data->>'join_code', '')));

  select * into inv from public.invites where lower(email) = lower(new.email) limit 1;
  if found then
    insert into public.profiles (id, org_id, email, name, role, status, groomer, skills, small)
    values (new.id, inv.org_id, new.email, coalesce(nullif(inv.name, ''), nm), inv.role, 'active', inv.groomer, inv.skills, inv.small);
    delete from public.invites where id = inv.id;
  elsif jc <> '' then
    select * into org from public.organizations where code = jc and status = 'active';
    if not found then
      raise exception 'invalid member code';
    end if;
    insert into public.profiles (id, org_id, email, name, role, status, groomer)
    values (new.id, org.id, new.email, nm, 'staff', 'pending', false);
  else
    raise exception 'no invitation for this email';
  end if;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============ Admin and owner actions ============
-- An organization admin changes a team member. Admins can only manage staff in their own
-- organization, and cannot make anyone an admin (only the platform owner can, with an invitation).
create or replace function public.admin_set_member(
  uid uuid, new_name text, new_role text, new_groomer boolean,
  new_skills text, new_small boolean, new_status text
) returns void
language plpgsql security definer set search_path = public as $$
declare
  me public.profiles%rowtype;
  tgt public.profiles%rowtype;
begin
  select * into me from public.profiles where id = auth.uid() and status = 'active';
  if not found or me.role <> 'admin' then raise exception 'not allowed'; end if;
  if not exists (select 1 from public.organizations where id = me.org_id and status = 'active') then
    raise exception 'organization is not active';
  end if;
  select * into tgt from public.profiles where id = uid and org_id = me.org_id;
  if not found then raise exception 'person not found'; end if;
  if new_role is distinct from tgt.role then raise exception 'only the platform owner can change admin access'; end if;
  if tgt.role = 'admin' and tgt.id <> me.id then raise exception 'only the platform owner can change another admin'; end if;
  if tgt.status = 'declined' then raise exception 'this request was declined'; end if;
  if tgt.status = 'pending' then
    if new_status not in ('active','declined') then raise exception 'invalid status'; end if;
  else
    if new_status not in ('active','inactive') then raise exception 'invalid status'; end if;
    if tgt.id = me.id and new_status <> 'active' then raise exception 'you cannot deactivate yourself'; end if;
  end if;
  update public.profiles
     set name = left(trim(new_name), 120), groomer = new_groomer,
         skills = left(coalesce(new_skills, ''), 200), small = new_small, status = new_status
   where id = uid;
end $$;

create or replace function public.gen_code(nm text) returns text
language plpgsql set search_path = public as $$
declare
  pre text := rpad(upper(left(regexp_replace(coalesce(nm, ''), '[^A-Za-z]', '', 'g'), 4)), 4, 'X');
  alpha text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  c text;
  i int;
begin
  loop
    c := pre || '-';
    for i in 1..4 loop
      c := c || substr(alpha, 1 + floor(random() * length(alpha))::int, 1);
    end loop;
    exit when not exists (select 1 from public.organizations where code = c);
  end loop;
  return c;
end $$;

create or replace function public.admin_new_code() returns text
language plpgsql security definer set search_path = public as $$
declare me public.profiles%rowtype; o public.organizations%rowtype; c text;
begin
  select * into me from public.profiles where id = auth.uid() and status = 'active';
  if not found or me.role <> 'admin' then raise exception 'not allowed'; end if;
  select * into o from public.organizations where id = me.org_id and status = 'active';
  if not found then raise exception 'organization is not active'; end if;
  c := public.gen_code(o.name);
  update public.organizations set code = c where id = o.id;
  return c;
end $$;

create or replace function public.owner_wipe_org(target uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_owner() then raise exception 'not allowed'; end if;
  update public.org_data set data = '{}'::jsonb, version = version + 1, updated_at = now() where org_id = target;
end $$;

revoke all on function public.is_owner() from public, anon;
revoke all on function public.my_org() from public, anon;
revoke all on function public.my_role() from public, anon;
revoke all on function public.my_active_org() from public, anon;
revoke all on function public.gen_code(text) from public, anon, authenticated;
revoke all on function public.admin_set_member(uuid, text, text, boolean, text, boolean, text) from public, anon;
revoke all on function public.admin_new_code() from public, anon;
revoke all on function public.owner_wipe_org(uuid) from public, anon;
grant execute on function public.is_owner() to authenticated;
grant execute on function public.my_org() to authenticated;
grant execute on function public.my_role() to authenticated;
grant execute on function public.my_active_org() to authenticated;
grant execute on function public.admin_set_member(uuid, text, text, boolean, text, boolean, text) to authenticated;
grant execute on function public.admin_new_code() to authenticated;
grant execute on function public.owner_wipe_org(uuid) to authenticated;

-- ============ Live updates between devices ============
do $$ begin alter publication supabase_realtime add table public.org_data; exception when duplicate_object then null; end $$;
do $$ begin alter publication supabase_realtime add table public.profiles; exception when duplicate_object then null; end $$;
do $$ begin alter publication supabase_realtime add table public.organizations; exception when duplicate_object then null; end $$;

-- ============ STEP 2: make yourself the platform owner ============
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

-- Run this separately, after the setup above succeeds. Replace the email with yours, then run it.
-- Then open the site, choose "Create account", and sign up with that same email.
--
-- insert into public.invites (email, name, role, groomer)
-- values ('you@example.com', 'Platform Owner', 'owner', false);
