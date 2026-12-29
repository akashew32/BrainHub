import { act, fireEvent, render, screen, cleanup } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { hydrateRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RowReductionLab } from "@/components/roadmaps/row-reduction-lab";
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
describe("row-reduction learning interactions", () => {
  it("retains a blank raw entry when adding variables", () => {
    render(<RowReductionLab />);
    fireEvent.change(screen.getByLabelText("Row 1, x1"), { target: { value: "" } });
    fireEvent.change(screen.getByLabelText("Variables"), { target: { value: "4" } });
    expect(screen.getByLabelText("Row 1, x1")).toHaveValue("");
    expect(screen.getByLabelText("Row 1, right-hand side")).toHaveValue("4");
  });
  it.each([0, 1, 2, 3, 4, 5])(
    "hydrates preset %i without recovery or browser work",
    async (initialPreset) => {
      const element = <RowReductionLab initialPreset={initialPreset} />;
      const errors: unknown[] = [];
      const consoleErrors = vi.spyOn(console, "error").mockImplementation(() => {});
      const container = document.createElement("div");
      container.innerHTML = renderToString(element);
      document.body.appendChild(container);
      let root: ReturnType<typeof hydrateRoot> | undefined;
      try {
        await act(async () => {
          root = hydrateRoot(container, element, { onRecoverableError: (error) => errors.push(error) });
        });
        expect(errors).toEqual([]);
        expect(consoleErrors).not.toHaveBeenCalled();
        expect(screen.getByLabelText("Example system")).toHaveValue(String(initialPreset));
      } finally {
        await act(async () => root?.unmount());
        container.remove();
      }
    },
  );
  it("selecting Custom preserves a changed preset matrix", () => {
    render(<RowReductionLab />);
    fireEvent.change(screen.getByLabelText("Example system"), {
      target: { value: "1" },
    });
    expect(screen.getByLabelText("Row 1, x1")).toHaveValue("0");
    fireEvent.change(screen.getByLabelText("Example system"), {
      target: { value: "" },
    });
    expect(screen.getByLabelText("Row 1, x1")).toHaveValue("0");
    expect(screen.getByLabelText("Row 1, right-hand side")).toHaveValue("8");
  });
  it("changing the matrix clears the earlier prediction", () => {
    render(<RowReductionLab />);
    fireEvent.change(screen.getByLabelText("Predict the solution set (optional)"), {
      target: { value: "unique" },
    });
    fireEvent.change(screen.getByLabelText("Row 1, x1"), {
      target: { value: "4" },
    });
    expect(screen.getByLabelText("Predict the solution set (optional)")).toHaveValue("");
  });
  it("starts without a revealed classification and preserves a raw partial fraction", () => {
    render(<RowReductionLab />);
    expect(
      screen.queryByRole("heading", {
        name: "Exact reduction and solution set",
      }),
    ).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Row 1, x1"), {
      target: { value: "1/" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Reveal row reduction" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Use an integer or fraction");
    expect(screen.getByLabelText("Row 1, x1")).toHaveValue("1/");
    expect(screen.getByLabelText("Row 1, x1")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("Row 1, x2")).not.toHaveAttribute("aria-invalid");
  });
  it("reveals a correct solution with an optional prediction and steps through exact operations", () => {
    render(<RowReductionLab />);
    fireEvent.change(screen.getByLabelText("Predict the solution set (optional)"), {
      target: { value: "unique" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Reveal row reduction" }));
    expect(screen.getByText(/Your prediction agrees/)).toBeInTheDocument();
    expect(screen.getByText(/particular solution/)).toHaveTextContent("[2, -1, 3]");
    expect(screen.getByRole("button", { name: "Previous reduction step" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Next reduction step" }));
    expect(screen.getByText("Add -2 times row 1 to row 2")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Previous reduction step" })).toBeEnabled();
  });
  it("applies an entire augmented row and supports undo", () => {
    render(<RowReductionLab />);
    fireEvent.click(screen.getByRole("button", { name: "Apply row operation" }));
    expect(screen.getByLabelText("Row 2, x1")).toHaveValue("0");
    expect(screen.getByLabelText("Row 2, right-hand side")).toHaveValue("-4");
    fireEvent.click(screen.getByRole("button", { name: "Undo row operation" }));
    expect(screen.getByLabelText("Row 2, x1")).toHaveValue("2");
    expect(screen.getByLabelText("Row 2, right-hand side")).toHaveValue("4");
    expect(screen.getByRole("button", { name: "Undo row operation" })).toBeDisabled();
  });
  it("rejects destructive zero scaling while retaining entries", () => {
    render(<RowReductionLab />);
    fireEvent.change(screen.getByLabelText("Operation"), {
      target: { value: "scale" },
    });
    fireEvent.change(screen.getByLabelText("Row multiplier"), {
      target: { value: "0" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Apply row operation" }));
    expect(screen.getByRole("alert")).toHaveTextContent("erases an equation");
    expect(screen.getByLabelText("Row multiplier")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("Row 1, x1")).not.toHaveAttribute("aria-invalid");
    expect(screen.getByLabelText("Row 2, right-hand side")).toHaveValue("4");
  });
  it("distinguishes inconsistent equations from their homogeneous directions", () => {
    render(<RowReductionLab />);
    fireEvent.change(screen.getByLabelText("Example system"), {
      target: { value: "3" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Reveal row reduction" }));
    expect(screen.getByText(/Coefficient rank:/)).toHaveTextContent(
      "Coefficient rank: 1. Augmented rank: 2.",
    );
    expect(screen.getByText(/There is no particular solution/)).toBeInTheDocument();
    expect(screen.getByText(/\[-2, 1\]/)).toBeInTheDocument();
  });
  it("invalidates a revealed answer on editing and retains the learner's reflection", () => {
    render(<RowReductionLab />);
    fireEvent.click(screen.getByRole("button", { name: "Reveal row reduction" }));
    fireEvent.change(screen.getByLabelText(/Explain the pivotal step/), {
      target: {
        value: "I carried the right-hand side through each operation.",
      },
    });
    fireEvent.change(screen.getByLabelText("Row 1, x1"), {
      target: { value: "4" },
    });
    expect(
      screen.queryByRole("heading", {
        name: "Exact reduction and solution set",
      }),
    ).not.toBeInTheDocument();
    expect(screen.getByLabelText(/Explain the pivotal step/)).toHaveValue(
      "I carried the right-hand side through each operation.",
    );
  });
  it("resizes coefficient columns without moving the right-hand sides into variable slots", () => {
    render(<RowReductionLab />);
    fireEvent.change(screen.getByLabelText("Variables"), {
      target: { value: "4" },
    });
    expect(screen.getByLabelText("Row 1, x4")).toHaveValue("0");
    expect(screen.getByLabelText("Row 1, right-hand side")).toHaveValue("4");
    fireEvent.change(screen.getByLabelText("Variables"), {
      target: { value: "1" },
    });
    expect(screen.getByLabelText("Row 1, x1")).toHaveValue("1");
    expect(screen.getByLabelText("Row 1, right-hand side")).toHaveValue("4");
  });
  it("does not make network, local-storage or learning-credit writes", () => {
    const network = vi.spyOn(globalThis, "fetch");
    const storage = vi.spyOn(Storage.prototype, "setItem");
    render(<RowReductionLab />);
    fireEvent.click(screen.getByRole("button", { name: "Reveal row reduction" }));
    fireEvent.click(screen.getByRole("button", { name: "Next reduction step" }));
    expect(network).not.toHaveBeenCalled();
    expect(storage).not.toHaveBeenCalled();
  });
});
