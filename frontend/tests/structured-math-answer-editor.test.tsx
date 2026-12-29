import { useState } from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { StructuredMathAnswerEditor } from "@/components/roadmaps/structured-math-answer-editor";
import type { StructuredKind } from "@/lib/structured-math-answer";

type HarnessProps = {
  initial?: string;
  kind?: StructuredKind;
  disabled?: boolean;
  accept?: boolean;
  onApplied?: (raw: string, base: string) => void;
};
function Harness({
  initial = "",
  kind = "vector",
  disabled = false,
  accept = true,
  onApplied,
}: HarnessProps) {
  const [raw, setRaw] = useState(initial);
  return (
    <div>
      <label htmlFor="raw-answer">Raw answer</label>
      <input id="raw-answer" value={raw} onChange={(event) => setRaw(event.target.value)} />
      <button type="button" onClick={() => setRaw(" [9,8] ")}>
        Change raw externally
      </button>
      <StructuredMathAnswerEditor
        identity="owned-session:question"
        kind={kind}
        label="Question 1"
        value={raw}
        rawAnswerId="raw-answer"
        disabled={disabled}
        onApply={(next, base) => {
          onApplied?.(next, base);
          if (!accept) return false;
          setRaw(next);
          return true;
        }}
      />
    </div>
  );
}
const open = (kind = "vector") =>
  fireEvent.click(screen.getByRole("button", { name: `Open ${kind} grid for Question 1` }));
const edit = (label: string, value: string) =>
  fireEvent.change(screen.getByRole("textbox", { name: label }), { target: { value } });
