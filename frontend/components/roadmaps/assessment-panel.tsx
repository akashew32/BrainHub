"use client";

import { useCallback, useEffect, useRef, useState, type MouseEvent } from "react";
import { CheckCircle2, CircleAlert, Play, RotateCcw } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import {
  studyFocusCovers,
  isStudySubject,
  studyFocusMetadataKey,
  studyFocusTopics,
  studyTopicKey,
  validOptionalStudyFocus,
} from "@/lib/study-focus";
import type {
  AssessmentResult,
  AssessmentSession,
  HintReveal,
  MathQuestion,
  ReviewFilters,
} from "@/lib/curriculum";
import { MathText } from "@/components/roadmaps/math-text";
import { MathAnswerPreview } from "@/components/roadmaps/math-answer-preview";
import { StructuredMathAnswerEditor } from "@/components/roadmaps/structured-math-answer-editor";
import { DiagnosticFeedback } from "@/components/roadmaps/diagnostic-feedback";
import { StudyFeedback } from "@/components/roadmaps/study-feedback";
import { StudyFocusLabel } from "@/components/roadmaps/study-focus-label";
import {
  mergeRecordings,
  normalizeRecording,
  recordedSeconds,
  type TimeRecording,
} from "@/lib/recorded-time";
import { useRecordedTime } from "@/lib/use-recorded-time";
import { ProofBuilder, parseProofOrder } from "@/components/roadmaps/proof-builder";
import { QuestionHints } from "@/components/roadmaps/question-hints";
import { useRoadmapProgress } from "@/components/roadmaps/roadmap-progress-provider";
import {
  ASSESSMENT_MODE_CONFIG,
  assessmentTitle,
  isAssessmentMode,
  validAssessmentScope,
  type AssessmentMode,
} from "@/lib/assessment-modes";
import {
  clearStartIntent,
  readStartIntent,
  storeStartIntent,
  UUID_PATTERN,
  validAssessmentResult,
  validStudyPlan,
  type StartIntent,
} from "@/lib/assessment-recovery";

import {
  readReviewStartIntent,
  reviewFilterKey,
  reviewFilterLabel,
  validReviewSelection,
} from "@/lib/review-selection";

type Mode = AssessmentMode;
export type AssessmentPhase = "recovering" | "idle" | "active" | "closed" | "completed";
type AnswerMap = Record<string, string>;
type AssessmentProps = {
  roadmapSlug: string;
  topicSlug?: string;
  stageIndex?: number;
  mode?: Mode;
  onCompleted?: (result: AssessmentResult) => void;
  reviewAvailable?: boolean;
  reviewFilters?: ReviewFilters;
  examAvailable?: boolean;
  selectedSession?: AssessmentSession;
  selectedReceivedAt?: number;
  selectedSessionFresh?: boolean;
  budgetMinutes?: number;
  studyTopics?: readonly string[];
  onSessionPhaseChange?: (phase: AssessmentPhase) => void;
};
type SavedDraft = {
  version: 2;
  sessionId: string;
  roadmapSlug: string;
  topicSlug: string | null;
  stageIndex: number;
  mode: Mode;
  answers: AnswerMap;
  startedAt: number;
  revision: number;
  session: AssessmentSession;
  time_recording?: TimeRecording | null;
};
const draftPriority = (draft: SavedDraft) =>
  draft.session.result ? 2 : draft.session.state === "expired" ? 1 : 0;
function protectsSavedDraft(previous: SavedDraft | null, next: SavedDraft) {
  return (
    previous !== null &&
    previous.sessionId === next.sessionId &&
    (!matchingDraft(previous, next.session) ||
      previous.revision > next.revision ||
      draftPriority(previous) > draftPriority(next))
  );
}

const MAX_TIME_SECONDS = 7200;
const MAX_REVISION = 2_147_483_647;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function studyReasonsMatch(questions: unknown[], plan: unknown) {
  if (!questions.length) return true;
  if (!isRecord(plan) || !isRecord(plan.reason_counts)) return false;
  const counts = { due: 0, weak: 0, next: 0 };
  let seconds = 0;
  for (const question of questions) {
    if (!isRecord(question) || !isRecord(question.selection_reason)) return false;
    const reason = question.selection_reason;
    if (reason.code !== "due" && reason.code !== "weak" && reason.code !== "next") return false;
    counts[reason.code] += 1;
    if (typeof reason.estimated_seconds !== "number") return false;
    seconds += reason.estimated_seconds;
  }
  return (
    counts.due === plan.reason_counts.due &&
    counts.weak === plan.reason_counts.weak &&
    counts.next === plan.reason_counts.next &&
    seconds === plan.estimated_seconds
  );
}

export function publicSession(value: unknown): value is AssessmentSession {
  if (!isRecord(value)) return false;
  const result = validAssessmentResult(value.result, String(value.id), String(value.mode))
    ? value.result
    : null;
  const validResult = result !== null;
  const questionIds = Array.isArray(value.questions)
    ? new Set(value.questions.map((question) => (isRecord(question) ? question.id : null)))
    : new Set();
  return (
    typeof value.id === "string" &&
    typeof value.roadmap_slug === "string" &&
    (value.mode !== "study" ||
      // Legacy explicitly selected resources may outlive an archived subject.
      // Current registry membership must not block their frozen feedback.
      (isRecord(value.study_plan) &&
        (value.study_plan.focus === undefined || value.study_plan.focus === null) &&
        value.roadmap_slug.length <= 160 &&
        /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value.roadmap_slug) &&
        !Object.prototype.hasOwnProperty.call(Object.prototype, value.roadmap_slug)) ||
      isStudySubject(value.roadmap_slug)) &&
    validAssessmentScope(value) &&
    isAssessmentMode(value.mode) &&
    (value.topic_slug === null || typeof value.topic_slug === "string") &&
    typeof value.expires_at === "string" &&
    Number.isFinite(Date.parse(value.expires_at)) &&
    typeof value.pass_score === "number" &&
    Array.isArray(value.questions) &&
    (value.questions.length > 0 || (value.state === "completed" && validResult)) &&
    value.questions.length <= 60 &&
    (value.result === undefined || value.result === null || validResult) &&
    (!validResult ||
      value.questions.length === 0 ||
      (result.total === value.questions.length &&
        result.feedback.every((item) => questionIds.has(item.question_id)))) &&
    (value.state === undefined ||
      (typeof value.state === "string" && ["active", "expired", "completed"].includes(value.state))) &&
    (value.state !== "completed" || validResult) &&
    (value.state === undefined || value.state === "completed" || !value.result) &&
    (value.request_id === undefined ||
      value.request_id === null ||
      (typeof value.request_id === "string" && UUID_PATTERN.test(value.request_id))) &&
    (value.server_now === undefined ||
      (typeof value.server_now === "string" && Number.isFinite(Date.parse(value.server_now)))) &&
    (value.expires_in_seconds === undefined ||
      (typeof value.expires_in_seconds === "number" &&
        Number.isFinite(value.expires_in_seconds) &&
        value.expires_in_seconds >= 0)) &&
    (value.questions_available === undefined || typeof value.questions_available === "boolean") &&
    (value.review_selection === undefined ||
      (value.mode === "review" &&
        validReviewSelection(value.review_selection, value.questions.length || result?.total))) &&
    (value.mode !== "study" ||
      (validStudyPlan(value.study_plan, value.questions.length || undefined, value.roadmap_slug) &&
        studyFocusCovers(
          (value.study_plan as { focus?: unknown }).focus,
          value.questions.map((question) => (isRecord(question) ? question.topic_slug : null)),
          value.roadmap_slug,
        ) &&
        (!validResult ||
          studyFocusMetadataKey(result.study_summary?.focus) ===
            studyFocusMetadataKey((value.study_plan as AssessmentSession["study_plan"])?.focus)) &&
        value.questions.length <= 20 &&
        studyReasonsMatch(value.questions, value.study_plan))) &&
    (value.draft === undefined ||
      (isRecord(value.draft) &&
        (value.draft.revision === undefined ||
          (Number.isInteger(value.draft.revision) &&
            (value.draft.revision as number) >= 0 &&
            (value.draft.revision as number) <= MAX_REVISION)) &&
        (value.draft.time_spent_seconds === undefined ||
          (Number.isInteger(value.draft.time_spent_seconds) &&
            (value.draft.time_spent_seconds as number) >= 0 &&
            (value.draft.time_spent_seconds as number) <= MAX_TIME_SECONDS)) &&
        (value.draft.answers === undefined ||
          (Array.isArray(value.draft.answers) &&
            value.draft.answers.length <= 60 &&
            new Set(value.draft.answers.map((item) => (isRecord(item) ? item.question_id : null))).size ===
              value.draft.answers.length &&
            value.draft.answers.every(
              (item) =>
                isRecord(item) &&
                typeof item.question_id === "string" &&
                "answer" in item &&
                (questionIds.size === 0 || questionIds.has(item.question_id)),
            ))))) &&
    (value.hint_usage === undefined ||
      value.hint_usage === null ||
      (isRecord(value.hint_usage) &&
        Object.values(value.hint_usage).every(
          (count) => typeof count === "number" && Number.isInteger(count) && count >= 0 && count <= 64,
        ))) &&
    new Set(value.questions.map((question) => (isRecord(question) ? question.id : null))).size ===
      value.questions.length &&
    value.questions.every(
      (question) =>
        isRecord(question) &&
        typeof question.id === "string" &&
        typeof question.prompt === "string" &&
        typeof question.kind === "string" &&
        ["number", "vector", "matrix", "choice", "proof"].includes(question.kind) &&
        typeof question.concept === "string" &&
        typeof question.difficulty === "string" &&
        (question.math_input_version === undefined || question.math_input_version === 1) &&
        (question.answer_format === undefined ||
          ["integer", "number", "vector", "matrix", "choice", "proof"].includes(
            typeof question.answer_format === "string" ? question.answer_format : "invalid",
          )) &&
        (question.tolerance === undefined ||
          (typeof question.tolerance === "number" &&
            Number.isFinite(question.tolerance) &&
            question.tolerance >= 0)) &&
        (question.numeric_tolerance === undefined ||
          (isRecord(question.numeric_tolerance) &&
            typeof question.numeric_tolerance.absolute === "number" &&
            Number.isFinite(question.numeric_tolerance.absolute) &&
            question.numeric_tolerance.absolute >= 0 &&
            typeof question.numeric_tolerance.relative === "number" &&
            Number.isFinite(question.numeric_tolerance.relative) &&
            question.numeric_tolerance.relative >= 0)) &&
        Array.isArray(question.hints) &&
        question.hints.every((hint) => typeof hint === "string") &&
        (question.hint_count === undefined ||
          (typeof question.hint_count === "number" &&
            Number.isInteger(question.hint_count) &&
            question.hint_count >= question.hints.length &&
            question.hint_count <= 64)) &&
        (question.selection_reason === undefined ||
          (isRecord(question.selection_reason) &&
            typeof question.selection_reason.code === "string" &&
            ["due", "weak", "next"].includes(question.selection_reason.code) &&
            typeof question.selection_reason.text === "string" &&
            Number.isInteger(question.selection_reason.estimated_seconds) &&
            (question.selection_reason.estimated_seconds as number) > 0 &&
            (question.selection_reason.estimated_seconds as number) <= 7200)) &&
        (value.mode !== "study" || question.selection_reason !== undefined) &&
        (question.choices === undefined ||
          (Array.isArray(question.choices) &&
            question.choices.every((choice) => typeof choice === "string"))) &&
        (!["choice", "proof"].includes(question.kind as string) ||
          (Array.isArray(question.choices) &&
            question.choices.length >= 2 &&
            question.choices.every((choice) => typeof choice === "string" && choice.trim().length > 0) &&
            new Set(question.choices).size === question.choices.length)),
    )
  );
}

