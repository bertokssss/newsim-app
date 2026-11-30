import { NextRequest, NextResponse } from 'next/server';
import { autosaveTraineeExamAnswers } from '@newsim/database';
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
    const answers = body?.answers && typeof body.answers === 'object' ? body.answers : {};

    if (!attemptId) {
      return NextResponse.json(
        { success: false, error: 'attemptId is required for autosave' },
        { status: 400 }
      );
    }

    const result = await autosaveTraineeExamAnswers({
      assessmentId: id,
      traineeId: auth.user.id,
      attemptId,
      sessionToken,
      answers,
    });

    return NextResponse.json({ success: true, data: result });
  } catch (error: any) {
    if (error?.code === 'ALREADY_SUBMITTED' || error?.code === 'SESSION_CONFLICT') {
      return NextResponse.json(
        { success: false, code: error.code, error: error.message },
        { status: 409 }
      );
    }
    if (error?.code === 'FORBIDDEN') {
      return NextResponse.json({ success: false, error: error.message }, { status: 403 });
    }
    console.error('Failed to autosave exam answers:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to autosave examination progress' },
      { status: 500 }
    );
  }
}
