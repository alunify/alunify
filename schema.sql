-- =====================================================================
-- Alunify: database setup for Supabase
-- Groomers, vet clinics and rescues, many organizations in one database.
--
-- How to run: Supabase dashboard > SQL Editor > New query > paste this
-- whole file > Run. It is safe to run again; it skips what already exists.
--
-- Security model
--   * Every row belongs to one organization (org_id).
--   * Staff and admins of an org can see and change only that org's data.
--   * Fosters see only the animals placed with them, through limited functions.
--   * The public booking form, signing links and shared-record links never
--     read tables directly. They go through the functions at the bottom, which
--     accept a token and return only what that page needs. No search, no lists.
--   * Never put the service_role key in the app or on GitHub.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- Organizations and members
-- ---------------------------------------------------------------------
create table if not exists public.orgs (
  id            uuid primary key default gen_random_uuid(),
  name          text not null,
  member_code   text not null unique default upper(substr(encode(gen_random_bytes(4),'hex'),1,4) || '-' || substr(encode(gen_random_bytes(4),'hex'),1,4)),
  status        text not null default 'active' check (status in ('active','paused','terminated')),
  modules       jsonb not null default '{"groom": true}'::jsonb,   -- groom, mobile, vet, rescue
  phone         text,
  email         text,
  address       text,
  booking_token text not null unique default encode(gen_random_bytes(16),'hex'),
  booking_on    boolean not null default true,
  created_at    timestamptz not null default now()
);

create table if not exists public.platform_admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);

-- People: owners, fosters, adopters, trappers, colony caretakers, finders...
create table if not exists public.people (
  id               uuid primary key default gen_random_uuid(),
  org_id           uuid not null references public.orgs(id) on delete cascade,
  name             text not null,
  phone            text,
  phone2           text,
  email            text,
  address          text,
  ec_name          text,
  ec_phone         text,
  ec_relation      text,
  notes            text,
  roles            text[] not null default '{}',
  foster_capacity  int not null default 0,
  foster_prefs     text,
  created_at       timestamptz not null default now()
);
create index if not exists people_org_idx   on public.people(org_id);
create index if not exists people_phone_idx on public.people(org_id, (regexp_replace(coalesce(phone,''), '\D', '', 'g')));
create index if not exists people_email_idx on public.people(org_id, lower(email));

