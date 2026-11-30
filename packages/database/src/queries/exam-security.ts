import crypto from 'crypto';
import { supabaseAdmin } from '../supabase';
import { dispatchNotificationEvent, NOTIFICATION_EVENTS } from './notifications';
import { calculateTraineeCourseGrade } from './grading';
import { getReadModuleIds, resolveTraineeProfileId, syncTraineeDailyModules } from './trainee-portal';

export interface ExamSecurityPolicy {
  enabled: boolean;
  warningThreshold: number;
  strongWarningThreshold: number;
  flagThreshold: number;
  autoFlagOnThreshold: boolean;
  preventSimultaneousSessions: boolean;
  autosaveIntervalSeconds: number;
}

export const DEFAULT_EXAM_SECURITY_POLICY: ExamSecurityPolicy = {
  enabled: true,
  warningThreshold: 1,
  strongWarningThreshold: 2,
  flagThreshold: 3,
  autoFlagOnThreshold: true,
  preventSimultaneousSessions: true,
  autosaveIntervalSeconds: 10,
};

export type ExamViolationType =
  | 'TAB_SWITCH'
  | 'WINDOW_BLUR'
  | 'VISIBILITY_HIDDEN'
  | 'SHORTCUT_DETECTED'
  | 'PAGE_LEAVE_ATTEMPT'
  | 'FULLSCREEN_EXIT'
  | 'CONCURRENT_SESSION'
  | 'OTHER';

const VALID_VIOLATION_TYPES = new Set<ExamViolationType>([
  'TAB_SWITCH',
  'WINDOW_BLUR',
  'VISIBILITY_HIDDEN',
  'SHORTCUT_DETECTED',
  'PAGE_LEAVE_ATTEMPT',
  'FULLSCREEN_EXIT',
  'CONCURRENT_SESSION',
  'OTHER',
]);

export async function getExamSecurityPolicy(): Promise<ExamSecurityPolicy> {
  try {
    const { data } = await supabaseAdmin
      .from('system_settings')
      .select('value')
      .eq('key', 'exam_security_policy')
      .maybeSingle();

    if (!data?.value) return { ...DEFAULT_EXAM_SECURITY_POLICY };

    const parsed =
      typeof data.value === 'string'
        ? JSON.parse(data.value)
        : typeof data.value === 'object'
        ? data.value
        : {};

    const warningThreshold = Math.max(1, Number(parsed.warningThreshold) || 1);
    const strongWarningThreshold = Math.max(
      warningThreshold,
      Number(parsed.strongWarningThreshold) || 2
    );
    const flagThreshold = Math.max(
      strongWarningThreshold,
      Math.min(20, Number(parsed.flagThreshold) || 3)
    );

    return {
      enabled: parsed.enabled !== false,
      warningThreshold,
      strongWarningThreshold,
      flagThreshold,
      autoFlagOnThreshold: parsed.autoFlagOnThreshold !== false,
      preventSimultaneousSessions: parsed.preventSimultaneousSessions !== false,
      autosaveIntervalSeconds: Math.max(5, Math.min(60, Number(parsed.autosaveIntervalSeconds) || 10)),
    };
  } catch {
    return { ...DEFAULT_EXAM_SECURITY_POLICY };
  }
}

