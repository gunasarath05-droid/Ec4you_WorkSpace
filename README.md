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

## Storage: MongoDB + Google Sheet copy

With `MONGODB_URI` set, **MongoDB is the main store** (reads/writes take ~20–100 ms). Every new
member, task and status change is then copied to the Google Sheet **in the background**, after the
response is sent, so nobody waits for Google. Only the columns listed in `TASK_COLUMNS` /
`MEMBER_COLUMNS` in [`src/lib/sheet-sync.ts`](src/lib/sheet-sync.ts) go to the Sheet.

- The copy is **one-way**: edits typed into the Sheet are not read back. Change data in the app.
- If the Sheet is unreachable, records stay marked as pending in MongoDB and are sent after the next save.
- Setup: create a free MongoDB Atlas cluster (pick the region closest to your Vercel functions,
  e.g. Mumbai `ap-south-1` with Vercel region `bom1`), allow network access from `0.0.0.0/0`,
  and put the connection string in `MONGODB_URI` (in `.env.local` and in Vercel → Settings →
  Environment Variables).
- Moving from Sheet-only storage: `node scripts/migrate-sheet-to-mongo.mjs` (dry run), then
  `--write`. It skips anything already in MongoDB, so it is safe to run again.

## Sign-in

With `AUTH_SECRET` set (plus MongoDB and the Apps Script), sign-in is **email + a 6-digit code**:

1. Enter the work email → a code is emailed (from the Google account that deployed the Apps Script,
   via `MailApp`; only to `@ec4you.in`, set by `MAIL_DOMAIN` in `Code.gs`).
2. Enter the code (10 minutes; 5 wrong tries and it's dead; a new code at most once a minute and
   5 times an hour). Known members are in; a new email fills in name + team once.

After pasting a new `Code.gs`, run **`authorizeMail`** once from the Apps Script editor and allow
"Send email as you"; otherwise codes can't be sent ("You do not have permission to call MailApp").

The session cookie is signed with `AUTH_SECRET`, so it can't be edited to another member's id.
Without `AUTH_SECRET` the app keeps the older email-only sign-in. Gmail allows about 100 Apps Script
emails a day (Google Workspace about 1,500); with "Keep me signed in" people sign in about once a month.

## Attendance

`/attendance` shows each member's month, and `/admin` → **Attendance** shows everyone in a grid.
Every day resolves to one status, in this order:

1. **Week off**: every Sunday (Saturdays are working days)
2. **Holiday**: dates the admin adds under Admin → **Holidays**
3. **Set by Admin**: Present / Half day / Leave / Absent, with an optional note (click a day in the grid)
4. **Leave / Half day**: applied by the member (no approval needed; up to 7 days back, 4 months ahead)
5. **Present**: the member posted at least one task update that day (no late cut-off)
6. **Not updated**: none of the above. Nothing is turned into leave automatically.

Days before a member registered aren't counted. Needs MongoDB.

## Install on phones (PWA)

The site is an installable app: `src/app/manifest.ts` (name, icons, opens at Morning Meeting,
standalone), `public/pwa/*` icons (including a maskable one for Android), iOS web-app meta tags in
`src/app/layout.tsx`, and a service worker (`public/sw.js`).

- **Android / Chrome / Edge**: sidebar **Install app** (or the browser menu → Install app).
- **iPhone**: Safari → Share → **Add to Home Screen** (the sidebar button shows these steps).
- The service worker caches only build files, icons and animations. Pages, API calls and chat are
  never cached, so nothing signed-in is stored on the phone; with no connection an offline page shows.
- Changing `public/sw.js`: bump `VERSION` at the top so phones drop the old cache.

## Content calendar

`/content` mirrors the team's content sheet. Each deliverable has **Date · Client · Deliverable Type
(Poster / Reel / Carousel / Story) · Title · Niche · Shoot required** and statuses (a Deliverable ID
like `DEL-00001` is stored for each entry but not shown in the app): **Shoot** (Not needed / Pending / Scheduled / Done),
**Script** (Not started / Writing / Review / Approved), **Deliverable** (Not started / Designing / Review /
Changes / Ready), **Shared with client**, **Confirmed by client**, **Posted**.

Views: **Daily deliverables** (one date, all clients), **Client calendar** (one client, month grid),
**Master calendar** (all clients per day with P/R/C/S badges, type filter) and **Master deliverables**
(table with every column; statuses change right in the table).

- Plan (client, date, type, title, niche, shoot required; add/delete): **Content Writer** and **Admin**
  teams and `ADMIN_EMAILS` (`CONTENT_EDITOR_TEAMS` in `src/lib/content.ts`).
- Statuses: anyone signed in, so designers, videographers and writers mark their own part.
- Entries from the first version (creative/concept/shoot) are converted automatically on first use.

## Reminders, notifications, carry-over, chat

- **Daily reminder**: Vercel Cron calls `/api/cron/reminder` Monday–Saturday at 05:30 UTC
  (11:00 IST; on the free plan it may run any time within that hour). Members whose day is still
  **Not updated** get an email (via the Apps Script) and a bell notification, at most once a day.
  Needs `CRON_SECRET`. Admins can also press **Send reminders now** in Admin → Attendance.
- **Notifications** (sidebar bell): reminders, an admin editing/deleting your task or setting your
  attendance, new holidays, plus unread chat count. Kept 30 days.
- **Carry-over**: Morning Meeting lists your Pending / In Progress tasks from earlier days.
  **Continue today** copies one to today (counts as today's update); **Mark completed** closes it.
- **Chat** (`/chat`): one room per team plus one-to-one messages. The page checks for new messages
  every 3 seconds while open. Messages are deleted 20 hours after sending (MongoDB TTL).

## Admin panel

`/admin` (shown in the sidebar for admins only) lets admins edit or delete any task, rename members,
change their team, block/unblock them, and add, edit, hide or delete clients. It needs MongoDB.

- `ADMIN_EMAILS`: comma-separated emails allowed in. Everyone else gets a 404.
- `ADMIN_PASSWORD`: asked once per browser (unlock lasts 12 hours). Sign-in is email-only, so this
  password is what actually protects the panel; keep it long and private.
- Members with tasks and clients used by tasks can't be deleted (history would lose names);
  block or hide them instead.
- Deleting a task removes its Sheet row too. That needs the latest `google-apps-script/Code.gs`
  deployed as a new version; with an older script the row is marked `Deleted` instead.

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
