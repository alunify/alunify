# Alunify

A scheduler for groomers, vet clinics, and rescue or surgery clinics: each organization gets the format that fits it, with pet or patient profiles, check-in and checkout, reports, vaccine record uploads, and multiple organizations with their own employees. Sign-in and shared data run through [Supabase](https://supabase.com).

## Files

- `index.html`: the page
- `alunify.css`: styles
- `alunify.js`: app logic (includes the Supabase project URL and publishable key, which are safe to publish)
- `alunify-plus.js`: the v8 features (booking requests, feral/TNR, people, printing, clinics, consent forms, styles, routes, photos, medical notes, treatments, record sharing, rescue and foster tools). Loads after `alunify.js`.
- `supabase-setup.sql`: the database setup. Paste it into Supabase; it is not part of the website.

Keep `index.html`, `alunify.css`, `alunify.js`, and `alunify-plus.js` in the same folder.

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

## Organization types

The platform owner chooses a type when adding an organization. Everyone in that organization then sees the matching format. Same site, same login.

- **Grooming:** calendar with color-coded groomers, grooming appointment types, matting and coat details, rebook reminders.
- **Vet:** same calendar, with exam and procedure types, species, weight at each visit, microchip, a condition rating, and follow-up recommendations.
- **Rescue or surgery:** a clinic-day roster with a daily capacity instead of a calendar. Spay and neuter procedures with add-ons, source (owned pet, community cat, rescue or foster), trap number, fasting and consent check-in, post-op report, and a fasting reminder.

## Vaccine records

Staff can attach a photo or PDF to each vaccine record. Grooming has a simple Rabies and Bordetella upload. Vet and rescue have a custom list where each record is named, dated, and has a file. Tapping the record name opens the file. Files are stored in a private Supabase Storage bucket (`vax-records`), one folder per organization. Deleting an organization's data in the console does not delete its files; remove the folder in Supabase under Storage.

## Updating an existing project

Run `supabase-update-types-and-vaccines.sql` once in the Supabase SQL Editor, then upload the files in this folder to GitHub. New projects only need `supabase-setup.sql`.

## Partner clinics and referrals

Admins open the **Partners** tab to see their organization's private partner code and to link another clinic by entering that clinic's code. Once linked, any staff member can choose a partner clinic in the booking form to send a request (with the owner's consent ticked). The partner sees it in **Referrals** and must approve it before it goes on their schedule. After that, the partner's status changes (checked in, in progress, ready, completed) show up on the sender's Referrals page. Only the request itself is shared, never either clinic's other data.

Run `supabase-update-partners.sql` once to add this (new projects get it from `supabase-setup.sql`).


## Version 8

Run `supabase-update-v8.sql` once in the Supabase SQL Editor (choose **Run and enable RLS** if asked). It only adds things: new columns, functions, and three private storage buckets (`pet-photos`, `forms`, `signed-docs`). It does not change existing pets, appointments, or accounts.

Then, as an admin, open **Team > Business settings** and fill in the business phone, email, and address. Feral/TNR and rescue animals use them as their contact, and they print at the top of records and forms.

What's new:

- **Requests tab:** a public booking link (no login, no search, nothing about existing clients is shown). Requests wait for staff to accept, and are matched automatically to an existing profile or shown as possible matches. Admins can turn the link off or replace it.
- **Feral / TNR** on any profile, with the business as the contact.
- **Printing:** pet record (name, owner or Feral/TNR, vaccine status), procedure forms from an appointment or for a whole day, and TNR rosters.
- **Clinic list** (Team tab): admins add clinics with notes; staff pick one when booking. It is an internal note only.
- **Consent forms:** upload a PDF, place signature, date and name fields, then sign in person or send a signing link. Signed copies are saved on the profile.
- **People tab:** each person and the animals they own, foster, or brought in, plus traps and colonies.
- **Grooming:** style presets and per-pet styles, and mobile grooming routes with on-my-way and running-late texts (turn on in Team).
- **All types:** pet photos and microchip lookup.
- **Vet and rescue:** SOAP medical notes, treatment reminders (Care due tab), and expiring read-only record-sharing links for referrals and transfers.
- **Rescue:** intake, status history, fosters, a foster portal login (foster accounts see only their own animals), traps per person, colonies, and TNR clinic-day bulk check-in with trap numbers, outcomes, and release.

Texts are still queued in Messages, not sent.
