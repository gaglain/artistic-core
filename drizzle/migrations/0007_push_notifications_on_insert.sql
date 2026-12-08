CREATE OR REPLACE FUNCTION public.push_new_notifications()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM new_rows WHERE pushed_at IS NULL AND is_read = false) THEN
    BEGIN
      PERFORM net.http_post(
        url := 'https://project--e36482aa-bad9-40bd-a028-77b7a45bf91a.lovable.app/api/public/hooks/badge-sync',
        headers := jsonb_build_object(
          'content-type', 'application/json',
          'apikey', 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFxeHN5YXBnZm5pZHRweGZla3JzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM1MTMyOTEsImV4cCI6MjA5OTA4OTI5MX0.uvshQEE-tCkWOOid0ehjs9Ozn7kd5H5wMK17lEW8gT8'
        ),
        body := '{}'::jsonb,
        timeout_milliseconds := 30000
      );
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'push_new_notifications: %', SQLERRM;
    END;
  END IF;
  RETURN NULL;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.push_new_notifications() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS notifications_push_on_insert ON public.notifications;
CREATE TRIGGER notifications_push_on_insert
AFTER INSERT ON public.notifications
REFERENCING NEW TABLE AS new_rows
FOR EACH STATEMENT
EXECUTE FUNCTION public.push_new_notifications();