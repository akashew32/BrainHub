import { describe, expect, it } from "vitest";
import {
  forwardAnalysis,
  predictionState,
  scalarValid,
  secantAnalysis,
  taylorAnalysis,
} from "@/lib/derivative-lab";

// Test-only rational polynomial algebra. It imports no application arithmetic,
// graph builder, shifted-coefficient helper, numerical keys or expected results.
type F = { n: bigint; d: bigint };
function fraction(n: bigint | number, d: bigint | number = 1): F {
  let a = BigInt(n),
    b = BigInt(d);
  if (b < 0n) {
    a = -a;
    b = -b;
  }
  let x = a < 0n ? -a : a,
    y = b;
  while (y) {
    const r = x % y;
    x = y;
    y = r;
  }
  return { n: a / x, d: b / x };
}
const read = (raw: string): F => {
  const [n, d = "1"] = raw.split("/");
  return fraction(BigInt(n), BigInt(d));
};
const add = (a: F, b: F) => fraction(a.n * b.d + b.n * a.d, a.d * b.d);
const negative = (a: F) => fraction(-a.n, a.d);
const subtract = (a: F, b: F) => add(a, negative(b));
const multiply = (a: F, b: F) => fraction(a.n * b.n, a.d * b.d);
const divide = (a: F, b: F) => fraction(a.n * b.d, a.d * b.n);
const absolute = (a: F) => fraction(a.n < 0n ? -a.n : a.n, a.d);
const format = (a: F) => (a.d === 1n ? String(a.n) : String(a.n) + "/" + String(a.d));
const lessEqual = (a: F, b: F) => a.n * b.d <= b.n * a.d;
const polynomial = (raw: readonly (number | string)[]) => raw.map((value) => read(String(value)));
function sumPolynomials(a: F[], b: F[]): F[] {
  return Array.from({ length: Math.max(a.length, b.length) }, (_, index) =>
    add(a[index] ?? fraction(0), b[index] ?? fraction(0)),
  );
}
function productPolynomials(a: F[], b: F[]): F[] {
  const result = Array.from({ length: a.length + b.length - 1 }, () => fraction(0));
  for (let i = 0; i < a.length; i++)
    for (let j = 0; j < b.length; j++) result[i + j] = add(result[i + j], multiply(a[i], b[j]));
  return result;
}
function powerPolynomial(a: F[], exponent: number): F[] {
  let result = [fraction(1)];
  for (let k = 0; k < exponent; k++) result = productPolynomials(result, a);
  return result;
}
function derivative(a: F[]): F[] {
  return a.slice(1).map((coefficient, index) => multiply(coefficient, fraction(index + 1)));
}
function evaluate(a: F[], x: F): F {
  // Direct monomial products, rather than the app's Horner evaluation.
  let result = fraction(0);
  for (let k = 0; k < a.length; k++) {
    let monomial = fraction(1);
    for (let j = 0; j < k; j++) monomial = multiply(monomial, x);
    result = add(result, multiply(a[k], monomial));
  }
  return result;
}
function composeAtCenter(a: F[], center: F): F[] {
  // Formal polynomial composition by convolution, not a binomial coefficient formula.
  return a.reduce(
    (result, coefficient, exponent) =>
      sumPolynomials(
        result,
        powerPolynomial([center, fraction(1)], exponent).map((value) => multiply(coefficient, value)),
      ),
    [fraction(0)],
  );
}
function tuples<T>(values: T[], length: number): T[][] {
  return length === 0
    ? [[]]
    : tuples(values, length - 1).flatMap((row) => values.map((value) => [...row, value]));
}
const base = { coefficients: ["0", "0", "1", "0", "0"], center: "1" };
const secant = { ...base, increment: "1/2", halvings: "3" };
const taylor = { ...base, offset: "1/2", degree: "1", radius: "1" };
const forward = { template: "composition", p: "1", q: "1", r: "0", at: "1", seed: "1" };