export async function verifyTraineeAssessmentAccess(assessmentId: string, traineeId: string) {
  const resolvedId = await resolveTraineeProfileId(traineeId);

  const { data: assessment } = await supabaseAdmin
    .from('assessments')
    .select('*')
    .eq('id', assessmentId)
    .maybeSingle();

  if (!assessment) {
    throw new Error('Assessment not found');
  }

  const { data: activeEnr } = await supabaseAdmin
    .from('enrollments')
    .select('id')
    .eq('trainee_id', resolvedId)
    .eq('course_id', assessment.course_id)
    .in('status', ['ENROLLED', 'ACTIVE', 'APPROVED', 'COMPLETED'])
    .limit(1)
    .maybeSingle();

  if (!activeEnr) {
    const err = new Error('FORBIDDEN: Trainee does not have an active enrollment in this course.');
    (err as any).code = 'FORBIDDEN';
    throw err;
  }

  const { data: rawAttempts } = await supabaseAdmin
    .from('assessment_attempts')
    .select('*')
    .eq('assessment_id', assessmentId)
    .eq('trainee_id', resolvedId)
    .order('created_at', { ascending: false });

  const allAttempts = (rawAttempts || []).filter(
    (att: any) =>
      !(
        Number(att.score) === 0 &&
        att.status === 'FAILED' &&
        String(att.submitted_at || '').includes('59:59')
      )
  );

  const inProgressAttempt =
    allAttempts.find((att: any) => String(att.status || '').toUpperCase() === 'IN_PROGRESS') || null;
  const completedAttempts = allAttempts.filter(
    (att: any) => String(att.status || '').toUpperCase() !== 'IN_PROGRESS'
  );

  const exactPassingScore =
    assessment?.passing_score != null && !isNaN(Number(assessment.passing_score))
      ? Number(assessment.passing_score)
      : 75;

  const passedAttempt = completedAttempts.find(
    (att: any) =>
      att.passed === true ||
      String(att.status || '').toUpperCase() === 'PASSED' ||
      Number(att.score || 0) >= exactPassingScore
  );

  if (!passedAttempt) {
    const [readModuleIds, dailySync] = await Promise.all([
      getReadModuleIds(resolvedId, [assessment.course_id]),
      syncTraineeDailyModules(resolvedId, assessment.course_id),
    ]);

    const hasPriorCompleted = completedAttempts.length > 0;

    if (assessment.module_id) {
      const modSync = dailySync.find((d) => d.moduleId === assessment.module_id);
      if (modSync?.status === 'LOCKED' && !hasPriorCompleted && !inProgressAttempt) {
        const err = new Error(
          modSync.lockReason || 'ASSESSMENT_LOCKED: Complete the previous module first.'
        );
        (err as any).code = 'ASSESSMENT_LOCKED';
        throw err;
      }
      if (!readModuleIds.has(assessment.module_id) && !hasPriorCompleted && !inProgressAttempt) {
        const err = new Error(
          'ASSESSMENT_LOCKED: Mark the module as read in the Learning Player first.'
        );
        (err as any).code = 'ASSESSMENT_LOCKED';
        throw err;
      }
    } else if (!hasPriorCompleted && !inProgressAttempt) {
      const { data: mods } = await supabaseAdmin
        .from('course_modules')
        .select('id')
        .eq('course_id', assessment.course_id);
      const allDailyFinished =
        dailySync.length === 0 ||
        dailySync.every((d) => d.status === 'COMPLETED' || d.status === 'FAILED');
      const allRead =
        (mods || []).length > 0 && (mods || []).every((m: any) => readModuleIds.has(m.id));
      if (!allDailyFinished || !allRead) {
        const err = new Error(
          'ASSESSMENT_LOCKED: Complete and read all course modules before taking the Course Post-Test.'
        );
        (err as any).code = 'ASSESSMENT_LOCKED';
        throw err;
      }
    }
  }

  return {
    resolvedId,
    assessment,
    passedAttempt: passedAttempt || null,
    inProgressAttempt,
    completedAttempts,
    totalAttemptRows: allAttempts.length,
    passingScore: exactPassingScore,
  };
}

