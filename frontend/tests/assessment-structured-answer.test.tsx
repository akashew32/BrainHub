import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AssessmentPanel } from "@/components/roadmaps/assessment-panel";
import { RoadmapProgressProvider } from "@/components/roadmaps/roadmap-progress-provider";
import type { AssessmentSession } from "@/lib/curriculum";

const topic = "vector-arithmetic-and-linear-combinations";
const id = "00000000-0000-4000-8000-000000000036";
const base = `brainhub:assessment:v2:linear-algebra:practice:${topic}`;
const selectedKey = `${base}:session-${id}`;
function session(kind: "vector" | "matrix", raw: string, ttl = 7200): AssessmentSession {
  return {
    id,
    mode: "practice",
    roadmap_slug: "linear-algebra",
    topic_slug: topic,
    stage_index: 0,
    scope: "stage",
    state: "active",
    expires_at: "2099-01-01T00:00:00Z",
    server_now: "2026-11-12T12:00:00Z",
    expires_in_seconds: ttl,
    pass_score: 75,
    hint_usage: {},
    draft: { answers: [{ question_id: "structured", answer: raw }], revision: 3, time_spent_seconds: 4 },
    questions: [
      {
        id: "structured",
        kind,
        math_input_version: 1,
        prompt: "Enter your expressions using dimensions justified by the problem.",
        concept: "Structured notation",
        difficulty: "core",
        topic_slug: topic,
        lesson_title: "Frozen lesson",
        hints: [],
        hint_count: 0,
      },
    ],
  };
}
function cache(value: AssessmentSession, raw: string, revision: number) {
  return JSON.stringify({
    version: 2,
    sessionId: value.id,
    roadmapSlug: value.roadmap_slug,
    topicSlug: topic,
    stageIndex: 0,
    mode: "practice",
    answers: { structured: raw },
    startedAt: Date.now(),
    revision,
    session: value,
  });
}
function response(body: unknown, status = 200) {
  return { ok: status === 200, status, json: async () => body };
}
type Reply = ReturnType<typeof response>;
function mockApi(value: AssessmentSession, submit?: () => Promise<Reply>) {
  const mock = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    if (url.endsWith("/roadmaps/progress")) return response({ items: [], summary: {} });
    if (url.endsWith("/assessments/" + id)) return response(value);
    if (url.endsWith("/draft")) return response({ ...value, draft: JSON.parse(String(init?.body)) });
    if (url.endsWith("/submit")) {
      if (submit) return submit();
      const raw = JSON.parse(String(init?.body)).answers[0].answer;
      return response({
        session_id: id,
        mode: "practice",
        score: 100,
        passed: true,
        correct: 1,
        total: 1,
        progress: null,
        feedback: [
          {
            question_id: "structured",
            prompt: value.questions[0]!.prompt,
            concept: "Structured notation",
            correct: true,
            submitted_answer: raw,
            expected_answer: [[0.5], [Math.sqrt(2)]],
            solution: "Frozen saved explanation.",
            topic_slug: topic,
          },
        ],
      });
    }
    throw new Error("Unexpected structured-answer request: " + url);
  });
  vi.stubGlobal("fetch", mock);
  return mock;
}
async function mount(value: AssessmentSession) {
  let view!: ReturnType<typeof render>;
  await act(async () => {
    view = render(
      <RoadmapProgressProvider>
        <AssessmentPanel
          roadmapSlug="linear-algebra"
          topicSlug={topic}
          mode="practice"
          stageIndex={0}
          selectedSession={value}
          selectedReceivedAt={performance.now()}
        />
      </RoadmapProgressProvider>,
    );
  });
  return view;
}
function open(kind: "vector" | "matrix") {
  fireEvent.click(screen.getByRole("button", { name: `Open ${kind} grid for Question 1` }));
}
function saved() {
  return JSON.parse(localStorage.getItem(selectedKey)!);
}
function submissions(mock: ReturnType<typeof mockApi>) {
  return mock.mock.calls.filter(([url]) => String(url).endsWith("/submit"));
}
beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("structured notation inside a real saved assessment", () => {
  it("opens the newest recovered raw draft without replacing it or incrementing its revision, including after remount", async () => {
    const value = session("vector", "[1,2]");
    const raw = ' [ 1/3 , "sqrt(2)" ] ';
    localStorage.setItem(base, cache(value, "[7,8]", 7));
    localStorage.setItem(selectedKey, cache(value, raw, 9));
    const mock = mockApi(value);
    let view = await mount(value);
    expect(screen.getByRole("textbox", { name: "Answer to question 1" })).toHaveValue(raw);
    open("vector");
    expect(screen.getByRole("textbox", { name: "Question 1 vector entry 1" })).toHaveValue(" 1/3 ");
    fireEvent.change(screen.getByRole("textbox", { name: "Question 1 vector entry 1" }), {
      target: { value: "sqrt(" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Cancel grid edits" }));
    expect(saved().revision).toBe(9);
    expect(saved().answers.structured).toBe(raw);
    view.unmount();
    view = await mount(value);
    expect(screen.getByRole("textbox", { name: "Answer to question 1" })).toHaveValue(raw);
    // Existing time-recording cleanup may advance the saved revision on unmount.
    // Opening the grid must leave that recovered revision unchanged.
    const recoveredRevision = saved().revision;
    expect(recoveredRevision).toBeGreaterThanOrEqual(9);
    open("vector");
    expect(screen.getByRole("textbox", { name: "Question 1 vector entry 1" })).toHaveValue(" 1/3 ");
    expect(saved().revision).toBe(recoveredRevision);
    expect(submissions(mock)).toHaveLength(0);
    view.unmount();
  });

  it("applies exact matrix source expressions through the existing raw draft and submits them only on explicit Submit", async () => {
    const value = session("matrix", "1/2; sqrt(2)");
    const mock = mockApi(value);
    await mount(value);
    open("matrix");
    fireEvent.change(screen.getByRole("textbox", { name: "Question 1 matrix row 1 column 1" }), {
      target: { value: " 1 / 2 " },
    });
    fireEvent.change(screen.getByRole("textbox", { name: "Question 1 matrix row 2 column 1" }), {
      target: { value: "sqrt(2)" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Apply grid to answer" }));
    const raw = "[[ 1 / 2 ],[sqrt(2)]]";
    expect(screen.getByRole("textbox", { name: "Answer to question 1" })).toHaveValue(raw);
    expect(screen.getByRole("textbox", { name: "Answer to question 1" })).toHaveFocus();
    expect(saved().answers.structured).toBe(raw);
    expect(saved().revision).toBe(4);
    expect(submissions(mock)).toHaveLength(0);
    expect(screen.queryByText("100% · 1/1 correct")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Submit practice" }));
    await screen.findByText("100% · 1/1 correct");
    expect(submissions(mock)).toHaveLength(1);
    expect(JSON.parse(String(submissions(mock)[0]![1]?.body)).answers).toEqual([
      { question_id: "structured", answer: raw },
    ]);
  });

  it("requires fresh review when the actual raw answer changes, preserving both independent raw and dirty grid drafts", async () => {
    const value = session("vector", "[1,2]");
    const mock = mockApi(value);
    await mount(value);
    open("vector");
    const first = screen.getByRole("textbox", { name: "Question 1 vector entry 1" });
    fireEvent.change(first, { target: { value: "1/3" } });
    const raw = screen.getByRole("textbox", { name: "Answer to question 1" });
    fireEvent.change(raw, { target: { value: "[9,8]" } });
    expect(screen.getByRole("button", { name: "Apply grid to answer" })).toBeDisabled();
    expect(first).toHaveValue("1/3");
    expect(saved().answers.structured).toBe("[9,8]");
    fireEvent.click(screen.getByRole("button", { name: "Keep grid and review replacement" }));
    fireEvent.change(raw, { target: { value: " [7,6] " } });
    expect(screen.getByRole("button", { name: "Apply grid to answer" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Cancel grid edits" }));
    expect(raw).toHaveValue(" [7,6] ");
    expect(saved().answers.structured).toBe(" [7,6] ");
    expect(submissions(mock)).toHaveLength(0);
  });

  it("submits saved raw rather than unapplied partial cells, blocks grid changes while pending and retains them after failure", async () => {
    let resolve!: (reply: Reply) => void;
    const pending = new Promise<Reply>((done) => {
      resolve = done;
    });
    const value = session("vector", "[1/2,sqrt(2)]");
    const mock = mockApi(value, () => pending);
    await mount(value);
    open("vector");
    const cell = screen.getByRole("textbox", { name: "Question 1 vector entry 1" });
    fireEvent.change(cell, { target: { value: "sqrt(" } });
    fireEvent.click(screen.getByRole("button", { name: "Submit practice" }));
    await waitFor(() => expect(submissions(mock)).toHaveLength(1));
    expect(JSON.parse(String(submissions(mock)[0]![1]?.body)).answers).toEqual([
      { question_id: "structured", answer: "[1/2,sqrt(2)]" },
    ]);
    expect(cell).toBeDisabled();
    expect(screen.getByRole("button", { name: "Apply grid to answer" })).toBeDisabled();
    fireEvent.change(cell, { target: { value: "999" } });
    expect(cell).toHaveValue("sqrt(");
    await act(async () => {
      resolve(response({ detail: "Submission unavailable; retry." }, 503));
    });
    await screen.findByText("Submission unavailable; retry.");
    expect(cell).toBeEnabled();
    expect(cell).toHaveValue("sqrt(");
    expect(saved().answers.structured).toBe("[1/2,sqrt(2)]");
    fireEvent.click(screen.getByRole("button", { name: "Apply grid to answer" }));
    expect(cell).toHaveFocus();
    expect(cell).toHaveAttribute("aria-invalid", "true");
    expect(submissions(mock)).toHaveLength(1);
  });

  it("preserves the saved raw answer on expiry and cannot apply an unapplied grid into the closed session", async () => {
    vi.useFakeTimers({
      toFake: ["Date", "setTimeout", "clearTimeout", "setInterval", "clearInterval", "performance"],
    });
    const raw = " [1/2, sqrt(2)] ";
    const value = session("vector", raw, 1);
    const mock = mockApi(value);
    await mount(value);
    open("vector");
    fireEvent.change(screen.getByRole("textbox", { name: "Question 1 vector entry 1" }), {
      target: { value: "7/9" },
    });
    expect(screen.getByText(/Cancel or closing this assessment discards unapplied grid edits/)).toBeVisible();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(
      screen.getByLabelText("Saved answers from closed assessment").querySelector("pre")?.textContent,
    ).toBe(raw);
    expect(screen.queryByRole("button", { name: "Apply grid to answer" })).not.toBeInTheDocument();
    expect(saved().answers.structured).toBe(raw);
    expect(saved().session.state).toBe("expired");
    expect(submissions(mock)).toHaveLength(0);
  });

  it("keeps invalid restored notation untouched and requires learner-chosen blank dimensions before replacing it", async () => {
    const raw = "[[1/2, sqrt(]]";
    const value = session("matrix", raw);
    const mock = mockApi(value);
    await mount(value);
    open("matrix");
    expect(screen.getByRole("textbox", { name: "Rows (1–8)" })).toHaveValue("");
    expect(screen.getByRole("textbox", { name: "Columns (1–8)" })).toHaveValue("");
    expect(screen.getByRole("button", { name: "Start blank grid" })).toBeDisabled();
    expect(screen.getByRole("textbox", { name: "Answer to question 1" })).toHaveValue(raw);
    fireEvent.change(screen.getByRole("textbox", { name: "Rows (1–8)" }), { target: { value: "1" } });
    fireEvent.change(screen.getByRole("textbox", { name: "Columns (1–8)" }), { target: { value: "1" } });
    fireEvent.click(screen.getByRole("button", { name: "Start blank grid" }));
    expect(saved().answers.structured).toBe(raw);
    const cell = screen.getByRole("textbox", { name: "Question 1 matrix row 1 column 1" });
    expect(cell).toHaveValue("");
    fireEvent.change(cell, { target: { value: "pi/3" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply grid to answer" }));
    expect(saved().answers.structured).toBe("[[pi/3]]");
    expect(submissions(mock)).toHaveLength(0);
  });
});
