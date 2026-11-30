import { NextRequest, NextResponse } from 'next/server';
import {
  getExamMonitoringAttempts,
  getExamSecurityPolicy,
  reviewFlaggedExamAttempt,
  supabaseAdmin,
} from '@newsim/database';
import { isAdminContext, requestMeta, requireAdmin } from '@/lib/admin-api';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const ctx = await requireAdmin(request, { permission: 'ASSESSMENT_VIEW' });
  if (!isAdminContext(ctx)) return ctx;

  try {
    const { searchParams } = new URL(request.url);
    const assessmentId = searchParams.get('assessmentId') || undefined;
    const onlyFlagged = searchParams.get('onlyFlagged') === 'true';

    let courseIds: string[] | undefined;
    if (ctx.centerId) {
      const { data: courses } = await supabaseAdmin
        .from('courses')
        .select('id')
        .eq('training_center_id', ctx.centerId);
      const mappedCourseIds: string[] = (courses ?? []).map((c: any) => String(c.id));
      courseIds = mappedCourseIds;
      if (mappedCourseIds.length === 0) {
        return NextResponse.json({
          success: true,
          data: [],
          policy: await getExamSecurityPolicy(),
        });
      }
    }

    const [attempts, policy] = await Promise.all([
      getExamMonitoringAttempts({
        courseIds,
        assessmentId,
        onlyFlagged,
      }),
      getExamSecurityPolicy(),
    ]);

    return NextResponse.json({ success: true, data: attempts, policy });
  } catch (error) {
    console.error('Failed to load admin exam security monitor:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to load examination security logs' },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  const ctx = await requireAdmin(request, { permission: 'ASSESSMENT_MANAGE' });
  if (!isAdminContext(ctx)) return ctx;

  try {
    const body = await request.json().catch(() => ({}));
    const { attemptId, reviewStatus, reviewNotes } = body || {};
    const { ip, userAgent } = requestMeta(request);

    if (!attemptId || !['CLEARED', 'CONFIRMED_VIOLATION', 'INVALIDATED'].includes(reviewStatus)) {
      return NextResponse.json(
        { success: false, error: 'Valid attemptId and reviewStatus are required.' },
        { status: 400 }
      );
    }

    const updated = await reviewFlaggedExamAttempt({
      attemptId,
      reviewerId: ctx.user.id,
      reviewStatus,
      reviewNotes,
      ipAddress: ip,
      userAgent,
    });

    return NextResponse.json({ success: true, data: updated });
  } catch (error: any) {
    console.error('Failed to review flagged exam attempt:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to update review status' },
      { status: 500 }
    );
  }
}
