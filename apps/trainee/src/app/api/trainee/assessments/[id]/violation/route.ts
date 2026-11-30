import { NextRequest, NextResponse } from 'next/server';
import { recordTraineeExamViolation } from '@newsim/database';
import {
  verifyTraineeRequestAsync,
  createUnauthorizedResponse,
  createForbiddenResponse,
} from '@newsim/auth';

export const dynamic = 'force-dynamic';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await verifyTraineeRequestAsync(req, 'ASSESSMENT_VIEW');
    if (!auth.authorized || !auth.user) {
      return auth.statusCode === 401
        ? createUnauthorizedResponse(auth.error)
        : createForbiddenResponse(auth.error);
    }

    const { id } = await params;
    const body = await req.json().catch(() => ({}));
    const attemptId = typeof body?.attemptId === 'string' ? body.attemptId : '';
    const sessionToken = typeof body?.sessionToken === 'string' ? body.sessionToken : null;
    const violationType = typeof body?.violationType === 'string' ? body.violationType : 'OTHER';
    const details = body?.details && typeof body.details === 'object' ? body.details : {};

    if (!attemptId) {
      return NextResponse.json(
        { success: false, error: 'attemptId is required' },
        { status: 400 }
      );
    }

    const result = await recordTraineeExamViolation({
      assessmentId: id,
      traineeId: auth.user.id,
      attemptId,
      sessionToken,
      violationType,
      details,
      ipAddress: req.headers.get('x-forwarded-for') || '127.0.0.1',
      userAgent: req.headers.get('user-agent') || 'NEWSIM Trainee Browser',
    });

    return NextResponse.json({ success: true, data: result });
  } catch (error: any) {
    if (error?.code === 'FORBIDDEN') {
      return NextResponse.json({ success: false, error: error.message }, { status: 403 });
    }
    console.error('Failed to record exam violation:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to record violation telemetry' },
      { status: 500 }
    );
  }
}
