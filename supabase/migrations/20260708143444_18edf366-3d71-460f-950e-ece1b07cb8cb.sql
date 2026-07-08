
-- Enrich clients
ALTER TABLE public.clients
  ADD COLUMN IF NOT EXISTS legal_name text,
  ADD COLUMN IF NOT EXISTS siret text,
  ADD COLUMN IF NOT EXISTS vat_number text,
  ADD COLUMN IF NOT EXISTS iban text,
  ADD COLUMN IF NOT EXISTS bic text,
  ADD COLUMN IF NOT EXISTS website text,
  ADD COLUMN IF NOT EXISTS payment_terms_days integer DEFAULT 30,
  ADD COLUMN IF NOT EXISTS billing_address_line1 text,
  ADD COLUMN IF NOT EXISTS billing_address_line2 text,
  ADD COLUMN IF NOT EXISTS billing_postal_code text,
  ADD COLUMN IF NOT EXISTS billing_city text,
  ADD COLUMN IF NOT EXISTS billing_country text,
  ADD COLUMN IF NOT EXISTS shipping_address_line1 text,
  ADD COLUMN IF NOT EXISTS shipping_address_line2 text,
  ADD COLUMN IF NOT EXISTS shipping_postal_code text,
  ADD COLUMN IF NOT EXISTS shipping_city text,
  ADD COLUMN IF NOT EXISTS shipping_country text;

-- Enrich contacts
ALTER TABLE public.contacts
  ADD COLUMN IF NOT EXISTS is_primary boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS contact_role text;
-- contact_role suggested values: billing, technical, direction, signatory, general

-- Recurrences table
CREATE TABLE IF NOT EXISTS public.client_recurrences (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  label text NOT NULL,
  description text,
  amount numeric(12,2),
  currency text DEFAULT 'EUR',
  frequency text NOT NULL DEFAULT 'monthly', -- monthly, quarterly, yearly, custom
  interval_months integer NOT NULL DEFAULT 1,
  start_date date NOT NULL DEFAULT (now()::date),
  end_date date,
  next_run_date date,
  auto_invoice boolean NOT NULL DEFAULT false,
  active boolean NOT NULL DEFAULT true,
  notes text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.client_recurrences TO authenticated;
GRANT ALL ON public.client_recurrences TO service_role;

ALTER TABLE public.client_recurrences ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Staff can manage recurrences"
  ON public.client_recurrences
  FOR ALL TO authenticated
  USING (public.is_staff(auth.uid()))
  WITH CHECK (public.is_staff(auth.uid()));

CREATE TRIGGER trg_client_recurrences_updated_at
  BEFORE UPDATE ON public.client_recurrences
  FOR EACH ROW EXECUTE FUNCTION public.tg_updated_at();

CREATE INDEX IF NOT EXISTS idx_client_recurrences_client ON public.client_recurrences(client_id);
CREATE INDEX IF NOT EXISTS idx_client_recurrences_next_run ON public.client_recurrences(next_run_date) WHERE active;
