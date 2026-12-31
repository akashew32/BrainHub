import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import Page from "@/app/roadmaps/explore/linear-algebra/subspaces/page";
import { subspacePresetForTopic } from "@/lib/subspace-lab-types";
import { SUBSPACE_LAB_TOPICS } from "@/lib/roadmap-exploration-connections";
import {
  explorationForLesson,
  explorationsForRoadmap,
  SUBSPACE_LAB_URL,
  LINEAR_ALGEBRA_LAB_URL,
  LINEAR_SYSTEMS_LAB_URL,
} from "@/lib/roadmap-explorations";
import { explorationDirectory, filterExplorations } from "@/lib/exploration-directory";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
it.each(SUBSPACE_LAB_TOPICS)(
  "links canonical third-stage topic %s to its appropriate public experiment",
  async (lesson) => {
    expect(explorationForLesson("linear-algebra", lesson)).toBe(`${SUBSPACE_LAB_URL}?lesson=${lesson}`);
    expect(explorationForLesson("probability", lesson)).toBeNull();
    render(await Page({ searchParams: Promise.resolve({ lesson }) }));
    expect(screen.getByLabelText("Example subspaces")).toHaveValue(String(subspacePresetForTopic(lesson)));
    expect(screen.getByRole("link", { name: "← Linear Algebra curriculum" })).toHaveAttribute(
      "href",
      "/roadmaps/linear-algebra#stage-3",
    );
  },
);
it.each([
  undefined,
  ["bases-and-dimension"],
  "constructor",
  "lu-factorization",
  "kernel-image-and-isomorphism",
])("ignores unsupported or repeated topic parameter %s", async (lesson) => {
  render(await Page({ searchParams: Promise.resolve({ lesson }) }));
  expect(screen.getByLabelText("Example subspaces")).toHaveValue("0");
});
it("adds discovery without displacing either existing linear-algebra lab", () => {
  const urls = explorationsForRoadmap("linear-algebra").map((item) => item.href);
  expect(urls).toContain(LINEAR_ALGEBRA_LAB_URL);
  expect(urls).toContain(LINEAR_SYSTEMS_LAB_URL);
  expect(urls).toContain(SUBSPACE_LAB_URL);
  expect(explorationForLesson("linear-algebra", "gaussian-and-gauss-jordan-elimination")).toBe(
    `${LINEAR_SYSTEMS_LAB_URL}?lesson=gaussian-and-gauss-jordan-elimination`,
  );
  expect(explorationForLesson("linear-algebra", "lu-factorization")).toBeNull();
});
it("exposes canonical topic/stage metadata to directory searches without claiming authored publication", () => {
  const entry = explorationDirectory().find((item) => item.baseHref === SUBSPACE_LAB_URL)!;
  expect(entry.topics.map((topic) => topic.topicSlug)).toEqual([...SUBSPACE_LAB_TOPICS]);
  expect(entry.topics.every((topic) => topic.stageIndex === 2)).toBe(true);
  expect(filterExplorations([entry], { q: "quotient", subject: "linear-algebra" })).toHaveLength(1);
});
it("renders truthful no-credit and outline context and contains no owned-data requests", async () => {
  const fetch = vi.spyOn(globalThis, "fetch"),
    storage = vi.spyOn(Storage.prototype, "setItem");
  render(await Page({ searchParams: Promise.resolve({}) }));
  expect(screen.getByText(/They do not save answers, record study time/)).toBeVisible();
  expect(screen.getByText(/authored lesson or an outline/)).toBeVisible();
  expect(fetch).not.toHaveBeenCalled();
  expect(storage).not.toHaveBeenCalled();
  const registry = readFileSync(path.resolve(process.cwd(), "lib/roadmap-explorations.ts"), "utf8");
  expect(registry).not.toMatch(/from ["']@\/lib\/subspace-lab["']/);
  const metadata = readFileSync(
    path.resolve(process.cwd(), "lib/roadmap-exploration-connections.ts"),
    "utf8",
  );
  expect(metadata).not.toMatch(/import |fetch\(|localStorage|private|answer\s*:/);
});
