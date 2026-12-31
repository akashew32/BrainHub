import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { StudyPlanner } from "@/components/roadmaps/study-planner";
import { AssessmentPanel, cachedSelectedAssessment } from "@/components/roadmaps/assessment-panel";
import { AssessmentSessionViewer } from "@/components/roadmaps/assessment-session-viewer";
import { RoadmapProgressProvider } from "@/components/roadmaps/roadmap-progress-provider";
import { AssessmentHistory } from "@/components/roadmaps/assessment-history";
import { CollectionStudyLinks } from "@/components/roadmaps/collection-study-links";
import {
  parseStudyLocation,
  STUDY_CHOICE_KEY,
  STUDY_TOPICS,
  studyHref,
  studyTopicKey,
} from "@/lib/study-focus";
import type { AssessmentSession } from "@/lib/curriculum";
import {
  A,
  B,
  C,
  ID,
  SECOND_ID,
  SUBJECT,
  authoredIndex,
  focus,
  preferences,
  preview,
  response,
  session,
  result,
} from "./focused-study-fixtures";

const live = vi.hoisted(() => ({ query: null as string | null }));
vi.mock("next/navigation", async () => ({
  ...(await vi.importActual("next/navigation")),
  useSearchParams: () => (live.query === null ? null : new URLSearchParams(live.query)),
}));
beforeEach(() => {
  localStorage.clear();
  live.query = null;
  window.history.replaceState(null, "", "/roadmaps/study");
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
function wrap(child: React.ReactNode) {
  return <RoadmapProgressProvider>{child}</RoadmapProgressProvider>;
}
function planner(topics: string[] = [A.topicSlug]) {
  return (
    <StudyPlanner initialLocation={parseStudyLocation({ subject: SUBJECT, topic: topics, minutes: "5" })} />
  );
}
function backend({
  indexFail = false,
  resumeFail = false,
  badPreview = false,
  empty = false,
}: { indexFail?: boolean; resumeFail?: boolean; badPreview?: boolean; empty?: boolean } = {}) {
  let saved = { ...preferences };
  let created = 0;
  const sessions = new Map<string, AssessmentSession>();
  const fetcher = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input));
    if (url.pathname.endsWith("/progress")) return response({ items: [], summary: {} });
    if (url.pathname.endsWith("/curriculum"))
      return indexFail ? response({ detail: "Authored index unavailable" }, 503) : response(authoredIndex());
    if (url.pathname.endsWith("/study-preferences")) {
      if (init?.method === "PUT") {
        const body = JSON.parse(String(init.body));
        saved = { ...body, revision: saved.revision + 1 };
      }
      return response(saved);
    }
    if (url.pathname.endsWith("/study-plan")) {
      const topics = url.searchParams.getAll("topic");
      const next = preview(
        badPreview ? [] : topics,
        url.searchParams.get("roadmap_slug") ?? SUBJECT,
        Number(url.searchParams.get("budget_minutes") ?? saved.session_minutes),
      );
      next.preferences = saved;
      next.daily_goal.goal_seconds = saved.goal_minutes * 60;
      if (empty) {
        next.recommendation = null;
        next.empty_reason = "No current practice questions need study in the selected topics.";
      }
      return response(next);
    }
    if (url.pathname.endsWith("/assessments") && init?.method === "POST") {
      const body = JSON.parse(String(init.body));
      const subject = url.pathname.split("/").at(-2)!;
      const value = session(
        body.study_topics ?? [],
        subject,
        body.budget_minutes ?? 5,
        created++ === 0 ? ID : SECOND_ID,
      );
      value.request_id = body.request_id;
      sessions.set(value.id, value);
      return response(value);
    }
    const id = url.pathname.split("/").at(-1)!;
    if (url.pathname.endsWith("/draft")) {
      const value = sessions.get(url.pathname.split("/").at(-2)!);
      if (value) {
        value.draft = JSON.parse(String(init?.body));
        return response(value);
      }
    }
    if (url.pathname.includes("/assessments/"))
      return resumeFail
        ? response({ detail: "Current publication unavailable" }, 503)
        : sessions.has(id)
          ? response(sessions.get(id))
          : response({ detail: "Missing" }, 404);
    throw new Error("Unexpected focused-study request: " + url.pathname);
  });
  vi.stubGlobal("fetch", fetcher);
  return { fetcher, sessions };
}
async function open() {
  const choose = await screen.findByRole("button", { name: "Open recommended study set" });
  await waitFor(() => expect(choose).toBeEnabled());
  fireEvent.click(choose);
  const begin = await screen.findByRole("button", { name: "Start study" });
  await waitFor(() => expect(begin).toBeEnabled());
  fireEvent.click(begin);
  return screen.findByRole("textbox", { name: "Answer to question 1" });
}
function starts(fetcher: ReturnType<typeof backend>["fetcher"]) {
  return fetcher.mock.calls.filter(
    ([input, init]) => String(input).endsWith("/assessments") && init?.method === "POST",
  );
}

