-- Run against the configured database after changing the existing job.
-- Only metadata is inspected: no sync is triggered and no credentials are exposed.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM cron.job
    WHERE jobname = 'gcal-sync-5min'
      AND schedule = '*/30 * * * *'
      AND active
  ) THEN
    RAISE EXCEPTION 'Google Calendar must sync every 30 minutes and remain active';
  END IF;
END;
$$;