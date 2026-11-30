import { NextRequest, NextResponse } from 'next/server';
import {
  getExamMonitoringAttempts,
  getExamSecurityPolicy,
  getInstructorCourseIds,
  reviewFlaggedExamAttempt,
} from '@newsim/database';
import { requireInstructor } from '@/lib/require-instructor';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const auth = await requireInstructor(req, 'ASSESSMENT_VIEW');
    if (!auth.authorized) return auth.response;

    const { searchParams } = new URL(req.url);
    const assessmentId = searchParams.get('assessmentId') || undefined;
    const onlyFlagged = searchParams.get('onlyFlagged') === 'true';

    const courseIds = await getInstructorCourseIds(auth.instructorId);
    if (courseIds.length === 0) {
      return NextResponse.json({ success: true, data: [], policy: await getExamSecurityPolicy() });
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
    console.error('Failed to load instructor exam security monitor:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to load examination security telemetry' },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const auth = await requireInstructor(req, 'ASSESSMENT_MANAGE');
    if (!auth.authorized) return auth.response;

    const body = await req.json().catch(() => ({}));
    const { attemptId, reviewStatus, reviewNotes } = body || {};

    if (!attemptId || !['CLEARED', 'CONFIRMED_VIOLATION', 'INVALIDATED'].includes(reviewStatus)) {
      return NextResponse.json(
        { success: false, error: 'Valid attemptId and reviewStatus are required.' },
        { status: 400 }
      );
    }

    const allowedCourseIds = await getInstructorCourseIds(auth.instructorId);
    const updated = await reviewFlaggedExamAttempt({
      attemptId,
      reviewerId: auth.instructorId,
      reviewStatus,
      reviewNotes,
      allowedCourseIds,
      ipAddress: req.headers.get('x-forwarded-for') || '127.0.0.1',
      userAgent: req.headers.get('user-agent') || 'NEWSIM Instructor Portal',
    });

    return NextResponse.json({ success: true, data: updated });
  } catch (error: any) {
    if (error?.code === 'FORBIDDEN') {
      return NextResponse.json({ success: false, error: error.message }, { status: 403 });
    }
    console.error('Failed to review flagged attempt:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to update review decision' },
      { status: 500 }
    );
  }
}
