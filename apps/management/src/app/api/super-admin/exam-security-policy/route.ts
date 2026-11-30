import { NextRequest, NextResponse } from 'next/server';
import {
  verifySuperAdminRequestAsync,
  createUnauthorizedResponse,
  createForbiddenResponse,
} from '@newsim/auth';
import {
  getExamSecurityPolicy,
  supabaseAdmin,
  DEFAULT_EXAM_SECURITY_POLICY,
} from '@newsim/database';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const auth = await verifySuperAdminRequestAsync(req, 'SECURITY_VIEW');
  if (!auth.authorized) {
    return auth.statusCode === 401
      ? createUnauthorizedResponse(auth.error)
      : createForbiddenResponse(auth.error);
  }

  try {
    const policy = await getExamSecurityPolicy();
    return NextResponse.json({ success: true, data: policy });
  } catch (err) {
    console.error('Failed to load exam security policy:', err);
    return NextResponse.json(
      { success: false, error: 'Failed to load examination security policy' },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const auth = await verifySuperAdminRequestAsync(req, 'SECURITY_MANAGE');
  if (!auth.authorized || !auth.user) {
    return auth.statusCode === 401
      ? createUnauthorizedResponse(auth.error)
      : createForbiddenResponse(auth.error);
  }

  try {
    const body = await req.json().catch(() => ({}));
    const warningThreshold = Math.max(1, Math.min(10, Number(body.warningThreshold) || 1));
    const strongWarningThreshold = Math.max(
      warningThreshold,
      Math.min(15, Number(body.strongWarningThreshold) || 2)
    );
    const flagThreshold = Math.max(
      strongWarningThreshold,
      Math.min(20, Number(body.flagThreshold) || 3)
    );
    const autosaveIntervalSeconds = Math.max(
      5,
      Math.min(60, Number(body.autosaveIntervalSeconds) || 10)
    );

    const updatedPolicy = {
      enabled: body.enabled !== false,
      warningThreshold,
      strongWarningThreshold,
      flagThreshold,
      autoFlagOnThreshold: body.autoFlagOnThreshold !== false,
      preventSimultaneousSessions: body.preventSimultaneousSessions !== false,
      autosaveIntervalSeconds,
    };

    const { error } = await supabaseAdmin
      .from('system_settings')
      .upsert(
        {
          key: 'exam_security_policy',
          value: updatedPolicy,
          description:
            'Configurable anti-cheating and violation escalation thresholds for trainee examinations',
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'key' }
      );

    if (error) {
      console.error('Failed to save exam security policy:', error);
      return NextResponse.json(
        { success: false, error: 'Failed to save examination security policy' },
        { status: 500 }
      );
    }

    try {
      await supabaseAdmin.from('audit_logs').insert({
        actor_id: auth.user.id,
        action: 'EXAM_SECURITY_POLICY_UPDATED',
        entity_type: 'SYSTEM_SETTINGS',
        entity_id: 'exam_security_policy',
        new_values: updatedPolicy,
      });
    } catch {}

    return NextResponse.json({
      success: true,
      data: { ...DEFAULT_EXAM_SECURITY_POLICY, ...updatedPolicy },
    });
  } catch (err) {
    console.error('Failed to update exam security policy:', err);
    return NextResponse.json(
      { success: false, error: 'Failed to update examination security policy' },
      { status: 500 }
    );
  }
}
