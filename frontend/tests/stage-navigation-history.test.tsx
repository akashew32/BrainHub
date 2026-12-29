import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RoadmapStageList } from "@/components/roadmaps/roadmap-stage-list";
import { RoadmapProgressProvider } from "@/components/roadmaps/roadmap-progress-provider";
import { AssessmentHistory } from "@/components/roadmaps/assessment-history";
import { api } from "@/lib/api";
import type { AssessmentHistoryItem, AssessmentHistoryPage } from "@/lib/curriculum";
import { roadmapMap } from "@/lib/roadmaps";
import { slugifyTopic } from "@/lib/roadmap-utils";
import { curriculumIndexFixture } from "./fixtures/curriculum";

const roadmap = roadmapMap.probability!;
const progress = {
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
function item(overrides: Partial<AssessmentHistoryItem> = {}): AssessmentHistoryItem {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    roadmap_slug: "probability",
    topic_slug: "kolmogorov-axioms",
    scope: "stage",
    stage_index: 1,
    mode: "practice",
    state: "active",
    started_at: "2026-11-13T00:00:00Z",
    completed_at: null,
    expires_at: "2099-01-01T00:00:00Z",
    question_count: 8,
    saved_entries: 1,
    result_available: false,
    result_summary: null,
    questions_available: true,
    open_url: "/roadmaps/sessions/11111111-1111-4111-8111-111111111111",
    study_url: "/roadmaps/probability/kolmogorov-axioms",
    ...overrides,
  };
}
function page(
  items: AssessmentHistoryItem[] = [item()],
  cursor: string | null = null,
): AssessmentHistoryPage {
  return { generated_at: "2026-11-13T00:00:00Z", items, next_cursor: cursor };
}
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}
const choose = (label: string, value: string) =>
  fireEvent.change(screen.getByRole("combobox", { name: label }), { target: { value } });
