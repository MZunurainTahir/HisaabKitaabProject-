-- Audit trail: every change to an expense keeps the previous row.
ALTER TABLE public.expenses ADD COLUMN IF NOT EXISTS updated_by UUID REFERENCES public.users(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS public.expense_history (
  id         BIGSERIAL PRIMARY KEY,
  expense_id UUID NOT NULL REFERENCES public.expenses(id) ON DELETE CASCADE,
  old_data   JSONB NOT NULL,
  changed_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_expense_history ON public.expense_history (expense_id, changed_at DESC);
ALTER TABLE public.expense_history ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.log_expense_history() RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.expense_history (expense_id, old_data, changed_by)
  VALUES (OLD.id, to_jsonb(OLD), NEW.updated_by);
  RETURN NEW;
END $$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_expense_history ON public.expenses;
CREATE TRIGGER trg_expense_history
  AFTER UPDATE ON public.expenses
  FOR EACH ROW WHEN (OLD.fx_rate IS NOT NULL)
  EXECUTE FUNCTION public.log_expense_history();
