-- Alunify update: partner clinics (linked by partner code) and referrals.
-- Run once in Supabase: SQL Editor > New query > paste > Run. Safe to run twice.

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
-- Optional live updates are in a separate step: see supabase-partners-live-updates.sql
