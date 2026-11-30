-- ============================================================================
-- NEWSIM Panel Recommendations Migration:
-- Phase 4 (Anti-Cheating Examination Security) & Phase 6 (Walk-In Payments)
-- Non-destructive, idempotent, preserves all existing RLS and RPC contracts.
-- ============================================================================

BEGIN;

-- 1. Assessments: Configurable anti-cheating controls
ALTER TABLE public.assessments
  ADD COLUMN IF NOT EXISTS anti_cheat_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS max_violations INT NOT NULL DEFAULT 3;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.assessments'::regclass
      AND conname = 'assessments_max_violations_check'
  ) THEN
    ALTER TABLE public.assessments
      ADD CONSTRAINT assessments_max_violations_check
      CHECK (max_violations >= 1 AND max_violations <= 20);
  END IF;
END $$;

-- 2. Assessment Attempts: Active session tracking, autosave, and violation flagging
ALTER TABLE public.assessment_attempts
  ADD COLUMN IF NOT EXISTS active_session_token TEXT,
  ADD COLUMN IF NOT EXISTS last_activity_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS autosaved_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS violation_count INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS max_violations INT NOT NULL DEFAULT 3,
  ADD COLUMN IF NOT EXISTS flagged_for_review BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS flag_reason TEXT,
  ADD COLUMN IF NOT EXISTS review_status TEXT NOT NULL DEFAULT 'NONE',
  ADD COLUMN IF NOT EXISTS reviewed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS review_notes TEXT,
  ADD COLUMN IF NOT EXISTS ip_address TEXT,
  ADD COLUMN IF NOT EXISTS user_agent TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.assessment_attempts'::regclass
      AND conname = 'assessment_attempts_violation_count_check'
  ) THEN
    ALTER TABLE public.assessment_attempts
      ADD CONSTRAINT assessment_attempts_violation_count_check
      CHECK (violation_count >= 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.assessment_attempts'::regclass
      AND conname = 'assessment_attempts_max_violations_check'
  ) THEN
    ALTER TABLE public.assessment_attempts
      ADD CONSTRAINT assessment_attempts_max_violations_check
      CHECK (max_violations >= 1 AND max_violations <= 20);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.assessment_attempts'::regclass
      AND conname = 'assessment_attempts_review_status_check'
  ) THEN
    ALTER TABLE public.assessment_attempts
      ADD CONSTRAINT assessment_attempts_review_status_check
      CHECK (review_status IN ('NONE', 'FLAGGED', 'CLEARED', 'CONFIRMED_VIOLATION', 'INVALIDATED'));
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_assessment_attempts_one_active
  ON public.assessment_attempts (assessment_id, trainee_id)
  WHERE status = 'IN_PROGRESS';

CREATE INDEX IF NOT EXISTS idx_assessment_attempts_flagged
  ON public.assessment_attempts (flagged_for_review, review_status);

-- 3. Assessment Answers: Deduplicate and ensure unique (attempt_id, question_id) for safe autosave upserts
DELETE FROM public.assessment_answers a
USING public.assessment_answers b
WHERE a.attempt_id = b.attempt_id
  AND a.question_id = b.question_id
  AND a.ctid < b.ctid;

CREATE UNIQUE INDEX IF NOT EXISTS uq_assessment_answers_attempt_question
  ON public.assessment_answers (attempt_id, question_id);

-- 4. Assessment Violations Table
CREATE TABLE IF NOT EXISTS public.assessment_violations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  attempt_id UUID NOT NULL REFERENCES public.assessment_attempts(id) ON DELETE CASCADE,
  assessment_id UUID NOT NULL REFERENCES public.assessments(id) ON DELETE CASCADE,
  trainee_id UUID NOT NULL REFERENCES public.trainees(profile_id) ON DELETE CASCADE,
  violation_type TEXT NOT NULL
    CHECK (violation_type IN (
      'TAB_SWITCH',
      'WINDOW_BLUR',
      'VISIBILITY_HIDDEN',
      'SHORTCUT_DETECTED',
      'PAGE_LEAVE_ATTEMPT',
      'FULLSCREEN_EXIT',
      'CONCURRENT_SESSION',
      'OTHER'
    )),
  severity TEXT NOT NULL DEFAULT 'WARNING'
    CHECK (severity IN ('WARNING', 'STRONG_WARNING', 'CRITICAL')),
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_assessment_violations_attempt
  ON public.assessment_violations (attempt_id, occurred_at DESC);

