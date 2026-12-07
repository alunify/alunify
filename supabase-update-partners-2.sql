-- Alunify update 2: referrals remember the booked date and time, so the sender can show it on their own calendar.
-- Run once after supabase-update-partners.sql. Safe to run twice.
alter table public.referrals add column if not exists sched_date date;
alter table public.referrals add column if not exists sched_start integer;
drop function if exists public.referral_respond(uuid, boolean, text);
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

revoke all on function public.referral_respond(uuid, boolean, text, date, integer) from public, anon;
grant execute on function public.referral_respond(uuid, boolean, text, date, integer) to authenticated;
