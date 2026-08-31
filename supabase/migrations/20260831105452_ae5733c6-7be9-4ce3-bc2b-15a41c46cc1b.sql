ALTER TABLE public.billing_settings
  ADD COLUMN IF NOT EXISTS invoice_prefix text NOT NULL DEFAULT 'F',
  ADD COLUMN IF NOT EXISTS quote_prefix text NOT NULL DEFAULT 'D',
  ADD COLUMN IF NOT EXISTS number_include_year boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS number_padding integer NOT NULL DEFAULT 3,
  ADD COLUMN IF NOT EXISTS invoice_next_number integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS quote_next_number integer NOT NULL DEFAULT 1;