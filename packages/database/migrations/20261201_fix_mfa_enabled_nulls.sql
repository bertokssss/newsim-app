-- =============================================================================
-- Migration: Prevent NULL mfa_enabled from silently bypassing TOTP enrollment persistence
-- =============================================================================

ALTER TABLE public.profiles
  ALTER COLUMN mfa_enabled SET DEFAULT false;

-- Backfill NULL mfa_enabled rows safely so mfa_enabled is never NULL.
-- Any unverified setup with NULL mfa_enabled is normalized to false (with secret cleared if unconfirmed)
-- so the user completes one clean setup scan that properly persists mfa_enabled = true.
UPDATE public.profiles
SET
  mfa_enabled = false,
  mfa_secret = CASE WHEN mfa_secret IS NOT NULL THEN NULL ELSE mfa_secret END
WHERE mfa_enabled IS NULL;

NOTIFY pgrst, 'reload schema';
