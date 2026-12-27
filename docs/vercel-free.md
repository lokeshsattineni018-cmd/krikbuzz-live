# GitHub → Vercel Hobby + Neon Free

Use the repository root on branch `vercel-free`. Keep the existing Vercel project and its domain. Skip the Docker guide, `prepare:vercel`, `dist`, and `vercel-site` for this branch. The browser files are identical to the verified version.

## 1. Bring the branch into your GitHub checkout

On the Mac, run from the checkout with the existing GitHub remote. Check that the status is clean before switching. The old production source is `phase-3` and its history is unrelated to the local verified version. Keep both histories. Do not force push.

```sh
cd ~/Downloads/krikbuzz-verified
export PATH="/opt/homebrew/opt/node@24/bin:$PATH"
git status --short
git fetch ../krikbuzz/history/krikbuzz-vercel-free.bundle vercel-free
git switch -c vercel-free FETCH_HEAD
git diff --exit-code 3b4f117 HEAD -- public
git log -1 --oneline
npm ci
npm ci --prefix cloud --ignore-scripts
npm test
npm run test:contract
npm run test:replay
npm run test:ai
npm run build
```

The UI diff should be empty. The base local server still uses SQLite and optional Qwen. PostgreSQL and Redis integration tests skip when no disposable test services are configured. CI supplies both. Never set KB_TEST_POSTGRES to a real database.

## 2. Create the two databases

