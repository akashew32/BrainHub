import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import TopicPage from "@/app/roadmaps/[slug]/[topic]/page";
import ExamPage from "@/app/roadmaps/[slug]/exam/page";
import DiagnosticPage from "@/app/roadmaps/[slug]/diagnostic/page";
import { AssessmentPanel, publicSession } from "@/components/roadmaps/assessment-panel";
import { AssessmentSessionViewer } from "@/components/roadmaps/assessment-session-viewer";
import { AuthoredLesson } from "@/components/roadmaps/authored-lesson";
import { AuthoredCurriculumSummary } from "@/components/roadmaps/authored-curriculum-summary";
import { RoadmapStageList } from "@/components/roadmaps/roadmap-stage-list";
import { LearningDashboard } from "@/components/roadmaps/learning-dashboard";
import { RoadmapProgressProvider } from "@/components/roadmaps/roadmap-progress-provider";
import { api } from "@/lib/api";
import type {
  AssessmentSession,
  AuthoredLesson as Lesson,
  ExamReadiness,
  ReviewPlan,
  ConceptPerformance,
} from "@/lib/curriculum";
import { confirmedCurriculum, stageHref, stageQueryIndex } from "@/lib/curriculum-stages";
import { readLessonCache, saveLessonCache } from "@/lib/lesson-cache";
import { validAssessmentScope } from "@/lib/assessment-modes";
import { roadmapMap } from "@/lib/roadmaps";
import { slugifyTopic } from "@/lib/roadmap-utils";
import { curriculumIndexFixture } from "./fixtures/curriculum";

