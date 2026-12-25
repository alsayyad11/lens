# Server collector (free tier)

Every 30 minutes, with LENS closed: collects Google News, Bing News, blog feeds, App Store reviews, GDELT, Hacker News, Mastodon and Reddit (YouTube with a free key), sends Telegram, Slack or webhook alerts, and serves a read API.

It also **permanently deletes** collected mentions older than 90 days (starred or noted ones stay). Export older ones first if you need them.

## Deploy from Cloud Shell (or any terminal), inside the project folder

```bash
npx supabase login
```

```bash
export REF=gvnllwcjgeupqzqskyou SECRET=$(openssl rand -hex 32) &&
npx supabase secrets set CRON_SECRET=$SECRET --remote=$REF --yes &&
npx supabase functions deploy collect --no-verify-jwt --use-api --remote=$REF --yes &&
sed -e "s/YOUR_PROJECT/$REF/" -e "s/YOUR_CRON_SECRET/$SECRET/" supabase/cron.sql
```

The last command prints the schedule SQL. Paste it into the Supabase dashboard's SQL editor and run it. It contains the secret, so do not share it.

Optional YouTube: create a `YOUTUBE_API_KEY` secret in the dashboard (Edge Functions > Secrets).

Then fill in Settings > Alerts and API in LENS.

## API

`GET /functions/v1/collect?ws=<workspace id>&limit=100` with the header `x-api-key`. The exact command, with your key, is shown in Settings.

After changing the collector code: `npm run build:collector`, then deploy again.