function safeAnswers(value: unknown, current: AssessmentSession): AnswerMap {
  if (!isRecord(value)) return {};
  const allowed = new Set(current.questions.map((question) => question.id));
  return Object.fromEntries(
    Object.entries(value).filter(
      ([id, answer]) => allowed.has(id) && typeof answer === "string" && answer.length <= 4000,
    ),
  ) as AnswerMap;
}

function readDraft(key: string): SavedDraft | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const value: unknown = JSON.parse(raw);
    // Older snapshots dropped scope while retaining the explicit null stage.
    // That combination is unambiguous only for roadmap-wide review/study.
    const savedSession =
      isRecord(value) &&
      isRecord(value.session) &&
      value.session.scope === undefined &&
      value.session.stage_index === null &&
      (value.session.mode === "review" || value.session.mode === "study")
        ? { ...value.session, scope: "roadmap" }
        : isRecord(value)
          ? value.session
          : undefined;
    if (
      !isRecord(value) ||
      value.version !== 2 ||
      typeof value.sessionId !== "string" ||
      typeof value.roadmapSlug !== "string" ||
      (value.topicSlug !== null && typeof value.topicSlug !== "string") ||
      !isAssessmentMode(value.mode) ||
      !Number.isInteger(value.stageIndex) ||
      typeof value.startedAt !== "number" ||
      !Number.isFinite(value.startedAt) ||
      typeof value.revision !== "number" ||
      !Number.isInteger(value.revision) ||
      value.revision < 0 ||
      value.revision > MAX_REVISION ||
      !publicSession(savedSession) ||
      savedSession.id !== value.sessionId
    ) {
      return null;
    }
    return {
      ...value,
      session: savedSession,
      answers: safeAnswers(value.answers, savedSession),
      time_recording: normalizeRecording(value.time_recording),
    } as SavedDraft;
  } catch {
    return null;
  }
}

function sessionSnapshot(current: AssessmentSession): AssessmentSession {
  return {
    id: current.id,
    mode: current.mode,
    roadmap_slug: current.roadmap_slug,
    topic_slug: current.topic_slug,
    scope: current.scope,
    stage_index: current.stage_index,
    expires_at: current.expires_at,
    pass_score: current.pass_score,
    hint_usage: current.hint_usage ?? null,
    request_id: current.request_id,
    state: current.state,
    server_now: current.server_now,
    expires_in_seconds: current.expires_in_seconds,
    questions_available: current.questions_available,
    study_plan: current.study_plan,
    review_selection: current.review_selection,
    ...(current.result ? { result: current.result } : {}),
    questions: current.questions.map((question) => ({
      id: question.id,
      kind: question.kind,
      prompt: question.prompt,
      choices: question.choices,
      hints: question.hints,
      hint_count: question.hint_count,
      concept: question.concept,
      difficulty: question.difficulty,
      topic_slug: question.topic_slug,
      lesson_title: question.lesson_title,
      math_input_version: question.math_input_version,
      answer_format: question.answer_format,
      tolerance: question.tolerance,
      numeric_tolerance: question.numeric_tolerance,
      selection_reason: question.selection_reason,
    })),
  };
}

function matchingDraft(draft: SavedDraft | null, current: AssessmentSession): draft is SavedDraft {
  return Boolean(
    draft &&
    draft.sessionId === current.id &&
    draft.roadmapSlug === current.roadmap_slug &&
    draft.mode === current.mode &&
    draft.topicSlug === current.topic_slug &&
    draft.stageIndex === (current.stage_index ?? 0) &&
    draft.session.roadmap_slug === current.roadmap_slug &&
    draft.session.mode === current.mode &&
    draft.session.topic_slug === current.topic_slug &&
    (draft.session.stage_index ?? 0) === (current.stage_index ?? 0) &&
    // Frozen study scope and budget must agree even for a matching resource ID.
    (draft.session.mode !== "study" ||
      (studyTopicKey(studyFocusTopics(draft.session.study_plan?.focus)) ===
        studyTopicKey(studyFocusTopics(current.study_plan?.focus)) &&
        draft.session.study_plan?.budget_minutes === current.study_plan?.budget_minutes)),
  );
}

/** Read only an explicitly requested cached resource; never discover a different attempt. */
export function cachedSelectedAssessment(sessionId: string): AssessmentSession | null {
  const matches: SavedDraft[] = [];
  try {
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index);
      if (!key?.startsWith("brainhub:assessment:v2:")) continue;
      const draft = readDraft(key);
      if (draft && draft.sessionId === sessionId && matchingDraft(draft, draft.session)) matches.push(draft);
    }
  } catch {
    return null;
  }
  matches.sort((left, right) => right.revision - left.revision);
  const closed =
    matches.find((draft) => draft.session.result) ??
    matches.find((draft) => draft.session.state === "expired");
  const selected = closed ?? matches[0];
  return selected
    ? {
        ...selected.session,
        draft: {
          answers: Object.entries(selected.answers).map(([question_id, answer]) => ({ question_id, answer })),
          revision: selected.revision,
          time_spent_seconds: elapsedSeconds(selected.startedAt),
          time_recording: mergeRecordings(selected.time_recording, selected.session.draft?.time_recording),
        },
      }
    : null;
}

function elapsedSeconds(origin: number) {
  return Math.min(MAX_TIME_SECONDS, Math.max(0, Math.floor((Date.now() - origin) / 1000)));
}

function answerHelp(question: MathQuestion) {
  if (question.kind === "vector")
    return 'Enter [1/2, sqrt(2)] or 1/2, sqrt(2). Entries may be fractions or expressions; quoted entries such as ["1/2", 3] also work.';
  if (question.kind === "matrix")
    return "Enter rows as [[1, 2], [3, 4]] or 1,2;3,4. Each entry accepts fractions, sqrt(...), pi, and powers.";
  if (question.kind === "proof")
    return "Put the numbered steps in logical order, for example [3, 1, 2]. Use each step once.";
  if (question.answer_format === "integer")
    return "Enter an exact whole-number answer. Arithmetic expressions such as 2^5 or 12/3 are accepted; the result must be an integer.";
  const precision = question.numeric_tolerance
    ? "The absolute tolerance is " +
      question.numeric_tolerance.absolute +
      " and relative tolerance is " +
      question.numeric_tolerance.relative +
      "."
    : question.tolerance === undefined
      ? "Decimal answers are accepted within the stated precision."
      : "The comparison tolerance is " + question.tolerance + ".";
  return (
    "Enter a number or expression such as 3/4, sqrt(2), pi/3, or 2^5. Use * for multiplication. " + precision
  );
}

