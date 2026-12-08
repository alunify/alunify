-- Alunify update v8
-- Adds: public booking requests, consent-form signing links, shared-record links,
-- foster portal accounts, and file storage for pet photos, consent forms and signed forms.
-- Run once in Supabase: SQL Editor > New query > paste all of this > Run.
-- Safe to run twice. It does not delete or change any existing pets, appointments or accounts.
-- If Supabase asks about RLS, choose "Run and enable RLS".

-- ============ Public booking link ============
alter table public.organizations add column if not exists booking_on boolean not null default true;
alter table public.organizations add column if not exists booking_token text;
update public.organizations set booking_token = substr(md5(random()::text || clock_timestamp()::text || id::text), 1, 24)
  where booking_token is null;
create unique index if not exists organizations_booking_token_key on public.organizations (booking_token);
alter table public.organizations alter column booking_token set default substr(md5(random()::text || clock_timestamp()::text), 1, 24);

-- ============ Foster portal accounts ============
alter table public.profiles add column if not exists person_id text;
alter table public.invites  add column if not exists person_id text;
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check check (role in ('owner','admin','staff','foster'));
alter table public.invites drop constraint if exists invites_role_check;
alter table public.invites add constraint invites_role_check check (role in ('owner','admin','staff','foster'));

-- Same as before, and now also copies a foster's person_id from the invitation.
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
    insert into public.profiles (id, org_id, email, name, role, status, groomer, skills, small, person_id)
    values (new.id, inv.org_id, new.email, coalesce(nullif(inv.name, ''), nm), inv.role, 'active', inv.groomer, inv.skills, inv.small, inv.person_id);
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

-- Admins may now invite fosters as well as staff.
drop policy if exists invites_insert on public.invites;
create policy invites_insert on public.invites for insert to authenticated
  with check (
    (public.is_owner() and role in ('admin','staff'))
    or (org_id = public.my_active_org() and public.my_role() = 'admin' and role in ('staff','foster'))
  );

-- Fosters never read the organization's full data. They use the foster_* functions below.
drop policy if exists org_data_select on public.org_data;
drop policy if exists org_data_update on public.org_data;
create policy org_data_select on public.org_data for select to authenticated
  using (org_id = public.my_active_org() and public.my_role() in ('admin','staff'));
create policy org_data_update on public.org_data for update to authenticated
  using (org_id = public.my_active_org() and public.my_role() in ('admin','staff'))
  with check (org_id = public.my_active_org() and public.my_role() in ('admin','staff'));

drop policy if exists "vax records read" on storage.objects;
drop policy if exists "vax records add" on storage.objects;
drop policy if exists "vax records remove" on storage.objects;
create policy "vax records read" on storage.objects for select to authenticated
  using (bucket_id = 'vax-records' and (storage.foldername(name))[1] = public.my_active_org()::text and public.my_role() in ('admin','staff'));
create policy "vax records add" on storage.objects for insert to authenticated
  with check (bucket_id = 'vax-records' and (storage.foldername(name))[1] = public.my_active_org()::text and public.my_role() in ('admin','staff'));
create policy "vax records remove" on storage.objects for delete to authenticated
  using (bucket_id = 'vax-records' and (storage.foldername(name))[1] = public.my_active_org()::text and public.my_role() in ('admin','staff'));