create table if not exists public.org_members (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.orgs(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  name        text not null,
  email       text not null,
  role        text not null default 'staff' check (role in ('admin','staff','foster')),
  status      text not null default 'pending' check (status in ('pending','active','inactive')),
  on_calendar boolean not null default false,       -- shows as a calendar column
  skills      text,
  small_only  boolean not null default false,       -- small and medium dogs only
  person_id   uuid references public.people(id) on delete set null,  -- fosters
  created_at  timestamptz not null default now(),
  unique (org_id, user_id)
);
create index if not exists org_members_user_idx on public.org_members(user_id);

-- ---------------------------------------------------------------------
-- Org settings: clinics list, groom style presets
-- ---------------------------------------------------------------------
create table if not exists public.clinics (
  id         uuid primary key default gen_random_uuid(),
  org_id     uuid not null references public.orgs(id) on delete cascade,
  name       text not null,
  notes      text,
  active     boolean not null default true,
  created_at timestamptz not null default now(),
  unique (org_id, name)
);

create table if not exists public.groom_styles (
  id     uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs(id) on delete cascade,
  name   text not null,
  body   text, face text, ears text, feet text, tail text, notes text
);

-- ---------------------------------------------------------------------
-- TNR: colonies and traps
-- ---------------------------------------------------------------------
create table if not exists public.colonies (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references public.orgs(id) on delete cascade,
  name          text not null,
  location      text,
  caretaker_id  uuid references public.people(id) on delete set null,
  estimated     int not null default 0,
  notes         text,
  created_at    timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Pets
-- ---------------------------------------------------------------------
create table if not exists public.pets (
  id               uuid primary key default gen_random_uuid(),
  org_id           uuid not null references public.orgs(id) on delete cascade,
  name             text not null,
  species          text not null default 'Dog',
  breed            text,
  color            text,
  sex              text not null default '' check (sex in ('','Female','Male')),
  fixed            boolean not null default false,
  weight_lbs       numeric(6,1),
  birth_year       int,
  coat             text,
  microchip        text,
  ear_tipped       boolean not null default false,
  photo_path       text,                        -- storage: pet-photos/<org_id>/<pet_id>/...
  -- who is responsible
  ownership        text not null default 'owner' check (ownership in ('owner','feral','rescue')),
  owner_id         uuid references public.people(id) on delete set null,
  foster_id        uuid references public.people(id) on delete set null,
  brought_in_by    uuid references public.people(id) on delete set null,
  colony_id        uuid references public.colonies(id) on delete set null,
  trap_number      text,
  -- rescue
  rescue_status    text check (rescue_status is null or rescue_status in ('Intake','Medical hold','Awaiting clinic','In foster','Available','Adoption pending','Adopted','Returned to field','Returned to owner','Transferred out','Deceased')),
  intake_date      date,
  intake_source    text,
  -- grooming and handling
  temperament      text[] not null default '{}',
  sensitive_areas  text[] not null default '{}',
  nail_handling    text,
  around_dogs      text,
  groom_notes      text,
  groom_style      jsonb,
  runs_over_min    int not null default 0,
  rebook_weeks     int not null default 0,
  last_visit       date,
  last_visit_note  text,
  -- health lists kept with the pet
  allergies        jsonb not null default '[]'::jsonb,   -- [{cause, effect}]
  conditions       jsonb not null default '[]'::jsonb,   -- [{cond, note, date, done}]
  skin_issues      jsonb not null default '[]'::jsonb,   -- [{area, type, note, date, done}]
  extra_notes      jsonb not null default '[]'::jsonb,   -- [{text, date, by}]
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index if not exists pets_org_idx    on public.pets(org_id);
create index if not exists pets_owner_idx  on public.pets(owner_id);
create index if not exists pets_foster_idx on public.pets(foster_id);
create unique index if not exists pets_chip_unique on public.pets(org_id, upper(microchip)) where microchip is not null and microchip <> '';

create table if not exists public.vaccines (
  id       uuid primary key default gen_random_uuid(),
  org_id   uuid not null references public.orgs(id) on delete cascade,
  pet_id   uuid not null references public.pets(id) on delete cascade,
  name     text not null,
  expires  date not null,
  unique (pet_id, name)
);

create table if not exists public.rescue_events (
  id        uuid primary key default gen_random_uuid(),
  org_id    uuid not null references public.orgs(id) on delete cascade,
  pet_id    uuid not null references public.pets(id) on delete cascade,
  status    text not null,
  on_date   date not null default current_date,
  note      text,
  person_id uuid references public.people(id) on delete set null,  -- adopter, foster...
  by_name   text,
  created_at timestamptz not null default now()
);

create table if not exists public.foster_periods (
  id         uuid primary key default gen_random_uuid(),
  org_id     uuid not null references public.orgs(id) on delete cascade,
  pet_id     uuid not null references public.pets(id) on delete cascade,
  foster_id  uuid not null references public.people(id) on delete cascade,
  started_on date not null default current_date,
  ended_on   date
);

create table if not exists public.traps (
  id             uuid primary key default gen_random_uuid(),
  org_id         uuid not null references public.orgs(id) on delete cascade,
  number         text not null,
  type           text,
  status         text not null default 'In' check (status in ('In','Out','Lost')),
  holder_id      uuid references public.people(id) on delete set null,
  out_on         date,
  due_on         date,
  holding_pet_id uuid references public.pets(id) on delete set null,
  unique (org_id, number)
);

create table if not exists public.trap_events (
  id        uuid primary key default gen_random_uuid(),
  org_id    uuid not null references public.orgs(id) on delete cascade,
  trap_id   uuid not null references public.traps(id) on delete cascade,
  action    text not null check (action in ('Out','Returned','Lost','Found')),
  person_id uuid references public.people(id) on delete set null,
  on_date   date not null default current_date
);

-- ---------------------------------------------------------------------
-- Appointments (grooming, vet, clinic-day batches)
-- ---------------------------------------------------------------------
create table if not exists public.appointments (
  id               uuid primary key default gen_random_uuid(),
  org_id           uuid not null references public.orgs(id) on delete cascade,
  pet_id           uuid not null references public.pets(id) on delete cascade,
  staff_member_id  uuid references public.org_members(id) on delete set null,
  on_date          date not null,
  start_min        int not null check (start_min between 0 and 1439),   -- minutes after midnight
  duration_min     int not null check (duration_min > 0),
  service          text not null,
  status           text not null default 'Booked' check (status in ('Booked','Confirmed','Checked in','In progress','Ready','Completed','No-show')),
  repeat_weeks     int not null default 0,
  note             text,
  clinic_id        uuid references public.clinics(id) on delete set null,
  clinic_name      text,                 -- kept as a note even if the clinic is removed
  source           text,                 -- e.g. 'Online request'
  batch_id         uuid,                 -- TNR clinic day group
  trap_number      text,
  outcome          text,
  rabies_given     boolean not null default false,
  fvrcp_given      boolean not null default false,
  released_on      date,
  route_order      int,
  route_log        jsonb not null default '{}'::jsonb,   -- {omw, arr, done, late}
  check_in         jsonb,
  check_out        jsonb,
  created_at       timestamptz not null default now()
);
create index if not exists appts_org_date_idx on public.appointments(org_id, on_date);
create index if not exists appts_pet_idx      on public.appointments(pet_id);
create index if not exists appts_batch_idx    on public.appointments(batch_id) where batch_id is not null;

-- ---------------------------------------------------------------------
-- Medical: SOAP notes (no edits after saving, addenda only) and treatments
-- ---------------------------------------------------------------------
create table if not exists public.soap_notes (
  id             uuid primary key default gen_random_uuid(),
  org_id         uuid not null references public.orgs(id) on delete cascade,
  pet_id         uuid not null references public.pets(id) on delete cascade,
  appointment_id uuid references public.appointments(id) on delete set null,
  note_date      date not null default current_date,
  author_name    text not null,
  author_id      uuid references auth.users(id) on delete set null,
  weight_lbs     numeric(6,1),
  temp_f         numeric(4,1),
  heart_rate     int,
  resp_rate      int,
  subjective     text,
  objective      text,
  assessment     text,
  plan           text,
  created_at     timestamptz not null default now()
);

create table if not exists public.soap_addenda (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.orgs(id) on delete cascade,
  note_id     uuid not null references public.soap_notes(id) on delete cascade,
  author_name text not null,
  body        text not null,
  created_at  timestamptz not null default now()
);

create table if not exists public.treatments (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.orgs(id) on delete cascade,
  pet_id      uuid not null references public.pets(id) on delete cascade,
  name        text not null,
  every_days  int not null check (every_days > 0),
  last_given  date,
  next_due    date not null,
  notes       text,
  active      boolean not null default true
);
create index if not exists treatments_due_idx on public.treatments(org_id, next_due) where active;

create table if not exists public.treatment_log (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references public.orgs(id) on delete cascade,
  treatment_id uuid not null references public.treatments(id) on delete cascade,
  given_on     date not null default current_date,
  given_by     text
);

-- ---------------------------------------------------------------------
-- Public booking requests
-- ---------------------------------------------------------------------
create table if not exists public.booking_requests (
  id              uuid primary key default gen_random_uuid(),
  org_id          uuid not null references public.orgs(id) on delete cascade,
  status          text not null default 'new' check (status in ('new','suggested','booked','declined')),
  payload         jsonb not null,          -- what the client typed
  linked_pet_id   uuid references public.pets(id) on delete set null,
  auto_match      text,                    -- why it was matched automatically
  suggested       jsonb,                   -- {date, start, message}
  decline_message text,
  appointment_id  uuid references public.appointments(id) on delete set null,
  created_at      timestamptz not null default now(),
  handled_at      timestamptz
);
create index if not exists requests_org_idx on public.booking_requests(org_id, status);

-- ---------------------------------------------------------------------
-- Consent forms, signatures, record sharing
-- ---------------------------------------------------------------------
create table if not exists public.consent_forms (
  id         uuid primary key default gen_random_uuid(),
  org_id     uuid not null references public.orgs(id) on delete cascade,
  name       text not null,
  file_path  text not null,              -- storage: forms/<org_id>/<form_id>.pdf
  page_count int not null default 1,
  fields     jsonb not null default '[]'::jsonb,   -- [{t, pg, x, y, w, h}] as page fractions
  active     boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.signature_requests (
  id             uuid primary key default gen_random_uuid(),
  org_id         uuid not null references public.orgs(id) on delete cascade,
  token          text not null unique default encode(gen_random_bytes(16),'hex'),
  form_id        uuid not null references public.consent_forms(id) on delete cascade,
  pet_id         uuid not null references public.pets(id) on delete cascade,
  person_id      uuid references public.people(id) on delete set null,
  appointment_id uuid references public.appointments(id) on delete set null,
  status         text not null default 'sent' check (status in ('sent','signed','cancelled')),
  expires_at     timestamptz not null default now() + interval '14 days',
  created_at     timestamptz not null default now()
);

create table if not exists public.signed_documents (
  id             uuid primary key default gen_random_uuid(),
  org_id         uuid not null references public.orgs(id) on delete cascade,
  form_id        uuid references public.consent_forms(id) on delete set null,
  form_name      text not null,
  pet_id         uuid references public.pets(id) on delete set null,
  person_id      uuid references public.people(id) on delete set null,
  appointment_id uuid references public.appointments(id) on delete set null,
  signer_name    text not null,
  via            text not null default 'In person',
  file_path      text not null,           -- storage: signed-docs/<org_id>/...
  signed_at      timestamptz not null default now()
);

create table if not exists public.record_shares (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.orgs(id) on delete cascade,
  token       text not null unique default encode(gen_random_bytes(16),'hex'),
  pet_id      uuid not null references public.pets(id) on delete cascade,
  recipient   text not null,
  email       text,
  reason      text,
  note        text,
  include     text[] not null default '{med,soap,treat,visits,rescue}',
  expires_on  date not null,
  revoked     boolean not null default false,
  consent     boolean not null default false,
  views       int not null default 0,
  created_by  text,
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Outgoing texts and emails (a server function sends these)
-- ---------------------------------------------------------------------
create table if not exists public.outbox (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.orgs(id) on delete cascade,
  kind        text not null,              -- 'On my way', 'Treatment reminder', ...
  to_name     text,
  to_contact  text not null,              -- phone or email
  pet_name    text,
  body        text not null,
  send_after  timestamptz not null default now(),
  sent_at     timestamptz,
  error       text,
  created_at  timestamptz not null default now()
);
create index if not exists outbox_pending_idx on public.outbox(send_after) where sent_at is null;

-- ---------------------------------------------------------------------
-- Keep pets.updated_at current
-- ---------------------------------------------------------------------
create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists pets_touch on public.pets;
create trigger pets_touch before update on public.pets
  for each row execute function public.touch_updated_at();

-- =====================================================================
-- Access helpers (security definer so policies don't loop)
-- =====================================================================
create or replace function public.is_platform_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from platform_admins where user_id = auth.uid());
$$;

create or replace function public.is_member(o uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from org_members m join orgs g on g.id = m.org_id
    where m.org_id = o and m.user_id = auth.uid()
      and m.status = 'active' and m.role in ('admin','staff') and g.status = 'active');
$$;

create or replace function public.is_admin(o uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from org_members m join orgs g on g.id = m.org_id
    where m.org_id = o and m.user_id = auth.uid()
      and m.status = 'active' and m.role = 'admin' and g.status = 'active');
$$;

create or replace function public.my_foster_person(o uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select m.person_id from org_members m join orgs g on g.id = m.org_id
  where m.org_id = o and m.user_id = auth.uid()
    and m.status = 'active' and m.role = 'foster' and g.status = 'active'
  limit 1;
$$;

create or replace function public.try_uuid(t text) returns uuid
language plpgsql immutable as $$
begin
  return t::uuid;
exception when others then
  return null;
end $$;

-- =====================================================================
-- Row level security
-- =====================================================================
do $$
declare t text;
begin
  -- Tables staff and admins fully manage inside their org
  foreach t in array array['people','colonies','pets','vaccines','rescue_events','foster_periods',
      'traps','trap_events','appointments','soap_notes','soap_addenda','treatments','treatment_log',
      'booking_requests','signature_requests','signed_documents','record_shares','outbox']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists staff_all on public.%I', t);
    execute format('create policy staff_all on public.%I for all to authenticated using (public.is_member(org_id)) with check (public.is_member(org_id))', t);
  end loop;

  -- Settings tables: everyone in the org reads, admins change
  foreach t in array array['clinics','groom_styles','consent_forms']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists members_read on public.%I', t);
    execute format('create policy members_read on public.%I for select to authenticated using (public.is_member(org_id))', t);
    execute format('drop policy if exists admins_write on public.%I', t);
    execute format('create policy admins_write on public.%I for all to authenticated using (public.is_admin(org_id)) with check (public.is_admin(org_id))', t);
  end loop;
end $$;

-- SOAP notes can't be edited or deleted after saving (addenda only)
drop policy if exists staff_all on public.soap_notes;
drop policy if exists soap_read on public.soap_notes;
drop policy if exists soap_insert on public.soap_notes;
create policy soap_read   on public.soap_notes for select to authenticated using (public.is_member(org_id));
create policy soap_insert on public.soap_notes for insert to authenticated with check (public.is_member(org_id));
drop policy if exists staff_all on public.soap_addenda;
drop policy if exists add_read on public.soap_addenda;
drop policy if exists add_insert on public.soap_addenda;
create policy add_read   on public.soap_addenda for select to authenticated using (public.is_member(org_id));
create policy add_insert on public.soap_addenda for insert to authenticated with check (public.is_member(org_id));

-- Fosters: read only the animals placed with them, and related rows
drop policy if exists foster_read on public.pets;
create policy foster_read on public.pets for select to authenticated
  using (foster_id is not null and foster_id = public.my_foster_person(org_id));
drop policy if exists foster_read on public.appointments;
create policy foster_read on public.appointments for select to authenticated
  using (exists (select 1 from public.pets p where p.id = pet_id and p.foster_id = public.my_foster_person(p.org_id)));
drop policy if exists foster_read on public.treatments;
create policy foster_read on public.treatments for select to authenticated
  using (exists (select 1 from public.pets p where p.id = pet_id and p.foster_id = public.my_foster_person(p.org_id)));
drop policy if exists foster_read on public.vaccines;
create policy foster_read on public.vaccines for select to authenticated
  using (exists (select 1 from public.pets p where p.id = pet_id and p.foster_id = public.my_foster_person(p.org_id)));
drop policy if exists foster_self on public.people;
create policy foster_self on public.people for select to authenticated
  using (id = public.my_foster_person(org_id));

-- Orgs
alter table public.orgs enable row level security;
drop policy if exists org_read on public.orgs;
drop policy if exists org_admin_update on public.orgs;
drop policy if exists org_platform on public.orgs;
create policy org_read on public.orgs for select to authenticated
  using (public.is_member(id) or public.my_foster_person(id) is not null or public.is_platform_admin());
create policy org_admin_update on public.orgs for update to authenticated
  using (public.is_admin(id)) with check (public.is_admin(id));
create policy org_platform on public.orgs for all to authenticated
  using (public.is_platform_admin()) with check (public.is_platform_admin());

-- Members
alter table public.org_members enable row level security;
drop policy if exists members_read on public.org_members;
drop policy if exists members_admin on public.org_members;
drop policy if exists members_platform on public.org_members;
create policy members_read on public.org_members for select to authenticated
  using (user_id = auth.uid() or public.is_member(org_id));
create policy members_admin on public.org_members for all to authenticated
  using (public.is_admin(org_id)) with check (public.is_admin(org_id));
create policy members_platform on public.org_members for all to authenticated
  using (public.is_platform_admin()) with check (public.is_platform_admin());

alter table public.platform_admins enable row level security;
drop policy if exists pa_self on public.platform_admins;
create policy pa_self on public.platform_admins for select to authenticated using (user_id = auth.uid());

-- =====================================================================
-- Functions the app calls
-- =====================================================================

-- Staff "Join with a code": creates a pending membership an admin approves
create or replace function public.join_org(p_code text, p_name text)
returns text language plpgsql security definer set search_path = public as $$
declare o orgs; u_email text;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  select * into o from orgs where member_code = upper(trim(p_code));
  if o.id is null then raise exception 'That member code was not found'; end if;
  if o.status <> 'active' then raise exception 'This organization is not accepting new members'; end if;
  select email into u_email from auth.users where id = auth.uid();
  insert into org_members(org_id, user_id, name, email, role, status)
  values (o.id, auth.uid(), coalesce(nullif(trim(p_name),''), u_email), u_email, 'staff', 'pending')
  on conflict (org_id, user_id) do nothing;
  return o.name;
end $$;

-- Foster portal: send an update
create or replace function public.foster_update(p_pet uuid, p_text text, p_weight numeric default null)
returns void language plpgsql security definer set search_path = public as $$
declare p pets; me uuid; who text;
begin
  select * into p from pets where id = p_pet;
  me := public.my_foster_person(p.org_id);
  if me is null or p.foster_id is distinct from me then raise exception 'Not your foster animal'; end if;
  select name into who from people where id = me;
  update pets set
    weight_lbs  = coalesce(p_weight, weight_lbs),
    extra_notes = extra_notes || jsonb_build_array(jsonb_build_object(
      'text', 'Foster update from ' || who || ': ' || coalesce(p_text,''),
      'date', current_date, 'by', who))
  where id = p_pet;
end $$;

-- Foster portal: mark a treatment given
create or replace function public.foster_mark_given(p_treatment uuid)
returns date language plpgsql security definer set search_path = public as $$
declare t treatments; p pets; me uuid; who text;
begin
  select * into t from treatments where id = p_treatment;
  select * into p from pets where id = t.pet_id;
  me := public.my_foster_person(p.org_id);
  if me is null or p.foster_id is distinct from me then raise exception 'Not your foster animal'; end if;
  select name into who from people where id = me;
  update treatments set last_given = current_date, next_due = current_date + every_days where id = t.id;
  insert into treatment_log(org_id, treatment_id, given_by) values (t.org_id, t.id, who);
  return current_date + t.every_days;
end $$;

-- Public booking form: insert only. Never reveals whether a client or pet exists.
create or replace function public.submit_booking_request(p_token text, p_payload jsonb)
returns boolean language plpgsql security definer set search_path = public as $$
declare o orgs; recent int;
begin
  select * into o from orgs where booking_token = p_token and booking_on and status = 'active';
  if o.id is null then return false; end if;
  if coalesce(trim(p_payload->>'owner'),'') = ''
     or length(regexp_replace(coalesce(p_payload->>'phone',''), '\D', '', 'g')) <> 10
     or length(p_payload::text) > 20000 then
    raise exception 'Missing or invalid details';
  end if;
  -- simple flood protection: 5 requests per phone per hour
  select count(*) into recent from booking_requests
   where org_id = o.id and created_at > now() - interval '1 hour'
     and regexp_replace(coalesce(payload->>'phone',''), '\D', '', 'g') = regexp_replace(p_payload->>'phone', '\D', '', 'g');
  if recent >= 5 then raise exception 'Too many requests. Please call us.'; end if;
  insert into booking_requests(org_id, payload) values (o.id, p_payload);
  return true;
end $$;

-- Public booking form: the org's name and phone for the page header
create or replace function public.booking_page(p_token text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('name', name, 'phone', phone, 'modules', modules)
  from orgs where booking_token = p_token and booking_on and status = 'active';
$$;

-- Signing link: what the signer needs to see, nothing more
create or replace function public.get_signing_request(p_token text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'org_name', g.name, 'org_id', g.id,
    'form_name', f.name, 'form_path', f.file_path, 'fields', f.fields,
    'pet_name', p.name, 'signer_name', pe.name)
  from signature_requests r
  join orgs g on g.id = r.org_id
  join consent_forms f on f.id = r.form_id
  join pets p on p.id = r.pet_id
  left join people pe on pe.id = r.person_id
  where r.token = p_token and r.status = 'sent' and r.expires_at > now() and g.status = 'active';
$$;

create or replace function public.sign_token_open(p_token text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from signature_requests where token = p_token and status = 'sent' and expires_at > now());
$$;

create or replace function public.form_open_for_signing(p_path text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from signature_requests r join consent_forms f on f.id = r.form_id
                 where f.file_path = p_path and r.status = 'sent' and r.expires_at > now());
$$;

-- Signing link: record the finished, signed PDF (uploaded to signed-docs/<org>/signing/<token>/...)
create or replace function public.complete_signing(p_token text, p_signer text, p_file_path text)
returns boolean language plpgsql security definer set search_path = public as $$
declare r signature_requests; f consent_forms; d uuid;
begin
  select * into r from signature_requests where token = p_token and status = 'sent' and expires_at > now() for update;
  if r.id is null then return false; end if;
  if p_file_path not like r.org_id::text || '/signing/' || p_token || '/%' then raise exception 'Bad file path'; end if;
  if coalesce(trim(p_signer),'') = '' then raise exception 'Signer name required'; end if;
  select * into f from consent_forms where id = r.form_id;
  insert into signed_documents(org_id, form_id, form_name, pet_id, person_id, appointment_id, signer_name, via, file_path)
  values (r.org_id, r.form_id, f.name, r.pet_id, r.person_id, r.appointment_id, trim(p_signer), 'Signing link', p_file_path)
  returning id into d;
  update signature_requests set status = 'signed' where id = r.id;
  return true;
end $$;

-- Shared records link: read-only record for one pet, counts views
create or replace function public.get_shared_record(p_token text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s record_shares; p pets; g orgs; owner people; result jsonb;
begin
  select * into s from record_shares where token = p_token;
  if s.id is null or s.revoked or s.expires_on < current_date then return null; end if;
  select * into p from pets where id = s.pet_id;
  select * into g from orgs where id = s.org_id;
  if g.status <> 'active' then return null; end if;
  select * into owner from people where id = p.owner_id;
  update record_shares set views = views + 1 where id = s.id;
  result := jsonb_build_object(
    'org', jsonb_build_object('name', g.name, 'phone', g.phone, 'email', g.email, 'address', g.address),
    'share', jsonb_build_object('recipient', s.recipient, 'reason', s.reason, 'note', s.note, 'expires_on', s.expires_on),
    'pet', jsonb_build_object('name', p.name, 'species', p.species, 'breed', p.breed, 'color', p.color, 'sex', p.sex,
        'fixed', p.fixed, 'weight_lbs', p.weight_lbs, 'birth_year', p.birth_year, 'microchip', p.microchip,
        'ear_tipped', p.ear_tipped, 'ownership', p.ownership,
        'owner', case when p.ownership = 'owner' then jsonb_build_object('name', owner.name, 'phone', owner.phone) end),
    'vaccines', coalesce((select jsonb_agg(jsonb_build_object('name', name, 'expires', expires) order by name) from vaccines where pet_id = p.id), '[]'::jsonb));
  if 'med' = any(s.include) then
    result := result || jsonb_build_object('allergies', p.allergies, 'conditions', p.conditions, 'skin_issues', p.skin_issues);
  end if;
  if 'treat' = any(s.include) then
    result := result || jsonb_build_object('treatments', coalesce((select jsonb_agg(to_jsonb(t) - 'org_id' order by next_due) from treatments t where pet_id = p.id and active), '[]'::jsonb));
  end if;
  if 'soap' = any(s.include) then
    result := result || jsonb_build_object('soap', coalesce((select jsonb_agg((to_jsonb(n) - 'org_id' - 'author_id') ||
        jsonb_build_object('addenda', coalesce((select jsonb_agg(jsonb_build_object('by', a.author_name, 'at', a.created_at, 'text', a.body) order by a.created_at) from soap_addenda a where a.note_id = n.id), '[]'::jsonb))
        order by n.note_date desc) from soap_notes n where n.pet_id = p.id), '[]'::jsonb));
  end if;
  if 'visits' = any(s.include) then
    result := result || jsonb_build_object('visits', coalesce((select jsonb_agg(jsonb_build_object('date', on_date, 'service', service, 'clinic', clinic_name, 'outcome', outcome, 'note', coalesce(check_out->>'did', note)) order by on_date desc)
        from appointments where pet_id = p.id and status in ('Completed','Ready')), '[]'::jsonb));
  end if;
  if 'rescue' = any(s.include) then
    result := result || jsonb_build_object('intake', jsonb_build_object('date', p.intake_date, 'source', p.intake_source),
      'rescue_history', coalesce((select jsonb_agg(jsonb_build_object('date', on_date, 'status', status, 'note', note) order by on_date) from rescue_events where pet_id = p.id), '[]'::jsonb));
  end if;
  return result;
end $$;

-- Who can call what
revoke all on function public.submit_booking_request(text, jsonb) from public;
revoke all on function public.booking_page(text) from public;
revoke all on function public.get_signing_request(text) from public;
revoke all on function public.complete_signing(text, text, text) from public;
revoke all on function public.get_shared_record(text) from public;
grant execute on function public.submit_booking_request(text, jsonb) to anon, authenticated;
grant execute on function public.booking_page(text)                  to anon, authenticated;
grant execute on function public.get_signing_request(text)           to anon, authenticated;
grant execute on function public.complete_signing(text, text, text)  to anon, authenticated;
grant execute on function public.get_shared_record(text)             to anon, authenticated;
grant execute on function public.join_org(text, text)                to authenticated;
grant execute on function public.foster_update(uuid, text, numeric)  to authenticated;
grant execute on function public.foster_mark_given(uuid)             to authenticated;

-- =====================================================================
-- File storage: pet photos, uploaded consent forms, signed documents
-- Files live under a folder named for the org: <org_id>/...
-- =====================================================================
insert into storage.buckets (id, name, public) values
  ('pet-photos',  'pet-photos',  false),
  ('forms',       'forms',       false),
  ('signed-docs', 'signed-docs', false)
on conflict (id) do nothing;

drop policy if exists alunify_members_files on storage.objects;
create policy alunify_members_files on storage.objects for all to authenticated
  using (bucket_id in ('pet-photos','forms','signed-docs')
         and public.is_member(public.try_uuid((storage.foldername(name))[1])))
  with check (bucket_id in ('pet-photos','forms','signed-docs')
         and public.is_member(public.try_uuid((storage.foldername(name))[1])));

-- Fosters: read and add photos for their own foster animals (<org_id>/<pet_id>/...)
drop policy if exists alunify_foster_photos on storage.objects;
create policy alunify_foster_photos on storage.objects for all to authenticated
  using (bucket_id = 'pet-photos' and exists (
    select 1 from public.pets p
    where p.id = public.try_uuid((storage.foldername(name))[2])
      and p.org_id = public.try_uuid((storage.foldername(name))[1])
      and p.foster_id = public.my_foster_person(p.org_id)))
  with check (bucket_id = 'pet-photos' and exists (
    select 1 from public.pets p
    where p.id = public.try_uuid((storage.foldername(name))[2])
      and p.org_id = public.try_uuid((storage.foldername(name))[1])
      and p.foster_id = public.my_foster_person(p.org_id)));

-- Signing link (no login): may read the form being signed ...
drop policy if exists alunify_sign_read_form on storage.objects;
create policy alunify_sign_read_form on storage.objects for select to anon, authenticated
  using (bucket_id = 'forms' and public.form_open_for_signing(name));

-- ... and upload the signed copy into <org_id>/signing/<token>/
drop policy if exists alunify_sign_upload on storage.objects;
create policy alunify_sign_upload on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'signed-docs'
              and (storage.foldername(name))[2] = 'signing'
              and public.sign_token_open((storage.foldername(name))[3]));

-- =====================================================================
-- First-time setup (run separately after you create your own login):
--   1. Authentication > Users > Add user (your email and a password).
--   2. Copy the new user's id, then run:
--        insert into public.platform_admins(user_id) values ('PASTE-USER-ID');
--   3. Create your first organization and make yourself its admin:
--        with o as (insert into public.orgs(name, modules) values ('My Business', '{"groom":true}') returning id)
--        insert into public.org_members(org_id, user_id, name, email, role, status, on_calendar)
--        select id, 'PASTE-USER-ID', 'Your Name', 'you@example.com', 'admin', 'active', true from o;
-- =====================================================================
