-- Google Play real-time notifications now arrive (test delivered 6 Dec 2026), so the temporary hourly sweep
-- (20261206000100_play_sync.sql) is removed.
select cron.unschedule('play-sync');
