import { NextRequest, NextResponse } from 'next/server';
import { startTraineeExamSession } from '@newsim/database';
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
    const clientSessionToken =
      typeof body?.sessionToken === 'string' ? body.sessionToken : null;
    const forceTakeover = Boolean(body?.forceTakeover);
    const ipAddress = req.headers.get('x-forwarded-for') || '127.0.0.1';
    const userAgent = req.headers.get('user-agent') || 'NEWSIM Trainee Browser';

    const session = await startTraineeExamSession({
      assessmentId: id,
      traineeId: auth.user.id,
      clientSessionToken,
      forceTakeover,
      ipAddress,
      userAgent,
    });

    return NextResponse.json({ success: true, data: session });
  } catch (error: any) {
    if (error?.code === 'ASSESSMENT_LOCKED') {
      return NextResponse.json(
        { success: false, error: String(error.message).replace(/^ASSESSMENT_LOCKED:\s*/, '') },
        { status: 403 }
      );
    }
    if (error?.code === 'FORBIDDEN') {
      return NextResponse.json(
        { success: false, error: String(error.message).replace(/^FORBIDDEN:\s*/, '') },
        { status: 403 }
      );
    }
    if (error?.code === 'CONCURRENT_SESSION') {
      return NextResponse.json(
        {
          success: false,
          code: 'CONCURRENT_SESSION',
          attemptId: error.attemptId || null,
          error: error.message,
        },
        { status: 409 }
      );
    }
    console.error('Failed to start exam session:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to start examination session' },
      { status: 500 }
    );
  }
}
