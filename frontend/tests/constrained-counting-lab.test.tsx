import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { hydrateRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ConstrainedCountingLab } from "@/components/roadmaps/constrained-counting-lab";
import {
  CONSTRAINED_COUNTING_MODES,
  COUNT_MODE_INFO,
  type ConstrainedCountingMode,
} from "@/lib/constrained-counting-lab-types";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
const edit = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const mode = (value: ConstrainedCountingMode) => edit("Counting experiment", value);
const reveal = () =>
  fireEvent.click(screen.getByRole("button", { name: "Reveal exact count and witnesses" }));
const analysis = () => screen.getByRole("region", { name: "Exact counting analysis" });
const prediction = (value: ConstrainedCountingMode) =>
  screen.getByLabelText(COUNT_MODE_INFO[value].prediction);

describe("exact constrained-counting learning interactions", () => {
  it("starts with editable raw bounds and no prematurely revealed count", () => {
    render(<ConstrainedCountingLab />);
    expect(screen.getByLabelText("Counting experiment")).toHaveValue("compositions");
    expect(screen.getByLabelText("Units to allocate (0–120)")).toHaveValue("9");
    expect(screen.getByLabelText("Labeled allocation positions")).toHaveValue("4");
    expect(prediction("compositions")).toHaveValue("");
    expect(screen.queryByRole("heading", { name: "Exact counting analysis" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Hide counting analysis" })).toBeDisabled();
  });
  it("reveals agreeing DP/IE counts and actual bounded witnesses after prediction", () => {
    render(<ConstrainedCountingLab />);
    fireEvent.change(prediction("compositions"), { target: { value: "00043" } });
    reveal();
    expect(within(analysis()).getByRole("status")).toHaveTextContent("00043 agrees with the exact result");
    expect(analysis()).toHaveTextContent("Dynamic program: 43. Inclusion–exclusion: 43");
    expect(screen.getByRole("list", { name: "Feasible allocation witnesses" }).children).toHaveLength(20);
    expect(analysis()).toHaveTextContent("Showing the first 20 objects only");
    expect(prediction("compositions")).toHaveValue("00043");
    expect(prediction("compositions")).toBeDisabled();
    expect(analysis().querySelectorAll(".katex-error")).toHaveLength(0);
  });
  it("reports a differing prediction without changing input or claiming a grade", () => {
    render(<ConstrainedCountingLab />);
    fireEvent.change(prediction("compositions"), { target: { value: "44" } });
    reveal();
    expect(within(analysis()).getByRole("status")).toHaveTextContent("differs from the exact result");
    expect(screen.getByLabelText("Units to allocate (0–120)")).toHaveValue("9");
    expect(prediction("compositions")).toHaveValue("44");
  });
  it("focuses an invalid partial bound and keeps all raw text intact", () => {
    render(<ConstrainedCountingLab />);
    edit("Position 1 lower bound (0–120)", "1/");
    reveal();
    const field = screen.getByLabelText("Position 1 lower bound (0–120)");
    expect(field).toHaveValue("1/");
    expect(field).toHaveFocus();
    expect(field).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Position 1 lower bound: Use a complete nonnegative integer",
    );
    expect(screen.getByLabelText("Position 1 upper bound (0–120)")).not.toHaveAttribute("aria-invalid");
    expect(screen.queryByRole("heading", { name: "Exact counting analysis" })).not.toBeInTheDocument();
  });
  it("retains hidden partial bounds and blanks while resizing visible positions", () => {
    render(<ConstrainedCountingLab />);
    edit("Position 4 lower bound (0–120)", "");
    edit("Position 4 upper bound (0–120)", "12/");
    edit("Labeled allocation positions", "3");
    reveal();
    expect(screen.getByRole("heading", { name: "Exact counting analysis" })).toBeVisible();
    edit("Labeled allocation positions", "4");
    expect(screen.getByLabelText("Position 4 lower bound (0–120)")).toHaveValue("");
    expect(screen.getByLabelText("Position 4 upper bound (0–120)")).toHaveValue("12/");
    expect(screen.queryByRole("heading", { name: "Exact counting analysis" })).not.toBeInTheDocument();
    reveal();
    expect(screen.getByLabelText("Position 4 lower bound (0–120)")).toHaveFocus();
  });
  it("retains each experiment's hidden raw fields when switching among modes", () => {
    render(<ConstrainedCountingLab />);
    edit("Units to allocate (0–120)", "-");
    mode("incidences");
    edit("Universe size n (0–60)", "1/");
    mode("pigeonhole");
    edit("Category 3 capacity (0–120)", "");
    mode("compositions");
    expect(screen.getByLabelText("Units to allocate (0–120)")).toHaveValue("-");
    mode("incidences");
    expect(screen.getByLabelText("Universe size n (0–60)")).toHaveValue("1/");
    mode("pigeonhole");
    expect(screen.getByLabelText("Category 3 capacity (0–120)")).toHaveValue("");
  });
  it("preserves capacity fields hidden by a category-count change", () => {
    render(<ConstrainedCountingLab initialMode="pigeonhole" />);
    edit("Category 3 capacity (0–120)", "1/");
    edit("Labeled capacity categories", "2");
    reveal();
    expect(screen.getByRole("heading", { name: "Exact counting analysis" })).toBeVisible();
    edit("Labeled capacity categories", "3");
    expect(screen.getByLabelText("Category 3 capacity (0–120)")).toHaveValue("1/");
    expect(screen.queryByRole("heading", { name: "Exact counting analysis" })).not.toBeInTheDocument();
  });
  it("marks an incomplete optional prediction without treating it as zero", () => {
    render(<ConstrainedCountingLab />);
    fireEvent.change(prediction("compositions"), { target: { value: "1/" } });
    reveal();
    expect(prediction("compositions")).toHaveValue("1/");
    expect(prediction("compositions")).toHaveFocus();
    expect(screen.getByRole("alert")).toHaveTextContent("Prediction: Leave the prediction blank");
    expect(screen.queryByRole("heading", { name: "Exact counting analysis" })).not.toBeInTheDocument();
    fireEvent.change(prediction("compositions"), { target: { value: "" } });
    reveal();
    expect(within(analysis()).getByRole("status")).toHaveTextContent("No prediction was entered");
  });
  it("treats an inverted integer range as empty without falsely applying shifted methods", () => {
    render(<ConstrainedCountingLab />);
    edit("Position 1 lower bound (0–120)", "5");
    reveal();
    expect(analysis()).toHaveTextContent("Exact feasible allocation count: 0");
    expect(analysis()).toHaveTextContent("Position 1 has its lower bound greater than its upper bound");
    expect(analysis()).toHaveTextContent("formula are not applied to a negative capacity");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.queryByText("Inspect every inclusion–exclusion intersection")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Position 1 lower bound (0–120)")).toHaveValue("5");
  });
  it("explains a negative translated total without inventing negative-index allocations", () => {
    render(<ConstrainedCountingLab />);
    edit("Units to allocate (0–120)", "0");
    reveal();
    expect(analysis()).toHaveTextContent("translated total -3");
    expect(analysis()).toHaveTextContent("The translated total is negative");
    expect(analysis()).toHaveTextContent("No feasible allocation vector exists");
  });
  it("keeps leading-zero and whitespace spelling when revealing normalized computation", () => {
    render(<ConstrainedCountingLab />);
    edit("Units to allocate (0–120)", " 009 ");
    reveal();
    expect(screen.getByLabelText("Units to allocate (0–120)")).toHaveValue(" 009 ");
    expect(analysis()).toHaveTextContent("Exact feasible allocation count: 43");
  });
  it("counts actual incidence objects by two decompositions", () => {
    render(<ConstrainedCountingLab initialMode="incidences" />);
    fireEvent.change(prediction("incidences"), { target: { value: "30" } });
    reveal();
    expect(analysis()).toHaveTextContent("Choose the marked label first: 30");
    expect(analysis()).toHaveTextContent("Group by marked labels in the subset: 30");
    expect(screen.getByRole("list", { name: "Marked-subset witnesses" }).children).toHaveLength(20);
    expect(analysis()).toHaveTextContent("distinguished marked label x = 1");
    expect(
      screen.getByRole("region", { name: "Subset membership groups, horizontally scrollable" }),
    ).toBeVisible();
    expect(analysis().querySelectorAll(".katex-error")).toHaveLength(0);
  });
  it("displays a large exact count without floating-point rounding", () => {
    render(<ConstrainedCountingLab initialMode="incidences" />);
    edit("Universe size n (0–60)", "60");
    edit("Subset size k (0–60)", "30");
    edit("Marked labels m (0–n)", "60");
    reveal();
    expect(analysis()).toHaveTextContent("3547937446945842720");
    expect(analysis()).not.toHaveTextContent("e+");
  });
  it("explains empty universe/marked-set boundaries and zero distinguished pairs", () => {
    render(<ConstrainedCountingLab initialMode="incidences" />);
    edit("Universe size n (0–60)", "0");
    edit("Subset size k (0–60)", "0");
    edit("Marked labels m (0–n)", "0");
    reveal();
    expect(analysis()).toHaveTextContent("The universe is empty, and the marked set is empty");
    expect(analysis()).toHaveTextContent("empty subset contains no possible distinguished member");
    expect(analysis()).toHaveTextContent("No marked-subset pair exists");
  });
  it("refuses a marked set larger than the universe and focuses its preserved field", () => {
    render(<ConstrainedCountingLab initialMode="incidences" />);
    edit("Marked labels m (0–n)", "8");
    reveal();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Marked labels m: The marked labels must be a subset",
    );
    expect(screen.getByLabelText("Marked labels m (0–n)")).toHaveFocus();
    expect(screen.getByLabelText("Marked labels m (0–n)")).toHaveValue("8");
  });
  it("proves a least capacity threshold with an attaining smaller allocation", () => {
    render(<ConstrainedCountingLab initialMode="pigeonhole" />);
    fireEvent.change(prediction("pigeonhole"), { target: { value: "8" } });
    reveal();
    expect(analysis()).toHaveTextContent("Least object count forcing a capacity violation: 8");
    expect(screen.getByRole("region", { name: "Sharpness witness" })).toHaveTextContent("[2, 1, 4]");
    expect(analysis()).toHaveTextContent("A placement avoiding every capacity violation exists");
    edit("Inspect total N (0–800)", "8");
    expect(prediction("pigeonhole")).toHaveValue("8");
    reveal();
    expect(analysis()).toHaveTextContent("A capacity violation is unavoidable");
    expect(analysis()).toHaveTextContent("One example at this forced total is [2, 1, 5]");
    expect(analysis()).toHaveTextContent("rather than from this single example");
  });
  it("invalidates old analysis and comparison while preserving raw prediction and reflection", () => {
    render(<ConstrainedCountingLab />);
    fireEvent.change(prediction("compositions"), { target: { value: "43" } });
    reveal();
    edit("Your counting explanation", "The decompositions count one object set.");
    edit("Position 1 upper bound (0–120)", "3");
    expect(screen.queryByRole("heading", { name: "Exact counting analysis" })).not.toBeInTheDocument();
    expect(prediction("compositions")).toHaveValue("43");
    expect(screen.getByLabelText("Your counting explanation")).toHaveValue(
      "The decompositions count one object set.",
    );
  });
  it("retains per-experiment partial predictions through edits, switches and another experiment's reset", () => {
    render(<ConstrainedCountingLab />);
    fireEvent.change(prediction("compositions"), { target: { value: "1/" } });
    edit("Units to allocate (0–120)", "10");
    expect(prediction("compositions")).toHaveValue("1/");
    mode("incidences");
    expect(prediction("incidences")).toHaveValue("");
    fireEvent.change(prediction("incidences"), { target: { value: "-" } });
    mode("pigeonhole");
    fireEvent.change(prediction("pigeonhole"), { target: { value: "0008" } });
    fireEvent.click(screen.getByRole("button", { name: "Reset current experiment" }));
    expect(prediction("pigeonhole")).toHaveValue("");
    mode("incidences");
    expect(prediction("incidences")).toHaveValue("-");
    mode("compositions");
    expect(prediction("compositions")).toHaveValue("1/");
    reveal();
    expect(prediction("compositions")).toHaveFocus();
    expect(screen.getByRole("alert")).toHaveTextContent("Prediction:");
    expect(screen.queryByRole("heading", { name: "Exact counting analysis" })).not.toBeInTheDocument();
  });
  it("resets only the current experiment while preserving hidden other-mode entries", () => {
    render(<ConstrainedCountingLab />);
    edit("Units to allocate (0–120)", "-");
    edit("Your counting explanation", "A smaller allocation proves sharpness.");
    mode("pigeonhole");
    edit("Category 1 capacity (0–120)", "1/");
    fireEvent.click(screen.getByRole("button", { name: "Reset current experiment" }));
    expect(screen.getByLabelText("Category 1 capacity (0–120)")).toHaveValue("2");
    mode("compositions");
    expect(screen.getByLabelText("Units to allocate (0–120)")).toHaveValue("-");
    expect(screen.getByLabelText("Your counting explanation")).toHaveValue(
      "A smaller allocation proves sharpness.",
    );
  });
  it("restores focus on hiding analysis and keeps the unchanged prediction editable", () => {
    render(<ConstrainedCountingLab />);
    fireEvent.change(prediction("compositions"), { target: { value: "43" } });
    reveal();
    fireEvent.click(screen.getByRole("button", { name: "Hide counting analysis" }));
    expect(screen.getByRole("button", { name: "Reveal exact count and witnesses" })).toHaveFocus();
    expect(prediction("compositions")).toBeEnabled();
    expect(prediction("compositions")).toHaveValue("43");
  });
  it.each(CONSTRAINED_COUNTING_MODES)("associates unique labels and descriptions in %s", (initialMode) => {
    const { container } = render(<ConstrainedCountingLab initialMode={initialMode} />);
    reveal();
    const ids = Array.from(container.querySelectorAll("[id]")).map((element) => element.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const label of container.querySelectorAll<HTMLLabelElement>("label[for]"))
      expect(document.getElementById(label.htmlFor)).not.toBeNull();
    for (const element of container.querySelectorAll("[aria-describedby]"))
      for (const id of element.getAttribute("aria-describedby")!.split(" "))
        expect(document.getElementById(id)).not.toBeNull();
    for (const button of screen.getAllByRole("button")) expect(button).toHaveAttribute("type", "button");
  });
  it("performs no network, storage or cookie writes through all experiments", () => {
    const fetch = vi.spyOn(globalThis, "fetch"),
      get = vi.spyOn(Storage.prototype, "getItem"),
      set = vi.spyOn(Storage.prototype, "setItem"),
      cookie = vi.spyOn(document, "cookie", "set");
    render(<ConstrainedCountingLab />);
    reveal();
    edit("Your counting explanation", "Visit-local reasoning only.");
    mode("incidences");
    reveal();
    mode("pigeonhole");
    reveal();
    fireEvent.click(screen.getByRole("button", { name: "Reset current experiment" }));
    expect(fetch).not.toHaveBeenCalled();
    expect(get).not.toHaveBeenCalled();
    expect(set).not.toHaveBeenCalled();
    expect(cookie).not.toHaveBeenCalled();
  });
  it.each(CONSTRAINED_COUNTING_MODES)(
    "hydrates %s with real reveal/error/edit handlers",
    async (initialMode) => {
      const element = <ConstrainedCountingLab initialMode={initialMode} />;
      const container = document.createElement("div"),
        errors: unknown[] = [];
      const consoleError = vi.spyOn(console, "error").mockImplementation(() => {}),
        fetch = vi.spyOn(globalThis, "fetch"),
        storage = vi.spyOn(Storage.prototype, "setItem");
      container.innerHTML = renderToString(element);
      document.body.appendChild(container);
      let root: ReturnType<typeof hydrateRoot> | undefined;
      try {
        await act(async () => {
          root = hydrateRoot(container, element, { onRecoverableError: (error) => errors.push(error) });
        });
        expect(within(container).getByLabelText("Counting experiment")).toHaveValue(initialMode);
        fireEvent.click(within(container).getByRole("button", { name: "Reveal exact count and witnesses" }));
        expect(within(container).getByRole("heading", { name: "Exact counting analysis" })).toBeVisible();
        const field =
          initialMode === "compositions"
            ? "Units to allocate (0–120)"
            : initialMode === "incidences"
              ? "Universe size n (0–60)"
              : "Inspect total N (0–800)";
        fireEvent.change(within(container).getByLabelText(field), { target: { value: "1/" } });
        expect(
          within(container).queryByRole("heading", { name: "Exact counting analysis" }),
        ).not.toBeInTheDocument();
        fireEvent.click(within(container).getByRole("button", { name: "Reveal exact count and witnesses" }));
        expect(within(container).getByRole("alert")).toHaveTextContent("Use a complete nonnegative integer");
        expect(within(container).getByLabelText(field)).toHaveValue("1/");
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
