# Workspace EC4U – Morning Meeting

A Next.js 15 (App Router, TypeScript) app for the daily morning meeting:
**Login (email) → Client & Task Update → Today’s Task List**,
plus **Dashboard**, **Team Tasks** (all teams) and **Self Task Report** in the sidebar.

## Run it

```bash
npm install
cp .env.example .env.local   # optional – change the allowed email domain
npm run dev                  # http://localhost:3000
```

Sign in with your `@ec4you.in` email. The first time, you enter your name and team once
(saved to `data/members.json`); after that the email alone signs you in, and the meeting flow
skips straight to Client & Task with your team and name already set.

## Store data in Google Sheets

Members and tasks are saved in a Google Sheet (tabs **Members** and **Tasks**) through a small
Apps Script web app. No Google Cloud account or billing needed. Without these settings the app
uses local files in `data/`.

1. **Create the Sheet** (any name) in the Google account that should own the data.
2. **Add the script:** in the Sheet, *Extensions → Apps Script*. Delete what's in `Code.gs` and paste
   [`google-apps-script/Code.gs`](google-apps-script/Code.gs). Change `SECRET` on the first lines to a
   long random value. Click **Save**.
3. **Deploy:** *Deploy → New deployment →* gear icon → **Web app**.
   - Execute as: **Me**
   - Who has access: **Anyone**

   Click **Deploy**, allow access when Google asks ("Advanced → Go to … (unsafe)" is expected for
   your own script), and copy the **Web app URL** (ends in `/exec`).
4. **Configure the app** in `.env.local`:
   ```
   GOOGLE_SCRIPT_URL=<web app URL>
   GOOGLE_SCRIPT_SECRET=<same value as SECRET>
   ```
5. Restart `npm run dev`. The script creates both tabs and their header rows on first use.
   Opening the web app URL in a browser shows "bridge is running" if the deployment works.

"Anyone" access is safe here because every request must carry the secret; without it the script
replies `unauthorized`. Keep the secret out of chat and screenshots. If you edit `Code.gs` later,
use *Deploy → Manage deployments → Edit → Version: New version* so the URL stays the same.

**Editing in the Sheet:** you can change **Status** (Pending / In Progress / Completed, any case),
titles, details and so on; the app picks it up within about 10 seconds. Columns are matched by header
name, so you can reorder or add your own columns, but don't rename the app's headers or edit the
**ID** / **Created at** columns. Rows in `data/*.json` are not copied to the Sheet automatically.

## How it works

| Path | What it does |
| --- | --- |
| `src/lib/data.ts` | Teams, work types per team, and the client list. Edit them here. |
| `src/lib/members.ts` | Members who registered on first sign-in (Sheet tab **Members**, or `data/members.json`). |
| `src/lib/sheets.ts` | Talks to the Apps Script web app: read (10 s cache), append, update by ID. |
| `google-apps-script/Code.gs` | The script you paste into the Sheet; creates tabs/headers and writes rows as plain text. |
| `src/lib/store.ts` | Tasks (Sheet tab **Tasks**, or `data/tasks.json`). |
| `src/app/actions.ts` | Server actions: `login`, `logout`, `submitTask` (validates input; date & time are captured on the server). |
| `src/middleware.ts` | Sends signed-out visitors to `/login`. |
| `src/app/(app)/meeting/MeetingFlow.tsx` | The 4-step morning meeting flow. |
| `src/app/(app)/dashboard` | Today’s stats and team-wise submission progress. |
| `src/app/(app)/team-tasks` | Every team’s tasks, filter by team, date and search. |
| `src/app/(app)/self-report` | The signed-in member’s own history, by period and status. |

Times are shown and grouped in IST (`Asia/Kolkata`).

## Before going to production

- **Storage:** use the Google Sheet (above) on any host. The JSON files are for local use only;
  serverless hosts (Vercel) can’t write to disk. A Sheet comfortably handles a team this size;
  if it grows to many thousands of rows, move to a database (Postgres/Supabase).
- **Auth:** login is email-only (no password or email code), so anyone who knows a colleague’s
  address can sign in as them. Before wider use, add a one-time email code or Google Workspace
  sign-in (Auth.js / Supabase Auth), and move teams/members/clients into the database.