const subject = "probability";
const title = roadmapMap[subject]!.stages[1]!.topics[0]!;
const topic = slugifyTopic(title);
const released = () => curriculumIndexFixture([{ slug: subject, stageIndex: 1 }]);
const emptyProgress = {
  items: [],
  summary: {
    total: 300,
    started: 0,
    completed: 0,
    average_quiz_score: 0,
    time_spent_seconds: 0,
    roadmaps: [],
  },
};
function lesson(stageIndex = 1): Lesson {
  return {
    roadmap_slug: subject,
    topic_slug: topic,
    stage_index: stageIndex,
    title,
    summary: "Build a precise model of an event and its possible outcomes.",
    objectives: ["Identify the sample space."],
    sections: [
      {
        heading: "A concrete experiment",
        body: "A coin toss has outcomes H and T. The collection of events includes the empty set and the full sample space.",
      },
    ],
    worked_examples: [
      {
        prompt: "Count the outcomes of one fair coin.",
        steps: ["List H and T."],
        result: "There are two outcomes.",
      },
    ],
    sources: [{ title: "Original teaching fixture", url: "https://example.com/teaching" }],
    practice_count: 8,
    question_count: 10,
    pass_score: 75,
  };
}
function assignment(mode: "practice" | "diagnostic" | "exam" | "review" = "practice"): AssessmentSession {
  const roadmapWide = mode === "review";
  return {
    id: "11111111-1111-4111-8111-111111111111",
    roadmap_slug: subject,
    topic_slug: mode === "practice" ? topic : null,
    mode,
    scope: roadmapWide ? "roadmap" : "stage",
    stage_index: roadmapWide ? null : 1,
    pass_score: 75,
    expires_at: "2099-01-01T00:00:00Z",
    expires_in_seconds: 3600,
    state: "active",
    hint_usage: {},
    questions: [
      {
        id: "stage-two-question",
        kind: "number",
        prompt: "What is $1/2$ as a fraction?",
        hints: [],
        hint_count: 0,
        concept: "Event probability",
        difficulty: "foundation",
        topic_slug: topic,
        lesson_title: title,
      },
    ],
  };
}
function readiness(slug: string, stageIndex: number, ready = stageIndex === 0): ExamReadiness {
  return {
    roadmap_slug: slug,
    stage_index: stageIndex,
    generated_at: "2026-11-13T00:00:00Z",
    eligible: ready,
    ready_lessons: ready ? 6 : 0,
    required_lessons: 6,
    pass_score: 75,
    lessons: roadmapMap[slug]!.stages[stageIndex]!.topics.map((name) => ({
      topic_slug: slugifyTopic(name),
      title: name,
      practice_count: 8,
      exam_count: 2,
      best_score: ready ? 100 : null,
      best_independent_score: ready ? 100 : null,
      completed_attempts: ready ? 1 : 0,
      untracked_attempts: 0,
      outdated_attempts: 0,
      status: ready ? "ready" : "practice_needed",
      reason: ready ? "Verified independent practice." : "Complete this stage's own full practice set.",
      study_url: `/roadmaps/${slug}/${slugifyTopic(name)}`,
      last_attempt_at: null,
    })),
    blueprint: {
      total_questions: 12,
      kinds: { number: 12 },
      difficulties: { foundation: 6, core: 6 },
      hints_allowed: false,
    },
  };
}
const review: ReviewPlan = {
  generated_at: "2026-11-13T00:00:00Z",
  policy: {
    version: 1,
    interval_days: [1, 3, 7],
    session_limit: 8,
    timezone: "UTC",
    early_practice_advances: false,
  },
  summary: {
    due: 0,
    scheduled: 0,
    tracked: 0,
    unseen: 288,
    reviewed_today: 0,
    independent_today: 0,
    next_due_at: null,
  },
  subjects: [],
  items: [],
  upcoming: [],
};
const bucket = { answers: 0, correct: 0, accuracy: null };
const metrics = {
  answers: 0,
  correct: 0,
  accuracy: null,
  incorrect: 0,
  questions_seen: 0,
  independent: bucket,
  assisted: bucket,
  untracked: bucket,
};
const performance: ConceptPerformance = {
  generated_at: "2026-11-13T00:00:00Z",
  window: { days: 14, start_at: "2026-10-30T00:00:00Z", end_at: "2026-11-13T00:00:00Z", timezone: "UTC" },
  totals: metrics,
  concepts: [],
  trend: [],
};
function shell(content: React.ReactNode) {
  return render(<RoadmapProgressProvider>{content}</RoadmapProgressProvider>);
}
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((finish) => {
    resolve = finish;
  });
  return { resolve, promise };
}

