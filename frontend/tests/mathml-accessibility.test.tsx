import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { MathText } from "@/components/roadmaps/math-text";

afterEach(cleanup);

describe("actual MathML in accessible descriptions", () => {
  it("computes an input description through real inline fractions and display matrices", () => {
    const { container } = render(
      <>
        <p id="mathml-problem">
          <MathText>
            {"Scale the vector by $\\frac12$. Then transpose $$\\begin{pmatrix}1&2\\\\3&4\\end{pmatrix}$$."}
          </MathText>
        </p>
        <label htmlFor="mathml-answer">Your matrix</label>
        <input id="mathml-answer" aria-describedby="mathml-problem" />
      </>,
    );
    expect(container.querySelector("math mfrac")).not.toBeNull();
    expect(container.querySelector("math mtable")).not.toBeNull();
    expect(container.querySelectorAll("math")).toHaveLength(2);
    expect(screen.getByRole("textbox", { name: "Your matrix" })).toHaveAccessibleDescription(
      /Scale the vector by.+Then transpose/,
    );
  });

  it("reads actual computed styles for MathML elements without an inline-style interface", () => {
    const { container } = render(<MathText>{"An exact value is $\\frac12$."}</MathText>);
    const fraction = container.querySelector("mfrac")!;
    expect(fraction.namespaceURI).toBe("http://www.w3.org/1998/Math/MathML");
    expect(() => window.getComputedStyle(fraction)).not.toThrow();
    expect(window.getComputedStyle(fraction).getPropertyValue("visibility")).toBe("visible");
  });

  it("retains stylesheet rules and inheritance for MathML and inline styles for HTML", () => {
    const { container } = render(
      <>
        <style>{".styled-equation math { visibility: hidden; color: rgb(7, 23, 41); }"}</style>
        <div className="styled-equation">
          <MathText>{"A fraction is $\\frac12$."}</MathText>
        </div>
        <p data-testid="html-inline-style" style={{ color: "rgb(3, 17, 29)" }}>
          HTML still has inline styles.
        </p>
      </>,
    );
    const mathematics = container.querySelector("math")!;
    const fraction = container.querySelector("mfrac")!;
    expect(window.getComputedStyle(mathematics).getPropertyValue("visibility")).toBe("hidden");
    expect(window.getComputedStyle(fraction).getPropertyValue("visibility")).toBe("hidden");
    expect(window.getComputedStyle(fraction).getPropertyValue("color")).toBe("rgb(7, 23, 41)");
    expect(window.getComputedStyle(screen.getByTestId("html-inline-style")).getPropertyValue("color")).toBe(
      "rgb(3, 17, 29)",
    );
  });
});
