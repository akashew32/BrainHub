import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DerivativeLab } from "@/components/roadmaps/derivative-lab";
import { DERIVATIVE_MODES } from "@/lib/derivative-lab-types";

const edit = (label: string, value: string) =>
  fireEvent.change(screen.getByRole("textbox", { name: label }), { target: { value } });
const choose = (label: string, value: string) =>
  fireEvent.change(screen.getByRole("combobox", { name: label }), { target: { value } });
const reveal = () => fireEvent.click(screen.getByRole("button", { name: "Reveal calculation" }));
const inspection = () => screen.queryByRole("heading", { name: "3. Inspect the calculation" });
function fact(label: string, value: string) {
  const term = screen.getByText(label, { exact: true });
  expect(within(term.parentElement!).getByText(value, { exact: true })).toBeVisible();
}
beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("The lab is local")));
  for (const method of ["getItem", "setItem", "removeItem", "clear"] as const)
    vi.spyOn(Storage.prototype, method);
  vi.spyOn(XMLHttpRequest.prototype, "send");
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("exact secants with deliberate prediction and no invented limit evidence", () => {
  it("reveals the exact derivative and finite probes only on request, retaining input focus", () => {
    render(<DerivativeLab />);
    expect(inspection()).not.toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    const prediction = screen.getByRole("textbox", { name: "Predict f'(a) (optional)" });
    prediction.focus();
    edit("Predict f'(a) (optional)", "4/2");
    reveal();
    expect(prediction).toHaveFocus();
    expect(inspection()).toBeVisible();
    expect(screen.getByText("Your prediction matches the exact model.")).toBeVisible();
    fact("Exact derivative f'(a)", "2");
    fact("Function value f(a)", "1");
    const probes = screen.getByRole("table", { name: "Exact secant probes" });
    expect(within(probes).getAllByRole("row")).toHaveLength(5);
    expect(within(probes).getAllByRole("row")[1]).toHaveTextContent("1/2");
    expect(within(probes).getAllByRole("row")[1]).toHaveTextContent("5/2");
    expect(screen.getByText(/a finite table alone does not prove it/)).toBeVisible();
    expect(screen.getByRole("status")).toHaveAttribute("aria-live", "polite");
    expect(screen.getByRole("status")).toHaveTextContent("Exact derivative 2; 4 secant probes.");
  });
  it("clears stale output and prediction after an edit without losing setup or explanation drafts", () => {
    render(<DerivativeLab />);
    edit(
      "Explain this experiment in your own words",
      "The finite expansion has a vanishing nonconstant tail.",
    );
    edit("Predict f'(a) (optional)", "2");
    reveal();
    edit("Coefficient c2", "1/");
    expect(screen.getByRole("textbox", { name: "Coefficient c2" })).toHaveValue("1/");
    expect(screen.getByRole("textbox", { name: "Coefficient c2" })).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("combobox", { name: "Polynomial coefficients preset" })).toHaveValue("custom");
    expect(inspection()).not.toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Predict f'(a) (optional)" })).toHaveValue("");
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
    expect(screen.getByRole("button", { name: "Reveal calculation" })).toBeDisabled();
    expect(screen.getByRole("alert")).toHaveTextContent("Your raw input remains available");
    expect(screen.getByRole("textbox", { name: "Explain this experiment in your own words" })).toHaveValue(
      "The finite expansion has a vanishing nonconstant tail.",
    );
    edit("Coefficient c2", "2");
    reveal();
    fact("Exact derivative f'(a)", "4");
  });
  it("keeps zero increments invalid and lets Custom selection preserve exact current fields", () => {
    render(<DerivativeLab />);
    choose("Polynomial coefficients preset", "custom");
    expect(screen.getByRole("textbox", { name: "Coefficient c2" })).toHaveValue("1");
    edit("Secant increment h", "0");
    expect(screen.getByRole("textbox", { name: "Secant increment h" })).toHaveValue("0");
    expect(screen.getByRole("button", { name: "Reveal calculation" })).toBeDisabled();
    expect(screen.getByRole("alert")).toHaveTextContent("nonzero");
    choose("Polynomial coefficients preset", "stationary");
    edit("Secant increment h", "-1/2");
    reveal();
    fact("Exact derivative f'(a)", "0");
    expect(
      within(screen.getByRole("table", { name: "Exact secant probes" })).getAllByRole("row")[1],
    ).toHaveTextContent("1/4");
  });
  it("retains partial prediction text and requires a valid exact prediction before revealing", () => {
    render(<DerivativeLab />);
    edit("Predict f'(a) (optional)", "2/");
    expect(screen.getByRole("textbox", { name: "Predict f'(a) (optional)" })).toHaveValue("2/");
    expect(screen.getByRole("textbox", { name: "Predict f'(a) (optional)" })).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(screen.getByRole("button", { name: "Reveal calculation" })).toBeDisabled();
    edit("Predict f'(a) (optional)", "3");
    reveal();
    expect(screen.getByText(/Your prediction differs/)).toBeVisible();
    edit("Predict f'(a) (optional)", "2");
    expect(inspection()).not.toBeInTheDocument();
    reveal();
    expect(screen.getByText("Your prediction matches the exact model.")).toBeVisible();
  });
});

