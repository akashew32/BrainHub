import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ProbabilityLab } from "@/components/roadmaps/probability-lab";
import ConditioningLabPage, { metadata } from "@/app/roadmaps/explore/probability/conditioning/page";
import { PROBABILITY_PRESETS, evaluateFiniteProbability } from "@/lib/probability-lab";

const reveal = () => fireEvent.click(screen.getByRole("button", { name: "Reveal probabilities" }));
const choose = (value: string) =>
  fireEvent.change(screen.getByRole("combobox", { name: "Experiment preset" }), { target: { value } });
const editWeight = (name: string, value: string) =>
  fireEvent.change(screen.getByRole("textbox", { name: `Weight for ${name}` }), { target: { value } });

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Local lab must not fetch")));
  vi.spyOn(Storage.prototype, "setItem");
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("weighted event exploration", () => {
  it("reveals an exact independent model after a prediction without moving focus or writing owned data", () => {
    render(<ProbabilityLab />);
    const prediction = screen.getByRole("textbox", {
      name: "Predict P(A | B) (optional)",
    });
    prediction.focus();
    fireEvent.change(prediction, { target: { value: "1/3" } });
    reveal();
    expect(prediction).toHaveFocus();
    expect(screen.getByRole("heading", { name: "A and B are independent" })).toBeVisible();
    expect(screen.getByText("Your prediction matches the exact conditional probability.")).toBeVisible();
    expect(screen.getByRole("status")).toHaveTextContent("P(A given B): 1/3. Events are independent.");
    expect(
      screen.getByRole("img", {
        name: "A ∩ B: 1/12; A only: 1/4; B only: 1/6; Neither A nor B: 1/2",
      }),
    ).toBeVisible();
    expect(fetch).not.toHaveBeenCalled();
    expect(Storage.prototype.setItem).not.toHaveBeenCalled();
  });
  it("keeps partial and invalid weights editable while preventing stale results", () => {
    render(<ProbabilityLab />);
    reveal();
    editWeight("Both", "1/");
    expect(screen.queryByRole("heading", { name: "Finite probability result" })).not.toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Weight for Both" })).toHaveValue("1/");
    expect(screen.getByRole("textbox", { name: "Weight for Both" })).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("button", { name: "Reveal probabilities" })).toBeDisabled();
    editWeight("Both", "");
    expect(screen.getByRole("textbox", { name: "Weight for Both" })).toHaveValue("");
    editWeight("Both", "2/2");
    expect(screen.getByRole("button", { name: "Reveal probabilities" })).toBeEnabled();
    reveal();
    expect(screen.getByRole("heading", { name: "A and B are independent" })).toBeVisible();
  });
  it("distinguishes undefined conditioning from the valid zero conditional of disjoint positive events", () => {
    render(<ProbabilityLab initialPresetId="zero-evidence" />);
    reveal();
    expect(screen.getByText(/P\(B\) = 0, so conditioning on B is undefined/)).toBeVisible();
    expect(screen.getByText(/This is not a numerical probability of zero/)).toBeVisible();
    expect(
      screen.queryByRole("list", {
        name: "Distribution after conditioning on B",
      }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "A and B are independent" })).toBeVisible();
    fireEvent.change(screen.getByRole("textbox", { name: "Predict P(A | B) (optional)" }), {
      target: { value: "0" },
    });
    expect(screen.getByRole("button", { name: "Reveal probabilities" })).toBeDisabled();
    expect(screen.getByText(/Clear the numerical prediction/)).toBeVisible();
    choose("disjoint");
    reveal();
    expect(screen.getByRole("heading", { name: "A and B are dependent" })).toBeVisible();
    expect(screen.queryByText(/This is not a numerical probability of zero/)).not.toBeInTheDocument();
    expect(
      screen.getByRole("list", {
        name: "Distribution after conditioning on B",
      }),
    ).toBeVisible();
    expect(screen.getByRole("status")).toHaveTextContent("P(A given B): 0.");
  });
  it("shows the rare-event reversal and keeps a local explanation through edits", () => {
    render(<ProbabilityLab initialPresetId="rare-evidence" />);
    reveal();
    expect(screen.getByText(/9\/10 × 1\/100 \/ 27\/250 = 1\/12/)).toBeVisible();
    const distribution = screen.getByRole("list", {
      name: "Distribution after conditioning on B",
    });
    expect(distribution).toHaveTextContent("Defective and flagged: 1/12 after conditioning · also in A.");
    expect(distribution).toHaveTextContent("Sound and flagged: 11/12 after conditioning · outside A.");
    fireEvent.change(screen.getByRole("textbox", { name: "Explain the denominator change" }), {
      target: {
        value: "The flag retains 108 weighted items; only 9 are defective.",
      },
    });
    editWeight("Defective and flagged", "18");
    reveal();
    expect(screen.getByRole("textbox", { name: "Explain the denominator change" })).toHaveValue(
      "The flag retains 108 weighted items; only 9 are defective.",
    );
    expect(fetch).not.toHaveBeenCalled();
    expect(Storage.prototype.setItem).not.toHaveBeenCalled();
  });
  it("updates event membership, adds/removes atoms and respects bounded outcome controls", () => {
    render(<ProbabilityLab />);
    reveal();
    fireEvent.click(screen.getByRole("checkbox", { name: "Both belongs to A" }));
    expect(screen.queryByRole("heading", { name: "Finite probability result" })).not.toBeInTheDocument();
    reveal();
    expect(screen.getByRole("heading", { name: "A and B are dependent" })).toBeVisible();
    for (let i = 4; i < 12; i += 1)
      fireEvent.click(screen.getByRole("button", { name: `Add outcome (${i}/12)` }));
    expect(screen.getByRole("button", { name: "Add outcome (12/12)" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Remove New outcome 8" }));
    expect(screen.getByRole("button", { name: "Add outcome (11/12)" })).toBeEnabled();
    fireEvent.click(screen.getByRole("button", { name: "Reset experiment" }));
    expect(screen.getByRole("combobox", { name: "Experiment preset" })).toHaveValue("independent");
    expect(screen.getByRole("button", { name: "Add outcome (4/12)" })).toBeEnabled();
  });
  it("rejects all-zero mass, duplicate names and out-of-range predictions without coercion", () => {
    render(<ProbabilityLab />);
    for (const name of ["Both", "A only", "B only", "Neither"]) editWeight(name, "0");
    expect(screen.getByRole("alert")).toHaveTextContent("Total weight must be positive");
    expect(screen.getByRole("button", { name: "Reveal probabilities" })).toBeDisabled();
    editWeight("Both", "1");
    const names = screen.getAllByRole("textbox", { name: "Outcome name" });
    fireEvent.change(names[0]!, { target: { value: "A only" } });
    expect(names[0]).toHaveAttribute("aria-invalid", "true");
    const description = names[0]!.getAttribute("aria-describedby");
    expect(document.getElementById(description!)!).toHaveTextContent("Choose a name that differs");
    expect(screen.getByRole("alert")).toHaveTextContent("distinct nonempty name");
    expect(screen.getByRole("button", { name: "Reveal probabilities" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Reset experiment" }));
    const prediction = screen.getByRole("textbox", {
      name: "Predict P(A | B) (optional)",
    });
    fireEvent.change(prediction, { target: { value: "1.01" } });
    expect(prediction).toHaveValue("1.01");
    expect(prediction).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("button", { name: "Reveal probabilities" })).toBeDisabled();
  });
  it("keeps one outcome and permits certain-event normalization", () => {
    render(<ProbabilityLab />);
    for (const name of ["A only", "B only", "Neither"])
      fireEvent.click(screen.getByRole("button", { name: `Remove ${name}` }));
    expect(screen.getByRole("button", { name: "Remove Both" })).toBeDisabled();
    reveal();
    expect(screen.getByRole("status")).toHaveTextContent("P(A given B): 1.");
    expect(screen.getByRole("heading", { name: "A and B are independent" })).toBeVisible();
  });
  it.each(PROBABILITY_PRESETS)("keeps the $id diagram and exact region table consistent", (preset) => {
    const model = evaluateFiniteProbability(preset.atoms);
    if (!model.ok) throw new Error(model.error);
    render(<ProbabilityLab initialPresetId={preset.id} />);
    reveal();
    const table = screen.getByRole("table", {
      name: "Exact probability by disjoint region",
    });
    const rows = within(table).getAllByRole("row").slice(1);
    expect(rows).toHaveLength(4);
    rows.forEach((row, index) => {
      const region = model.regions[index]!;
      expect(within(row).getByRole("rowheader")).toHaveTextContent(region.label);
      expect(
        within(row)
          .getAllByRole("cell")
          .map((cell) => cell.textContent),
      ).toEqual([region.weight.exact, region.probability.exact]);
    });
    expect(screen.getByRole("img")).toHaveAttribute(
      "aria-label",
      model.regions.map((region) => `${region.label}: ${region.probability.exact}`).join("; "),
    );
  });
  it.each(PROBABILITY_PRESETS)(
    "hydrates $id after an HTML parse without recovery or network work",
    async (preset) => {
      const element = <ProbabilityLab initialPresetId={preset.id} />;
      const errors: unknown[] = [];
      const consoleErrors = vi.spyOn(console, "error").mockImplementation(() => {});
      const container = document.createElement("div");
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
        fireEvent.click(
          within(container).getByRole("button", {
            name: "Reveal probabilities",
          }),
        );
        expect(
          within(container).getByRole("heading", {
            name: "Finite probability result",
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

describe("conditioning lab route draft", () => {
  it("selects the linked Bayes experiment and states its local scope", async () => {
    render(
      await ConditioningLabPage({
        searchParams: Promise.resolve({ lesson: "bayes-theorem-and-odds" }),
      }),
    );
    expect(metadata.title).toBe("Conditioning Lab — BrainHub");
    expect(screen.getByRole("heading", { level: 1, name: "Conditioning Lab" })).toBeVisible();
    expect(screen.getByRole("combobox", { name: "Experiment preset" })).toHaveValue("rare-evidence");
    expect(screen.getByRole("link", { name: "Probability spaces and conditioning" })).toHaveAttribute(
      "href",
      "/roadmaps/probability#stage-2",
    );
    expect(screen.getByText(/does not save a score/)).toBeVisible();
    expect(fetch).not.toHaveBeenCalled();
  });
});
