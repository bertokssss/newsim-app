'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Award,
  CheckCircle2,
  AlertCircle,
  X,
  ArrowRight,
  ArrowLeft,
  ShieldAlert,
  Lock,
  BookOpen,
  Calendar,
  GraduationCap,
  ClipboardCheck,
  Check,
  Layers,
  Sparkles,
  HelpCircle,
  Clock,
  RotateCcw,
  ShieldCheck,
  Maximize2,
  Minimize2,
  AlertTriangle,
  Wifi,
} from 'lucide-react';
import { CardGridSkeleton, StatusBadge, toast, confirmDialog } from '@newsim/ui';

type Choice = { id: string; text: string; isCorrect?: boolean };
type Question = {
  id: string;
  question: string;
  questionType?: string;
  points: number;
  options: Choice[];
  correctChoiceId?: string | null;
  correctAnswerText?: string | null;
};

type QuestionResult = {
  questionId: string;
  questionText: string;
  questionType?: string;
  selectedChoiceId: string | null;
  selectedChoiceText?: string | null;
  isCorrect: boolean;
  pointsEarned: number;
  pointsPossible: number;
  correctChoiceId?: string | null;
  correctChoiceText?: string | null;
};

type Assessment = {
  id: string;
  code: string;
  title: string;
  description: string;
  courseId: string;
  courseCode: string;
  courseTitle: string;
  type: string;
  durationMinutes: number;
  passingScore: number;
  status: string;
  isAttempted: boolean;
  isPassed: boolean;
  score: number | null;
  correctCount?: number | null;
  totalQuestions?: number;
  scoreDisplay?: string | null;
  submittedAt: string | null;
  attemptId: string | null;
  questionsCount: number;
  moduleId: string | null;
  moduleTitle: string | null;
  moduleSortOrder: number | null;
  isLocked: boolean;
  lockReason: string | null;
  dayNumber?: number | null;
  scheduledDate?: string | null;
  isDueToday?: boolean;
  isFailed?: boolean;
  canRetry?: boolean;
  attemptsUsed?: number;
  attemptsAllowed?: number | null;
  requiresPractical?: boolean;
  antiCheatEnabled?: boolean;
  maxViolations?: number;
  violationCount?: number;
  flaggedForReview?: boolean;
  reviewStatus?: string;
  inProgressAttempt?: {
    id: string;
    startedAt: string | null;
    violationCount: number;
    maxViolations: number;
    flaggedForReview: boolean;
  } | null;
  questions: Question[];
  userAnswers?: Record<string, string>;
};

type ExamSessionState = {
  attemptId: string;
  sessionToken: string;
  startedAt: string;
  durationMinutes: number;
  violationCount: number;
  maxViolations: number;
  flaggedForReview: boolean;
  antiCheatEnabled: boolean;
  autosaveIntervalSeconds: number;
};

type ViolationAlertState = {
  severity: 'WARNING' | 'STRONG_WARNING' | 'CRITICAL';
  violationCount: number;
  maxViolations: number;
  flaggedForReview: boolean;
  autoVoided?: boolean;
  violationType?: string;
  occurredAt?: string;
  message: string;
};

type SubmissionResult = {
  score: number;
  passed: boolean;
  passingScore?: number;
  earnedPoints?: number;
  totalPoints?: number;
  correctCount?: number;
  totalQuestions?: number;
  isPostTest: boolean;
  alreadyAttempted?: boolean;
  attemptNumber?: number;
  canRetry?: boolean;
  requiresPractical?: boolean;
  certificateIssued?: boolean;
  violationCount?: number;
  flaggedForReview?: boolean;
  reviewStatus?: string;
  feedback: string;
  questionResults?: QuestionResult[];
};

