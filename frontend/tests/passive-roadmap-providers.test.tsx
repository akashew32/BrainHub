import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useEffect, useState } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { RoadmapProviders, passiveRoadmapRoute } from "@/components/roadmaps/roadmap-providers";
import { useRoadmapProgress } from "@/components/roadmaps/roadmap-progress-provider";
import { useBookmarks } from "@/components/roadmaps/bookmark-provider";
import { api } from "@/lib/api";
import { AssessmentPanel } from "@/components/roadmaps/assessment-panel";
import type { AssessmentSession } from "@/lib/curriculum";
import type { RoadmapProgressItem, RoadmapProgressResponse } from "@/lib/roadmap-progress";

const route = vi.hoisted(() => ({ path: "/roadmaps/coverage" }));
vi.mock("next/navigation", () => ({ usePathname: () => route.path }));
const PENDING = "brainhub:roadmap-progress-pending:v2";
const topic = "sum-and-product-rules";
const item: RoadmapProgressItem = {
  roadmap_slug: "probability",
  topic_slug: topic,
  status: "in_progress",
  quiz_score: 0,
  quiz_attempts: 0,
  time_spent_seconds: 5,
  last_viewed_at: "2027-01-10T12:00:00Z",
  completed_at: null,
};
const response: RoadmapProgressResponse = {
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
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((yes) => {
    resolve = yes;
  });
  return { promise, resolve };
}
let mounts = 0;
function Probe() {
  const { ready } = useRoadmapProgress(),
    bookmarks = useBookmarks(),
    [raw, setRaw] = useState("");
  useEffect(() => {
    mounts++;
  }, []);
  return (
    <>
      <label>
        Active raw answer
        <input value={raw} onChange={(event) => setRaw(event.target.value)} />
      </label>
      <output aria-label="Progress ready">{String(ready)}</output>
      <output aria-label="Bookmark state">
        {String(bookmarks?.rows.get(`probability:${topic}`)?.bookmarked ?? false)}
      </output>
      <output aria-label="Pending bookmarks">{bookmarks?.pending.size ?? 0}</output>
      <button type="button" onClick={() => void bookmarks?.setBookmark("probability", topic, true)}>
        Bookmark
      </button>
    </>
  );
}
function shell() {
  return (
    <RoadmapProviders>
      <Probe />
    </RoadmapProviders>
  );
}
function mocks() {
  return {
    progress: vi.spyOn(api, "roadmapProgress").mockResolvedValue(response),
    bookmarks: vi.spyOn(api, "topicBookmarks").mockResolvedValue({ items: [] }),
    put: vi.spyOn(api, "updateRoadmapProgress").mockResolvedValue(item),
  };
}
function queued(count = 1) {
  localStorage.setItem(
    PENDING,
    JSON.stringify(
      Array.from({ length: count }, (_, i) => ({
        id: `queued-${i}`,
        roadmapSlug: "probability",
        topicSlug: topic,
        update: { status: "in_progress", time_spent_seconds: 5 },
      })),
    ),
  );
}
beforeEach(() => {
  localStorage.clear();
  route.path = "/roadmaps/coverage";
  mounts = 0;
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it.each(["/roadmaps/coverage", "/roadmaps/notes", "/roadmaps/reference"])(
  "makes exact passive route %s no initialization, cache writes or online queue flush",
  async (path) => {
    route.path = path;
    queued();
    const before = localStorage.getItem(PENDING),
      load = mocks(),
      storage = vi.spyOn(Storage.prototype, "setItem");
    render(shell());
    fireEvent(window, new Event("online"));
    await act(async () => {});
    expect(load.progress).not.toHaveBeenCalled();
    expect(load.bookmarks).not.toHaveBeenCalled();
    expect(load.put).not.toHaveBeenCalled();
    expect(storage).not.toHaveBeenCalled();
    expect(localStorage.getItem(PENDING)).toBe(before);
    expect(screen.getByLabelText("Progress ready")).toHaveTextContent("false");
  },
);
it.each([
  null,
  "/roadmaps",
  "/roadmaps/coverage/child",
  "/roadmaps/coverage-old",
  "/roadmaps/notes/topic",
  "/roadmaps/reference/topic",
])("does not broaden passive matching for %s", (path) => {
  expect(passiveRoadmapRoute(path)).toBe(false);
});

it("resumes queued recovery on active navigation without unmounting the child or losing partial input", async () => {
  queued();
  const load = mocks(),
    view = render(shell());
  fireEvent.change(screen.getByLabelText("Active raw answer"), { target: { value: "1/(" } });
  route.path = "/roadmaps/probability";
  view.rerender(shell());
  await waitFor(() => expect(load.put).toHaveBeenCalledTimes(1));
  expect(load.progress).toHaveBeenCalledTimes(1);
  expect(load.bookmarks).toHaveBeenCalledTimes(1);
  expect(screen.getByLabelText("Active raw answer")).toHaveValue("1/(");
  expect(mounts).toBe(1);
  expect(localStorage.getItem(PENDING)).toBe("[]");
});
it("a late active GET cannot initiate queued writes after entering a passive route", async () => {
  route.path = "/roadmaps/probability";
  queued();
  const load = mocks(),
    pending = deferred<RoadmapProgressResponse>();
  load.progress.mockReturnValueOnce(pending.promise);
  const view = render(shell());
  route.path = "/roadmaps/coverage";
  view.rerender(shell());
  await act(async () => pending.resolve(response));
  expect(load.put).not.toHaveBeenCalled();
  expect(JSON.parse(localStorage.getItem(PENDING)!)).toHaveLength(1);
  route.path = "/roadmaps/probability";
  view.rerender(shell());
  await waitFor(() => expect(load.put).toHaveBeenCalledTimes(1));
  expect(mounts).toBe(1);
});
it("finishes an authorized queued save but pauses the next save and retains its intent until active again", async () => {
  route.path = "/roadmaps/probability";
  queued(2);
  const load = mocks(),
    saving = deferred<RoadmapProgressItem>();
  load.put.mockReturnValueOnce(saving.promise);
  const view = render(shell());
  await waitFor(() => expect(load.put).toHaveBeenCalledTimes(1));
  route.path = "/roadmaps/coverage";
  view.rerender(shell());
  await act(async () => saving.resolve(item));
  expect(load.put).toHaveBeenCalledTimes(1);
  expect(JSON.parse(localStorage.getItem(PENDING)!)).toHaveLength(1);
  const storage = vi.spyOn(Storage.prototype, "setItem");
  fireEvent(window, new Event("online"));
  await act(async () => {});
  expect(storage).not.toHaveBeenCalled();
  route.path = "/roadmaps/probability";
  view.rerender(shell());
  await waitFor(() => expect(load.put).toHaveBeenCalledTimes(2));
  expect(localStorage.getItem(PENDING)).toBe("[]");
  expect(mounts).toBe(1);
});
it("preserves the acknowledgement of an already authorized bookmark save while passive", async () => {
  route.path = "/roadmaps/probability";
  mocks();
  const saved = deferred<{
    roadmap_slug: string;
    topic_slug: string;
    bookmarked: boolean;
    revision: number;
    updated_at: string;
    available: boolean;
    study_url: string;
  }>();
  const put = vi.spyOn(api, "saveTopicBookmark").mockReturnValue(saved.promise);
  const view = render(shell());
  await waitFor(() => expect(screen.getByLabelText("Progress ready")).toHaveTextContent("true"));
  fireEvent.click(screen.getByRole("button", { name: "Bookmark" }));
  await waitFor(() => expect(put).toHaveBeenCalledTimes(1));
  route.path = "/roadmaps/coverage";
  view.rerender(shell());
  await act(async () =>
    saved.resolve({
      roadmap_slug: "probability",
      topic_slug: topic,
      bookmarked: true,
      revision: 1,
      updated_at: "2027-01-10T12:00:00Z",
      available: true,
      study_url: `/roadmaps/probability/${topic}`,
    }),
  );
  expect(screen.getByLabelText("Bookmark state")).toHaveTextContent("true");
  expect(screen.getByLabelText("Pending bookmarks")).toHaveTextContent("0");
  expect(mounts).toBe(1);
});
it("keeps a real active assessment workspace and raw partial answer mounted across passive transitions", async () => {
  route.path = "/roadmaps/probability";
  mocks();
  const session: AssessmentSession = {
    id: "coverage-active",
    roadmap_slug: "probability",
    topic_slug: topic,
    stage_index: 0,
    mode: "practice",
    state: "active",
    expires_at: "2099-01-01T00:00:00Z",
    expires_in_seconds: 600,
    pass_score: 75,
    hint_usage: {},
    questions: [
      {
        id: "coverage-active-question",
        kind: "number",
        prompt: "Enter a rational value.",
        hints: [],
        hint_count: 2,
        concept: "Exact rational input",
        difficulty: "foundation",
        topic_slug: topic,
        lesson_title: "Sum and product rules",
      },
    ],
  };
  const start = vi.spyOn(api, "startAssessment"),
    resume = vi.spyOn(api, "resumeAssessment");
  vi.spyOn(api, "saveAssessmentDraft").mockImplementation(async (_id, body) => ({ ...session, draft: body }));
  const workspace = () => (
    <RoadmapProviders>
      <AssessmentPanel roadmapSlug="probability" topicSlug={topic} selectedSession={session} />
    </RoadmapProviders>
  );
  const view = render(workspace()),
    input = await screen.findByLabelText("Answer to question 1");
  fireEvent.change(input, { target: { value: "1/(" } });
  route.path = "/roadmaps/coverage";
  view.rerender(workspace());
  expect(screen.getByLabelText("Answer to question 1")).toBe(input);
  expect(input).toHaveValue("1/(");
  route.path = "/roadmaps/probability";
  view.rerender(workspace());
  expect(screen.getByLabelText("Answer to question 1")).toBe(input);
  expect(input).toHaveValue("1/(");
  expect(start).not.toHaveBeenCalled();
  expect(resume).not.toHaveBeenCalled();
});
it.each(["/roadmaps/coverage", "/roadmaps/notes", "/roadmaps/reference"])(
  "hydrates passive SSR at %s consistently without profile or cache writes",
  async (path) => {
    route.path = path;
    const load = mocks(),
      storage = vi.spyOn(Storage.prototype, "setItem"),
      recover = vi.fn(),
      container = document.createElement("div");
    container.innerHTML = renderToString(shell());
    document.body.append(container);
    let root: ReturnType<typeof hydrateRoot>;
    await act(async () => {
      root = hydrateRoot(container, shell(), { onRecoverableError: recover });
    });
    expect(recover).not.toHaveBeenCalled();
    expect(load.progress).not.toHaveBeenCalled();
    expect(load.bookmarks).not.toHaveBeenCalled();
    expect(storage).not.toHaveBeenCalled();
    await act(async () => root.unmount());
    container.remove();
  },
);
