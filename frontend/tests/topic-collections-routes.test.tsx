import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import CollectionsPage, { metadata } from "@/app/roadmaps/collections/page";
import RoadmapsPage from "@/app/roadmaps/page";
vi.mock("@/components/roadmaps/topic-collections", () => ({
  TopicCollections: () => <section aria-label="Device topic collections">Private device planner</section>,
}));
vi.mock("@/components/roadmaps/roadmap-catalog", () => ({
  RoadmapCatalog: () => <div>Curriculum catalog</div>,
}));
vi.mock("@/components/roadmaps/authored-curriculum-summary", () => ({
  AuthoredCurriculumSummary: () => <p>Confirmed authored curriculum</p>,
}));
afterEach(cleanup);
describe("topic collection route discovery", () => {
  it("exposes an honest device-only page with a canonical roadmap return link", () => {
    render(<CollectionsPage />);
    expect(metadata.title).toContain("Collections");
    expect(screen.getByRole("heading", { level: 1, name: "Topic study collections" })).toBeVisible();
    expect(screen.getByRole("region", { name: "Device topic collections" })).toBeVisible();
    expect(screen.getByRole("link", { name: "All roadmaps" })).toHaveAttribute("href", "/roadmaps");
    expect(screen.getByText(/Device only/i)).toBeVisible();
  });
  it("makes collections discoverable from the roadmap landing without displacing learning data controls", () => {
    render(<RoadmapsPage />);
    expect(screen.getByRole("link", { name: "Personal topic collections" })).toHaveAttribute(
      "href",
      "/roadmaps/collections",
    );
    expect(screen.getByRole("link", { name: "Learning data controls" })).toHaveAttribute(
      "href",
      "/roadmaps/data",
    );
  });
});
