import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import Page from "@/app/roadmaps/explore/real-analysis/sequences/page";
import { SEQUENCE_LAB_TOPICS } from "@/lib/roadmap-exploration-connections";
import { sequenceModeForTopic } from "@/lib/sequences-lab-types";
import {
  ANALYSIS_LAB_URL,
  LOGIC_LAB_URL,
  SEQUENCE_LAB_URL,
  explorationForLesson,
  explorationsForRoadmap,
} from "@/lib/roadmap-explorations";
import { explorationDirectory } from "@/lib/exploration-directory";
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
const labels = {
  certificates: "Limit and Cauchy certificates",
  branches: "Periodic branches and tail bounds",
  series: "Series and summability",
};
it.each(SEQUENCE_LAB_TOPICS)(
  "connects actually illustrated topic %s to its stated experiment",
  async (lesson) => {
    expect(explorationForLesson("real-analysis", lesson)).toBe(`${SEQUENCE_LAB_URL}?lesson=${lesson}`);
    expect(explorationForLesson("probability", lesson)).toBeNull();
    render(await Page({ searchParams: Promise.resolve({ lesson }) }));
    expect(screen.getByRole("button", { name: labels[sequenceModeForTopic(lesson)] })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("link", { name: "← Real Analysis curriculum" })).toHaveAttribute(
      "href",
      "/roadmaps/real-analysis#stage-3",
    );
  },
);
it.each([undefined, ["limsup-and-liminf"], "constructor", "nested-intervals", "power-series"])(
  "safely falls back for unsupported/repeated query %s",
  async (lesson) => {
    render(await Page({ searchParams: Promise.resolve({ lesson }) }));
    expect(screen.getByRole("button", { name: "Limit and Cauchy certificates" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  },
);
it("preserves both earlier analysis tools and exposes six canonical third-stage metadata connections", () => {
  const urls = explorationsForRoadmap("real-analysis").map((item) => item.href);
  expect(urls).toContain(ANALYSIS_LAB_URL);
  expect(urls).toContain(`${LOGIC_LAB_URL}?subject=real-analysis`);
  expect(urls).toContain(SEQUENCE_LAB_URL);
  expect(explorationForLesson("real-analysis", "nested-intervals")).toBe(
    `${ANALYSIS_LAB_URL}?lesson=nested-intervals`,
  );
  const entry = explorationDirectory().find((item) => item.baseHref === SEQUENCE_LAB_URL)!;
  expect(entry.topics.map((topic) => topic.topicSlug)).toEqual([...SEQUENCE_LAB_TOPICS]);
  expect(entry.topics.every((topic) => topic.stageIndex === 2)).toBe(true);
});
it("states finite-observation and publication limits without issuing owned-data requests", async () => {
  const fetch = vi.spyOn(globalThis, "fetch"),
    storage = vi.spyOn(Storage.prototype, "setItem");
  render(await Page({ searchParams: Promise.resolve({}) }));
  expect(screen.getByText(/Finite samples and plots are observations/)).toBeVisible();
  expect(screen.getByText(/current authored lesson or outline/)).toBeVisible();
  expect(fetch).not.toHaveBeenCalled();
  expect(storage).not.toHaveBeenCalled();
  const registry = readFileSync(path.resolve(process.cwd(), "lib/roadmap-explorations.ts"), "utf8");
  expect(registry).not.toMatch(/from ["']@\/lib\/sequences-lab["']/);
});
