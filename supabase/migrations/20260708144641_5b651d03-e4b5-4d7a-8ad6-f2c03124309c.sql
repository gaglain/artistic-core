
CREATE TABLE public.inbound_emails (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  from_email text NOT NULL,
  from_name text,
  to_email text,
  subject text,
  body_text text,
  body_html text,
  client_id uuid REFERENCES public.clients(id) ON DELETE SET NULL,
  project_id uuid REFERENCES public.projects(id) ON DELETE SET NULL,
  is_read boolean NOT NULL DEFAULT false,
  is_archived boolean NOT NULL DEFAULT false,
  received_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.inbound_emails TO authenticated;
GRANT ALL ON public.inbound_emails TO service_role;

ALTER TABLE public.inbound_emails ENABLE ROW LEVEL SECURITY;

CREATE POLICY "inbound_emails_staff" ON public.inbound_emails
  FOR ALL TO authenticated
  USING (public.is_staff(auth.uid()))
  WITH CHECK (public.is_staff(auth.uid()));

CREATE TRIGGER update_inbound_emails_updated_at
  BEFORE UPDATE ON public.inbound_emails
  FOR EACH ROW EXECUTE FUNCTION public.tg_updated_at();

CREATE OR REPLACE FUNCTION public.notify_task_assigned()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.assignee_id IS NOT NULL AND (TG_OP = 'INSERT' OR NEW.assignee_id IS DISTINCT FROM OLD.assignee_id) THEN
    INSERT INTO public.notifications (user_id, title, body, link, kind)
    VALUES (NEW.assignee_id, 'Nouvelle tâche assignée', NEW.title, '/tasks', 'task');
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_task_assigned ON public.tasks;
CREATE TRIGGER trg_notify_task_assigned
  AFTER INSERT OR UPDATE OF assignee_id ON public.tasks
  FOR EACH ROW EXECUTE FUNCTION public.notify_task_assigned();

CREATE OR REPLACE FUNCTION public.notify_meeting_scheduled()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  staff_id uuid;
BEGIN
  IF NEW.scheduled_at IS NOT NULL THEN
    FOR staff_id IN SELECT user_id FROM public.user_roles WHERE role IN ('admin','staff') LOOP
      INSERT INTO public.notifications (user_id, title, body, link, kind)
      VALUES (staff_id, 'Réunion planifiée : ' || NEW.title,
              to_char(NEW.scheduled_at AT TIME ZONE 'Europe/Paris', 'DD/MM/YYYY HH24:MI'),
              '/meetings', 'meeting');
    END LOOP;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_meeting_scheduled ON public.meetings;
CREATE TRIGGER trg_notify_meeting_scheduled
  AFTER INSERT ON public.meetings
  FOR EACH ROW EXECUTE FUNCTION public.notify_meeting_scheduled();

CREATE OR REPLACE FUNCTION public.notify_inbound_email()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  staff_id uuid;
BEGIN
  FOR staff_id IN SELECT user_id FROM public.user_roles WHERE role IN ('admin','staff') LOOP
    INSERT INTO public.notifications (user_id, title, body, link, kind)
    VALUES (staff_id, 'Nouvel email : ' || COALESCE(NEW.subject, '(sans sujet)'),
            'De ' || COALESCE(NEW.from_name, NEW.from_email),
            '/inbox', 'email');
  END LOOP;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_inbound_email ON public.inbound_emails;
CREATE TRIGGER trg_notify_inbound_email
  AFTER INSERT ON public.inbound_emails
  FOR EACH ROW EXECUTE FUNCTION public.notify_inbound_email();

CREATE INDEX IF NOT EXISTS idx_inbound_emails_received ON public.inbound_emails (received_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_user_created ON public.notifications (user_id, created_at DESC);
