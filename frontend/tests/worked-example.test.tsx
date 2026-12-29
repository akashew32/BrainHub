import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import { WorkedExample } from "@/components/roadmaps/worked-example";

const example = {
  prompt: "Find the exact root of $2x=1$.",
  steps: ["Divide both sides by $2$.", "Keep the answer as an exact fraction."],
  result: "Therefore $x=1/2$.",
};
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
it("allows retrying after a partial reveal without exposing remaining reasoning or the result", () => {
  render(<WorkedExample example={example} index={0} />);
  fireEvent.click(screen.getByRole("button", { name: "Reveal first step" }));
  fireEvent.click(screen.getByRole("button", { name: "Hide revealed steps" }));
  expect(screen.queryByText(/Keep the answer/)).not.toBeInTheDocument();
  expect(screen.queryByRole("group", { name: "Worked result for example 1" })).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Reveal first step" })).toHaveFocus();
  expect(screen.getByRole("status")).toHaveTextContent("0 of 2");
});
it("initially offers the public prompt without revealing its explanation or result", () => {
  render(<WorkedExample example={example} index={0} />);
  expect(screen.getByText(/Find the exact root/)).toBeVisible();
  expect(screen.queryByText(/Divide both sides/)).not.toBeInTheDocument();
  expect(screen.queryByLabelText("Worked result for example 1")).not.toBeInTheDocument();
  expect(screen.getByRole("status")).toHaveTextContent("0 of 2 reasoning steps revealed");
});
it("reveals each step before the separately requested result and can reset", () => {
  render(<WorkedExample example={example} index={0} />);
  fireEvent.click(screen.getByRole("button", { name: "Reveal first step" }));
  expect(screen.getByText(/Divide both sides/)).toBeVisible();
  expect(screen.queryByText(/Keep the answer/)).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Reveal next step" }));
  expect(screen.getByText(/Keep the answer/)).toBeVisible();
  expect(screen.queryByLabelText("Worked result for example 1")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Reveal result" }));
  expect(screen.getByLabelText("Worked result for example 1")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Hide solution and try again" }));
  expect(screen.getByRole("status")).toHaveTextContent("0 of 2");
  expect(screen.queryByText(/Divide both sides/)).not.toBeInTheDocument();
});
it("offers the complete explanation directly and retains keyboard focus on a live control", () => {
  render(<WorkedExample example={example} index={0} />);
  fireEvent.click(screen.getByRole("button", { name: "Show full worked solution" }));
  expect(screen.getByRole("button", { name: "Hide solution and try again" })).toHaveFocus();
  expect(screen.getByRole("button", { name: "Show full worked solution" })).toBeDisabled();
  expect(screen.getByLabelText("Worked result for example 1")).toBeVisible();
});
it("keeps two examples independent with unique announced and controlled regions", () => {
  const { container } = render(
    <>
      <WorkedExample example={example} index={0} />
      <WorkedExample example={example} index={1} />
    </>,
  );
  const sections = screen.getAllByRole("region");
  fireEvent.click(within(sections[0]).getByRole("button", { name: "Reveal first step" }));
  expect(within(sections[1]).getByRole("status")).toHaveTextContent("0 of 2");
  const ids = Array.from(container.querySelectorAll("[id]")).map((n) => n.id);
  expect(new Set(ids).size).toBe(ids.length);
  for (const button of container.querySelectorAll("[aria-controls]"))
    expect(document.getElementById(button.getAttribute("aria-controls")!)).not.toBeNull();
});
it("does not carry revealed steps into a changed teaching example", () => {
  const view = render(<WorkedExample example={example} index={0} />);
  fireEvent.click(screen.getByRole("button", { name: "Show full worked solution" }));
  view.rerender(
    <WorkedExample example={{ ...example, result: "A revised public explanation." }} index={0} />,
  );
  expect(screen.getByRole("status")).toHaveTextContent("0 of 2");
  expect(screen.queryByText(/A revised public explanation/)).not.toBeInTheDocument();
});
it("handles a public example with no intermediate steps without inventing one", () => {
  render(<WorkedExample example={{ ...example, steps: [] }} index={0} />);
  fireEvent.click(screen.getByRole("button", { name: "Reveal result" }));
  expect(screen.getByRole("status")).toHaveTextContent("0 of 0");
  expect(screen.getByLabelText("Worked result for example 1")).toBeVisible();
});
it("hydrates semantic mathematics and exercises its real disclosure handlers without writes", async () => {
  const fetchSpy = vi.spyOn(globalThis, "fetch");
  const storage = vi.spyOn(Storage.prototype, "setItem");
  const errors: unknown[] = [];
  const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
  const element = <WorkedExample example={example} index={0} />;
  const container = document.createElement("div");
  container.innerHTML = renderToString(element);
  document.body.appendChild(container);
  let root: ReturnType<typeof hydrateRoot> | undefined;
  try {
    await act(async () => {
      root = hydrateRoot(container, element, { onRecoverableError: (error) => errors.push(error) });
    });
    fireEvent.click(within(container).getByRole("button", { name: "Show full worked solution" }));
    expect(within(container).getByLabelText("Worked result for example 1")).toBeVisible();
    expect(errors).toEqual([]);
    expect(consoleError).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(storage).not.toHaveBeenCalled();
  } finally {
    await act(async () => root?.unmount());
    container.remove();
  }
});
