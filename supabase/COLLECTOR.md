# Server collector (free tier)

Collects Google News, Bing News, blog feeds, GDELT, Hacker News, Mastodon and Reddit every 30 minutes, with LENS closed.
It also **permanently deletes** collected mentions older than 90 days (starred or noted ones stay).

1. Supabase dashboard > Edge Functions > deploy a new function named `collect`; paste `functions/collect/index.ts`. Turn off "Verify JWT".
2. Edge Functions > Secrets: add `CRON_SECRET` (a long random string). Optional: `YOUTUBE_API_KEY` (free YouTube Data API key).
3. SQL editor: run `cron.sql` after replacing the two placeholders.
4. Open LENS > Settings > Sources: Google News, Bing and blog feeds appear after the first run.

After changing the collector code: `npm run build:collector`, then paste the new file.