function stages() {
  return render(
    <RoadmapProgressProvider>
      <RoadmapStageList roadmap={roadmap} />
    </RoadmapProgressProvider>,
  );
}
beforeEach(() => {
  localStorage.clear();
  vi.spyOn(api, "roadmapProgress").mockResolvedValue(progress);
  vi.spyOn(api, "curriculumIndex").mockResolvedValue(
    curriculumIndexFixture([{ slug: "probability", stageIndex: 1 }]),
  );
  vi.spyOn(api, "assessmentSessions").mockResolvedValue(page());
  vi.spyOn(api, "startAssessment");
  vi.spyOn(api, "updateRoadmapProgress");
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("open released-stage navigation with truthful guidance", () => {
  it("links every released second-stage lesson before any earlier lesson is completed", async () => {
    stages();
    const card = screen.getByRole("article", { name: `Stage 2: ${roadmap.stages[1]!.title}` });
    await within(card).findByText("0/6 complete · Authored");
    for (const title of roadmap.stages[1]!.topics)
      expect(within(card).getByRole("link", { name: title })).toHaveAttribute(
        "href",
        `/roadmaps/probability/${slugifyTopic(title)}`,
      );
    expect(within(card).getByText(/Suggested preparation:/)).toBeVisible();
    expect(within(card).getByText(/You can browse released lessons in any order/)).toBeVisible();
    expect(within(card).getByRole("link", { name: "Stage 2 diagnostic" })).toHaveAttribute(
      "href",
      "/roadmaps/probability/diagnostic?stage=2",
    );
    expect(within(card).getByRole("link", { name: "Stage 2 exam · 12 questions" })).toHaveAttribute(
      "href",
      "/roadmaps/probability/exam?stage=2",
    );
    expect(
      within(card).getByText(/server to verify this stage's full independent lesson practice/),
    ).toBeVisible();
    expect(within(card).getByText(/6 authored lessons in this stage · 60 original questions/)).toBeVisible();
    expect(within(card).getByRole("progressbar", { name: "Stage 2 lesson completion" })).toHaveAttribute(
      "aria-valuenow",
      "0",
    );
    expect(
      screen.queryByText(/Complete all six lessons.*to unlock|Stage 2 is locked/),
    ).not.toBeInTheDocument();
    expect(api.startAssessment).not.toHaveBeenCalled();
    expect(api.updateRoadmapProgress).not.toHaveBeenCalled();
  });
  it("keeps outlines browsable and explicit without advertising unreleased assessments or completion", async () => {
    stages();
    const card = screen.getByRole("article", { name: `Stage 3: ${roadmap.stages[2]!.title}` });
    await within(card).findByText("Curriculum outline");
    expect(
      within(card).getByText(/Worked lessons and graded assessments have not been released/),
    ).toBeVisible();
    for (const title of roadmap.stages[2]!.topics)
      expect(within(card).getByRole("link", { name: title })).toHaveAttribute(
        "href",
        `/roadmaps/probability/${slugifyTopic(title)}`,
      );
    expect(within(card).queryByRole("progressbar")).not.toBeInTheDocument();
    expect(within(card).queryByRole("link", { name: /diagnostic|exam ·/i })).not.toBeInTheDocument();
  });
  it("provides a labelled native stage selector and explicit keyboard-operable jump link", async () => {
    stages();
    await screen.findAllByText("0/6 complete · Authored");
    const navigation = screen.getByRole("navigation", { name: "Jump to a curriculum stage" });
    const select = within(navigation).getByRole("combobox", { name: "Jump to stage" });
    expect(select.tagName).toBe("SELECT");
    expect(within(select).getAllByRole("option")).toHaveLength(10);
    choose("Jump to stage", "1");
    const link = within(navigation).getByRole("link", { name: "Go to selected stage" });
    expect(link).toHaveAttribute("href", "#stage-2");
    link.focus();
    expect(link).toHaveFocus();
    expect(document.getElementById("stage-2")).toContainElement(
      screen.getByRole("article", { name: `Stage 2: ${roadmap.stages[1]!.title}` }),
    );
  });
  it("keeps practice and independent scores separate in their actual stage", async () => {
    const base = {
      roadmap_slug: "probability",
      status: "in_progress" as const,
      quiz_attempts: 1,
      time_spent_seconds: 0,
      last_viewed_at: "2026-11-13T00:00:00Z",
      completed_at: null,
    };
    vi.mocked(api.roadmapProgress).mockResolvedValue({
      ...progress,
      items: [
        {
          ...base,
          topic_slug: slugifyTopic(roadmap.stages[0]!.topics[0]!),
          quiz_score: 50,
          independent_score: null,
        },
        {
          ...base,
          topic_slug: slugifyTopic(roadmap.stages[1]!.topics[0]!),
          quiz_score: 100,
          independent_score: 75,
        },
      ],
    });
    stages();
    const first = screen.getByRole("article", { name: `Stage 1: ${roadmap.stages[0]!.title}` }),
      second = screen.getByRole("article", { name: `Stage 2: ${roadmap.stages[1]!.title}` });
    expect(await within(first).findByText("Practice best: 50% · Independent score untracked")).toBeVisible();
    expect(await within(second).findByText("Practice best: 100% · Independent best: 75%")).toBeVisible();
    expect(within(first).queryByText(/Independent best: 75%/)).not.toBeInTheDocument();
  });
  it("does not turn unconfirmed publication availability into outline or assessment claims", async () => {
    vi.mocked(api.curriculumIndex).mockRejectedValueOnce(new Error("Publication unavailable"));
    stages();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Authored lesson availability could not be confirmed",
    );
    expect(screen.getAllByText("Availability unconfirmed")).toHaveLength(10);
    expect(screen.queryByText("Curriculum outline")).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Stage 2 diagnostic" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: roadmap.stages[1]!.topics[0]! })).toHaveAttribute(
      "href",
      `/roadmaps/probability/${slugifyTopic(roadmap.stages[1]!.topics[0]!)}`,
    );
    fireEvent.click(screen.getByRole("button", { name: "Retry curriculum availability" }));
    expect(await screen.findByRole("link", { name: "Stage 2 diagnostic" })).toHaveAttribute(
      "href",
      "/roadmaps/probability/diagnostic?stage=2",
    );
  });
});

describe("owned stage-filtered session history", () => {
  it("sends stage zero explicitly and resets pagination when the selected saved stage changes", async () => {
    vi.mocked(api.assessmentSessions).mockImplementation(async (query) =>
      page([item({ stage_index: query?.stage_index ?? 1 })], query?.cursor ? null : "opaque-next-page"),
    );
    render(<AssessmentHistory />);
    await screen.findByText(/Page 1 · 1 sessions shown/);
    fireEvent.click(screen.getByRole("button", { name: "Next session page" }));
    await screen.findByText(/Page 2 · 1 sessions shown/);
    choose("Session stage", "0");
    await screen.findByText(/Page 1 · 1 sessions shown/);
    expect(api.assessmentSessions).toHaveBeenLastCalledWith(
      expect.objectContaining({ stage_index: 0, cursor: undefined }),
    );
    expect(screen.getByText("Stage 1 · Saved practice session")).toBeVisible();
    expect(screen.getByRole("button", { name: "Previous session page" })).toBeDisabled();
    choose("Session subject", "probability");
    await waitFor(() =>
      expect(api.assessmentSessions).toHaveBeenLastCalledWith(
        expect.objectContaining({ roadmap_slug: "probability", stage_index: 0, cursor: undefined }),
      ),
    );
    expect(screen.getByRole("option", { name: `Stage 2: ${roadmap.stages[1]!.title}` })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: `Stage 10: ${roadmap.stages[9]!.title}` })).toBeInTheDocument();
  });
  it("discards an older stage response and an older stage error after filters change", async () => {
    const first = deferred<AssessmentHistoryPage>(),
      second = deferred<AssessmentHistoryPage>();
    vi.mocked(api.assessmentSessions).mockImplementation((query) =>
      query?.stage_index === 1
        ? Promise.resolve(page([item()]))
        : query?.stage_index === 0
          ? second.promise
          : first.promise,
    );
    render(<AssessmentHistory />);
    choose("Session stage", "0");
    choose("Session stage", "1");
    expect(await screen.findByText("Stage 2 · Saved practice session")).toBeVisible();
    await act(async () => first.resolve(page([item({ id: "old", stage_index: 0 })])));
    await act(async () => second.reject(new Error("Obsolete stage error")));
    expect(screen.queryByText("Stage 1 · Saved practice session")).not.toBeInTheDocument();
    expect(screen.queryByText(/Obsolete stage error/)).not.toBeInTheDocument();
    expect(screen.getByText("Stage 2 · Saved practice session")).toBeVisible();
  });
  it.each(["review", "study"] as const)(
    "clears a stage filter for the roadmap-wide %s mode and explains the scope",
    async (mode) => {
      vi.mocked(api.assessmentSessions).mockImplementation(async (query) =>
        page([
          item(query?.mode === mode ? { mode, scope: "roadmap", stage_index: null, topic_slug: null } : {}),
        ]),
      );
      render(<AssessmentHistory />);
      await screen.findByText(/Page 1/);
      choose("Session stage", "1");
      await waitFor(() =>
        expect(api.assessmentSessions).toHaveBeenLastCalledWith(expect.objectContaining({ stage_index: 1 })),
      );
      choose("Session mode", mode);
      await waitFor(() =>
        expect(api.assessmentSessions).toHaveBeenLastCalledWith(
          expect.objectContaining({ mode, stage_index: undefined, cursor: undefined }),
        ),
      );
      expect(screen.getByRole("combobox", { name: "Session stage" })).toBeDisabled();
      expect(screen.getByRole("combobox", { name: "Session stage" })).toHaveValue("all");
      expect(screen.getByText("Across authored stages · Roadmap-wide session")).toBeVisible();
      expect(screen.queryByText(/Stage 1 · Saved/)).not.toBeInTheDocument();
      const helpId = screen
        .getByRole("combobox", { name: "Session stage" })
        .getAttribute("aria-describedby")!;
      expect(document.getElementById(helpId)).toHaveTextContent(
        "Review and personal study sets span the roadmap",
      );
    },
  );
  it("retains stage choices for historical attempts even if no current curriculum is available", async () => {
    vi.mocked(api.curriculumIndex).mockRejectedValue(new Error("Current publication unavailable"));
    vi.mocked(api.assessmentSessions).mockResolvedValue(
      page([
        item({
          state: "completed",
          result_available: true,
          result_summary: {
            score: 100,
            independent_score: 75,
            correct: 8,
            total: 8,
            passed: true,
            assistance: "assisted",
          },
        }),
      ]),
    );
    render(<AssessmentHistory />);
    await screen.findByText("Stage 2 · Saved practice session");
    choose("Session subject", "probability");
    choose("Session stage", "1");
    expect(await screen.findByRole("link", { name: "View saved result" })).toHaveAttribute(
      "href",
      "/roadmaps/sessions/11111111-1111-4111-8111-111111111111",
    );
    expect(
      screen.getByText(
        /Reserved exam readiness checks that stage's full independent lesson practice separately/,
      ),
    ).toBeVisible();
    expect(api.curriculumIndex).not.toHaveBeenCalled();
  });
  it("serializes a zero-based stage filter without dropping zero or adding it to unfiltered requests", async () => {
    vi.mocked(api.assessmentSessions).mockRestore();
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue({
      ok: true,
      json: async () => page([]),
    } as Response);
    vi.stubGlobal("fetch", fetch);
    await api.assessmentSessions({ stage_index: 0 });
    expect(new URL(String(fetch.mock.calls[0]![0])).searchParams.get("stage_index")).toBe("0");
    await api.assessmentSessions();
    expect(new URL(String(fetch.mock.calls[1]![0])).searchParams.has("stage_index")).toBe(false);
  });
});