1. In [Neon](https://console.neon.tech) create a Free project in a region near your Vercel function. Check your free allowance before creating resources. Avoid enabling paid options.
2. Keep one database for Production. Create a separate empty preview branch before adding any user data. Avoid cloning live user data for previews.
3. Select **Connect** for each environment, enable **Connection pooling**, select the database owner in that branch and copy its PostgreSQL connection string. Preserve TLS query parameters. The app needs permission to create its table. Use the pooler address for the app.
4. Paste each value only in its Vercel environment. Never put the URL in source control, the browser app, screenshots or chat. No local database upload is required. Production starts with fresh users, sessions and push keys.

## 3. Configure the existing Vercel project

Open [Krikbuzz project settings](https://vercel.com/lokeshsattineni018-cmds-projects/krikbuzz-live/settings). Confirm the GitHub repository is lokeshsattineni018-cmd/krikbuzz-live. Record the old build settings and current deployment ID for rollback. Keep Production tracking phase-3 while preparing the preview. Avoid other builds during this transition because project settings affect both branches.

Under **Environment Variables** enter the following. Remove conflicting old values from the applicable environment. Do not expose the database URL or AI key with a public prefix.

| Variable | Production | Preview |
|---|---|---|
| DATABASE_URL | Production pooled URL | Separate empty database per preview branch. Scope each pooled URL to its exact Git branch. See [ui-navbar release checks](qa/public-release.md). |
| APP_ORIGIN | https://krikbuzz-live-ten-sandy.vercel.app | Leave unset so the browser must match the preview hostname |
| VAPID_SUBJECT | Optional mailto: address you monitor for push | Leave unset |
| GEMINI_API_KEY | Optional server-side key for Ask | Leave unset |
| GEMINI_MODEL | Optional model available on your account | Leave unset |
| GEMINI_RPM, GEMINI_RPD | Optional limits, default 3 per minute and 15 per rolling day | Leave unset |

Under **Build and Deployment**, choose **Other**, clear the old Root Directory so it uses the repository root, select Node.js 24.x, and remove old Next.js build, output and install overrides. The committed vercel.json sets output to public, runs node scripts/install-cloud.mjs and needs no frontend build. Enable Fluid compute under **Functions** and choose a region near Neon. Leave custom domain assignment enabled. Use the generated project URL as the only browser origin unless you explicitly add another HTTPS domain to APP_ORIGIN, separated by a comma.

## 4. Push and preview from your account

Check git status and your GitHub commit author. Vercel must recognize the GitHub user who authored the tip. If needed create an empty commit using your own verified Git identity. The following push publishes the branch and can start Actions and a Vercel preview. GitHub may require workflow write permission for the CI file.

```sh
git status -sb
git push -u github vercel-free
```

If the branch-specific preview variable was unavailable until the push, add it now and redeploy that preview. Check GitHub Actions and open **Deployments → vercel-free → Visit**. Verify the commit, the six original views, /api/health returning JSON with status ok, and /api/matches containing demo with an increasing seq. Sign up with a disposable account, predict, chat and reload. Check a WebSocket 101 upgrade on /ws in browser developer tools. Preview protection can require browser sign-in.

## 5. Promote only after preview verification

Under **Settings → Environments → Production → Branch Tracking** replace phase-3 with vercel-free and save. Trigger a fresh build on that branch to use Production variables. If a production build has not started, run these commands on vercel-free.

```sh
git commit --allow-empty -m "Build verified app with production settings"
git push github vercel-free
```

Verify the commit and production domain. In a private browser open the [site](https://krikbuzz-live-ten-sandy.vercel.app), [health](https://krikbuzz-live-ten-sandy.vercel.app/api/health) and [matches](https://krikbuzz-live-ten-sandy.vercel.app/api/matches). Test offline reload, worker activation, wicket notifications and microphone access using the final table in [deployment.md](deployment.md). Hosting configuration is separate from the browser permission checks.

## 6. Optional operator setup

Run privately in a Mac zsh terminal. The prompts hide the database URL and password. Use a new email. The operator script refuses to promote existing fan accounts. No admin credentials belong in Vercel settings.

```sh
(
  read -rs "DATABASE_URL?Production pooled URL: " && echo
  read -r "ADMIN_EMAIL?New admin email: "
  read -rs "ADMIN_PASSWORD?New password (12 or more characters): " && echo
  export DATABASE_URL ADMIN_EMAIL ADMIN_PASSWORD
  node scripts/cloud-admin.mjs admin
)
```

Without a provider, commentary, Ask, summaries and moderation use deterministic rules. With a Gemini key on Vercel, Ask can use validated model wording. For optional commentary run this separate one-time preparation before the demo. It can use provider quota. Use the same model as on Vercel. A validated batch updates the repeated delivery template, including replay wording. Failure preserves the existing lines. The batch time is separate from per-ball latency.

```sh
(
  read -rs "DATABASE_URL?Production pooled URL: " && echo
  read -rs "GEMINI_API_KEY?Gemini key: " && echo
  export DATABASE_URL GEMINI_API_KEY
  node scripts/cloud-admin.mjs commentary
)
```

## 7. Verify publicly

Use your own production origin. Each live check registers a fan, sends one accepted chat and one prediction and revokes the two sessions. Synchronize the test machine's clock. The commands below make real requests and consume hosting quotas.

```sh
SITE=https://krikbuzz-live-ten-sandy.vercel.app
npm run test:live -- "$SITE" --hobby
npm run measure:ai -- "$SITE" 100
# Separate strict benchmark, if required by the judge
npm run test:live -- "$SITE"
```

Hobby functions have a 300-second lifetime. The ordinary browser reconnects using its last cursor. The Hobby measurement deliberately reconnects ten clients at halfway and renews the other forty at four minutes, counting any renewal lag as live latency. It reports renewals separately. The original strict run leaves forty sockets uninterrupted and can fail at the hosting cutoff. Never substitute a renewal pass for an uninterrupted pass.

## Storage, operating limits and recovery

PostgreSQL stores kb_demo_v1 with one versioned JSONB snapshot, the match template and timestamped clock segments. A transaction locks one room for each mutation. The clock advances logically every 2.5 seconds using database time, including idle periods. HTTP and WebSocket replay expand the same sequences. A temporary SQLite database in memory applies the same auth, moderation, rank and prediction rules. Nothing relies on a writable persistent function disk. No Qwen worker or Redis instance is required.

This design targets the single demo. Writes serialize, including password derivation and optional Ask calls. Snapshot size grows with fan activity. Live function instances poll revisions every 350 ms with connected sockets, sharing reads across their clients. Sessions and quotas expire. Only the last 128 secondary events are retained for broadcast. A refresh reloads the snapshot. Wicket push is best effort when a function has connected sockets. With no connected clients there is no background push worker. Check Neon storage, transfer, compute and Vercel usage before judging. Free quotas and cold starts can affect availability.

For rollback, restore the previous production deployment and its recorded root and build settings. Restore phase-3 branch tracking. Keep Neon for recovery. Do not delete either Git branch or reset database tables.

References: [Vercel WebSockets](https://vercel.com/docs/functions/websockets), [duration limits](https://vercel.com/docs/functions/configuring-functions/duration), [Git deployments](https://vercel.com/docs/git), [Neon pooling](https://neon.com/docs/connect/connection-pooling).