describe("exact finite secants and a separately proved local derivative", () => {
  it("exhausts 2,500 small quadratic/input/increment cases against direct polynomial calculus", () => {
    let cases = 0;
    for (const coefficients of tuples([-2, -1, 0, 1, 2], 3))
      for (const center of [-2, -1, 0, 1, 2])
        for (const increment of ["-1", "-1/2", "1/2", "1"]) {
          const cs = [...coefficients, 0, 0],
            p = polynomial(cs),
            a = fraction(center);
          const result = secantAnalysis({
            coefficients: cs.map(String),
            center: String(center),
            increment,
            halvings: "2",
          });
          expect(result.ok).toBe(true);
          if (!result.ok) throw new Error(result.error);
          const exactDerivative = evaluate(derivative(p), a);
          expect(result.value.derivative).toBe(format(exactDerivative));
          expect(result.value.pointValue).toBe(format(evaluate(p, a)));
          let h = read(increment);
          for (const row of result.value.rows) {
            const exactSecant = divide(subtract(evaluate(p, add(a, h)), evaluate(p, a)), h);
            expect(row.increment).toBe(format(h));
            expect(row.slope).toBe(format(exactSecant));
            expect(row.difference).toBe(format(subtract(exactSecant, exactDerivative)));
            h = divide(h, fraction(2));
          }
          cases++;
        }
    expect(cases).toBe(2500);
  });
  it("handles a genuine quartic shift with fractional coefficients and negative increments", () => {
    const coefficients = ["-1/3", "2/5", "-3/7", "1/2", "-2/3"],
      center = read("-3/2");
    const result = secantAnalysis({ coefficients, center: "-3/2", increment: "-1/7", halvings: "6" });
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error(result.error);
    expect(result.value.rows).toHaveLength(7);
    expect(result.value.centeredCoefficients).toEqual(
      composeAtCenter(polynomial(coefficients), center).map(format),
    );
    expect(result.value.derivative).toBe(format(evaluate(derivative(polynomial(coefficients)), center)));
  });
  it("distinguishes a stationary cubic's nonzero secants from its zero derivative", () => {
    for (const increment of ["-1/2", "1/2"]) {
      const result = secantAnalysis({
        ...secant,
        coefficients: ["0", "0", "0", "1", "0"],
        center: "0",
        increment,
      });
      expect(result.ok).toBe(true);
      if (!result.ok) throw new Error(result.error);
      expect(result.value.derivative).toBe("0");
      expect(result.value.rows[0].slope).toBe("1/4");
    }
  });
  it("does not fabricate a secant at zero or accept an unbounded probe count", () => {
    for (const increment of ["0", "0/7", "-0"])
      expect(secantAnalysis({ ...secant, increment })).toMatchObject({ ok: false });
    for (const halvings of ["-1", "7", "1.5", "03", "Infinity", ""])
      expect(secantAnalysis({ ...secant, halvings })).toMatchObject({ ok: false });
  });
});

