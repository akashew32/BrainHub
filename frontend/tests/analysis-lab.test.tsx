import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  AnalysisLab,
  BoundsResult,
  DensityResult,
  NestedResult,
  intervalText,
} from "@/components/roadmaps/analysis-lab";
import AnalysisLabPage, { metadata } from "@/app/roadmaps/explore/real-analysis/page";
import {
  ANALYSIS_LAB_URL,
  SEQUENCE_LAB_URL,
  LOGIC_LAB_URL,
  explorationForLesson,
  explorationsForRoadmap,
} from "@/lib/roadmap-explorations";
import {
  ANALYSIS_MODES,
  NESTED_FAMILIES,
  evaluateDensity,
  evaluateNested,
  evaluateSequenceBounds,
} from "@/lib/analysis-lab";
const edit = (label: string, next: string) =>
  fireEvent.change(screen.getByRole("textbox", { name: label }), {
    target: { value: next },
  });
const select = (label: string, next: string) =>
  fireEvent.change(screen.getByRole("combobox", { name: label }), {
    target: { value: next },
  });
const reveal = () => fireEvent.click(screen.getByRole("button", { name: "Reveal analysis" }));
function valid<T>(result: { ok: true; value: T } | { ok: false; error: string }) {
  if (!result.ok) throw new Error(result.error);
  return result.value;
}
beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Local exploration must not fetch")));
  vi.spyOn(Storage.prototype, "setItem");
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("exact analysis interactions", () => {
  it("distinguishes actual density success from failed certification and preserves keyboard focus", () => {
    render(<AnalysisLab />);
    select("Density preset", "uncertified-success");
    const prediction = screen.getByRole("textbox", {
      name: "Predict q = (floor(Na)+1)/N (optional)",
    });
    prediction.focus();
    fireEvent.change(prediction, { target: { value: "1" } });
    reveal();
    expect(prediction).toHaveFocus();
    expect(
      screen.getByText(/Failure of this sufficient test is not failure of the construction/),
    ).toBeVisible();
    expect(screen.getByText("Your prediction matches the exact model result.")).toBeVisible();
    expect(screen.getByRole("status")).toHaveTextContent("Rational density grid result: 1.");
    expect(screen.getByRole("img", { name: /candidate 1 is inside/ })).toBeVisible();
    select("Density preset", "endpoint-failure");
    expect(screen.queryByRole("heading", { name: "Analysis experiment result" })).not.toBeInTheDocument();
    reveal();
    expect(screen.getByText(/This grid does fail/)).toBeVisible();
    expect(screen.getByRole("img", { name: /candidate 1 is not inside/ })).toBeVisible();
    expect(fetch).not.toHaveBeenCalled();
    expect(Storage.prototype.setItem).not.toHaveBeenCalled();
  });
  it("exposes negative floors, bounded listings and exact recommended denominators", () => {
    render(<AnalysisLab />);
    select("Density preset", "negative");
    reveal();
    expect(screen.getByText(/floor\(Na\) = -3/)).toBeVisible();
    expect(screen.getByRole("img", { name: /candidate -1 is inside/ })).toBeVisible();
    select("Density preset", "fine-required");
    reveal();
    expect(screen.getByText(/This exceeds the editable grid cap/)).toBeVisible();
    expect(screen.getByText(/The cap bounds this display/)).toBeVisible();
    edit("Left endpoint a", "-10000");
    edit("Right endpoint b", "10000");
    reveal();
    expect(screen.getByText(/First 12 points only/)).toBeVisible();
    expect(screen.queryByText("Complete list:")).not.toBeInTheDocument();
  });
  it("retains invalid partial input, associates errors, and rejects crossed endpoints", () => {
    render(<AnalysisLab />);
    reveal();
    edit("Left endpoint a", "1/");
    const field = screen.getByRole("textbox", { name: "Left endpoint a" });
    expect(field).toHaveValue("1/");
    expect(field).toHaveAttribute("aria-invalid", "true");
    const descriptions = field
      .getAttribute("aria-describedby")!
      .split(" ")
      .map((id) => document.getElementById(id)?.textContent)
      .join(" ");
    expect(descriptions).toMatch(/integer fraction/);
    expect(screen.getByRole("button", { name: "Reveal analysis" })).toBeDisabled();
    expect(screen.queryByRole("heading", { name: "Analysis experiment result" })).not.toBeInTheDocument();
    edit("Left endpoint a", "");
    expect(field).toHaveValue("");
    edit("Left endpoint a", "2");
    expect(screen.getByRole("alert")).toHaveTextContent("Require a < b");
    edit("Left endpoint a", "0");
    edit("Grid denominator N", "0");
    expect(screen.getByRole("textbox", { name: "Grid denominator N" })).toHaveAttribute(
      "aria-invalid",
      "true",
    );
  });
  it("keeps per-experiment drafts while clearing results and predictions are validated locally", () => {
    render(<AnalysisLab initialMode="bounds" />);
    edit("Center c", "1/");
    select("Experiment", "density");
    reveal();
    select("Experiment", "bounds");
    expect(screen.getByRole("textbox", { name: "Center c" })).toHaveValue("1/");
    expect(screen.queryByRole("heading", { name: "Analysis experiment result" })).not.toBeInTheDocument();
    edit("Center c", "2");
    edit("Your bound prediction (optional)", "sqrt(2)");
    expect(screen.getByRole("textbox", { name: "Your bound prediction (optional)" })).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(screen.getByRole("button", { name: "Reveal analysis" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Reset experiment" }));
    expect(screen.getByRole("textbox", { name: "Your bound prediction (optional)" })).toHaveValue("");
    expect(screen.getByRole("button", { name: "Reveal analysis" })).toBeEnabled();
  });
  it("keeps the nonempty finite open intersection separate from the empty infinite family", () => {
    render(<AnalysisLab initialMode="nested" />);
    select("Interval family", "open-empty");
    select("Predict the infinite intersection (optional)", "empty");
    reveal();
    expect(
      screen.getByRole("heading", {
        name: "First 6 intervals: finite calculation",
      }),
    ).toBeVisible();
    expect(screen.getByText(/intersection of this finite prefix is/)).toHaveTextContent("(2, 13/6)");
    expect(screen.getByRole("heading", { name: "All n ≥ 1: analytic result" })).toBeVisible();
    expect(screen.getByText("The infinite intersection is empty.")).toBeVisible();
    expect(screen.getByText(/finite-prefix midpoint depends on M/)).toBeVisible();
    expect(screen.getByText("Your prediction matches the exact model result.")).toBeVisible();
    expect(screen.getByText(/intervals are open/)).toBeVisible();
    select("Interval family", "closed-nonshrinking");
    select("Predict the infinite intersection (optional)", "point");
    reveal();
    expect(screen.getByText("The infinite intersection is [1, 3].")).toBeVisible();
    expect(
      screen.getByText(
        "Your prediction differs from the model result. Compare the construction and its assumptions.",
      ),
    ).toBeVisible();
    expect(screen.getByText(/does not imply uniqueness/)).toBeVisible();
  });
  it("labels clipped unbounded rays honestly and retains exact endpoint labels", () => {
    render(<AnalysisLab initialMode="nested" />);
    select("Interval family", "unbounded-empty");
    edit("Finite prefix M", "3");
    reveal();
    expect(screen.getByText(/Every ray continues right to \+∞; the window is clipped/)).toBeVisible();
    expect(screen.getByText(/first interval is unbounded/)).toBeVisible();
    expect(screen.getByRole("img", { name: "n=3: [5, +∞)" })).toBeVisible();
    const rows = within(screen.getByRole("table", { name: "Exact finite interval prefix" }))
      .getAllByRole("row")
      .slice(1);
    expect(rows.map((row) => within(row).getByRole("cell").textContent)).toEqual([
      "[3, +∞)",
      "[4, +∞)",
      "[5, +∞)",
    ]);
  });
  it("compares prefix maxima with true bounds and derives the strict epsilon threshold", () => {
    render(<AnalysisLab initialMode="bounds" />);
    edit("Your bound prediction (optional)", "2");
    reveal();
    expect(screen.getByText("Your prediction matches the exact model result.")).toBeVisible();
    expect(screen.getByText(/supremum is c and is not attained/)).toBeVisible();
    expect(screen.getByText(/smallest positive threshold/)).toHaveTextContent("11");
    expect(screen.getByText(/At N−1/)).toHaveTextContent("1/10 ≥ ε");
    expect(screen.getByText(/For every n ≥ N/)).toBeVisible();
    edit("Positive epsilon ε", "0");
    expect(screen.getByRole("button", { name: "Reveal analysis" })).toBeDisabled();
    expect(screen.getByRole("textbox", { name: "Positive epsilon ε" })).toHaveValue("0");
    edit("Positive epsilon ε", "1/10");
    select("Prediction target", "infimum");
    reveal();
    expect(
      screen.getByText(
        "Your prediction differs from the model result. Compare the construction and its assumptions.",
      ),
    ).toBeVisible();
  });
  it("handles a constant family and keeps reflection notes during the visit without writes", () => {
    render(<AnalysisLab initialMode="bounds" />);
    edit("Nonnegative sequence spread d", "0");
    edit("Finite prefix M", "1");
    reveal();
    expect(screen.getByText(/spread is zero/)).toBeVisible();
    expect(screen.getByText(/N = 1 already works/)).toBeVisible();
    expect(screen.getByRole("img", { name: /constant family/ })).toBeVisible();
    edit("Explain the infinite claim", "The formula, not a finite plot, controls all later indices.");
    edit("Positive epsilon ε", "1/3");
    reveal();
    expect(screen.getByRole("textbox", { name: "Explain the infinite claim" })).toHaveValue(
      "The formula, not a finite plot, controls all later indices.",
    );
    expect(fetch).not.toHaveBeenCalled();
    expect(Storage.prototype.setItem).not.toHaveBeenCalled();
    expect(screen.getByRole("img").outerHTML).not.toMatch(/NaN|Infinity/);
  });
  it.each(ANALYSIS_MODES)(
    "hydrates the initial %s form after an HTML parse with no recovery or writes",
    async (mode) => {
      const element = <AnalysisLab initialMode={mode} />,
        errors: unknown[] = [],
        consoleErrors = vi.spyOn(console, "error").mockImplementation(() => {}),
        container = document.createElement("div");
      container.innerHTML = renderToString(element);
      document.body.appendChild(container);
      let root: ReturnType<typeof hydrateRoot> | undefined;
      try {
        await act(async () => {
          root = hydrateRoot(container, element, {
            onRecoverableError: (error) => errors.push(error),
          });
        });
        expect(errors).toEqual([]);
        expect(consoleErrors).not.toHaveBeenCalled();
        fireEvent.click(within(container).getByRole("button", { name: "Reveal analysis" }));
        expect(
          within(container).getByRole("heading", {
            name: "Analysis experiment result",
          }),
        ).toBeVisible();
        expect(fetch).not.toHaveBeenCalled();
        expect(Storage.prototype.setItem).not.toHaveBeenCalled();
      } finally {
        await act(async () => root?.unmount());
        container.remove();
      }
    },
  );
});

const resultCases = [
  {
    name: "density",
    element: <DensityResult data={valid(evaluateDensity("-7/5", "-3/5", "2"))} />,
  },
  ...NESTED_FAMILIES.map((family) => ({
    name: family,
    element: <NestedResult data={valid(evaluateNested(family, "-2/3", "5/4", "6"))} />,
  })),
  ...(["above", "below"] as const).map((direction) => ({
    name: direction,
    element: <BoundsResult data={valid(evaluateSequenceBounds(direction, "-2/3", "5/4", "6", "1/10"))} />,
  })),
  {
    name: "constant",
    element: <BoundsResult data={valid(evaluateSequenceBounds("below", "0", "0", "1", "1"))} />,
  },
];
describe("revealed result hydration", () => {
  it("marks a strict epsilon boundary only when it is in the plotted range", () => {
    const atBoundary = valid(evaluateSequenceBounds("above", "0", "1", "6", "1"));
    const view = render(<BoundsResult data={atBoundary} />);
    expect(view.container.querySelector("[data-epsilon-boundary]")).toHaveAttribute("y1", "30");
    expect(screen.getByText(/dashed ε boundary is excluded/)).toBeVisible();
    view.rerender(<BoundsResult data={valid(evaluateSequenceBounds("above", "0", "1", "6", "2"))} />);
    expect(view.container.querySelector("[data-epsilon-boundary]")).toBeNull();
    expect(screen.getByText(/true ε boundary is outside/)).toBeVisible();
  });
  it.each(resultCases)(
    "hydrates $name exact tables/visuals without malformed nesting",
    async ({ element }) => {
      const errors: unknown[] = [],
        consoleErrors = vi.spyOn(console, "error").mockImplementation(() => {}),
        container = document.createElement("div");
      container.innerHTML = renderToString(element);
      document.body.appendChild(container);
      let root: ReturnType<typeof hydrateRoot> | undefined;
      try {
        await act(async () => {
          root = hydrateRoot(container, element, {
            onRecoverableError: (error) => errors.push(error),
          });
        });
        expect(errors).toEqual([]);
        expect(consoleErrors).not.toHaveBeenCalled();
        for (const graphic of container.querySelectorAll("svg,[role=img]"))
          expect(graphic.outerHTML).not.toMatch(/NaN|Infinity/);
      } finally {
        await act(async () => root?.unmount());
        container.remove();
      }
    },
  );
  it.each(NESTED_FAMILIES)("keeps the %s diagram labels identical to its exact table", (family) => {
    const data = valid(evaluateNested(family, "-2/3", "5/4", "6"));
    render(<NestedResult data={data} />);
    const rows = within(screen.getByRole("table", { name: "Exact finite interval prefix" }))
      .getAllByRole("row")
      .slice(1);
    data.intervals.forEach((interval, index) => {
      const label = intervalText(interval);
      expect(within(rows[index]!).getByRole("cell")).toHaveTextContent(label);
      expect(screen.getByRole("img", { name: `n=${index + 1}: ${label}` })).toBeVisible();
    });
  });
});

describe("completeness lab route draft", () => {
  it.each([
    ["density-of-rationals-and-irrationals", "density"],
    ["nested-intervals", "nested"],
    ["completeness-axiom", "bounds"],
    ["archimedean-property", "bounds"],
  ])("routes the canonical %s lesson into %s", async (topic, mode) => {
    expect(explorationForLesson("real-analysis", topic)).toBe(`${ANALYSIS_LAB_URL}?lesson=${topic}`);
    expect(explorationForLesson("calculus", topic)).toBeNull();
    expect(explorationsForRoadmap("real-analysis").map((x) => x.href)).toEqual([
      `${LOGIC_LAB_URL}?subject=real-analysis`,
      ANALYSIS_LAB_URL,
      SEQUENCE_LAB_URL,
    ]);
    render(
      await AnalysisLabPage({
        searchParams: Promise.resolve({ lesson: topic }),
      }),
    );
    expect(metadata.title).toBe("Completeness Lab — BrainHub");
    expect(screen.getByRole("combobox", { name: "Experiment" })).toHaveValue(mode);
    expect(screen.getByText(/This local exploration does not save a score/)).toBeVisible();
    expect(screen.getByRole("link", { name: "The real number system" })).toHaveAttribute(
      "href",
      "/roadmaps/real-analysis#stage-2",
    );
    expect(fetch).not.toHaveBeenCalled();
  });
});
