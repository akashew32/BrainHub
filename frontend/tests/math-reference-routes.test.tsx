import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import RoadmapsPage from "@/app/roadmaps/page";
import RoadmapPage from "@/app/roadmaps/[slug]/page";
import { learningRoadmaps } from "@/lib/roadmaps";
vi.mock("@/components/roadmaps/authored-curriculum-summary", () => ({
  AuthoredCurriculumSummary: () => null,
}));
vi.mock("@/components/roadmaps/roadmap-catalog", () => ({ RoadmapCatalog: () => null }));
vi.mock("@/components/roadmaps/roadmap-progress-summary", () => ({ RoadmapProgressSummary: () => null }));
vi.mock("@/components/roadmaps/roadmap-stage-list", () => ({ RoadmapStageList: () => null }));
afterEach(cleanup);
it("offers the public reference alongside existing discovery and owned-data controls", () => {
  render(<RoadmapsPage />);
  expect(screen.getByRole("link", { name: "Notation and definitions" })).toHaveAttribute(
    "href",
    "/roadmaps/reference",
  );
  expect(screen.getByRole("link", { name: "Explore mathematics labs" })).toHaveAttribute(
    "href",
    "/roadmaps/explore",
  );
  expect(screen.getByRole("link", { name: "Learning data controls" })).toHaveAttribute(
    "href",
    "/roadmaps/data",
  );
});
it.each(learningRoadmaps)("retains $title context in its reference entry", async (roadmap) => {
  render(await RoadmapPage({ params: Promise.resolve({ slug: roadmap.slug }) }));
  expect(screen.getByRole("link", { name: `Notation and definitions for ${roadmap.title}` })).toHaveAttribute(
    "href",
    `/roadmaps/reference?subject=${roadmap.slug}`,
  );
  expect(screen.getByRole("link", { name: "Try the 12-question foundation diagnostic" })).toHaveAttribute(
    "href",
    `/roadmaps/${roadmap.slug}/diagnostic`,
  );
});
