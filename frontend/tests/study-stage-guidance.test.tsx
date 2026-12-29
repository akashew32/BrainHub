import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useEffect, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { StudyStageGuidance } from "@/components/roadmaps/study-stage-guidance";
import { StudyPlanner } from "@/components/roadmaps/study-planner";
import type { StudyGuidance, StudyPlan } from "@/lib/curriculum";
import { api } from "@/lib/api";
import { roadmapMap } from "@/lib/roadmaps";
import { slugifyTopic } from "@/lib/roadmap-utils";
import { stageHref } from "@/lib/curriculum-stages";
import { validStudyGuidance } from "@/lib/study-guidance";

const workspace = vi.hoisted(() => ({ mounts: 0, unmounts: 0 }));
vi.mock("@/components/roadmaps/assessment-panel", () => ({
  AssessmentPanel: function Panel({
    onSessionPhaseChange,
  }: {
    onSessionPhaseChange?: (phase: "active") => void;
  }) {
    const [answer, setAnswer] = useState("");
    useEffect(() => {
      workspace.mounts += 1;
      onSessionPhaseChange?.("active");
      return () => {
        workspace.unmounts += 1;
      };
    }, [onSessionPhaseChange]);
    return (
      <input
        aria-label="Active study answer"
        value={answer}
        onChange={(event) => setAnswer(event.target.value)}
      />
    );
  },
}));
vi.mock("@/components/roadmaps/study-preferences-editor", () => ({
  StudyPreferencesEditor: () => (
    <section aria-label="Your study preferences">Preferences remain independent.</section>
  ),
}));

