import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LimitsLab } from "@/components/roadmaps/limits-lab";
import LimitsLabPage, { metadata } from "@/app/roadmaps/explore/calculus/limits/page";
import { LIMIT_MODES, LIMIT_TOPIC_MODES } from "@/lib/limits-lab";
import {
  explorationForLesson,
  explorationsForRoadmap,
  FUNCTION_LAB_URL,
  LIMITS_LAB_URL,
  DERIVATIVE_LAB_URL,
} from "@/lib/roadmap-explorations";

const edit = (label: string, value: string) =>
  fireEvent.change(screen.getByRole("textbox", { name: label }), {
    target: { value },
  });
const choose = (label: string, value: string) =>
  fireEvent.change(screen.getByRole("combobox", { name: label }), {
    target: { value },
  });
const reveal = () => fireEvent.click(screen.getByRole("button", { name: "Reveal certificate" }));
const resultHeading = () => screen.queryByRole("heading", { name: "3. Inspect the certificate" });
function metric(label: string, value: string) {
  expect(within(screen.getByText(label).parentElement!).getByText(value)).toBeInTheDocument();
}
beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("The lab must remain local")));
  for (const method of ["getItem", "setItem", "removeItem", "clear"] as const)
    vi.spyOn(Storage.prototype, method);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("predict, reveal, explain with accessible local controls", () => {
  it("keeps results hidden until explicit reveal, preserves keyboard focus, and announces the exact result", () => {
    render(<LimitsLab initialMode="bisection" />);
    const prediction = screen.getByRole("textbox", {
      name: "Predict the final width (optional)",
    });
    expect(resultHeading()).not.toBeInTheDocument();
    expect(screen.queryByRole("img", { name: /Retained bracket diagram/ })).not.toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Experiment" }).tagName).toBe("SELECT");
    expect(screen.getAllByRole("button").every((button) => button.getAttribute("type") === "button")).toBe(
      true,
    );
    prediction.focus();
    edit("Predict the final width (optional)", "1/8");
    reveal();
    expect(prediction).toHaveFocus();
    expect(resultHeading()).toBeVisible();
    expect(screen.getByRole("img", { name: /Retained bracket diagram/ })).toBeVisible();
    const segment = document.querySelector('[data-bracket-segment="true"]')!;
    expect(Number(segment.getAttribute("x2")) - Number(segment.getAttribute("x1"))).toBe(560 / 8);
    expect(screen.getByText("Your prediction matches the exact model.")).toBeVisible();
    metric("Final bracket", "[5/4, 11/8]");
    metric("Final width", "1/8");
    metric("Midpoint error bound", "at most 1/16");
    expect(screen.getByRole("status")).toHaveAttribute("aria-live", "polite");
    expect(screen.getByRole("status")).toHaveTextContent("width 1/8, midpoint error at most 1/16");
    const table = screen.getByRole("table", {
      name: /Exact bisection history/,
    });
    expect(within(table).getAllByRole("columnheader")).toHaveLength(6);
    expect(within(table).getAllByRole("row")).toHaveLength(4);
    edit(
      "4. Explain your reasoning",
      "Continuity and the sign-changing bracket cover every retained root interval.",
    );
    edit("Requested halvings", "4");
    expect(resultHeading()).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
    reveal();
    expect(screen.getByRole("textbox", { name: "4. Explain your reasoning" })).toHaveValue(
      "Continuity and the sign-changing bracket cover every retained root interval.",
    );
  });
  it("stops at exact roots instead of fabricating requested extra rows or a nonzero width", () => {
    render(<LimitsLab initialMode="bisection" />);
    edit("Requested halvings", "12");
    choose("Polynomial preset", "midpoint-root");
    edit("Predict the final width (optional)", "0");
    reveal();
    metric("Final bracket", "[0, 0]");
    metric("Final width", "0");
    metric("Midpoint error bound", "at most 0");
    expect(
      within(screen.getByRole("table", { name: /Exact bisection history/ })).getAllByRole("row"),
    ).toHaveLength(2);
    expect(screen.getByText(/1 midpoint evaluation performed; 12 requested/)).toBeVisible();
    choose("Polynomial preset", "endpoint-root");
    reveal();
    metric("Final bracket", "[1, 1]");
    expect(
      within(screen.getByRole("table", { name: /Exact bisection history/ })).getAllByRole("row"),
    ).toHaveLength(1);
    expect(screen.getByText(/No midpoint was evaluated/)).toBeVisible();
  });
  it("preserves invalid raw integer and exact-fraction input while preventing stale or misleading results", () => {
    render(<LimitsLab initialMode="bisection" />);
    reveal();
    for (const value of ["", "1.5", "-1", "13", "Infinity", "1+1"]) {
      edit("Requested halvings", value);
      expect(screen.getByRole("textbox", { name: "Requested halvings" })).toHaveValue(value);
      expect(screen.getByRole("textbox", { name: "Requested halvings" })).toHaveAttribute(
        "aria-invalid",
        "true",
      );
      expect(screen.getByRole("button", { name: "Reveal certificate" })).toBeDisabled();
      expect(resultHeading()).not.toBeInTheDocument();
      expect(screen.getByRole("alert")).toHaveTextContent("raw input remains available");
    }
    edit("Requested halvings", "12");
    edit("Predict the final width (optional)", "1/4096");
    reveal();
    expect(screen.getByText("Your prediction matches the exact model.")).toBeVisible();
    edit("Predict the final width (optional)", "0.000244140625");
    expect(screen.getByRole("button", { name: "Reveal certificate" })).toBeDisabled();
    expect(
      screen.getByRole("textbox", {
        name: "Predict the final width (optional)",
      }),
    ).toHaveAttribute("aria-invalid", "true");
    edit("Predict the final width (optional)", "1/4095");
    reveal();
    expect(
      screen.getByText(
        "Your prediction differs. Compare the certificate and explain which assumption or bound matters.",
      ),
    ).toBeVisible();
  });
  it("separates nearby branches, open holes and an included point assignment", () => {
    render(<LimitsLab />);
    choose("Predict the point's classification (optional)", "removable");
    reveal();
    expect(screen.getByRole("heading", { name: "A removable point-value mismatch" })).toBeVisible();
    metric("Left limit", "2");
    metric("Right limit", "2");
    metric("Assigned point value", "5");
    expect(screen.getByRole("img", { name: "Function plot" })).toBeVisible();
    expect(document.querySelector('[data-open="true"][data-x="1"][data-y="2"]')).toBeInTheDocument();
    expect(document.querySelector('[data-open="false"][data-x="1"][data-y="5"]')).toBeInTheDocument();
    expect(
      screen.getByRole("table", {
        name: /Finite nearby probes: evidence only/,
      }),
    ).toBeVisible();
    edit("Assigned point value f(a)", "2");
    expect(screen.queryByRole("img", { name: "Function plot" })).not.toBeInTheDocument();
    choose("Predict the point's classification (optional)", "continuous");
    reveal();
    expect(screen.getByRole("heading", { name: "Continuous at the marked input" })).toBeVisible();
    const coincident = document.querySelectorAll('[data-x="1"][data-y="2"][data-open]');
    expect(coincident[coincident.length - 1]).toHaveAttribute("data-open", "false");
    choose("Nearby function family", "jump");
    choose("Predict the point's classification (optional)", "jump");
    reveal();
    metric("Left limit", "−1");
    metric("Right limit", "2");
    metric("Two-sided behavior", "No two-sided limit");
    expect(
      screen.getByRole("heading", {
        name: "A jump: the one-sided limits differ",
      }),
    ).toBeVisible();
  });
  it("keeps invalid point-value controls labelled and editable, with descriptions linked to real help text", () => {
    render(<LimitsLab />);
    reveal();
    for (const value of ["", "1/2", "7", "NaN"]) {
      edit("Assigned point value f(a)", value);
      const input = screen.getByRole("textbox", {
        name: "Assigned point value f(a)",
      });
      expect(input).toHaveValue(value);
      expect(input).toHaveAttribute("aria-invalid", "true");
      expect(document.getElementById(input.getAttribute("aria-describedby")!)).toHaveTextContent(
        "Whole number −6 to 6",
      );
      expect(screen.getByRole("button", { name: "Reveal certificate" })).toBeDisabled();
      expect(resultHeading()).not.toBeInTheDocument();
    }
    edit("Assigned point value f(a)", "0");
    edit("Approached input a", "-2");
    reveal();
    expect(resultHeading()).toBeVisible();
  });
  it("labels infinite divergence and rounded oscillation samples while explaining the actual certificate", () => {
    render(<LimitsLab initialNearbyFamily="infinite" />);
    reveal();
    expect(
      screen.getByRole("heading", {
        name: "Infinite divergence: no finite limit",
      }),
    ).toBeVisible();
    metric("Two-sided behavior", "+∞ (not a finite real limit)");
    expect(screen.getByText(/For any M>0/)).toBeVisible();
    choose("Nearby function family", "squeeze");
    edit("Assigned point value f(a)", "0");
    reveal();
    expect(screen.getByRole("heading", { name: "Continuous at the marked input" })).toBeVisible();
    expect(screen.getByText(/squeeze proves both one-sided limits/)).toBeVisible();
    expect(screen.getAllByText(/\(rounded\)/).length).toBeGreaterThanOrEqual(8);
    expect(screen.getByRole("link", { name: "Read the lesson" })).toHaveAttribute(
      "href",
      "/roadmaps/calculus/limit-laws-and-squeeze-theorem",
    );
  });
  it("allows boundary equality in a strict open neighborhood and displays a real interior counterexample when linear certification fails", () => {
    render(<LimitsLab initialMode="epsilon-delta" />);
    choose("Predict whether this bound certifies the radius (optional)", "true");
    reveal();
    expect(screen.getByRole("heading", { name: "The bound certifies this radius" })).toBeVisible();
    expect(screen.getByText(/Boundary equality is allowed/)).toBeVisible();
    expect(screen.queryByText(/Exact violating input:/)).not.toBeInTheDocument();
    edit("Proposed radius delta", "1/49");
    choose("Predict whether this bound certifies the radius (optional)", "false");
    reveal();
    expect(screen.getByText(/Exact violating input: x=101\/50/)).toBeVisible();
    expect(screen.getByText(/distance 1\/50 is strictly below delta 1\/49/)).toBeVisible();
    expect(screen.getByText(/error equals epsilon 3\/50/)).toBeVisible();
    edit("Slope m", "0");
    edit("Output tolerance epsilon", "1/1000");
    edit("Proposed radius delta", "2");
    reveal();
    expect(screen.getByRole("heading", { name: "The bound certifies this radius" })).toBeVisible();
    expect(screen.getByText(/output error is identically zero/)).toBeVisible();
  });
  it("explains failed quadratic certification without asserting actual failure or inventing a witness", () => {
    render(<LimitsLab initialMode="epsilon-delta" />);
    edit("Slope m", ""); // A hidden, irrelevant linear field must not block quadratic mode.
    choose("Certificate family", "quadratic");
    edit("Output tolerance epsilon", "1");
    edit("Proposed radius delta", "23/100");
    expect(screen.getByRole("button", { name: "Reveal certificate" })).toBeEnabled();
    reveal();
    expect(
      screen.getByRole("heading", {
        name: "The bound does not certify this radius",
      }),
    ).toBeVisible();
    expect(screen.getByText(/does not prove that the actual quadratic error violates epsilon/)).toBeVisible();
    expect(screen.queryByText(/Exact violating input:/)).not.toBeInTheDocument();
    edit("Proposed radius delta", "1/5");
    reveal();
    expect(screen.getByRole("heading", { name: "The bound certifies this radius" })).toBeVisible();
    expect(screen.getByText(/Boundary equality is allowed/)).toBeVisible();
  });
  it("does not round malformed or nonpositive tolerance inputs into a valid certificate", () => {
    render(<LimitsLab initialMode="epsilon-delta" />);
    reveal();
    for (const value of ["", "0", "-1/2", "1/0", "1/1001", "0.06", "1+1", "Infinity"]) {
      edit("Output tolerance epsilon", value);
      expect(screen.getByRole("textbox", { name: "Output tolerance epsilon" })).toHaveValue(value);
      expect(screen.getByRole("textbox", { name: "Output tolerance epsilon" })).toHaveAttribute(
        "aria-invalid",
        "true",
      );
      expect(screen.getByRole("button", { name: "Reveal certificate" })).toBeDisabled();
      expect(resultHeading()).not.toBeInTheDocument();
    }
    edit("Output tolerance epsilon", "3/50");
    edit("Proposed radius delta", "1/50");
    reveal();
    expect(screen.getByRole("heading", { name: "The bound certifies this radius" })).toBeVisible();
  });
  it("preserves per-experiment drafts and notes without writing storage or calling any service", () => {
    render(<LimitsLab initialMode="bisection" />);
    edit("Requested halvings", "5");
    edit("Predict the final width (optional)", "1/32");
    reveal();
    edit("4. Explain your reasoning", "Bisection retains opposite signs by continuity.");
    choose("Experiment", "one-sided");
    edit("Assigned point value f(a)", "2");
    reveal();
    edit("4. Explain your reasoning", "The point value matches the punctured limit.");
    choose("Experiment", "epsilon-delta");
    reveal();
    choose("Experiment", "bisection");
    expect(screen.getByRole("textbox", { name: "Requested halvings" })).toHaveValue("5");
    expect(
      screen.getByRole("textbox", {
        name: "Predict the final width (optional)",
      }),
    ).toHaveValue("1/32");
    expect(resultHeading()).not.toBeInTheDocument();
    reveal();
    expect(screen.getByRole("textbox", { name: "4. Explain your reasoning" })).toHaveValue(
      "Bisection retains opposite signs by continuity.",
    );
    fireEvent.click(screen.getByRole("button", { name: "Reset experiment" }));
    expect(screen.getByRole("textbox", { name: "Requested halvings" })).toHaveValue("3");
    choose("Experiment", "one-sided");
    reveal();
    expect(screen.getByRole("textbox", { name: "4. Explain your reasoning" })).toHaveValue(
      "The point value matches the punctured limit.",
    );
    expect(fetch).not.toHaveBeenCalled();
    for (const method of ["getItem", "setItem", "removeItem", "clear"] as const)
      expect(Storage.prototype[method]).not.toHaveBeenCalled();
  });
  it.each(LIMIT_MODES)(
    "hydrates deterministic %s markup without recoverable errors or writes",
    async (mode) => {
      const container = document.createElement("div");
      document.body.appendChild(container);
      container.innerHTML = renderToString(<LimitsLab initialMode={mode} />);
      const recoverable = vi.fn(),
        errors = vi.spyOn(console, "error").mockImplementation(() => {});
      let root: ReturnType<typeof hydrateRoot>;
      await act(async () => {
        root = hydrateRoot(container, <LimitsLab initialMode={mode} />, {
          onRecoverableError: recoverable,
        });
      });
      expect(recoverable).not.toHaveBeenCalled();
      expect(
        errors.mock.calls.some((call) =>
          call.some((value) => /hydration|did not match/i.test(String(value))),
        ),
      ).toBe(false);
      expect(within(container).getByRole("combobox", { name: "Experiment" })).toHaveValue(mode);
      expect(new Set(Array.from(container.querySelectorAll("[id]")).map((node) => node.id)).size).toBe(
        container.querySelectorAll("[id]").length,
      );
      expect(fetch).not.toHaveBeenCalled();
      expect(Storage.prototype.setItem).not.toHaveBeenCalled();
      await act(async () => root!.unmount());
      container.remove();
    },
  );
});