export async function startTraineeExamSession(params: {
  assessmentId: string;
  traineeId: string;
  clientSessionToken?: string | null;
  forceTakeover?: boolean;
  ipAddress?: string;
  userAgent?: string;
}) {
  const access = await verifyTraineeAssessmentAccess(params.assessmentId, params.traineeId);
  const {
    resolvedId,
    assessment,
    passedAttempt,
    inProgressAttempt,
    totalAttemptRows,
    passingScore,
  } = access;

  if (passedAttempt) {
    return {
      alreadyPassed: true,
      attemptId: passedAttempt.id,
      score: Number(passedAttempt.score) || 0,
      passingScore,
    };
  }

  const policy = await getExamSecurityPolicy();
  const antiCheatEnabled = Boolean(policy.enabled && assessment.anti_cheat_enabled !== false);
  const maxViolations = Math.max(
    1,
    Number(assessment.max_violations ?? policy.flagThreshold ?? 3)
  );
  const durationMinutes = Number(assessment.duration_minutes) || 45;

  await supabaseAdmin.from('trainees').upsert(
    {
      profile_id: resolvedId,
      enrollment_status: 'ACTIVE',
    },
    { onConflict: 'profile_id', ignoreDuplicates: true }
  );

  const now = new Date().toISOString();

  if (inProgressAttempt) {
    const existingToken = inProgressAttempt.active_session_token as string | null;
    const tokenMatches = Boolean(
      params.clientSessionToken && existingToken && params.clientSessionToken === existingToken
    );
    const lastActivityMs = inProgressAttempt.last_activity_at
      ? new Date(inProgressAttempt.last_activity_at).getTime()
      : inProgressAttempt.started_at
      ? new Date(inProgressAttempt.started_at).getTime()
      : 0;
    const isRecentlyActive = lastActivityMs > 0 && Date.now() - lastActivityMs < 15 * 60 * 1000;

    if (
      policy.preventSimultaneousSessions &&
      existingToken &&
      !tokenMatches &&
      isRecentlyActive &&
      !params.forceTakeover
    ) {
      // Log simultaneous session attempt cleanly for audit visibility
      const nextCount = (Number(inProgressAttempt.violation_count) || 0) + 1;
      await supabaseAdmin.from('assessment_violations').insert({
        attempt_id: inProgressAttempt.id,
        assessment_id: params.assessmentId,
        trainee_id: resolvedId,
        violation_type: 'CONCURRENT_SESSION',
        severity: nextCount >= maxViolations ? 'CRITICAL' : 'STRONG_WARNING',
        details: {
          reason: 'Attempted to open exam while another active session token exists',
          ipAddress: params.ipAddress || null,
          userAgent: params.userAgent || null,
        },
        occurred_at: now,
      });

      await supabaseAdmin
        .from('assessment_attempts')
        .update({
          violation_count: nextCount,
          flagged_for_review:
            inProgressAttempt.flagged_for_review ||
            (policy.autoFlagOnThreshold && nextCount >= maxViolations),
          flag_reason:
            inProgressAttempt.flag_reason ||
            (policy.autoFlagOnThreshold && nextCount >= maxViolations
              ? 'Simultaneous examination session threshold exceeded'
              : null),
          review_status:
            policy.autoFlagOnThreshold &&
            nextCount >= maxViolations &&
            inProgressAttempt.review_status === 'NONE'
              ? 'FLAGGED'
              : inProgressAttempt.review_status || 'NONE',
        })
        .eq('id', inProgressAttempt.id);

      const err = new Error(
        'Another active examination session is currently open in another tab or browser window. Close the other session or click "Take Over Session" to resume here.'
      );
      (err as any).code = 'CONCURRENT_SESSION';
      (err as any).attemptId = inProgressAttempt.id;
      throw err;
    }

    const sessionToken = tokenMatches && existingToken ? existingToken : crypto.randomUUID();
    await supabaseAdmin
      .from('assessment_attempts')
      .update({
        active_session_token: sessionToken,
        last_activity_at: now,
        max_violations: maxViolations,
        ip_address: params.ipAddress || inProgressAttempt.ip_address || null,
        user_agent: params.userAgent || inProgressAttempt.user_agent || null,
      })
      .eq('id', inProgressAttempt.id);

    const { data: savedRows } = await supabaseAdmin
      .from('assessment_answers')
      .select('question_id, selected_choice_id, answer_text, assessment_questions(question_type)')
      .eq('attempt_id', inProgressAttempt.id);

    const savedAnswers: Record<string, string> = {};
    (savedRows || []).forEach((row: any) => {
      if (!row.question_id) return;
      const qRel = Array.isArray(row.assessment_questions)
        ? row.assessment_questions[0]
        : row.assessment_questions;
      const qType = String(qRel?.question_type || 'MULTIPLE_CHOICE').toUpperCase();
      const val =
        qType === 'IDENTIFICATION'
          ? row.answer_text || row.selected_choice_id
          : row.selected_choice_id || row.answer_text;
      if (val) savedAnswers[row.question_id] = String(val);
    });

    return {
      alreadyPassed: false,
      resumed: true,
      attemptId: inProgressAttempt.id,
      sessionToken,
      attemptNumber: Number(inProgressAttempt.attempt_number) || 1,
      startedAt: inProgressAttempt.started_at || now,
      autosavedAt: inProgressAttempt.autosaved_at || null,
      durationMinutes,
      savedAnswers,
      violationCount: Number(inProgressAttempt.violation_count) || 0,
      maxViolations,
      flaggedForReview: Boolean(inProgressAttempt.flagged_for_review),
      flagReason: inProgressAttempt.flag_reason || null,
      antiCheatEnabled,
      policy,
    };
  }

  const sessionToken = crypto.randomUUID();
  const attemptNumber = totalAttemptRows + 1;

  const { data: createdAttempt, error: createErr } = await supabaseAdmin
    .from('assessment_attempts')
    .insert({
      assessment_id: params.assessmentId,
      trainee_id: resolvedId,
      attempt_number: attemptNumber,
      score: 0,
      status: 'IN_PROGRESS',
      passed: false,
      started_at: now,
      last_activity_at: now,
      active_session_token: sessionToken,
      violation_count: 0,
      max_violations: maxViolations,
      flagged_for_review: false,
      review_status: 'NONE',
      ip_address: params.ipAddress || null,
      user_agent: params.userAgent || null,
    })
    .select('*')
    .single();

  if (createErr) {
    // Handle concurrent race on unique active attempt index
    if (createErr.code === '23505') {
      return startTraineeExamSession({
        ...params,
        forceTakeover: params.forceTakeover ?? false,
      });
    }
    throw createErr;
  }

  return {
    alreadyPassed: false,
    resumed: false,
    attemptId: createdAttempt.id,
    sessionToken,
    attemptNumber,
    startedAt: createdAttempt.started_at || now,
    autosavedAt: null,
    durationMinutes,
    savedAnswers: {} as Record<string, string>,
    violationCount: 0,
    maxViolations,
    flaggedForReview: false,
    flagReason: null,
    antiCheatEnabled,
    policy,
  };
}