function questionAnswered(question: MathQuestion, value: string | undefined) {
  if (!value?.trim()) return false;
  if (question.kind !== "proof") return true;
  const parsed = parseProofOrder(value, question.choices?.length ?? 0);
  return parsed.issue === null && parsed.order.length === question.choices?.length;
}

function resultMessage(result: AssessmentResult, mode: Mode) {
  if (!ASSESSMENT_MODE_CONFIG[mode].showsPassThreshold)
    return (
      ASSESSMENT_MODE_CONFIG[mode].completionTitle +
      ". Use the worked feedback to choose your next practice set."
    );
  if (!result.passed)
    return "Review the worked feedback, then try a new session. Your mistakes are saved for targeted practice.";
  if (mode !== "practice") return "Assessment passed. Your responses have been saved.";
  if (result.independent_passed === true) return "Independent practice passed. Your progress has been saved.";
  if (result.assistance === "assisted")
    return "Practice passed with hints. Try another session without hints to strengthen independent work.";
  return "Practice passed. Your progress has been saved.";
}

function answerAssistance(item: AssessmentResult["feedback"][number]) {
  if (item.assistance === "independent" && item.hints_used === 0) return "Independent answer · No hints used";
  if (item.assistance === "assisted" || (typeof item.hints_used === "number" && item.hints_used > 0))
    return (
      "Assisted answer" +
      (typeof item.hints_used === "number"
        ? " · " + item.hints_used + (item.hints_used === 1 ? " hint used" : " hints used")
        : "")
    );
  return "Hint usage untracked";
}

export function AssessmentPanel({
  roadmapSlug,
  topicSlug,
  stageIndex = 0,
  mode = "practice",
  onCompleted,
  reviewAvailable = true,
  reviewFilters,
  examAvailable = false,
  selectedSession,
  selectedReceivedAt,
  selectedSessionFresh = true,
  budgetMinutes,
  studyTopics,
  onSessionPhaseChange,
}: AssessmentProps) {
  const scopedTopic = mode === "practice" ? topicSlug : undefined;
  const studyScopeKey = studyTopicKey(
    mode === "study"
      ? selectedSession
        ? studyFocusTopics(selectedSession.study_plan?.focus)
        : studyTopics
      : [],
  );
  const legacyDraftKey =
    "brainhub:assessment:v2:" + roadmapSlug + ":" + mode + ":" + (scopedTopic ?? "stage-" + stageIndex);
  const focusedDraftKey =
    legacyDraftKey +
    (mode === "study" && studyScopeKey !== "[]"
      ? ":focus-" +
        encodeURIComponent(studyScopeKey) +
        ":budget-" +
        String(
          selectedSession
            ? (selectedSession.study_plan?.budget_minutes ?? "default")
            : (budgetMinutes ?? "default"),
        )
      : "");
  const draftKey = selectedSession ? focusedDraftKey + ":session-" + selectedSession.id : focusedDraftKey;
  return (
    <AssessmentWorkspace
      key={draftKey}
      draftKey={draftKey}
      roadmapSlug={roadmapSlug}
      topicSlug={scopedTopic}
      stageIndex={stageIndex}
      mode={mode}
      onCompleted={onCompleted}
      reviewAvailable={reviewAvailable}
      reviewFilters={reviewFilters}
      examAvailable={examAvailable}
      selectedSession={selectedSession}
      selectedReceivedAt={selectedReceivedAt}
      selectedSessionFresh={selectedSessionFresh}
      legacyDraftKey={focusedDraftKey}
      budgetMinutes={budgetMinutes}
      studyScopeKey={studyScopeKey}
      onSessionPhaseChange={onSessionPhaseChange}
    />
  );
}