-- ============ Helpers ============
-- Strips characters that could be used to inject code from anything the public sends.
create or replace function public.clean_json(j jsonb) returns jsonb
language plpgsql immutable set search_path = public as $$
declare r jsonb;
begin
  if j is null then return null; end if;
  case jsonb_typeof(j)
    when 'string' then return to_jsonb(left(regexp_replace(j #>> '{}', '[<>&"]', '', 'g'), 2000));
    when 'array'  then select coalesce(jsonb_agg(public.clean_json(e) order by i), '[]'::jsonb) into r from jsonb_array_elements(j) with ordinality t(e, i); return r;
    when 'object' then select coalesce(jsonb_object_agg(left(regexp_replace(key, '[^A-Za-z0-9_]', '', 'g'), 40), public.clean_json(value)), '{}'::jsonb) into r from jsonb_each(j); return r;
    else return j;
  end case;
end $$;

create or replace function public.new_token() returns text
language sql volatile as $$ select substr(md5(random()::text || clock_timestamp()::text), 1, 12) || substr(md5(clock_timestamp()::text || random()::text), 1, 12) $$;

-- ============ Public booking requests (no login, write only) ============
create or replace function public.booking_page(p_token text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('name', o.name, 'org_type', o.org_type, 'phone', d.data #>> '{settings,contact,phone}')
  from public.organizations o left join public.org_data d on d.org_id = o.id
  where o.booking_token = p_token and o.booking_on and o.status = 'active';
$$;

create or replace function public.submit_booking_request(p_token text, p_payload jsonb) returns boolean
language plpgsql security definer set search_path = public as $$
declare o public.organizations%rowtype; f jsonb; ph text; recent int;
begin
  select * into o from public.organizations where booking_token = p_token and booking_on and status = 'active';
  if not found then return false; end if;
  if length(p_payload::text) > 20000 then raise exception 'Request is too large'; end if;
  f := public.clean_json(p_payload);
  ph := regexp_replace(coalesce(f->>'phone', ''), '\D', '', 'g');
  if coalesce(trim(f->>'owner'), '') = '' or length(ph) <> 10 then raise exception 'Missing name or phone'; end if;
  select count(*) into recent from public.org_data d, jsonb_array_elements(coalesce(d.data->'reqs', '[]'::jsonb)) r
   where d.org_id = o.id and coalesce(r->>'at', '') > to_char(now() - interval '1 hour', 'YYYY-MM-DD"T"HH24:MI:SS')
     and regexp_replace(coalesce(r #>> '{f,phone}', ''), '\D', '', 'g') = ph;
  if recent >= 5 then raise exception 'Too many requests. Please call us.'; end if;
  update public.org_data
     set data = jsonb_set(data, '{reqs}', coalesce(data->'reqs', '[]'::jsonb) || jsonb_build_array(jsonb_build_object(
           'id', 'r' || public.new_token(), 'at', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), 'status', 'new', 'f', f))),
         version = version + 1, updated_at = now()
   where org_id = o.id;
  return true;
end $$;

-- Admins turn the booking link on or off, or replace it with a new one.
create or replace function public.admin_booking_link(p_on boolean, p_new boolean) returns text
language plpgsql security definer set search_path = public as $$
declare me uuid := public.my_active_org(); t text;
begin
  if me is null or public.my_role() <> 'admin' then raise exception 'admins only'; end if;
  update public.organizations
     set booking_on = coalesce(p_on, booking_on),
         booking_token = case when p_new then public.new_token() else booking_token end
   where id = me returning booking_token into t;
  return t;
end $$;

-- ============ Consent forms: signing links (no login) ============
create or replace function public.sign_find(p_token text) returns table(org_id uuid, req jsonb)
language sql stable security definer set search_path = public as $$
  select d.org_id, r from public.org_data d, jsonb_array_elements(coalesce(d.data->'sreq', '[]'::jsonb)) r
  where r->>'tok' = p_token limit 1;
$$;

create or replace function public.sign_token_open(p_token text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.sign_find(p_token) s where s.req->>'status' = 'sent');
$$;

-- Which organization an open signing link belongs to (used by the upload rule).
create or replace function public.sign_token_org(p_token text) returns text
language sql stable security definer set search_path = public as $$
  select s.org_id::text from public.sign_find(p_token) s where s.req->>'status' = 'sent';
$$;

create or replace function public.form_open_for_signing(p_path text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.org_data d,
      jsonb_array_elements(coalesce(d.data->'sreq', '[]'::jsonb)) r,
      jsonb_array_elements(coalesce(d.data->'forms', '[]'::jsonb)) f
    where r->>'status' = 'sent' and f->>'id' = r->>'form' and f->>'path' = p_path);
$$;

create or replace function public.get_signing_request(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare s record; o public.organizations%rowtype; d jsonb; f jsonb; p jsonb;
begin
  select * into s from public.sign_find(p_token);
  if s.org_id is null or s.req->>'status' <> 'sent' then return null; end if;
  select * into o from public.organizations where id = s.org_id and status = 'active';
  if not found then return null; end if;
  select data into d from public.org_data where org_id = s.org_id;
  select e into f from jsonb_array_elements(coalesce(d->'forms', '[]'::jsonb)) e where e->>'id' = s.req->>'form';
  select e into p from jsonb_array_elements(coalesce(d->'pets', '[]'::jsonb)) e where e->>'id' = s.req->>'pet';
  if f is null or p is null then return null; end if;
  return jsonb_build_object('org_id', o.id, 'org_name', o.name, 'contact', d #> '{settings,contact}',
    'form', jsonb_build_object('id', f->'id', 'name', f->'name', 'path', f->'path', 'fields', f->'fields'),
    'pet_name', p->'name', 'signer', s.req->'signer');
end $$;

create or replace function public.complete_signing(p_token text, p_signer text, p_path text, p_doc text) returns boolean
language plpgsql security definer set search_path = public as $$
declare s record; nm text; doc text;
begin
  select * into s from public.sign_find(p_token);
  if s.org_id is null or s.req->>'status' <> 'sent' then return false; end if;
  if p_path not like s.org_id::text || '/signing/' || p_token || '/%' then raise exception 'Bad file path'; end if;
  nm := left(trim(regexp_replace(coalesce(p_signer, ''), '[<>&"]', '', 'g')), 120);
  doc := left(regexp_replace(coalesce(p_doc, ''), '[^A-Za-z0-9_-]', '', 'g'), 40);
  if nm = '' or doc = '' then raise exception 'Name required'; end if;
  update public.org_data set
    data = jsonb_set(
      jsonb_set(data, '{sreq}', (select coalesce(jsonb_agg(case when r->>'tok' = p_token then r || jsonb_build_object('status', 'signed', 'doc', doc) else r end order by i), '[]'::jsonb)
                                 from jsonb_array_elements(data->'sreq') with ordinality t(r, i))),
      '{docs}', coalesce(data->'docs', '[]'::jsonb) || jsonb_build_array(jsonb_build_object(
        'id', doc, 'form', s.req->'form',
        'formName', (select f->'name' from jsonb_array_elements(coalesce(data->'forms', '[]'::jsonb)) f where f->>'id' = s.req->>'form' limit 1),
        'pet', s.req->'pet', 'person', s.req->'person', 'appt', s.req->'appt',
        'signer', nm, 'at', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), 'via', 'Signing link', 'path', p_path))),
    version = version + 1, updated_at = now()
  where org_id = s.org_id;
  return true;
end $$;

-- ============ Shared-record links (no login, read only, expires) ============
create or replace function public.get_shared_record(p_token text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare d record; s jsonb; p jsonb; o public.organizations%rowtype; inc jsonb;
begin
  select od.org_id, od.data, e as sh into d
    from public.org_data od, jsonb_array_elements(coalesce(od.data->'shares', '[]'::jsonb)) e
   where e->>'tok' = p_token limit 1;
  if d.org_id is null then return null; end if;
  s := d.sh;
  if coalesce((s->>'revoked')::boolean, false) or (s->>'exp') < to_char(current_date, 'YYYY-MM-DD') then return null; end if;
  select * into o from public.organizations where id = d.org_id and status = 'active';
  if not found then return null; end if;
  select e into p from jsonb_array_elements(coalesce(d.data->'pets', '[]'::jsonb)) e where e->>'id' = s->>'pet';
  if p is null then return null; end if;
  inc := coalesce(s->'inc', '[]'::jsonb);
  p := p - 'extra' - 'notes' - 'photo';
  if not (inc ? 'soap')   then p := p - 'soap'; end if;
  if not (inc ? 'treat')  then p := p - 'treat'; end if;
  if not (inc ? 'med')    then p := p - 'allergies' - 'medical' - 'issues'; end if;
  if not (inc ? 'rescue') then p := p - 'rhist' - 'intake' - 'fhist'; end if;
  update public.org_data
     set data = jsonb_set(data, '{shares}', (select coalesce(jsonb_agg(case when e->>'tok' = p_token then e || jsonb_build_object('views', coalesce((e->>'views')::int, 0) + 1) else e end order by i), '[]'::jsonb)
                                             from jsonb_array_elements(data->'shares') with ordinality t(e, i))),
         version = version + 1
   where org_id = d.org_id;
  return jsonb_build_object(
    'org', jsonb_build_object('name', o.name, 'org_type', o.org_type, 'contact', d.data #> '{settings,contact}'),
    'share', s - 'tok', 'pet', p,
    'appts', case when inc ? 'visits' then coalesce((select jsonb_agg(a - 'ci') from jsonb_array_elements(coalesce(d.data->'appts', '[]'::jsonb)) a
                   where a->>'pet' = s->>'pet' and a->>'status' in ('Completed', 'Ready')), '[]'::jsonb) else '[]'::jsonb end,
    'docs', coalesce((select jsonb_agg(jsonb_build_object('formName', x->'formName', 'signer', x->'signer', 'at', x->'at'))
                      from jsonb_array_elements(coalesce(d.data->'docs', '[]'::jsonb)) x where x->>'pet' = s->>'pet'), '[]'::jsonb));
end $$;

-- ============ Foster portal ============
create or replace function public.foster_org() returns uuid
language sql stable security definer set search_path = public as $$
  select p.org_id from public.profiles p join public.organizations o on o.id = p.org_id
  where p.id = auth.uid() and p.status = 'active' and p.role = 'foster' and o.status = 'active';
$$;
create or replace function public.foster_person() returns text
language sql stable security definer set search_path = public as $$
  select person_id from public.profiles where id = auth.uid() and status = 'active' and role = 'foster';
$$;

create or replace function public.foster_portal() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare o uuid := public.foster_org(); me text := public.foster_person(); d jsonb; g public.organizations%rowtype;
begin
  if o is null or me is null then raise exception 'not allowed'; end if;
  select data into d from public.org_data where org_id = o;
  select * into g from public.organizations where id = o;
  return jsonb_build_object(
    'org', jsonb_build_object('name', g.name, 'org_type', g.org_type, 'contact', d #> '{settings,contact}'),
    'me', (select e from jsonb_array_elements(coalesce(d->'people', '[]'::jsonb)) e where e->>'id' = me limit 1),
    'pets', coalesce((select jsonb_agg(e - 'soap' - 'extra' - 'owner' - 'phone' - 'phone2') from jsonb_array_elements(coalesce(d->'pets', '[]'::jsonb)) e where e->>'foster' = me), '[]'::jsonb),
    'appts', coalesce((select jsonb_agg(jsonb_build_object('id', a->'id', 'pet', a->'pet', 'date', a->'date', 'start', a->'start', 'svc', a->'svc', 'status', a->'status', 'clinic', a->'clinic'))
                       from jsonb_array_elements(coalesce(d->'appts', '[]'::jsonb)) a
                       where a->>'date' >= to_char(current_date, 'YYYY-MM-DD')
                         and a->>'pet' in (select e->>'id' from jsonb_array_elements(coalesce(d->'pets', '[]'::jsonb)) e where e->>'foster' = me)), '[]'::jsonb));
end $$;

create or replace function public.foster_update(p_pet text, p_text text, p_weight numeric) returns void
language plpgsql security definer set search_path = public as $$
declare o uuid := public.foster_org(); me text := public.foster_person(); who text; txt text;
begin
  if o is null or me is null then raise exception 'not allowed'; end if;
  if not exists (select 1 from public.org_data d, jsonb_array_elements(d.data->'pets') e where d.org_id = o and e->>'id' = p_pet and e->>'foster' = me) then
    raise exception 'Not your foster animal'; end if;
  select coalesce(e->>'name', 'foster') into who from public.org_data d, jsonb_array_elements(coalesce(d.data->'people', '[]'::jsonb)) e where d.org_id = o and e->>'id' = me;
  txt := left(regexp_replace(coalesce(p_text, ''), '[<>&"]', '', 'g'), 2000);
  update public.org_data set
    data = jsonb_set(data, '{pets}', (select coalesce(jsonb_agg(case when e->>'id' = p_pet then
             (case when p_weight is not null and p_weight > 0 then jsonb_set(e, '{w}', to_jsonb(p_weight)) else e end)
             || jsonb_build_object('extra', coalesce(e->'extra', '[]'::jsonb) || jsonb_build_array(jsonb_build_object(
                  'text', 'Foster update from ' || coalesce(who, 'foster') || ': ' || case when p_weight > 0 then 'Weight ' || p_weight || ' lbs. ' else '' end || txt,
                  'date', to_char(current_date, 'YYYY-MM-DD'))))
           else e end order by i), '[]'::jsonb) from jsonb_array_elements(data->'pets') with ordinality t(e, i))),
    version = version + 1, updated_at = now()
  where org_id = o;
end $$;

create or replace function public.foster_mark_given(p_pet text, p_treat text) returns text
language plpgsql security definer set search_path = public as $$
declare o uuid := public.foster_org(); me text := public.foster_person(); who text; nxt text;
begin
  if o is null or me is null then raise exception 'not allowed'; end if;
  select to_char(current_date + coalesce((t->>'every')::int, 30), 'YYYY-MM-DD') into nxt
    from public.org_data d, jsonb_array_elements(d.data->'pets') e, jsonb_array_elements(coalesce(e->'treat', '[]'::jsonb)) t
   where d.org_id = o and e->>'id' = p_pet and e->>'foster' = me and t->>'id' = p_treat;
  if nxt is null then raise exception 'Not your foster animal'; end if;
  select coalesce(e->>'name', 'foster') into who from public.org_data d, jsonb_array_elements(coalesce(d.data->'people', '[]'::jsonb)) e where d.org_id = o and e->>'id' = me;
  update public.org_data set
    data = jsonb_set(data, '{pets}', (select coalesce(jsonb_agg(case when e->>'id' = p_pet then
             jsonb_set(e, '{treat}', (select coalesce(jsonb_agg(case when t->>'id' = p_treat then
               t || jsonb_build_object('last', to_char(current_date, 'YYYY-MM-DD'), 'next', nxt,
                                       'log', coalesce(t->'log', '[]'::jsonb) || jsonb_build_array(jsonb_build_object('date', to_char(current_date, 'YYYY-MM-DD'), 'by', coalesce(who, 'foster'))))
               else t end order by j), '[]'::jsonb) from jsonb_array_elements(coalesce(e->'treat', '[]'::jsonb)) with ordinality u(t, j)))
           else e end order by i), '[]'::jsonb) from jsonb_array_elements(data->'pets') with ordinality s(e, i))),
    version = version + 1, updated_at = now()
  where org_id = o;
  return nxt;
end $$;

-- ============ Who can call what ============
revoke all on function public.clean_json(jsonb) from public, anon, authenticated;
revoke all on function public.new_token() from public, anon, authenticated;
revoke all on function public.sign_find(text) from public, anon, authenticated;
revoke all on function public.booking_page(text) from public;
revoke all on function public.submit_booking_request(text, jsonb) from public;
revoke all on function public.admin_booking_link(boolean, boolean) from public, anon;
revoke all on function public.sign_token_open(text) from public;
revoke all on function public.sign_token_org(text) from public;
revoke all on function public.form_open_for_signing(text) from public;
revoke all on function public.get_signing_request(text) from public;
revoke all on function public.complete_signing(text, text, text, text) from public;
revoke all on function public.get_shared_record(text) from public;
revoke all on function public.foster_org() from public, anon;
revoke all on function public.foster_person() from public, anon;
revoke all on function public.foster_portal() from public, anon;
revoke all on function public.foster_update(text, text, numeric) from public, anon;
revoke all on function public.foster_mark_given(text, text) from public, anon;
grant execute on function public.booking_page(text) to anon, authenticated;
grant execute on function public.submit_booking_request(text, jsonb) to anon, authenticated;
grant execute on function public.admin_booking_link(boolean, boolean) to authenticated;
grant execute on function public.sign_token_open(text) to anon, authenticated;
grant execute on function public.sign_token_org(text) to anon, authenticated;
grant execute on function public.form_open_for_signing(text) to anon, authenticated;
grant execute on function public.get_signing_request(text) to anon, authenticated;
grant execute on function public.complete_signing(text, text, text, text) to anon, authenticated;
grant execute on function public.get_shared_record(text) to anon, authenticated;
grant execute on function public.foster_org() to authenticated;
grant execute on function public.foster_person() to authenticated;
grant execute on function public.foster_portal() to authenticated;
grant execute on function public.foster_update(text, text, numeric) to authenticated;
grant execute on function public.foster_mark_given(text, text) to authenticated;

-- ============ File storage: pet photos, consent forms, signed forms ============
-- Each file lives in a folder named after the organization, like the vaccine records.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('pet-photos',  'pet-photos',  false, 5242880,  array['image/jpeg','image/png','image/webp']),
  ('forms',       'forms',       false, 15728640, array['application/pdf']),
  ('signed-docs', 'signed-docs', false, 20971520, array['application/pdf'])
on conflict (id) do update set file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "alunify files read" on storage.objects;
drop policy if exists "alunify files add" on storage.objects;
drop policy if exists "alunify files remove" on storage.objects;
drop policy if exists "alunify signing read form" on storage.objects;
drop policy if exists "alunify signing upload" on storage.objects;
create policy "alunify files read" on storage.objects for select to authenticated
  using (bucket_id in ('pet-photos','forms','signed-docs') and (storage.foldername(name))[1] = public.my_active_org()::text and public.my_role() in ('admin','staff'));
create policy "alunify files add" on storage.objects for insert to authenticated
  with check (bucket_id in ('pet-photos','forms','signed-docs') and (storage.foldername(name))[1] = public.my_active_org()::text and public.my_role() in ('admin','staff'));
create policy "alunify files remove" on storage.objects for delete to authenticated
  using (bucket_id in ('pet-photos','forms') and (storage.foldername(name))[1] = public.my_active_org()::text and public.my_role() in ('admin','staff'));
-- People with a signing link may read the form they're signing and upload their signed copy.
create policy "alunify signing read form" on storage.objects for select to anon, authenticated
  using (bucket_id = 'forms' and public.form_open_for_signing(name));
create policy "alunify signing upload" on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'signed-docs' and (storage.foldername(name))[2] = 'signing'
              and (storage.foldername(name))[1] = public.sign_token_org((storage.foldername(name))[3]));
