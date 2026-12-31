import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import { StageCoverageView } from "@/components/roadmaps/stage-coverage";
import Page from "@/app/roadmaps/coverage/page";
import { coverageFixture } from "@/tests/fixtures/stage-coverage";
import { api } from "@/lib/api";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
function deferred<T>() {
  let resolve!: (value: T) => void, reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}
const ready = async () =>
  waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("15 authored stages confirmed"));
const probability = () => screen.getByRole("region", { name: "Probability" });

it("SSR presents all planned topics with publication and readiness unknown until hydration", () => {
  const load = vi.spyOn(api, "stageCoverage");
  const html = renderToString(<Page />);
  expect(html).toContain("Publication unknown");
  expect(html).toContain("Readiness is unknown until confirmed");
  expect(html).not.toContain("0/6");
  expect(load).not.toHaveBeenCalled();
});
it("shows three authored stages with separate independent readiness and stage-three actions", async () => {
  vi.spyOn(api, "stageCoverage").mockResolvedValue(coverageFixture());
  render(<StageCoverageView />);
  await ready();
  const subject = probability();
  expect(subject).toHaveTextContent("6/6 lessons qualify independently");
  expect(subject).toHaveTextContent("5/6 lessons qualify independently");
  expect(subject).toHaveTextContent("0/6 lessons qualify independently");
  expect(within(subject).getByRole("link", { name: "Stage 3 readiness and exam" })).toHaveAttribute(
    "href",
    "/roadmaps/probability/exam?stage=3",
  );
  expect(within(subject).queryByRole("link", { name: "Stage 4 readiness and exam" })).not.toBeInTheDocument();
  expect(subject).toHaveTextContent("Outline — teaching content not released");
});
it("keeps null independent scores distinct from recorded zero and preserves reasons", async () => {
  const data = coverageFixture(),
    lesson = data.roadmaps[0]!.stages[2]!.readiness!.lessons[0]!;
  lesson.status = "independent_needed";
  lesson.best_score = 100;
  lesson.best_independent_score = 0;
  lesson.reason = "Assisted score does not qualify.";
  vi.spyOn(api, "stageCoverage").mockResolvedValue(data);
  render(<StageCoverageView />);
  await ready();
  expect(probability()).toHaveTextContent("independent full-practice score: 0%");
  expect(probability()).toHaveTextContent("independent full-practice score: not established");
  expect(probability()).toHaveTextContent(lesson.reason);
});
it("filters locally without requests, storage writes, or changes to the authoritative snapshot", async () => {
  const fetch = vi.spyOn(api, "stageCoverage").mockResolvedValue(coverageFixture()),
    storage = vi.spyOn(Storage.prototype, "setItem");
  render(<StageCoverageView />);
  await ready();
  fireEvent.change(screen.getByLabelText("Subject"), { target: { value: "real-analysis" } });
  fireEvent.change(screen.getByLabelText("Publication filter"), { target: { value: "outline" } });
  expect(screen.queryByRole("region", { name: "Probability" })).not.toBeInTheDocument();
  expect(screen.getAllByText("Outline — teaching content not released")).toHaveLength(7);
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(storage).not.toHaveBeenCalled();
});
it("keeps a confirmed authored stage unknown on partial readiness failure", async () => {
  const data = coverageFixture(),
    s = data.roadmaps[0]!.stages[2]!;
  s.readiness = null;
  s.readiness_state = "unavailable";
  s.error = "Retry current evidence.";
  vi.spyOn(api, "stageCoverage").mockResolvedValue(data);
  render(<StageCoverageView />);
  await ready();
  expect(probability()).toHaveTextContent("Independent readiness unknown. Retry current evidence.");
  expect(probability()).toHaveTextContent("6/6 lessons qualify independently");
  expect(within(probability()).getByRole("link", { name: "Stage 3 readiness and exam" })).toBeVisible();
});
it("explains absent owned identity without claiming zero or hiding browsing", async () => {
  const data = coverageFixture();
  data.profile_state = "uninitialized";
  for (const r of data.roadmaps)
    for (const s of r.stages)
      if (s.availability === "authored") {
        s.readiness = null;
        s.readiness_state = "profile_needed";
      }
  vi.spyOn(api, "stageCoverage").mockResolvedValue(data);
  render(<StageCoverageView />);
  await ready();
  expect(screen.getByText(/No established local learning profile/)).toBeVisible();
  expect(screen.queryByText(/0\/6 lessons/)).not.toBeInTheDocument();
  expect(screen.getAllByRole("link").length).toBeGreaterThan(300);
});
it("turns a publication outage into unknown availability and permits retry", async () => {
  const load = vi
    .spyOn(api, "stageCoverage")
    .mockRejectedValueOnce(new Error("Published curriculum unavailable."))
    .mockResolvedValueOnce(coverageFixture());
  render(<StageCoverageView />);
  await waitFor(() =>
    expect(screen.getByRole("alert")).toHaveTextContent("availability and readiness are unknown"),
  );
  expect(screen.queryByText("Outline — teaching content not released")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Retry stage coverage" }));
  await ready();
  expect(load).toHaveBeenCalledTimes(2);
});
it("rejects wrong-stage response data and clears prior eligibility as soon as refreshing starts", async () => {
  const waiting = deferred<ReturnType<typeof coverageFixture>>();
  const load = vi
    .spyOn(api, "stageCoverage")
    .mockResolvedValueOnce(coverageFixture())
    .mockReturnValueOnce(waiting.promise);
  render(<StageCoverageView />);
  await ready();
  fireEvent.click(screen.getByRole("button", { name: "Refresh stage coverage" }));
  expect(screen.queryByText(/Eligible for this stage’s/)).not.toBeInTheDocument();
  expect(screen.getByRole("status")).toHaveTextContent("unknown until confirmed");
  const wrong = coverageFixture();
  wrong.roadmaps[0]!.stages[2]!.readiness!.stage_index = 1;
  await act(async () => waiting.resolve(wrong));
  expect(screen.getByRole("alert")).toHaveTextContent("could not be confirmed");
  expect(load).toHaveBeenCalledTimes(2);
});
it("ignores older completions after a newer refresh even when the old transport ignores abort", async () => {
  const old = deferred<ReturnType<typeof coverageFixture>>(),
    latest = coverageFixture();
  latest.roadmaps[0]!.stages[2]!.readiness!.ready_lessons = 1;
  latest.roadmaps[0]!.stages[2]!.readiness!.lessons[0]!.status = "ready";
  const load = vi.spyOn(api, "stageCoverage").mockReturnValueOnce(old.promise).mockResolvedValueOnce(latest);
  render(<StageCoverageView />);
  await waitFor(() => expect(load).toHaveBeenCalledTimes(1));
  fireEvent.click(screen.getByRole("button", { name: "Refresh stage coverage" }));
  await ready();
  await act(async () => old.resolve(coverageFixture()));
  expect(probability()).toHaveTextContent("1/6 lessons qualify independently");
  expect(load.mock.calls[0]![0]!.aborted).toBe(true);
});
it("aborts on unmount and hydrates deterministic unknown markup into current evidence", async () => {
  const load = vi.spyOn(api, "stageCoverage").mockResolvedValue(coverageFixture()),
    recover = vi.fn();
  const container = document.createElement("div");
  container.innerHTML = renderToString(<StageCoverageView />);
  document.body.append(container);
  let root: ReturnType<typeof hydrateRoot>;
  await act(async () => {
    root = hydrateRoot(container, <StageCoverageView />, { onRecoverableError: recover });
  });
  await ready();
  expect(recover).not.toHaveBeenCalled();
  expect(load).toHaveBeenCalledTimes(1);
  await act(async () => root.unmount());
  expect(load.mock.calls[0]![0]!.aborted).toBe(true);
  container.remove();
});
