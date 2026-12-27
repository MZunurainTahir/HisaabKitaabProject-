-- Exchange rates stored in the database; safe to run repeatedly.
CREATE TABLE IF NOT EXISTS public.exchange_rates (
  currency    TEXT PRIMARY KEY CHECK (currency IN ('PKR','USD','AED','SAR','GBP','EUR')),
  rate_to_pkr NUMERIC(12,4) NOT NULL CHECK (rate_to_pkr > 0),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.exchange_rates (currency, rate_to_pkr) VALUES
  ('PKR',1),('USD',280),('AED',76),('SAR',74.5),('GBP',355),('EUR',305)
ON CONFLICT (currency) DO NOTHING;

DROP TRIGGER IF EXISTS trg_exchange_rates_updated_at ON public.exchange_rates;
CREATE TRIGGER trg_exchange_rates_updated_at
  BEFORE UPDATE ON public.exchange_rates
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.exchange_rates ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.expenses ADD COLUMN IF NOT EXISTS fx_rate NUMERIC(12,4);
UPDATE public.expenses SET fx_rate = ROUND(amount_paisa::numeric / original_paisa, 4) WHERE fx_rate IS NULL;
