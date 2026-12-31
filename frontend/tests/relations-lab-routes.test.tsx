import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import DiscreteMathLabPage, { metadata } from "@/app/roadmaps/explore/discrete-math/page";
import { RELATIONS_LAB_TOPICS } from "@/lib/relations-lab";
import {
  explorationForLesson,
  explorationsForRoadmap,
  RELATIONS_LAB_URL,
  CONSTRAINED_COUNTING_LAB_URL,
  LOGIC_LAB_URL,
} from "@/lib/roadmap-explorations";

afterEach(cleanup);
describe("finite-relations lesson entry points", () => {
  it.each(RELATIONS_LAB_TOPICS)("discovers the implemented lab for %s without replacing logic", (topic) => {
    expect(explorationForLesson("discrete-math", topic)).toBe(`${RELATIONS_LAB_URL}?lesson=${topic}`);
    expect(explorationForLesson("real-analysis", topic)).toBeNull();
    expect(explorationsForRoadmap("discrete-math").map((x) => x.href)).toEqual([
      `${LOGIC_LAB_URL}?subject=discrete-math`,
      RELATIONS_LAB_URL,
      CONSTRAINED_COUNTING_LAB_URL,
    ]);
  });
  it("uses a distinct page while preserving the original logic-lab link", async () => {
    render(await DiscreteMathLabPage({ searchParams: Promise.resolve({}) }));
    expect(screen.getByRole("heading", { name: "Finite Relations Lab", level: 1 })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Open the logic lab/ })).toHaveAttribute(
      "href",
      "/roadmaps/explore/logic",
    );
    expect(screen.getByRole("link", { name: /Study equivalence relations/ })).toHaveAttribute(
      "href",
      "/roadmaps/discrete-math/equivalence-relations-and-partitions",
    );
    expect(metadata.title).toBe("Finite Relations Lab — BrainHub");
    expect(
      screen.getByText(/does not record study time, complete lessons, save answers or unlock exams/),
    ).toBeInTheDocument();
  });
  it("starts an equivalence lesson with the partition experiment still unrevealed", async () => {
    render(
      await DiscreteMathLabPage({
        searchParams: Promise.resolve({
          lesson: "equivalence-relations-and-partitions",
        }),
      }),
    );
    expect(screen.getByLabelText("Relation example")).toHaveValue("1");
    expect(screen.queryByRole("heading", { name: "Relation analysis" })).not.toBeInTheDocument();
  });
  it("places finite maps first for a maps lesson without hiding relations", async () => {
    render(
      await DiscreteMathLabPage({
        searchParams: Promise.resolve({
          lesson: "injective-surjective-and-bijective-maps",
        }),
      }),
    );
    expect(screen.getAllByRole("heading", { level: 2 })[0]).toHaveTextContent("Finite maps and their fibers");
    expect(screen.getByLabelText("Relation example")).toHaveValue("5");
    expect(screen.getByRole("heading", { name: "Build a finite relation" })).toBeInTheDocument();
  });
  it("rejects array-valued or unknown lesson selectors by falling back to the chain", async () => {
    render(
      await DiscreteMathLabPage({
        searchParams: Promise.resolve({
          lesson: ["partial-orders-and-hasse-diagrams"],
        }),
      }),
    );
    expect(screen.getByLabelText("Relation example")).toHaveValue("0");
    expect(screen.getAllByRole("heading", { level: 2 })[0]).toHaveTextContent("Build a finite relation");
  });
});
