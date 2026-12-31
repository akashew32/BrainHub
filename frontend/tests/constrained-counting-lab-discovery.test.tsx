import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import Page from "@/app/roadmaps/explore/discrete-math/counting/page";
import { CONSTRAINED_COUNTING_TOPIC_MODES } from "@/lib/roadmap-exploration-connections";
import {
  constrainedCountingDefaults,
  constrainedCountingModeForTopic,
} from "@/lib/constrained-counting-lab-types";
import {
  explorationForLesson,
  explorationForRoadmap,
  explorationsForRoadmap,
  CONSTRAINED_COUNTING_LAB_URL,
  COUNTING_LAB_URL,
  RELATIONS_LAB_URL,
  LOGIC_LAB_URL,
} from "@/lib/roadmap-explorations";
import { explorationDirectory, filterExplorations } from "@/lib/exploration-directory";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it.each(CONSTRAINED_COUNTING_TOPIC_MODES)(
  "connects canonical $topic to the $mode public experiment",
  async ({ topic, mode }) => {
    expect(explorationForLesson("discrete-math", topic)).toBe(
      `${CONSTRAINED_COUNTING_LAB_URL}?lesson=${topic}`,
    );
    render(await Page({ searchParams: Promise.resolve({ lesson: topic }) }));
    expect(screen.getByLabelText("Counting experiment")).toHaveValue(mode);
    expect(screen.getByRole("heading", { name: "Constrained Counting Lab" })).toBeVisible();
    expect(screen.getByRole("link", { name: "← Discrete Math curriculum" })).toHaveAttribute(
      "href",
      "/roadmaps/discrete-math#stage-3",
    );
  },
);
it.each([undefined, ["stars-and-bars"], "constructor", "rsa-and-discrete-logarithm-intuition", ""])(
  "ignores unsupported or repeated topic value %s",
  async (lesson) => {
    expect(constrainedCountingModeForTopic(lesson)).toBe("compositions");
    render(await Page({ searchParams: Promise.resolve({ lesson }) }));
    expect(screen.getByLabelText("Counting experiment")).toHaveValue("compositions");
  },
);
it("preserves the older probability counting lab and both existing discrete-math contexts", () => {
  expect(explorationForLesson("probability", "stars-and-bars")).toBe(
    `${COUNTING_LAB_URL}?lesson=stars-and-bars`,
  );
  expect(explorationForLesson("discrete-math", "closures-and-transitive-reduction")).toBe(
    `${RELATIONS_LAB_URL}?lesson=closures-and-transitive-reduction`,
  );
  const entries = explorationsForRoadmap("discrete-math");
  expect(entries.map((entry) => entry.href)).toContain(`${LOGIC_LAB_URL}?subject=discrete-math`);
  expect(entries.map((entry) => entry.href)).toContain(RELATIONS_LAB_URL);
  expect(entries.map((entry) => entry.href)).toContain(CONSTRAINED_COUNTING_LAB_URL);
  expect(explorationForRoadmap("discrete-math")?.href).toBe(`${LOGIC_LAB_URL}?subject=discrete-math`);
});
it("adds public canonical directory connections without importing arithmetic or owned state", () => {
  const item = explorationDirectory().find((entry) => entry.baseHref === CONSTRAINED_COUNTING_LAB_URL)!;
  expect(item.topics.map((topic) => topic.topicSlug)).toEqual(
    CONSTRAINED_COUNTING_TOPIC_MODES.map((entry) => entry.topic),
  );
  expect(item.topics.every((topic) => topic.stageIndex === 2)).toBe(true);
  expect(filterExplorations([item], { q: "double counting", subject: "discrete-math" })).toHaveLength(1);
  expect(filterExplorations([item], { q: "stars bars", subject: "probability" })).toHaveLength(0);
  const registry = readFileSync(path.resolve(process.cwd(), "lib/roadmap-explorations.ts"), "utf8");
  expect(registry).not.toMatch(/from ["']@\/lib\/constrained-counting-lab["']/);
  const connections = readFileSync(
    path.resolve(process.cwd(), "lib/roadmap-exploration-connections.ts"),
    "utf8",
  );
  expect(connections).not.toMatch(/import |fetch\(|localStorage|private|answer\s*:/);
});
it("truthfully describes visit-local models, publication context and no general Ramsey calculator", async () => {
  const fetch = vi.spyOn(globalThis, "fetch"),
    get = vi.spyOn(Storage.prototype, "getItem"),
    set = vi.spyOn(Storage.prototype, "setItem");
  render(await Page({ searchParams: Promise.resolve({}) }));
  expect(screen.getByText(/They do not save answers or scores, record study time/)).toBeVisible();
  expect(screen.getByText(/authored or an outline/)).toBeVisible();
  expect(screen.getByText(/rather than general Ramsey-number calculations/)).toBeVisible();
  expect(fetch).not.toHaveBeenCalled();
  expect(get).not.toHaveBeenCalled();
  expect(set).not.toHaveBeenCalled();
  expect(screen.getByRole("link", { name: "Study bounded allocations" })).toHaveAttribute(
    "href",
    "/roadmaps/discrete-math/stars-and-bars",
  );
  expect(screen.queryByRole("heading", { name: "Exact counting analysis" })).not.toBeInTheDocument();
});
it("returns independent public default arrays for each new visit", () => {
  const first = constrainedCountingDefaults(),
    original = constrainedCountingDefaults();
  first.compositions.lower[0] = "1/";
  first.pigeonhole.capacities[0] = "";
  expect(constrainedCountingDefaults()).toEqual(original);
});