const apply = () => fireEvent.click(screen.getByRole("button", { name: "Apply grid to answer" }));
const start = () => fireEvent.click(screen.getByRole("button", { name: "Start blank grid" }));
beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("The editor must not call an API")));
  for (const method of ["getItem", "setItem", "removeItem", "clear"] as const)
    vi.spyOn(Storage.prototype, method);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("optional source-preserving vector and matrix editing", () => {
  it("explains invalid dimensions with associated errors while retaining raw input", () => {
    render(<Harness kind="matrix" initial="1/" />);
    open("matrix");
    edit("Rows (1–8)", "0");
    edit("Columns (1–8)", "9");
    expect(screen.getByRole("textbox", { name: "Rows (1–8)" })).toHaveAccessibleDescription(
      "Enter a whole number from 1 to 8.",
    );
    expect(screen.getByRole("textbox", { name: "Columns (1–8)" })).toHaveAccessibleDescription(
      "Enter a whole number from 1 to 8.",
    );
    expect(screen.getByRole("button", { name: "Start blank grid" })).toBeDisabled();
    expect(screen.getByRole("textbox", { name: "Raw answer" })).toHaveValue("1/");
  });
  it("requires learner-chosen blank dimensions and applies exact expression text only after explicit Apply", () => {
    const callback = vi.fn();
    render(<Harness onApplied={callback} />);
    open();
    expect(screen.getByRole("textbox", { name: "Entries (1–64)" })).toHaveValue("");
    expect(screen.getByRole("button", { name: "Start blank grid" })).toBeDisabled();
    expect(screen.getByRole("textbox", { name: "Raw answer" })).toHaveValue("");
    edit("Entries (1–64)", "3");
    start();
    edit("Question 1 vector entry 1", " 1/2 ");
    edit("Question 1 vector entry 2", "sqrt(2)");
    edit("Question 1 vector entry 3", "-2**3");
    expect(callback).not.toHaveBeenCalled();
    expect(screen.getByRole("textbox", { name: "Raw answer" })).toHaveValue("");
    apply();
    expect(callback).toHaveBeenCalledTimes(1);
    expect(callback).toHaveBeenCalledWith("[ 1/2 ,sqrt(2),-2**3]", "");
    expect(screen.getByRole("textbox", { name: "Raw answer" })).toHaveValue("[ 1/2 ,sqrt(2),-2**3]");
    expect(screen.getByRole("textbox", { name: "Raw answer" })).toHaveFocus();
    expect(screen.getByRole("status")).toHaveTextContent("Nothing was submitted or graded");
    expect(
      screen.queryByRole("region", { name: "Question 1: vector notation grid" }),
    ).not.toBeInTheDocument();
    expect(fetch).not.toHaveBeenCalled();
    for (const method of ["getItem", "setItem", "removeItem", "clear"] as const)
      expect(Storage.prototype[method]).not.toHaveBeenCalled();
  });
  it("imports the learner's raw source without rounding or writing it, and Cancel returns focus with raw spacing intact", () => {
    const raw = ' [ 1/2 , sqrt(2), "pi/2" ] ',
      callback = vi.fn();
    render(<Harness initial={raw} onApplied={callback} />);
    open();
    expect(screen.getByRole("textbox", { name: "Question 1 vector entry 1" })).toHaveValue(" 1/2 ");
    expect(screen.getByRole("textbox", { name: "Question 1 vector entry 2" })).toHaveValue(" sqrt(2)");
    edit("Question 1 vector entry 2", "sqrt(");
    fireEvent.click(screen.getByRole("button", { name: "Cancel grid edits" }));
    expect(screen.getByRole("textbox", { name: "Raw answer" })).toHaveValue(raw);
    expect(callback).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Open vector grid for Question 1" })).toHaveFocus();
    open();
    expect(screen.getByRole("textbox", { name: "Question 1 vector entry 2" })).toHaveValue(" sqrt(2)");
    fireEvent.keyDown(screen.getByRole("textbox", { name: "Question 1 vector entry 2" }), { key: "Escape" });
    expect(screen.getByRole("textbox", { name: "Raw answer" })).toHaveValue(raw);
    expect(screen.getByRole("button", { name: "Open vector grid for Question 1" })).toHaveFocus();
  });
  it("keeps invalid saved raw notation untouched and needs a deliberate blank-grid action", () => {
    const raw = "[[1,2],[3,]]",
      callback = vi.fn();
    render(<Harness initial={raw} kind="matrix" onApplied={callback} />);
    open("matrix");
    expect(
      screen.queryByRole("textbox", { name: "Question 1 matrix row 1 column 1" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Rows (1–8)" })).toHaveValue("");
    expect(screen.getByRole("textbox", { name: "Columns (1–8)" })).toHaveValue("");
    expect(screen.getByRole("textbox", { name: "Raw answer" })).toHaveValue(raw);
    expect(callback).not.toHaveBeenCalled();
    edit("Rows (1–8)", "2");
    edit("Columns (1–8)", "1");
    start();
    edit("Question 1 matrix row 1 column 1", "1/3");
    edit("Question 1 matrix row 2 column 1", "sqrt(2)");
    expect(screen.getByRole("textbox", { name: "Raw answer" })).toHaveValue(raw);
    apply();
    expect(callback).toHaveBeenCalledTimes(1);
    expect(callback).toHaveBeenCalledWith("[[1/3],[sqrt(2)]]", raw);
  });
  it("preserves partial cells, reports notation errors accessibly and focuses the first unresolved cell without applying", () => {
    const callback = vi.fn();
    render(<Harness initial="[1,2]" onApplied={callback} />);
    open();
    edit("Question 1 vector entry 1", "1/");
    edit("Question 1 vector entry 2", "sqrt(");
    apply();
    const first = screen.getByRole("textbox", { name: "Question 1 vector entry 1" });
    expect(first).toHaveValue("1/");
    expect(first).toHaveAttribute("aria-invalid", "true");
    expect(first).toHaveFocus();
    const help = first
      .getAttribute("aria-describedby")!
      .split(" ")
      .map((id) => document.getElementById(id)!.textContent)
      .join(" ");
    expect(help).toContain("one scalar expression");
    expect(screen.getByRole("alert")).toHaveTextContent("partial cell text and raw answer are kept");
    expect(callback).not.toHaveBeenCalled();
    expect(screen.getByRole("textbox", { name: "Raw answer" })).toHaveValue("[1,2]");
  });
  it("requires explicit resize, retains hidden partial cells and offers a harmless dimensions restore", () => {
    render(<Harness initial="1,2;3,4" kind="matrix" />);
    open("matrix");
    edit("Question 1 matrix row 2 column 2", "sqrt(");
    edit("Rows (1–8)", "1");
    edit("Columns (1–8)", "1");
    expect(screen.getByRole("button", { name: "Apply grid to answer" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Resize grid" }));
    expect(
      screen.queryByRole("textbox", { name: "Question 1 matrix row 2 column 2" }),
    ).not.toBeInTheDocument();
    edit("Rows (1–8)", "2");
    edit("Columns (1–8)", "2");
    fireEvent.click(screen.getByRole("button", { name: "Resize grid" }));
    expect(screen.getByRole("textbox", { name: "Question 1 matrix row 2 column 2" })).toHaveValue("sqrt(");
    edit("Rows (1–8)", "");
    expect(screen.getByRole("button", { name: "Apply grid to answer" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Restore current grid dimensions" }));
    expect(screen.getByRole("textbox", { name: "Rows (1–8)" })).toHaveValue("2");
    expect(screen.getByRole("textbox", { name: "Question 1 matrix row 2 column 2" })).toHaveValue("sqrt(");
    expect(screen.getByRole("textbox", { name: "Raw answer" })).toHaveValue("1,2;3,4");
  });
  it("blocks stale Apply until the learner reviews the new raw draft, and checks that exact baseline again", () => {
    const callback = vi.fn();
    render(<Harness initial="[1,2]" onApplied={callback} />);
    open();
    edit("Question 1 vector entry 1", "sqrt(");
    fireEvent.click(screen.getByRole("button", { name: "Change raw externally" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Your unapplied grid edits are kept");
    expect(screen.getByRole("textbox", { name: "Question 1 vector entry 1" })).toHaveValue("sqrt(");
    expect(screen.getByRole("button", { name: "Apply grid to answer" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Keep grid and review replacement" }));
    edit("Question 1 vector entry 1", "1/3");
    edit("Question 1 vector entry 2", "-2^3");
    apply();
    expect(callback).toHaveBeenCalledTimes(1);
    expect(callback).toHaveBeenCalledWith("[1/3,-2^3]", " [9,8] ");
    expect(screen.getByRole("textbox", { name: "Raw answer" })).toHaveValue("[1/3,-2^3]");
  });
  it("can reload a newer raw draft deliberately or cancel without restoring an old raw value", () => {
    render(<Harness initial="[1,2]" />);
    open();
    fireEvent.click(screen.getByRole("button", { name: "Change raw externally" }));
    expect(screen.getByRole("alert")).toHaveTextContent("earlier raw copy");
    fireEvent.click(screen.getByRole("button", { name: "Reload grid from current raw answer" }));
    expect(screen.getByRole("textbox", { name: "Question 1 vector entry 1" })).toHaveValue("9");
    expect(screen.getByRole("textbox", { name: "Question 1 vector entry 2" })).toHaveValue("8");
    fireEvent.click(screen.getByRole("button", { name: "Cancel grid edits" }));
    expect(screen.getByRole("textbox", { name: "Raw answer" })).toHaveValue(" [9,8] ");
  });
  it("retains the grid when its parent declines an update instead of pretending to have applied it", () => {
    const callback = vi.fn();
    const result = render(<Harness initial="[1,2]" accept={false} onApplied={callback} />);
    open();
    edit("Question 1 vector entry 1", "1/2");
    apply();
    expect(screen.getByRole("textbox", { name: "Raw answer" })).toHaveValue("[1,2]");
    expect(screen.getByRole("textbox", { name: "Question 1 vector entry 1" })).toHaveValue("1/2");
    expect(screen.getByRole("alert")).toHaveTextContent("state changed before applying");
    result.rerender(<Harness initial="[1,2]" accept onApplied={callback} />);
    expect(screen.getByRole("button", { name: "Apply grid to answer" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Keep grid and review replacement" }));
    apply();
    expect(screen.getByRole("textbox", { name: "Raw answer" })).toHaveValue("[1/2,2]");
  });
  it("disables all mutation paths during submit/closed states while retaining partial local cell text", () => {
    const result = render(<Harness initial="[1,2]" />);
    open();
    edit("Question 1 vector entry 1", "sqrt(");
    result.rerender(<Harness initial="[1,2]" disabled />);
    expect(screen.getByRole("textbox", { name: "Question 1 vector entry 1" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Apply grid to answer" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Cancel grid edits" })).toBeDisabled();
    edit("Question 1 vector entry 1", "999");
    edit("Entries (1–64)", "9");
    expect(screen.getByRole("textbox", { name: "Question 1 vector entry 1" })).toHaveValue("sqrt(");
    expect(screen.getByRole("textbox", { name: "Entries (1–64)" })).toHaveValue("2");
    result.rerender(<Harness initial="[1,2]" />);
    expect(screen.getByRole("textbox", { name: "Question 1 vector entry 1" })).toHaveValue("sqrt(");
  });
  it("bounds learner-selected dimensions and exposes labelled matrix cells and table headers", () => {
    render(<Harness kind="matrix" />);
    open("matrix");
    edit("Rows (1–8)", "9");
    edit("Columns (1–8)", "8");
    expect(screen.getByRole("textbox", { name: "Rows (1–8)" })).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("button", { name: "Start blank grid" })).toBeDisabled();
    edit("Rows (1–8)", "8");
    start();
    const region = screen.getByRole("region", { name: "Question 1 matrix cells" });
    expect(region).toHaveAttribute("tabindex", "0");
    expect(within(region).getAllByRole("columnheader")).toHaveLength(9);
    expect(within(region).getAllByRole("rowheader")).toHaveLength(8);
    expect(within(region).getAllByRole("textbox")).toHaveLength(64);
    expect(screen.getByRole("textbox", { name: "Question 1 matrix row 8 column 8" })).toHaveAttribute(
      "aria-required",
      "true",
    );
    expect(screen.getAllByRole("button").every((button) => button.getAttribute("type") === "button")).toBe(
      true,
    );
  });
  it("preserves exact server-only raw notation instead of populating cells with a rounded preview", () => {
    const raw = "[9007199254740993]";
    render(<Harness initial={raw} />);
    open();
    expect(screen.getByText(/does not round or replace it/)).toBeVisible();
    expect(screen.queryByRole("textbox", { name: "Question 1 vector entry 1" })).not.toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Raw answer" })).toHaveValue(raw);
    fireEvent.click(screen.getByRole("button", { name: "Cancel grid edits" }));
    expect(screen.getByRole("textbox", { name: "Raw answer" })).toHaveValue(raw);
  });
  it("resets the local grid when the session/question identity changes", () => {
    const callback = vi.fn();
    const result = render(
      <StructuredMathAnswerEditor
        identity="one"
        kind="vector"
        label="Question 1"
        value="[1,2]"
        rawAnswerId="missing"
        onApply={callback}
      />,
    );
    open();
    edit("Question 1 vector entry 1", "sqrt(");
    result.rerender(
      <StructuredMathAnswerEditor
        identity="two"
        kind="vector"
        label="Question 1"
        value="[3,4]"
        rawAnswerId="missing"
        onApply={callback}
      />,
    );
    expect(screen.getByRole("button", { name: "Open vector grid for Question 1" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    open();
    expect(screen.getByRole("textbox", { name: "Question 1 vector entry 1" })).toHaveValue("3");
    expect(callback).not.toHaveBeenCalled();
  });
  it.each(["vector", "matrix"] as const)(
    "hydrates closed %s controls and binds real open/edit/cancel handlers without writes",
    async (kind) => {
      const initial = kind === "vector" ? "[1/2,sqrt(2)]" : "1/2,2;3,4";
      const container = document.createElement("div");
      document.body.appendChild(container);
      container.innerHTML = renderToString(<Harness kind={kind} initial={initial} />);
      const recoverable = vi.fn(),
        errors = vi.spyOn(console, "error").mockImplementation(() => {});
      let root: ReturnType<typeof hydrateRoot>;
      await act(async () => {
        root = hydrateRoot(container, <Harness kind={kind} initial={initial} />, {
          onRecoverableError: recoverable,
        });
      });
      fireEvent.click(within(container).getByRole("button", { name: `Open ${kind} grid for Question 1` }));
      const cell = within(container).getByRole("textbox", {
        name: kind === "vector" ? "Question 1 vector entry 1" : "Question 1 matrix row 1 column 1",
      });
      fireEvent.change(cell, { target: { value: "sqrt(" } });
      expect(cell).toHaveValue("sqrt(");
      fireEvent.click(within(container).getByRole("button", { name: "Cancel grid edits" }));
      expect(within(container).getByRole("textbox", { name: "Raw answer" })).toHaveValue(initial);
      expect(recoverable).not.toHaveBeenCalled();
      expect(
        errors.mock.calls.some((call) =>
          call.some((value) => /hydration|did not match|server rendered/i.test(String(value))),
        ),
      ).toBe(false);
      expect(fetch).not.toHaveBeenCalled();
      for (const method of ["getItem", "setItem", "removeItem", "clear"] as const)
        expect(Storage.prototype[method]).not.toHaveBeenCalled();
      await act(async () => root!.unmount());
      container.remove();
    },
  );
});