function AssessmentWorkspace({
  roadmapSlug,
  topicSlug,
  stageIndex,
  mode,
  draftKey,
  onCompleted,
  reviewAvailable,
  reviewFilters,
  examAvailable,
  selectedSession,
  selectedReceivedAt,
  selectedSessionFresh,
  legacyDraftKey,
  budgetMinutes,
  studyScopeKey,
  onSessionPhaseChange,
}: Required<Pick<AssessmentProps, "roadmapSlug" | "stageIndex" | "mode">> & {
  topicSlug?: string;
  draftKey: string;
  onCompleted?: (result: AssessmentResult) => void;
  reviewAvailable: boolean;
  reviewFilters?: ReviewFilters;
  examAvailable: boolean;
  selectedSession?: AssessmentSession;
  selectedReceivedAt?: number;
  selectedSessionFresh: boolean;
  legacyDraftKey: string;
  budgetMinutes?: number;
  studyScopeKey: string;
  onSessionPhaseChange?: (phase: AssessmentPhase) => void;
}) {
  const { acceptProgress } = useRoadmapProgress();
  const modeConfig = ASSESSMENT_MODE_CONFIG[mode];
  const [session, setSession] = useState<AssessmentSession | null>(null);
  const [answers, setAnswers] = useState<AnswerMap>({});
  const [result, setResult] = useState<AssessmentResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recovering, setRecovering] = useState(true);
  const [expired, setExpired] = useState(false);
  const [savedSessionId, setSavedSessionId] = useState<string | null>(null);
  const [needsResume, setNeedsResume] = useState(false);
  const [draftStatus, setDraftStatus] = useState("Answers are saved on this device while you work.");
  const [saveAttempt, setSaveAttempt] = useState(0);
  const [hintPending, setHintPending] = useState(false);
  const [pendingStart, setPendingStart] = useState<StartIntent | null>(null);
  const [intentDurable, setIntentDurable] = useState(true);
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null);
  const [expiryConfirmed, setExpiryConfirmed] = useState(false);
  const mounted = useRef(true);
  const startedAt = useRef(0);
  const submitting = useRef(false);
  const currentSession = useRef<AssessmentSession | null>(null);
  const currentAnswers = useRef<AnswerMap>({});
  const pendingHints = useRef(new Set<string>());
  const cached = useRef<SavedDraft | null>(null);
  const revision = useRef(0);
  const savedRevision = useRef(0);
  const finished = useRef(false);
  const pendingStartRef = useRef<StartIntent | null>(null);
  const confirmedStarts = useRef(new Set<string>());
  const deadline = useRef<{ id: string; at: number } | null>(null);
  const intentScope = draftKey + (mode === "study" ? ":budget-" + String(budgetMinutes ?? "default") : "");
  const intentKey = intentScope.replace("brainhub:assessment:v2:", "brainhub:assessment-start:v1:");
  const notifiedResults = useRef(new Set<string>());
  const completedCallback = useRef(onCompleted);
  const phaseCallback = useRef(onSessionPhaseChange);
  const checkpointRef = useRef<(persistOnly?: boolean) => void>(() => {});
  const assessmentHeading = useRef<HTMLHeadingElement>(null);
  const resultsHeading = useRef<HTMLHeadingElement>(null);
  const focusRequest = useRef<{
    origin: HTMLButtonElement;
    destination: "questions" | "results" | null;
    moved: boolean;
  } | null>(null);
  const {
    snapshot: snapshotTime,
    restore: restoreTime,
    stop: stopTime,
    resume: resumeTime,
    merge: mergeTime,
  } = useRecordedTime(useCallback((persistOnly?: boolean) => checkpointRef.current(persistOnly), []));

  useEffect(() => {
    completedCallback.current = onCompleted;
  }, [onCompleted]);
  useEffect(() => {
    phaseCallback.current = onSessionPhaseChange;
  }, [onSessionPhaseChange]);
  const phase: AssessmentPhase =
    recovering || busy
      ? "recovering"
      : result
        ? "completed"
        : expired
          ? "closed"
          : session
            ? "active"
            : "idle";
  useEffect(() => {
    phaseCallback.current?.(phase);
  }, [phase]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      focusRequest.current = null;
    };
  }, []);

  useEffect(() => {
    const respectMovedFocus = (event: FocusEvent) => {
      const request = focusRequest.current;
      if (request && event.target !== request.origin && event.target !== document.body) request.moved = true;
    };
    document.addEventListener("focusin", respectMovedFocus);
    return () => document.removeEventListener("focusin", respectMovedFocus);
  }, []);

  useEffect(() => {
    const request = focusRequest.current;
    if (busy || recovering || !request?.destination) return;
    focusRequest.current = null;
    if (
      request.moved ||
      (document.activeElement !== request.origin && document.activeElement !== document.body)
    )
      return;
    if (request.destination === "results" && result) resultsHeading.current?.focus();
    else if (session && !expired && !result) {
      const next =
        session.questions.find(
          (question) => !questionAnswered(question, currentAnswers.current[question.id]),
        ) ?? session.questions[0];
      if (next) document.getElementById("question-" + next.id)?.focus();
    } else assessmentHeading.current?.focus();
  }, [busy, recovering, session, result, expired]);

  function prepareFocus(event?: MouseEvent<HTMLButtonElement>) {
    const origin = event?.currentTarget;
    // A passive recovery never requests focus. Keyboard activation supplies a
    // focused trigger; a later focus movement cancels the request permanently.
    const request =
      origin && document.activeElement === origin
        ? { origin, destination: null as "questions" | "results" | null, moved: false }
        : null;
    focusRequest.current = request;
    return request;
  }

  const matchesScope = useCallback(
    (candidate: AssessmentSession) =>
      candidate.roadmap_slug === roadmapSlug &&
      candidate.mode === mode &&
      candidate.topic_slug === (topicSlug ?? null) &&
      (candidate.stage_index ?? 0) === stageIndex &&
      (mode !== "study" ||
        (studyTopicKey(studyFocusTopics(candidate.study_plan?.focus)) === studyScopeKey &&
          (selectedSession ||
            budgetMinutes === undefined ||
            candidate.study_plan?.budget_minutes === budgetMinutes))) &&
      (!selectedSession || candidate.id === selectedSession.id),
    [mode, roadmapSlug, topicSlug, stageIndex, selectedSession, studyScopeKey, budgetMinutes],
  );

  const synchronizeExpiry = useCallback((candidate: AssessmentSession, fresh: boolean) => {
    deadline.current = null;
    if (candidate.state === "completed") {
      setRemainingSeconds(null);
      setExpiryConfirmed(true);
      setExpired(false);
      return;
    }
    if (candidate.state === "expired") {
      setRemainingSeconds(0);
      setExpiryConfirmed(true);
      setExpired(true);
      return;
    }
    let seconds: number | null = null;
    if (fresh) {
      if (typeof candidate.expires_in_seconds === "number") seconds = candidate.expires_in_seconds;
      else if (candidate.server_now)
        seconds = Math.max(0, (Date.parse(candidate.expires_at) - Date.parse(candidate.server_now)) / 1000);
      else seconds = Math.max(0, (Date.parse(candidate.expires_at) - Date.now()) / 1000);
    }
    setExpiryConfirmed(fresh);
    setRemainingSeconds(seconds === null ? null : Math.ceil(seconds));
    setExpired(seconds !== null && seconds <= 0);
    if (seconds !== null) deadline.current = { id: candidate.id, at: performance.now() + seconds * 1000 };
  }, []);

  const remember = useCallback(
    (activeSession: AssessmentSession, values: AnswerMap, currentRevision: number) => {
      const next: SavedDraft = {
        version: 2,
        sessionId: activeSession.id,
        roadmapSlug,
        topicSlug: topicSlug ?? null,
        stageIndex,
        mode,
        answers: values,
        startedAt: startedAt.current,
        revision: currentRevision,
        session: sessionSnapshot(activeSession),
        time_recording: snapshotTime(),
      };
      cached.current = next;
      try {
        const previous = readDraft(draftKey);
        if (protectsSavedDraft(previous, next))
          throw new Error("A newer or closed device draft is preserved.");
        const existingMirror = selectedSession ? readDraft(legacyDraftKey) : null;
        if (protectsSavedDraft(existingMirror, next))
          throw new Error("A newer or closed shared resource draft is preserved.");
        if (previous && previous.sessionId !== activeSession.id) {
          const archiveKey = draftKey + ":session-" + previous.sessionId;
          const archived = readDraft(archiveKey);
          if (archived && !matchingDraft(archived, previous.session))
            throw new Error("The previous saved resource cannot be safely archived.");
          const preserved = [previous, ...(archived ? [archived] : [])].sort(
            (a, b) => draftPriority(b) - draftPriority(a) || b.revision - a.revision,
          )[0];
          const archive = {
            ...preserved,
            time_recording: mergeRecordings(previous.time_recording, archived?.time_recording),
          };
          // A failed archive must leave the old shared-key draft intact.
          if (JSON.stringify(archived) !== JSON.stringify(archive))
            localStorage.setItem(archiveKey, JSON.stringify(archive));
        }
        if (!selectedSession && mode === "study" && studyScopeKey !== "[]") {
          const assignedKey = draftKey.replace(
            /:budget-(?:default|[0-9]+)$/,
            ":budget-" + String(activeSession.study_plan?.budget_minutes),
          );
          const resourceKey = assignedKey + ":session-" + activeSession.id;
          if (protectsSavedDraft(readDraft(resourceKey), next))
            throw new Error("A newer or closed resource draft is preserved.");
          localStorage.setItem(resourceKey, JSON.stringify(next));
        }
        localStorage.setItem(draftKey, JSON.stringify(next));
        if (selectedSession) {
          if (localStorage.getItem(legacyDraftKey) === null || existingMirror?.sessionId === activeSession.id)
            localStorage.setItem(legacyDraftKey, JSON.stringify(next));
        }
        return true;
      } catch {
        return false;
      }
    },
    [
      draftKey,
      mode,
      roadmapSlug,
      stageIndex,
      topicSlug,
      selectedSession,
      legacyDraftKey,
      snapshotTime,
      studyScopeKey,
    ],
  );

  useEffect(() => {
    checkpointRef.current = (persistOnly) => {
      const active = currentSession.current;
      if (!active || finished.current || submitting.current) return;
      const recording = snapshotTime();
      if (
        recording === null ||
        JSON.stringify(recording) === JSON.stringify(cached.current?.time_recording ?? null)
      )
        return;
      revision.current = Math.min(MAX_REVISION, revision.current + 1);
      remember(active, currentAnswers.current, revision.current);
      if (mounted.current && !persistOnly) setSaveAttempt((attempt) => attempt + 1);
    };
  }, [remember, snapshotTime]);

  const markHintPending = useCallback((questionId: string, pending: boolean) => {
    if (pending) pendingHints.current.add(questionId);
    else pendingHints.current.delete(questionId);
    if (mounted.current) setHintPending(pendingHints.current.size > 0);
  }, []);

  const closeCurrentAssessment = useCallback(
    (message: string) => {
      stopTime();
      deadline.current = null;
      setExpired(true);
      setRemainingSeconds(0);
      setExpiryConfirmed(true);
      setNeedsResume(false);
      setError(message);
      const active = currentSession.current;
      if (active) {
        const closed: AssessmentSession = { ...active, state: "expired", expires_in_seconds: 0 };
        currentSession.current = closed;
        setSession(closed);
        remember(closed, currentAnswers.current, revision.current);
      }
    },
    [remember, stopTime],
  );

  const acceptHints = useCallback(
    (sessionId: string, response: HintReveal) => {
      if (!ASSESSMENT_MODE_CONFIG[mode].supportsHints) return;
      const active = currentSession.current;
      if (!mounted.current || finished.current || active?.id !== sessionId || active.hint_usage == null)
        return;
      const hintUsage = { ...active.hint_usage };
      for (const [id, count] of Object.entries(response.hint_usage))
        hintUsage[id] = Math.max(hintUsage[id] ?? 0, count);
      const next: AssessmentSession = {
        ...active,
        hint_usage: hintUsage,
        questions: active.questions.map((question) =>
          question.id === response.question_id &&
          response.hints_used >= (active.hint_usage?.[question.id] ?? 0)
            ? { ...question, hints: response.hints, hint_count: response.hint_count }
            : question,
        ),
      };
      currentSession.current = next;
      setSession(next);
      remember(next, currentAnswers.current, revision.current);
    },
    [remember, mode],
  );

  const clearMatchingDraft = useCallback(
    (sessionId: string) => {
      try {
        const stored = readDraft(draftKey);
        if (stored?.sessionId === sessionId) localStorage.removeItem(draftKey);
        if (selectedSession && readDraft(legacyDraftKey)?.sessionId === sessionId)
          localStorage.removeItem(legacyDraftKey);
      } catch {
        // A confirmed server result remains recoverable if local removal fails.
      }
      if (cached.current?.sessionId === sessionId) cached.current = null;
      setSavedSessionId(null);
    },
    [draftKey, selectedSession, legacyDraftKey],
  );

  const showResult = useCallback(
    (next: AssessmentResult, sessionId: string) => {
      if (
        (mode === "diagnostic" || mode === "study") &&
        (!validAssessmentResult(next, sessionId, mode) ||
          (mode === "study" &&
            (!validOptionalStudyFocus(next.study_summary?.focus, roadmapSlug) ||
              studyTopicKey(studyFocusTopics(next.study_summary?.focus)) !== studyScopeKey ||
              studyFocusMetadataKey(next.study_summary?.focus) !==
                studyFocusMetadataKey(currentSession.current?.study_plan?.focus))))
      )
        throw new Error(`The ${mode} result could not be verified. Your answers have been preserved.`);
      stopTime();
      finished.current = true;
      deadline.current = null;
      setRemainingSeconds(null);
      setResult(next);
      setExpired(false);
      setNeedsResume(false);
      setError(null);
      clearMatchingDraft(sessionId);
      if (next.progress && ASSESSMENT_MODE_CONFIG[mode].earnsTopicMastery) acceptProgress(next.progress);
      if (!notifiedResults.current.has(sessionId)) {
        notifiedResults.current.add(sessionId);
        completedCallback.current?.(next);
      }
    },
    [acceptProgress, clearMatchingDraft, mode, stopTime, roadmapSlug, studyScopeKey],
  );

  const restore = useCallback(
    (restored: AssessmentSession, local: SavedDraft | null, receivedAt = performance.now()) => {
      if (!publicSession(restored) || !matchesScope(restored)) {
        throw new Error("The saved assessment belongs to a different lesson or assessment mode.");
      }
      currentSession.current = restored;
      setSession(restored);
      setSavedSessionId(restored.id);
      restoreTime(
        restored.id,
        [restored.draft?.time_recording, local?.sessionId === restored.id ? local.time_recording : null],
        restored.server_now,
        receivedAt,
        !restored.result &&
          restored.state !== "expired" &&
          (restored.expires_in_seconds === undefined || restored.expires_in_seconds > 0),
        restored.expires_at,
      );
      if (restored.result) {
        const stored = remember(restored, {}, restored.draft?.revision ?? 0);
        showResult(restored.result, restored.id);
        return stored;
      }
      const serverRevision = restored.draft?.revision ?? 0;
      const applicableLocal = local?.sessionId === restored.id && matchesScope(local.session) ? local : null;
      const serverValues = Object.fromEntries(
        (restored.draft?.answers ?? []).map((answer) => [
          answer.question_id,
          typeof answer.answer === "string" ? answer.answer : JSON.stringify(answer.answer),
        ]),
      );
      const nextAnswers =
        applicableLocal && applicableLocal.revision > serverRevision
          ? safeAnswers(applicableLocal.answers, restored)
          : safeAnswers(serverValues, restored);
      revision.current = Math.max(serverRevision, applicableLocal?.revision ?? 0);
      savedRevision.current = serverRevision;
      const timeAlreadySpent = Math.max(
        restored.draft?.time_spent_seconds ?? 0,
        applicableLocal ? elapsedSeconds(applicableLocal.startedAt) : 0,
      );
      startedAt.current = Date.now() - Math.min(MAX_TIME_SECONDS, timeAlreadySpent) * 1000;
      finished.current = false;
      currentAnswers.current = nextAnswers;
      setAnswers(nextAnswers);
      setResult(null);
      setNeedsResume(false);
      synchronizeExpiry(restored, true);
      setError(null);
      const stored = remember(restored, nextAnswers, revision.current);
      setDraftStatus(
        revision.current > serverRevision
          ? "Restored your latest device answers. Profile sync will retry."
          : "Restored your saved assessment and answers.",
      );
      return stored;
    },
    [matchesScope, remember, showResult, synchronizeExpiry, restoreTime],
  );

  const keepUnavailableDraft = useCallback(
    (local: SavedDraft, problem: unknown) => {
      currentSession.current = local.session;
      revision.current = local.revision;
      savedRevision.current = -1;
      startedAt.current = Date.now() - elapsedSeconds(local.startedAt) * 1000;
      setSession(local.session);
      currentAnswers.current = local.answers;
      setAnswers(local.answers);
      restoreTime(
        local.sessionId,
        [local.time_recording, local.session.draft?.time_recording],
        undefined,
        performance.now(),
        false,
        local.session.expires_at,
      );
      if (local.session.result) {
        showResult(local.session.result, local.sessionId);
        return;
      }
      synchronizeExpiry(local.session, false);
      const noLongerOpen =
        (problem instanceof ApiError && [404, 409, 410].includes(problem.status)) ||
        local.session.state === "expired";
      if (noLongerOpen) {
        const closed: AssessmentSession = { ...local.session, state: "expired", expires_in_seconds: 0 };
        currentSession.current = closed;
        setSession(closed);
        remember(closed, local.answers, local.revision);
      }
      setExpired(noLongerOpen);
      setNeedsResume(!noLongerOpen);
      setDraftStatus("Your answers were restored from this device.");
      setError(
        problem instanceof ApiError && problem.status === 409
          ? "The curriculum changed since this assessment started. Your saved answers are preserved below. Start a fresh session when ready."
          : noLongerOpen
            ? "This assessment is no longer open. Your saved answers are preserved below. Start a fresh session when ready."
            : "Profile sync is unavailable. Your saved answers are still here; retry reopening the session when connected.",
      );
    },
    [remember, showResult, synchronizeExpiry, restoreTime],
  );

  useEffect(() => {
    let active = true;
    async function recover() {
      if (selectedSession) {
        try {
          if (!publicSession(selectedSession) || !matchesScope(selectedSession))
            throw new Error("The selected assessment could not be opened in this context.");
          const drafts = [readDraft(draftKey), readDraft(legacyDraftKey)]
            .filter((draft): draft is SavedDraft => matchingDraft(draft, selectedSession))
            .sort((left, right) => right.revision - left.revision);
          const local = drafts[0]
            ? {
                ...drafts[0],
                time_recording: mergeRecordings(...drafts.map((draft) => draft.time_recording)),
              }
            : null;
          if (selectedSessionFresh) {
            const delay =
              selectedReceivedAt === undefined
                ? 0
                : Math.max(0, (performance.now() - selectedReceivedAt) / 1000);
            const remaining =
              selectedSession.expires_in_seconds ??
              (selectedSession.server_now
                ? Math.max(
                    0,
                    (Date.parse(selectedSession.expires_at) - Date.parse(selectedSession.server_now)) / 1000,
                  )
                : undefined);
            restore(
              remaining === undefined
                ? selectedSession
                : { ...selectedSession, expires_in_seconds: Math.max(0, remaining - delay) },
              local,
              selectedReceivedAt,
            );
          } else {
            const values = safeAnswers(
              Object.fromEntries(
                (selectedSession.draft?.answers ?? []).map((item) => [
                  item.question_id,
                  typeof item.answer === "string" ? item.answer : JSON.stringify(item.answer),
                ]),
              ),
              selectedSession,
            );
            keepUnavailableDraft(
              local
                ? { ...local, session: selectedSession }
                : {
                    version: 2,
                    sessionId: selectedSession.id,
                    roadmapSlug,
                    topicSlug: topicSlug ?? null,
                    stageIndex,
                    mode,
                    answers: values,
                    revision: selectedSession.draft?.revision ?? 0,
                    startedAt: Date.now() - (selectedSession.draft?.time_spent_seconds ?? 0) * 1000,
                    session: selectedSession,
                  },
              new Error("The selected assessment is temporarily unavailable."),
            );
          }
        } catch (problem) {
          if (active)
            setError(problem instanceof Error ? problem.message : "Unable to open the selected assessment.");
        }
        if (active) setRecovering(false);
        return;
      }
      const intent =
        mode === "review"
          ? readReviewStartIntent(intentKey, intentScope)
          : readStartIntent(intentKey, intentScope);
      pendingStartRef.current = intent;
      setPendingStart(intent);
      let local = readDraft(draftKey);
      if (local) {
        const selectedCopy = readDraft(draftKey + ":session-" + local.sessionId);
        if (matchingDraft(selectedCopy, local.session))
          local = {
            ...(selectedCopy.revision > local.revision ? selectedCopy : local),
            time_recording: mergeRecordings(local.time_recording, selectedCopy.time_recording),
          };
      }
      if (
        local &&
        local.roadmapSlug === roadmapSlug &&
        local.topicSlug === (topicSlug ?? null) &&
        local.stageIndex === stageIndex &&
        local.mode === mode &&
        matchesScope(local.session)
      ) {
        if (intent && local.session.request_id === intent.request_id) {
          confirmedStarts.current.add(intent.request_id);
          clearStartIntent(intentKey, intent);
          pendingStartRef.current = null;
          setPendingStart(null);
        }
        cached.current = local;
        setSavedSessionId(local.sessionId);
        try {
          const restored = await api.resumeAssessment(local.sessionId);
          if (active) restore(restored, local);
        } catch (problem) {
          if (active) keepUnavailableDraft(local, problem);
        }
      }
      if (active) setRecovering(false);
    }
    void recover();
    return () => {
      active = false;
    };
  }, [
    draftKey,
    intentKey,
    keepUnavailableDraft,
    matchesScope,
    mode,
    restore,
    roadmapSlug,
    stageIndex,
    topicSlug,
    selectedSession,
    selectedReceivedAt,
    selectedSessionFresh,
    legacyDraftKey,
    intentScope,
  ]);

  useEffect(() => {
    if (!session || result || expired || !deadline.current) return;
    const clock = deadline.current;
    const update = () => {
      if (!mounted.current || currentSession.current?.id !== clock.id || deadline.current !== clock) return;
      const seconds = Math.max(0, (clock.at - performance.now()) / 1000);
      setRemainingSeconds(Math.ceil(seconds));
      if (seconds > 0) return;
      closeCurrentAssessment(
        "This assessment expired. Your answers are preserved below. Start a fresh session when ready.",
      );
    };
    update();
    const timer = window.setInterval(update, 250);
    const expiryTimer = window.setTimeout(
      update,
      Math.min(2_147_483_647, Math.ceil(Math.max(0, clock.at - performance.now()))),
    );
    return () => {
      window.clearInterval(timer);
      window.clearTimeout(expiryTimer);
    };
  }, [session, result, expired, closeCurrentAssessment]);

  useEffect(() => {
    if (!session || result || expired || recovering || revision.current <= savedRevision.current) return;
    let active = true;
    const savingRevision = revision.current;
    const timer = window.setTimeout(
      async () => {
        try {
          if (!active || revision.current !== savingRevision) return;
          const recording = snapshotTime();
          const saved = await api.saveAssessmentDraft(session.id, {
            answers: Object.entries(currentAnswers.current).map(([question_id, answer]) => ({
              question_id,
              answer,
            })),
            time_spent_seconds: elapsedSeconds(startedAt.current),
            ...(recording === null ? {} : { time_recording: recording }),
            revision: savingRevision,
          });
          if (!active || finished.current || revision.current !== savingRevision) return;
          savedRevision.current = saved.draft?.revision ?? savingRevision;
          mergeTime(saved.draft?.time_recording);
          setNeedsResume(false);
          setDraftStatus("Draft saved to your profile.");
        } catch (problem) {
          if (!active || finished.current || revision.current !== savingRevision) return;
          if (problem instanceof ApiError && problem.status === 410) {
            closeCurrentAssessment(
              "This assessment expired. Your answers are preserved below. Start a fresh session when ready.",
            );
            return;
          }
          if (problem instanceof ApiError && problem.status === 409) {
            try {
              const latest = await api.resumeAssessment(session.id);
              if (active && revision.current === savingRevision) restore(latest, cached.current);
              return;
            } catch (reopenProblem) {
              if (
                active &&
                revision.current === savingRevision &&
                cached.current &&
                reopenProblem instanceof ApiError &&
                [404, 409, 410].includes(reopenProblem.status)
              ) {
                keepUnavailableDraft(cached.current, reopenProblem);
                return;
              }
              // Keep the editable device draft if the profile cannot be reopened.
            }
          }
          setNeedsResume(true);
          setDraftStatus(
            "Profile sync is unavailable. Your answers are kept on this device when storage is available.",
          );
        }
      },
      document.visibilityState === "visible" ? 700 : 0,
    );
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [
    answers,
    closeCurrentAssessment,
    expired,
    keepUnavailableDraft,
    recovering,
    restore,
    result,
    saveAttempt,
    session,
    snapshotTime,
    mergeTime,
  ]);

  useEffect(() => {
    function retryOnline() {
      setSaveAttempt((attempt) => attempt + 1);
    }
    window.addEventListener("online", retryOnline);
    return () => window.removeEventListener("online", retryOnline);
  }, []);

  function updateAnswer(questionId: string, value: string) {
    if (submitting.current || !session || expired) return;
    const next = { ...answers, [questionId]: value.slice(0, 4000) };
    currentAnswers.current = next;
    revision.current = Math.min(MAX_REVISION, revision.current + 1);
    setAnswers(next);
    const savedLocally = remember(currentSession.current ?? session, next, revision.current);
    setDraftStatus(
      savedLocally
        ? "Saved on this device. Syncing to your profile…"
        : "Device storage is unavailable. Trying profile backup…",
    );
  }

  async function resumeSaved(event?: MouseEvent<HTMLButtonElement>) {
    const local = cached.current;
    if (!local || submitting.current) return;
    const focus = prepareFocus(event);
    submitting.current = true;
    setBusy(true);
    setError(null);
    try {
      const latest = await api.resumeAssessment(local.sessionId);
      if (mounted.current) {
        restore(latest, local);
        if (focus) focus.destination = latest.result ? "results" : "questions";
      }
    } catch (problem) {
      if (mounted.current) keepUnavailableDraft(local, problem);
    } finally {
      if (mounted.current) {
        if (focus && !focus.destination && focusRequest.current === focus) focusRequest.current = null;
        submitting.current = false;
        setBusy(false);
      }
    }
  }

  async function start(event?: MouseEvent<HTMLButtonElement>) {
    if (submitting.current || selectedSession) return;
    const storedIntent =
      mode === "review"
        ? (pendingStartRef.current ?? readReviewStartIntent(intentKey, intentScope))
        : pendingStartRef.current?.scope === intentScope
          ? pendingStartRef.current
          : readStartIntent(intentKey, intentScope);
    const reusable =
      storedIntent && !confirmedStarts.current.has(storedIntent.request_id) ? storedIntent : null;
    if (!reusable && ((mode === "review" && !reviewAvailable) || (mode === "exam" && !examAvailable))) return;
    const focus = prepareFocus(event);
    const intent: StartIntent = reusable ?? {
      version: 1,
      scope:
        mode === "review" && Object.keys(reviewFilters ?? {}).length
          ? intentScope + ":review-" + reviewFilterKey(reviewFilters)
          : intentScope,
      ...(mode === "review" && Object.keys(reviewFilters ?? {}).length
        ? { review_filters: { ...reviewFilters } }
        : {}),
      request_id: crypto.randomUUID(),
    };
    pendingStartRef.current = intent;
    setPendingStart(intent);
    setIntentDurable(storeStartIntent(intentKey, intent));
    submitting.current = true;
    setBusy(true);
    setError(null);
    try {
      const next = await api.startAssessment(roadmapSlug, {
        mode,
        topic_slug: topicSlug,
        stage_index: stageIndex,
        request_id: intent.request_id,
        budget_minutes: mode === "study" ? budgetMinutes : undefined,
        study_topics:
          mode === "study" && studyScopeKey !== "[]" ? (JSON.parse(studyScopeKey) as string[]) : undefined,
        review_filters: mode === "review" ? intent.review_filters : undefined,
      });
      if (!mounted.current) return;
      if (
        !publicSession(next) ||
        !matchesScope(next) ||
        (mode === "review" &&
          reviewFilterKey(next.review_selection?.filters) !== reviewFilterKey(intent.review_filters)) ||
        (mode === "study" &&
          budgetMinutes !== undefined &&
          next.study_plan?.budget_minutes !== budgetMinutes) ||
        (next.request_id != null && next.request_id !== intent.request_id)
      )
        throw new Error("The assessment could not be opened in this learning track.");
      const savedLocally = restore(next, null);
      if (focus) focus.destination = next.result ? "results" : "questions";
      confirmedStarts.current.add(intent.request_id);
      pendingStartRef.current = null;
      setPendingStart(null);
      if (savedLocally) clearStartIntent(intentKey, intent);
      else
        setDraftStatus(
          "Device storage is unavailable. Keep this page open; profile sync can still back up your answers.",
        );
    } catch (problem) {
      if (mounted.current)
        setError(problem instanceof Error ? problem.message : "Unable to start. Please try again.");
    } finally {
      if (mounted.current) {
        if (focus && !focus.destination && focusRequest.current === focus) focusRequest.current = null;
        submitting.current = false;
        setBusy(false);
      }
    }
  }

  async function submit(event?: MouseEvent<HTMLButtonElement>) {
    if (!session || expired || submitting.current || pendingHints.current.size > 0) return;
    const missing = session.questions.find((question) => !questionAnswered(question, answers[question.id]));
    if (missing) {
      setError(
        missing.kind === "proof"
          ? "Select every proof step exactly once before submitting. Your order and other answers are kept."
          : "Answer every question before submitting. Your entries are kept while you complete the set.",
      );
      document.getElementById("question-" + missing.id)?.focus();
      return;
    }
    const focus = prepareFocus(event);
    submitting.current = true;
    setBusy(true);
    setError(null);
    stopTime();
    remember(currentSession.current ?? session, currentAnswers.current, revision.current);
    try {
      const recording = snapshotTime();
      const next = await api.submitAssessment(session.id, {
        answers: session.questions.map((question) => ({
          question_id: question.id,
          answer: answers[question.id],
        })),
        time_spent_seconds: elapsedSeconds(startedAt.current),
        ...(recording === null ? {} : { time_recording: recording }),
      });
      if (mounted.current) {
        showResult(next, session.id);
        if (focus) focus.destination = "results";
      }
    } catch (problem) {
      if (!mounted.current) return;
      if (problem instanceof ApiError && problem.status === 410) {
        closeCurrentAssessment(
          "This assessment expired. Your answers are preserved below. Start a fresh session when ready.",
        );
      } else {
        // A request can commit successfully even when its response is lost.
        try {
          const latest = await api.resumeAssessment(session.id);
          if (mounted.current && latest.result) {
            showResult(latest.result, session.id);
            if (focus) focus.destination = "results";
            return;
          }
        } catch {
          // Retain the same session and answers so an idempotent retry is safe.
        }
        if (mounted.current)
          setError(
            problem instanceof Error
              ? problem.message
              : "Unable to grade. Your answers are still here; try again.",
          );
      }
    } finally {
      if (mounted.current) {
        if (focus && !focus.destination && focusRequest.current === focus) focusRequest.current = null;
        if (!finished.current && currentSession.current?.state !== "expired") resumeTime();
        submitting.current = false;
        setBusy(false);
      }
    }
  }

  const answered =
    session?.questions.filter((question) => questionAnswered(question, answers[question.id])).length ?? 0;
  const title = assessmentTitle(mode, stageIndex);
  const cannotStart =
    busy ||
    (!pendingStart && ((mode === "review" && !reviewAvailable) || (mode === "exam" && !examAvailable)));
  const recording = snapshotTime();
  return (
    <section
      className="panel scroll-mt-24 p-6 sm:p-8"
      id="practice"
      aria-labelledby={"assessment-" + mode}
      aria-busy={busy || recovering}
    >
      <p className="metric text-[#63e6be]">Apply the mathematics</p>
      <h2
        className="mt-2 scroll-mt-24 text-2xl font-semibold outline-offset-4 focus-visible:outline-2 focus-visible:outline-[#63e6be]"
        id={"assessment-" + mode}
        ref={assessmentHeading}
        tabIndex={-1}
      >
        {title}
      </h2>
      <p className="mt-3 leading-7 text-[#9ba8b9]">
        {mode === "diagnostic" && stageIndex > 0
          ? `Answer a balanced sample of 12 practice questions from the six authored lessons in stage ${stageIndex + 1}. No hints are available. This sample suggests study priorities and does not complete lessons or unlock exams.`
          : modeConfig.intro}
      </p>
      {mode === "review" ? (
        <div className="mt-2 space-y-2 text-xs leading-6 text-[#91a4bb]">
          <p>
            {session
              ? "Assigned review scope: " +
                (session.review_selection?.label ?? "Across authored stages in this subject")
              : "Next review scope: " + reviewFilterLabel(pendingStart?.review_filters ?? reviewFilters)}
          </p>
          <p>
            Retrieval practice does not complete a full lesson or unlock an exam. Changing filters prepares
            the next set and preserves this assignment and its results.
          </p>
          {session ? (
            <p>
              Next set: {reviewFilterLabel(pendingStart?.review_filters ?? reviewFilters)}. Start another
              session explicitly when ready.
            </p>
          ) : null}
        </div>
      ) : null}
      {mode === "study" ? (
        <p className="mt-2 text-xs leading-6 text-[#91a4bb]">Across authored stages in this subject.</p>
      ) : null}
      {recovering ? (
        <p className="mt-5 text-sm text-[#94a8c0]" role="status">
          Checking for a saved assessment…
        </p>
      ) : null}
      {!selectedSession && !session && !recovering ? (
        <button
          className="btn btn-primary mt-5 inline-flex items-center gap-2"
          onClick={start}
          disabled={cannotStart}
          type="button"
        >
          <Play size={15} />
          {busy ? "Preparing…" : pendingStart ? "Retry opening saved assignment" : "Start " + mode}
        </button>
      ) : null}
      {pendingStart ? (
        <p className="mt-4 text-sm leading-7 text-[#9ba8b9]">
          The assignment start has not been confirmed. Retrying opens the same assignment rather than creating
          a second set.
        </p>
      ) : null}
      {!intentDurable && pendingStart ? (
        <p className="mt-3 text-sm leading-7 text-[#e3c18f]">
          Device storage is unavailable. Retry on this page to recover the same assignment; avoid leaving it
          until the assignment opens.
        </p>
      ) : null}
      {!selectedSession && mode === "review" && !reviewAvailable ? (
        <p className="mt-4 text-sm leading-7 text-[#9ba8b9]" role="status">
          {Object.keys(reviewFilters ?? {}).length
            ? "No questions are due in the selected next-review scope. Your current answers and feedback remain available."
            : "No more questions are due for this subject. Your current answers and feedback remain available."}
        </p>
      ) : null}
      {!selectedSession && mode === "exam" && !examAvailable ? (
        <p className="mt-4 text-sm leading-7 text-[#9ba8b9]">
          New exams open after your independent practice is confirmed. You can continue and submit an exam you
          already started.
        </p>
      ) : null}
      {needsResume && savedSessionId && !expired && !result ? (
        <button className="btn mt-5" onClick={resumeSaved} disabled={busy} type="button">
          Resume saved session
        </button>
      ) : null}
      {expired && session && !result ? (
        <div
          className="mt-6 rounded-xl border border-[#705332] bg-[#211a10] p-5"
          aria-label="Saved answers from closed assessment"
        >
          <h3 className="text-lg font-semibold">Your saved answers</h3>
          <p className="mt-2 text-sm leading-7 text-[#baad96]">
            This attempt is closed. You can read and copy your responses before starting again.
          </p>
          <ol className="mt-4 space-y-4">
            {session.questions
              .filter((question) => answers[question.id] !== undefined)
              .map((question) => (
                <li key={question.id}>
                  <p className="leading-8">
                    <MathText>{question.prompt}</MathText>
                  </p>
                  <pre className="mt-2 whitespace-pre-wrap break-all rounded-lg bg-[#0d121b] p-3 text-sm">
                    {answers[question.id]}
                  </pre>
                </li>
              ))}
          </ol>
          {!selectedSession ? (
            <button className="btn btn-primary mt-5" type="button" disabled={cannotStart} onClick={start}>
              {busy ? "Preparing…" : "Start a fresh session"}
            </button>
          ) : null}
        </div>
      ) : null}
      {session && !result && !expired ? (
        <div className="mt-6">
          <p className="mb-3 text-sm text-[#91a1b5]" aria-label="Assessment time remaining">
            {expiryConfirmed && remainingSeconds !== null
              ? `${mode === "study" ? "Assignment expires in" : "Time remaining"}: ${Math.floor(remainingSeconds / 60)}:${String(remainingSeconds % 60).padStart(2, "0")} · confirmed by the server`
              : "Expiry time is unconfirmed while offline. Reconnect to check this assessment."}
          </p>
          <p className="mb-3 text-sm text-[#91a1b5]" aria-live="polite">
            {answered} of {session.questions.length} answered ·{" "}
            {modeConfig.showsPassThreshold ? `${session.pass_score}% to pass` : modeConfig.progressLabel}
          </p>
          <p className="mb-3 text-xs leading-6 text-[#91a1b5]" aria-label="Recorded visible time">
            {recording === null
              ? "Recorded visible time is untracked until the profile connection is confirmed."
              : `${recordedSeconds(recording)} seconds of visible session time recorded. Daily goals update after submission.`}
          </p>
          {recording?.truncated ? (
            <p className="mb-3 text-xs leading-6 text-[#e3c18f]">
              Some short time intervals were omitted after the recording limit. Your recorded time is a
              partial total; your answers are preserved.
            </p>
          ) : null}
          {session.study_plan ? (
            <div className="mb-5 rounded-xl border border-[#35556e] p-4 text-sm leading-7 text-[#a6b6cb]">
              <p>
                {session.study_plan.question_count} questions · estimated{" "}
                {Math.ceil(session.study_plan.estimated_seconds / 60)} minutes ·{" "}
                {session.study_plan.budget_minutes}-minute budget
              </p>
              <p>{session.study_plan.notice}</p>
              <StudyFocusLabel focus={session.study_plan.focus} heading="Frozen study focus" />
            </div>
          ) : null}
          <p className="mb-5 text-xs leading-6 text-[#91a1b5]" aria-live="polite">
            {draftStatus}
          </p>
          <div className="space-y-6">
            {session.questions.map((question, index) => (
              <fieldset
                className="rounded-xl border border-[#263449] p-4 sm:p-5"
                key={question.id}
                disabled={busy}
              >
                <legend className="px-2 text-xs text-[#8ea1bb]">
                  Question {index + 1} · {question.difficulty} · {question.concept}
                </legend>
                <p className="mb-4 leading-8" id={"prompt-" + question.id}>
                  <MathText>{question.prompt}</MathText>
                </p>
                {question.selection_reason ? (
                  <p className="mb-4 text-xs leading-6 text-[#91a4bb]">
                    {question.selection_reason.text} · estimated {question.selection_reason.estimated_seconds}{" "}
                    seconds
                  </p>
                ) : null}
                {question.kind === "choice" ? (
                  <div className="grid gap-2">
                    {question.choices?.map((choice, choiceIndex) => (
                      <label
                        className="flex cursor-pointer items-start gap-3 rounded-lg border border-[#29384c] p-3 leading-7"
                        key={choice}
                      >
                        <input
                          className="mt-2"
                          type="radio"
                          name={question.id}
                          id={choiceIndex === 0 ? "question-" + question.id : undefined}
                          aria-describedby={"prompt-" + question.id}
                          checked={answers[question.id] === choice}
                          onChange={() => updateAnswer(question.id, choice)}
                        />
                        <MathText>{choice}</MathText>
                      </label>
                    ))}
                  </div>
                ) : question.kind === "proof" ? (
                  <>
                    <ProofBuilder
                      id={"question-" + question.id}
                      choices={question.choices ?? []}
                      value={answers[question.id] ?? ""}
                      onChange={(value) => updateAnswer(question.id, value)}
                      disabled={busy}
                      label={"Answer to question " + (index + 1)}
                      describedBy={"prompt-" + question.id + " help-" + question.id}
                    />
                    <p className="mt-2 text-xs leading-6 text-[#8396ad]" id={"help-" + question.id}>
                      {answerHelp(question)}
                    </p>
                  </>
                ) : (
                  <>
                    <label className="block text-sm text-[#b3c1d3]" htmlFor={"question-" + question.id}>
                      Answer to question {index + 1}
                    </label>
                    <input
                      className="math-answer mt-2"
                      id={"question-" + question.id}
                      autoComplete="off"
                      spellCheck={false}
                      maxLength={4000}
                      value={answers[question.id] ?? ""}
                      onChange={(event) => updateAnswer(question.id, event.target.value)}
                      aria-describedby={
                        "prompt-" + question.id + " help-" + question.id + " preview-" + question.id
                      }
                    />
                    <p className="mt-2 text-xs leading-6 text-[#8396ad]" id={"help-" + question.id}>
                      {answerHelp(question)}
                    </p>
                    <MathAnswerPreview
                      question={question}
                      value={answers[question.id] ?? ""}
                      id={"preview-" + question.id}
                    />
                    {(question.kind === "vector" || question.kind === "matrix") &&
                    (question.math_input_version === undefined || question.math_input_version === 1) ? (
                      <StructuredMathAnswerEditor
                        identity={session.id + ":" + question.id}
                        kind={question.kind}
                        label={"Question " + (index + 1)}
                        value={answers[question.id] ?? ""}
                        rawAnswerId={"question-" + question.id}
                        disabled={busy || recovering || expired}
                        onApply={(next, expectedRaw) => {
                          if (
                            submitting.current ||
                            busy ||
                            recovering ||
                            expired ||
                            currentSession.current?.state === "expired" ||
                            currentSession.current?.state === "completed" ||
                            currentSession.current?.id !== session.id ||
                            (currentAnswers.current[question.id] ?? "") !== expectedRaw
                          )
                            return false;
                          updateAnswer(question.id, next);
                          return true;
                        }}
                      />
                    ) : null}
                  </>
                )}
                {modeConfig.supportsHints ? (
                  <QuestionHints
                    key={session.id + ":" + question.id}
                    sessionId={session.id}
                    question={question}
                    questionNumber={index + 1}
                    hintUsage={session.hint_usage}
                    disabled={busy}
                    onPendingChange={markHintPending}
                    onReveal={(response) => acceptHints(session.id, response)}
                  />
                ) : null}
              </fieldset>
            ))}
          </div>
          <button
            className="btn btn-primary mt-6"
            type="button"
            onClick={submit}
            disabled={busy || hintPending}
          >
            {busy ? "Grading…" : "Submit " + mode}
          </button>
        </div>
      ) : null}
      {result ? (
        <div className="mt-6">
          <h3
            className="mb-4 scroll-mt-24 text-xl font-semibold outline-offset-4 focus-visible:outline-2 focus-visible:outline-[#63e6be]"
            ref={resultsHeading}
            tabIndex={-1}
          >
            Your assessment results
          </h3>
          {modeConfig.resultKind === "diagnostic" ? (
            <DiagnosticFeedback result={result} />
          ) : modeConfig.resultKind === "study" ? (
            <StudyFeedback result={result} />
          ) : (
            <div
              className={
                "rounded-xl border p-5 " +
                (result.passed ? "border-[#28654c] bg-[#10251c]" : "border-[#705332] bg-[#281e10]")
              }
              role="status"
            >
              <p className="flex items-center gap-2 text-xl font-semibold">
                {result.passed ? <CheckCircle2 size={21} /> : <CircleAlert size={21} />}
                {result.score}% · {result.correct}/{result.total} correct
              </p>
              <p className="mt-2 leading-7">{resultMessage(result, mode)}</p>
              <p className="mt-2 text-sm leading-7 text-[#a9c0d7]">
                {typeof result.independent_score === "number"
                  ? "Independent score: " + result.independent_score + "%"
                  : "Hint usage was not recorded for this older attempt."}
              </p>
              {typeof result.independent_score === "number" ? (
                <p className="mt-2 text-xs leading-6 text-[#8fa9c2]">
                  Only correct answers completed without hints count toward the independent score.
                </p>
              ) : null}
              {result.assistance === "assisted" ? (
                <p className="mt-2 text-xs text-[#f5d67d]">This session included hint assistance.</p>
              ) : null}
            </div>
          )}
          <p className="mt-3 text-xs leading-6 text-[#91a4bb]">
            {typeof result.recorded_seconds === "number"
              ? `Recorded visible time: ${result.recorded_seconds} seconds.`
              : "Visible time was not tracked for this older attempt."}
          </p>
          <div className="mt-5 space-y-4">
            {result.feedback.map((item, index) => (
              <details
                className="rounded-xl border border-[#29374a] p-4"
                key={item.question_id}
                open={!item.correct}
              >
                <summary className="cursor-pointer font-semibold">
                  Question {index + 1}: {item.correct ? "Correct" : "Review needed"} · {item.concept}
                </summary>
                <p className="mt-3 text-xs leading-6 text-[#9db4cf]">{answerAssistance(item)}</p>
                <p className="mt-3 leading-8">
                  <MathText>{item.prompt}</MathText>
                </p>
                {item.proof_details ? (
                  <section className="mt-4 space-y-4" aria-label="Proof order feedback">
                    <div className="grid gap-4 lg:grid-cols-2">
                      <section>
                        <h3 className="font-semibold text-[#b9c8dc]">Your submitted argument</h3>
                        <ol className="mt-3 list-decimal space-y-3 pl-5 text-sm leading-7 text-[#a8bcd3]">
                          {item.proof_details.submitted_steps.map((step) => (
                            <li key={step.step}>
                              <span className="mr-2 font-mono text-xs text-[#a78bfa]">Step {step.step}</span>
                              <MathText>{step.text}</MathText>
                            </li>
                          ))}
                        </ol>
                      </section>
                      <section>
                        <h3 className="font-semibold text-[#63e6be]">One valid proof</h3>
                        <ol className="mt-3 list-decimal space-y-3 pl-5 text-sm leading-7 text-[#b6d5c9]">
                          {item.proof_details.expected_steps.map((step) => (
                            <li key={step.step}>
                              <span className="mr-2 font-mono text-xs text-[#9cd8bc]">Step {step.step}</span>
                              <MathText>{step.text}</MathText>
                              {step.justification ? (
                                <p className="mt-2 text-xs leading-7 text-[#91b5a5]">
                                  <MathText>{step.justification}</MathText>
                                </p>
                              ) : null}
                            </li>
                          ))}
                        </ol>
                      </section>
                    </div>
                    <p className="text-sm leading-7 text-[#a8bbd1]">
                      Correct initial steps: {item.proof_details.correct_prefix_length} of{" "}
                      {item.proof_details.total_steps}.
                      {item.proof_details.first_divergence === null
                        ? ""
                        : " The first difference is at position " + item.proof_details.first_divergence + "."}
                    </p>
                    {item.proof_details.violated_dependencies?.length ? (
                      <ul className="list-disc space-y-2 pl-5 text-sm leading-7 text-[#f8cf93]">
                        {item.proof_details.violated_dependencies.map((dependency) => (
                          <li key={dependency.step + ":" + dependency.requires}>
                            Step {dependency.step} requires step {dependency.requires} to appear earlier.
                          </li>
                        ))}
                      </ul>
                    ) : null}
                    <p className="leading-8 text-[#b9c9dc]">
                      <MathText>{item.proof_details.explanation}</MathText>
                    </p>
                  </section>
                ) : (
                  <>
                    <p className="mt-3 text-sm text-[#94a5ba]">
                      Your answer:{" "}
                      <code className="break-all">
                        {typeof item.submitted_answer === "string"
                          ? item.submitted_answer
                          : JSON.stringify(item.submitted_answer)}
                      </code>
                    </p>
                    <p className="mt-2 text-sm text-[#63e6be]">
                      Expected: <code className="break-all">{JSON.stringify(item.expected_answer)}</code>
                    </p>
                  </>
                )}
                <p className="mt-4 leading-8 text-[#becada]">
                  <MathText>{item.solution}</MathText>
                </p>
              </details>
            ))}
          </div>
          {!selectedSession ? (
            <button
              className="btn mt-5 inline-flex items-center gap-2"
              onClick={start}
              disabled={cannotStart}
              type="button"
            >
              <RotateCcw size={15} />
              {pendingStart ? "Retry opening saved assignment" : "Start another session"}
            </button>
          ) : null}
        </div>
      ) : null}
      <div aria-live="assertive">
        {error ? (
          <p
            className="mt-5 rounded-xl border border-[#704533] bg-[#261611] p-4 leading-7 text-[#fdba9a]"
            role="alert"
          >
            {error}
          </p>
        ) : null}
      </div>
    </section>
  );
}
