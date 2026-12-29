import { act } from "react";
import { hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RelationsLab } from "@/components/roadmaps/relations-lab";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
const revealRelation = () =>
  fireEvent.click(screen.getByRole("button", { name: "Reveal properties and witnesses" }));
const preset = (value: string) =>
  fireEvent.change(screen.getByLabelText("Relation example"), {
    target: { value },
  });
const functionPanel = () => screen.getByRole("region", { name: "Finite maps and their fibers" });
const mapReveal = () => fireEvent.click(screen.getByRole("button", { name: "Reveal map and fibers" }));
describe("finite relation learning interactions", () => {
  it("starts with an editable, unrevealed relation and accurate Cartesian-product counts", () => {
    render(<RelationsLab />);
    expect(screen.queryByRole("heading", { name: "Relation analysis" })).not.toBeInTheDocument();
    expect(screen.getByText(/16 possible pairs and 65536 possible relations/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Pair (1, 2)" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Pair (1, 1)" })).toHaveAttribute("aria-pressed", "false");
  });
  it("reveals concrete counterexamples and snapshots optional predictions", () => {
    render(<RelationsLab />);
    fireEvent.change(screen.getByLabelText("Predict transitive"), {
      target: { value: "no" },
    });
    revealRelation();
    expect(screen.getByText("Transitive: fails")).toBeInTheDocument();
    expect(screen.getByText("(1, 2) and (2, 3) are included, but (1, 3) is missing.")).toBeInTheDocument();
    expect(screen.getByText("Your prediction agrees.")).toBeInTheDocument();
    expect(screen.getByLabelText("Predict transitive")).toBeDisabled();
    expect(screen.getByText("The diagonal pair (1, 1) is missing.")).toBeInTheDocument();
  });
  it("invalidates revealed properties and predictions after editing a pair", () => {
    render(<RelationsLab />);
    fireEvent.change(screen.getByLabelText("Predict symmetric"), {
      target: { value: "yes" },
    });
    revealRelation();
    fireEvent.click(screen.getByRole("button", { name: "Pair (2, 1)" }));
    expect(screen.queryByRole("heading", { name: "Relation analysis" })).not.toBeInTheDocument();
    expect(screen.getByLabelText("Predict symmetric")).toHaveValue("");
    expect(screen.getByLabelText("Predict symmetric")).toBeEnabled();
  });
  it("shows partition classes only when the relation satisfies all equivalence axioms", () => {
    render(<RelationsLab />);
    revealRelation();
    expect(screen.getByText(/This relation is not an equivalence relation/)).toBeInTheDocument();
    preset("1");
    revealRelation();
    expect(screen.getByText("{1, 3} | {2, 4}")).toBeInTheDocument();
    expect(screen.getByText(/Distinct elements 1 and 3 relate both ways/)).toBeInTheDocument();
    expect(screen.queryByRole("img", { name: /Hasse diagram/ })).not.toBeInTheDocument();
  });
  it("draws a diamond Hasse diagram with accessible text and only cover pairs", () => {
    render(<RelationsLab />);
    preset("2");
    revealRelation();
    expect(screen.getByRole("img", { name: /Hasse diagram/ })).toBeInTheDocument();
    const caption = screen.getByText(/Cover pairs \(lower, upper\):/);
    expect(caption).toHaveTextContent("(1, 2), (1, 3), (2, 4), (3, 4)");
    expect(caption).not.toHaveTextContent("(1, 4)");
    expect(caption).toHaveTextContent("{1} → {2, 3} → {4}");
  });
  it("reveals positive-length closure witnesses without automatically adding diagonal pairs", () => {
    render(<RelationsLab />);
    revealRelation();
    fireEvent.click(screen.getByRole("button", { name: "Reveal closure additions" }));
    expect(screen.getByText("3 new pairs required by this closure.")).toBeInTheDocument();
    const witnesses = screen.getByRole("list", { name: "Closure witnesses" });
    expect(witnesses).toHaveTextContent("(1, 4) — positive-length path 1 → 2 → 3 → 4");
    expect(witnesses).not.toHaveTextContent("(1, 1)");
  });
  it("distinguishes returning cycles from zero-length paths at an isolated point", () => {
    render(<RelationsLab />);
    preset("3");
    revealRelation();
    fireEvent.click(screen.getByRole("button", { name: "Reveal closure additions" }));
    expect(screen.getByRole("list", { name: "Closure witnesses" })).toHaveTextContent(
      "(1, 1) — positive-length path 1 → 2 → 1",
    );
    expect(screen.getByRole("list", { name: "Closure witnesses" })).not.toHaveTextContent("(3, 3)");
    fireEvent.change(screen.getByLabelText("Closure operation"), {
      target: { value: "reflexive-transitive" },
    });
    expect(screen.queryByRole("list", { name: "Closure witnesses" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Reveal closure additions" }));
    expect(screen.getByRole("list", { name: "Closure witnesses" })).toHaveTextContent(
      "(3, 3) — zero-length path at 3",
    );
  });
  it("applies a closure as a fresh experiment without retaining a stale prediction", () => {
    render(<RelationsLab />);
    fireEvent.change(screen.getByLabelText("Predict transitive"), {
      target: { value: "no" },
    });
    revealRelation();
    fireEvent.click(screen.getByRole("button", { name: "Reveal closure additions" }));
    fireEvent.click(
      screen.getByRole("button", {
        name: "Use this closure as a new experiment",
      }),
    );
    expect(screen.getByRole("button", { name: "Pair (1, 3)" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByLabelText("Predict transitive")).toHaveValue("");
    expect(screen.queryByRole("heading", { name: "Relation analysis" })).not.toBeInTheDocument();
    revealRelation();
    expect(screen.getByText("Transitive: holds")).toBeInTheDocument();
  });
  it("keeps the current relation when Custom relation is selected", () => {
    render(<RelationsLab />);
    preset("1");
    preset("");
    expect(screen.getByRole("button", { name: "Pair (1, 3)" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Pair (1, 2)" })).toHaveAttribute("aria-pressed", "false");
  });
  it("retains the old subrelation when increasing size and makes new pairs absent", () => {
    render(<RelationsLab />);
    revealRelation();
    fireEvent.change(screen.getByLabelText("Universe size"), {
      target: { value: "6" },
    });
    expect(screen.getByRole("button", { name: "Pair (1, 2)" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Pair (6, 6)" })).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByText(/36 possible pairs and 68719476736 possible relations/)).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Relation analysis" })).not.toBeInTheDocument();
  });
  it("offers exact reverse, complement and clear operations with honest empty-relation properties", () => {
    render(<RelationsLab />);
    fireEvent.click(screen.getByRole("button", { name: "Reverse every pair" }));
    expect(screen.getByRole("button", { name: "Pair (2, 1)" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "Complement in U × U" }));
    expect(screen.getByRole("button", { name: "Pair (2, 1)" })).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(screen.getByRole("button", { name: "Clear all pairs" }));
    revealRelation();
    expect(screen.getByText("Reflexive: fails")).toBeInTheDocument();
    for (const property of ["Symmetric", "Antisymmetric", "Transitive"])
      expect(screen.getByText(`${property}: holds`)).toBeInTheDocument();
  });
  it("recognizes a function represented by a relation and explains its fibers", () => {
    render(<RelationsLab />);
    preset("5");
    revealRelation();
    expect(screen.getByText(/Every row contains exactly one included pair/)).toBeInTheDocument();
    expect(screen.getByText("Fiber over 1: {4}")).toBeInTheDocument();
    expect(
      screen.getByText(/Injective: yes. Surjective onto the selected codomain: yes. Bijective: yes./),
    ).toBeInTheDocument();
  });
  it("preserves visit-only reflection notes while starting new experiments", () => {
    render(<RelationsLab />);
    fireEvent.change(screen.getByLabelText(/Explain one witness/), {
      target: {
        value: "A two-cycle forces diagonal pairs under transitivity.",
      },
    });
    preset("3");
    fireEvent.change(screen.getByLabelText("Domain size"), {
      target: { value: "4" },
    });
    expect(screen.getByLabelText(/Explain one witness/)).toHaveValue(
      "A two-cycle forces diagonal pairs under transitivity.",
    );
  });
});

describe("finite map assignment interactions", () => {
  it("reveals a collision, missing output and every fiber with the selected codomain", () => {
    render(<RelationsLab />);
    mapReveal();
    const panel = functionPanel();
    expect(within(panel).getByText(/Collision: inputs 1 and 2 both map to 1/)).toBeInTheDocument();
    expect(within(panel).getByText(/Missing codomain value: 2/)).toBeInTheDocument();
    expect(within(panel).getByText("Fiber over 3: {}")).toBeInTheDocument();
  });
  it("handles an injective-only map and locks its prediction for the reveal", () => {
    render(<RelationsLab />);
    const panel = functionPanel();
    fireEvent.change(within(panel).getByLabelText("f(2)"), {
      target: { value: "2" },
    });
    fireEvent.change(within(panel).getByLabelText("Predict this map (optional)"), {
      target: { value: "injective" },
    });
    mapReveal();
    expect(
      within(panel).getByText(/Injective: yes. Surjective onto the selected codomain: no. Bijective: no./),
    ).toBeInTheDocument();
    expect(within(panel).getByText(/Your prediction agrees/)).toBeInTheDocument();
    expect(within(panel).getByLabelText("Predict this map (optional)")).toBeDisabled();
  });
  it("handles a surjective-only map with unequal sizes", () => {
    render(<RelationsLab />);
    const panel = functionPanel();
    fireEvent.change(within(panel).getByLabelText("Domain size"), {
      target: { value: "3" },
    });
    fireEvent.change(within(panel).getByLabelText("Codomain size"), {
      target: { value: "2" },
    });
    fireEvent.change(within(panel).getByLabelText("f(2)"), {
      target: { value: "2" },
    });
    mapReveal();
    expect(
      within(panel).getByText(/Injective: no. Surjective onto the selected codomain: yes. Bijective: no./),
    ).toBeInTheDocument();
    expect(within(panel).getByText("Fiber over 1: {1, 3}")).toBeInTheDocument();
  });
  it("handles bijections and clears results and predictions on assignment changes", () => {
    render(<RelationsLab />);
    const panel = functionPanel();
    fireEvent.change(within(panel).getByLabelText("Codomain size"), {
      target: { value: "2" },
    });
    fireEvent.change(within(panel).getByLabelText("f(2)"), {
      target: { value: "2" },
    });
    mapReveal();
    expect(within(panel).getByText(/Bijective: yes./)).toBeInTheDocument();
    fireEvent.change(within(panel).getByLabelText("f(2)"), {
      target: { value: "1" },
    });
    expect(within(panel).queryByRole("heading", { name: "Map analysis" })).not.toBeInTheDocument();
    expect(within(panel).getByLabelText("Predict this map (optional)")).toHaveValue("");
  });
  it("keeps assignments valid when codomain shrinks or domain grows", () => {
    render(<RelationsLab />);
    const panel = functionPanel();
    fireEvent.change(within(panel).getByLabelText("f(1)"), {
      target: { value: "3" },
    });
    fireEvent.change(within(panel).getByLabelText("Codomain size"), {
      target: { value: "2" },
    });
    expect(within(panel).getByLabelText("f(1)")).toHaveValue("2");
    fireEvent.change(within(panel).getByLabelText("Domain size"), {
      target: { value: "6" },
    });
    expect(within(panel).getByLabelText("f(6)")).toHaveValue("1");
    mapReveal();
    expect(within(panel).getByRole("heading", { name: "Map analysis" })).toBeInTheDocument();
  });
});

describe("production boundaries", () => {
  it.each([undefined, "injective-surjective-and-bijective-maps"])(
    "hydrates and interacts with the %s entry without warnings",
    async (initialTopic) => {
      const error = vi.spyOn(console, "error").mockImplementation(() => {}),
        container = document.createElement("div");
      const element = <RelationsLab initialTopic={initialTopic} />;
      const recoverable = vi.fn();
      const network = vi.spyOn(globalThis, "fetch");
      const storage = vi.spyOn(Storage.prototype, "setItem");
      container.innerHTML = renderToString(element);
      document.body.append(container);
      let root: Root | undefined;
      try {
        await act(async () => {
          root = hydrateRoot(container, element, { onRecoverableError: recoverable });
        });
        expect(error).not.toHaveBeenCalled();
        expect(within(container).getAllByRole("heading", { level: 2 })[0]).toHaveTextContent(
          initialTopic ? "Finite maps and their fibers" : "Build a finite relation",
        );
        const map = within(container).getByRole("region", { name: "Finite maps and their fibers" });
        fireEvent.change(within(map).getByLabelText("Codomain size"), { target: { value: "2" } });
        fireEvent.change(within(map).getByLabelText("f(2)"), { target: { value: "2" } });
        fireEvent.change(within(map).getByLabelText("Predict this map (optional)"), {
          target: { value: "both" },
        });
        fireEvent.click(within(map).getByRole("button", { name: "Reveal map and fibers" }));
        expect(within(map).getByRole("heading", { name: "Map analysis" })).toBeVisible();
        expect(within(map).getByRole("status")).toHaveTextContent("Your prediction agrees");
        fireEvent.change(within(map).getByLabelText("f(2)"), { target: { value: "1" } });
        expect(within(map).queryByRole("heading", { name: "Map analysis" })).not.toBeInTheDocument();
        expect(within(map).getByLabelText("Predict this map (optional)")).toHaveValue("");
        fireEvent.click(within(container).getByRole("button", { name: "Reveal properties and witnesses" }));
        expect(within(container).getByRole("heading", { name: "Relation analysis" })).toBeVisible();
        expect(within(container).getByLabelText("Relation example")).toHaveValue(initialTopic ? "5" : "0");
        expect(recoverable).not.toHaveBeenCalled();
        expect(error).not.toHaveBeenCalled();
        expect(network).not.toHaveBeenCalled();
        expect(storage).not.toHaveBeenCalled();
      } finally {
        await act(async () => root?.unmount());
        container.remove();
      }
    },
  );
  it("makes no network, storage, cookie or learning-credit writes during all main actions", () => {
    const network = vi.spyOn(globalThis, "fetch"),
      xhr = vi.spyOn(XMLHttpRequest.prototype, "send"),
      storage = vi.spyOn(Storage.prototype, "setItem"),
      remove = vi.spyOn(Storage.prototype, "removeItem"),
      clear = vi.spyOn(Storage.prototype, "clear"),
      cookies = vi.spyOn(document, "cookie", "set");
    render(<RelationsLab />);
    revealRelation();
    fireEvent.click(screen.getByRole("button", { name: "Reveal closure additions" }));
    fireEvent.click(
      screen.getByRole("button", {
        name: "Use this closure as a new experiment",
      }),
    );
    preset("2");
    revealRelation();
    mapReveal();
    fireEvent.change(screen.getByLabelText(/Explain one witness/), {
      target: { value: "Visit-only notes." },
    });
    for (const spy of [network, xhr, storage, remove, clear, cookies]) expect(spy).not.toHaveBeenCalled();
  });
});
