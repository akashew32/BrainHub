import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { StageRevisionWorkspace } from "@/components/roadmaps/stage-revision-workspace";
import { parseRevisionLocation, revisionHref } from "@/lib/stage-revision";
import { coverageFixture } from "@/tests/fixtures/stage-coverage";
import { roadmapMap } from "@/lib/roadmaps";
import { api } from "@/lib/api";
import { parseStudyLocation } from "@/lib/study-focus";
const navigation = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => navigation,
  usePathname: () => "/roadmaps/revise",
  useSearchParams: () => null,
}));
const titles = roadmapMap.calculus!.stages[2]!.topics;
const location = (subject = "calculus", stage = "3") => parseRevisionLocation({ subject, stage });
const workspace = (subject = "calculus", stage = "3") => {
  window.history.replaceState(null, "", revisionHref(subject, Number(stage) - 1));
  return <StageRevisionWorkspace location={location(subject, stage)} />;
};
beforeEach(() => window.history.replaceState(null, "", revisionHref("calculus", 2)));
const confirmed = () =>
  waitFor(() => expect(screen.getByText("Six authored lessons available")).toBeVisible());
const select = (index = 0) =>
  fireEvent.click(screen.getByLabelText(`Include ${titles[index]} in focused study`));
function deferred<T>() {
  let resolve!: (value: T) => void, reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  navigation.push.mockClear();
  localStorage.clear();
  window.history.replaceState(null, "", "/");
});

