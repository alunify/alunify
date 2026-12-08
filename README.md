# Alunify

Scheduling for pet groomers, vet clinics and rescues: calendar, pet profiles, public booking requests, consent forms with e-signatures, medical notes, treatment reminders, mobile grooming routes, and rescue/TNR tools (intake, fosters, traps, colonies, clinic days).

## What's in this folder

| File | What it is |
| --- | --- |
| `index.html` | The whole app in one file. Open it in a browser, or host it with GitHub Pages. |
| `supabase/schema.sql` | Database setup for Supabase: tables, security rules, file storage and the public functions. |
| `.nojekyll` | Tells GitHub Pages to serve the files exactly as they are. |

## Current status: prototype

Right now `index.html` saves everything in the browser you're using (local storage). That means:

- Each browser has its own separate copy of the data.
- Booking, signing and record-share links only work in the browser that made them.
- Texts and emails are queued in Messages, not actually sent.
- The demo accounts and passwords are built into the page. Don't enter real client data yet.

`supabase/schema.sql` is the database the real version will use. Running it doesn't change the app yet: the next step is to switch the app from browser storage to Supabase and real logins.

## Put the app on GitHub

1. Create a new repository on GitHub (for example `alunify`).
2. Upload everything in this folder (Add file → Upload files), keeping the `supabase` folder.
3. To get a web address: Settings → Pages → Build and deployment → Source: *Deploy from a branch*, Branch: `main`, folder `/ (root)` → Save. After a minute the app is at `https://<your-username>.github.io/alunify/`.

## Set up Supabase

1. Create a project at supabase.com.
2. SQL Editor → New query → paste all of `supabase/schema.sql` → Run. It's safe to run again later.
3. Follow the "First-time setup" steps at the bottom of the file to make yourself the platform admin and create your first organization.
4. From Project Settings → API, keep the **Project URL** and the **anon public** key handy for connecting the app.

**Never** put the `service_role` key in the app, in GitHub, or anywhere public. Anyone with it can read and change your whole database.

## Demo accounts (prototype only)

| Account | Email | Password |
| --- | --- | --- |
| Platform owner | owner@alunify.com | owner123 |
| Grooming admin | aidan@alunify.com | demo123 |
| Grooming staff | maya@alunify.com | demo123 |
| Rescue admin | rescue@alunify.com | demo123 |
| Rescue vet | patel@alunify.com | demo123 |
| Foster | foster@alunify.com | demo123 |

## Notes

- PDF viewing and signing load pdf.js and pdf-lib from cdnjs, so they need an internet connection.
- Microchip lookups link to the AAHA Universal Pet Microchip Lookup.
