ALTER TABLE public.inbound_emails ADD COLUMN direction text NOT NULL DEFAULT 'inbound', ADD COLUMN in_reply_to text, ADD COLUMN reference_ids text[] NOT NULL DEFAULT '{}', ADD COLUMN attachments jsonb NOT NULL DEFAULT '[]', ADD COLUMN mailbox_folder text NOT NULL DEFAULT 'INBOX', ADD COLUMN sent_synced boolean NOT NULL DEFAULT true, ADD COLUMN raw_storage_path text;
CREATE INDEX inbound_emails_direction_date_idx ON public.inbound_emails(direction, received_at DESC);
CREATE OR REPLACE FUNCTION public.link_inbound_email_crm()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  sender text := lower(trim(NEW.from_email));
  linked_client uuid;
  project_ids uuid[];
BEGIN
  NEW.from_email := sender;
  IF NEW.direction = 'outbound' THEN
    IF NEW.client_id IS NULL THEN
      SELECT id INTO NEW.client_id FROM public.clients WHERE lower(trim(primary_contact_email)) = lower(trim(NEW.to_email)) ORDER BY created_at LIMIT 1;
    END IF;
  ELSE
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
  END IF;
  IF NEW.project_id IS NULL AND NEW.client_id IS NOT NULL THEN
    SELECT array_agg(id) INTO project_ids FROM public.projects WHERE client_id = NEW.client_id AND status NOT IN ('completed', 'delivered', 'archived', 'cancelled');
    IF cardinality(project_ids) = 1 THEN NEW.project_id := project_ids[1]; END IF;
  END IF;
  RETURN NEW;
END;
$function$;
CREATE OR REPLACE FUNCTION public.notify_inbound_email()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE staff_id uuid;
BEGIN
  IF NEW.direction = 'outbound' THEN RETURN NEW; END IF;
  FOR staff_id IN SELECT user_id FROM public.user_roles WHERE role IN ('admin', 'collaborator', 'accountant') LOOP
    INSERT INTO public.notifications (user_id, title, body, link, kind)
    VALUES (staff_id, 'Nouvel email : ' || COALESCE(NEW.subject, '(sans sujet)'), 'De ' || COALESCE(NEW.from_name, NEW.from_email), '/inbox', 'email');
  END LOOP;
  RETURN NEW;
END;
$function$;