export default function AssessmentsClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const paramAssessmentId = searchParams.get('assessmentId');
  const paramCourseId = searchParams.get('courseId');
  const paramRetake = searchParams.get('retake') === '1';

  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [activeExam, setActiveExam] = useState<Assessment | null>(null);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, string>>({});
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [viewMode, setViewMode] = useState<'step' | 'all'>('step');
  const [showReviewList, setShowReviewList] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submissionResult, setSubmissionResult] = useState<SubmissionResult | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  // Anti-Cheating & Monitored Exam Session State
  const [examSession, setExamSession] = useState<ExamSessionState | null>(null);
  const [startingSession, setStartingSession] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const [concurrentConflict, setConcurrentConflict] = useState(false);
  const [autosaveStatus, setAutosaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [lastAutosavedAt, setLastAutosavedAt] = useState<string | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null);
  const [violationAlert, setViolationAlert] = useState<ViolationAlertState | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const autoOpenedRef = useRef<string | null>(null);
  const lastViolationTriggerRef = useRef<number>(0);
  const answersDirtyRef = useRef<boolean>(false);
  const selectedAnswersRef = useRef<Record<string, string>>({});
  const examSessionRef = useRef<ExamSessionState | null>(null);
  const activeExamRef = useRef<Assessment | null>(null);

  useEffect(() => {
    selectedAnswersRef.current = selectedAnswers;
  }, [selectedAnswers]);

  useEffect(() => {
    examSessionRef.current = examSession;
  }, [examSession]);

  useEffect(() => {
    activeExamRef.current = activeExam;
  }, [activeExam]);

  const fetchAssessments = async () => {
    try {
      setErrorMsg(null);
      const res = await fetch('/api/trainee/assessments', { cache: 'no-store' });
      const json = await res.json();
      if (json.success && Array.isArray(json.data)) {
        setAssessments(json.data);
        return json.data as Assessment[];
      }
      setErrorMsg(json.error || 'Failed to load assessments');
    } catch (err) {
      console.error(err);
      setErrorMsg('Failed to load assessments');
    } finally {
      setLoading(false);
    }
    return [] as Assessment[];
  };

  useEffect(() => {
    fetchAssessments();
  }, []);

  const getSessionStorageKey = (assessmentId: string) => `newsim_exam_session:${assessmentId}`;
  const getBackupStorageKey = (assessmentId: string) => `newsim_exam_backup:${assessmentId}`;

  const beginMonitoredSession = React.useCallback(
    async (asm: Assessment, forceTakeover = false) => {
      try {
        setStartingSession(true);
        setStartError(null);
        setConcurrentConflict(false);

        let cachedToken: string | null = null;
        try {
          cachedToken = sessionStorage.getItem(getSessionStorageKey(asm.id));
        } catch {}

        const res = await fetch(`/api/trainee/assessments/${asm.id}/start`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sessionToken: cachedToken,
            forceTakeover,
          }),
        });
        const json = await res.json();

        if (!res.ok || !json.success) {
          if (res.status === 409 && json.code === 'CONCURRENT_SESSION') {
            setConcurrentConflict(true);
            setStartError(
              json.error ||
                'Another examination session is already open in a different window or browser.'
            );
            return;
          }
          setStartError(json.error || 'Unable to start examination session.');
          return;
        }

        const data = json.data;
        if (data.alreadyPassed) {
          await fetchAssessments();
          toast.info('This assessment has already been passed.');
          return;
        }

        const mergedAnswers: Record<string, string> = { ...(data.savedAnswers || {}) };
        try {
          const localRaw = localStorage.getItem(getBackupStorageKey(asm.id));
          if (localRaw) {
            const parsedBackup = JSON.parse(localRaw);
            if (
              parsedBackup?.attemptId === data.attemptId &&
              parsedBackup?.answers &&
              typeof parsedBackup.answers === 'object'
            ) {
              Object.entries(parsedBackup.answers).forEach(([k, v]) => {
                if (typeof v === 'string' && v.trim() && !mergedAnswers[k]) {
                  mergedAnswers[k] = v;
                }
              });
            }
          }
          sessionStorage.setItem(getSessionStorageKey(asm.id), data.sessionToken);
        } catch {}

        setSelectedAnswers(mergedAnswers);
        setExamSession({
          attemptId: data.attemptId,
          sessionToken: data.sessionToken,
          startedAt: data.startedAt,
          durationMinutes: data.durationMinutes || asm.durationMinutes || 45,
          violationCount: Number(data.violationCount) || 0,
          maxViolations: Number(data.maxViolations) || 3,
          flaggedForReview: Boolean(data.flaggedForReview),
          antiCheatEnabled: data.antiCheatEnabled !== false,
          autosaveIntervalSeconds: Number(data.policy?.autosaveIntervalSeconds) || 10,
        });

        // Automatically enter Fullscreen mode when examination begins
        try {
          if (typeof document !== 'undefined' && !document.fullscreenElement) {
            await document.documentElement.requestFullscreen?.();
          }
          setIsFullscreen(Boolean(document.fullscreenElement));
        } catch {
          setIsFullscreen(Boolean(typeof document !== 'undefined' && document.fullscreenElement));
        }

        if (data.autosavedAt) {
          setLastAutosavedAt(data.autosavedAt);
          setAutosaveStatus('saved');
        }
        if (data.resumed) {
          toast.info(
            'Resumed your active examination session with saved answers restored.',
            'Session Restored'
          );
        }
      } catch (err) {
        console.error(err);
        setStartError('Network error starting examination session. Please try again.');
      } finally {
        setStartingSession(false);
      }
    },
    []
  );

  const openExam = React.useCallback(
    (asm: Assessment, startRetake = false) => {
      if (asm.isLocked) return;
      const isRetaking = startRetake && !asm.isPassed;
      setActiveExam(asm);
      setCurrentQuestionIndex(0);
      setViewMode('step');
      setShowReviewList(false);
      setSelectedAnswers(isRetaking ? {} : asm.userAnswers || {});
      setSubmitError(null);
      setStartError(null);
      setConcurrentConflict(false);
      setViolationAlert(null);
      setExamSession(null);
      setAutosaveStatus('idle');
      setLastAutosavedAt(null);
      setConfirmOpen(false);

      if (asm.isAttempted && !isRetaking) {
        const qResults: QuestionResult[] = asm.questions.map((q) => {
          const isIdent = String(q.questionType || 'MULTIPLE_CHOICE').toUpperCase() === 'IDENTIFICATION';
          const rawUserAnswer = (asm.userAnswers || {})[q.id] || null;
          const picked = isIdent ? null : q.options.find((opt) => opt.id === rawUserAnswer);
          const isCorrect = isIdent
            ? Boolean(
                rawUserAnswer &&
                  q.correctAnswerText &&
                  rawUserAnswer.trim().toLowerCase() === q.correctAnswerText.trim().toLowerCase()
              )
            : Boolean(q.correctChoiceId && q.correctChoiceId === rawUserAnswer);
          const correctOpt = isIdent ? null : q.options.find((opt) => opt.id === q.correctChoiceId);
          return {
            questionId: q.id,
            questionText: q.question,
            questionType: q.questionType,
            selectedChoiceId: isIdent ? null : rawUserAnswer,
            selectedChoiceText: isIdent ? rawUserAnswer : picked?.text || null,
            isCorrect,
            pointsEarned: isCorrect ? q.points || 1 : 0,
            pointsPossible: q.points || 1,
            correctChoiceId: q.correctChoiceId || null,
            correctChoiceText: q.correctAnswerText || correctOpt?.text || null,
          };
        });

        const totalPts = qResults.reduce((acc, q) => acc + q.pointsPossible, 0);
        const earnedPts = qResults.reduce((acc, q) => acc + q.pointsEarned, 0);
        const correctCnt = qResults.filter((q) => q.isCorrect).length;

        setSubmissionResult({
          score: asm.score ?? 0,
          passed: asm.isPassed,
          passingScore: asm.passingScore,
          earnedPoints: earnedPts,
          totalPoints: totalPts || asm.questions.length,
          correctCount: correctCnt,
          totalQuestions: asm.questions.length,
          isPostTest: !asm.moduleId,
          alreadyAttempted: true,
          canRetry: !asm.isPassed,
          requiresPractical: asm.requiresPractical,
          violationCount: asm.violationCount,
          flaggedForReview: asm.flaggedForReview,
          reviewStatus: asm.reviewStatus,
          feedback: asm.isPassed
            ? `Your attempt passed with an official score of ${asm.score ?? 0}%.`
            : `Your latest attempt scored ${asm.score ?? 0}% (passing mark: ${asm.passingScore}%). You may reattempt this assessment.`,
          questionResults: qResults,
        });
      } else {
        setSubmissionResult(null);
        // Auto-resume immediately if trainee refreshed mid-exam (or already has IN_PROGRESS attempt)
        if (asm.inProgressAttempt && !isRetaking) {
          void beginMonitoredSession(asm, false);
        }
      }
    },
    [beginMonitoredSession]
  );

  const handleStartRetake = React.useCallback(() => {
    if (!activeExam || activeExam.isPassed) return;
    setSubmissionResult(null);
    setExamSession(null);
    setSelectedAnswers({});
    setCurrentQuestionIndex(0);
    setViewMode('step');
    setShowReviewList(false);
    setSubmitError(null);
    setStartError(null);
    setConcurrentConflict(false);
    setViolationAlert(null);
    setConfirmOpen(false);
  }, [activeExam]);

  // Auto-open the assessment that was just unlocked from the Learning Player
  useEffect(() => {
    if (loading || !paramAssessmentId || autoOpenedRef.current === paramAssessmentId) return;
    const target = assessments.find((a) => a.id === paramAssessmentId);
    if (target) {
      autoOpenedRef.current = paramAssessmentId;
      openExam(target, paramRetake);
    }
  }, [loading, assessments, paramAssessmentId, paramRetake, openExam]);

  // Group assessments by course, order: module pre-tests by syllabus order, post-test last
  const grouped = useMemo(() => {
    const filtered = paramCourseId ? assessments.filter((a) => a.courseId === paramCourseId) : assessments;
    const list = filtered.length > 0 ? filtered : assessments;
    const map = new Map<string, { courseTitle: string; courseCode: string; items: Assessment[] }>();
    list.forEach((a) => {
      if (!map.has(a.courseId)) map.set(a.courseId, { courseTitle: a.courseTitle, courseCode: a.courseCode, items: [] });
      map.get(a.courseId)!.items.push(a);
    });
    map.forEach((g) =>
      g.items.sort((x, y) => {
        if (!x.moduleId && y.moduleId) return 1;
        if (x.moduleId && !y.moduleId) return -1;
        return (x.moduleSortOrder ?? 999) - (y.moduleSortOrder ?? 999) || x.title.localeCompare(y.title);
      })
    );
    return Array.from(map.entries());
  }, [assessments, paramCourseId]);

  const closeExam = async (skipConfirm = false) => {
    if (!skipConfirm && examSession && !submissionResult && !submitting) {
      const ok = await confirmDialog({
        title: 'Leave Active Examination?',
        message:
          'Your answers are autosaved on the server, and you can resume this attempt later. Do you want to close the examination window for now?',
        confirmText: 'Leave Exam Window',
        cancelText: 'Continue Exam',
        variant: 'warning',
      });
      if (!ok) return;
    }

    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
    }

    setActiveExam(null);
    setExamSession(null);
    setViolationAlert(null);
    setConfirmOpen(false);
    setShowReviewList(false);
    if (paramAssessmentId) router.replace(paramCourseId ? `/assessments?courseId=${paramCourseId}` : '/assessments');
  };

  // Persist local answer backup & trigger server autosave during active exam session
  const performAutosave = React.useCallback(async () => {
    const sess = examSessionRef.current;
    const exam = activeExamRef.current;
    if (!sess || !exam || submissionResult) return;

    const answersToSave = selectedAnswersRef.current;
    try {
      localStorage.setItem(
        getBackupStorageKey(exam.id),
        JSON.stringify({
          attemptId: sess.attemptId,
          answers: answersToSave,
          savedAt: new Date().toISOString(),
        })
      );
    } catch {}

    try {
      setAutosaveStatus('saving');
      const res = await fetch(`/api/trainee/assessments/${exam.id}/autosave`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          attemptId: sess.attemptId,
          sessionToken: sess.sessionToken,
          answers: answersToSave,
        }),
      });
      const json = await res.json();
      if (json.success) {
        answersDirtyRef.current = false;
        setAutosaveStatus('saved');
        setLastAutosavedAt(json.data?.autosavedAt || new Date().toISOString());
      } else {
        setAutosaveStatus('error');
      }
    } catch {
      setAutosaveStatus('error');
    }
  }, [submissionResult]);

  // Debounced autosave on answer change + interval heartbeat
  useEffect(() => {
    if (!examSession || !activeExam || submissionResult) return;
    const debounce = setTimeout(() => {
      if (answersDirtyRef.current) {
        void performAutosave();
      }
    }, 1200);
    return () => clearTimeout(debounce);
  }, [selectedAnswers, examSession, activeExam, submissionResult, performAutosave]);

  useEffect(() => {
    if (!examSession || !activeExam || submissionResult) return;
    const intervalMs = Math.max(5, examSession.autosaveIntervalSeconds || 10) * 1000;
    const timer = setInterval(() => {
      if (answersDirtyRef.current) {
        void performAutosave();
      }
    }, intervalMs);
    return () => clearInterval(timer);
  }, [examSession, activeExam, submissionResult, performAutosave]);

  // Exam countdown timer
  useEffect(() => {
    if (!examSession || submissionResult) {
      setRemainingSeconds(null);
      return;
    }
    const updateTimer = () => {
      const startMs = new Date(examSession.startedAt).getTime();
      const totalMs = (examSession.durationMinutes || 45) * 60 * 1000;
      const secs = Math.max(0, Math.floor((startMs + totalMs - Date.now()) / 1000));
      setRemainingSeconds(secs);
    };
    updateTimer();
    const timer = setInterval(updateTimer, 1000);
    return () => clearInterval(timer);
  }, [examSession, submissionResult]);

  // Anti-Cheating Browser Activity Detection Listeners
  useEffect(() => {
    if (!examSession || !activeExam || submissionResult || !examSession.antiCheatEnabled) {
      return;
    }

    const reportViolation = async (
      violationType: string,
      details: Record<string, unknown> = {}
    ) => {
      const sess = examSessionRef.current;
      const exam = activeExamRef.current;
      if (!sess || !exam) return;

      const nowMs = Date.now();
      if (nowMs - lastViolationTriggerRef.current < 1200) {
        return;
      }
      lastViolationTriggerRef.current = nowMs;

      try {
        const res = await fetch(`/api/trainee/assessments/${exam.id}/violation`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            attemptId: sess.attemptId,
            sessionToken: sess.sessionToken,
            violationType,
            details,
          }),
        });
        const json = await res.json();
        if (json.success && json.data && !json.data.ignored) {
          const d = json.data;
          const vCount = Number(d.violationCount) || 1;
          const vMax = Number(d.maxViolations) || 3;
          const isAutoVoided = Boolean(d.autoVoided || vCount >= vMax);

          setExamSession((prev) =>
            prev
              ? {
                  ...prev,
                  violationCount: vCount,
                  maxViolations: vMax,
                  flaggedForReview: Boolean(d.flaggedForReview || isAutoVoided),
                }
              : prev
          );

          if (!d.deduplicated || isAutoVoided) {
            setViolationAlert({
              severity: isAutoVoided ? 'CRITICAL' : d.severity || (vCount >= 2 ? 'STRONG_WARNING' : 'WARNING'),
              violationCount: vCount,
              maxViolations: vMax,
              flaggedForReview: Boolean(d.flaggedForReview || isAutoVoided),
              autoVoided: isAutoVoided,
              violationType: d.violationType || violationType,
              occurredAt: d.occurredAt || new Date().toISOString(),
              message:
                d.message ||
                (isAutoVoided
                  ? `3rd Security Violation Detected (${vCount}/${vMax}): Your examination has been AUTOMATICALLY VOIDED with a score of 0%.`
                  : vCount === 2
                  ? `2nd Violation Final Warning (${vCount}/${vMax}): Leaving fullscreen or switching tabs/windows was recorded. ONE MORE VIOLATION WILL AUTOMATICALLY VOID YOUR EXAMINATION!`
                  : `1st Violation Warning (${vCount}/${vMax}): Leaving fullscreen or switching tabs/windows was detected and logged. Please remain in fullscreen mode.`),
            });
          }

          if (isAutoVoided) {
            try {
              sessionStorage.removeItem(getSessionStorageKey(exam.id));
              localStorage.removeItem(getBackupStorageKey(exam.id));
            } catch {}

            setSubmissionResult({
              score: 0,
              passed: false,
              passingScore: exam.passingScore,
              earnedPoints: 0,
              totalPoints: exam.questions.length,
              correctCount: 0,
              totalQuestions: exam.questions.length,
              isPostTest: !exam.moduleId,
              canRetry: true,
              requiresPractical: exam.requiresPractical,
              violationCount: vCount,
              flaggedForReview: true,
              reviewStatus: 'INVALIDATED',
              feedback:
                d.message ||
                `Examination AUTOMATICALLY VOIDED (0%) upon reaching ${vCount}/${vMax} anti-cheating security violations.`,
              questionResults: [],
            });
            setExamSession(null);
            setConfirmOpen(false);
            void fetchAssessments();
          }
        }
      } catch (err) {
        console.warn('Violation telemetry failed:', err);
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        void reportViolation('VISIBILITY_HIDDEN', {
          reason: 'Browser tab switched or window minimized',
        });
      }
    };

    const onWindowBlur = () => {
      void reportViolation('WINDOW_BLUR', {
        reason: 'Examination window lost focus',
      });
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const keyLower = (e.key || '').toLowerCase();
      const isAltSwitch = e.altKey && (keyLower === 'tab' || keyLower === 'escape');
      const isBrowserNavShortcut =
        (e.ctrlKey || e.metaKey) &&
        ['t', 'w', 'n', 'l', 'r', 'tab', 'u'].includes(keyLower);
      const isDevTools =
        e.key === 'F12' ||
        ((e.ctrlKey || e.metaKey) &&
          e.shiftKey &&
          ['i', 'j', 'c', 'k'].includes(keyLower));
      const isPrintScreen = e.key === 'PrintScreen';

      if (isAltSwitch || isBrowserNavShortcut || isDevTools || isPrintScreen) {
        if (isBrowserNavShortcut || isDevTools) {
          e.preventDefault();
        }
        void reportViolation('SHORTCUT_DETECTED', {
          key: e.key,
          altKey: e.altKey,
          ctrlKey: e.ctrlKey,
          metaKey: e.metaKey,
          shiftKey: e.shiftKey,
        });
      }
    };

    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      void reportViolation('PAGE_LEAVE_ATTEMPT', {
        reason: 'Attempted to close or reload examination page',
      });
      e.preventDefault();
      e.returnValue = '';
    };

    const onFullscreenChange = () => {
      const fsActive = Boolean(document.fullscreenElement);
      setIsFullscreen((wasFs) => {
        if (wasFs && !fsActive) {
          void reportViolation('FULLSCREEN_EXIT', {
            reason: 'Exited fullscreen mode during active examination',
          });
        }
        return fsActive;
      });
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('blur', onWindowBlur);
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('beforeunload', onBeforeUnload);
    document.addEventListener('fullscreenchange', onFullscreenChange);

    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('blur', onWindowBlur);
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('beforeunload', onBeforeUnload);
      document.removeEventListener('fullscreenchange', onFullscreenChange);
    };
  }, [examSession?.attemptId, examSession?.antiCheatEnabled, activeExam?.id, submissionResult]);

  const answeredCount = activeExam
    ? activeExam.questions.filter((q) => Boolean(String(selectedAnswers[q.id] || '').trim())).length
    : 0;
  const totalQuestionsCount = activeExam ? activeExam.questions.length : 0;
  const allAnswered = Boolean(activeExam && totalQuestionsCount > 0 && answeredCount === totalQuestionsCount);
  const progressPercent = totalQuestionsCount > 0 ? Math.round((answeredCount / totalQuestionsCount) * 100) : 0;

  const currentQuestion = activeExam?.questions[currentQuestionIndex];

  const handleSelectAnswer = (questionId: string, value: string) => {
    answersDirtyRef.current = true;
    setSelectedAnswers((prev) => ({
      ...prev,
      [questionId]: value,
    }));
  };

  const renderQuestionAnswerInput = (q: Question, compact = false) => {
    const qType = String(q.questionType || 'MULTIPLE_CHOICE').toUpperCase();
    if (qType === 'IDENTIFICATION') {
      return (
        <div className="space-y-1.5">
          <label className="block text-[10px] font-mono font-bold uppercase text-[#1F5F8B] dark:text-[#5FA8D3]">
            Identification / Direct Answer
          </label>
          <input
            type="text"
            disabled={submitting}
            value={selectedAnswers[q.id] || ''}
            onChange={(e) => handleSelectAnswer(q.id, e.target.value)}
            placeholder="Type your exact answer here..."
            className="w-full px-3.5 py-2.5 rounded-input bg-white dark:bg-slate-900/80 border border-slate-300 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-[#F8FAFC] outline-none focus:ring-2 focus:ring-[#1F5F8B]/40"
          />
        </div>
      );
    }

    return q.options.map((opt, optIdx) => {
      const isSelected = selectedAnswers[q.id] === opt.id;
      const letter = String.fromCharCode(65 + optIdx);
      return (
        <button
          key={opt.id}
          type="button"
          disabled={submitting}
          onClick={() => handleSelectAnswer(q.id, opt.id)}
          className={`w-full text-left font-sans transition-all flex items-center cursor-pointer ${
            compact
              ? `p-3 rounded-button text-xs gap-3 ${
                  isSelected
                    ? 'bg-[#1F5F8B] text-white font-bold shadow-xs'
                    : 'bg-white dark:bg-slate-900/60 text-slate-600 dark:text-[#CBD5E1] hover:bg-slate-100 dark:hover:bg-slate-700'
                }`
              : `p-3.5 sm:p-4 rounded-button text-xs sm:text-sm gap-3.5 border ${
                  isSelected
                    ? 'bg-[#1F5F8B] border-[#1F5F8B] text-white font-bold shadow-md ring-2 ring-[#5FA8D3]/40'
                    : 'bg-white dark:bg-slate-900/60 border-slate-200/80 dark:border-slate-800 text-slate-600 dark:text-[#CBD5E1] hover:border-[#1F5F8B]/40 hover:bg-slate-100 dark:hover:bg-[#0a2544]'
                }`
          }`}
        >
          <span
            className={`rounded-full border font-mono font-bold flex items-center justify-center shrink-0 ${
              compact
                ? `w-5 h-5 text-[11px] ${isSelected ? 'border-white bg-white/20' : 'border-slate-200/80 dark:border-slate-800'}`
                : `w-6 h-6 text-xs ${
                    isSelected ? 'border-white bg-white/20 text-white' : 'border-slate-200/80 dark:border-slate-800 text-[#1F5F8B] dark:text-[#5FA8D3]'
                  }`
            }`}
          >
            {letter}
          </span>
          <span className={compact ? '' : 'flex-1'}>{opt.text}</span>
          {!compact && isSelected && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />}
        </button>
      );
    });
  };

  const handleSubmitExam = async () => {
    if (!activeExam || activeExam.isPassed || submissionResult) return;
    try {
      setSubmitting(true);
      setSubmitError(null);
      const res = await fetch(`/api/trainee/assessments/${activeExam.id}/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          score: 0,
          answers: selectedAnswers,
          attemptId: examSession?.attemptId,
          sessionToken: examSession?.sessionToken,
        }),
      });
      const json = await res.json();
      if (!json.success) {
        setSubmitError(json.error || 'Failed to submit assessment.');
        return;
      }

      try {
        sessionStorage.removeItem(getSessionStorageKey(activeExam.id));
        localStorage.removeItem(getBackupStorageKey(activeExam.id));
      } catch {}
      if (document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => {});
      }

      setSubmissionResult(json.data);
      setExamSession(null);
      setViolationAlert(null);

      if (json.data?.passed) {
        setActiveExam((prev) => (prev ? { ...prev, isPassed: true, isAttempted: true, score: json.data.score } : prev));
        toast.success(`Assessment passed (${json.data.score}%)!`, 'Assessment Evaluated');
      } else {
        setActiveExam((prev) => (prev ? { ...prev, isAttempted: true, isFailed: true, canRetry: true, score: json.data.score } : prev));
        toast.warning(`Scored ${json.data.score}%. Review questions or reattempt when ready.`, 'Assessment Submitted');
      }
      setConfirmOpen(false);
      setShowReviewList(false);
      await fetchAssessments();
    } catch (err) {
      console.error(err);
      setSubmitError('Failed to submit assessment.');
      toast.error('Failed to submit assessment. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 rounded-badge text-[11px] font-mono font-bold uppercase tracking-wider bg-[#1F5F8B]/10 text-[#1F5F8B] dark:text-[#5FA8D3] border border-[#1F5F8B]/20">
              Assessments Center
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-[#F8FAFC] tracking-tight font-heading">
            Module Assessments &amp; Course Post-Test
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-[#CBD5E1] font-sans mt-0.5">
            Complete each module quiz and the final course post-test to fulfill your theoretical competency requirements. If you score below the passing mark, you can reattempt the assessment until you pass and qualify for your certificate.
          </p>
        </div>
        <Link
          href={paramCourseId ? `/learning?courseId=${paramCourseId}` : '/learning'}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-button border border-slate-200/80 dark:border-slate-800 text-[#1F5F8B] dark:text-[#5FA8D3] font-bold text-xs hover:bg-[#1F5F8B]/10 transition-all"
        >
          <BookOpen className="w-4 h-4" />
          <span>Back to Learning Player</span>
        </Link>
      </div>

      {loading ? (
        <CardGridSkeleton numCards={6} showHeader={false} />
      ) : errorMsg ? (
        <div className="py-16 text-center rounded-card bg-white dark:bg-[#0E1B2A] border border-slate-200/80 dark:border-slate-800 p-8 space-y-3">
          <ShieldAlert className="w-8 h-8 text-[#1F5F8B] mx-auto" />
          <p className="text-lg font-bold text-slate-800 dark:text-[#CBD5E1]">Assessments Unavailable</p>
          <p className="text-sm text-slate-500 max-w-md mx-auto">{errorMsg}</p>
        </div>
      ) : grouped.length === 0 ? (
        <div className="py-16 text-center rounded-card bg-white dark:bg-[#0E1B2A] border border-slate-200/80 dark:border-slate-800 p-8 space-y-3">
          <Award className="w-8 h-8 text-[#1F5F8B] mx-auto" />
          <p className="text-sm font-bold text-slate-800 dark:text-[#CBD5E1]">No assessments currently assigned.</p>
        </div>
      ) : (
        grouped.map(([courseId, group]) => (
          <section key={courseId} className="space-y-3">
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded-badge font-mono font-bold text-xs bg-[#1F5F8B]/10 text-[#1F5F8B] dark:text-[#5FA8D3] border border-slate-200/80 dark:border-slate-800">
                {group.courseCode}
              </span>
              <h2 className="text-sm font-extrabold text-slate-900 dark:text-[#F8FAFC] font-heading">{group.courseTitle}</h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {group.items.map((asm) => {
                const isPostTest = !asm.moduleId;
                const isHighlighted = asm.id === paramAssessmentId;

                const totalQ = asm.totalQuestions || asm.questionsCount || 10;
                const correctQ =
                  asm.correctCount != null
                    ? asm.correctCount
                    : asm.isAttempted
                    ? Math.round(((asm.score ?? 0) * totalQ) / 100)
                    : null;
                const minPassQ = Math.ceil((totalQ * (asm.passingScore || 75)) / 100);

                let badgeText = 'READY';
                let badgeClass = 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30';
                if (asm.inProgressAttempt) {
                  badgeText = `IN PROGRESS • RESUME`;
                  badgeClass = 'bg-[#1F5F8B]/15 text-[#1F5F8B] dark:text-[#5FA8D3] border border-[#1F5F8B]/30';
                } else if (asm.isAttempted) {
                  badgeText = asm.isPassed
                    ? `PASSED • ${correctQ}/${totalQ} (${asm.score ?? 0}%)`
                    : `FAILED • ${correctQ}/${totalQ} (${asm.score ?? 0}%)`;
                  badgeClass = asm.isPassed
                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                    : 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/20';
                } else if (asm.isFailed) {
                  badgeText = 'REATTEMPT AVAILABLE';
                  badgeClass = 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30';
                } else if (asm.isLocked) {
                  const modNum = asm.moduleSortOrder ?? asm.dayNumber;
                  badgeText = modNum ? `LOCKED • MODULE ${modNum}` : 'LOCKED';
                  badgeClass = 'bg-slate-500/15 text-slate-500 dark:text-slate-400 border border-slate-500/20';
                }

                return (
                  <div
                    key={asm.id}
                    className={`relative rounded-card bg-white dark:bg-[#0E1B2A] border shadow-sm flex flex-col justify-between overflow-hidden transition-all ${
                      isHighlighted
                        ? 'border-slate-200/80 dark:border-slate-800 ring-2 ring-[#5FA8D3]/40'
                        : 'border-slate-200/80 dark:border-slate-800 hover:border-[#1F5F8B]/40'
                    } ${asm.isLocked ? 'opacity-70' : ''}`}
                  >
                    <div className="p-6 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span
                          className={`px-2.5 py-0.5 rounded-badge font-mono font-bold text-[10px] border ${
                            isPostTest
                              ? 'bg-[#1F5F8B]/15 text-[#1F5F8B] dark:text-[#D8C4A5] border-[#1F5F8B]/30'
                              : 'bg-[#1F5F8B]/10 text-[#1F5F8B] dark:text-[#5FA8D3] border-[#1F5F8B]/20'
                          }`}
                        >
                          {isPostTest
                            ? 'COURSE POST-TEST'
                            : (asm.moduleSortOrder ?? asm.dayNumber)
                            ? `MODULE ${asm.moduleSortOrder ?? asm.dayNumber} QUIZ`
                            : 'MODULE ASSESSMENT'}
                        </span>
                        <span className={`px-2.5 py-0.5 rounded-badge text-[10px] font-mono font-bold uppercase ${badgeClass}`}>
                          {badgeText}
                        </span>
                      </div>

                      <div>
                        <h3 className="text-base font-extrabold text-slate-900 dark:text-[#F8FAFC] font-heading">{asm.title}</h3>
                        {asm.moduleTitle && (
                          <p className="text-[11px] text-slate-600 dark:text-[#CBD5E1] font-mono mt-1">Module: {asm.moduleTitle}</p>
                        )}
                      </div>

                      <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] font-mono text-slate-600 dark:text-[#CBD5E1]">
                        <div className="flex justify-between">
                          <span>Total Questions:</span>
                          <span className="font-bold text-slate-900 dark:text-[#F8FAFC]">{totalQ} Questions</span>
                        </div>
                        <div className="flex justify-between">
                          <span>Passing Score:</span>
                          <span className="font-bold text-[#1F5F8B] dark:text-[#5FA8D3]">
                            {asm.passingScore}% ({minPassQ}/{totalQ})
                          </span>
                        </div>
                        {asm.isAttempted && (
                          <div className="flex justify-between">
                            <span>Total Score:</span>
                            <span className={`font-bold ${asm.isPassed ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                              {correctQ}/{totalQ} ({asm.score ?? 0}%)
                            </span>
                          </div>
                        )}
                        <div className="flex justify-between">
                          <span>Time Limit:</span>
                          <span>{asm.durationMinutes} Minutes</span>
                        </div>
                        {asm.antiCheatEnabled !== false && (
                          <div className="flex justify-between">
                            <span>Proctoring:</span>
                            <span className="font-bold text-[#1F5F8B] dark:text-[#5FA8D3]">Focus Monitor Active</span>
                          </div>
                        )}
                      </div>

                      {(asm.isFailed || (asm.isAttempted && !asm.isPassed)) && (
                        <div className="p-3 rounded-panel bg-amber-500/10 border border-amber-500/30 text-[11px] font-mono text-amber-700 dark:text-amber-300 flex items-start gap-2">
                          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-amber-600" />
                          <span>
                            Score below {asm.passingScore}% passing standard. You can reattempt this assessment now to pass and progress toward certification.
                          </span>
                        </div>
                      )}

                      {asm.isLocked && asm.lockReason && !asm.isFailed && (
                        <div className="p-3 rounded-panel bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-300 flex items-start gap-2">
                          <Lock className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                          <span>{asm.lockReason}</span>
                        </div>
                      )}
                    </div>

                    <div className="p-4 bg-slate-50 dark:bg-slate-900/60 border-t border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2">
                      <span className="text-[10px] font-mono text-slate-500">
                        {asm.isPassed
                          ? `Passed (${asm.attemptsUsed || 1} attempt${(asm.attemptsUsed || 1) > 1 ? 's' : ''})`
                          : asm.isAttempted
                          ? `${asm.attemptsUsed || 1} attempt${(asm.attemptsUsed || 1) > 1 ? 's' : ''} • Reattempt available`
                          : 'Reattempts allowed if failed'}
                      </span>

                      {asm.isLocked ? (
                        <Link
                          href={`/learning?courseId=${asm.courseId}`}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-button bg-slate-200 dark:bg-white/10 text-slate-700 dark:text-slate-200 font-bold text-xs"
                        >
                          <BookOpen className="w-3.5 h-3.5" />
                          <span>Read Module</span>
                        </Link>
                      ) : asm.isAttempted && !asm.isPassed ? (
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => openExam(asm, false)}
                            className="inline-flex items-center gap-1 px-3 py-2 rounded-button border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs hover:bg-slate-100 dark:hover:bg-white/5 cursor-pointer"
                          >
                            <span>Result</span>
                          </button>
                          <button
                            onClick={() => openExam(asm, true)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-button bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs shadow-sm transition-all cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Reattempt</span>
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => openExam(asm, false)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-button font-bold text-xs shadow-sm transition-all cursor-pointer bg-[#1F5F8B] hover:bg-[#1F5F8B] text-white"
                        >
                          <span>
                            {asm.inProgressAttempt
                              ? 'Resume Exam'
                              : asm.isAttempted
                              ? 'View Result'
                              : 'Start Assessment'}
                          </span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        ))
      )}

      {/* Assessment Taking Fullscreen Workspace */}
      <AnimatePresence>
        {activeExam && (
          <div className="fixed inset-0 z-[9998] flex items-center justify-center p-0">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-[#07111C]/95 backdrop-blur-md"
            />

            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="relative w-screen h-dvh max-w-none max-h-none bg-[var(--color-surface)] overflow-hidden z-10 flex flex-col"
            >
              <div className="h-1.5 bg-[#1F5F8B] dark:bg-[#5FA8D3] w-full shrink-0" />

              {/* Modal Top Header */}
              <div className="p-4 sm:p-5 border-b border-[var(--color-border)] flex items-start justify-between gap-3 shrink-0">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[10px] px-2 py-0.5 rounded-badge bg-[#1F5F8B]/10 text-[#1F5F8B] dark:text-[#5FA8D3] font-bold border border-[#1F5F8B]/20">
                      {activeExam.moduleId ? 'MODULE ASSESSMENT' : 'COURSE POST-TEST'}
                    </span>
                    <span className="font-mono text-[10px] px-2 py-0.5 rounded-badge bg-[#D8C4A5]/25 text-[#6E5631] dark:text-[#D8C4A5] font-bold border border-[#D8C4A5]/40">
                      {activeExam.isPassed
                        ? 'Passed'
                        : activeExam.isAttempted
                        ? `Reattempt (${activeExam.attemptsUsed || 1} prior attempt${(activeExam.attemptsUsed || 1) > 1 ? 's' : ''})`
                        : 'Passing Required'}
                    </span>
                    <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                      Questions: <strong>{totalQuestionsCount}</strong>
                    </span>
                    <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                      Passing: <strong>{activeExam.passingScore}% ({Math.ceil((totalQuestionsCount * activeExam.passingScore) / 100)}/{totalQuestionsCount})</strong>
                    </span>
                    <span className="text-xs font-mono text-slate-500 dark:text-slate-400 flex items-center gap-1">
                      <Clock className="w-3 h-3 text-[#1F5F8B] dark:text-[#5FA8D3]" />
                      {remainingSeconds !== null ? (
                        <strong className={remainingSeconds < 120 ? 'text-rose-600 dark:text-rose-400' : ''}>
                          {String(Math.floor(remainingSeconds / 60)).padStart(2, '0')}:
                          {String(remainingSeconds % 60).padStart(2, '0')} left
                        </strong>
                      ) : (
                        <span>{activeExam.durationMinutes} Mins</span>
                      )}
                    </span>
                  </div>
                  <h2 className="text-base sm:text-lg font-extrabold text-[var(--color-heading)] font-heading leading-snug">
                    {activeExam.title}
                  </h2>
                  {activeExam.moduleTitle && (
                    <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">Module: {activeExam.moduleTitle}</p>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {!submissionResult && examSession && !isFullscreen && (
                    <button
                      type="button"
                      onClick={() => {
                        document.documentElement.requestFullscreen?.().catch(() => {});
                      }}
                      title="Enter Fullscreen Mode"
                      className="px-2.5 py-1.5 rounded-button bg-[#1F5F8B] text-white text-[11px] font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Maximize2 className="w-3.5 h-3.5" />
                      <span>Fullscreen</span>
                    </button>
                  )}
                  {!submissionResult && examSession && activeExam.questions.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setViewMode(viewMode === 'step' ? 'all' : 'step')}
                      className="px-2.5 py-1.5 rounded-button border border-[var(--color-border)] text-[11px] font-bold text-slate-600 dark:text-slate-300 hover:bg-[var(--color-hover-bg)] transition-colors flex items-center gap-1 cursor-pointer"
                    >
                      <Layers className="w-3.5 h-3.5 text-[#1F5F8B] dark:text-[#5FA8D3]" />
                      <span>{viewMode === 'step' ? 'All Questions' : 'Step-by-Step'}</span>
                    </button>
                  )}
                  <button
                    onClick={() => void closeExam()}
                    disabled={submitting}
                    className="p-1.5 rounded-button text-slate-400 hover:text-[var(--color-text-primary)] hover:bg-[var(--color-hover-bg)] transition-colors cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Active Proctoring / Autosave Strip */}
              {!submissionResult && examSession && (
                <div className="px-4 sm:px-6 py-2 bg-[var(--color-muted-surface)] border-b border-[var(--color-border)] flex flex-wrap items-center justify-between gap-2 text-[11px] font-space-grotesk shrink-0">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#1F5F8B] dark:text-[#5FA8D3] shrink-0" />
                    <span className="font-semibold text-[var(--color-text-primary)]">
                      {examSession.antiCheatEnabled
                        ? 'Exam Integrity Monitor Active'
                        : 'Standard Exam Session'}
                    </span>
                    {examSession.antiCheatEnabled && (
                      <span
                        className={`px-2 py-0.5 rounded-badge text-[10px] font-bold border ${
                          examSession.flaggedForReview
                            ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30'
                            : examSession.violationCount > 0
                            ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30'
                            : 'bg-[#16A34A]/12 text-[#15803D] dark:text-[#4ADE80] border-[#16A34A]/30'
                        }`}
                      >
                        Violations: {examSession.violationCount}/{examSession.maxViolations}
                        {examSession.flaggedForReview ? ' • FLAGGED FOR REVIEW' : ''}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 text-[10px] text-[var(--color-text-muted)]">
                    <Wifi className="w-3 h-3 text-[#16A34A]" />
                    <span>
                      {autosaveStatus === 'saving'
                        ? 'Autosaving progress...'
                        : autosaveStatus === 'error'
                        ? 'Offline backup saved locally'
                        : lastAutosavedAt
                        ? `Autosaved ${new Date(lastAutosavedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`
                        : 'Autosave ready'}
                    </span>
                  </div>
                </div>
              )}

              {/* Progress and Question Stepper Bar (Only when taking active exam session) */}
              {!submissionResult && examSession && activeExam.questions.length > 0 && (
                <div className="px-4 sm:px-6 py-2.5 bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200/80 dark:border-slate-800 shrink-0 space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-mono">
                    <span className="text-[#1F5F8B] dark:text-[#5FA8D3] font-bold">
                      Question {currentQuestionIndex + 1} of {totalQuestionsCount}
                    </span>
                    <span className="text-slate-500 dark:text-slate-400">
                      Answered: <strong>{answeredCount}</strong> / {totalQuestionsCount} ({progressPercent}%)
                    </span>
                  </div>

                  {/* Progress bar */}
                  <div className="w-full h-1.5 bg-slate-200 dark:bg-white/10 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#1F5F8B] transition-all duration-300"
                      style={{ width: `${progressPercent}%` }}
                    />
                  </div>

                  {/* Quick Question Stepper Pills */}
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1 pt-0.5">
                    {activeExam.questions.map((q, idx) => {
                      const isAnswered = Boolean(String(selectedAnswers[q.id] || '').trim());
                      const isCurrent = idx === currentQuestionIndex && viewMode === 'step' && !showReviewList;

                      let pillClass = 'bg-white dark:bg-white/5 border-slate-300 dark:border-slate-800 text-slate-600 dark:text-slate-300';
                      if (isCurrent) {
                        pillClass = 'bg-[#1F5F8B] text-white border-[#1F5F8B] ring-2 ring-[#5FA8D3] font-bold shadow-xs';
                      } else if (isAnswered) {
                        pillClass = 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-400 font-bold';
                      }

                      return (
                        <button
                          key={q.id}
                          type="button"
                          onClick={() => {
                            setCurrentQuestionIndex(idx);
                            setViewMode('step');
                            setShowReviewList(false);
                          }}
                          className={`min-w-8 h-7 px-2 rounded-button text-[11px] font-mono border flex items-center justify-center gap-1 transition-all cursor-pointer shrink-0 ${pillClass}`}
                        >
                          <span>{idx + 1}</span>
                          {isAnswered && !isCurrent && <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Modal Body */}
              <div className="p-4 sm:p-6 overflow-y-auto overscroll-contain space-y-5 flex-1 min-h-0 relative">
                {/* Blocking Pop-Up Modal for 1st Violation, 2nd Violation, and 3rd Violation Auto-Void */}
                {violationAlert && (
                  <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
                    <div
                      className={`w-full max-w-md rounded-modal border p-6 shadow-2xl space-y-4 bg-[var(--color-surface)] ${
                        violationAlert.autoVoided || violationAlert.severity === 'CRITICAL'
                          ? 'border-rose-500'
                          : violationAlert.severity === 'STRONG_WARNING'
                          ? 'border-amber-500'
                          : 'border-[#1F5F8B]'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <div
                          className={`w-11 h-11 rounded-icon flex items-center justify-center shrink-0 ${
                            violationAlert.autoVoided || violationAlert.severity === 'CRITICAL'
                              ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                              : violationAlert.severity === 'STRONG_WARNING'
                              ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                              : 'bg-[#1F5F8B]/15 text-[#1F5F8B] dark:text-[#5FA8D3]'
                          }`}
                        >
                          <ShieldAlert className="w-6 h-6" />
                        </div>
                        <div className="space-y-1 flex-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[10px] font-space-grotesk font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                              Anti-Cheating Security Monitor
                            </span>
                            <StatusBadge
                              status={
                                violationAlert.autoVoided
                                  ? 'REJECTED'
                                  : violationAlert.severity === 'STRONG_WARNING'
                                  ? 'PENDING'
                                  : 'ACTIVE'
                              }
                              label={`Violation ${violationAlert.violationCount} of ${violationAlert.maxViolations}`}
                            />
                          </div>
                          <h3 className="text-base font-extrabold font-heading text-[var(--color-heading)]">
                            {violationAlert.autoVoided
                              ? 'Examination Automatically Voided (3/3 Violations)'
                              : violationAlert.violationCount === 2
                              ? '2nd Violation — Final Security Warning!'
                              : '1st Violation — Examination Focus Warning'}
                          </h3>
                        </div>
                      </div>

                      <div
                        className={`p-3.5 rounded-panel border text-xs leading-relaxed ${
                          violationAlert.autoVoided || violationAlert.severity === 'CRITICAL'
                            ? 'bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300'
                            : violationAlert.severity === 'STRONG_WARNING'
                            ? 'bg-amber-500/10 border-amber-500/30 text-amber-800 dark:text-amber-200'
                            : 'bg-[var(--color-muted-surface)] border-[var(--color-border)] text-[var(--color-text-secondary)]'
                        }`}
                      >
                        {violationAlert.message}
                      </div>

                      {!violationAlert.autoVoided && (
                        <p className="text-[11px] text-[var(--color-text-muted)]">
                          Remaining allowed violations before automatic examination voiding:{' '}
                          <strong className="text-rose-600 dark:text-rose-400">
                            {Math.max(0, violationAlert.maxViolations - violationAlert.violationCount)}
                          </strong>
                        </p>
                      )}

                      <div className="pt-2 flex justify-end">
                        <button
                          type="button"
                          onClick={async () => {
                            const wasVoided = Boolean(violationAlert.autoVoided);
                            setViolationAlert(null);
                            if (!wasVoided) {
                              try {
                                if (!document.fullscreenElement) {
                                  await document.documentElement.requestFullscreen?.();
                                }
                                setIsFullscreen(Boolean(document.fullscreenElement));
                              } catch {}
                            }
                          }}
                          className={`w-full py-2.5 px-4 rounded-button font-bold text-xs text-white cursor-pointer transition-colors ${
                            violationAlert.autoVoided
                              ? 'bg-rose-600 hover:bg-rose-700'
                              : violationAlert.severity === 'STRONG_WARNING'
                              ? 'bg-amber-600 hover:bg-amber-700'
                              : 'bg-[#1F5F8B] hover:bg-[#184C70]'
                          }`}
                        >
                          {violationAlert.autoVoided
                            ? 'View Voided Examination Record'
                            : 'I Understand — Return to Fullscreen Examination'}
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Fullscreen Enforcement Lock Overlay during active exam */}
                {!submissionResult &&
                  examSession &&
                  examSession.antiCheatEnabled &&
                  !isFullscreen &&
                  !violationAlert && (
                    <div className="p-4 rounded-panel bg-amber-500/12 border border-amber-500/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-start gap-2.5 text-xs">
                        <Maximize2 className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                        <div>
                          <strong className="text-[var(--color-heading)] block">
                            Fullscreen Mode Required for Monitored Examination
                          </strong>
                          <span className="text-[var(--color-text-secondary)]">
                            Keep the examination in fullscreen mode at all times to avoid triggering security violations.
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await document.documentElement.requestFullscreen?.();
                            setIsFullscreen(Boolean(document.fullscreenElement));
                          } catch {}
                        }}
                        className="px-4 py-2 rounded-button bg-[#1F5F8B] hover:bg-[#184C70] text-white text-xs font-bold shrink-0 cursor-pointer"
                      >
                        Enter Fullscreen Mode
                      </button>
                    </div>
                  )}

                {submissionResult ? (
                  /* ========================================================
                     SUBMISSION RESULT VIEW
                     ======================================================== */
                  <div className="space-y-6 animate-in zoom-in-95 duration-300">
                    <div className="text-center py-4 space-y-3">
                      <div
                        className={`w-16 h-16 rounded-icon flex items-center justify-center mx-auto text-white shadow-xl ${
                          submissionResult.passed ? 'bg-emerald-500 shadow-emerald-500/30' : 'bg-rose-500 shadow-rose-500/30'
                        }`}
                      >
                        {submissionResult.passed ? <CheckCircle2 className="w-8 h-8" /> : <AlertCircle className="w-8 h-8" />}
                      </div>

                      <div>
                        <span className="font-mono text-xs uppercase font-bold text-slate-400">
                          {submissionResult.alreadyAttempted
                            ? `Recorded Evaluation (${activeExam.attemptsUsed || 1} attempt${(activeExam.attemptsUsed || 1) > 1 ? 's' : ''})`
                            : submissionResult.attemptNumber && submissionResult.attemptNumber > 1
                            ? `Reattempt #${submissionResult.attemptNumber} Evaluated & Recorded`
                            : 'Assessment Evaluated & Recorded'}
                        </span>
                        <h3 className="text-2xl font-extrabold text-slate-900 dark:text-[#F8FAFC] font-heading mt-0.5">
                          {submissionResult.reviewStatus === 'INVALIDATED'
                            ? 'Examination Automatically Voided (3/3 Violations)'
                            : submissionResult.passed
                            ? 'Competency Standard Satisfied!'
                            : 'Below Passing Score'}
                        </h3>
                        <div className="text-2xl font-mono font-extrabold text-[#1F5F8B] dark:text-[#5FA8D3] mt-1">
                          Total Score: {submissionResult.correctCount ?? 0}/{submissionResult.totalQuestions ?? activeExam.questions.length} ({submissionResult.score}%)
                        </div>
                        <p className="text-xs font-mono text-slate-500 mt-0.5">
                          Passing Standard: {submissionResult.passingScore ?? activeExam.passingScore}% (Min. {Math.ceil(((submissionResult.totalQuestions ?? activeExam.questions.length) * (submissionResult.passingScore ?? activeExam.passingScore)) / 100)}/{submissionResult.totalQuestions ?? activeExam.questions.length} Correct)
                        </p>
                      </div>

                      <p className="text-xs sm:text-sm text-slate-600 dark:text-[#CBD5E1] max-w-lg mx-auto">
                        {submissionResult.feedback}
                      </p>

                      {/* Score metrics breakdown */}
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 max-w-md mx-auto pt-2">
                        <div className="p-3 rounded-card bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 text-center">
                          <span className="text-[10px] font-mono uppercase text-slate-500 block">Total Score</span>
                          <span className="text-base font-extrabold text-slate-900 dark:text-[#F8FAFC] font-heading">
                            {submissionResult.correctCount ?? 0}/{submissionResult.totalQuestions ?? activeExam.questions.length}
                          </span>
                        </div>
                        <div className="p-3 rounded-card bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 text-center">
                          <span className="text-[10px] font-mono uppercase text-slate-500 block">Percentage (75% Pass)</span>
                          <span className="text-base font-extrabold text-emerald-600 dark:text-emerald-400 font-heading">
                            {submissionResult.score}%
                          </span>
                        </div>
                        <div className="p-3 rounded-card bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 text-center col-span-2 sm:col-span-1">
                          <span className="text-[10px] font-mono uppercase text-slate-500 block">STCW Outcome</span>
                          <span
                            className={`text-base font-extrabold font-heading ${
                              submissionResult.passed ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            {submissionResult.reviewStatus === 'INVALIDATED'
                              ? 'VOIDED'
                              : submissionResult.passed
                              ? 'PASSED'
                              : 'FAILED'}
                          </span>
                        </div>
                      </div>

                      {submissionResult.isPostTest && submissionResult.passed && (
                        activeExam.requiresPractical === false || submissionResult.requiresPractical === false ? (
                          <div className="max-w-md mx-auto p-3.5 rounded-panel bg-emerald-500/10 border border-emerald-500/30 flex items-start gap-2.5 text-left">
                            <Award className="w-4 h-4 text-emerald-500 mt-0.5 shrink-0" />
                            <div className="text-[11px] text-slate-700 dark:text-slate-200">
                              <strong className="text-emerald-700 dark:text-emerald-400 block font-heading mb-0.5">
                                Full Modular Requirements Completed
                              </strong>
                              {submissionResult.certificateIssued
                                ? 'Congratulations! Your grades have been finalized and your official STCW Certificate has been issued.'
                                : 'Your course post-test passed. Visit Certificates to claim or download your official completion certificate.'}
                            </div>
                          </div>
                        ) : (
                          <div className="max-w-md mx-auto p-3.5 rounded-panel bg-emerald-500/10 border border-emerald-500/30 flex items-start gap-2.5 text-left">
                            <ClipboardCheck className="w-4 h-4 text-emerald-500 mt-0.5 shrink-0" />
                            <div className="text-[11px] text-slate-700 dark:text-slate-200">
                              <strong className="text-emerald-700 dark:text-emerald-400 block font-heading mb-0.5">
                                Practical Attendance Cleared
                              </strong>
                              Your theoretical completion has been recorded in your instructor&apos;s practical training attendance roster.
                            </div>
                          </div>
                        )
                      )}

                      {!submissionResult.passed && (
                        <div className="max-w-md mx-auto p-3.5 rounded-panel bg-amber-500/10 border border-amber-500/30 flex items-start gap-2.5 text-left">
                          <RotateCcw className="w-4 h-4 text-amber-500 mt-0.5 shrink-0" />
                          <div className="text-[11px] text-slate-700 dark:text-slate-200">
                            <strong className="text-amber-700 dark:text-amber-400 block font-heading mb-0.5">
                              Reattempt Available
                            </strong>
                            Review the questions below, then click <strong>Reattempt Assessment</strong> to retake this exam and reach the passing score ({submissionResult.passingScore ?? activeExam.passingScore}%).
                          </div>
                        </div>
                      )}

                      {(Number(submissionResult.violationCount) > 0 || submissionResult.flaggedForReview) && (
                        <div className="max-w-md mx-auto p-3.5 rounded-panel bg-rose-500/10 border border-rose-500/30 flex items-start gap-2.5 text-left">
                          <ShieldAlert className="w-4 h-4 text-rose-500 mt-0.5 shrink-0" />
                          <div className="text-[11px] text-slate-700 dark:text-slate-200 space-y-1">
                            <div className="flex items-center gap-2">
                              <strong className="text-rose-700 dark:text-rose-300 font-heading">
                                Exam Integrity Notice
                              </strong>
                              <StatusBadge
                                status={submissionResult.flaggedForReview ? 'FLAGGED' : 'WARNING'}
                                label={`${submissionResult.violationCount} Violation(s)`}
                              />
                            </div>
                            <p>
                              {submissionResult.flaggedForReview
                                ? 'This attempt exceeded the violation threshold and is flagged for instructor/administrator verification.'
                                : 'Focus-loss incidents were recorded during this attempt and included in the audit log.'}
                            </p>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Detailed Question Review Breakdown */}
                    <div className="space-y-3 pt-4 border-t border-slate-200 dark:border-slate-800">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5">
                          <HelpCircle className="w-4 h-4 text-[#1F5F8B]" />
                          <h4 className="font-extrabold text-xs sm:text-sm text-slate-900 dark:text-[#F8FAFC] font-heading">
                            Review of Questions & Solutions
                          </h4>
                        </div>
                        <span className="text-[11px] font-mono text-slate-400">
                          {activeExam.questions.length} Questions Evaluated
                        </span>
                      </div>

                      <div className="space-y-3">
                        {activeExam.questions.map((q, idx) => {
                          const res = submissionResult.questionResults?.find((r) => r.questionId === q.id);
                          const isIdent =
                            String(q.questionType || res?.questionType || 'MULTIPLE_CHOICE').toUpperCase() === 'IDENTIFICATION';
                          const rawUserAns = selectedAnswers[q.id] || (activeExam.userAnswers || {})[q.id] || '';
                          const userChoiceId = res ? res.selectedChoiceId : (isIdent ? null : rawUserAns);
                          const isCorrect = res
                            ? res.isCorrect
                            : isIdent
                            ? Boolean(
                                rawUserAns &&
                                  q.correctAnswerText &&
                                  rawUserAns.trim().toLowerCase() === q.correctAnswerText.trim().toLowerCase()
                              )
                            : Boolean(q.correctChoiceId && q.correctChoiceId === userChoiceId);
                          const userChoice = isIdent ? null : q.options.find((opt) => opt.id === userChoiceId);
                          const correctChoice = isIdent
                            ? null
                            : q.options.find((opt) => opt.id === (res?.correctChoiceId || q.correctChoiceId));
                          const userAnswerDisplay =
                            res?.selectedChoiceText ||
                            userChoice?.text ||
                            (isIdent ? rawUserAns : null) ||
                            'No Answer Provided';
                          const correctAnswerDisplay =
                            res?.correctChoiceText || q.correctAnswerText || correctChoice?.text || null;

                          return (
                            <div
                              key={q.id}
                              className={`p-4 rounded-card border transition-all ${
                                isCorrect
                                  ? 'bg-emerald-500/5 dark:bg-emerald-950/20 border-emerald-500/30'
                                  : 'bg-rose-500/5 dark:bg-rose-950/20 border-rose-500/30'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2 mb-2">
                                <span className="font-bold text-xs text-slate-900 dark:text-[#F8FAFC]">
                                  {idx + 1}. {q.question}
                                </span>
                                <span
                                  className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-badge shrink-0 flex items-center gap-1 ${
                                    isCorrect
                                      ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                      : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                                  }`}
                                >
                                  {isCorrect ? (
                                    <>
                                      <Check className="w-3 h-3" />
                                      <span>Correct</span>
                                    </>
                                  ) : (
                                    <>
                                      <X className="w-3 h-3" />
                                      <span>Incorrect</span>
                                    </>
                                  )}
                                </span>
                              </div>

                              <div className="space-y-1.5 text-xs font-sans pl-1">
                                <div className="flex items-center gap-2">
                                  <span className="font-mono text-[10px] text-slate-400 font-bold uppercase w-24 shrink-0">
                                    Your Answer:
                                  </span>
                                  <span
                                    className={`font-semibold ${
                                      isCorrect ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300 line-through'
                                    }`}
                                  >
                                    {userAnswerDisplay}
                                  </span>
                                </div>

                                {!isCorrect && correctAnswerDisplay && (
                                  <div className="flex items-center gap-2">
                                    <span className="font-mono text-[10px] text-emerald-600 dark:text-emerald-400 font-bold uppercase w-24 shrink-0">
                                      Correct Solution:
                                    </span>
                                    <span className="font-bold text-emerald-700 dark:text-emerald-300">
                                      {correctAnswerDisplay}
                                    </span>
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                ) : activeExam.questions.length === 0 ? (
                  <div className="py-12 text-center text-xs text-slate-500">
                    No questions have been added to this assessment by the instructor yet.
                  </div>
                ) : !examSession ? (
                  /* ========================================================
                     PRE-EXAMINATION INTEGRITY BRIEFING & SESSION LOCK CHECK
                     ======================================================== */
                  <div className="max-w-xl mx-auto py-4 space-y-5">
                    <div className="p-5 rounded-card bg-[var(--color-muted-surface)] border border-[var(--color-border)] space-y-3">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-icon bg-[#1F5F8B]/12 dark:bg-[#5FA8D3]/15 text-[#1F5F8B] dark:text-[#5FA8D3] flex items-center justify-center shrink-0">
                          <ShieldCheck className="w-5 h-5" />
                        </div>
                        <div>
                          <h3 className="text-base font-bold text-[var(--color-heading)] font-heading">
                            Monitored Examination Guidelines
                          </h3>
                          <p className="text-xs text-[var(--color-text-muted)]">
                            Maritime Competency Integrity &amp; Progress Protection
                          </p>
                        </div>
                      </div>

                      <ul className="space-y-2 text-xs text-[var(--color-text-secondary)] leading-relaxed list-disc pl-5">
                        <li>
                          <strong>Mandatory Fullscreen Examination:</strong> The examination launches in full-screen mode. Exiting fullscreen, switching browser tabs, losing window focus, or using restricted shortcuts is monitored and logged with timestamps.
                        </li>
                        <li>
                          <strong>3-Strike Automatic Void Policy:</strong> The <strong>1st violation</strong> triggers a warning pop-up, the <strong>2nd violation</strong> triggers a final warning pop-up, and the <strong>3rd violation ({activeExam.maxViolations || 3}/{activeExam.maxViolations || 3}) automatically VOIDS the examination</strong> with a score of 0%.
                        </li>
                        <li>
                          <strong>Single-Session Lock &amp; Autosave:</strong> Your answers are saved automatically on the server so accidental browser refreshes do not lose progress. Multiple simultaneous exam tabs are restricted.
                        </li>
                      </ul>
                    </div>

                    {startError && (
                      <div className="p-4 rounded-panel bg-rose-500/12 border border-rose-500/30 text-xs text-rose-700 dark:text-rose-300 space-y-2">
                        <div className="flex items-center gap-2 font-bold">
                          <ShieldAlert className="w-4 h-4 shrink-0" />
                          <span>{concurrentConflict ? 'Simultaneous Session Detected' : 'Unable to Start Exam'}</span>
                        </div>
                        <p>{startError}</p>
                        {concurrentConflict && (
                          <button
                            type="button"
                            disabled={startingSession}
                            onClick={() => void beginMonitoredSession(activeExam, true)}
                            className="px-4 py-2 rounded-button bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs cursor-pointer"
                          >
                            {startingSession ? 'Taking Over Session...' : 'Close Other Tab & Resume Here'}
                          </button>
                        )}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                      <button
                        type="button"
                        onClick={() => void closeExam(true)}
                        className="px-4 py-2 rounded-button border border-[var(--color-border)] text-xs font-semibold text-[var(--color-text-secondary)] hover:bg-[var(--color-hover-bg)] cursor-pointer"
                      >
                        Cancel
                      </button>

                      <button
                        type="button"
                        disabled={startingSession}
                        onClick={() => void beginMonitoredSession(activeExam, false)}
                        className="inline-flex items-center gap-2 px-6 py-2.5 rounded-button bg-[#1F5F8B] hover:bg-[#184C70] dark:bg-[#D8C4A5] dark:text-[#07111C] dark:hover:bg-[#cbb48e] text-white font-bold text-xs shadow-sm cursor-pointer disabled:opacity-50"
                      >
                        <ShieldCheck className="w-4 h-4" />
                        <span>
                          {startingSession
                            ? 'Initializing Monitored Session...'
                            : activeExam.inProgressAttempt
                            ? 'Resume Examination Session'
                            : 'Acknowledge & Begin Examination'}
                        </span>
                      </button>
                    </div>
                  </div>
                ) : showReviewList || viewMode === 'all' ? (
                  /* ========================================================
                     ALL QUESTIONS / REVIEW MODE
                     ======================================================== */
                  <div className="space-y-4">
                    <div className="p-3.5 rounded-panel bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 text-xs text-slate-600 dark:text-[#CBD5E1] flex items-start gap-2">
                      <ShieldAlert className="w-4 h-4 text-[#1F5F8B] shrink-0 mt-0.5" />
                      <span>
                        Review all {activeExam.questions.length} questions before submitting. Answered: <strong>{answeredCount}</strong> of {activeExam.questions.length}.
                      </span>
                    </div>

                    <div className="space-y-4">
                      {activeExam.questions.map((q, idx) => {
                        const isAnswered = Boolean(String(selectedAnswers[q.id] || '').trim());
                        return (
                          <div
                            key={q.id}
                            className={`p-4 rounded-card border transition-all ${
                              isAnswered
                                ? 'bg-slate-50 dark:bg-slate-900/60 border-slate-200/80 dark:border-slate-800'
                                : 'bg-amber-500/5 dark:bg-amber-950/15 border-amber-500/30'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2 mb-3">
                              <p className="text-xs font-bold text-slate-900 dark:text-[#F8FAFC]">
                                {idx + 1}. {q.question}
                              </p>
                              <span
                                className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-badge shrink-0 ${
                                  isAnswered
                                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                    : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                                }`}
                              >
                                {isAnswered ? 'Answered' : 'Pending'}
                              </span>
                            </div>

                            <div className="space-y-2">{renderQuestionAnswerInput(q, true)}</div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  /* ========================================================
                     STEP-BY-STEP QUESTION-BY-QUESTION MODE (DEFAULT)
                     ======================================================== */
                  currentQuestion && (
                    <div className="space-y-5 animate-in fade-in duration-200">
                      {/* Active Question Card */}
                      <div className="p-5 sm:p-6 rounded-card bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-4">
                        <div className="flex items-center justify-between gap-2 border-b border-slate-200/80 dark:border-slate-800 pb-3">
                          <span className="font-mono text-[11px] font-bold text-[#1F5F8B] dark:text-[#5FA8D3] uppercase">
                            Question {currentQuestionIndex + 1} of {totalQuestionsCount}
                          </span>
                          <span className="font-mono text-[11px] px-2 py-0.5 rounded-badge bg-white dark:bg-white/10 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800">
                            {currentQuestion.points || 1} Point
                          </span>
                        </div>

                        <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-[#F8FAFC] leading-relaxed">
                          {currentQuestion.question}
                        </h3>

                        <div className="space-y-2.5 pt-1">{renderQuestionAnswerInput(currentQuestion, false)}</div>
                      </div>

                      {/* Stepper Bottom Controls */}
                      <div className="flex items-center justify-between gap-3 pt-2">
                        <button
                          type="button"
                          disabled={currentQuestionIndex === 0}
                          onClick={() => setCurrentQuestionIndex((prev) => Math.max(0, prev - 1))}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-button border border-slate-300 dark:border-slate-800 text-xs font-bold text-slate-600 dark:text-[#CBD5E1] hover:bg-[#1F5F8B]/10 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                        >
                          <ArrowLeft className="w-3.5 h-3.5" />
                          <span>Previous</span>
                        </button>

                        <span className="text-[11px] font-mono text-slate-500 hidden sm:inline">
                          {String(selectedAnswers[currentQuestion.id] || '').trim()
                            ? 'Answer recorded'
                            : String(currentQuestion.questionType || '').toUpperCase() === 'IDENTIFICATION'
                            ? 'Please type your answer'
                            : 'Please select an option'}
                        </span>

                        {currentQuestionIndex < totalQuestionsCount - 1 ? (
                          <button
                            type="button"
                            onClick={() => setCurrentQuestionIndex((prev) => Math.min(totalQuestionsCount - 1, prev + 1))}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-button bg-[#1F5F8B] hover:bg-[#1F5F8B] text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
                          >
                            <span>Next Question</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setShowReviewList(true)}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-button bg-[#1F5F8B] hover:bg-[#1F5F8B] text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
                          >
                            <ClipboardCheck className="w-3.5 h-3.5" />
                            <span>Review All &amp; Submit</span>
                          </button>
                        )}
                      </div>
                    </div>
                  )
                )}

                {submitError && (
                  <div className="p-3 rounded-panel bg-rose-500/10 border border-rose-500/30 text-xs text-rose-700 dark:text-rose-300">
                    {submitError}
                  </div>
                )}
              </div>

              {/* Modal Footer */}
              <div className="p-4 bg-[var(--color-muted-surface)]/70 border-t border-[var(--color-border)] flex flex-wrap items-center justify-between gap-3 shrink-0">
                {submissionResult ? (
                  <>
                    <button
                      onClick={() => void closeExam(true)}
                      className="px-4 py-2 rounded-button text-[var(--color-text-secondary)] hover:bg-[var(--color-hover-bg)] text-xs font-semibold cursor-pointer"
                    >
                      Close
                    </button>
                    <div className="flex flex-wrap gap-2">
                      <Link
                        href="/grades"
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-button border border-slate-200/80 dark:border-slate-800 text-[#1F5F8B] dark:text-[#5FA8D3] font-bold text-xs hover:bg-[#1F5F8B]/10 transition-colors"
                      >
                        <Award className="w-3.5 h-3.5" />
                        <span>View Recorded Grades</span>
                      </Link>
                      {!submissionResult.passed && (
                        <button
                          onClick={handleStartRetake}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-button bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs shadow-md cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Reattempt Assessment</span>
                        </button>
                      )}
                      <Link
                        href={`/learning?courseId=${activeExam.courseId}`}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-button border border-slate-200/80 dark:border-slate-800 text-[#1F5F8B] dark:text-[#5FA8D3] font-bold text-xs hover:bg-[#1F5F8B]/10 transition-colors"
                      >
                        <BookOpen className="w-3.5 h-3.5" />
                        <span>Continue to Learning</span>
                      </Link>
                      {submissionResult.isPostTest && submissionResult.passed && (
                        activeExam.requiresPractical === false || submissionResult.requiresPractical === false ? (
                          <Link
                            href="/certificates"
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-button bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md"
                          >
                            <Award className="w-3.5 h-3.5" />
                            <span>View Certificate</span>
                          </Link>
                        ) : (
                          <Link
                            href="/schedules"
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-button bg-[#1F5F8B] hover:bg-[#184C70] text-white font-bold text-xs shadow-md"
                          >
                            <Calendar className="w-3.5 h-3.5" />
                            <span>View Training Schedule</span>
                          </Link>
                        )
                      )}
                    </div>
                  </>
                ) : examSession ? (
                  <>
                    <div className="flex items-center gap-3">
                      <span className="text-[11px] font-mono text-slate-500">
                        {allAnswered ? (
                          <span className="text-emerald-600 dark:text-emerald-400 font-bold flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>All {totalQuestionsCount} questions answered</span>
                          </span>
                        ) : (
                          <span>
                            Answered {answeredCount} / {totalQuestionsCount}
                          </span>
                        )}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => void closeExam()}
                        disabled={submitting}
                        className="px-4 py-2 rounded-button text-[var(--color-text-secondary)] hover:bg-[var(--color-hover-bg)] text-xs font-semibold cursor-pointer"
                      >
                        Cancel
                      </button>

                      {confirmOpen ? (
                        <button
                          onClick={handleSubmitExam}
                          disabled={submitting}
                          className="inline-flex items-center gap-1.5 px-5 py-2 rounded-button bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs shadow-md disabled:opacity-50 cursor-pointer animate-pulse"
                        >
                          <GraduationCap className="w-3.5 h-3.5" />
                          <span>{submitting ? 'Submitting & Grading...' : 'Confirm — Submit Assessment'}</span>
                        </button>
                      ) : (
                        <button
                          onClick={() => setConfirmOpen(true)}
                          disabled={!allAnswered || submitting}
                          className="px-5 py-2 rounded-button bg-[#1F5F8B] hover:bg-[#184C70] text-white font-bold text-xs shadow-sm disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed transition-all"
                        >
                          Submit for Evaluation
                        </button>
                      )}
                    </div>
                  </>
                ) : null}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