describe("forward pairs checked against symbolic polynomial and quotient derivatives", () => {
  it("exhausts 1,215 template/parameter/input/seed cases without using app graph or chain helpers", () => {
    let cases = 0,
      undefinedPoints = 0;
    for (const template of ["product", "quotient", "composition"])
      for (const [p, q, r] of tuples([-1, 0, 1], 3))
        for (const at of [-2, -1, 0, 1, 2])
          for (const seed of [-2, 0, 3]) {
            const x = polynomial([0, 1]),
              x2 = polynomial([0, 0, 1]);
            let numerator: F[],
              denominator = polynomial([1]);
            if (template === "product")
              numerator = productPolynomials(polynomial([q, p]), polynomial([r, 0, 1]));
            else if (template === "quotient") {
              numerator = sumPolynomials(x2, polynomial([p]));
              denominator = polynomial([r, q]);
            } else
              numerator = sumPolynomials(
                powerPolynomial(polynomial([q, 0, p]), 3),
                x.map((value) => multiply(value, fraction(r))),
              );
            const a = fraction(at),
              n = evaluate(numerator, a),
              d = evaluate(denominator, a);
            const result = forwardAnalysis({
              template,
              p: String(p),
              q: String(q),
              r: String(r),
              at: String(at),
              seed: String(seed),
            });
            if (d.n === 0n) {
              expect(result.ok).toBe(false);
              undefinedPoints++;
            } else {
              expect(result.ok).toBe(true);
              if (!result.ok) throw new Error(result.error);
              const slope = divide(
                subtract(
                  multiply(evaluate(derivative(numerator), a), d),
                  multiply(n, evaluate(derivative(denominator), a)),
                ),
                multiply(d, d),
              );
              expect(result.value.value).toBe(format(divide(n, d)));
              expect(result.value.derivative).toBe(format(slope));
              expect(result.value.tangent).toBe(format(multiply(slope, fraction(seed))));
              expect(result.value.trace[0]).toMatchObject({
                node: "x",
                value: String(at),
                tangent: String(seed),
              });
              expect(result.value.trace.at(-1)).toMatchObject({
                value: result.value.value,
                tangent: result.value.tangent,
              });
              expect(result.value.trace.length).toBeLessThanOrEqual(11);
            }
            cases++;
          }
    expect(cases).toBe(1215);
    expect(undefinedPoints).toBeGreaterThan(0);
  });
  it("does not divide by a seed or confuse zero tangent with zero ordinary derivative", () => {
    expect(forwardAnalysis({ ...forward, seed: "0" })).toMatchObject({
      ok: true,
      value: { value: "8", derivative: "24", tangent: "0" },
    });
    expect(forwardAnalysis({ ...forward, seed: "3" })).toMatchObject({
      ok: true,
      value: { value: "8", derivative: "24", tangent: "72" },
    });
  });
  it("keeps a canceled quotient undefined at its original zero denominator", () => {
    const result = forwardAnalysis({ template: "quotient", p: "0", q: "1", r: "0", at: "0", seed: "1" });
    expect(result).toMatchObject({ ok: false });
    if (!result.ok) expect(result.error).toMatch(/denominator is zero.*No extension/);
  });
  it("returns fresh results rather than sharing a mutable computation trace", () => {
    const first = forwardAnalysis(forward);
    if (!first.ok) throw new Error(first.error);
    first.value.trace[0].value = "Client-only mutation";
    const again = forwardAnalysis(forward);
    expect(again.ok).toBe(true);
    if (again.ok) expect(again.value.trace[0]).toMatchObject({ value: "1", tangent: "1" });
  });
});

describe("finite Taylor coefficients and uniform tail certificates", () => {
  it("checks 2,430 quartic jets against formal polynomial composition and exact residual inequalities", () => {
    let cases = 0;
    for (const rest of tuples([-1, 0, 1], 4))
      for (const center of [-1, 0, 1])
        for (const degree of [0, 1, 2, 3, 4])
          for (const offset of ["-1/2", "1/3"]) {
            const coefficients = [1, ...rest],
              p = polynomial(coefficients),
              a = fraction(center),
              h = read(offset);
            const shifted = composeAtCenter(p, a);
            const result = taylorAnalysis({
              coefficients: coefficients.map(String),
              center: String(center),
              degree: String(degree),
              offset,
              radius: "1",
            });
            expect(result.ok).toBe(true);
            if (!result.ok) throw new Error(result.error);
            const actual = evaluate(p, add(a, h)),
              approximation = evaluate(shifted.slice(0, degree + 1), h),
              residual = subtract(actual, approximation);
            expect(result.value.coefficients).toEqual(shifted.map(format));
            expect(result.value.value).toBe(format(actual));
            expect(result.value.approximation).toBe(format(approximation));
            expect(result.value.residual).toBe(format(residual));
            const bound = shifted
              .slice(degree + 1)
              .reduce((total, value) => add(total, absolute(value)), fraction(0));
            expect(result.value.uniformBound).toBe(format(bound));
            expect(lessEqual(absolute(residual), bound)).toBe(true);
            expect(result.value.covered).toBe(true);
            let factorial = 1n;
            expect(result.value.derivatives).toEqual(
              shifted.map((coefficient, k) => {
                if (k > 0) factorial *= BigInt(k);
                return format(multiply(coefficient, fraction(factorial)));
              }),
            );
            if (degree === 4) expect([result.value.residual, result.value.uniformBound]).toEqual(["0", "0"]);
            cases++;
          }
    expect(cases).toBe(2430);
  });
  it("separates exact evaluation from a radius certificate that excludes its point", () => {
    expect(taylorAnalysis({ ...taylor, radius: "1/4" })).toMatchObject({
      ok: true,
      value: { approximation: "2", value: "9/4", residual: "1/4", uniformBound: "1/16", covered: false },
    });
    expect(taylorAnalysis({ ...taylor, radius: "1/2" })).toMatchObject({
      ok: true,
      value: { residual: "1/4", uniformBound: "1/4", covered: true },
    });
  });
  it("allows an evaluation at the center and rejects nonpositive radii or invalid degrees", () => {
    expect(taylorAnalysis({ ...taylor, offset: "0" })).toMatchObject({
      ok: true,
      value: { value: "1", approximation: "1", residual: "0" },
    });
    for (const radius of ["0", "-1", "0/3"])
      expect(taylorAnalysis({ ...taylor, radius })).toMatchObject({ ok: false });
    for (const degree of ["5", "-1", "2.5", "03", ""])
      expect(taylorAnalysis({ ...taylor, degree })).toMatchObject({ ok: false });
  });
});

