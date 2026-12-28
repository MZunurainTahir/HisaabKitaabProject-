-- HisaabKitaab 3.0 - Idempotent PostgreSQL / Supabase Migration
-- Safe to run multiple times without dropping existing data.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ─── Updated-at trigger helper ───
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ─── Users ───
CREATE TABLE IF NOT EXISTS public.users (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email                 TEXT NOT NULL UNIQUE,
  username              TEXT UNIQUE,
  first_name            TEXT NOT NULL,
  last_name             TEXT NOT NULL,
  display_name          TEXT NOT NULL,
  dob                   DATE NOT NULL,
  avatar_url            TEXT,
  default_currency      TEXT NOT NULL DEFAULT 'PKR' CHECK (default_currency IN ('PKR', 'USD', 'AED', 'SAR', 'GBP', 'EUR')),
  theme                 TEXT NOT NULL DEFAULT 'light' CHECK (theme IN ('light', 'dark')),
  password_hash         TEXT NOT NULL,
  failed_login_attempts INTEGER NOT NULL DEFAULT 0 CHECK (failed_login_attempts >= 0),
  locked_until          TIMESTAMPTZ,
  terms_accepted_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT users_email_lowercase CHECK (email = LOWER(email))
);

CREATE INDEX IF NOT EXISTS idx_users_email ON public.users (email);
CREATE INDEX IF NOT EXISTS idx_users_username ON public.users (username) WHERE username IS NOT NULL;