beforeEach(() => {
  localStorage.clear();
  vi.spyOn(api, "roadmapProgress").mockResolvedValue(emptyProgress);
  vi.spyOn(api, "curriculumIndex").mockResolvedValue(released());
  vi.spyOn(api, "authoredLesson").mockResolvedValue(lesson());
  vi.spyOn(api, "examReadiness").mockImplementation(async (slug, stageIndex = 0) =>
    readiness(slug, stageIndex),
  );
  vi.spyOn(api, "assessmentSessions").mockResolvedValue({
    generated_at: "2026-11-13T00:00:00Z",
    items: [],
    next_cursor: null,
  });
  vi.spyOn(api, "roadmapReviewPlan").mockResolvedValue(review);
  vi.spyOn(api, "conceptPerformance").mockResolvedValue(performance);
  vi.spyOn(api, "startAssessment").mockImplementation(async (_slug, request) => ({
    ...assignment(request.mode as "practice" | "exam" | "diagnostic" | "review"),
    request_id: request.request_id,
  }));
  vi.spyOn(api, "saveAssessmentDraft").mockImplementation(async (_id, draft) => ({ ...assignment(), draft }));
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("authored stages and preserved learning scopes", () => {
  it("keeps default URLs and accepts human-numbered stage selectors", () => {
    expect(stageQueryIndex(undefined)).toBe(0);
    expect(stageQueryIndex("2")).toBe(1);
    expect(stageQueryIndex("10")).toBe(9);
    expect(stageHref(subject, "exam")).toBe("/roadmaps/probability/exam");
    expect(stageHref(subject, "diagnostic", 1)).toBe("/roadmaps/probability/diagnostic?stage=2");
  });
  it.each(["0", "01", "11", "2x", "", ["1", "2"]])(
    "rejects ambiguous/out-of-range stage input %j",
    (value) => {
      expect(stageQueryIndex(value)).toBeNull();
    },
  );
  it("accepts two released stages for one subject without losing all other subjects", () => {
    const data = confirmedCurriculum(released());
    expect(data.authoredKeys.size).toBe(36);
    expect(data.authoredKeys.has(`${subject}:${topic}`)).toBe(true);
  });
  it("rejects partial, duplicate and misplaced stage indexes instead of inventing outlines", () => {
    const partial = released();
    partial.roadmaps.at(-1)!.lessons.pop();
    expect(() => confirmedCurriculum(partial)).toThrow(/incomplete/);
    const duplicate = released();
    duplicate.roadmaps.push(duplicate.roadmaps[0]!);
    expect(() => confirmedCurriculum(duplicate)).toThrow(/duplicate/);
    const wrong = released();
    wrong.roadmaps.at(-1)!.stage_index = 2;
    expect(() => confirmedCurriculum(wrong)).toThrow(/does not match/);
  });
  it("does not reuse a stage-zero legacy lesson cache as a stage-two lesson", () => {
    const old = lesson(0);
    delete old.stage_index;
    saveLessonCache(old);
    expect(readLessonCache(subject, topic)).not.toBeNull();
    expect(readLessonCache(subject, topic, 1)).toBeNull();
    saveLessonCache(lesson());
    expect(readLessonCache(subject, topic, 1)?.stage_index).toBe(1);
    expect(readLessonCache(subject, topic, 0)).toBeNull();
  });
  it("renders an actual stage-two topic and sends its stage to practice", async () => {
    shell(await TopicPage({ params: Promise.resolve({ slug: subject, topic }) }));
    await screen.findByRole("heading", { level: 1, name: title });
    expect(api.authoredLesson).toHaveBeenCalledWith(subject, topic);
    expect(screen.getByRole("link", { name: "Check exam readiness" })).toHaveAttribute(
      "href",
      stageHref(subject, "exam", 1),
    );
    expect(screen.getByRole("link", { name: "Stage 2 diagnostic" })).toHaveAttribute(
      "href",
      stageHref(subject, "diagnostic", 1),
    );
    fireEvent.click(await screen.findByRole("button", { name: "Start practice" }));
    await screen.findByLabelText("Answer to question 1");
    expect(api.startAssessment).toHaveBeenCalledWith(
      subject,
      expect.objectContaining({ mode: "practice", topic_slug: topic, stage_index: 1 }),
    );
  });
  it("shows a confirmed outline without requesting a missing authored lesson", async () => {
    vi.mocked(api.curriculumIndex).mockResolvedValue(curriculumIndexFixture());
    shell(await TopicPage({ params: Promise.resolve({ slug: subject, topic }) }));
    await screen.findByText("Stage 2 · Curriculum outline");
    expect(api.authoredLesson).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Start practice" })).not.toBeInTheDocument();
  });
  it("does not mistake delayed or failed availability for an outline, and retries", async () => {
    const pending = deferred<ReturnType<typeof released>>();
    vi.mocked(api.curriculumIndex).mockReturnValueOnce(pending.promise);
    shell(await TopicPage({ params: Promise.resolve({ slug: subject, topic }) }));
    expect(screen.getByRole("status")).toHaveTextContent("Confirming authored lesson availability");
    expect(api.authoredLesson).not.toHaveBeenCalled();
    await act(async () =>
      pending.resolve({ ...curriculumIndexFixture(), version: 2 } as unknown as ReturnType<typeof released>),
    );
    await screen.findByRole("heading", { name: "Lesson availability is unconfirmed" });
    expect(screen.queryByText("Stage 2 · Curriculum outline")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Retry loading" }));
    await screen.findByRole("heading", { level: 1, name: title });
  });
  it("preserves a validated stage-two device lesson when availability is offline", async () => {
    saveLessonCache(lesson());
    vi.mocked(api.curriculumIndex).mockRejectedValueOnce(new Error("Index offline"));
    shell(await TopicPage({ params: Promise.resolve({ slug: subject, topic }) }));
    await screen.findByRole("heading", { level: 1, name: title });
    expect(screen.getByText(/Showing the lesson saved on this device/)).toBeInTheDocument();
    expect(api.authoredLesson).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Retry connection" }));
    await waitFor(() => expect(api.authoredLesson).toHaveBeenCalledWith(subject, topic));
    await waitFor(() =>
      expect(screen.queryByText(/Showing the lesson saved on this device/)).not.toBeInTheDocument(),
    );
  });
  it("keeps a released but failed lesson unavailable rather than downgrading it to an outline", async () => {
    vi.mocked(api.authoredLesson).mockRejectedValueOnce(new Error("Lesson offline"));
    shell(await TopicPage({ params: Promise.resolve({ slug: subject, topic }) }));
    await screen.findByRole("heading", { name: "Lesson unavailable" });
    expect(screen.queryByText("Stage 2 · Curriculum outline")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Retry loading" }));
    await screen.findByRole("heading", { level: 1, name: title });
  });
  it("rejects a valid-looking lesson returned for the wrong stage", async () => {
    vi.mocked(api.authoredLesson).mockResolvedValue(lesson(0));
    shell(<AuthoredLesson roadmapSlug={subject} topicSlug={topic} stageIndex={1} accent="#60a5fa" />);
    await screen.findByRole("heading", { name: "Lesson unavailable" });
    expect(screen.getByRole("alert")).toHaveTextContent(/could not be confirmed for this topic and stage/);
  });
  it("deduplicates concurrent public-index loads and labels both authored stages", async () => {
    const pending = deferred<ReturnType<typeof released>>();
    vi.mocked(api.curriculumIndex).mockReturnValue(pending.promise);
    shell(
      <>
        <RoadmapStageList roadmap={roadmapMap[subject]!} />
        <AuthoredCurriculumSummary />
      </>,
    );
    await waitFor(() => expect(api.curriculumIndex).toHaveBeenCalledTimes(1));
    await act(async () => pending.resolve(released()));
    expect(await screen.findByRole("link", { name: "Stage 2 exam · 12 questions" })).toHaveAttribute(
      "href",
      stageHref(subject, "exam", 1),
    );
    expect(screen.getAllByText("0/6 complete · Authored")).toHaveLength(2);
    expect(screen.getByText(/36 authored lessons across 6 released stages/)).toBeInTheDocument();
  });
  it("isolates stage-two exam readiness and stage-two diagnostic start requests", async () => {
    const view = shell(
      await ExamPage({
        params: Promise.resolve({ slug: subject }),
        searchParams: Promise.resolve({ stage: "2" }),
      }),
    );
    expect(screen.getByRole("heading", { level: 1, name: "Probability: stage 2 exam" })).toBeInTheDocument();
    await waitFor(() => expect(api.examReadiness).toHaveBeenCalledWith(subject, 1));
    expect(await screen.findByRole("button", { name: "Start exam" })).toBeDisabled();
    view.unmount();
    shell(
      await DiagnosticPage({
        params: Promise.resolve({ slug: subject }),
        searchParams: Promise.resolve({ stage: "2" }),
      }),
    );
    fireEvent.click(await screen.findByRole("button", { name: "Start diagnostic" }));
    await screen.findByLabelText("Answer to question 1");
    expect(api.startAssessment).toHaveBeenCalledWith(
      subject,
      expect.objectContaining({ mode: "diagnostic", stage_index: 1 }),
    );
    expect(
      screen.getByRole("heading", { level: 1, name: "Probability stage 2 diagnostic" }),
    ).toBeInTheDocument();
  });
  it("does not advertise an exam for an unreleased stage or malformed selector", async () => {
    vi.mocked(api.curriculumIndex).mockResolvedValue(curriculumIndexFixture());
    shell(
      await ExamPage({
        params: Promise.resolve({ slug: subject }),
        searchParams: Promise.resolve({ stage: "2" }),
      }),
    );
    await screen.findByRole("heading", { name: "This stage is a curriculum outline" });
    expect(api.examReadiness).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Start exam" })).not.toBeInTheDocument();
    await expect(
      ExamPage({
        params: Promise.resolve({ slug: subject }),
        searchParams: Promise.resolve({ stage: ["1", "2"] }),
      }),
    ).rejects.toThrow();
  });
  it("keeps dashboard evidence separate per stage and derives released counts", async () => {
    render(<LearningDashboard />);
    const card = screen.getByRole("article", { name: "Probability learning plan" });
    await within(card).findByText("6/6 foundation lessons ready independently");
    await within(card).findByText("0/6 stage 2 lessons ready independently");
    expect(within(card).getByRole("link", { name: `Continue ${title}` })).toHaveAttribute(
      "href",
      `/roadmaps/${subject}/${topic}`,
    );
    expect(within(card).getByRole("link", { name: "Open stage 1 exam readiness" })).toHaveAttribute(
      "href",
      stageHref(subject, "exam", 0),
    );
    expect(within(card).queryByRole("link", { name: "Open stage 2 exam readiness" })).not.toBeInTheDocument();
    expect(
      screen.getByText(/36 authored lessons are available across 6 released stages/),
    ).toBeInTheDocument();
    expect(api.examReadiness).toHaveBeenCalledWith(subject, 1);
  });
  it("preserves subject-wide review responses with null stage scope and the legacy zero request sentinel", async () => {
    const cross = assignment("review");
    expect(publicSession(cross)).toBe(true);
    expect(publicSession({ ...cross, mode: "practice" })).toBe(false);
    expect(publicSession({ ...cross, scope: "stage" })).toBe(false);
    expect(publicSession({ ...assignment(), scope: "roadmap" })).toBe(false);
    expect(publicSession({ ...assignment(), scope: "unknown" })).toBe(false);
    expect(publicSession({ ...assignment(), stage_index: null })).toBe(false);
    expect(publicSession({ ...cross, scope: undefined, stage_index: 0 })).toBe(true);
    expect(validAssessmentScope({ scope: "roadmap", stage_index: null, mode: "study" })).toBe(true);
    shell(<AssessmentPanel roadmapSlug={subject} mode="review" reviewAvailable />);
    fireEvent.click(screen.getByRole("button", { name: "Start review" }));
    const input = await screen.findByLabelText("Answer to question 1");
    fireEvent.change(input, { target: { value: "1/2" } });
    expect(input).toHaveValue("1/2");
    expect(
      screen.getByText("Assigned review scope: Across authored stages in this subject"),
    ).toBeInTheDocument();
    expect(api.startAssessment).toHaveBeenCalledWith(
      subject,
      expect.objectContaining({ mode: "review", stage_index: 0 }),
    );
  });
  it("opens a saved roadmap-wide session without claiming it belongs to stage one", async () => {
    vi.spyOn(api, "resumeAssessment").mockResolvedValue(assignment("review"));
    shell(<AssessmentSessionViewer sessionId="11111111-1111-4111-8111-111111111111" />);
    await screen.findByRole("heading", { level: 1, name: "Targeted retrieval practice" });
    expect(screen.getByText(/probability · review · Across authored stages/)).toBeInTheDocument();
    expect(screen.queryByText(/review · Stage 1/)).not.toBeInTheDocument();
  });
});
