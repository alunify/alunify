# Alunify

A grooming scheduler: calendar with color-coded groomers, pet profiles, check-in and checkout, visit reports, and multiple organizations with their own employees. Sign-in and shared data run through [Supabase](https://supabase.com).

## Files

- `index.html`: the page
- `alunify.css`: styles
- `alunify.js`: app logic (includes the Supabase project URL and publishable key, which are safe to publish)
- `supabase-setup.sql`: the database setup. Paste it into Supabase; it is not part of the website.

Keep `index.html`, `alunify.css`, and `alunify.js` in the same folder.

## One-time setup

1. In Supabase, open **SQL Editor > New query**, paste all of `supabase-setup.sql`, and click **Run**.
2. In **Authentication > URL Configuration**, set **Site URL** to your GitHub Pages address and add the same address under **Redirect URLs** (password reset links need it).
3. Make yourself the platform owner. In the SQL Editor, run this with your email:

   ```sql
   insert into public.invites (email, name, role, groomer)
   values ('you@example.com', 'Platform Owner', 'owner', false);
   ```

4. Open the site, choose **Create account**, and sign up with that same email. You land in the platform console.
5. In the console, choose **Add organization**, enter the business name and its admin's name and email. That admin opens the site, chooses **Create account**, and signs up with the invited email.
6. The admin invites employees from the **Team** tab, or shares the organization's member code. People who sign up with a code wait for the admin's approval.

## How access works

- **Platform owner:** adds, pauses, terminates, and reactivates organizations, and invites an organization's admin. Cannot see clients or pets.
- **Organization admin:** invites and manages staff, approves member-code sign-ups, resets passwords by email, and deactivates staff. Cannot make anyone an admin.
- **Staff:** calendar, pets, check-in and checkout, messages.
- The database enforces all of this. A paused or terminated organization can no longer read or save data, even from an open page.

## Before real customers

- Keep **Authentication > Providers > Email > Confirm email** turned on. Invitations match by email, so confirming it prevents someone from signing up with an address they don't own.
- Set up custom email sending (SMTP) in Supabase. The built-in sender is limited and is not meant for production.
- Never put the Supabase **secret key** or **service_role** key in these files.
- Texts and emails to pet owners are still a demo (the Send button only marks them as sent).

## Run locally

Open `index.html` in a browser. It talks to the same Supabase project as the live site.
