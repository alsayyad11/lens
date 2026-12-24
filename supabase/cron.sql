-- Runs the collector every 30 minutes. Paste into the Supabase SQL editor after deploying the "collect" function.
-- Replace YOUR_PROJECT with the project ref and YOUR_CRON_SECRET with the same value set on the function.
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule('lens-collect', '*/30 * * * *', $$
  select net.http_post(
    url := 'https://YOUR_PROJECT.supabase.co/functions/v1/collect',
    headers := jsonb_build_object('x-cron-secret', 'YOUR_CRON_SECRET'),
    timeout_milliseconds := 150000
  )
$$);
-- To stop: select cron.unschedule('lens-collect');
