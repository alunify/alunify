-- Optional: makes new referrals and status changes appear instantly. Without it they still appear within a minute.
-- Run after supabase-update-partners.sql. If it says the table is already a member, that is fine.
alter publication supabase_realtime add table public.referrals;
