import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { DistributionsLab } from "@/components/roadmaps/distributions-lab";
const edit = (name: string, value: string) =>
  fireEvent.change(screen.getByRole("textbox", { name }), { target: { value } });
const choose = (name: string, value: string) =>
  fireEvent.change(screen.getByRole("combobox", { name }), { target: { value } });
const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const reveal = () => click("Reveal PMF, CDF and moments");
const heading = () => screen.queryByRole("heading", { name: "The finite random variable X" });
beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("No network in the lab")));
  for (const method of ["getItem", "setItem", "removeItem", "clear"] as const)
    vi.spyOn(Storage.prototype, method);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
it("reveals exact merged records only on request and accepts an equivalent rational prediction", () => {
  render(<DistributionsLab initialPreset="merged" />);
  expect(heading()).not.toBeInTheDocument();
  edit("Predict the exact mean (optional)", ".375");
  reveal();
  expect(heading()).toBeVisible();
  expect(screen.getByText("Your exact mean prediction agrees with this finite model.")).toBeVisible();
  const table = screen.getByRole("table", { name: /The finite random variable X: exact/ });
  expect(within(table).getAllByRole("row")).toHaveLength(3);
  expect(screen.getByText(/lower quantile at u=1\/2/)).toHaveTextContent("1/2");
  edit("Weight for record 1", "2");
  expect(heading()).not.toBeInTheDocument();
  expect(screen.getByRole("textbox", { name: "Predict the exact mean (optional)" })).toHaveValue("");
});
it.each(["", "1/", "1/0", "NaN", "1+1", "10001"])(
  "retains invalid raw values %s with associated errors and no stale result",
  (raw) => {
    render(<DistributionsLab />);
    reveal();
    edit("Value for record 1", raw);
    const input = screen.getByRole("textbox", { name: "Value for record 1" });
    expect(input).toHaveValue(raw);
    expect(input).toHaveAttribute("aria-invalid", "true");
    for (const id of input.getAttribute("aria-describedby")!.split(" "))
      expect(document.getElementById(id)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reveal PMF, CDF and moments" })).toBeDisabled();
    expect(heading()).not.toBeInTheDocument();
  },
);
it("retains invalid quantiles and reset restores the complete finite query", () => {
  render(<DistributionsLab />);
  edit("Lower-quantile level u (0 < u ≤ 1)", "0");
  const input = screen.getByRole("textbox", { name: "Lower-quantile level u (0 < u ≤ 1)" });
  expect(input).toHaveValue("0");
  expect(input).toHaveAttribute("aria-invalid", "true");
  edit("CDF threshold t (X ≤ t)", "1/");
  click("Reset finite experiment");
  expect(input).toHaveValue("1/2");
  expect(screen.getByRole("textbox", { name: "CDF threshold t (X ≤ t)" })).toHaveValue("0");
  reveal();
  expect(heading()).toBeVisible();
  edit("Lower-quantile level u (0 < u ≤ 1)", "1");
  reveal();
  expect(screen.getByText(/lower quantile at u=1 is/)).toHaveTextContent("2");
});
it("keeps all-zero weights separate from individually valid weights", () => {
  render(<DistributionsLab />);
  for (let i = 1; i <= 3; i++) edit(`Weight for record ${i}`, "0");
  expect(screen.getByRole("textbox", { name: "Weight for record 1" })).toHaveAttribute(
    "aria-invalid",
    "false",
  );
  expect(
    screen
      .getAllByRole("status")
      .some((node) => node.textContent?.includes("At least one weight must be positive")),
  ).toBe(true);
  expect(screen.getByRole("button", { name: "Reveal PMF, CDF and moments" })).toBeDisabled();
});
it("preserves hidden affine raw inputs without allowing them to invalidate squaring", () => {
  render(<DistributionsLab initialPreset="squared" />);
  choose("Transformation rule", "affine");
  edit("Scale a", "1/");
  expect(screen.getByRole("button", { name: "Reveal transformed law" })).toBeDisabled();
  choose("Transformation rule", "square");
  click("Reveal transformed law");
  expect(screen.getByRole("heading", { name: "The transformed random variable Y" })).toBeVisible();
  const region = screen.getByRole("region", { name: "The transformed random variable Y" });
  expect(within(within(region).getByText("Mean E[X]").parentElement!).getByText("2/3")).toBeInTheDocument();
  choose("Transformation rule", "affine");
  expect(screen.getByRole("textbox", { name: "Scale a" })).toHaveValue("1/");
  expect(
    screen.queryByRole("heading", { name: "The transformed random variable Y" }),
  ).not.toBeInTheDocument();
});
it("compares independent convolution with a repeated draw and invalidates both on edits", () => {
  render(<DistributionsLab initialPreset="squared" />);
  click("Compare the two sum laws");
  expect(
    within(
      within(screen.getByRole("region", { name: "Two independent draws: X + X′" })).getByText("Variance")
        .parentElement!,
    ).getByText("4/3"),
  ).toBeVisible();
  expect(
    within(
      within(screen.getByRole("region", { name: "Twice one realized draw: 2X" })).getByText("Variance")
        .parentElement!,
    ).getByText("8/3"),
  ).toBeVisible();
  edit("Value for record 1", "-2");
  expect(screen.queryByRole("heading", { name: "Two independent draws: X + X′" })).not.toBeInTheDocument();
});
it("retains the independent binomial panel when editing the finite law and handles endpoints", () => {
  render(<DistributionsLab />);
  edit("Number of trials n (0–12)", "0");
  click("Reveal binomial law and PGF");
  expect(screen.getByRole("heading", { name: "The independent-trial success count" })).toBeVisible();
  edit("Weight for record 1", "1/");
  expect(screen.getByRole("heading", { name: "The independent-trial success count" })).toBeVisible();
  edit("Success probability p", "1/");
  expect(screen.getByRole("button", { name: "Reveal binomial law and PGF" })).toBeDisabled();
  expect(screen.getByRole("textbox", { name: "Success probability p" })).toHaveAttribute(
    "aria-invalid",
    "true",
  );
  edit("Success probability p", "1");
  edit("Number of trials n (0–12)", "12");
  click("Reveal binomial law and PGF");
  expect(screen.getByText(/Its complete positive-level tail sum/)).toHaveTextContent("12");
});
it("moves focus to a surviving input on removal and enforces one through twelve records", () => {
  render(<DistributionsLab />);
  const remove = screen.getByRole("button", { name: "Remove record 2" });
  remove.focus();
  fireEvent.click(remove);
  expect(screen.getByRole("textbox", { name: "Value for record 2" })).toHaveFocus();
  click("Remove record 2");
  expect(screen.getByRole("button", { name: "Remove record 1" })).toBeDisabled();
  for (let i = 1; i < 12; i++) click("Add record");
  expect(screen.getAllByRole("group")).toHaveLength(12);
  expect(screen.getByRole("button", { name: "Add record" })).toBeDisabled();
});
it("rejects incomplete predictions but does not mark a blank optional field invalid", () => {
  render(<DistributionsLab />);
  const prediction = screen.getByRole("textbox", { name: "Predict the exact mean (optional)" });
  expect(prediction).toHaveAttribute("aria-invalid", "false");
  edit("Predict the exact mean (optional)", "1/");
  expect(prediction).toHaveValue("1/");
  expect(prediction).toHaveAttribute("aria-invalid", "true");
  expect(screen.getByRole("button", { name: "Reveal PMF, CDF and moments" })).toBeDisabled();
  edit("Predict the exact mean (optional)", "0");
  reveal();
  expect(screen.getByText(/Your exact mean prediction differs/)).toBeVisible();
});
it("hydrates the actual server markup without recovery errors or learning-data I/O", async () => {
  const container = document.createElement("div");
  container.innerHTML = renderToString(<DistributionsLab initialPreset="merged" />);
  document.body.append(container);
  const recover = vi.fn();
  let root: ReturnType<typeof hydrateRoot> | undefined;
  await act(async () => {
    root = hydrateRoot(container, <DistributionsLab initialPreset="merged" />, {
      onRecoverableError: recover,
    });
  });
  expect(recover).not.toHaveBeenCalled();
  fireEvent.click(within(container).getByRole("button", { name: "Reveal PMF, CDF and moments" }));
  expect(within(container).getByRole("heading", { name: "The finite random variable X" })).toBeVisible();
  expect(fetch).not.toHaveBeenCalled();
  for (const method of ["getItem", "setItem", "removeItem", "clear"] as const)
    expect(Storage.prototype[method]).not.toHaveBeenCalled();
  await act(async () => root?.unmount());
  container.remove();
});