DROP TRIGGER IF EXISTS trg_users_updated_at ON public.users;
CREATE TRIGGER trg_users_updated_at
  BEFORE UPDATE ON public.users
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ─── Groups ───
CREATE TABLE IF NOT EXISTS public.groups (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title         TEXT NOT NULL,
  description   TEXT NOT NULL DEFAULT '',
  category      TEXT NOT NULL DEFAULT 'Trips' CHECK (category IN ('Trips', 'Hostel', 'Friends', 'Office', 'Events', 'Family', 'Other')),
  currency      TEXT NOT NULL DEFAULT 'PKR' CHECK (currency IN ('PKR', 'USD', 'AED', 'SAR', 'GBP', 'EUR')),
  budget_paisa  BIGINT NOT NULL DEFAULT 0 CHECK (budget_paisa >= 0),
  invite_code   TEXT NOT NULL UNIQUE,
  archived_at   TIMESTAMPTZ,
  created_by    UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_groups_created_by ON public.groups (created_by);
CREATE INDEX IF NOT EXISTS idx_groups_invite_code ON public.groups (invite_code);

DROP TRIGGER IF EXISTS trg_groups_updated_at ON public.groups;
CREATE TRIGGER trg_groups_updated_at
  BEFORE UPDATE ON public.groups
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ─── Group Members (RBAC) ───
CREATE TABLE IF NOT EXISTS public.group_members (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id    UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  user_id     UUID REFERENCES public.users(id) ON DELETE SET NULL,
  name        TEXT NOT NULL,
  email       TEXT,
  role        TEXT NOT NULL DEFAULT 'MEMBER' CHECK (role IN ('OWNER', 'ADMIN', 'MEMBER', 'VIEWER')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_group_members_unique_name ON public.group_members (group_id, LOWER(name));
CREATE UNIQUE INDEX IF NOT EXISTS idx_group_members_unique_user ON public.group_members (group_id, user_id) WHERE user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_group_members_user_id ON public.group_members (user_id) WHERE user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_group_members_group_id ON public.group_members (group_id);

DROP TRIGGER IF EXISTS trg_group_members_updated_at ON public.group_members;
CREATE TRIGGER trg_group_members_updated_at
  BEFORE UPDATE ON public.group_members
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ─── Expenses ───
CREATE TABLE IF NOT EXISTS public.expenses (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id       UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  description    TEXT NOT NULL,
  amount_paisa   BIGINT NOT NULL CHECK (amount_paisa > 0),
  currency       TEXT NOT NULL DEFAULT 'PKR' CHECK (currency IN ('PKR', 'USD', 'AED', 'SAR', 'GBP', 'EUR')),
  original_paisa BIGINT NOT NULL CHECK (original_paisa > 0),
  paid_by        UUID NOT NULL REFERENCES public.group_members(id) ON DELETE RESTRICT,
  expense_date   DATE NOT NULL,
  category       TEXT NOT NULL CHECK (category IN ('Food', 'Travel', 'Stay', 'Leisure', 'Utilities', 'Shopping', 'Emergency', 'Groceries', 'Rent', 'Other')),
  split_mode     TEXT NOT NULL CHECK (split_mode IN ('equal', 'exact', 'percent', 'shares')),
  shares         JSONB NOT NULL,
  note           TEXT NOT NULL DEFAULT '',
  receipt_url    TEXT,
  edited         BOOLEAN NOT NULL DEFAULT FALSE,
  created_by     UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  deleted_at     TIMESTAMPTZ,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT expenses_shares_array CHECK (jsonb_typeof(shares) = 'array' AND jsonb_array_length(shares) > 0)
);

CREATE INDEX IF NOT EXISTS idx_expenses_group_active_date ON public.expenses (group_id, expense_date DESC, created_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_expenses_group_category ON public.expenses (group_id, category) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_expenses_paid_by ON public.expenses (paid_by);

DROP TRIGGER IF EXISTS trg_expenses_updated_at ON public.expenses;
CREATE TRIGGER trg_expenses_updated_at
  BEFORE UPDATE ON public.expenses
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ─── Settlements (Immutable after resolution) ───
CREATE TABLE IF NOT EXISTS public.settlements (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id      UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  from_member   UUID NOT NULL REFERENCES public.group_members(id) ON DELETE RESTRICT,
  to_member     UUID NOT NULL REFERENCES public.group_members(id) ON DELETE RESTRICT,
  amount_paisa  BIGINT NOT NULL CHECK (amount_paisa > 0),
  status        TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'rejected')),
  note          TEXT NOT NULL DEFAULT '',
  created_by    UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  resolved_by   UUID REFERENCES public.users(id) ON DELETE SET NULL,
  resolved_at   TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT settlements_no_self_pay CHECK (from_member <> to_member)
);

CREATE INDEX IF NOT EXISTS idx_settlements_group_created ON public.settlements (group_id, created_at DESC);

-- ─── Activity Logs ───
CREATE TABLE IF NOT EXISTS public.activity_logs (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id    UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  user_id     UUID REFERENCES public.users(id) ON DELETE SET NULL,
  action      TEXT NOT NULL DEFAULT 'info',
  message     TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_activity_group_created ON public.activity_logs (group_id, created_at DESC);

-- ─── CAPTCHA Single-Use Nonces ───
CREATE TABLE IF NOT EXISTS public.captcha_used_nonces (
  nonce       TEXT PRIMARY KEY,
  expires_at  TIMESTAMPTZ NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_captcha_nonces_expires ON public.captcha_used_nonces (expires_at);

-- ─── Row Level Security (RLS) ───
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.group_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.settlements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.captcha_used_nonces ENABLE ROW LEVEL SECURITY;

-- Service role full access & user self-view policies (anon is denied by default when RLS is enabled)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'users' AND policyname = 'users_self_select') THEN
    CREATE POLICY users_self_select ON public.users
      FOR SELECT TO authenticated
      USING (auth.uid() = id);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'groups' AND policyname = 'groups_member_select') THEN
    CREATE POLICY groups_member_select ON public.groups
      FOR SELECT TO authenticated
      USING (
        EXISTS (
          SELECT 1 FROM public.group_members gm
          WHERE gm.group_id = groups.id AND gm.user_id = auth.uid()
        )
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'group_members' AND policyname = 'group_members_select') THEN
    CREATE POLICY group_members_select ON public.group_members
      FOR SELECT TO authenticated
      USING (
        EXISTS (
          SELECT 1 FROM public.group_members gm
          WHERE gm.group_id = group_members.group_id AND gm.user_id = auth.uid()
        )
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'expenses' AND policyname = 'expenses_member_select') THEN
    CREATE POLICY expenses_member_select ON public.expenses
      FOR SELECT TO authenticated
      USING (
        EXISTS (
          SELECT 1 FROM public.group_members gm
          WHERE gm.group_id = expenses.group_id AND gm.user_id = auth.uid()
        )
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'settlements' AND policyname = 'settlements_member_select') THEN
    CREATE POLICY settlements_member_select ON public.settlements
      FOR SELECT TO authenticated
      USING (
        EXISTS (
          SELECT 1 FROM public.group_members gm
          WHERE gm.group_id = settlements.group_id AND gm.user_id = auth.uid()
        )
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'activity_logs' AND policyname = 'activity_member_select') THEN
    CREATE POLICY activity_member_select ON public.activity_logs
      FOR SELECT TO authenticated
      USING (
        EXISTS (
          SELECT 1 FROM public.group_members gm
          WHERE gm.group_id = activity_logs.group_id AND gm.user_id = auth.uid()
        )
      );
  END IF;
END $$;
