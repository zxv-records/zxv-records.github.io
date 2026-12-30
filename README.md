# ZXV Records artist portal

The submission site for ZXV Records. Artists sign in with Google or email and password, upload a song in any audio format with cover art in any image format, and add real names for themselves and every collaborator. The label owner gets a dashboard with submission counts, file downloads and Discord announcements. The ℗ & © line is set by the label and cannot be edited.

- Database: Neon Postgres (`DATABASE_URL`)
- Hosting: Render (`render.yaml`)
- Uploads: the server's `data/` folder. On the Render free plan there is no disk, so uploads are lost on restart (see the deploy notes).

## What the site does

- Artist accounts with Google sign-in and an email + password fallback. Labels and distributors cannot register.
- Submission form:
  - artist or stage name and real name (both required)
  - song title, genre, language, release date, explicit flag, notes
  - audio upload in any format, up to 12 files, 500 MB each
  - cover art in any image format
  - collaborators, each with an artist name and a real name
  - a read-only ℗ & © line that the server always sets itself
- Owner dashboard, for `OWNER_EMAIL` (default `zxvrecords07official@gmail.com`):
  - counts for submissions, registered artists, artists who submitted, this month, audio files and cover files
  - every submission with artist details, collaborators and notes
  - download single files, a ZIP of one release (audio, cover and `details.txt`), or a CSV of all submissions
  - announcements posted to Discord through a channel webhook, or through the label's bot if a bot token is set
- A Connect button in the top right of every page that links to the Discord invite.
- Black and yellow theme with the ZXV Records logo.
- Artist and owner dashboards are separate.
- Without `DATABASE_URL` the app uses pg-mem, an in-memory Postgres, so you can work locally. Data resets on restart.

## Run locally

```bash
npm install
cp .env.example .env      # then set OWNER_PASSWORD
npm start                 # http://127.0.0.1:3000
```

Owner login uses `OWNER_EMAIL` + `OWNER_PASSWORD`, or the same email with **Continue with Google** when Google login is configured. If `OWNER_PASSWORD` is empty, the server prints a random password once in the console.

Extra accounts go in `.env` as `EXTRA_ACCOUNTS=email|password|name|role`, with role `owner` or `artist`. Remove the line and restart to stop syncing it. An account that already exists in Neon stays until you delete it.

## Environment variables

| Variable | What it does |
| --- | --- |
| `DATABASE_URL` | Neon Postgres connection string (Project → Connect → Node.js) |
| `OWNER_EMAIL` | Email that always gets the owner dashboard. Default `zxvrecords07official@gmail.com` |
| `OWNER_PASSWORD` | Owner password. Synced to this value on each start |
| `EXTRA_ACCOUNTS` | Extra accounts, synced on each start. Format `email|password|name|role`, separated by `;` |
| `GOOGLE_CLIENT_ID` | Google OAuth client ID. Turns on Continue with Google together with the secret |
| `GOOGLE_CLIENT_SECRET` | Google OAuth client secret |
| `GOOGLE_REDIRECT_URI` | Optional. Set it only when the site URL differs from the address in the browser. Default is `<site>/api/auth/google/callback` |
| `DISCORD_INVITE_URL` | Discord invite for the Connect button. Default `https://discord.gg/5DrEKyrQg` |
| `DISCORD_WEBHOOK_URL` | Discord channel webhook for announcements |
| `DISCORD_BOT_TOKEN` | Optional. Discord bot token. Announcements use the bot when this and a channel ID are set |
| `DISCORD_CHANNEL_ID` | Optional default channel ID for the bot. The owner can also set it in the dashboard |
| `DATA_DIR` | Folder for uploads. The Render disk mount is `/var/data` |
| `PORT` | Server port. Render sets this |

## Google login

1. Open [Google Cloud Console](https://console.cloud.google.com/) → **APIs & Services → Credentials**.
2. If asked, create a project and set up the **OAuth consent screen**: External, app name `ZXV Records`, your own email as support email and as a test user.
3. **Create credentials → OAuth client ID → Web application**.
4. Add the **Authorized redirect URI**: `https://YOUR-SITE.onrender.com/api/auth/google/callback`. For local tests also add `http://127.0.0.1:3000/api/auth/google/callback`.
5. Put the client ID and secret into `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in the Render dashboard (or local `.env`).
6. Restart. The login page shows **Continue with Google**. `zxvrecords07official@gmail.com` gets the owner dashboard. Other Google accounts become normal artist accounts.

## Deploy on Render

### Neon

1. Make a project at [neon.com](https://neon.com). The free tier is enough.
2. Open the project → **Connect** → copy the **Node.js** connection string. It looks like `postgresql://user:password@ep-xxx.us-east-2.aws.neon.tech/neondb?sslmode=require`.
3. Tables are created on first start.

### Render

1. Push this folder to GitHub.
2. In Render choose **New → Blueprint** and pick the repo. Render reads `render.yaml`. To set it up by hand instead: **New → Web Service**, runtime Node, build `npm ci`, start `npm start`, health check `/api/health`.
3. Set the secret env vars in the dashboard (the blueprint leaves them empty): `DATABASE_URL`, `OWNER_PASSWORD`, `EXTRA_ACCOUNTS`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `DISCORD_WEBHOOK_URL`.
4. Open the Render URL and log in with `zxvrecords07official@gmail.com`.

#### Free plan

`render.yaml` uses `plan: free` and has no disk. Uploads go to the server's `data/` folder and are lost when the service sleeps (after about 15 minutes without traffic), restarts or deploys. Accounts, sessions and submission records stay in Neon. Download important uploads from the owner dashboard before a restart.

For permanent file storage, move the service to the **Starter** plan, add a disk at `/var/data`, and set `DATA_DIR=/var/data`. `render-starter.yaml` has this setup.

### Discord announcements

Webhook setup:

1. In Discord, open the announcement channel → **Edit Channel → Integrations → Webhooks → New Webhook**.
2. Copy the webhook URL.
3. Put it in `DISCORD_WEBHOOK_URL` on Render, or paste it in the owner dashboard under **Announcements → Post with a webhook** and save.
4. Write a title and message, then click **Send to Discord**.

Bot setup, if you want it later:

1. Open the [Discord Developer Portal](https://discord.com/developers/applications) → **New Application**, name it `ZXV Records`.
2. **Bot → Reset Token**, copy the token into `DISCORD_BOT_TOKEN`.
3. **OAuth2 → URL Generator**: scope `bot`, permissions **Send Messages** and **View Channels**. Open the URL and add the bot to your server.
4. In Discord, turn on **Settings → Advanced → Developer Mode**, right-click the announcement channel and click **Copy Channel ID**. Set `DISCORD_CHANNEL_ID`, or save the ID in the owner dashboard.
5. When the bot token and channel ID are both set, announcements use the bot first.

## Notes

- Max upload: 500 MB per file, 12 audio files per release. Change `MAX_UPLOAD_BYTES` and `MAX_AUDIO_FILES` in `server.js`.
- Sessions live in the database and use an HttpOnly cookie (Secure in production).
- The owner password is read from `OWNER_PASSWORD` at each start.
- Google accounts have no password. Use **Continue with Google** for them.
