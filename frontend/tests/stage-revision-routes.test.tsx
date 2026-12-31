import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import Page from "@/app/roadmaps/revise/page";
import Layout from "@/app/roadmaps/layout";
import Landing from "@/app/roadmaps/page";
import Learning from "@/app/roadmaps/learning/page";
import { StageCoverageView } from "@/components/roadmaps/stage-coverage";
import { passiveRoadmapRoute, RoadmapProviders } from "@/components/roadmaps/roadmap-providers";
import { coverageFixture } from "@/tests/fixtures/stage-coverage";
import { api } from "@/lib/api";
import { roadmapMap } from "@/lib/roadmaps";
import { useState } from "react";
const route = vi.hoisted(() => ({ path: "/roadmaps/revise", push: vi.fn() }));
vi.mock("next/navigation", () => ({
  usePathname: () => route.path,
  useRouter: () => ({ push: route.push }),
  useSearchParams: () => null,
}));
vi.mock("@/components/roadmaps/authored-curriculum-summary", () => ({
  AuthoredCurriculumSummary: () => null,
}));
vi.mock("@/components/roadmaps/roadmap-catalog", () => ({ RoadmapCatalog: () => null }));
vi.mock("@/components/roadmaps/learning-dashboard", () => ({ LearningDashboard: () => null }));
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  route.path = "/roadmaps/revise";
  route.push.mockClear();
  localStorage.clear();
  window.history.replaceState(null, "", "/");
});
beforeEach(() => window.history.replaceState(null, "", "/roadmaps/revise?subject=calculus&stage=3"));

it("awaits the required Next searchParams prop and identifies an empty scope's default", async () => {
  window.history.replaceState(null, "", "/roadmaps/revise");
  vi.spyOn(api, "stageCoverage").mockResolvedValue(coverageFixture());
  render(await Page({ searchParams: Promise.resolve({}) }));
  await screen.findByText("Six authored lessons available");
  expect(screen.getByText(/The default view opens Stage 1 of Probability/)).toBeVisible();
  expect(screen.getByText(roadmapMap.probability!.stages[0]!.title)).toBeVisible();
});

it("the real passive route/layout uses only one read-only aggregate with no profile, history or mutation request", async () => {
  localStorage.setItem(
    "brainhub:roadmap-progress-pending:v2",
    JSON.stringify([
      {
        id: "queued",
        roadmapSlug: "calculus",
        topicSlug: "derivative-from-first-principles",
        update: { status: "in_progress", time_spent_seconds: 5 },
      },
    ]),
  );
  const fetch = vi.fn(async () => ({ ok: true, status: 200, json: async () => coverageFixture() }));
  vi.stubGlobal("fetch", fetch);
  const storage = vi.spyOn(Storage.prototype, "setItem"),
    before = localStorage.getItem("brainhub:roadmap-progress-pending:v2");
  render(
    <Layout>{await Page({ searchParams: Promise.resolve({ subject: "calculus", stage: "3" }) })}</Layout>,
  );
  await screen.findByText("Six authored lessons available");
  fireEvent(window, new Event("online"));
  await act(async () => {});
  expect(fetch).toHaveBeenCalledTimes(1);
  const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
  expect(new URL(url).pathname).toBe("/api/roadmaps/coverage");
  expect(init.method ?? "GET").toBe("GET");
  expect(init.cache).toBe("no-store");
  expect(storage).not.toHaveBeenCalled();
  expect(localStorage.getItem("brainhub:roadmap-progress-pending:v2")).toBe(before);
});
it.each([
  { subject: ["calculus", "calculus"], stage: "3" },
  { subject: "calculus", stage: ["3", "3"] },
  { subject: "calculus", stage: "3", mode: "study" },
])("invalid server query %# applies no alternate stage and starts no assessment", async (search) => {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(search))
    for (const item of Array.isArray(value) ? value : [value]) params.append(key, item);
  window.history.replaceState(null, "", "/roadmaps/revise?" + params);
  vi.spyOn(api, "stageCoverage").mockResolvedValue(coverageFixture());
  const start = vi.spyOn(api, "startAssessment");
  render(await Page({ searchParams: Promise.resolve(search) }));
  expect(screen.getByRole("alert")).toHaveTextContent("No alternate stage was opened");
  expect(
    screen.queryByRole("heading", { name: roadmapMap.calculus!.stages[2]!.title }),
  ).not.toBeInTheDocument();
  expect(start).not.toHaveBeenCalled();
});
it.each([Landing, Learning])("exposes an additive revision destination", (Destination) => {
  render(<Destination />);
  expect(screen.getByRole("link", { name: "Stage revision workspace" })).toHaveAttribute(
    "href",
    "/roadmaps/revise",
  );
});
it("connects all fifty canonical coverage cards to their exact revision stage without release claims", async () => {
  vi.spyOn(api, "stageCoverage").mockResolvedValue(coverageFixture());
  render(<StageCoverageView />);
  await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("15 authored"));
  const links = screen.getAllByRole("link", { name: /Revise Stage/ });
  expect(links).toHaveLength(50);
  expect(links[2]).toHaveAttribute("href", "/roadmaps/revise?subject=probability&stage=3");
  expect(links[9]).toHaveAttribute("href", "/roadmaps/revise?subject=probability&stage=10");
  expect(links.every((link) => link.getAttribute("target") === "_blank")).toBe(true);
});
it("matches only the new exact passive route and preserves child state on return to active browsing", async () => {
  expect(passiveRoadmapRoute("/roadmaps/revise")).toBe(true);
  expect(passiveRoadmapRoute("/roadmaps/revise/topic")).toBe(false);
  expect(passiveRoadmapRoute("/roadmaps/revise-old")).toBe(false);
  const progress = vi.spyOn(api, "roadmapProgress").mockResolvedValue({
      items: [],
      summary: {
        total: 300,
        started: 0,
        completed: 0,
        average_quiz_score: 0,
        time_spent_seconds: 0,
        roadmaps: [],
      },
    }),
    bookmarks = vi.spyOn(api, "topicBookmarks").mockResolvedValue({ items: [] });
  function Persistent() {
    const [raw, setRaw] = useState("");
    return (
      <label>
        Existing active draft
        <input value={raw} onChange={(event) => setRaw(event.target.value)} />
      </label>
    );
  }
  const shell = () => (
      <RoadmapProviders>
        <Persistent />
      </RoadmapProviders>
    ),
    view = render(shell());
  fireEvent.change(screen.getByLabelText("Existing active draft"), { target: { value: "1/(" } });
  expect(progress).not.toHaveBeenCalled();
  expect(bookmarks).not.toHaveBeenCalled();
  route.path = "/roadmaps/calculus";
  view.rerender(shell());
  await waitFor(() => expect(progress).toHaveBeenCalledTimes(1));
  expect(screen.getByLabelText("Existing active draft")).toHaveValue("1/(");
});
