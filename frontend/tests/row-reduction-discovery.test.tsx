import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import Page from "@/app/roadmaps/explore/linear-algebra/systems/page";
import { ROW_REDUCTION_TOPICS, rowReductionPresetForTopic } from "@/lib/row-reduction-lab";
import {
  explorationForLesson,
  explorationsForRoadmap,
  LINEAR_SYSTEMS_LAB_URL,
  SUBSPACE_LAB_URL,
  LINEAR_ALGEBRA_LAB_URL,
} from "@/lib/roadmap-explorations";
afterEach(cleanup);
it.each(ROW_REDUCTION_TOPICS)("opens an appropriate experiment for %s", async (lesson) => {
  expect(explorationForLesson("linear-algebra", lesson)).toBe(`${LINEAR_SYSTEMS_LAB_URL}?lesson=${lesson}`);
  expect(explorationForLesson("probability", lesson)).toBeNull();
  render(await Page({ searchParams: Promise.resolve({ lesson }) }));
  expect(screen.getByLabelText("Example system")).toHaveValue(String(rowReductionPresetForTopic(lesson)));
  expect(screen.getByRole("link", { name: "← Linear Algebra curriculum" })).toHaveAttribute(
    "href",
    "/roadmaps/linear-algebra#stage-2",
  );
});
it.each([undefined, ["rank-and-consistency"], "constructor", "lu-factorization"])(
  "falls back safely for %s",
  async (lesson) => {
    render(await Page({ searchParams: Promise.resolve({ lesson }) }));
    expect(screen.getByLabelText("Example system")).toHaveValue("0");
  },
);
it("preserves the foundation lab and does not claim to factor LU", () => {
  expect(explorationsForRoadmap("linear-algebra").map((x) => x.href)).toEqual([
    LINEAR_ALGEBRA_LAB_URL,
    LINEAR_SYSTEMS_LAB_URL,
    SUBSPACE_LAB_URL,
  ]);
  expect(explorationForLesson("linear-algebra", "lu-factorization")).toBeNull();
});
