ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS pushed_at timestamptz;

CREATE INDEX IF NOT EXISTS notifications_pending_push_idx
  ON public.notifications (user_id) WHERE pushed_at IS NULL AND is_read = false;

CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

SELECT cron.unschedule('badge-sync-push') WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'badge-sync-push');

SELECT cron.schedule(
  'badge-sync-push',
  '* * * * *',
  $$
  SELECT net.http_post(
    url := 'https://artistic-core.lovable.app/api/public/hooks/badge-sync',
    headers := jsonb_build_object('content-type','application/json','apikey','eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFxeHN5YXBnZm5pZHRweGZla3JzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM1MTMyOTEsImV4cCI6MjA5OTA4OTI5MX0.uvshQEE-tCkWOOid0ehjs9Ozn7kd5H5wMK17lEW8gT8'),
    body := '{}'::jsonb
  );
  $$
);