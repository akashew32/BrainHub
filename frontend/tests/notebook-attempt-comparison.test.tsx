import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NotebookAttemptComparison } from "@/components/roadmaps/notebook-attempt-comparison";
import { comparisonAttempt, comparisonProof } from "./fixtures/notebook-attempts";

const first = comparisonAttempt;
const second = () =>
  comparisonAttempt({
    attempt_id: 10,
    created_at: "2026-11-11T09:00:00Z",
    correct: true,
    hints_used: 2,
    assistance: "assisted",
    submitted_answer: "1/2",
    solution: "Earlier saved feedback: a different method.",
  });
const choose = (label: string, value: string) =>
  fireEvent.change(screen.getByRole("combobox", { name: label }), { target: { value } });
function compare() {
  choose("Snapshot A", "20");
  choose("Snapshot B", "10");
}
function view(attempts = [first(), second()]) {
  return render(
    <NotebookAttemptComparison roadmapSlug="calculus" questionId="owned-question" attempts={attempts} />,
  );
}
beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Comparison must remain read-only")));
  for (const method of ["getItem", "setItem", "removeItem", "clear"] as const)
    vi.spyOn(Storage.prototype, method);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("deliberate comparison of two loaded snapshots", () => {
  it("starts without invented selections and uses labelled native controls with no writes", () => {
    view();
    expect(screen.getByRole("region", { name: "Compare your completed attempts" })).toBeVisible();
    for (const label of ["Snapshot A", "Snapshot B"]) {
      const select = screen.getByRole("combobox", { name: label });
      expect(select.tagName).toBe("SELECT");
      expect(select).toHaveValue("");
      expect(document.getElementById(select.getAttribute("aria-describedby")!)).toHaveTextContent(
        "Choose two loaded attempts for this question",
      );
    }
    expect(screen.queryByRole("article")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Swap snapshots" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Clear comparison" })).toBeDisabled();
    expect(screen.getByRole("status")).toHaveTextContent("Choose two loaded attempts to compare");
    compare();
    fireEvent.click(screen.getByRole("button", { name: "Swap snapshots" }));
    fireEvent.click(screen.getByRole("button", { name: "Clear comparison" }));
    expect(fetch).not.toHaveBeenCalled();
    for (const method of ["getItem", "setItem", "removeItem", "clear"] as const)
      expect(Storage.prototype[method]).not.toHaveBeenCalled();
  });
  it("shows each frozen prompt, raw answer, expected value, exact saved feedback, assistance and outcome separately", () => {
    view([first(), second()]);
    const selector = screen.getByRole("combobox", { name: "Snapshot B" });
    selector.focus();
    compare();
    expect(selector).toHaveFocus();
    const a = screen.getByRole("article", { name: "Snapshot A, attempt 20" }),
      b = screen.getByRole("article", { name: "Snapshot B, attempt 10" });
    expect(within(a).getByText("2026-11-12 10:30:00 UTC")).toBeVisible();
    expect(within(b).getByText("2026-11-11 09:00:00 UTC")).toBeVisible();
    expect(within(a).getByText("Incorrect")).toBeVisible();
    expect(within(b).getByText("Correct")).toBeVisible();
    expect(within(a).getByText("Independent work recorded · 0 hints recorded")).toBeVisible();
    expect(within(b).getByText("Hint-assisted work recorded · 2 hints recorded")).toBeVisible();
    expect(a.querySelector("code")!.textContent).toBe(" 2\n");
    expect(b.querySelector("code")!.textContent).toBe("1/2");
    expect(within(a).getByText("Saved explanation: divide both sides by two.")).toBeVisible();
    expect(within(b).getByText("Earlier saved feedback: a different method.")).toBeVisible();
    expect(
      screen.getByText(/Hint-assisted or untracked work is not treated as evidence of improvement/),
    ).toBeVisible();
    expect(
      screen.getByText(/does not regrade answers, save changes, award credit or alter exam readiness/),
    ).toBeVisible();
    expect(screen.getByRole("status")).toHaveAttribute("aria-live", "polite");
  });
  it("flags changed prompt conditions and changed saved key representations without guessing mathematical equivalence", () => {
    view([first(), comparisonAttempt({ ...second(), prompt: "Solve $4c=2$.", expected_answer: 0.5 })]);
    compare();
    expect(
      screen.getByText(/Saved prompts differ. Wording, formatting or conditions may have changed/),
    ).toBeVisible();
    expect(
      screen.getByText(
        /Saved expected answers differ in value or representation. Mathematical equivalence is not inferred/,
      ),
    ).toBeVisible();
    expect(screen.getByRole("status")).toHaveTextContent(
      "Their saved prompts differ. Their saved expected answers differ.",
    );
    expect(
      within(screen.getByRole("article", { name: "Snapshot A, attempt 20" })).getByText(
        "Expected answer saved in this attempt",
      ).parentElement,
    ).toHaveTextContent("1/2");
    expect(
      within(screen.getByRole("article", { name: "Snapshot B, attempt 10" })).getByText(
        "Expected answer saved in this attempt",
      ).parentElement,
    ).toHaveTextContent("0.5");
  });
  it("shows frozen concept labels and full saved timestamp precision instead of replacing them with current metadata", () => {
    view([
      first({ created_at: "2026-11-12T10:30:00.123456Z", concept: "Original concept label" }),
      comparisonAttempt({
        ...second(),
        created_at: "2026-11-12T10:30:00.123457Z",
        concept: "Revised concept label",
      }),
    ]);
    compare();
    const a = screen.getByRole("article", { name: "Snapshot A, attempt 20" }),
      b = screen.getByRole("article", { name: "Snapshot B, attempt 10" });
    expect(within(a).getByText("Original concept label")).toBeVisible();
    expect(within(b).getByText("Revised concept label")).toBeVisible();
    expect(within(a).getByText("2026-11-12 10:30:00.123456 UTC")).toHaveAttribute(
      "datetime",
      "2026-11-12T10:30:00.123456Z",
    );
    expect(within(b).getByText("2026-11-12 10:30:00.123457 UTC")).toBeVisible();
    expect(screen.getByText("The saved concept labels differ.")).toBeVisible();
  });
  it("never automatically sorts or replaces chosen snapshots after older rows load", () => {
    const values = [first(), second()];
    const result = view(values);
    compare();
    result.rerender(
      <NotebookAttemptComparison
        roadmapSlug="calculus"
        questionId="owned-question"
        attempts={[comparisonAttempt({ attempt_id: 1, created_at: "2026-01-01T00:00:00Z" }), ...values]}
      />,
    );
    expect(screen.getByRole("combobox", { name: "Snapshot A" })).toHaveValue("20");
    expect(screen.getByRole("combobox", { name: "Snapshot B" })).toHaveValue("10");
    expect(screen.getByRole("article", { name: "Snapshot A, attempt 20" })).toBeVisible();
    expect(screen.queryByRole("article", { name: "Snapshot A, attempt 1" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Swap snapshots" }));
    expect(screen.getByRole("combobox", { name: "Snapshot A" })).toHaveValue("10");
    expect(screen.getByRole("article", { name: "Snapshot B, attempt 20" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Clear comparison" }));
    expect(screen.queryByRole("article")).not.toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Snapshot A" })).toHaveValue("");
  });
  it("retains a missing deliberate identifier visibly instead of selecting another loaded attempt", () => {
    const result = view();
    compare();
    result.rerender(
      <NotebookAttemptComparison
        roadmapSlug="calculus"
        questionId="owned-question"
        attempts={[second(), comparisonAttempt({ attempt_id: 5 })]}
      />,
    );
    expect(screen.getByRole("combobox", { name: "Snapshot A" })).toHaveValue("20");
    expect(screen.getByRole("option", { name: "Selected attempt #20 is not loaded" })).toBeDisabled();
    expect(screen.getByRole("status")).toHaveTextContent("no replacement was selected automatically");
    expect(screen.queryByRole("article")).not.toBeInTheDocument();
  });
  it("resets selections when either subject or question changes, even when attempt IDs are reused", () => {
    const result = view();
    compare();
    result.rerender(
      <NotebookAttemptComparison
        roadmapSlug="probability"
        questionId="owned-question"
        attempts={[first(), second()]}
      />,
    );
    expect(screen.getByRole("combobox", { name: "Snapshot A" })).toHaveValue("");
    expect(screen.queryByRole("article")).not.toBeInTheDocument();
    compare();
    result.rerender(
      <NotebookAttemptComparison
        roadmapSlug="probability"
        questionId="another-question"
        attempts={[first(), second()]}
      />,
    );
    expect(screen.getByRole("combobox", { name: "Snapshot B" })).toHaveValue("");
    expect(screen.queryByRole("article")).not.toBeInTheDocument();
  });
  it("handles zero, one and ambiguous loaded snapshots without inventing a comparison", () => {
    const result = view([]);
    expect(screen.getByText(/0 distinct snapshots are loaded/)).toBeVisible();
    result.rerender(
      <NotebookAttemptComparison
        roadmapSlug="calculus"
        questionId="owned-question"
        attempts={[first()]}
        hasOlder
        historyAnchorId="saved-history"
      />,
    );
    expect(screen.getByText(/1 distinct snapshot is loaded/)).toBeVisible();
    expect(screen.getByRole("link", { name: "Find older attempts below" })).toHaveAttribute(
      "href",
      "#saved-history",
    );
    choose("Snapshot A", "20");
    expect(
      within(screen.getByRole("combobox", { name: "Snapshot B" })).getByRole("option", { name: /#20/ }),
    ).toBeDisabled();
    result.rerender(
      <NotebookAttemptComparison
        roadmapSlug="calculus"
        questionId="owned-question"
        attempts={[first(), first(), second()]}
      />,
    );
    expect(screen.getByText(/Some snapshots cannot be selected uniquely/)).toBeVisible();
    expect(screen.queryByRole("article")).not.toBeInTheDocument();
  });
  it("preserves saved proof orders, rationales and recorded prerequisite feedback without recomputation", () => {
    view([
      first(),
      comparisonAttempt({
        ...second(),
        submitted_answer: [2, 1],
        expected_answer: [1, 2],
        proof_details: comparisonProof(),
      }),
    ]);
    compare();
    const b = screen.getByRole("article", { name: "Snapshot B, attempt 10" });
    fireEvent.click(within(b).getByText("Saved proof feedback for attempt #10"));
    expect(
      within(b).getByText(/Recorded correct prefix: 0 of 2 steps. First divergence: position 1/),
    ).toBeVisible();
    expect(
      within(b).getByText("Saved proof feedback: the premise must come before the conclusion."),
    ).toBeVisible();
    expect(within(b).getByText("Step 2 required step 1 first.")).toBeVisible();
    expect(within(b).getAllByText("Saved premise justification.")).toHaveLength(2);
    expect(screen.getByText(/saved proof feedback differs/)).toBeVisible();
  });
  it("renders raw strings as inert text, keeps empty/null distinct, and never displays a replacement explanation", () => {
    view([
      first({ submitted_answer: "<img src=x onerror=alert(1)>", expected_answer: "" }),
      comparisonAttempt({ ...second(), submitted_answer: null, expected_answer: undefined }),
    ]);
    compare();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(document.querySelector("img")).not.toBeInTheDocument();
    expect(screen.getByText("<img src=x onerror=alert(1)>")).toBeVisible();
    expect(screen.getByText("Empty text answer")).toBeVisible();
    expect(screen.getByText("No answer recorded")).toBeVisible();
    expect(
      screen.getByText("A saved expected answer is unavailable, so no answer-key match is inferred."),
    ).toBeVisible();
  });
  it("hydrates deterministic controls and UTC options without reads or writes", async () => {
    const props = { roadmapSlug: "calculus", questionId: "owned-question", attempts: [first(), second()] };
    const container = document.createElement("div");
    document.body.appendChild(container);
    container.innerHTML = renderToString(<NotebookAttemptComparison {...props} />);
    const recoverable = vi.fn();
    const consoleErrors = vi.spyOn(console, "error").mockImplementation(() => {});
    let root: ReturnType<typeof hydrateRoot>;
    await act(async () => {
      root = hydrateRoot(container, <NotebookAttemptComparison {...props} />, {
        onRecoverableError: recoverable,
      });
    });
    expect(recoverable).not.toHaveBeenCalled();
    expect(
      consoleErrors.mock.calls.some((call) =>
        call.some((value) => /hydration|did not match|server rendered/i.test(String(value))),
      ),
    ).toBe(false);
    expect(within(container).getByRole("combobox", { name: "Snapshot A" })).toHaveValue("");
    expect(new Set(Array.from(container.querySelectorAll("[id]")).map((node) => node.id)).size).toBe(
      container.querySelectorAll("[id]").length,
    );
    fireEvent.change(within(container).getByRole("combobox", { name: "Snapshot A" }), {
      target: { value: "20" },
    });
    fireEvent.change(within(container).getByRole("combobox", { name: "Snapshot B" }), {
      target: { value: "10" },
    });
    expect(within(container).getByRole("article", { name: "Snapshot A, attempt 20" })).toBeVisible();
    expect(within(container).getByRole("article", { name: "Snapshot B, attempt 10" })).toBeVisible();
    expect(fetch).not.toHaveBeenCalled();
    for (const method of ["getItem", "setItem", "removeItem", "clear"] as const)
      expect(Storage.prototype[method]).not.toHaveBeenCalled();
    await act(async () => root!.unmount());
    container.remove();
  });
});
