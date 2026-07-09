CREATE OR REPLACE FUNCTION public.notify_inbound_email()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  staff_id uuid;
BEGIN
  FOR staff_id IN
    SELECT user_id
    FROM public.user_roles
    WHERE role IN ('admin', 'collaborator', 'accountant')
  LOOP
    INSERT INTO public.notifications (user_id, title, body, link, kind)
    VALUES (
      staff_id,
      'Nouvel email : ' || COALESCE(NEW.subject, '(sans sujet)'),
      'De ' || COALESCE(NEW.from_name, NEW.from_email),
      '/inbox',
      'email'
    );
  END LOOP;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.notify_meeting_scheduled()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  staff_id uuid;
BEGIN
  IF NEW.scheduled_at IS NOT NULL THEN
    FOR staff_id IN
      SELECT user_id
      FROM public.user_roles
      WHERE role IN ('admin', 'collaborator', 'accountant')
    LOOP
      INSERT INTO public.notifications (user_id, title, body, link, kind)
      VALUES (
        staff_id,
        'Réunion planifiée : ' || NEW.title,
        to_char(NEW.scheduled_at AT TIME ZONE 'Europe/Paris', 'DD/MM/YYYY HH24:MI'),
        '/meetings',
        'meeting'
      );
    END LOOP;
  END IF;

  RETURN NEW;
END;
$$;