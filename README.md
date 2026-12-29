# ZXV Records — Artist Portal

Artist-only music submission site for ZXV Records. Artists sign up with Google (Gmail) or email and password, upload a release (any audio format, any cover format), add real names for the artist and every collaborator, and submit. The label owner gets a dashboard with submission counts, file downloads and Discord announcements sent by the label's Discord bot. The ℗ & © line is fixed by the label and cannot be changed.

- **Database:** Neon Postgres (`DATABASE_URL`)
- **Hosting:** Render (`render.yaml`)
- **Uploads:** saved in the server's `data/` folder. On the Render free plan there is no disk, so uploaded files are lost on restart (see the deploy notes).

## Features

- Artist accounts: **Continue with Google** (one click) and email + password as a fallback. No label / distributor accounts.
- Submission form:
  - Artist details with required **artist / stage name** and **real name**
  - Release details (title, genre, language, release date, explicit, notes)
  - Audio upload: **any format**, up to 12 files, 500 MB each
  - Cover art upload: **any image format**
  - Collaborators: each needs an artist / stage name and a **real name**
  - ℗ & © line: read-only, locked. The server always sets the label line and ignores client values.
- Owner dashboard (only for `OWNER_EMAIL`, default `zxvrecords07official@gmail.com`):
  - Counts: **total song submissions**, **registered artists**, **artists who submitted**, this month, audio files, cover files
  - List of all submissions with artist details, collaborators and notes
  - Download any single file, a ZIP of one release (audio + cover + `details.txt`), or a CSV of all submissions
  - Announcements: write a message and the **Discord bot** posts it in the announcement channel. A channel webhook can be set as a backup.
- "Connect" button in the top right of every page, always links to the Discord invite.
- Black and yellow theme with the ZXV Records logo.
- Artist dashboard ("Artist dashboard" + "Submit a release") and owner dashboard are separate.
- Local development without Neon: if `DATABASE_URL` is empty, the app uses an in-memory Postgres-compatible dev database (pg-mem). Data resets on restart. Production uses Neon.

## Run locally

```bash
npm install
cp .env.example .env      # then edit OWNER_PASSWORD
npm start                 # http://127.0.0.1:3000
```

Owner login: `OWNER_EMAIL` + `OWNER_PASSWORD` from `.env`, or the same email with **Continue with Google** when Google login is set up. If `OWNER_PASSWORD` is missing, a random password is printed once in the console.

Extra accounts: add them in `.env` as `EXTRA_ACCOUNTS=email|password|name|role`. Use `owner` to give the account the owner dashboard, or `artist` for a normal artist account. Remove the line and restart to stop syncing it (an existing account in Neon stays until you delete it).

## Environment variables

| Variable | What it does |
| --- | --- |
| `DATABASE_URL` | Neon Postgres connection string (Project → Connect → Node.js) |
| `OWNER_EMAIL` | Email that always gets the owner dashboard. Default `zxvrecords07official@gmail.com` |
| `OWNER_PASSWORD` | Password for the owner account. On restart the owner password is synced to this value |
| `EXTRA_ACCOUNTS` | Optional extra accounts, synced on every start. Format: `email|password|name|role` (role `owner` or `artist`). Separate accounts with `;` |
| `GOOGLE_CLIENT_ID` | Google OAuth client ID. Turns on **Continue with Google** together with the secret |
| `GOOGLE_CLIENT_SECRET` | Google OAuth client secret |
| `GOOGLE_REDIRECT_URI` | Optional. Only set it when the site URL differs from the address in the browser. Default: `<site>/api/auth/google/callback` |
| `DISCORD_INVITE_URL` | Discord invite for the Connect button. Default `https://discord.gg/5DrEKyrQg` |
| `DISCORD_BOT_TOKEN` | Discord bot token. Announcements are posted by the bot. Server only, never sent to the browser |
| `DISCORD_CHANNEL_ID` | Optional default announcement channel ID. The owner can also set it in the dashboard |
| `DISCORD_WEBHOOK_URL` | Optional backup announcement webhook. Used only when the bot or channel is not set |
| `DATA_DIR` | Folder for uploads. Render disk mount is `/var/data` |
| `PORT` | Server port (Render sets it) |

## Google login setup

