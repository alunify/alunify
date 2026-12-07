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

-- ============ Partner clinics and referrals ============
-- Clinics become partners when an admin enters the other clinic's partner code. A partner can send the other a request (a referral).
-- Only the referral itself is shared, never the rest of either organization's data.
create table if not exists public.partnerships (
  org_a uuid not null references public.organizations(id) on delete cascade,
  org_b uuid not null references public.organizations(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (org_a, org_b),
  check (org_a < org_b)
);
alter table public.partnerships enable row level security;

create table if not exists public.referrals (
  id uuid primary key default gen_random_uuid(),
  from_org uuid not null references public.organizations(id) on delete cascade,
  to_org uuid not null references public.organizations(id) on delete cascade,
  from_name text not null,
  to_name text not null,
  status text not null default 'pending' check (status in ('pending','accepted','declined','cancelled')),
  work_status text not null default 'Requested',
  work_note text not null default '',
  sched_date date,
  sched_start integer,
  reply_note text not null default '',
  payload jsonb not null,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.referrals enable row level security;
drop policy if exists "orgs read their referrals" on public.referrals;
create policy "orgs read their referrals" on public.referrals for select
  using (from_org = public.my_active_org() or to_org = public.my_active_org());
revoke insert, update, delete on public.referrals from anon, authenticated;
revoke insert, update, delete on public.partnerships from anon, authenticated;

create or replace function public.my_partners() returns table(id uuid, name text, org_type text)
language sql stable security definer set search_path = public as $$
  select o.id, o.name, o.org_type from public.organizations o
  where o.status = 'active' and public.my_active_org() is not null and exists (
    select 1 from public.partnerships p
    where (p.org_a = public.my_active_org() and p.org_b = o.id) or (p.org_b = public.my_active_org() and p.org_a = o.id));
$$;

create or replace function public.referral_send(p_to uuid, p_payload jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid := public.my_active_org(); v_id uuid; fn text; tn text;
begin
  if me is null then raise exception 'not allowed'; end if;
  if length(p_payload::text) > 20000 then raise exception 'request is too large'; end if;
  if not exists (select 1 from public.my_partners() mp where mp.id = p_to) then raise exception 'That clinic is not a linked partner'; end if;
  select name into fn from public.organizations where id = me;
  select name into tn from public.organizations where id = p_to;
  insert into public.referrals (from_org, to_org, from_name, to_name, payload, created_by)
  values (me, p_to, fn, tn, p_payload, auth.uid()) returning id into v_id;
  return v_id;
end $$;

create or replace function public.referral_respond(p_id uuid, p_accept boolean, p_note text, p_date date default null, p_start integer default null) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := public.my_active_org();
begin
  if me is null then raise exception 'not allowed'; end if;
  update public.referrals set status = case when p_accept then 'accepted' else 'declined' end,
    work_status = case when p_accept then 'Booked' else 'Declined' end,
    reply_note = left(coalesce(p_note, ''), 500),
    sched_date = case when p_accept then p_date else null end,
    sched_start = case when p_accept then p_start else null end, updated_at = now()
  where id = p_id and to_org = me and status = 'pending';
  if not found then raise exception 'request not found or already answered'; end if;
end $$;

create or replace function public.referral_progress(p_id uuid, p_work text, p_note text) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := public.my_active_org();
begin
  if me is null then raise exception 'not allowed'; end if;
  if p_work not in ('Booked','Confirmed','Checked in','In progress','Ready','Completed','No-show','Cancelled') then raise exception 'bad status'; end if;
  update public.referrals set work_status = p_work,
    work_note = case when p_note is null then work_note else left(p_note, 1000) end, updated_at = now()
  where id = p_id and to_org = me and status = 'accepted';
  if not found then raise exception 'referral not found'; end if;
end $$;

create or replace function public.referral_cancel(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := public.my_active_org();
begin
  if me is null then raise exception 'not allowed'; end if;
  update public.referrals set status = 'cancelled', work_status = 'Cancelled', updated_at = now()
  where id = p_id and from_org = me and status = 'pending';
  if not found then raise exception 'only a waiting request can be cancelled'; end if;
end $$;

-- Each organization has a private partner code (admins only). Giving it to another clinic's admin lets them link up.
create table if not exists public.partner_codes (
  org_id uuid primary key references public.organizations(id) on delete cascade,
  code text not null unique
);
alter table public.partner_codes enable row level security;
drop policy if exists "admins read their partner code" on public.partner_codes;
create policy "admins read their partner code" on public.partner_codes for select
  using (org_id = public.my_active_org() and public.my_role() = 'admin');
revoke insert, update, delete on public.partner_codes from anon, authenticated;

create or replace function public.make_partner_code() returns text
language plpgsql set search_path = public as $$
declare c text;
begin
  loop
    c := 'PRT-' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 8));
    exit when not exists (select 1 from public.partner_codes where code = c);
  end loop;
  return c;
end $$;

create or replace function public.partner_code_get() returns text
language plpgsql security definer set search_path = public as $$
declare me uuid := public.my_active_org(); c text;
begin
  if me is null or public.my_role() <> 'admin' then raise exception 'admins only'; end if;
  select code into c from public.partner_codes where org_id = me;
  if c is null then c := public.make_partner_code(); insert into public.partner_codes (org_id, code) values (me, c); end if;
  return c;
end $$;

create or replace function public.partner_code_new() returns text
language plpgsql security definer set search_path = public as $$
declare me uuid := public.my_active_org(); c text;
begin
  if me is null or public.my_role() <> 'admin' then raise exception 'admins only'; end if;
  c := public.make_partner_code();
  insert into public.partner_codes (org_id, code) values (me, c) on conflict (org_id) do update set code = excluded.code;
  return c;
end $$;

create or replace function public.partner_link(p_code text) returns text
language plpgsql security definer set search_path = public as $$
declare me uuid := public.my_active_org(); other uuid; nm text;
begin
  if me is null or public.my_role() <> 'admin' then raise exception 'admins only'; end if;
  select pc.org_id, o.name into other, nm from public.partner_codes pc join public.organizations o on o.id = pc.org_id
    where pc.code = upper(trim(p_code)) and o.status = 'active';
  if other is null then raise exception 'That partner code was not found'; end if;
  if other = me then raise exception 'That is your own code'; end if;
  insert into public.partnerships (org_a, org_b) values (least(me, other), greatest(me, other)) on conflict do nothing;
  return nm;
end $$;

create or replace function public.partner_unlink(p_org uuid) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := public.my_active_org();
begin
  if me is null or public.my_role() <> 'admin' then raise exception 'admins only'; end if;
  delete from public.partnerships where org_a = least(me, p_org) and org_b = greatest(me, p_org);
end $$;

revoke all on function public.my_partners() from public, anon;
revoke all on function public.referral_send(uuid, jsonb) from public, anon;
revoke all on function public.referral_respond(uuid, boolean, text, date, integer) from public, anon;
revoke all on function public.referral_progress(uuid, text, text) from public, anon;
revoke all on function public.referral_cancel(uuid) from public, anon;
revoke all on function public.make_partner_code() from public, anon, authenticated;
revoke all on function public.partner_code_get() from public, anon;
revoke all on function public.partner_code_new() from public, anon;
revoke all on function public.partner_link(text) from public, anon;
revoke all on function public.partner_unlink(uuid) from public, anon;
grant execute on function public.my_partners() to authenticated;
grant execute on function public.referral_send(uuid, jsonb) to authenticated;
grant execute on function public.referral_respond(uuid, boolean, text, date, integer) to authenticated;
grant execute on function public.referral_progress(uuid, text, text) to authenticated;
grant execute on function public.referral_cancel(uuid) to authenticated;
grant execute on function public.partner_code_get() to authenticated;
grant execute on function public.partner_code_new() to authenticated;
grant execute on function public.partner_link(text) to authenticated;
grant execute on function public.partner_unlink(uuid) to authenticated;
grant select on public.referrals to authenticated;
do $$ begin alter publication supabase_realtime add table public.referrals; exception when duplicate_object then null; end $$;

-- Run this separately, after the setup above succeeds. Replace the email with yours, then run it.
-- Then open the site, choose "Create account", and sign up with that same email.
--
-- insert into public.invites (email, name, role, groomer)
-- values ('you@example.com', 'Platform Owner', 'owner', false);