it("starts with six canonical topics, no selected study focus and unknown evidence on SSR", () => {
  const load = vi.spyOn(api, "stageCoverage"),
    html = renderToString(workspace());
  expect(html).toContain("Publication unknown");
  expect(html).toContain("Both are unknown until confirmed");
  expect(html).toContain("only in this mounted visit");
  expect(html).not.toContain("Review focused study in a new tab");
  expect(load).not.toHaveBeenCalled();
});
it("shows exact stage-three independent evidence and explicit resource links", async () => {
  vi.spyOn(api, "stageCoverage").mockResolvedValue(coverageFixture());
  render(workspace());
  await confirmed();
  expect(screen.getByText(/0\/6 lessons qualify independently/)).toBeVisible();
  expect(screen.getByRole("link", { name: "Stage 3 readiness and exam" })).toHaveAttribute(
    "href",
    "/roadmaps/calculus/exam?stage=3",
  );
  expect(screen.getByRole("link", { name: "Stage notes library" })).toHaveAttribute(
    "href",
    "/roadmaps/notes?subject=calculus&stage=3",
  );
  expect(screen.getByRole("link", { name: "Subject mathematics reference" })).toHaveAttribute(
    "href",
    "/roadmaps/reference?subject=calculus",
  );
  expect(screen.getByRole("link", { name: "Choose a saved assessment" })).toHaveAttribute(
    "href",
    "/roadmaps/sessions",
  );
  expect(screen.getByRole("link", { name: /Explore derivatives/ })).toHaveAttribute("target", "_blank");
});
it("builds only an explicit canonical56 study link with the selected topics and minutes", async () => {
  vi.spyOn(api, "stageCoverage").mockResolvedValue(coverageFixture());
  render(workspace());
  await confirmed();
  expect(screen.queryByRole("link", { name: "Review focused study in a new tab" })).not.toBeInTheDocument();
  select(2);
  select(0);
  fireEvent.change(screen.getByLabelText("Study minutes"), { target: { value: "5" } });
  const link = screen.getByRole("link", { name: "Review focused study in a new tab" }),
    parsed = parseStudyLocation(new URLSearchParams(link.getAttribute("href")!.split("?")[1]));
  expect(parsed.error).toBeNull();
  expect(parsed.options.subject).toBe("calculus");
  expect(parsed.options.topics).toHaveLength(2);
  expect(parsed.options.budget).toBe("5");
  expect(link).toHaveAttribute("target", "_blank");
});
it("preserves raw partial minutes and blocks instead of coercing a study budget", async () => {
  vi.spyOn(api, "stageCoverage").mockResolvedValue(coverageFixture());
  render(workspace());
  await confirmed();
  select();
  fireEvent.change(screen.getByLabelText("Study minutes"), { target: { value: "1/" } });
  expect(screen.getByLabelText("Study minutes")).toHaveValue("1/");
  expect(screen.getByLabelText("Study minutes")).toHaveAttribute("aria-invalid", "true");
  expect(screen.queryByRole("link", { name: "Review focused study in a new tab" })).not.toBeInTheDocument();
});
it("retains stage-local choices, scratch/checklists/reflection and filters across URL scopes", async () => {
  vi.spyOn(api, "stageCoverage").mockResolvedValue(coverageFixture());
  const view = render(workspace());
  await confirmed();
  select();
  fireEvent.change(screen.getByLabelText(`Scratch draft for ${titles[0]}`), { target: { value: "1/(" } });
  fireEvent.click(screen.getAllByLabelText("I reviewed this topic’s explanation")[0]!);
  fireEvent.change(screen.getByLabelText("Remaining gaps and next step"), {
    target: { value: "Check the missing hypothesis." },
  });
  fireEvent.change(screen.getByLabelText("Topic view"), { target: { value: "selected" } });
  view.rerender(workspace("real-analysis", "3"));
  expect(screen.getByLabelText("Remaining gaps and next step")).toHaveValue("");
  fireEvent.change(screen.getByLabelText("Remaining gaps and next step"), {
    target: { value: "Another stage plan." },
  });
  view.rerender(workspace());
  expect(screen.getByLabelText("Remaining gaps and next step")).toHaveValue("Check the missing hypothesis.");
  expect(screen.getByLabelText(`Scratch draft for ${titles[0]}`)).toHaveValue("1/(");
  expect(screen.getByLabelText("I reviewed this topic’s explanation")).toBeChecked();
  expect(screen.getByLabelText("Topic view")).toHaveValue("selected");
});
it("filters without discarding hidden scratch drafts or changing server readiness", async () => {
  const load = vi.spyOn(api, "stageCoverage").mockResolvedValue(coverageFixture());
  render(workspace());
  await confirmed();
  fireEvent.change(screen.getByLabelText(`Scratch draft for ${titles[1]}`), {
    target: { value: "Unfinished second topic" },
  });
  select(0);
  fireEvent.change(screen.getByLabelText("Topic view"), { target: { value: "selected" } });
  expect(screen.queryByLabelText(`Scratch draft for ${titles[1]}`)).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Topic view"), { target: { value: "all" } });
  expect(screen.getByLabelText(`Scratch draft for ${titles[1]}`)).toHaveValue("Unfinished second topic");
  fireEvent.click(screen.getAllByLabelText("I attempted a retrieval or worked example")[0]!);
  expect(screen.getByText(/0\/6 lessons qualify independently/)).toBeVisible();
  expect(load).toHaveBeenCalledTimes(1);
});
it("retains drafts during an invalid URL and requires explicit valid navigation", async () => {
  vi.spyOn(api, "stageCoverage").mockResolvedValue(coverageFixture());
  const view = render(workspace());
  await confirmed();
  fireEvent.change(screen.getByLabelText("Remaining gaps and next step"), {
    target: { value: "Keep this." },
  });
  window.history.replaceState(null, "", "/roadmaps/revise?subject=constructor&stage=3");
  view.rerender(
    <StageRevisionWorkspace location={parseRevisionLocation({ subject: "constructor", stage: "3" })} />,
  );
  expect(screen.getByRole("alert")).toHaveTextContent("No alternate stage was opened");
  expect(screen.queryByLabelText("Study minutes")).not.toBeInTheDocument();
  view.rerender(workspace());
  expect(screen.getByLabelText("Remaining gaps and next step")).toHaveValue("Keep this.");
  fireEvent.change(screen.getByLabelText("Revision subject"), { target: { value: "probability" } });
  fireEvent.change(screen.getByLabelText("Revision stage"), { target: { value: "2" } });
  fireEvent.submit(screen.getByRole("form", { name: "Choose a revision stage" }));
  expect(navigation.push).toHaveBeenCalledWith(revisionHref("probability", 1), { scroll: false });
});
it("keeps authored availability and unknown owned evidence distinct from outlines or zero", async () => {
  const data = coverageFixture();
  data.profile_state = "uninitialized";
  for (const r of data.roadmaps)
    for (const s of r.stages)
      if (s.availability === "authored") {
        s.readiness = null;
        s.readiness_state = "profile_needed";
      }
  vi.spyOn(api, "stageCoverage").mockResolvedValue(data);
  render(workspace());
  await confirmed();
  expect(screen.getByText(/No established local profile was found/)).toBeVisible();
  expect(screen.queryByText(/0\/6 lessons qualify/)).not.toBeInTheDocument();
  select();
  expect(screen.getByRole("link", { name: "Review focused study in a new tab" })).toBeVisible();
});
it("shows outline topics and scratch planning without released study or exam claims", async () => {
  vi.spyOn(api, "stageCoverage").mockResolvedValue(coverageFixture());
  render(workspace("calculus", "4"));
  await screen.findByText("Outline — teaching content not released");
  expect(screen.getAllByRole("checkbox", { name: /Include/ })).toHaveLength(6);
  expect(
    screen
      .getAllByRole("checkbox", { name: /Include/ })
      .every((control) => (control as HTMLInputElement).disabled),
  ).toBe(true);
  expect(screen.queryByRole("link", { name: /readiness and exam/ })).not.toBeInTheDocument();
  expect(screen.getAllByRole("link", { name: /Browse topic context/ })).toHaveLength(6);
});
it("retains selection intent on publication loss and never silently broadens the plan", async () => {
  const waiting = deferred<ReturnType<typeof coverageFixture>>(),
    load = vi
      .spyOn(api, "stageCoverage")
      .mockResolvedValueOnce(coverageFixture())
      .mockReturnValueOnce(waiting.promise);
  render(workspace());
  await confirmed();
  select();
  fireEvent.change(screen.getByLabelText("Remaining gaps and next step"), {
    target: { value: "Keep through failure" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Refresh revision coverage" }));
  expect(screen.queryByRole("link", { name: "Review focused study in a new tab" })).not.toBeInTheDocument();
  expect(screen.getByLabelText(`Include ${titles[0]} in focused study`)).toBeChecked();
  const outline = coverageFixture(),
    s = outline.roadmaps.find((r) => r.slug === "calculus")!.stages[2]!;
  s.availability = "outline";
  s.exam_url = null;
  s.readiness_state = "not_applicable";
  s.readiness = null;
  await act(async () => waiting.resolve(outline));
  expect(screen.getByText("Outline — teaching content not released")).toBeVisible();
  expect(screen.getByLabelText(`Include ${titles[0]} in focused study`)).toBeChecked();
  expect(screen.getByLabelText("Remaining gaps and next step")).toHaveValue("Keep through failure");
  expect(load).toHaveBeenCalledTimes(2);
});
it("rejects malformed coverage and can retry without losing the visit plan", async () => {
  const invalid = coverageFixture();
  invalid.roadmaps[0]!.stages[2]!.stage_index = 1;
  vi.spyOn(api, "stageCoverage").mockResolvedValueOnce(invalid).mockResolvedValueOnce(coverageFixture());
  render(workspace());
  fireEvent.change(screen.getByLabelText("Remaining gaps and next step"), {
    target: { value: "Still mine" },
  });
  await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("could not be confirmed"));
  expect(screen.getByText("Publication unknown")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Retry revision coverage" }));
  await confirmed();
  expect(screen.getByLabelText("Remaining gaps and next step")).toHaveValue("Still mine");
});
it("ignores an older response after refresh and displays the current URL stage", async () => {
  const old = deferred<ReturnType<typeof coverageFixture>>(),
    latest = coverageFixture(),
    load = vi.spyOn(api, "stageCoverage").mockReturnValueOnce(old.promise).mockResolvedValueOnce(latest);
  const view = render(workspace());
  await waitFor(() => expect(load).toHaveBeenCalledTimes(1));
  view.rerender(workspace("real-analysis", "3"));
  fireEvent.click(screen.getByRole("button", { name: "Refresh revision coverage" }));
  await confirmed();
  await act(async () => old.reject(new Error("stale failure")));
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(screen.getByText(roadmapMap["real-analysis"]!.stages[2]!.title)).toBeVisible();
  expect(load.mock.calls[0]![0]!.aborted).toBe(true);
});
it("reset affects only the current stage and reloading starts a genuinely empty visit", async () => {
  vi.spyOn(api, "stageCoverage").mockResolvedValue(coverageFixture());
  const view = render(workspace());
  await confirmed();
  fireEvent.change(screen.getByLabelText("Remaining gaps and next step"), { target: { value: "First" } });
  view.rerender(workspace("calculus", "2"));
  fireEvent.change(screen.getByLabelText("Remaining gaps and next step"), { target: { value: "Second" } });
  fireEvent.click(screen.getByRole("button", { name: "Reset this stage’s visit plan" }));
  expect(screen.getByLabelText("Remaining gaps and next step")).toHaveValue("");
  view.rerender(workspace());
  expect(screen.getByLabelText("Remaining gaps and next step")).toHaveValue("First");
  view.unmount();
  render(workspace());
  expect(screen.getByLabelText("Remaining gaps and next step")).toHaveValue("");
});
it("makes no mutation/storage calls and preserves existing saved choice/draft bytes", async () => {
  localStorage.setItem("brainhub:study-choice:v1:local-quant", '{"existing":"choice"}');
  localStorage.setItem("brainhub:assessment:v2:old", '{"raw":"1/("}');
  const before = { ...localStorage };
  const storage = vi.spyOn(Storage.prototype, "setItem"),
    start = vi.spyOn(api, "startAssessment"),
    save = vi.spyOn(api, "saveStudyPreferences"),
    draft = vi.spyOn(api, "saveAssessmentDraft");
  vi.spyOn(api, "stageCoverage").mockResolvedValue(coverageFixture());
  render(workspace());
  await confirmed();
  select();
  fireEvent.change(screen.getByLabelText("Remaining gaps and next step"), {
    target: { value: "A visit thought" },
  });
  fireEvent.click(screen.getAllByLabelText("I reviewed this topic’s explanation")[0]!);
  expect(storage).not.toHaveBeenCalled();
  expect(start).not.toHaveBeenCalled();
  expect(save).not.toHaveBeenCalled();
  expect(draft).not.toHaveBeenCalled();
  expect({ ...localStorage }).toEqual(before);
});
it("hydrates deterministic unknown SSR and aborts its read on unmount", async () => {
  const load = vi.spyOn(api, "stageCoverage").mockResolvedValue(coverageFixture()),
    recover = vi.fn(),
    container = document.createElement("div");
  container.innerHTML = renderToString(workspace());
  document.body.append(container);
  let root: ReturnType<typeof hydrateRoot>;
  await act(async () => {
    root = hydrateRoot(container, workspace(), { onRecoverableError: recover });
  });
  await confirmed();
  expect(recover).not.toHaveBeenCalled();
  expect(load).toHaveBeenCalledTimes(1);
  await act(async () => root.unmount());
  expect(load.mock.calls[0]![0]!.aborted).toBe(true);
  container.remove();
});
it("hydrates old server scope safely before applying the current browser stage", async () => {
  const load = vi.spyOn(api, "stageCoverage").mockResolvedValue(coverageFixture()),
    recover = vi.fn(),
    initial = location(),
    container = document.createElement("div");
  container.innerHTML = renderToString(<StageRevisionWorkspace location={initial} />);
  expect(container.textContent).toContain(roadmapMap.calculus!.stages[2]!.title);
  document.body.append(container);
  window.history.replaceState(null, "", revisionHref("real-analysis", 2));
  let root: ReturnType<typeof hydrateRoot>;
  await act(async () => {
    root = hydrateRoot(container, <StageRevisionWorkspace location={initial} />, {
      onRecoverableError: recover,
    });
  });
  await confirmed();
  expect(screen.getByText(roadmapMap["real-analysis"]!.stages[2]!.title)).toBeVisible();
  expect(screen.queryByText(roadmapMap.calculus!.stages[2]!.title)).not.toBeInTheDocument();
  expect(recover).not.toHaveBeenCalled();
  expect(load).toHaveBeenCalledTimes(1);
  await act(async () => root.unmount());
  container.remove();
});

it("makes immediate Back URL authority override old Page props, then restores stage drafts", async () => {
  vi.spyOn(api, "stageCoverage").mockResolvedValue(coverageFixture());
  const initial = location(),
    view = render(<StageRevisionWorkspace location={initial} />);
  await confirmed();
  select();
  fireEvent.change(screen.getByLabelText(`Scratch draft for ${titles[0]}`), {
    target: { value: "Keep exact 1/(" },
  });
  await act(async () => {
    window.history.pushState(null, "", revisionHref("real-analysis", 2));
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
  expect(screen.getByText(roadmapMap["real-analysis"]!.stages[2]!.title)).toBeVisible();
  expect(screen.queryByRole("link", { name: "Review focused study in a new tab" })).not.toBeInTheDocument();
  view.rerender(<StageRevisionWorkspace location={initial} />);
  expect(screen.getByText(roadmapMap["real-analysis"]!.stages[2]!.title)).toBeVisible();
  await act(async () => {
    window.history.replaceState(null, "", "/roadmaps/revise?subject=calculus&stage=03");
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
  expect(screen.getByRole("alert")).toHaveTextContent("No alternate stage");
  expect(screen.queryByLabelText("Study minutes")).not.toBeInTheDocument();
  await act(async () => {
    window.history.replaceState(null, "", revisionHref("calculus", 2));
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
  expect(screen.getByLabelText(`Scratch draft for ${titles[0]}`)).toHaveValue("Keep exact 1/(");
  expect(screen.getByRole("link", { name: "Review focused study in a new tab" })).toBeVisible();
});
it.each(["pushState", "replaceState"] as const)(
  "guards a stale link and edit during %s before Next or popstate rerenders",
  async (method) => {
    vi.spyOn(api, "stageCoverage").mockResolvedValue(coverageFixture());
    render(workspace());
    await confirmed();
    select();
    const input = screen.getByLabelText(`Scratch draft for ${titles[0]}`);
    fireEvent.change(input, { target: { value: "Original A draft" } });
    const link = screen.getByRole("link", { name: "Review focused study in a new tab" });
    window.history[method](null, "", revisionHref("real-analysis", 2));
    const click = new MouseEvent("click", { bubbles: true, cancelable: true });
    await act(async () => {
      link.dispatchEvent(click);
    });
    expect(click.defaultPrevented).toBe(true);
    expect(screen.getByText(roadmapMap["real-analysis"]!.stages[2]!.title)).toBeVisible();
    await act(async () => {
      window.history.replaceState(null, "", revisionHref("calculus", 2));
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    const oldInput = screen.getByLabelText(`Scratch draft for ${titles[0]}`);
    window.history[method](null, "", revisionHref("real-analysis", 2));
    fireEvent.change(oldInput, { target: { value: "Must not overwrite A" } });
    expect(screen.getByText(roadmapMap["real-analysis"]!.stages[2]!.title)).toBeVisible();
    await act(async () => {
      window.history.replaceState(null, "", revisionHref("calculus", 2));
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    expect(screen.getByLabelText(`Scratch draft for ${titles[0]}`)).toHaveValue("Original A draft");
  },
);
it("keeps selected ready topics and their hidden drafts in the exact focus when filtering gaps", async () => {
  const data = coverageFixture(),
    r = data.roadmaps.find((r) => r.slug === "calculus")!.stages[2]!.readiness!;
  r.ready_lessons = 1;
  r.lessons[0]!.status = "ready";
  r.lessons[0]!.best_independent_score = 100;
  r.lessons[0]!.best_score = 100;
  vi.spyOn(api, "stageCoverage").mockResolvedValue(data);
  render(workspace());
  await confirmed();
  select(0);
  select(1);
  fireEvent.change(screen.getByLabelText(`Scratch draft for ${titles[0]}`), {
    target: { value: "Ready topic scratch" },
  });
  fireEvent.change(screen.getByLabelText("Topic view"), { target: { value: "needs_practice" } });
  expect(screen.queryByLabelText(`Scratch draft for ${titles[0]}`)).not.toBeInTheDocument();
  const href = screen.getByRole("link", { name: "Review focused study in a new tab" }).getAttribute("href")!;
  expect(parseStudyLocation(new URLSearchParams(href.split("?")[1])).options.topics).toHaveLength(2);
  fireEvent.change(screen.getByLabelText("Topic view"), { target: { value: "all" } });
  expect(screen.getByLabelText(`Scratch draft for ${titles[0]}`)).toHaveValue("Ready topic scratch");
});
it("isolates duplicate stars-and-bars slugs by subject and whole stage identity", async () => {
  vi.spyOn(api, "stageCoverage").mockResolvedValue(coverageFixture());
  const view = render(workspace("probability", "1"));
  await confirmed();
  fireEvent.change(screen.getByLabelText("Scratch draft for Stars and bars"), {
    target: { value: "Probability stars" },
  });
  view.rerender(workspace("discrete-math", "3"));
  expect(screen.getByLabelText("Scratch draft for Stars and bars")).toHaveValue("");
  fireEvent.change(screen.getByLabelText("Scratch draft for Stars and bars"), {
    target: { value: "Discrete stars" },
  });
  view.rerender(workspace("probability", "1"));
  expect(screen.getByLabelText("Scratch draft for Stars and bars")).toHaveValue("Probability stars");
});