export async function autosaveTraineeExamAnswers(params: {
  assessmentId: string;
  traineeId: string;
  attemptId: string;
  sessionToken?: string | null;
  answers: Record<string, string>;
}) {
  const resolvedId = await resolveTraineeProfileId(params.traineeId);

  const { data: attempt } = await supabaseAdmin
    .from('assessment_attempts')
    .select('id, assessment_id, trainee_id, status, active_session_token')
    .eq('id', params.attemptId)
    .maybeSingle();

  if (!attempt || attempt.trainee_id !== resolvedId || attempt.assessment_id !== params.assessmentId) {
    const err = new Error('Examination session not found.');
    (err as any).code = 'FORBIDDEN';
    throw err;
  }

  if (String(attempt.status || '').toUpperCase() !== 'IN_PROGRESS') {
    const err = new Error('This examination attempt has already been submitted and cannot be modified.');
    (err as any).code = 'ALREADY_SUBMITTED';
    throw err;
  }

  if (
    attempt.active_session_token &&
    params.sessionToken &&
    attempt.active_session_token !== params.sessionToken
  ) {
    const err = new Error('Session superseded by a newer active session.');
    (err as any).code = 'SESSION_CONFLICT';
    throw err;
  }

  const { data: qs } = await supabaseAdmin
    .from('assessment_questions')
    .select('id, question_type')
    .eq('assessment_id', params.assessmentId);

  const questionMap = new Map<string, string>(
    (qs || []).map((q: any) => [q.id, String(q.question_type || 'MULTIPLE_CHOICE').toUpperCase()])
  );

  const now = new Date().toISOString();
  const rowsToUpsert: any[] = [];
  const answerObj = params.answers && typeof params.answers === 'object' ? params.answers : {};

  for (const [qId, rawVal] of Object.entries(answerObj)) {
    if (!questionMap.has(qId)) continue;
    const strVal = typeof rawVal === 'string' ? rawVal.trim() : '';
    if (!strVal) continue;
    const qType = questionMap.get(qId);
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(strVal);

    rowsToUpsert.push({
      attempt_id: attempt.id,
      question_id: qId,
      selected_choice_id: qType !== 'IDENTIFICATION' && isUuid ? strVal : null,
      answer_text: qType === 'IDENTIFICATION' ? strVal : null,
      is_correct: false,
      points_earned: 0,
      answered_at: now,
    });
  }

  if (rowsToUpsert.length > 0) {
    const { error: upsertErr } = await supabaseAdmin
      .from('assessment_answers')
      .upsert(rowsToUpsert, { onConflict: 'attempt_id,question_id' });
    if (upsertErr) throw upsertErr;
  }

  await supabaseAdmin
    .from('assessment_attempts')
    .update({
      autosaved_at: now,
      last_activity_at: now,
    })
    .eq('id', attempt.id);

  return {
    autosavedAt: now,
    savedCount: rowsToUpsert.length,
  };
}

