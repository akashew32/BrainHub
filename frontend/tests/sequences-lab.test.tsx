import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SequencesLab } from "@/components/roadmaps/sequences-lab";
import type { SequenceLabMode } from "@/lib/sequences-lab-types";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
const edit = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const run = () => fireEvent.click(screen.getByRole("button", { name: "Reveal proved family analysis" }));
const choose = (label: string) => fireEvent.click(screen.getByRole("button", { name: label }));
const reflection = "Which hypothesis or all-later argument supports your conclusion?";

describe("proved family exploration interactions", () => {
  it("starts with a stated formula and explicit indexing before exposing conclusions", () => {
    render(<SequencesLab />);
    expect(screen.getByRole("button", { name: "Limit and Cauchy certificates" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByLabelText("Proposed tail index N (1–1000000000000)")).toHaveValue("32");
    expect(screen.getByText(/Both certificates use every/)).toHaveTextContent("n");
    expect(
      screen.queryByRole("heading", { name: "Proved limit and Cauchy certificates" }),
    ).not.toBeInTheDocument();
  });
  it("presents the strict limit failure and valid unattained-supremum Cauchy boundary separately", () => {
    render(<SequencesLab />);
    edit("Predict the strict limit certificate (optional)", "no");
    edit("Predict the Cauchy certificate (optional)", "yes");
    run();
    const result = screen.getByRole("region", { name: "Proved limit and Cauchy certificates" });
    expect(within(result).getByRole("status")).toHaveTextContent(
      "Your limit prediction agrees. Your Cauchy prediction agrees.",
    );
    expect(result).toHaveTextContent("term at n = N fails the strict error budget");
    expect(result).toHaveTextContent("Least positive successful N: 33");
    expect(result).toHaveTextContent("Certified for every finite pair m, n ≥ N");
    expect(result).toHaveTextContent("Least positive successful N: 32");
    expect(result).toHaveTextContent("No finite pair attains it");
  });
  it("supplies an actual finite counterexample instead of using an infinite index", () => {
    render(<SequencesLab />);
    edit("Proposed tail index N (1–1000000000000)", "31");
    run();
    expect(screen.getByRole("region", { name: "Proved limit and Cauchy certificates" })).toHaveTextContent(
      "indices 31 and 993 have distance",
    );
  });
  it("does not call the zero supremum unattained for a constant family", () => {
    render(<SequencesLab />);
    edit("Certificate example", "3");
    run();
    expect(screen.getByText(/Every pair has distance zero/)).toBeVisible();
    expect(screen.queryByText(/No finite pair attains it/)).not.toBeInTheDocument();
  });
  it("preserves and associates invalid raw fields, then Reset restores finite parameters", () => {
    render(<SequencesLab />);
    edit("Positive error budget epsilon", "1/");
    run();
    const input = screen.getByLabelText("Positive error budget epsilon");
    expect(input).toHaveValue("1/");
    expect(input).toHaveFocus();
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("alert")).toHaveTextContent("Finish an integer or fraction");
    fireEvent.click(screen.getByRole("button", { name: "Reset this experiment" }));
    expect(input).toHaveValue("1/8");
    run();
    expect(screen.getByRole("heading", { name: "Proved limit and Cauchy certificates" })).toBeVisible();
  });
  it("clears stale results and predictions after a parameter edit while keeping reflection", () => {
    render(<SequencesLab />);
    edit("Predict the strict limit certificate (optional)", "no");
    run();
    edit(reflection, "An unattained supremum can equal epsilon.");
    edit("Reciprocal coefficient c", "5");
    expect(
      screen.queryByRole("heading", { name: "Proved limit and Cauchy certificates" }),
    ).not.toBeInTheDocument();
    expect(screen.getByLabelText("Predict the strict limit certificate (optional)")).toHaveValue("");
    expect(screen.getByLabelText(reflection)).toHaveValue("An unattained supremum can equal epsilon.");
  });
  it("associates a failed mathematical denominator condition with its actual field", () => {
    render(<SequencesLab />);
    edit("Denominator offset b", "-1");
    run();
    const input = screen.getByLabelText("Denominator offset b");
    expect(input).toHaveFocus();
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("alert")).toHaveTextContent("denominator d + b must be positive");
  });
  it("labels analytic minima beyond finite input limits without clipping their values", () => {
    render(<SequencesLab />);
    edit("Reciprocal coefficient c", "10000");
    edit("Positive denominator scale d", "1/999999");
    edit("Positive error budget epsilon", "1/999999");
    run();
    expect(screen.getByText(/An analytic minimum exceeds the proposed-index input limit/)).toBeVisible();
    choose("Series and summability");
    edit("Series family", "alternating");
    edit("Series coefficient c", "10000");
    edit("Positive remainder budget epsilon", "1/999999");
    run();
    expect(
      screen.getByText(/This analytic minimum exceeds the panel’s finite term-count limit/),
    ).toBeVisible();
  });
  it("distinguishes observed prefix extrema from exact infinite-tail bounds", () => {
    render(<SequencesLab initialMode="branches" />);
    edit("Predict ordinary sequence convergence (optional)", "no");
    edit("Predict limsup (optional rational)", "3");
    run();
    const result = screen.getByRole("region", { name: "Proved branches and observed prefix" });
    expect(within(result).getByRole("status")).toHaveTextContent(
      "Your convergence prediction agrees. Your limsup prediction agrees.",
    );
    expect(result).toHaveTextContent("Supremum: 13/4 — attained at n=8");
    expect(result).toHaveTextContent("Infimum: -2 — not attained");
    expect(result).toHaveTextContent("observed maximum 4");
    expect(result).toHaveTextContent("limsup = 3");
    expect(screen.getByRole("img", { name: "Finite sequence sample" })).toHaveAccessibleDescription(
      /do not prove a limit/,
    );
    expect(result).toHaveTextContent("original index n=8");
  });
  it("retains hidden periodic partial inputs without parsing them at a smaller period", () => {
    render(<SequencesLab initialMode="branches" />);
    edit("Base value b3", "1/");
    edit("Period p (1–4)", "2");
    run();
    expect(screen.getByRole("heading", { name: "Proved branches and observed prefix" })).toBeVisible();
    edit("Period p (1–4)", "3");
    expect(screen.getByLabelText("Base value b3")).toHaveValue("1/");
    run();
    expect(screen.getByRole("alert")).toHaveTextContent("Finish an integer or fraction");
    expect(screen.getByLabelText("Base value b3")).toHaveFocus();
  });
  it("validates limsup prediction only at an explicit reveal and freezes acknowledged predictions", () => {
    render(<SequencesLab initialMode="branches" />);
    edit("Predict limsup (optional rational)", "1/");
    run();
    const input = screen.getByLabelText("Predict limsup (optional rational)");
    expect(input).toHaveValue("1/");
    expect(input).toHaveFocus();
    expect(
      screen.queryByRole("heading", { name: "Proved branches and observed prefix" }),
    ).not.toBeInTheDocument();
    edit("Predict limsup (optional rational)", "3");
    run();
    expect(input).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Hide family analysis" }));
    expect(input).toBeEnabled();
    expect(input).toHaveValue("");
    edit("Predict limsup (optional rational)", "1/");
    expect(
      screen.queryByRole("heading", { name: "Proved branches and observed prefix" }),
    ).not.toBeInTheDocument();
  });
  it("keeps hidden series parameters and uses only the selected theorem", () => {
    render(<SequencesLab initialMode="series" />);
    edit("Geometric ratio r (|r| < 1)", "1/");
    run();
    expect(screen.getByRole("alert")).toBeVisible();
    edit("Series family", "alternating");
    run();
    expect(screen.getByRole("heading", { name: "Partial sums and proved series conclusions" })).toBeVisible();
    edit("Series family", "geometric");
    expect(screen.getByLabelText("Geometric ratio r (|r| < 1)")).toHaveValue("1/");
    edit("Geometric ratio r (|r| < 1)", "-1/3");
    edit("Positive remainder budget epsilon", "1/");
    edit("Series family", "grandi");
    run();
    expect(screen.getByRole("heading", { name: "Cesaro averaging is a separate conclusion" })).toBeVisible();
    edit("Series family", "geometric");
    expect(screen.getByLabelText("Positive remainder budget epsilon")).toHaveValue("1/");
  });
  it("does not describe a failed alternating bound as an actual large error", () => {
    render(<SequencesLab initialMode="series" />);
    edit("Series family", "alternating");
    edit("Series coefficient c", "1");
    edit("Number of terms N (1–256)", "1");
    edit("Positive remainder budget epsilon", "1/2");
    run();
    const result = screen.getByRole("region", { name: "Partial sums and proved series conclusions" });
    expect(result).toHaveTextContent("actual error may already be smaller");
    expect(result).toHaveTextContent("Least positive term count making this stated bound strictly small: 2");
    expect(result).toHaveTextContent("Certified interval for the ordinary sum: [1/2, 1]");
    expect(result).not.toHaveTextContent("exact error does not meet");
  });
  it("keeps exact geometric sums and signed remainders while limiting the search claim", () => {
    render(<SequencesLab initialMode="series" />);
    run();
    const result = screen.getByRole("region", { name: "Partial sums and proved series conclusions" });
    expect(result).toHaveTextContent("ordinary sum is 3/2");
    expect(result).toHaveTextContent("Signed remainder (ordinary sum − partial sum): 1/486");
    edit("Geometric ratio r (|r| < 1)", "999998/999999");
    edit("Positive remainder budget epsilon", "1/999999");
    run();
    expect(result).not.toBeInTheDocument();
    expect(
      screen.getByText(/No exact remainder certificate occurs among term counts 1 through 32/),
    ).toBeVisible();
  });
  it("separates Grandi ordinary divergence from averaging and handles zero coefficients", () => {
    render(<SequencesLab initialMode="series" />);
    edit("Series family", "grandi");
    edit("Series coefficient c", "2");
    edit("Number of terms N (1–1000000)", "5");
    run();
    const result = screen.getByRole("region", { name: "Partial sums and proved series conclusions" });
    expect(result).toHaveTextContent("Classification: divergent");
    expect(result).toHaveTextContent("Mean of the first 5 partial sums: 6/5");
    expect(result).toHaveTextContent("limiting Cesaro value: 1");
    expect(result).toHaveTextContent("There is no ordinary sum");
    edit("Series coefficient c", "0");
    run();
    expect(
      screen.getByRole("region", { name: "Partial sums and proved series conclusions" }),
    ).toHaveTextContent("ordinary sum is 0");
  });
  it("preserves raw inputs and reflection when switching among experiments", () => {
    render(<SequencesLab />);
    edit("Reciprocal coefficient c", "1/");
    edit(reflection, "A prefix is evidence, not a quantified proof.");
    choose("Series and summability");
    edit("Geometric ratio r (|r| < 1)", "2/");
    choose("Limit and Cauchy certificates");
    expect(screen.getByLabelText("Reciprocal coefficient c")).toHaveValue("1/");
    choose("Series and summability");
    expect(screen.getByLabelText("Geometric ratio r (|r| < 1)")).toHaveValue("2/");
    fireEvent.click(screen.getByRole("button", { name: "Reset this experiment" }));
    expect(screen.getByLabelText(reflection)).toHaveValue("A prefix is evidence, not a quantified proof.");
  });
  it("restores focus after Hide and gives labels and descriptions unique valid targets", () => {
    const { container } = render(<SequencesLab initialMode="branches" />);
    run();
    fireEvent.click(screen.getByRole("button", { name: "Hide family analysis" }));
    expect(screen.getByRole("button", { name: "Reveal proved family analysis" })).toHaveFocus();
    const ids = Array.from(container.querySelectorAll("[id]")).map((element) => element.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const label of container.querySelectorAll<HTMLLabelElement>("label[for]"))
      expect(document.getElementById(label.htmlFor)).not.toBeNull();
    for (const element of container.querySelectorAll("[aria-describedby]"))
      for (const described of element.getAttribute("aria-describedby")!.split(" "))
        expect(document.getElementById(described)).not.toBeNull();
  });
  it("does no network, storage, cookie or learning-credit work in any experiment", () => {
    const fetch = vi.spyOn(globalThis, "fetch"),
      get = vi.spyOn(Storage.prototype, "getItem"),
      set = vi.spyOn(Storage.prototype, "setItem"),
      cookie = vi.spyOn(document, "cookie", "set");
    render(<SequencesLab />);
    run();
    choose("Periodic branches and tail bounds");
    run();
    choose("Series and summability");
    run();
    expect(fetch).not.toHaveBeenCalled();
    expect(get).not.toHaveBeenCalled();
    expect(set).not.toHaveBeenCalled();
    expect(cookie).not.toHaveBeenCalled();
  });
  it.each(["certificates", "branches", "series"] as SequenceLabMode[])(
    "hydrates %s and exercises actual reveal/error handlers without recovery",
    async (initialMode) => {
      const element = <SequencesLab initialMode={initialMode} />,
        container = document.createElement("div"),
        recoverable = vi.fn(),
        consoleError = vi.spyOn(console, "error").mockImplementation(() => {}),
        fetch = vi.spyOn(globalThis, "fetch"),
        storage = vi.spyOn(Storage.prototype, "setItem");
      container.innerHTML = renderToString(element);
      document.body.appendChild(container);
      let root: ReturnType<typeof hydrateRoot> | undefined;
      try {
        await act(async () => {
          root = hydrateRoot(container, element, { onRecoverableError: recoverable });
        });
        fireEvent.click(within(container).getByRole("button", { name: "Reveal proved family analysis" }));
        const label =
          initialMode === "certificates"
            ? "Reciprocal coefficient c"
            : initialMode === "branches"
              ? "Vanishing-error coefficient c"
              : "Series coefficient c";
        fireEvent.change(within(container).getByLabelText(label), { target: { value: "1/" } });
        fireEvent.click(within(container).getByRole("button", { name: "Reveal proved family analysis" }));
        expect(within(container).getByRole("alert")).toHaveTextContent("Finish an integer or fraction");
        expect(within(container).getByLabelText(label)).toHaveValue("1/");
        expect(recoverable).not.toHaveBeenCalled();
        expect(consoleError).not.toHaveBeenCalled();
        expect(fetch).not.toHaveBeenCalled();
        expect(storage).not.toHaveBeenCalled();
      } finally {
        await act(async () => root?.unmount());
        container.remove();
      }
    },
  );
});