describe("focused planner and active-work boundaries", () => {
  it("invalidates a popped URL immediately while a non-null router hook still reports the old focus", async () => {
    const { fetcher } = backend();
    live.query = `subject=${SUBJECT}&topic=${A.topicSlug}&minutes=5`;
    const view = render(wrap(planner()));
    const old = await screen.findByRole("button", { name: "Open recommended study set" });
    await waitFor(() => expect(old).toBeEnabled());
    window.history.replaceState(null, "", studyHref(SUBJECT, [B.topicSlug], 5));
    act(() => {
      window.dispatchEvent(new PopStateEvent("popstate"));
      old.click(); // The old DOM handler must be gated before the state batch commits.
    });
    expect(localStorage.getItem(STUDY_CHOICE_KEY)).toBeNull();
    expect(screen.queryByRole("button", { name: "Open recommended study set" })).not.toBeInTheDocument();
    await waitFor(() =>
      expect(
        fetcher.mock.calls.some(([url]) =>
          new URL(String(url)).searchParams.getAll("topic").includes(B.topicSlug),
        ),
      ).toBe(true),
    );
    live.query = `subject=${SUBJECT}&topic=${B.topicSlug}&minutes=5`;
    view.rerender(wrap(planner()));
    await waitFor(() =>
      expect(screen.getByRole("region", { name: "Preview focus" })).toHaveTextContent(B.topicTitle),
    );
    expect(starts(fetcher)).toHaveLength(0);
  });
  it("only reads on initial preview and uses the authored index before offering focus", async () => {
    const { fetcher } = backend();
    render(wrap(planner()));
    expect(await screen.findByRole("region", { name: "Preview focus" })).toHaveTextContent(A.topicTitle);
    expect(
      screen.getByRole("checkbox", { name: `Stage ${A.stageIndex + 1} · ${A.topicTitle}` }),
    ).toBeChecked();
    expect(starts(fetcher)).toHaveLength(0);
    expect(fetcher.mock.calls.every(([, init]) => !init?.method)).toBe(true);
    expect(localStorage.getItem(STUDY_CHOICE_KEY)).toBeNull();
    expect(
      Array.from({ length: localStorage.length }, (_, index) => localStorage.key(index)).filter(
        (key) => key?.startsWith("brainhub:assessment") || key === STUDY_CHOICE_KEY,
      ),
    ).toEqual([]);
  });
  it("keeps the exact active input/frozen focus after preview, live URL, Back and preference changes", async () => {
    const { fetcher } = backend();
    const view = render(wrap(planner()));
    const input = await open();
    fireEvent.change(input, { target: { value: " 26*( " } });
    const saved = localStorage.getItem(STUDY_CHOICE_KEY);
    fireEvent.click(screen.getByRole("checkbox", { name: `Stage ${A.stageIndex + 1} · ${A.topicTitle}` }));
    fireEvent.click(screen.getByRole("checkbox", { name: `Stage ${B.stageIndex + 1} · ${B.topicTitle}` }));
    fireEvent.click(screen.getByRole("button", { name: "Update preview" }));
    await waitFor(() =>
      expect(screen.getByRole("region", { name: "Preview focus" })).toHaveTextContent(B.topicTitle),
    );
    expect(screen.getByRole("textbox", { name: "Answer to question 1" })).toBe(input);
    expect(input).toHaveValue(" 26*( ");
    expect(screen.getByRole("region", { name: "Frozen study focus" })).toHaveTextContent(A.topicTitle);
    expect(localStorage.getItem(STUDY_CHOICE_KEY)).toBe(saved);
    live.query = `subject=${SUBJECT}&topic=${C.topicSlug}&minutes=10`;
    view.rerender(wrap(planner()));
    await waitFor(() =>
      expect(screen.getByRole("region", { name: "Preview focus" })).toHaveTextContent(C.topicTitle),
    );
    expect(input).toHaveValue(" 26*( ");
    expect(screen.getByRole("textbox", { name: "Answer to question 1" })).toBe(input);
    live.query = null;
    window.history.replaceState(null, "", studyHref(SUBJECT, [B.topicSlug], 5));
    fireEvent(window, new PopStateEvent("popstate"));
    await waitFor(() =>
      expect(screen.getByRole("region", { name: "Preview focus" })).toHaveTextContent(B.topicTitle),
    );
    const goal = screen.getByRole("textbox", { name: "Daily goal in minutes" });
    fireEvent.change(goal, { target: { value: "45" } });
    fireEvent.click(screen.getByRole("button", { name: "Save study preferences" }));
    await screen.findByText("Study preferences saved (revision 1).");
    expect(screen.getByRole("textbox", { name: "Answer to question 1" })).toBe(input);
    expect(input).toHaveValue(" 26*( ");
    expect(screen.getByRole("button", { name: "Use preview for the next set" })).toBeDisabled();
    expect(starts(fetcher)).toHaveLength(1);
    expect(JSON.parse(String(starts(fetcher)[0][1]?.body))).toMatchObject({
      study_topics: [A.topicSlug],
      budget_minutes: 5,
    });
  });
  it("ignores a delayed topic response after a newer URL focus while active answers stay fixed", async () => {
    const { fetcher } = backend();
    let finish!: (value: ReturnType<typeof response>) => void;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
        const url = new URL(String(input));
        if (url.pathname.endsWith("/study-plan") && url.searchParams.getAll("topic").includes(B.topicSlug))
          return new Promise<ReturnType<typeof response>>((done) => {
            finish = done;
          });
        return fetcher(input, init);
      }),
    );
    const view = render(wrap(planner()));
    const input = await open();
    fireEvent.change(input, { target: { value: "1/(" } });
    live.query = `subject=${SUBJECT}&topic=${B.topicSlug}&minutes=5`;
    view.rerender(wrap(planner()));
    await waitFor(() => expect(finish).toBeTypeOf("function"));
    live.query = `subject=${SUBJECT}&topic=${C.topicSlug}&minutes=5`;
    view.rerender(wrap(planner()));
    await waitFor(() =>
      expect(screen.getByRole("region", { name: "Preview focus" })).toHaveTextContent(C.topicTitle),
    );
    await act(async () => {
      finish(response(preview([B.topicSlug])));
    });
    expect(screen.getByRole("region", { name: "Preview focus" })).toHaveTextContent(C.topicTitle);
    expect(screen.getByRole("textbox", { name: "Answer to question 1" })).toBe(input);
    expect(input).toHaveValue("1/(");
    expect(starts(fetcher)).toHaveLength(1);
  });
  it("keeps a saved v1 roadmap-wide choice active while opening a focused URL", async () => {
    const { fetcher, sessions } = backend();
    const old = session([], SUBJECT, 5);
    sessions.set(old.id, old);
    localStorage.setItem(
      STUDY_CHOICE_KEY,
      JSON.stringify({ version: 1, id: "old-v1-choice", roadmapSlug: SUBJECT, budgetMinutes: 5 }),
    );
    localStorage.setItem(
      `brainhub:assessment:v2:${SUBJECT}:study:stage-0`,
      JSON.stringify({
        version: 2,
        sessionId: old.id,
        roadmapSlug: SUBJECT,
        topicSlug: null,
        stageIndex: 0,
        mode: "study",
        answers: { [old.questions[0].id]: "1/(" },
        startedAt: Date.now(),
        revision: 1,
        session: old,
      }),
    );
    render(wrap(planner([B.topicSlug])));
    expect(await screen.findByRole("textbox", { name: "Answer to question 1" })).toHaveValue("1/(");
    expect(screen.getByRole("region", { name: "Frozen study focus" })).toHaveTextContent("Roadmap-wide");
    expect(await screen.findByRole("region", { name: "Preview focus" })).toHaveTextContent(B.topicTitle);
    expect(starts(fetcher)).toHaveLength(0);
  });
  it.each(["index", "broader", "empty", "invalid"])(
    "shows %s honestly without falling back or saving a choice",
    async (kind) => {
      const { fetcher } = backend({
        indexFail: kind === "index",
        badPreview: kind === "broader",
        empty: kind === "empty",
      });
      const initial =
        kind === "invalid"
          ? parseStudyLocation({ subject: SUBJECT, topic: ["unknown-topic"], minutes: "5" })
          : parseStudyLocation({ subject: SUBJECT, topic: [A.topicSlug], minutes: "5" });
      render(wrap(<StudyPlanner initialLocation={initial} />));
      if (kind === "empty")
        expect(
          await screen.findByText(/No current practice questions need study in the selected topics/),
        ).toBeVisible();
      else expect(await screen.findByText(/Study preview unavailable/)).toBeVisible();
      expect(screen.queryByRole("button", { name: "Open recommended study set" })).not.toBeInTheDocument();
      expect(starts(fetcher)).toHaveLength(0);
      expect(localStorage.getItem(STUDY_CHOICE_KEY)).toBeNull();
      if (kind === "index" || kind === "invalid")
        expect(fetcher.mock.calls.some(([url]) => String(url).includes("study-plan"))).toBe(false);
    },
  );
  it("server-renders deterministically and hydrates a focused preview without allocation", async () => {
    const { fetcher } = backend();
    const child = wrap(planner());
    const container = document.createElement("div");
    container.innerHTML = renderToString(child);
    document.body.appendChild(container);
    expect(container).toHaveTextContent("Loading your study planner");
    const recoverable = vi.fn();
    let root: Root | undefined;
    await act(async () => {
      root = hydrateRoot(container, child, { onRecoverableError: recoverable });
    });
    await waitFor(() =>
      expect(within(container).getByRole("region", { name: "Preview focus" })).toHaveTextContent(
        A.topicTitle,
      ),
    );
    expect(recoverable).not.toHaveBeenCalled();
    expect(starts(fetcher)).toHaveLength(0);
    await act(async () => root?.unmount());
    container.remove();
  });
});