const SUBJECT = "probability";
function guidance(ready = [0, 0]): StudyGuidance {
  const stages = ready.map((count, index) => ({
    stage_index: index,
    ready_lessons: count,
    required_lessons: 6,
    stage_url: `/roadmaps/${SUBJECT}#stage-${index + 1}`,
    readiness_url: stageHref(SUBJECT, "exam", index),
    lessons: roadmapMap[SUBJECT]!.stages[index]!.topics.slice(count).map((title, position) => ({
      title,
      topic_slug: slugifyTopic(title),
      status: (position === 0 ? "independent_needed" : "practice_needed") as
        "independent_needed" | "practice_needed",
      reason:
        position === 0
          ? "A complete current practice set needs a stronger independent score."
          : "Complete this lesson's full practice set.",
      study_url: `/roadmaps/${SUBJECT}/${slugifyTopic(title)}`,
      best_independent_score: position === 0 ? 62 : null,
    })),
  }));
  return {
    version: 1,
    basis: "owned_current_full_practice",
    pass_score: 75,
    focus_stage_index:
      stages.find((stage) => stage.ready_lessons < stage.required_lessons)?.stage_index ?? null,
    notice:
      "Roadmap order guides practice without limiting lesson browsing. Short sets do not establish readiness.",
    stages,
  };
}
function plan(ready = [0, 0], budget = 5, recommended = true): StudyPlan {
  return {
    generated_at: "2026-12-11T12:00:00Z",
    preferences: {
      goal_minutes: 20,
      session_minutes: budget,
      preferred_roadmap_slug: SUBJECT,
      revision: 0,
      updated_at: null,
    },
    daily_goal: {
      date: "2026-12-11",
      timezone: "UTC",
      goal_seconds: 1200,
      recorded_seconds: 0,
      recorded_sessions: 0,
      unknown_duration_sessions: 0,
      partial_duration_sessions: 0,
      goal_met: false,
    },
    recommendation: recommended
      ? {
          roadmap_slug: SUBJECT,
          budget_minutes: budget,
          estimated_seconds: 240,
          question_count: 3,
          reason_counts: { due: 1, weak: 0, next: 2 },
          reason: "Due recall from any stage comes first, then earlier-stage practice gaps.",
        }
      : null,
    subjects: [{ slug: SUBJECT, due: 1, weak: 0, unseen: 80, guidance: guidance(ready) }],
  };
}
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((done, fail) => {
    resolve = done;
    reject = fail;
  });
  return { promise, resolve, reject };
}
beforeEach(() => {
  localStorage.clear();
  workspace.mounts = 0;
  workspace.unmounts = 0;
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("validated advisory stage guidance", () => {
  it("shows the earliest stage gaps, owned independent evidence and unrestricted later lesson links", () => {
    const current = guidance([6, 0]);
    render(<StudyStageGuidance subject={SUBJECT} guidance={current} loading={false} onRetry={vi.fn()} />);
    expect(screen.getByRole("heading", { name: "Practice guidance: Stage 2" })).toBeVisible();
    expect(
      screen.getByText(/earliest authored stage where complete independent lesson practice is still needed/),
    ).toBeVisible();
    const first = current.stages[1]!.lessons[0]!;
    expect(screen.getByRole("link", { name: first.title })).toHaveAttribute("href", first.study_url);
    expect(screen.getByText(/Best verified independent score on full lesson practice: 62%/)).toBeVisible();
    expect(screen.getByRole("link", { name: "Check Stage 2 readiness" })).toHaveAttribute(
      "href",
      "/roadmaps/probability/exam?stage=2",
    );
    fireEvent.click(screen.getByText("All authored stage summaries and browsing links"));
    expect(screen.getByRole("link", { name: "Browse Stage 1 lessons" })).toHaveAttribute(
      "href",
      `/roadmaps/${SUBJECT}/${slugifyTopic(roadmapMap[SUBJECT]!.stages[0]!.topics[0]!)}`,
    );
    expect(screen.getByRole("link", { name: "Browse Stage 2 lessons" })).toBeVisible();
  });
  it("does not turn missing or inconsistent legacy metadata into zero progress or confirmed completion", () => {
    const retry = vi.fn();
    const view = render(
      <StudyStageGuidance subject={SUBJECT} guidance={undefined} loading={false} onRetry={retry} />,
    );
    expect(screen.getByRole("heading", { name: "Stage guidance is unconfirmed" })).toBeVisible();
    expect(screen.queryByText(/0\/6 lessons ready/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Refresh stage guidance" }));
    expect(retry).toHaveBeenCalledOnce();
    view.rerender(
      <StudyStageGuidance
        subject={SUBJECT}
        guidance={{ ...guidance(), focus_stage_index: 1 }}
        loading
        onRetry={retry}
      />,
    );
    expect(screen.getByRole("button", { name: "Refresh stage guidance" })).toBeDisabled();
    expect(screen.getByText("Loading verified stage guidance…")).toBeVisible();
  });
  it("labels complete stages without claiming that recall or future learning is finished", () => {
    render(
      <StudyStageGuidance subject={SUBJECT} guidance={guidance([6, 6])} loading={false} onRetry={vi.fn()} />,
    );
    expect(
      screen.getByRole("heading", { name: "All authored stages have verified lesson practice" }),
    ).toBeVisible();
    expect(screen.getByText(/Due recall can still be recommended/)).toBeVisible();
    expect(screen.queryByRole("list", { name: "Lessons needing full practice" })).not.toBeInTheDocument();
  });
  it("keeps untracked assistance evidence distinct from an independently measured zero score", () => {
    const current = guidance();
    const lesson = current.stages[0]!.lessons[0]!;
    lesson.status = "untracked";
    lesson.best_independent_score = null;
    lesson.reason = "Past hint use is untracked. Complete a fresh full lesson practice set.";
    render(<StudyStageGuidance subject={SUBJECT} guidance={current} loading={false} onRetry={vi.fn()} />);
    expect(screen.getByText("Past assistance evidence is untracked")).toBeVisible();
    expect(screen.getByText(lesson.reason)).toBeVisible();
    expect(screen.queryByText(/Best verified independent score/)).not.toBeInTheDocument();
  });
  it("rejects invalid stage identity, ownership-basis claims, score gaps and unsafe or mismatched links", () => {
    const original = guidance();
    expect(validStudyGuidance(original, SUBJECT)).toBe(true);
    expect(validStudyGuidance({ ...original, basis: "client_progress_claim" }, SUBJECT)).toBe(false);
    expect(validStudyGuidance({ ...original, focus_stage_index: 1 }, SUBJECT)).toBe(false);
    const changes: Array<(copy: StudyGuidance) => void> = [
      (copy) => {
        copy.stages.shift();
        copy.focus_stage_index = 1;
      },
      (copy) => {
        copy.stages[1]!.stage_index = 0;
      },
      (copy) => {
        copy.stages[0]!.ready_lessons = 6;
      },
      (copy) => {
        copy.stages[0]!.lessons[0]!.study_url = "javascript:alert(1)";
      },
      (copy) => {
        copy.stages[0]!.lessons[0]!.best_independent_score = 100;
      },
      (copy) => {
        copy.stages[0]!.lessons[0]!.topic_slug = copy.stages[1]!.lessons[0]!.topic_slug;
      },
      (copy) => {
        copy.stages[0]!.lessons[1] = copy.stages[0]!.lessons[0]!;
      },
      (copy) => {
        copy.stages[1]!.readiness_url = "/roadmaps/probability/exam";
      },
    ];
    for (const change of changes) {
      const copy = structuredClone(original);
      change(copy);
      expect(validStudyGuidance(copy, SUBJECT)).toBe(false);
    }
  });
});

describe("study guidance refresh isolation", () => {
  it("preserves the active workspace, raw answer, focus and frozen budget through loading, outage and a new focus stage", async () => {
    const pending = deferred<StudyPlan>();
    vi.spyOn(api, "studyPlan")
      .mockResolvedValueOnce(plan())
      .mockReturnValueOnce(pending.promise)
      .mockResolvedValueOnce(plan([6, 0], 10));
    render(<StudyPlanner />);
    await screen.findByRole("heading", { name: "Practice guidance: Stage 1" });
    fireEvent.click(screen.getByRole("button", { name: "Open recommended study set" }));
    const answer = await screen.findByRole("textbox", { name: "Active study answer" });
    fireEvent.change(answer, { target: { value: "1/" } });
    answer.focus();
    fireEvent.click(screen.getByRole("button", { name: "Refresh study preview" }));
    await screen.findByText("Refreshing stage guidance; the previous verified preview is shown.");
    expect(screen.getByRole("textbox", { name: "Active study answer" })).toBe(answer);
    await act(async () => pending.reject(new Error("Evidence offline")));
    expect(await screen.findByText(/Study preview unavailable. Evidence offline/)).toBeVisible();
    expect(screen.getByRole("textbox", { name: "Active study answer" })).toBe(answer);
    expect(answer).toHaveValue("1/");
    expect(answer).toHaveFocus();
    fireEvent.click(screen.getByRole("button", { name: "Retry study preview" }));
    await screen.findByRole("heading", { name: "Practice guidance: Stage 2" });
    expect(screen.getByRole("textbox", { name: "Active study answer" })).toBe(answer);
    expect(answer).toHaveValue("1/");
    expect(answer).toHaveFocus();
    expect(screen.getByText("Current set: Probability · 5-minute estimated budget")).toBeVisible();
    expect(screen.getByRole("button", { name: "Use preview for the next set" })).toBeDisabled();
    expect(workspace.mounts).toBe(1);
    expect(workspace.unmounts).toBe(0);
  });
  it("retains full-practice guidance when there is no eligible short set to allocate", async () => {
    vi.spyOn(api, "studyPlan").mockResolvedValue(plan([0, 0], 5, false));
    render(<StudyPlanner />);
    expect(await screen.findByText(/No study set is available for these options/)).toBeVisible();
    expect(screen.getByRole("heading", { name: "Practice guidance: Stage 1" })).toBeVisible();
    expect(
      within(screen.getByRole("list", { name: "Lessons needing full practice" })).getAllByRole("link"),
    ).toHaveLength(6);
  });
  it("allows a legacy preview to remain usable while its stage guidance is explicitly unconfirmed", async () => {
    const legacy = plan();
    delete legacy.subjects[0]!.guidance;
    vi.spyOn(api, "studyPlan").mockResolvedValue(legacy);
    render(<StudyPlanner />);
    await screen.findByRole("heading", { name: "Stage guidance is unconfirmed" });
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Open recommended study set" })).toBeEnabled(),
    );
    expect(screen.queryByText(/0\/6 lessons ready independently/)).not.toBeInTheDocument();
  });
});
