ALTER TABLE public.inbound_emails ADD COLUMN IF NOT EXISTS message_id text;
CREATE UNIQUE INDEX IF NOT EXISTS inbound_emails_message_id_unique ON public.inbound_emails(message_id) WHERE message_id IS NOT NULL;
CREATE OR REPLACE FUNCTION public.link_inbound_email_crm() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $function$
DECLARE
  sender text := lower(trim(NEW.from_email));
  linked_client uuid;
  project_ids uuid[];
BEGIN
  NEW.from_email := sender;
  IF NEW.client_id IS NULL THEN
    PERFORM pg_advisory_xact_lock(hashtextextended(sender, 0));
    SELECT id INTO linked_client FROM public.clients WHERE lower(trim(primary_contact_email)) = sender ORDER BY created_at LIMIT 1;
    IF linked_client IS NULL THEN
      SELECT client_id INTO linked_client FROM public.contacts WHERE lower(trim(email)) = sender AND client_id IS NOT NULL ORDER BY created_at LIMIT 1;
    END IF;
    IF linked_client IS NULL AND sender !~ '^(mailer-daemon|postmaster|no-?reply|do-?not-?reply)@'
      AND sender IS DISTINCT FROM lower(trim(NEW.to_email))
      AND NOT EXISTS (SELECT 1 FROM public.profiles WHERE lower(trim(email)) = sender) THEN
      INSERT INTO public.clients(name, primary_contact_email, status, notes)
      VALUES (COALESCE(NULLIF(trim(NEW.from_name), ''), sender), sender, 'prospect', 'Créé depuis un email reçu.') RETURNING id INTO linked_client;
      INSERT INTO public.contacts(client_id, full_name, email, is_primary, contact_role)
      VALUES (linked_client, COALESCE(NULLIF(trim(NEW.from_name), ''), sender), sender, true, 'lead');
      INSERT INTO public.opportunities(client_id, title, stage, source, notes)
      VALUES (linked_client, COALESCE(NULLIF(NEW.subject, ''), 'Premier contact par email'), 'lead', 'email', LEFT(COALESCE(NEW.body_text, ''), 4000));
    END IF;
    NEW.client_id := linked_client;
  END IF;
  IF NEW.project_id IS NULL AND NEW.client_id IS NOT NULL THEN
    SELECT array_agg(id) INTO project_ids FROM public.projects WHERE client_id = NEW.client_id AND status NOT IN ('completed', 'delivered', 'archived', 'cancelled');
    IF cardinality(project_ids) = 1 THEN NEW.project_id := project_ids[1]; END IF;
  END IF;
  RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION public.link_inbound_email_crm() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER trg_link_inbound_email_crm BEFORE INSERT ON public.inbound_emails FOR EACH ROW EXECUTE FUNCTION public.link_inbound_email_crm();