# Alunify

A grooming scheduler demo: calendar with color-coded groomers, pet profiles, check-in and checkout, visit reports, and multi-organization logins with a platform console.

**This is a front-end demo.** All data is saved in the browser (localStorage), and passwords are stored as plain text. Do not enter real client information. A production version needs a server, a database, and a real authentication service.

## Files

- `index.html`: the page
- `alunify.css`: styles (colors and light/dark themes are in `:root`)
- `alunify.js`: app logic

Keep the three files in the same folder.

## Run locally

Open `index.html` in a browser.

## Publish with GitHub Pages

1. Create a repository and upload these files to the main branch.
2. Go to **Settings > Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch**, select `main` and `/ (root)`, then save.
4. After a minute or two the site appears at `https://YOUR-USERNAME.github.io/REPO-NAME/`.

## Demo accounts

| Role | Email | Password |
|---|---|---|
| Platform owner | owner@alunify.com | owner123 |
| Org A admin (Aidan) | aidan@alunify.com | demo123 |
| Org A staff (Maya) | maya@alunify.com | demo123 |
| Org A staff (Jo) | jo@alunify.com | demo123 |
| Org B admin (Sam) | sam@alunify.com | demo123 |

Org A employee member code: `PAWS-7K2M`

## Notes

- Fonts load from Google Fonts, so they need an internet connection.
- Each browser keeps its own data. Two people on different devices will not see the same appointments until a shared backend is added.