CREATE INDEX IF NOT EXISTS idx_assessment_violations_assessment
  ON public.assessment_violations (assessment_id, occurred_at DESC);

CREATE INDEX IF NOT EXISTS idx_assessment_violations_trainee
  ON public.assessment_violations (trainee_id, occurred_at DESC);

ALTER TABLE public.assessment_violations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "service_role_full_access" ON public.assessment_violations;
CREATE POLICY "service_role_full_access" ON public.assessment_violations
  FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "assessment_violations_own_or_staff_select" ON public.assessment_violations;
CREATE POLICY "assessment_violations_own_or_staff_select" ON public.assessment_violations
  FOR SELECT TO authenticated
  USING (
    trainee_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND UPPER(p.role) IN ('ADMIN', 'SUPER_ADMIN', 'INSTRUCTOR')
    )
  );

-- 5. System Settings Default for Configurable Examination Security Policy
INSERT INTO public.system_settings (key, value, description)
VALUES (
  'exam_security_policy',
  '{"enabled": true, "warningThreshold": 1, "strongWarningThreshold": 2, "flagThreshold": 3, "autoFlagOnThreshold": true, "preventSimultaneousSessions": true, "autosaveIntervalSeconds": 10}'::jsonb,
  'Configurable anti-cheating and violation escalation thresholds for trainee examinations'
)
ON CONFLICT (key) DO NOTHING;

-- 6. Enrollments: Online vs Walk-In Channel Tracking
ALTER TABLE public.enrollments
  ADD COLUMN IF NOT EXISTS enrollment_channel TEXT NOT NULL DEFAULT 'ONLINE',
  ADD COLUMN IF NOT EXISTS walk_in_assisted_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.enrollments'::regclass
      AND conname = 'enrollments_enrollment_channel_check'
  ) THEN
    ALTER TABLE public.enrollments
      ADD CONSTRAINT enrollments_enrollment_channel_check
      CHECK (enrollment_channel IN ('ONLINE', 'WALK_IN'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_enrollments_channel
  ON public.enrollments (enrollment_channel);

-- 7. Payments: Walk-In Cash + GCash + PayMaya Support & Receipt Metadata
ALTER TABLE public.payments DROP CONSTRAINT IF EXISTS payments_payment_method_check;
ALTER TABLE public.payments ADD CONSTRAINT payments_payment_method_check
  CHECK (payment_method IN (
    'CASH',
    'GCASH',
    'MAYA',
    'PAYMAYA',
    'PAYMONGO',
    'QR_PH',
    'BANK_TRANSFER',
    'CARD',
    'OTHER'
  ));

ALTER TABLE public.payments
  ADD COLUMN IF NOT EXISTS payment_channel TEXT NOT NULL DEFAULT 'ONLINE',
  ADD COLUMN IF NOT EXISTS collected_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS receipt_number TEXT,
  ADD COLUMN IF NOT EXISTS notes TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.payments'::regclass
      AND conname = 'payments_payment_channel_check'
  ) THEN
    ALTER TABLE public.payments
      ADD CONSTRAINT payments_payment_channel_check
      CHECK (payment_channel IN ('ONLINE', 'WALK_IN'));
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_payments_receipt_number
  ON public.payments (receipt_number)
  WHERE receipt_number IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_payments_channel
  ON public.payments (payment_channel);

COMMIT;

NOTIFY pgrst, 'reload schema';