describe("isolated page and canonical entry points", () => {
  it.each(LIMIT_TOPIC_MODES)("opens the intended experiment for $topic", async (item) => {
    expect(explorationForLesson("calculus", item.topic)).toBe(`${LIMITS_LAB_URL}?lesson=${item.topic}`);
    expect(explorationForLesson("linear-algebra", item.topic)).toBeNull();
    render(
      await LimitsLabPage({
        searchParams: Promise.resolve({ lesson: item.topic }),
      }),
    );
    expect(
      screen.getByRole("heading", {
        name: "Limits and Continuity Lab",
        level: 1,
      }),
    ).toBeVisible();
    expect(screen.getByRole("combobox", { name: "Experiment" })).toHaveValue(item.mode);
    if (item.topic === "limit-laws-and-squeeze-theorem")
      expect(screen.getByRole("combobox", { name: "Nearby function family" })).toHaveValue("squeeze");
    if (item.topic === "one-sided-and-infinite-limits")
      expect(screen.getByRole("combobox", { name: "Nearby function family" })).toHaveValue("infinite");
    expect(screen.getByRole("link", { name: "Limits and continuity curriculum" })).toHaveAttribute(
      "href",
      "/roadmaps/calculus#stage-2",
    );
    expect(screen.getByText(/does not save scores/)).toBeVisible();
    expect(fetch).not.toHaveBeenCalled();
  });
  it("uses safe defaults for a malformed repeated lesson query and provides discoverable metadata", async () => {
    expect(explorationsForRoadmap("calculus").map((x) => x.href)).toEqual([
      FUNCTION_LAB_URL,
      LIMITS_LAB_URL,
      DERIVATIVE_LAB_URL,
    ]);
    render(
      await LimitsLabPage({
        searchParams: Promise.resolve({ lesson: ["epsilon-delta-intuition"] }),
      }),
    );
    expect(screen.getByRole("combobox", { name: "Experiment" })).toHaveValue("one-sided");
    expect(metadata.title).toBe("Limits and Continuity Lab — BrainHub");
  });
});
