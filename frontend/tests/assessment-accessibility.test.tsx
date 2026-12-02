import { useCallback, useState } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AssessmentPanel } from "@/components/roadmaps/assessment-panel";
import { QuestionHints } from "@/components/roadmaps/question-hints";
import { RoadmapProgressProvider } from "@/components/roadmaps/roadmap-progress-provider";
import { api } from "@/lib/api";
import type { AssessmentResult, AssessmentSession, HintReveal, MathQuestion } from "@/lib/curriculum";

const topic = "vector-arithmetic-and-linear-combinations";
const questions: MathQuestion[] = [
  {
    id: "number-focus",
    kind: "number",
    prompt: "What is half of one?",
    concept: "Fractions",
    difficulty: "foundation",
    hints: [],
    hint_count: 2,
    topic_slug: topic,
    lesson_title: "Vectors",
  },
  {
    id: "choice-focus",
    kind: "choice",
    prompt: "Which vector is the zero vector?",
    choices: ["The vector with every coordinate zero", "A vector with every coordinate one"],
    concept: "Zero vectors",
    difficulty: "foundation",
    hints: [],
    topic_slug: topic,
    lesson_title: "Vectors",
  },
  {
    id: "proof-focus",
    kind: "proof",
    prompt: "Arrange the two stages of the argument.",
    choices: ["State the assumption.", "Apply the assumption."],
    concept: "Proof order",
    difficulty: "core",
    hints: [],
    topic_slug: topic,
    lesson_title: "Vectors",
  },
];
function assignment(question = questions[0]!): AssessmentSession {
  return {
    id: "focus-assessment",
    roadmap_slug: "linear-algebra",
    topic_slug: topic,
    mode: "practice",
    stage_index: 0,
    expires_at: "2099-01-01T00:00:00Z",
    pass_score: 75,
    state: "active",
    hint_usage: {},
    questions: [question],
  };
}
function result(session = assignment()): AssessmentResult {
  return {
    session_id: session.id,
    mode: session.mode,
    score: 100,
    correct: session.questions.length,
    total: session.questions.length,
    passed: true,
    progress: null,
    feedback: session.questions.map((question) => ({
      question_id: question.id,
      prompt: question.prompt,
      concept: question.concept,
      topic_slug: topic,
      correct: true,
      submitted_answer: "1/2",
      expected_answer: 0.5,
      solution: "Divide one by two.",
    })),
  };
}
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((finish) => {
    resolve = finish;
  });
  return { promise, resolve };
}
function panel(selectedSession?: AssessmentSession) {
  return render(
    <RoadmapProgressProvider>
      <AssessmentPanel roadmapSlug="linear-algebra" topicSlug={topic} selectedSession={selectedSession} />
    </RoadmapProgressProvider>,
  );
}
function outsideControl() {
  render(<button type="button">Continue reading elsewhere</button>);
  return screen.getByRole("button", { name: "Continue reading elsewhere" });
}
function clickFocused(control: HTMLElement) {
  control.focus();
  expect(control).toHaveFocus();
  fireEvent.click(control);
}
async function start() {
  clickFocused(await screen.findByRole("button", { name: "Start practice" }));
  return screen.findByRole("textbox", { name: "Answer to question 1" });
}

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ items: [], summary: {} }),
    })),
  );
  vi.spyOn(api, "startAssessment").mockResolvedValue(assignment());
  vi.spyOn(api, "resumeAssessment").mockResolvedValue(assignment());
  vi.spyOn(api, "submitAssessment").mockResolvedValue(result());
  vi.spyOn(api, "saveAssessmentDraft").mockImplementation(async (_id, draft) => ({
    ...assignment(),
    draft,
  }));
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("assessment keyboard focus and problem descriptions", () => {
  it.each(questions)("focuses the newly opened $kind question after an explicit start", async (question) => {
    const pending = deferred<AssessmentSession>();
    vi.mocked(api.startAssessment).mockReturnValue(pending.promise);
    panel();
    clickFocused(await screen.findByRole("button", { name: "Start practice" }));
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    await act(async () => pending.resolve(assignment(question)));
    const destination = document.getElementById("question-" + question.id)!;
    await waitFor(() => expect(destination).toHaveFocus());
    expect(destination).toHaveAccessibleDescription(expect.stringContaining(question.prompt));
    expect(api.startAssessment).toHaveBeenCalledTimes(1);
  });

  it("respects a focus movement made while the start request is pending", async () => {
    const elsewhere = outsideControl();
    const pending = deferred<AssessmentSession>();
    vi.mocked(api.startAssessment).mockReturnValue(pending.promise);
    panel();
    clickFocused(await screen.findByRole("button", { name: "Start practice" }));
    elsewhere.focus();
    await act(async () => pending.resolve(assignment()));
    expect(await screen.findByRole("textbox", { name: "Answer to question 1" })).toBeEnabled();
    expect(elsewhere).toHaveFocus();
  });

  it("keeps a cancelled focus request cancelled after the new control is blurred", async () => {
    const elsewhere = outsideControl();
    const pending = deferred<AssessmentSession>();
    vi.mocked(api.startAssessment).mockReturnValue(pending.promise);
    panel();
    clickFocused(await screen.findByRole("button", { name: "Start practice" }));
    elsewhere.focus();
    elsewhere.blur();
    expect(document.body).toHaveFocus();
    await act(async () => pending.resolve(assignment()));
    await screen.findByRole("textbox", { name: "Answer to question 1" });
    expect(document.body).toHaveFocus();
  });

  it("focuses results returned by an explicitly retried completed assignment", async () => {
    const current = assignment();
    vi.mocked(api.startAssessment).mockResolvedValue({
      ...current,
      state: "completed",
      result: result(current),
    });
    panel();
    clickFocused(await screen.findByRole("button", { name: "Start practice" }));
    const heading = await screen.findByRole("heading", { name: "Your assessment results" });
    await waitFor(() => expect(heading).toHaveFocus());
    expect(screen.queryByRole("button", { name: "Submit practice" })).not.toBeInTheDocument();
  });

  it.each([false, true])(
    "does not steal focus when a selected saved assessment opens (completed=%s)",
    async (completed) => {
      const elsewhere = outsideControl();
      elsewhere.focus();
      const current = assignment();
      panel(completed ? { ...current, state: "completed", result: result(current) } : current);
      if (completed) await screen.findByRole("heading", { name: "Your assessment results" });
      else await screen.findByRole("textbox", { name: "Answer to question 1" });
      expect(elsewhere).toHaveFocus();
      expect(api.startAssessment).not.toHaveBeenCalled();
    },
  );

  it("preserves focus outside the panel through a deferred automatic draft recovery", async () => {
    const current = assignment();
    localStorage.setItem(
      `brainhub:assessment:v2:linear-algebra:practice:${topic}`,
      JSON.stringify({
        version: 2,
        sessionId: current.id,
        roadmapSlug: current.roadmap_slug,
        topicSlug: topic,
        stageIndex: 0,
        mode: "practice",
        answers: {},
        startedAt: Date.now(),
        revision: 0,
        session: current,
      }),
    );
    const pending = deferred<AssessmentSession>();
    vi.mocked(api.resumeAssessment).mockReturnValue(pending.promise);
    const elsewhere = outsideControl();
    elsewhere.focus();
    panel();
    await waitFor(() => expect(api.resumeAssessment).toHaveBeenCalledWith(current.id));
    await act(async () => pending.resolve(current));
    await screen.findByRole("textbox", { name: "Answer to question 1" });
    expect(elsewhere).toHaveFocus();
  });

  it("focuses committed result feedback after keyboard submission without changing answers", async () => {
    const pending = deferred<AssessmentResult>();
    vi.mocked(api.submitAssessment).mockReturnValue(pending.promise);
    panel();
    const answer = await start();
    fireEvent.change(answer, { target: { value: " 1 / 2 " } });
    clickFocused(screen.getByRole("button", { name: "Submit practice" }));
    expect(screen.queryByRole("heading", { name: "Your assessment results" })).not.toBeInTheDocument();
    await act(async () => pending.resolve(result()));
    await waitFor(() =>
      expect(screen.getByRole("heading", { name: "Your assessment results" })).toHaveFocus(),
    );
    expect(api.submitAssessment).toHaveBeenCalledWith(
      assignment().id,
      expect.objectContaining({
        answers: [{ question_id: questions[0]!.id, answer: " 1 / 2 " }],
      }),
    );
  });

  it("does not return focus to results after the learner moves elsewhere during grading", async () => {
    const pending = deferred<AssessmentResult>();
    vi.mocked(api.submitAssessment).mockReturnValue(pending.promise);
    const elsewhere = outsideControl();
    panel();
    fireEvent.change(await start(), { target: { value: "1/2" } });
    clickFocused(screen.getByRole("button", { name: "Submit practice" }));
    elsewhere.focus();
    await act(async () => pending.resolve(result()));
    await screen.findByRole("heading", { name: "Your assessment results" });
    expect(elsewhere).toHaveFocus();
  });

  it("focuses confirmed feedback after recovering a lost grading acknowledgement", async () => {
    vi.mocked(api.submitAssessment).mockRejectedValue(new Error("Response lost"));
    vi.mocked(api.resumeAssessment).mockResolvedValue({
      ...assignment(),
      state: "completed",
      result: result(),
    });
    panel();
    fireEvent.change(await start(), { target: { value: "1/2" } });
    clickFocused(screen.getByRole("button", { name: "Submit practice" }));
    const heading = await screen.findByRole("heading", { name: "Your assessment results" });
    await waitFor(() => expect(heading).toHaveFocus());
    expect(api.submitAssessment).toHaveBeenCalledTimes(1);
  });

  it("describes every number, choice and proof control with the actual problem", async () => {
    const current = { ...assignment(), questions };
    panel(current);
    const numeric = await screen.findByRole("textbox", { name: "Answer to question 1" });
    expect(numeric).toHaveAccessibleDescription(expect.stringContaining(questions[0]!.prompt));
    for (const radio of screen.getAllByRole("radio"))
      expect(radio).toHaveAccessibleDescription(questions[1]!.prompt);
    expect(screen.getByRole("group", { name: "Build your proof order" })).toHaveAccessibleDescription(
      expect.stringContaining(questions[2]!.prompt),
    );
    fireEvent.click(screen.getByText("Raw order editor (optional)"));
    expect(screen.getByRole("textbox", { name: "Answer to question 3" })).toHaveAccessibleDescription(
      expect.stringContaining(questions[2]!.prompt),
    );
  });
});

