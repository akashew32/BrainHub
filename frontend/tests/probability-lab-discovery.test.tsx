import { render, screen, cleanup } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import RoadmapPage from "@/app/roadmaps/[slug]/page";
import {
  CONDITIONING_LAB_URL,
  DISTRIBUTIONS_LAB_URL,
  COUNTING_LAB_URL,
  explorationForLesson,
  explorationForRoadmap,
  explorationsForRoadmap,
} from "@/lib/roadmap-explorations";
vi.mock("@/components/roadmaps/roadmap-progress-summary", () => ({ RoadmapProgressSummary: () => null }));
vi.mock("@/components/roadmaps/roadmap-stage-list", () => ({ RoadmapStageList: () => null }));
afterEach(cleanup);
it.each(["conditional-probability", "bayes-theorem-and-odds", "independence-and-conditional-independence"])(
  "links the authored %s lesson to conditioning",
  (topic) => {
    expect(explorationForLesson("probability", topic)).toBe(`${CONDITIONING_LAB_URL}?lesson=${topic}`);
    expect(explorationForLesson("calculus", topic)).toBeNull();
  },
);
it("keeps the original counting discovery contract and lists all probability labs", () => {
  expect(explorationForRoadmap("probability")?.href).toBe(COUNTING_LAB_URL);
  expect(explorationsForRoadmap("probability").map((x) => x.href)).toEqual([
    COUNTING_LAB_URL,
    CONDITIONING_LAB_URL,
    DISTRIBUTIONS_LAB_URL,
  ]);
  expect(explorationsForRoadmap("constructor")).toEqual([]);
  expect(explorationForLesson("probability", "kolmogorov-axioms")).toBeNull();
});
it("makes both implemented labs discoverable from the real subject page", async () => {
  render(await RoadmapPage({ params: Promise.resolve({ slug: "probability" }) }));
  expect(screen.getByRole("link", { name: "Explore counting constructions" })).toHaveAttribute(
    "href",
    COUNTING_LAB_URL,
  );
  expect(screen.getByRole("link", { name: "Explore conditioning and independence" })).toHaveAttribute(
    "href",
    CONDITIONING_LAB_URL,
  );
});