describe("forward tangent traces and exact domain checks", () => {
  it("distinguishes an ordinary derivative from a nonunit or zero seeded tangent", () => {
    render(<DerivativeLab initialMode="forward" />);
    edit("Predict the output tangent (optional)", "24");
    reveal();
    fact("Output value", "8");
    fact("Ordinary derivative f'(a)", "24");
    fact("Output tangent", "24");
    expect(
      within(screen.getByRole("table", { name: "Exact forward computation trace" })).getAllByRole(
        "columnheader",
      ),
    ).toHaveLength(4);
    edit("Input seed", "3");
    expect(inspection()).not.toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Predict the output tangent (optional)" })).toHaveValue("");
    reveal();
    fact("Output tangent", "72");
    fact("Ordinary derivative f'(a)", "24");
    edit("Input seed", "0");
    reveal();
    fact("Output tangent", "0");
    fact("Ordinary derivative f'(a)", "24");
    expect(screen.getByText(/A zero seed gives zero tangent without implying a zero/)).toBeVisible();
  });
  it("rejects an original zero denominator even when cancellation could define a different extension", () => {
    render(<DerivativeLab initialMode="forward" />);
    choose("Computation template", "quotient");
    edit("Parameter p", "0");
    edit("Parameter q", "1");
    edit("Parameter r", "0");
    edit("Input a", "0");
    expect(screen.getByRole("alert")).toHaveTextContent("denominator is zero");
    expect(screen.getByRole("alert")).toHaveTextContent("No extension is chosen");
    expect(screen.getByRole("textbox", { name: "Input a" })).toHaveValue("0");
    expect(screen.getByRole("button", { name: "Reveal calculation" })).toBeDisabled();
    expect(inspection()).not.toBeInTheDocument();
    edit("Input a", "1");
    reveal();
    fact("Output value", "1");
    fact("Ordinary derivative f'(a)", "1");
  });
  it("preserves partial hidden polynomial fields while switching to a valid independent experiment", () => {
    render(<DerivativeLab />);
    edit("Coefficient c3", "-1/");
    edit("Explain this experiment in your own words", "Keep my partial reasoning.");
    choose("Experiment", "forward");
    expect(screen.getByRole("button", { name: "Reveal calculation" })).toBeEnabled();
    reveal();
    fact("Output value", "8");
    edit("Explain this experiment in your own words", "The pair carries a directional tangent.");
    choose("Experiment", "secants");
    expect(inspection()).not.toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Coefficient c3" })).toHaveValue("-1/");
    expect(screen.getByRole("textbox", { name: "Explain this experiment in your own words" })).toHaveValue(
      "Keep my partial reasoning.",
    );
    expect(screen.getByRole("button", { name: "Reveal calculation" })).toBeDisabled();
    choose("Experiment", "forward");
    expect(screen.getByRole("textbox", { name: "Explain this experiment in your own words" })).toHaveValue(
      "The pair carries a directional tangent.",
    );
  });
});

describe("Taylor polynomials and a stated certificate radius", () => {
  it("shows factorial-adjusted coefficients, an exact residual and an independently qualified bound", () => {
    render(<DerivativeLab initialMode="taylor" />);
    edit("Predict the exact residual (optional)", "1/4");
    reveal();
    fact("Taylor value T1(a + h)", "2");
    fact("Actual polynomial value", "9/4");
    fact("Exact residual f − T", "1/4");
    fact("Uniform bound for |h| ≤ 1", "1");
    expect(screen.getByText(/selected offset lies inside/)).toBeVisible();
    const table = screen.getByRole("table", { name: "Centered polynomial coefficients" });
    expect(within(table).getAllByRole("columnheader")).toHaveLength(3);
    expect(within(table).getAllByRole("row")[3]).toHaveTextContent("2");
    edit("Certificate radius R", "1/4");
    expect(inspection()).not.toBeInTheDocument();
    reveal();
    fact("Uniform bound for |h| ≤ 1/4", "1/16");
    fact("Exact residual f − T", "1/4");
    expect(screen.getByText(/uniform bound does not cover the selected point/)).toBeVisible();
    expect(screen.getByRole("status")).toHaveTextContent("selected point outside radius");
  });
  it("reproduces the finite polynomial at degree four and retains an explicit explanation draft", () => {
    render(<DerivativeLab initialMode="taylor" />);
    edit("Explain this experiment in your own words", "A complete finite tail is empty.");
    choose("Taylor degree n", "4");
    reveal();
    fact("Exact residual f − T", "0");
    fact("Uniform bound for |h| ≤ 1", "0");
    expect(screen.getByText(/With degree four the tail is empty/)).toBeVisible();
    edit("Evaluation offset h", "0");
    reveal();
    fact("Actual polynomial value", "1");
    expect(screen.getByRole("textbox", { name: "Explain this experiment in your own words" })).toHaveValue(
      "A complete finite tail is empty.",
    );
  });
  it("keeps partial and nonpositive radius input visible while disabling stale certificates", () => {
    render(<DerivativeLab initialMode="taylor" />);
    reveal();
    for (const raw of ["1/", "0", "-1"]) {
      edit("Certificate radius R", raw);
      const field = screen.getByRole("textbox", { name: "Certificate radius R" });
      expect(field).toHaveValue(raw);
      expect(field).toHaveAttribute("aria-invalid", "true");
      expect(inspection()).not.toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Reveal calculation" })).toBeDisabled();
    }
  });
});