export async function recordTraineeExamViolation(params: {
  assessmentId: string;
  traineeId: string;
  attemptId: string;
  sessionToken?: string | null;
  violationType: string;
  details?: Record<string, unknown>;
  ipAddress?: string;
  userAgent?: string;
}) {
  const resolvedId = await resolveTraineeProfileId(params.traineeId);

  const [{ data: attempt }, { data: assessment }, policy] = await Promise.all([
    supabaseAdmin
      .from('assessment_attempts')
      .select('*')
      .eq('id', params.attemptId)
      .maybeSingle(),
    supabaseAdmin
      .from('assessments')
      .select('id, title, course_id, anti_cheat_enabled, max_violations')
      .eq('id', params.assessmentId)
      .maybeSingle(),
    getExamSecurityPolicy(),
  ]);

  if (!attempt || attempt.trainee_id !== resolvedId || attempt.assessment_id !== params.assessmentId) {
    const err = new Error('Examination session not found.');
    (err as any).code = 'FORBIDDEN';
    throw err;
  }

  if (String(attempt.status || '').toUpperCase() !== 'IN_PROGRESS') {
    return {
      ignored: true,
      violationCount: Number(attempt.violation_count) || 0,
      maxViolations: Number(attempt.max_violations) || policy.flagThreshold,
      flaggedForReview: Boolean(attempt.flagged_for_review),
      severity: 'WARNING' as const,
      message: 'Examination is already finalized.',
      policy,
    };
  }

  const antiCheatEnabled = Boolean(policy.enabled && assessment?.anti_cheat_enabled !== false);
  const maxViolations = Math.max(
    1,
    Number(attempt.max_violations ?? assessment?.max_violations ?? policy.flagThreshold ?? 3)
  );

  if (!antiCheatEnabled) {
    return {
      ignored: true,
      violationCount: Number(attempt.violation_count) || 0,
      maxViolations,
      flaggedForReview: Boolean(attempt.flagged_for_review),
      severity: 'WARNING' as const,
      message: 'Exam monitoring is disabled for this assessment.',
      policy,
    };
  }

  // Cooldown dedupe: prevent a single Alt+Tab from firing both WINDOW_BLUR + VISIBILITY_HIDDEN simultaneously
  const { data: latestViol } = await supabaseAdmin
    .from('assessment_violations')
    .select('id, violation_type, occurred_at')
    .eq('attempt_id', attempt.id)
    .order('occurred_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (latestViol?.occurred_at) {
    const elapsedMs = Date.now() - new Date(latestViol.occurred_at).getTime();
    if (elapsedMs >= 0 && elapsedMs < 1500) {
      const currentCount = Number(attempt.violation_count) || 1;
      const severity =
        currentCount >= maxViolations
          ? 'CRITICAL'
          : currentCount >= policy.strongWarningThreshold
          ? 'STRONG_WARNING'
          : 'WARNING';
      return {
        deduplicated: true,
        violationCount: currentCount,
        maxViolations,
        flaggedForReview: Boolean(attempt.flagged_for_review),
        severity,
        message: buildViolationWarningMessage(currentCount, maxViolations, Boolean(attempt.flagged_for_review)),
        policy,
      };
    }
  }

  const rawType = String(params.violationType || 'OTHER').toUpperCase() as ExamViolationType;
  const violationType: ExamViolationType = VALID_VIOLATION_TYPES.has(rawType) ? rawType : 'OTHER';
  const nextCount = (Number(attempt.violation_count) || 0) + 1;
  const severity: 'WARNING' | 'STRONG_WARNING' | 'CRITICAL' =
    nextCount >= maxViolations
      ? 'CRITICAL'
      : nextCount >= policy.strongWarningThreshold
      ? 'STRONG_WARNING'
      : 'WARNING';

  const now = new Date().toISOString();
  const shouldVoid = nextCount >= maxViolations;
  const shouldFlag = Boolean(shouldVoid || (policy.autoFlagOnThreshold && nextCount >= maxViolations));
  const wasAlreadyFlagged = Boolean(attempt.flagged_for_review);
  const nextFlagged = wasAlreadyFlagged || shouldFlag;

  await supabaseAdmin.from('assessment_violations').insert({
    attempt_id: attempt.id,
    assessment_id: params.assessmentId,
    trainee_id: resolvedId,
    violation_type: violationType,
    severity,
    details: {
      ...(params.details || {}),
      ipAddress: params.ipAddress || null,
      userAgent: params.userAgent || null,
      autoVoided: shouldVoid,
    },
    occurred_at: now,
  });

  const flagReason = shouldVoid
    ? `Automatically voided upon reaching ${nextCount}/${maxViolations} security violations — latest: ${violationType.replace(/_/g, ' ')}`
    : nextFlagged
    ? attempt.flag_reason ||
      `Detected ${nextCount} focus/integrity violations (threshold: ${maxViolations}) — latest: ${violationType.replace(/_/g, ' ')}`
    : null;

  if (shouldVoid) {
    // 3rd Violation (or maxViolations reached): Automatically VOID the examination attempt
    await supabaseAdmin
      .from('assessment_attempts')
      .update({
        violation_count: nextCount,
        status: 'FAILED',
        score: 0,
        passed: false,
        submitted_at: now,
        last_activity_at: now,
        active_session_token: null,
        flagged_for_review: true,
        flag_reason: flagReason,
        review_status: 'INVALIDATED',
        review_notes: `Automatically voided by anti-cheating monitor after ${nextCount}/${maxViolations} violations.`,
      })
      .eq('id', attempt.id);

    if (assessment?.course_id) {
      try {
        await calculateTraineeCourseGrade({
          traineeId: resolvedId,
          courseId: assessment.course_id,
        });
      } catch (gradeErr) {
        console.warn('Grade recalculation after auto-void notice:', gradeErr);
      }
    }

    try {
      await supabaseAdmin.from('audit_logs').insert({
        actor_id: resolvedId,
        action: 'EXAM_ATTEMPT_AUTO_VOIDED',
        entity_type: 'ASSESSMENT_ATTEMPT',
        entity_id: attempt.id,
        new_values: {
          assessmentId: params.assessmentId,
          assessmentTitle: assessment?.title,
          violationCount: nextCount,
          maxViolations,
          latestViolationType: violationType,
          reviewStatus: 'INVALIDATED',
          score: 0,
        },
        ip_address: params.ipAddress || '127.0.0.1',
        user_agent: params.userAgent || 'NEWSIM Exam Monitor',
      });
    } catch {}

    if (assessment?.course_id) {
      try {
        await dispatchNotificationEvent({
          event: NOTIFICATION_EVENTS.ASSESSMENT_PENDING_GRADING,
          traineeId: resolvedId,
          courseId: assessment.course_id,
          entityType: 'ASSESSMENT_ATTEMPT',
          entityId: attempt.id,
          title: 'Examination Automatically Voided (3/3 Violations)',
          message: `Trainee examination attempt for "${assessment.title}" reached ${nextCount}/${maxViolations} security violations and was automatically voided (0%).`,
          priority: 'HIGH',
          actionUrl: '/assessments',
        });
      } catch {}
    }

    return {
      violationCount: nextCount,
      maxViolations,
      flaggedForReview: true,
      autoVoided: true,
      reviewStatus: 'INVALIDATED',
      score: 0,
      passed: false,
      severity: 'CRITICAL' as const,
      violationType,
      occurredAt: now,
      message: buildViolationWarningMessage(nextCount, maxViolations, true),
      policy,
    };
  }

  await supabaseAdmin
    .from('assessment_attempts')
    .update({
      violation_count: nextCount,
      last_activity_at: now,
      flagged_for_review: nextFlagged,
      flag_reason: flagReason,
      review_status:
        nextFlagged && (!attempt.review_status || attempt.review_status === 'NONE')
          ? 'FLAGGED'
          : attempt.review_status || 'NONE',
    })
    .eq('id', attempt.id);

  return {
    violationCount: nextCount,
    maxViolations,
    flaggedForReview: nextFlagged,
    autoVoided: false,
    severity,
    violationType,
    occurredAt: now,
    message: buildViolationWarningMessage(nextCount, maxViolations, nextFlagged),
    policy,
  };
}

