import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import LearningDataPage, { metadata } from "@/app/roadmaps/data/page";
import RoadmapsPage from "@/app/roadmaps/page";
import TopicLibraryPage from "@/app/roadmaps/library/page";
import LearningPage from "@/app/roadmaps/learning/page";

vi.mock("@/components/roadmaps/data-controls", () => ({
  DataControls: () => (
    <section aria-label="Owned learning data controls">Reviewed bookmark import and exports</section>
  ),
}));
vi.mock("@/components/roadmaps/roadmap-catalog", () => ({
  RoadmapCatalog: () => <div>Curriculum catalog</div>,
}));
vi.mock("@/components/roadmaps/authored-curriculum-summary", () => ({
  AuthoredCurriculumSummary: () => <p>Confirmed authored lesson summary</p>,
}));
vi.mock("@/components/roadmaps/topic-library", () => ({ TopicLibrary: () => <div>Topic search</div> }));
vi.mock("@/components/roadmaps/learning-dashboard", () => ({
  LearningDashboard: () => <div>Learning overview</div>,
}));
beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Route entry must not fetch")));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("learning data entry points", () => {
  it("renders data controls within the roadmaps route with accurate export/import scope", () => {
    render(<LearningDataPage />);
    expect(metadata.title).toBe("Learning Data Controls — BrainHub");
    expect(screen.getByRole("heading", { level: 1, name: "Learning data controls" })).toBeVisible();
    expect(screen.getByRole("region", { name: "Owned learning data controls" })).toBeInTheDocument();
    expect(screen.getByText(/personal lesson notes available in this browser/)).toBeVisible();
    expect(screen.getByText(/only the current-topic bookmarks/)).toBeVisible();
    expect(screen.getByRole("link", { name: "All roadmaps" })).toHaveAttribute("href", "/roadmaps");
    expect(screen.getByRole("link", { name: "Topic library" })).toHaveAttribute("href", "/roadmaps/library");
    expect(screen.getByRole("link", { name: "Learning dashboard" })).toHaveAttribute(
      "href",
      "/roadmaps/learning",
    );
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each([
    ["roadmap landing", () => <RoadmapsPage />],
    ["learning dashboard", () => <LearningPage />],
  ] as const)("exposes data controls from the %s", (_, page) => {
    render(page());
    expect(screen.getByRole("link", { name: "Learning data controls" })).toHaveAttribute(
      "href",
      "/roadmaps/data",
    );
    expect(fetch).not.toHaveBeenCalled();
  });

  it("exposes the same data route from the topic and bookmark library", async () => {
    render(await TopicLibraryPage({ searchParams: Promise.resolve({ saved: "bookmarked" }) }));
    expect(screen.getByRole("link", { name: "Learning data controls" })).toHaveAttribute(
      "href",
      "/roadmaps/data",
    );
    expect(fetch).not.toHaveBeenCalled();
  });
});
