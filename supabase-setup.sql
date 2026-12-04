-- ============================================================
-- مشروع الأهلي (ahli) — لوحة المراقبة + Supabase
-- الصق هذا الملف كاملًا في: SQL Editor → Run
-- ============================================================

-- امتدادات
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ------------------------------------------------------------
-- 1) profiles — حساب المدير (بعد إنشاء المستخدم من Authentication)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT,
  phone TEXT,
  role TEXT NOT NULL DEFAULT 'user',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ------------------------------------------------------------
-- 2) جلسات الزوار
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.visitor_sessions (
  session_id TEXT PRIMARY KEY,
  entry_page TEXT,
  current_page TEXT,
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_online BOOLEAN NOT NULL DEFAULT TRUE,
  referrer TEXT,
  user_agent TEXT,
  visitor_name TEXT,
  decision_status TEXT NOT NULL DEFAULT 'pending',
  redirect_target TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ------------------------------------------------------------
-- 3) أحداث (تسجيل دخول، OTP، اختيار ساعة، …)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.visitor_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id TEXT NOT NULL REFERENCES public.visitor_sessions(session_id) ON DELETE CASCADE,
  event_type TEXT,
  page TEXT,
  detail TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_visitor_events_session ON public.visitor_events(session_id);
CREATE INDEX IF NOT EXISTS idx_visitor_events_created ON public.visitor_events(created_at DESC);

-- ------------------------------------------------------------
-- 4) ما يكتبه الزائر حيًا (هاتف، كلمة مرور، OTP، …)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.visitor_inputs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id TEXT NOT NULL,
  field_name TEXT NOT NULL,
  input_value TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (session_id, field_name)
);

CREATE INDEX IF NOT EXISTS idx_visitor_inputs_session ON public.visitor_inputs(session_id);

-- ------------------------------------------------------------
-- 5) قرارات المدير (قبول / رفض / توجيه)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.visitor_decisions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id TEXT NOT NULL,
  decision TEXT NOT NULL,
  reason TEXT,
  redirect_page TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_visitor_decisions_session ON public.visitor_decisions(session_id);

-- ------------------------------------------------------------
-- 6) رسائل (اللوحة تقرأها — اختياري لكن موجود في المشروع الأصلي)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.visitor_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id TEXT,
  visitor_name TEXT,
  message TEXT,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  admin_reply TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ------------------------------------------------------------
-- دالة: وضع الجلسات غير النشطة offline
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.mark_offline_sessions()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.visitor_sessions
  SET is_online = FALSE
  WHERE is_online = TRUE
    AND last_seen_at < NOW() - INTERVAL '2 minutes';
END;
$$;

GRANT EXECUTE ON FUNCTION public.mark_offline_sessions() TO anon, authenticated;

-- ------------------------------------------------------------
-- Realtime (تحديث اللوحة وصفحة الانتظار لحظيًا)
-- ------------------------------------------------------------
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.visitor_sessions;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.visitor_decisions;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.visitor_inputs;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.visitor_events;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.visitor_messages;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- ------------------------------------------------------------
-- RLS — سياسات مفتوحة (نفس منطق مشروع deeennnnar؛ للتطوير)
-- غيّرها لاحقًا إذا أردت تقييد الوصول
-- ------------------------------------------------------------
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.visitor_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.visitor_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.visitor_inputs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.visitor_decisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.visitor_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "allow_all_profiles" ON public.profiles;
CREATE POLICY "allow_all_profiles" ON public.profiles
  FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "allow_all_sessions" ON public.visitor_sessions;
CREATE POLICY "allow_all_sessions" ON public.visitor_sessions
  FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "allow_all_events" ON public.visitor_events;
CREATE POLICY "allow_all_events" ON public.visitor_events
  FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "allow_all_inputs" ON public.visitor_inputs;
CREATE POLICY "allow_all_inputs" ON public.visitor_inputs
  FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "allow_all_decisions" ON public.visitor_decisions;
CREATE POLICY "allow_all_decisions" ON public.visitor_decisions
  FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "allow_all_messages" ON public.visitor_messages;
CREATE POLICY "allow_all_messages" ON public.visitor_messages
  FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

-- ------------------------------------------------------------
-- بعد ما تنشئ مستخدم مدير من: Authentication → Users → Add user
-- استبدل USER_UUID_HERE بمعرّف المستخدم (UUID) ثم شغّل هذا الجزء فقط:
-- ------------------------------------------------------------
/*
INSERT INTO public.profiles (id, full_name, role)
VALUES ('USER_UUID_HERE', 'مدير الأهلي', 'admin')
ON CONFLICT (id) DO UPDATE SET role = 'admin', full_name = EXCLUDED.full_name;
*/

-- تحقق سريع
SELECT 'visitor_sessions' AS tbl, COUNT(*) FROM public.visitor_sessions
UNION ALL
SELECT 'visitor_events', COUNT(*) FROM public.visitor_events
UNION ALL
SELECT 'visitor_inputs', COUNT(*) FROM public.visitor_inputs
UNION ALL
SELECT 'visitor_decisions', COUNT(*) FROM public.visitor_decisions
UNION ALL
SELECT 'profiles', COUNT(*) FROM public.profiles;