1. Open [Google Cloud Console](https://console.cloud.google.com/) → **APIs & Services → Credentials**.
   If asked, create a project and configure the **OAuth consent screen** (External, app name `ZXV Records`, add your own email as a test user while the app is in Testing).
2. **Create credentials → OAuth client ID → Web application**.
3. Add **Authorized redirect URIs**:
   - `https://YOUR-RENDER-SITE.onrender.com/api/auth/google/callback`
   - for local tests: `http://127.0.0.1:3000/api/auth/google/callback`
4. Copy the client ID and client secret into `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` (Render dashboard env vars, or `.env` locally).
5. Restart the server. The auth pages now show **Continue with Google**. When `zxvrecords07official@gmail.com` logs in with Google, the server gives that account the owner dashboard. Any other Google account gets a normal artist account.

## Deploy: Neon + Render

### 1. Neon (database)

1. Create a project at [neon.com](https://neon.com) (free tier works).
2. Open the project → **Connect** → copy the **Node.js** connection string. It looks like:
   `postgresql://user:password@ep-xxx.us-east-2.aws.neon.tech/neondb?sslmode=require`
3. Tables are created automatically on first start.

### 2. Render (web service)

1. Push this `zxv-records` folder to a GitHub repository.
2. In Render: **New → Blueprint** and pick the repo. Render reads `render.yaml`.
   - If you prefer to set it up by hand: **New → Web Service**, runtime Node, build `npm ci`, start `npm start`, health check `/api/health`.
3. Set the secret env vars in the Render dashboard (Blueprint leaves them empty):
   - `DATABASE_URL` = your Neon connection string
   - `OWNER_PASSWORD` = your chosen owner password
   - `EXTRA_ACCOUNTS` = your extra accounts (optional)
   - `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` = from the Google setup above
   - `DISCORD_BOT_TOKEN`, `DISCORD_CHANNEL_ID` = from the Discord bot setup below
   - `DISCORD_WEBHOOK_URL` = optional backup
4. Deploy, then open the Render URL and log in with `zxvrecords07official@gmail.com` (Google or `OWNER_PASSWORD`).

#### Free plan
`render.yaml` uses `plan: free` and has no disk. On the free plan:
- Uploads go to the server's local `data/` folder. They are lost when the service sleeps (after about 15 minutes with no traffic), restarts or deploys. Accounts, sessions and submission records stay in Neon.
- Download or export important uploads from the owner dashboard before the service restarts.

For permanent file storage, switch the service to the **Starter** plan, add a disk with mount path `/var/data`, and set `DATA_DIR=/var/data`.

#### Starter plan
Use `render-starter.yaml` as the Blueprint instead of `render.yaml`. It sets `plan: starter`, attaches a 5 GB disk at `/var/data` and sets `DATA_DIR=/var/data`. Render disks need the Starter plan or higher.

### 3. Discord bot for announcements

1. Open the [Discord Developer Portal](https://discord.com/developers/applications) → **New Application**, name it `ZXV Records`.
2. **Bot** → **Reset Token** → copy the token → set `DISCORD_BOT_TOKEN` on the server.
3. **OAuth2 → URL Generator**: tick scope `bot`, tick permission **Send Messages** (and **View Channels**), open the generated URL and add the bot to your server.
4. In Discord, open **Settings → Advanced** and turn on **Developer Mode**. Right-click your announcement channel → **Copy Channel ID**.
5. In the owner dashboard → **Announcements** → paste the ID → **Save channel**. The server checks the channel with the bot and shows its name. Or set `DISCORD_CHANNEL_ID` on the server.
6. Write a title and message → **Send to Discord**. The bot posts it in the channel.

If the bot is not ready yet, open **Use a webhook instead** in the same card: **Edit Channel → Integrations → Webhooks → New Webhook**, copy the URL, paste it and save. The bot is always used first when both are set.

## Notes

- Max upload: 500 MB per file, 12 audio files per release. Change `MAX_UPLOAD_BYTES` / `MAX_AUDIO_FILES` in `server.js` if needed.
- Sessions are stored in the database and use an HttpOnly cookie (Secure in production).
- The owner password is read from `OWNER_PASSWORD` each start, so changing the env var and restarting changes the password.
- Google accounts have no password. Use **Continue with Google** for those accounts.