describe("bounded parsing and safe model boundaries", () => {
  it.each([
    "",
    "1/",
    "1/0",
    "1/-2",
    "1 + 1",
    "2^3",
    "0.5",
    "Infinity",
    "NaN",
    "1e2",
    "alert(1)",
    "1".repeat(200),
  ])("keeps unsupported scalar %j out of exact calculations", (raw) => {
    expect(scalarValid(raw, 100)).toBe(false);
    expect(secantAnalysis({ ...secant, coefficients: [raw, "0", "1", "0", "0"] })).toMatchObject({
      ok: false,
    });
  });
  it("bounds written fractions, values, coefficient dimensions, templates and object types", () => {
    expect(scalarValid("2/2000", 100)).toBe(false);
    expect(scalarValid("100001/1000", 100)).toBe(false);
    expect(scalarValid("100000/1000", 100)).toBe(true);
    expect(scalarValid("  +002/004  ", 100)).toBe(true);
    for (const input of [null, [], 0, true, "template"]) {
      expect(secantAnalysis(input).ok).toBe(false);
      expect(forwardAnalysis(input).ok).toBe(false);
      expect(taylorAnalysis(input).ok).toBe(false);
    }
    for (const coefficients of [[], ["1"], Array(6).fill("0"), ["0", "0", "1", "0", true]])
      expect(secantAnalysis({ ...secant, coefficients }).ok).toBe(false);
    for (const template of ["constructor", "__proto__", "sin", "x*x", ""])
      expect(forwardAnalysis({ ...forward, template }).ok).toBe(false);
    expect(forwardAnalysis({ ...forward, at: "11" }).ok).toBe(false);
    expect(secantAnalysis({ ...secant, increment: "3" }).ok).toBe(false);
  });
  it("compares bounded exact predictions without changing or normalizing their raw source", () => {
    expect(predictionState("", "1/2")).toBe("blank");
    expect(predictionState(" 2/4 ", "1/2")).toBe("match");
    expect(predictionState("-1/2", "1/2")).toBe("different");
    for (const raw of ["1/", "0.5", "1/0", "1".repeat(200), "-1/-2"])
      expect(predictionState(raw, "1/2")).toBe("invalid");
    expect(predictionState("1/2", "not a number")).toBe("invalid");
    for (const raw of [null, undefined, true, {}, []]) expect(predictionState(raw, "1/2")).toBe("invalid");
    const largest = (2n ** 256n - 1n).toString();
    expect(predictionState(largest, largest)).toBe("match");
    expect(predictionState((2n ** 256n).toString(), "1")).toBe("invalid");
  });
});
