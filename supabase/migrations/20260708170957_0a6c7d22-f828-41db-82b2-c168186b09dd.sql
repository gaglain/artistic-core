
-- Trigger: on new lead, create a contact record and notify staff.
CREATE OR REPLACE FUNCTION public.on_lead_created()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  staff_id uuid;
  new_contact_id uuid;
BEGIN
  -- Create contact from lead (not linked to a client yet)
  INSERT INTO public.contacts (full_name, email, notes, contact_role)
  VALUES (
    NEW.full_name,
    NEW.email,
    COALESCE('Message : ' || NEW.message, NULL) ||
      CASE WHEN NEW.company IS NOT NULL THEN E'\nEntreprise : ' || NEW.company ELSE '' END ||
      CASE WHEN NEW.activity_type IS NOT NULL THEN E'\nType : ' || NEW.activity_type ELSE '' END,
    'lead'
  )
  RETURNING id INTO new_contact_id;

  -- Notify all staff (admin + collaborator)
  FOR staff_id IN
    SELECT user_id FROM public.user_roles WHERE role IN ('admin','collaborator')
  LOOP
    INSERT INTO public.notifications (user_id, title, body, link, kind)
    VALUES (
      staff_id,
      'Nouveau message de contact : ' || NEW.full_name,
      COALESCE(LEFT(NEW.message, 140), '') || CASE WHEN LENGTH(NEW.message) > 140 THEN '…' ELSE '' END,
      '/crm',
      'lead'
    );
  END LOOP;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_on_lead_created ON public.leads;
CREATE TRIGGER trg_on_lead_created
AFTER INSERT ON public.leads
FOR EACH ROW EXECUTE FUNCTION public.on_lead_created();
