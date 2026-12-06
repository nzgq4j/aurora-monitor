-- Hourly check of Google Play memberships whose paid period has ended (/api/cron/play-sync), with a
-- single-use ticket as for social posting: a cancelled one moves to Free on its billing date even if
-- Google's real-time notification never arrived.
select cron.schedule(
  'play-sync',
  '17 * * * *',
  $$
  with t as (insert into private.cron_tickets default values returning token)
  select net.http_post(
    url     := 'https://www.polarlights.io/api/cron/play-sync',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-ticket', t.token::text),
    body    := '{}'::jsonb,
    timeout_milliseconds := 60000
  ) from t;
  $$
);