describe("focused assessment cache and resource recovery", () => {
  it.each(["newer", "completed"])(
    "preserves a %s shared mirror while an explicitly selected resource is open",
    async (kind) => {
      backend();
      const selected = session();
      render(wrap(<AssessmentPanel roadmapSlug={SUBJECT} mode="study" selectedSession={selected} />));
      const input = await screen.findByRole("textbox", { name: "Answer to question 1" });
      fireEvent.change(input, { target: { value: "selected-local-value" } });
      const key = `brainhub:assessment:v2:${SUBJECT}:study:stage-0:focus-${encodeURIComponent(studyTopicKey([A.topicSlug]))}:budget-5`;
      const resourceKey = key + ":session-" + ID;
      const saved = JSON.parse(localStorage.getItem(resourceKey)!);
      const protectedCopy = {
        ...saved,
        revision: kind === "newer" ? 8 : saved.revision,
        answers: { "focus-question-0": "protected-selected-mirror" },
        session:
          kind === "completed"
            ? { ...saved.session, state: "completed", result: result(saved.session) }
            : saved.session,
      };
      localStorage.setItem(key, JSON.stringify(protectedCopy));
      const previousResource = localStorage.getItem(resourceKey);
      fireEvent.change(input, { target: { value: "selected-stale-edit" } });
      expect(localStorage.getItem(key)).toBe(JSON.stringify(protectedCopy));
      expect(localStorage.getItem(resourceKey)).toBe(previousResource);
      expect(input).toHaveValue("selected-stale-edit");
      expect(screen.getByText(/Device storage is unavailable. Trying profile backup/)).toBeVisible();
    },
  );
  it.each(["resource-newer", "resource-completed", "primary-newer", "primary-completed"])(
    "preserves a %s copy of the same resource against a stale active writer",
    async (kind) => {
      backend();
      render(
        wrap(
          <AssessmentPanel
            roadmapSlug={SUBJECT}
            mode="study"
            budgetMinutes={5}
            studyTopics={[A.topicSlug]}
          />,
        ),
      );
      const begin = await screen.findByRole("button", { name: "Start study" });
      await waitFor(() => expect(begin).toBeEnabled());
      fireEvent.click(begin);
      const input = await screen.findByRole("textbox", { name: "Answer to question 1" });
      fireEvent.change(input, { target: { value: "first-local-value" } });
      const key = `brainhub:assessment:v2:${SUBJECT}:study:stage-0:focus-${encodeURIComponent(studyTopicKey([A.topicSlug]))}:budget-5`;
      const saved = JSON.parse(localStorage.getItem(key)!);
      const protectedCopy = {
        ...saved,
        revision: kind.endsWith("newer") ? 8 : saved.revision,
        answers: { "focus-question-0": "protected-other-tab" },
        session: kind.endsWith("completed")
          ? { ...saved.session, state: "completed", result: result(saved.session) }
          : saved.session,
      };
      const target = kind.startsWith("resource") ? key + ":session-" + ID : key;
      localStorage.setItem(target, JSON.stringify(protectedCopy));
      fireEvent.change(input, { target: { value: "stale-current-edit" } });
      const kept = JSON.parse(localStorage.getItem(target)!);
      expect(kept.revision).toBe(protectedCopy.revision);
      expect(kept.answers["focus-question-0"]).toBe("protected-other-tab");
      if (kind.endsWith("completed")) expect(kept.session.result).toEqual(protectedCopy.session.result);
      expect(input).toHaveValue("stale-current-edit");
      expect(screen.getByText(/Device storage is unavailable. Trying profile backup/)).toBeVisible();
    },
  );
  it("opens the latest resource-specific raw draft even when the original focused budget used preferences", async () => {
    backend();
    const view = render(
      wrap(<AssessmentPanel roadmapSlug={SUBJECT} mode="study" studyTopics={[A.topicSlug]} />),
    );
    const begin = await screen.findByRole("button", { name: "Start study" });
    await waitFor(() => expect(begin).toBeEnabled());
    fireEvent.click(begin);
    fireEvent.change(await screen.findByRole("textbox", { name: "Answer to question 1" }), {
      target: { value: " unsynced preference budget " },
    });
    view.unmount();
    render(wrap(<AssessmentSessionViewer sessionId={ID} />));
    expect(await screen.findByRole("textbox", { name: "Answer to question 1" })).toHaveValue(
      " unsynced preference budget ",
    );
  });
  it("keeps the same focus at different budgets in separate recoverable caches", async () => {
    const { fetcher } = backend();
    const first = render(
      wrap(
        <AssessmentPanel roadmapSlug={SUBJECT} mode="study" budgetMinutes={5} studyTopics={[A.topicSlug]} />,
      ),
    );
    fireEvent.click(await screen.findByRole("button", { name: "Start study" }));
    fireEvent.change(await screen.findByRole("textbox", { name: "Answer to question 1" }), {
      target: { value: "budget-five-raw" },
    });
    first.unmount();
    const second = render(
      wrap(
        <AssessmentPanel roadmapSlug={SUBJECT} mode="study" budgetMinutes={10} studyTopics={[A.topicSlug]} />,
      ),
    );
    const begin = await screen.findByRole("button", { name: "Start study" });
    await waitFor(() => expect(begin).toBeEnabled());
    fireEvent.click(begin);
    fireEvent.change(await screen.findByRole("textbox", { name: "Answer to question 1" }), {
      target: { value: "budget-ten-raw" },
    });
    second.unmount();
    render(
      wrap(
        <AssessmentPanel roadmapSlug={SUBJECT} mode="study" budgetMinutes={5} studyTopics={[A.topicSlug]} />,
      ),
    );
    expect(await screen.findByRole("textbox", { name: "Answer to question 1" })).toHaveValue(
      "budget-five-raw",
    );
    expect(starts(fetcher)).toHaveLength(2);
    const keys = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i));
    expect(keys.some((key) => key?.includes(":focus-") && key.endsWith(":budget-5"))).toBe(true);
    expect(keys.some((key) => key?.includes(":focus-") && key.endsWith(":budget-10"))).toBe(true);
  });
  it.each([false, true])(
    "archives old raw work before overwrite and aborts the overwrite if archiving fails: %s",
    async (fail) => {
      const { sessions } = backend();
      const old = {
        ...session([A.topicSlug], SUBJECT, 5, SECOND_ID),
        state: "expired" as const,
        expires_in_seconds: 0,
      };
      sessions.set(old.id, old);
      const key = `brainhub:assessment:v2:${SUBJECT}:study:stage-0:focus-${encodeURIComponent(studyTopicKey([A.topicSlug]))}:budget-5`;
      const saved = {
        version: 2,
        sessionId: old.id,
        roadmapSlug: SUBJECT,
        topicSlug: null,
        stageIndex: 0,
        mode: "study",
        answers: { "focus-question-0": " 1/( old " },
        startedAt: Date.now(),
        revision: 3,
        session: old,
      };
      localStorage.setItem(key, JSON.stringify(saved));
      const write = Storage.prototype.setItem;
      vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, name, value) {
        if (fail && name === key + ":session-" + old.id)
          throw new DOMException("Quota exceeded", "QuotaExceededError");
        write.call(this, name, value);
      });
      render(
        wrap(
          <AssessmentPanel
            roadmapSlug={SUBJECT}
            mode="study"
            budgetMinutes={5}
            studyTopics={[A.topicSlug]}
          />,
        ),
      );
      const begin = await screen.findByRole("button", { name: "Start a fresh session" });
      await waitFor(() => expect(begin).toBeEnabled());
      fireEvent.click(begin);
      await screen.findByRole("textbox", { name: "Answer to question 1" });
      const current = JSON.parse(localStorage.getItem(key)!);
      if (fail) {
        expect(current.sessionId).toBe(old.id);
        expect(current.answers["focus-question-0"]).toBe(" 1/( old ");
        expect(screen.getByText(/Device storage is unavailable. Keep this page open/)).toBeVisible();
      } else {
        expect(current.sessionId).toBe(ID);
        expect(
          JSON.parse(localStorage.getItem(key + ":session-" + old.id)!).answers["focus-question-0"],
        ).toBe(" 1/( old ");
      }
      expect(cachedSelectedAssessment(old.id)?.draft?.answers).toContainEqual({
        question_id: "focus-question-0",
        answer: " 1/( old ",
      });
    },
  );
  it.each(["newer", "completed"])("does not downgrade an already %s archived resource", async (kind) => {
    const { sessions } = backend();
    const old = {
      ...session([A.topicSlug], SUBJECT, 5, SECOND_ID),
      state: "expired" as const,
      expires_in_seconds: 0,
    };
    sessions.set(old.id, old);
    const key = `brainhub:assessment:v2:${SUBJECT}:study:stage-0:focus-${encodeURIComponent(studyTopicKey([A.topicSlug]))}:budget-5`;
    const saved = {
      version: 2,
      sessionId: old.id,
      roadmapSlug: SUBJECT,
      topicSlug: null,
      stageIndex: 0,
      mode: "study",
      answers: { "focus-question-0": "shared-old" },
      startedAt: Date.now(),
      revision: 3,
      session: old,
    };
    localStorage.setItem(key, JSON.stringify(saved));
    render(
      wrap(
        <AssessmentPanel roadmapSlug={SUBJECT} mode="study" budgetMinutes={5} studyTopics={[A.topicSlug]} />,
      ),
    );
    const begin = await screen.findByRole("button", { name: "Start a fresh session" });
    await waitFor(() => expect(begin).toBeEnabled());
    const archived = {
      ...saved,
      revision: kind === "newer" ? 8 : 1,
      answers: { "focus-question-0": "protected-archive" },
      session: kind === "completed" ? { ...old, state: "completed", result: result(old) } : old,
    };
    localStorage.setItem(key + ":session-" + old.id, JSON.stringify(archived));
    fireEvent.click(begin);
    await screen.findByRole("textbox", { name: "Answer to question 1" });
    const kept = JSON.parse(localStorage.getItem(key + ":session-" + old.id)!);
    expect(kept.answers["focus-question-0"]).toBe("protected-archive");
    expect(kept.revision).toBe(archived.revision);
    if (kind === "completed") expect(kept.session.result).toEqual(archived.session.result);
  });
  it.each(["focus", "budget"])("rejects a new server assignment with the wrong %s", async (wrong) => {
    const { fetcher } = backend();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
        if (String(input).endsWith("/assessments") && init?.method === "POST") {
          const value = session(
            wrong === "focus" ? [A.topicSlug] : [B.topicSlug],
            SUBJECT,
            wrong === "budget" ? 10 : 5,
          );
          value.request_id = JSON.parse(String(init.body)).request_id;
          return response(value);
        }
        return fetcher(input, init);
      }),
    );
    render(
      wrap(
        <AssessmentPanel roadmapSlug={SUBJECT} mode="study" budgetMinutes={5} studyTopics={[B.topicSlug]} />,
      ),
    );
    const button = await screen.findByRole("button", { name: "Start study" });
    await waitFor(() => expect(button).toBeEnabled());
    fireEvent.click(button);
    expect(await screen.findByText(/could not be opened in this learning track/)).toBeVisible();
    expect(screen.queryByRole("textbox", { name: "Answer to question 1" })).not.toBeInTheDocument();
    expect(
      Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)).some((key) =>
        key?.startsWith("brainhub:assessment:v2:"),
      ),
    ).toBe(false);
  });
  it("treats reordered topic props as the same active scope without restoring over raw answers", async () => {
    const { fetcher } = backend();
    const view = render(
      wrap(
        <AssessmentPanel
          roadmapSlug={SUBJECT}
          mode="study"
          budgetMinutes={5}
          studyTopics={[A.topicSlug, B.topicSlug]}
        />,
      ),
    );
    const button = await screen.findByRole("button", { name: "Start study" });
    await waitFor(() => expect(button).toBeEnabled());
    fireEvent.click(button);
    const input = await screen.findByRole("textbox", { name: "Answer to question 1" });
    fireEvent.change(input, { target: { value: " 1/( " } });
    view.rerender(
      wrap(
        <AssessmentPanel
          roadmapSlug={SUBJECT}
          mode="study"
          budgetMinutes={5}
          studyTopics={[B.topicSlug, A.topicSlug]}
        />,
      ),
    );
    expect(screen.getByRole("textbox", { name: "Answer to question 1" })).toBe(input);
    expect(input).toHaveValue(" 1/( ");
    expect(starts(fetcher)).toHaveLength(1);
  });
  it("isolates same-subject different-topic drafts and request IDs", async () => {
    const { fetcher } = backend();
    const first = render(
      wrap(
        <AssessmentPanel roadmapSlug={SUBJECT} mode="study" budgetMinutes={5} studyTopics={[A.topicSlug]} />,
      ),
    );
    fireEvent.click(await screen.findByRole("button", { name: "Start study" }));
    const input = await screen.findByRole("textbox", { name: "Answer to question 1" });
    fireEvent.change(input, { target: { value: " 1 /(" } });
    const oldKey = `brainhub:assessment:v2:${SUBJECT}:study:stage-0:focus-${encodeURIComponent(studyTopicKey([A.topicSlug]))}:budget-5`;
    expect(JSON.parse(localStorage.getItem(oldKey)!).answers["focus-question-0"]).toBe(" 1 /(");
    first.unmount();
    render(
      wrap(
        <AssessmentPanel roadmapSlug={SUBJECT} mode="study" budgetMinutes={5} studyTopics={[B.topicSlug]} />,
      ),
    );
    const start = await screen.findByRole("button", { name: "Start study" });
    await waitFor(() => expect(start).toBeEnabled());
    expect(screen.queryByRole("textbox", { name: "Answer to question 1" })).not.toBeInTheDocument();
    fireEvent.click(start);
    expect(await screen.findByRole("textbox", { name: "Answer to question 1" })).toHaveValue("");
    expect(starts(fetcher)).toHaveLength(2);
    const bodies = starts(fetcher).map(([, init]) => JSON.parse(String(init?.body)));
    expect(bodies.map((body) => body.study_topics)).toEqual([[A.topicSlug], [B.topicSlug]]);
    expect(bodies[0].request_id).not.toBe(bodies[1].request_id);
    expect(JSON.parse(localStorage.getItem(oldKey)!).answers["focus-question-0"]).toBe(" 1 /(");
  });
  it("recovers only the explicitly selected retired-topic resource and its raw generic-key draft during outage", async () => {
    const { fetcher } = backend({ resumeFail: true });
    const frozen = session();
    frozen.study_plan!.focus!.topics[0].topic_slug = "retired-topic";
    frozen.questions.forEach((question) => {
      question.topic_slug = "retired-topic";
    });
    for (const [value, answer] of [
      [frozen, " 1/( "],
      [session([B.topicSlug], SUBJECT, 5, SECOND_ID), "foreign-raw"],
    ] as const) {
      localStorage.setItem(
        `brainhub:assessment:v2:${SUBJECT}:study:stage-0:session-${value.id}`,
        JSON.stringify({
          version: 2,
          sessionId: value.id,
          roadmapSlug: SUBJECT,
          topicSlug: null,
          stageIndex: 0,
          mode: "study",
          answers: { "focus-question-0": answer },
          startedAt: Date.now(),
          revision: 3,
          session: value,
        }),
      );
    }
    render(wrap(<AssessmentSessionViewer sessionId={ID} />));
    expect(await screen.findByRole("textbox", { name: "Answer to question 1" })).toHaveValue(" 1/( ");
    expect(screen.queryByDisplayValue("foreign-raw")).not.toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Frozen study focus" })).toHaveTextContent(A.topicTitle);
    expect(starts(fetcher)).toHaveLength(0);
    expect(fetcher.mock.calls.some(([url]) => String(url).endsWith(SECOND_ID))).toBe(false);
  });
  it("shows saved focus and gates damaged/foreign focus without relabeling legacy history", async () => {
    const base = {
      id: ID,
      roadmap_slug: SUBJECT,
      topic_slug: null,
      scope: "roadmap",
      stage_index: null,
      mode: "study",
      state: "active",
      started_at: "2026-12-15T12:00:00Z",
      completed_at: null,
      expires_at: "2099-01-01T00:00:00Z",
      question_count: 3,
      saved_entries: 1,
      result_available: false,
      result_summary: null,
      questions_available: true,
      open_url: `/roadmaps/sessions/${ID}`,
      study_url: null,
    };
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        response({
          generated_at: "2026-12-15T12:00:00Z",
          items: [
            { ...base, study_focus: focus() },
            {
              ...base,
              id: SECOND_ID,
              open_url: `/roadmaps/sessions/${SECOND_ID}`,
              study_focus: { ...focus(), roadmap_slug: "probability" },
            },
            { ...base, id: "legacy", open_url: "/roadmaps/sessions/legacy" },
          ],
          next_cursor: null,
        }),
      ),
    );
    render(<AssessmentHistory />);
    expect(
      (await screen.findAllByRole("region", { name: "Saved study focus" })).some((region) =>
        region.textContent?.includes(A.topicTitle),
      ),
    ).toBe(true);
    expect(
      screen.getAllByRole("link", { name: "Resume saved session" }).map((link) => link.getAttribute("href")),
    ).toEqual([`/roadmaps/sessions/${ID}`, "/roadmaps/sessions/legacy"]);
    expect(screen.getByText(/Saved study focus is unavailable/)).toBeVisible();
  });
  it("creates explicit authored-only collection batches with no save or navigation side effects", () => {
    const all = STUDY_TOPICS.filter((topic) => topic.roadmapSlug === SUBJECT).slice(0, 8);
    const { rerender } = render(
      <CollectionStudyLinks topics={all.map((topic) => topic.key)} authoredKeys={null} />,
    );
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(screen.getByText(/availability is unknown/)).toBeVisible();
    rerender(
      <CollectionStudyLinks
        topics={all.map((topic) => topic.key)}
        authoredKeys={new Set(all.slice(0, 7).map((topic) => topic.key))}
      />,
    );
    const links = screen.getAllByRole("link");
    expect(links).toHaveLength(2);
    expect(
      links.map(
        (link) => new URL(link.getAttribute("href")!, "http://localhost").searchParams.getAll("topic").length,
      ),
    ).toEqual([6, 1]);
    expect(links.every((link) => link.getAttribute("target") === "_blank")).toBe(true);
    expect(screen.getByText(/1 outline or unavailable topics remain/)).toBeVisible();
    expect(localStorage.length).toBe(0);
  });
});
