ALTER TABLE public.billing_settings
  ADD COLUMN IF NOT EXISTS reminders_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS reminder_first_delay_days integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS reminder_interval_days integer NOT NULL DEFAULT 7,
  ADD COLUMN IF NOT EXISTS reminder_max_count integer NOT NULL DEFAULT 3;
ALTER TABLE public.invoices
  ADD COLUMN IF NOT EXISTS reminder_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_reminder_at timestamptz,
  ADD COLUMN IF NOT EXISTS pdf_path text,
  ADD COLUMN IF NOT EXISTS pdf_filename text;