function buildViolationWarningMessage(
  count: number,
  maxViolations: number,
  flagged: boolean
): string {
  if (flagged || count >= maxViolations) {
    return `3rd Violation Detected (${count}/${maxViolations}): You exceeded the maximum allowed security violations. Your examination has been AUTOMATICALLY VOIDED with a score of 0%.`;
  }
  if (count === 2 || count === maxViolations - 1) {
    return `2nd Violation Final Warning (${count}/${maxViolations}): A second tab-switch, window blur, or fullscreen exit has been recorded. ONE MORE VIOLATION (${maxViolations}/${maxViolations}) WILL AUTOMATICALLY VOID YOUR EXAMINATION!`;
  }
  return `1st Violation Warning (${count}/${maxViolations}): Leaving fullscreen mode, switching tabs, or losing window focus has been detected and logged. Please remain inside the fullscreen examination screen.`;
}

export async function getExamMonitoringAttempts(options?: {
  courseIds?: string[];
  assessmentId?: string;
  onlyFlagged?: boolean;
  limit?: number;
}) {
  let assessmentsQuery = supabaseAdmin
    .from('assessments')
    .select('id, title, course_id, assessment_type, passing_score, courses(code, name)');

  if (options?.courseIds && options.courseIds.length > 0) {
    assessmentsQuery = assessmentsQuery.in('course_id', options.courseIds);
  }
  if (options?.assessmentId) {
    assessmentsQuery = assessmentsQuery.eq('id', options.assessmentId);
  }

  const { data: asmRows, error: asmErr } = await assessmentsQuery;
  if (asmErr) throw asmErr;
  if (!asmRows || asmRows.length === 0) return [];

  const asmMap = new Map<string, any>(asmRows.map((a: any) => [a.id, a]));
  const asmIds = asmRows.map((a: any) => a.id);

  let attemptsQuery = supabaseAdmin
    .from('assessment_attempts')
    .select('*')
    .in('assessment_id', asmIds)
    .order('created_at', { ascending: false })
    .limit(options?.limit || 250);

  if (options?.onlyFlagged) {
    attemptsQuery = attemptsQuery.or('flagged_for_review.eq.true,violation_count.gt.0');
  }

  const { data: attempts, error: attErr } = await attemptsQuery;
  if (attErr) throw attErr;
  if (!attempts || attempts.length === 0) return [];

  const attemptIds = attempts.map((a: any) => a.id);
  const traineeIds = Array.from(new Set(attempts.map((a: any) => a.trainee_id).filter(Boolean)));

  const [violationsRes, profilesRes, traineesRes] = await Promise.all([
    supabaseAdmin
      .from('assessment_violations')
      .select('*')
      .in('attempt_id', attemptIds)
      .order('occurred_at', { ascending: false }),
    traineeIds.length > 0
      ? supabaseAdmin
          .from('profiles')
          .select('id, first_name, last_name, email, avatar_url')
          .in('id', traineeIds)
      : Promise.resolve({ data: [] }),
    traineeIds.length > 0
      ? supabaseAdmin
          .from('trainees')
          .select('profile_id, srn, trainee_number')
          .in('profile_id', traineeIds)
      : Promise.resolve({ data: [] }),
  ]);

  const violationsByAttempt = new Map<string, any[]>();
  (violationsRes.data || []).forEach((v: any) => {
    if (!violationsByAttempt.has(v.attempt_id)) violationsByAttempt.set(v.attempt_id, []);
    violationsByAttempt.get(v.attempt_id)!.push({
      id: v.id,
      type: v.violation_type,
      severity: v.severity,
      details: v.details || {},
      occurredAt: v.occurred_at,
    });
  });

  const profileMap = new Map<string, any>(
    (profilesRes.data || []).map((p: any) => [p.id, p])
  );
  const traineeMap = new Map<string, any>(
    (traineesRes.data || []).map((t: any) => [t.profile_id, t])
  );

  return attempts.map((att: any) => {
    const asm = asmMap.get(att.assessment_id);
    const course = Array.isArray(asm?.courses) ? asm.courses[0] : asm?.courses;
    const prof = profileMap.get(att.trainee_id);
    const tr = traineeMap.get(att.trainee_id);
    const traineeName = prof ? `${prof.first_name || ''} ${prof.last_name || ''}`.trim() : 'Trainee Seafarer';

    return {
      id: att.id,
      assessmentId: att.assessment_id,
      assessmentTitle: asm?.title || 'Assessment',
      courseId: asm?.course_id || '',
      courseCode: course?.code || '',
      courseTitle: course?.name || '',
      traineeId: att.trainee_id,
      traineeName,
      traineeEmail: prof?.email || '',
      traineeAvatarUrl: prof?.avatar_url || null,
      traineeSrn: tr?.srn || tr?.trainee_number || '',
      attemptNumber: Number(att.attempt_number) || 1,
      status: String(att.status || 'SUBMITTED').toUpperCase(),
      score: att.score != null ? Number(att.score) : null,
      passed: Boolean(att.passed),
      startedAt: att.started_at || att.created_at,
      submittedAt: att.submitted_at || null,
      lastActivityAt: att.last_activity_at || null,
      violationCount: Number(att.violation_count) || 0,
      maxViolations: Number(att.max_violations) || 3,
      flaggedForReview: Boolean(att.flagged_for_review),
      flagReason: att.flag_reason || null,
      reviewStatus: String(att.review_status || 'NONE').toUpperCase(),
      reviewedBy: att.reviewed_by || null,
      reviewedAt: att.reviewed_at || null,
      reviewNotes: att.review_notes || '',
      violations: violationsByAttempt.get(att.id) || [],
    };
  });
}