describe("deterministic accessible hydration and local boundaries", () => {
  it.each(DERIVATIVE_MODES)(
    "hydrates %s and uses real handlers without recoverable errors or writes",
    async (mode) => {
      const element = <DerivativeLab initialMode={mode} />,
        container = document.createElement("div");
      container.innerHTML = renderToString(element);
      document.body.appendChild(container);
      const recoverable = vi.fn(),
        errors = vi.spyOn(console, "error").mockImplementation(() => {});
      let root: ReturnType<typeof hydrateRoot> | undefined;
      try {
        await act(async () => {
          root = hydrateRoot(container, element, { onRecoverableError: recoverable });
        });
        const local = within(container);
        expect(local.getByRole("combobox", { name: "Experiment" })).toHaveValue(mode);
        fireEvent.click(local.getByRole("button", { name: "Reveal calculation" }));
        expect(local.getByRole("heading", { name: "3. Inspect the calculation" })).toBeVisible();
        expect(container.querySelector(".katex-error")).toBeNull();
        const label = mode === "forward" ? "Parameter p" : "Coefficient c0";
        fireEvent.change(local.getByRole("textbox", { name: label }), {
          target: { value: "1/" },
        });
        expect(local.queryByRole("heading", { name: "3. Inspect the calculation" })).not.toBeInTheDocument();
        expect(local.getByRole("textbox", { name: label })).toHaveValue("1/");
        const ids = Array.from(container.querySelectorAll("[id]")).map((node) => node.id);
        expect(new Set(ids).size).toBe(ids.length);
        for (const field of container.querySelectorAll("[aria-describedby]"))
          for (const target of field.getAttribute("aria-describedby")!.split(" "))
            expect(document.getElementById(target)).not.toBeNull();
        expect(container.querySelector(".katex-error")).toBeNull();
        expect(recoverable).not.toHaveBeenCalled();
        expect(errors).not.toHaveBeenCalled();
        expect(fetch).not.toHaveBeenCalled();
        expect(XMLHttpRequest.prototype.send).not.toHaveBeenCalled();
        for (const method of ["getItem", "setItem", "removeItem", "clear"] as const)
          expect(Storage.prototype[method]).not.toHaveBeenCalled();
      } finally {
        await act(async () => root?.unmount());
        container.remove();
      }
    },
  );
  it("uses only native 44px buttons with explicit types and labels its temporary draft scope", () => {
    render(<DerivativeLab />);
    expect(screen.getByRole("combobox", { name: "Experiment" }).tagName).toBe("SELECT");
    for (const button of screen.getAllByRole("button")) {
      expect(button).toHaveAttribute("type", "button");
      expect(button.className).toContain("min-h-11");
    }
    expect(screen.getByText(/refreshing or leaving the page closes them/)).toBeVisible();
    expect(
      screen.getByRole("textbox", { name: "Explain this experiment in your own words" }),
    ).toHaveAttribute("maxLength", "4000");
  });
});

it.each(["secants", "forward", "taylor"] as const)(
  "offers named keyboard-scroll regions for every %s table",
  (mode) => {
    render(<DerivativeLab initialMode={mode} />);
    reveal();
    const tables = screen.getAllByRole("table");
    for (const table of tables) {
      const region = table.closest('[role="region"]') as HTMLElement;
      expect(region).toHaveAttribute("tabindex", "0");
      expect(region.getAttribute("aria-label")).toContain("horizontally scrollable");
      region.focus();
      expect(region).toHaveFocus();
    }
  },
);