const finalHint = "Divide the numerator and denominator by the same nonzero value.";
function hintResponse(): HintReveal {
  return {
    question_id: questions[0]!.id,
    hint_count: 2,
    hints_used: 2,
    hints: ["Identify the numerator.", finalHint],
    hint_usage: { [questions[0]!.id]: 2 },
  };
}
function HintHarness() {
  const [question, setQuestion] = useState({ ...questions[0]!, hints: ["Identify the numerator."] });
  const [usage, setUsage] = useState({ [question.id]: 1 });
  const pendingChanged = useCallback(() => {}, []);
  return (
    <QuestionHints
      sessionId="focus-hints"
      question={question}
      questionNumber={1}
      hintUsage={usage}
      onPendingChange={pendingChanged}
      onReveal={(value) => {
        setQuestion((old) => ({ ...old, hints: value.hints }));
        setUsage(value.hint_usage);
      }}
    />
  );
}

describe("revealed hint focus", () => {
  it("focuses the final revealed text when its keyboard trigger disappears", async () => {
    const pending = deferred<HintReveal>();
    vi.spyOn(api, "revealAssessmentHint").mockReturnValue(pending.promise);
    render(<HintHarness />);
    clickFocused(screen.getByRole("button", { name: "Reveal hint 2 for question 1" }));
    await act(async () => pending.resolve(hintResponse()));
    const text = await screen.findByText(finalHint);
    await waitFor(() => expect(text.closest("li")).toHaveFocus());
    expect(screen.queryByRole("button", { name: /Reveal hint/ })).not.toBeInTheDocument();
    expect(api.revealAssessmentHint).toHaveBeenCalledTimes(1);
    expect(api.revealAssessmentHint).toHaveBeenCalledWith("focus-hints", questions[0]!.id, 2);
  });

  it("retains focus elsewhere when the learner moves during the final hint request", async () => {
    const pending = deferred<HintReveal>();
    vi.spyOn(api, "revealAssessmentHint").mockReturnValue(pending.promise);
    const elsewhere = outsideControl();
    render(<HintHarness />);
    clickFocused(screen.getByRole("button", { name: "Reveal hint 2 for question 1" }));
    elsewhere.focus();
    await act(async () => pending.resolve(hintResponse()));
    await screen.findByText(finalHint);
    expect(elsewhere).toHaveFocus();
  });

  it("does not autofocus a passive update of already revealed hints", () => {
    const elsewhere = outsideControl();
    elsewhere.focus();
    const changed = vi.fn(),
      pendingChanged = vi.fn();
    const view = render(
      <QuestionHints
        sessionId="focus-hints"
        question={questions[0]!}
        questionNumber={1}
        hintUsage={{}}
        onPendingChange={pendingChanged}
        onReveal={changed}
      />,
    );
    const response = hintResponse();
    view.rerender(
      <QuestionHints
        sessionId="focus-hints"
        question={{ ...questions[0]!, hints: response.hints }}
        questionNumber={1}
        hintUsage={response.hint_usage}
        onPendingChange={pendingChanged}
        onReveal={changed}
      />,
    );
    expect(screen.getByText(finalHint)).toBeInTheDocument();
    expect(elsewhere).toHaveFocus();
    expect(changed).not.toHaveBeenCalled();
  });
});