export async function reviewFlaggedExamAttempt(params: {
  attemptId: string;
  reviewerId: string;
  reviewStatus: 'CLEARED' | 'CONFIRMED_VIOLATION' | 'INVALIDATED';
  reviewNotes?: string;
  allowedCourseIds?: string[];
  ipAddress?: string;
  userAgent?: string;
}) {
  const { data: attempt } = await supabaseAdmin
    .from('assessment_attempts')
    .select('id, assessment_id, trainee_id, status, score, passed, assessments(id, title, course_id)')
    .eq('id', params.attemptId)
    .maybeSingle();

  if (!attempt) {
    throw new Error('Assessment attempt not found');
  }

  const asm = Array.isArray((attempt as any).assessments)
    ? (attempt as any).assessments[0]
    : (attempt as any).assessments;

  if (
    params.allowedCourseIds &&
    asm?.course_id &&
    !params.allowedCourseIds.includes(asm.course_id)
  ) {
    const err = new Error('FORBIDDEN: You are not assigned to review assessments for this course.');
    (err as any).code = 'FORBIDDEN';
    throw err;
  }

  const now = new Date().toISOString();
  const updates: Record<string, any> = {
    review_status: params.reviewStatus,
    reviewed_by: params.reviewerId,
    reviewed_at: now,
    review_notes: params.reviewNotes ? String(params.reviewNotes).trim() : null,
    flagged_for_review: params.reviewStatus !== 'CLEARED',
  };

  if (params.reviewStatus === 'INVALIDATED') {
    updates.passed = false;
    updates.status = 'FAILED';
    updates.score = 0;
    updates.active_session_token = null;
    if (!updates.submitted_at) {
      updates.submitted_at = now;
    }
  }

  const { data: updated, error } = await supabaseAdmin
    .from('assessment_attempts')
    .update(updates)
    .eq('id', params.attemptId)
    .select('*')
    .single();

  if (error) throw error;

  if (params.reviewStatus === 'INVALIDATED' && asm?.course_id && attempt.trainee_id) {
    try {
      await calculateTraineeCourseGrade({
        traineeId: attempt.trainee_id,
        courseId: asm.course_id,
      });
    } catch {}
  }

  try {
    await supabaseAdmin.from('audit_logs').insert({
      actor_id: params.reviewerId,
      action: 'EXAM_SECURITY_REVIEWED',
      entity_type: 'ASSESSMENT_ATTEMPT',
      entity_id: params.attemptId,
      new_values: {
        reviewStatus: params.reviewStatus,
        reviewNotes: updates.review_notes,
        assessmentTitle: asm?.title,
      },
      ip_address: params.ipAddress || '127.0.0.1',
      user_agent: params.userAgent || 'NEWSIM Security Review',
    });
  } catch {}

  return updated;
}
