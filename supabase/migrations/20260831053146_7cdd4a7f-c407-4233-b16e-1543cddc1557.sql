ALTER TABLE public.clients
  ADD COLUMN IF NOT EXISTS uses_umbrella boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS umbrella_fee_percent numeric NOT NULL DEFAULT 0;

ALTER TABLE public.invoices
  ADD COLUMN IF NOT EXISTS uses_umbrella boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS umbrella_fee_percent numeric NOT NULL DEFAULT 0;