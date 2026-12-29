import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AssessmentPanel, publicSession } from "@/components/roadmaps/assessment-panel";
import { AssessmentHistory } from "@/components/roadmaps/assessment-history";
import { MistakeReview } from "@/components/roadmaps/mistake-review";
import { ReviewScopeControls } from "@/components/roadmaps/review-scope-controls";
import { RoadmapProgressProvider } from "@/components/roadmaps/roadmap-progress-provider";
import type { AssessmentResult, AssessmentSession, ReviewFilters, ReviewItem } from "@/lib/curriculum";
import { readReviewStartIntent, reviewFilterKey, validReviewSelection } from "@/lib/review-selection";

const scope = "brainhub:assessment:v2:probability:review:stage-0",
  intentKey = scope.replace("brainhub:assessment:v2:", "brainhub:assessment-start:v1:");
const filters: ReviewFilters = {
  stage_index: 1,
  topic_slug: "conditional-probability",
  concept: "Conditional probability",
};
type StartBody = { request_id: string; review_filters?: ReviewFilters };
function assignment(body: StartBody): AssessmentSession {
  return {
    id: "focused-assignment",
    request_id: body.request_id,
    mode: "review",
    roadmap_slug: "probability",
    topic_slug: null,
    scope: "roadmap",
    stage_index: null,
    expires_at: "2099-01-01T00:00:00Z",
    pass_score: 75,
    state: "active",
    hint_usage: {},
    ...(body.review_filters
      ? {
          review_selection: {
            version: 1,
            filters: body.review_filters,
            label: "Stage 2 · Conditional probability",
            question_count: 1,
            notice: "Focused review does not complete lessons or unlock exams.",
          },
        }
      : {}),
    questions: [
      {
        id: "conditional",
        kind: "number",
        prompt: "Find the conditional probability.",
        hints: [],
        hint_count: 2,
        concept: "Conditional probability",
        difficulty: "core",
        topic_slug: "conditional-probability",
        lesson_title: "Conditional probability",
      },
    ],
  };
}
function result(session: AssessmentSession): AssessmentResult {
  return {
    session_id: session.id,
    mode: "review",
    score: 100,
    passed: true,
    correct: 1,
    total: 1,
    progress: null,
    feedback: [
      {
        question_id: "conditional",
        prompt: session.questions[0].prompt,
        concept: "Conditional probability",
        correct: true,
        submitted_answer: "1/2",
        expected_answer: 0.5,
        solution: "The restricted sample space gives one half.",
        topic_slug: "conditional-probability",
      },
    ],
  };
}
function response(payload: unknown, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => payload };
}
function mockApi(start?: (body: StartBody) => Promise<ReturnType<typeof response>>) {
  let current: AssessmentSession | null = null;
  const calls: StartBody[] = [];
  const mock = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    if (url.endsWith("/progress")) return response({ items: [], summary: {} });
    if (url.endsWith("/review-plan"))
      return response({
        generated_at: "2026-09-01T00:00:00Z",
        policy: {
          version: 1,
          interval_days: [1, 3, 7, 14, 30, 60, 90],
          session_limit: 8,
          timezone: "UTC",
          early_practice_advances: false,
        },
        summary: {
          due: 1,
          scheduled: 0,
          tracked: 1,
          unseen: 47,
          reviewed_today: 0,
          independent_today: 0,
          next_due_at: null,
        },
        subjects: [{ slug: "probability", due: 1, scheduled: 0, tracked: 1, unseen: 47, next_due_at: null }],
        items: [item],
        upcoming: [],
      });
    if (url.endsWith("/assessments") && init?.method === "POST") {
      const body = JSON.parse(String(init.body)) as StartBody;
      calls.push(body);
      const value = start ? await start(body) : response(assignment(body));
      if (value.ok) current = (await value.json()) as AssessmentSession;
      return value;
    }
    if (url.endsWith("/draft")) return response({ ...current, draft: JSON.parse(String(init?.body)) });
    if (url.endsWith("/submit") && current) {
      current = { ...current, state: "completed", result: result(current) };
      return response(current.result);
    }
    if (url.endsWith("/focused-assignment") && current) return response(current);
    throw new Error("Unexpected focused review request: " + url);
  });
  vi.stubGlobal("fetch", mock);
  return { mock, calls };
}
function panel(value: ReviewFilters = {}, available = true) {
  return (
    <RoadmapProgressProvider>
      <AssessmentPanel
        roadmapSlug="probability"
        mode="review"
        reviewFilters={value}
        reviewAvailable={available}
      />
    </RoadmapProgressProvider>
  );
}
const item: ReviewItem = {
  question_id: "conditional",
  roadmap_slug: "probability",
  stage_index: 1,
  topic_slug: "conditional-probability",
  lesson_title: "Conditional probability",
  concept: "Conditional probability",
  last_correct: false,
  attempts: 1,
  last_attempt_at: "2026-09-01T00:00:00Z",
  due_at: "2026-09-01T00:00:00Z",
  reason: "Recall is due.",
  prompt: "A probability question",
  status: "mistake",
  independent_streak: 0,
  interval_days: 0,
  is_due: true,
  last_hints_used: 0,
};

beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
describe("focused retrieval recovery", () => {
  it.each([false, true])(
    "recovers the actual generated cache after remount (legacy missing scope: %s)",
    async (legacy) => {
      const { calls } = mockApi();
      const view = render(panel(filters));
      fireEvent.click(await screen.findByRole("button", { name: "Start review" }));
      const input = await screen.findByRole("textbox", { name: "Answer to question 1" });
      fireEvent.change(input, { target: { value: "[1/" } });
      const saved = JSON.parse(localStorage.getItem(scope)!);
      expect(saved.session.scope).toBe("roadmap");
      expect(saved.session.stage_index).toBeNull();
      expect(publicSession(saved.session)).toBe(true);
      if (legacy) {
        delete saved.session.scope;
        localStorage.setItem(scope, JSON.stringify(saved));
      }
      view.unmount();
      render(panel({ stage_index: 0 }));
      expect(await screen.findByRole("textbox", { name: "Answer to question 1" })).toHaveValue("[1/");
      expect(screen.getByText("Assigned review scope: Stage 2 · Conditional probability")).toBeVisible();
      expect(calls).toHaveLength(1);
    },
  );
  it("connects actual review-page controls to the next request without replacing current raw work", async () => {
    const { calls } = mockApi();
    render(
      <RoadmapProgressProvider>
        <MistakeReview />
      </RoadmapProgressProvider>,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Open Probability review" }));
    fireEvent.change(screen.getByLabelText("Review stage"), { target: { value: "1" } });
    fireEvent.click(await screen.findByRole("button", { name: "Start review" }));
    const answer = await screen.findByRole("textbox", { name: "Answer to question 1" });
    fireEvent.change(answer, { target: { value: "1/" } });
    fireEvent.change(screen.getByLabelText("Review topic"), { target: { value: "conditional-probability" } });
    expect(answer).toHaveValue("1/");
    expect(calls).toHaveLength(1);
    expect(calls[0].review_filters).toEqual({ stage_index: 1 });
    expect(screen.getByLabelText("Review topic")).toHaveValue("conditional-probability");
  });
  it("sends canonical filters, freezes the displayed scope, and preserves a partial raw answer on filter changes", async () => {
    const { calls } = mockApi(),
      view = render(panel(filters));
    fireEvent.click(await screen.findByRole("button", { name: "Start review" }));
    const answer = await screen.findByRole("textbox", { name: "Answer to question 1" });
    fireEvent.change(answer, { target: { value: "1/" } });
    view.rerender(panel({ stage_index: 0 }, false));
    expect(screen.getByText(/No questions are due in the selected next-review scope/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Submit review" })).toBeEnabled();
    expect(answer).toHaveValue("1/");
    expect(calls).toHaveLength(1);
    expect(calls[0].review_filters).toEqual(filters);
    expect(screen.getByText("Assigned review scope: Stage 2 · Conditional probability")).toBeInTheDocument();
    expect(screen.getByText(/Next set: Stage 1/)).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem(scope)!).session.review_selection.filters).toEqual(filters);
  });
  it("keeps completed feedback visible when next-set filters change, and starts the next scope only explicitly", async () => {
    const { calls } = mockApi(),
      view = render(panel(filters));
    fireEvent.click(await screen.findByRole("button", { name: "Start review" }));
    fireEvent.change(await screen.findByRole("textbox", { name: "Answer to question 1" }), {
      target: { value: "1/2" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Submit review" }));
    await screen.findByRole("heading", { name: "Your assessment results" });
    view.rerender(panel({ stage_index: 0 }));
    expect(screen.getByRole("heading", { name: "Your assessment results" })).toBeInTheDocument();
    expect(calls).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Start another session" }));
    await waitFor(() => expect(calls).toHaveLength(2));
    expect(calls[1].review_filters).toEqual({ stage_index: 0 });
  });
  it("retries a lost start with its original filters even after controls change", async () => {
    let count = 0;
    const { calls } = mockApi(async (body) => {
      if (++count === 1) throw new TypeError("Connection interrupted");
      return response(assignment(body));
    });
    const view = render(panel(filters));
    fireEvent.click(await screen.findByRole("button", { name: "Start review" }));
    await screen.findByRole("button", { name: "Retry opening saved assignment" });
    view.rerender(panel({ stage_index: 0 }));
    fireEvent.click(screen.getByRole("button", { name: "Retry opening saved assignment" }));
    await screen.findByRole("textbox", { name: "Answer to question 1" });
    expect(calls).toHaveLength(2);
    expect(calls[1]).toEqual(calls[0]);
    expect(calls[1].review_filters).toEqual(filters);
  });
  it("recovers a pending filtered start after reload without replacing its request identity", async () => {
    const request_id = "00000000-0000-4000-8000-000000000033";
    localStorage.setItem(
      intentKey,
      JSON.stringify({
        version: 1,
        request_id,
        scope: scope + ":review-" + reviewFilterKey(filters),
        review_filters: filters,
      }),
    );
    const { calls } = mockApi();
    render(panel({ stage_index: 0 }));
    fireEvent.click(await screen.findByRole("button", { name: "Retry opening saved assignment" }));
    await screen.findByRole("textbox", { name: "Answer to question 1" });
    expect(calls[0]).toMatchObject({ request_id, review_filters: filters });
    expect(localStorage.getItem(intentKey)).toBeNull();
  });
  it("recovers an active assignment's frozen scope and raw device answer independent of the new default filter", async () => {
    const saved = assignment({ request_id: "00000000-0000-4000-8000-000000000033", review_filters: filters });
    localStorage.setItem(
      scope,
      JSON.stringify({
        version: 2,
        sessionId: saved.id,
        roadmapSlug: "probability",
        topicSlug: null,
        stageIndex: 0,
        mode: "review",
        answers: { conditional: "1/" },
        startedAt: Date.now(),
        revision: 2,
        session: saved,
      }),
    );
    const mock = vi.fn(async (input: string | URL | Request, init?: RequestInit) =>
      String(input).endsWith("/progress")
        ? response({ items: [], summary: {} })
        : String(input).endsWith("/draft")
          ? response({ ...saved, draft: JSON.parse(String(init?.body)) })
          : response(saved),
    );
    vi.stubGlobal("fetch", mock);
    render(panel({ stage_index: 0 }));
    expect(await screen.findByRole("textbox", { name: "Answer to question 1" })).toHaveValue("1/");
    expect(screen.getByText(/Assigned review scope: Stage 2/)).toBeInTheDocument();
  });
  it("recovers a focused expired assignment with its raw response and truthful frozen scope", async () => {
    mockApi();
    const saved: AssessmentSession = {
      ...assignment({ request_id: "00000000-0000-4000-8000-000000000033", review_filters: filters }),
      state: "expired",
      expires_at: "2026-09-01T00:00:00Z",
      expires_in_seconds: 0,
      draft: { answers: [{ question_id: "conditional", answer: "1/" }], revision: 2, time_spent_seconds: 10 },
    };
    render(
      <RoadmapProgressProvider>
        <AssessmentPanel
          roadmapSlug="probability"
          mode="review"
          selectedSession={saved}
          reviewFilters={{ stage_index: 0 }}
        />
      </RoadmapProgressProvider>,
    );
    expect(await screen.findByText(/This attempt is closed/)).toBeInTheDocument();
    expect(screen.getByText("1/")).toBeInTheDocument();
    expect(screen.getByText("Assigned review scope: Stage 2 · Conditional probability")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Submit review" })).not.toBeInTheDocument();
  });
  it("does not interpret the legacy review stage-zero sentinel as a stage-one assignment", async () => {
    mockApi();
    render(panel());
    fireEvent.click(await screen.findByRole("button", { name: "Start review" }));
    await screen.findByRole("textbox", { name: "Answer to question 1" });
    expect(
      screen.getByText("Assigned review scope: Across authored stages in this subject"),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Assigned review scope: Stage 1/)).not.toBeInTheDocument();
  });
});

describe("scope validation and retrieval controls", () => {
  it("keeps a selected scope visible after its questions are no longer due", () => {
    const change = vi.fn(),
      view = render(<ReviewScopeControls items={[item]} filters={filters} onChange={change} />);
    expect(screen.getByLabelText("Review stage")).toHaveValue("1");
    view.rerender(<ReviewScopeControls items={[]} filters={filters} onChange={change} />);
    expect(screen.getByLabelText("Review topic")).toHaveValue("conditional-probability");
    expect(screen.getByLabelText("Review concept")).toHaveValue("Conditional probability");
    expect(screen.getByRole("status")).toHaveTextContent("0 due questions");
    fireEvent.change(screen.getByLabelText("Review stage"), { target: { value: "" } });
    expect(change).toHaveBeenCalledWith({});
  });
  it("whitelists public metadata and rejects corrupt filter, count and cross-mode scope data", () => {
    const session = assignment({
      request_id: "00000000-0000-4000-8000-000000000033",
      review_filters: filters,
    });
    expect(publicSession(session)).toBe(true);
    expect(validReviewSelection({ ...session.review_selection, private_answer: "secret" })).toBe(false);
    expect(
      publicSession({ ...session, review_selection: { ...session.review_selection, question_count: 2 } }),
    ).toBe(false);
    expect(publicSession({ ...session, mode: "study" })).toBe(false);
    expect(validReviewSelection({ ...session.review_selection, filters: { stage_index: true } })).toBe(false);
    localStorage.setItem(
      intentKey,
      JSON.stringify({
        version: 1,
        request_id: session.request_id,
        scope: scope + ":review-" + reviewFilterKey(filters),
        review_filters: { stage_index: true },
      }),
    );
    expect(readReviewStartIntent(intentKey, scope)).toBeNull();
  });
  it("shows the frozen targeted scope in history instead of a stage-zero sentinel", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        response({
          items: [
            {
              id: "focused",
              roadmap_slug: "probability",
              topic_slug: null,
              scope: "roadmap",
              stage_index: null,
              mode: "review",
              state: "active",
              started_at: "2026-09-01T00:00:00Z",
              completed_at: null,
              expires_at: "2099-01-01T00:00:00Z",
              question_count: 1,
              saved_entries: 1,
              result_available: false,
              result_summary: null,
              questions_available: true,
              open_url: "/roadmaps/sessions/focused",
              study_url: null,
              review_selection: assignment({ request_id: "id", review_filters: filters }).review_selection,
            },
          ],
          next_cursor: null,
          generated_at: "2026-09-01T00:00:00Z",
        }),
      ),
    );
    render(<AssessmentHistory />);
    expect(
      await screen.findByText("Retrieval practice · Stage 2 · Conditional probability"),
    ).toBeInTheDocument();
  });
});
