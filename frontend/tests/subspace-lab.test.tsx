import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { hydrateRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SubspaceLab } from "@/components/roadmaps/subspace-lab";
import { SUBSPACE_PRESETS } from "@/lib/subspace-lab-types";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
const edit = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const reveal = () => fireEvent.click(screen.getByRole("button", { name: "Reveal exact subspace analysis" }));
const analysis = () => screen.getByRole("region", { name: "Exact subspace analysis" });

describe("exact subspace learning interactions", () => {
  it("starts with raw generators and no prematurely revealed solution", () => {
    render(<SubspaceLab />);
    expect(screen.getByLabelText("Ambient dimension")).toHaveValue("3");
    expect(screen.getByLabelText("Generators in U")).toHaveValue("3");
    expect(screen.getByLabelText("Generators in W")).toHaveValue("1");
    expect(screen.getByLabelText("Generator A1, coordinate 3")).toHaveValue("1");
    expect(screen.queryByRole("heading", { name: "Exact subspace analysis" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Hide analysis" })).toBeDisabled();
  });
  it("marks and focuses an invalid raw cell without coercing a partial fraction", () => {
    render(<SubspaceLab />);
    edit("Generator A1, coordinate 1", "1/");
    reveal();
    const field = screen.getByLabelText("Generator A1, coordinate 1");
    expect(field).toHaveValue("1/");
    expect(field).toHaveFocus();
    expect(field).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Generator A1, coordinate 1: Use a complete integer or fraction",
    );
    expect(screen.getByLabelText("Generator A2, coordinate 1")).not.toHaveAttribute("aria-invalid");
    expect(screen.queryByRole("heading", { name: "Exact subspace analysis" })).not.toBeInTheDocument();
  });
  it("keeps invalid hidden entries and blanks when dimensions and counts shrink then grow", () => {
    render(<SubspaceLab />);
    edit("Generator A1, coordinate 3", "1/");
    edit("Generator A3, coordinate 2", "");
    edit("Target coordinate 3", "-2/");
    edit("Ambient dimension", "2");
    edit("Generators in U", "2");
    reveal();
    expect(screen.getByRole("heading", { name: "Exact subspace analysis" })).toBeVisible();
    edit("Generators in U", "3");
    edit("Ambient dimension", "3");
    expect(screen.getByLabelText("Generator A1, coordinate 3")).toHaveValue("1/");
    expect(screen.getByLabelText("Generator A3, coordinate 2")).toHaveValue("");
    expect(screen.getByLabelText("Target coordinate 3")).toHaveValue("-2/");
    expect(screen.queryByRole("heading", { name: "Exact subspace analysis" })).not.toBeInTheDocument();
  });
  it("reveals correct predictions with an original-generator basis and complete coefficient relation", () => {
    render(<SubspaceLab />);
    edit("Predict target membership in U (optional)", "in");
    edit("Predict whether U + W is direct (optional)", "yes");
    reveal();
    expect(within(analysis()).getByRole("status")).toHaveTextContent("Your membership prediction agrees");
    expect(within(analysis()).getByRole("status")).toHaveTextContent("Your direct-sum prediction agrees");
    expect(screen.getByRole("region", { name: "Basis selected from original generators" })).toHaveTextContent(
      "A1 = [1, 0, 1]",
    );
    expect(screen.getByRole("region", { name: "Relations among the original generators" })).toHaveTextContent(
      "[-1, -1, 1]",
    );
    expect(screen.getByRole("region", { name: "Target membership in U" })).toHaveTextContent("[2, -1, 0]");
    expect(screen.getByLabelText("Predict target membership in U (optional)")).toBeDisabled();
    expect(screen.getByRole("button", { name: "Reveal exact subspace analysis" })).toHaveAttribute(
      "type",
      "button",
    );
  });
  it("shows an independently checkable obstruction and a target decomposition in the larger sum", () => {
    render(<SubspaceLab initialPreset={1} />);
    edit("Predict target membership in U (optional)", "in");
    reveal();
    expect(within(analysis()).getByRole("status")).toHaveTextContent("Your membership prediction differs");
    const membership = screen.getByRole("region", { name: "Target membership in U" });
    expect(membership).toHaveTextContent("The target is outside this span");
    expect(membership).toHaveTextContent("y · target = 1");
    const sum = screen.getByRole("region", { name: "Sum, intersection and directness" });
    expect(sum).toHaveTextContent("u = [1, 1, 2] and w = [0, 0, -2]");
    expect(sum).toHaveTextContent("The vector pair (u, w) is unique");
  });
  it("constructs overlapping subspaces rather than treating dimension as a basis", () => {
    render(<SubspaceLab initialPreset={2} />);
    reveal();
    const sum = screen.getByRole("region", { name: "Sum, intersection and directness" });
    expect(sum).toHaveTextContent("dim(U ∩ W) = 1");
    expect(sum).toHaveTextContent("Common vector: [0, 1, 0]");
    expect(sum).toHaveTextContent("A coefficients: [0, 1]; B coefficients: [1, 0]");
    expect(sum).toHaveTextContent("not a direct sum");
    expect(sum).toHaveTextContent("Add an intersection vector to u");
  });
  it("keeps exact fractions in output without normalizing raw entry spelling", () => {
    render(<SubspaceLab initialPreset={3} />);
    edit("Generator A1, coordinate 1", " +1/2 ");
    reveal();
    expect(screen.getByRole("region", { name: "Target membership in U" })).toHaveTextContent("[6/5, 2/5]");
    expect(screen.getByLabelText("Generator A1, coordinate 1")).toHaveValue(" +1/2 ");
  });
  it("makes empty spans and dependent zero-vector lists explicit", () => {
    render(<SubspaceLab initialPreset={5} />);
    expect(screen.getByText(/No generators: the span is the zero subspace/)).toBeVisible();
    reveal();
    expect(screen.getByRole("region", { name: "Basis selected from original generators" })).toHaveTextContent(
      "Empty basis",
    );
    expect(screen.getByRole("region", { name: "Relations among the original generators" })).toHaveTextContent(
      "list is independent",
    );
    edit("Target coordinate 2", "0");
    reveal();
    expect(screen.getByRole("region", { name: "Target membership in U" })).toHaveTextContent(
      "[] (empty coefficient list)",
    );
    edit("Example subspaces", "4");
    reveal();
    expect(screen.getByRole("region", { name: "Relations among the original generators" })).toHaveTextContent(
      "[1]",
    );
  });
  it("invalidates analysis and predictions on edits while retaining the learner reflection", () => {
    render(<SubspaceLab />);
    edit("Predict target membership in U (optional)", "in");
    edit("Predict whether U + W is direct (optional)", "yes");
    reveal();
    edit(
      "What proves membership, nonmembership or directness in your example?",
      "The original generators, not reduced columns, determine the basis.",
    );
    edit("Generator B1, coordinate 1", "2");
    expect(screen.queryByRole("heading", { name: "Exact subspace analysis" })).not.toBeInTheDocument();
    expect(screen.getByLabelText("Predict target membership in U (optional)")).toHaveValue("");
    expect(screen.getByLabelText("Predict whether U + W is direct (optional)")).toHaveValue("");
    expect(
      screen.getByLabelText("What proves membership, nonmembership or directness in your example?"),
    ).toHaveValue("The original generators, not reduced columns, determine the basis.");
  });
  it("uses Custom without resetting entries and Reset explicitly reloads the first example", () => {
    render(<SubspaceLab initialPreset={1} />);
    edit("Example subspaces", "");
    expect(screen.getByLabelText("Target coordinate 3")).toHaveValue("0");
    edit("Generator A1, coordinate 1", "1/");
    fireEvent.click(screen.getByRole("button", { name: "Reset example" }));
    expect(screen.getByLabelText("Example subspaces")).toHaveValue("0");
    expect(screen.getByLabelText("Generator A1, coordinate 1")).toHaveValue("1");
    expect(screen.getByLabelText("Target coordinate 3")).toHaveValue("1");
  });
  it("steps through the full exact generator/target reduction without moving button focus", () => {
    render(<SubspaceLab />);
    reveal();
    expect(screen.getByRole("button", { name: "Previous exact step" })).toBeDisabled();
    const next = screen.getByRole("button", { name: "Next exact step" });
    next.focus();
    fireEvent.click(next);
    expect(next).toHaveFocus();
    expect(screen.getByRole("button", { name: "Previous exact step" })).toBeEnabled();
    expect(screen.getByRole("table")).toHaveTextContent("Target");
    expect(screen.getByText(/Add -1 times row 1 to row 3/)).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Hide analysis" }));
    expect(screen.getByLabelText("Predict target membership in U (optional)")).toBeEnabled();
    expect(screen.getByRole("button", { name: "Reveal exact subspace analysis" })).toHaveFocus();
  });
  it("associates all visible labels and error descriptions with unique controls", () => {
    const { container } = render(<SubspaceLab initialPreset={6} />);
    reveal();
    const ids = Array.from(container.querySelectorAll("[id]")).map((element) => element.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const label of container.querySelectorAll<HTMLLabelElement>("label[for]"))
      expect(document.getElementById(label.htmlFor)).not.toBeNull();
    for (const element of container.querySelectorAll("[aria-describedby]"))
      for (const id of element.getAttribute("aria-describedby")!.split(" "))
        expect(document.getElementById(id)).not.toBeNull();
  });
  it("keeps experiments local without API, storage, cookie, score or mastery writes", () => {
    const fetch = vi.spyOn(globalThis, "fetch"),
      get = vi.spyOn(Storage.prototype, "getItem"),
      set = vi.spyOn(Storage.prototype, "setItem"),
      cookie = vi.spyOn(document, "cookie", "set");
    render(<SubspaceLab />);
    reveal();
    edit(
      "What proves membership, nonmembership or directness in your example?",
      "A basis contains original vectors.",
    );
    fireEvent.click(screen.getByRole("button", { name: "Next exact step" }));
    expect(fetch).not.toHaveBeenCalled();
    expect(get).not.toHaveBeenCalled();
    expect(set).not.toHaveBeenCalled();
    expect(cookie).not.toHaveBeenCalled();
  });
  it.each(SUBSPACE_PRESETS.map((_, i) => i))(
    "hydrates preset %i and exercises real reveal/edit handlers without recovery",
    async (initialPreset) => {
      const element = <SubspaceLab initialPreset={initialPreset} />;
      const container = document.createElement("div"),
        errors: unknown[] = [],
        consoleError = vi.spyOn(console, "error").mockImplementation(() => {}),
        fetch = vi.spyOn(globalThis, "fetch"),
        storage = vi.spyOn(Storage.prototype, "setItem");
      container.innerHTML = renderToString(element);
      document.body.appendChild(container);
      let root: ReturnType<typeof hydrateRoot> | undefined;
      try {
        await act(async () => {
          root = hydrateRoot(container, element, { onRecoverableError: (error) => errors.push(error) });
        });
        expect(within(container).getByLabelText("Example subspaces")).toHaveValue(String(initialPreset));
        fireEvent.click(within(container).getByRole("button", { name: "Reveal exact subspace analysis" }));
        expect(within(container).getByRole("heading", { name: "Exact subspace analysis" })).toBeVisible();
        fireEvent.change(within(container).getByLabelText("Target coordinate 1"), {
          target: { value: "1/" },
        });
        expect(
          within(container).queryByRole("heading", { name: "Exact subspace analysis" }),
        ).not.toBeInTheDocument();
        fireEvent.click(within(container).getByRole("button", { name: "Reveal exact subspace analysis" }));
        expect(within(container).getByRole("alert")).toHaveTextContent("Target coordinate 1");
        expect(within(container).getByLabelText("Target coordinate 1")).toHaveValue("1/");
        expect(errors).toEqual([]);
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
