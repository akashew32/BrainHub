import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import DistributionsLabPage, { metadata } from "@/app/roadmaps/explore/probability/distributions/page";
import { DISTRIBUTIONS_LAB_TOPICS } from "@/lib/roadmap-exploration-connections";
import { distributionPresetForTopic } from "@/lib/distributions-lab-types";
import { DISTRIBUTIONS_LAB_URL, explorationForLesson, publicExplorations } from "@/lib/roadmap-explorations";
afterEach(cleanup);
it.each(DISTRIBUTIONS_LAB_TOPICS)(
  "connects canonical third-stage topic %s only within probability",
  (topic) => {
    expect(explorationForLesson("probability", topic)).toBe(`${DISTRIBUTIONS_LAB_URL}?lesson=${topic}`);
    expect(explorationForLesson("discrete-math", topic)).toBeNull();
  },
);
it.each([undefined, "unknown", ["pmfs-and-cdfs"], "__proto__"])(
  "falls back safely for ambiguous or unsupported lesson %s",
  (lesson) => {
    expect(distributionPresetForTopic(lesson)).toBe("signed");
  },
);
it("awaits the route query, initializes the connected preset and retains a stage-three return link", async () => {
  render(await DistributionsLabPage({ searchParams: Promise.resolve({ lesson: "pmfs-and-cdfs" }) }));
  expect(screen.getByRole("heading", { name: "Discrete Distributions Lab" })).toBeVisible();
  expect(screen.getByRole("combobox", { name: "Finite-law preset" })).toHaveValue("merged");
  expect(screen.getByRole("link", { name: "Discrete random variables" })).toHaveAttribute(
    "href",
    "/roadmaps/probability#stage-3",
  );
  expect(metadata.title).toContain("Discrete Distributions");
  expect(screen.getByText(/Infinite waiting-time/)).toBeVisible();
});
it("returns defensive metadata copies while preserving the older public lab routes", () => {
  const list = publicExplorations(),
    item = list.find((x) => x.baseHref === DISTRIBUTIONS_LAB_URL)!;
  expect(item.topicSlugs).toEqual([...DISTRIBUTIONS_LAB_TOPICS]);
  item.topicSlugs.length = 0;
  expect(publicExplorations().find((x) => x.baseHref === DISTRIBUTIONS_LAB_URL)!.topicSlugs).toHaveLength(6);
  expect(list.some((x) => x.baseHref === "/roadmaps/explore/probability")).toBe(true);
  expect(list.some((x) => x.baseHref === "/roadmaps/explore/probability/conditioning")).toBe(true);
  expect(explorationForLesson("probability", "kolmogorov-axioms")).toBeNull();
});
