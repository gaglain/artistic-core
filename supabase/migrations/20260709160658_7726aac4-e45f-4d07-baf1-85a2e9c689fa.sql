
CREATE TABLE public.billing_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  company_name text,
  legal_form text,
  address_line1 text,
  address_line2 text,
  postal_code text,
  city text,
  country text DEFAULT 'France',
  email text,
  phone text,
  website text,
  siret text,
  vat_number text,
  ape_code text,
  rcs text,
  share_capital text,
  iban text,
  bic text,
  bank_name text,
  default_tax_rate numeric DEFAULT 0,
  default_payment_terms_days integer DEFAULT 30,
  late_payment_notice text,
  quote_terms text,
  invoice_terms text,
  legal_mentions text,
  footer_notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.billing_settings TO authenticated;
GRANT ALL ON public.billing_settings TO service_role;

ALTER TABLE public.billing_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own billing settings"
ON public.billing_settings
FOR ALL
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

CREATE TRIGGER trg_billing_settings_updated_at
BEFORE UPDATE ON public.billing_settings
FOR EACH ROW EXECUTE FUNCTION public.tg_updated_at();
