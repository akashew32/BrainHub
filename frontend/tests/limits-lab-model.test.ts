import { describe, expect, it } from "vitest";
import katex from "katex";
import {
  bisect,
  epsilonCertificate,
  integerInput,
  limitsModeForTopic,
  nearbyFamilyForTopic,
  nearbyLimits,
  rationalPrediction,
  LIMIT_TOPIC_MODES,
} from "@/lib/limits-lab";

// Test-only exact arithmetic. The oracle never imports application arithmetic,
// polynomial evaluators, answer keys, or computed expected results.
type Fraction = [bigint, bigint];
function read(raw: string): Fraction {
  const [n, d = "1"] = raw.split("/");
  return [BigInt(n!), BigInt(d)];
}
function reduced(n: bigint, d: bigint): string {
  if (d < 0n) {
    n = -n;
    d = -d;
  }
  let a = n < 0n ? -n : n,
    b = d;
  while (b) {
    const next = a % b;
    a = b;
    b = next;
  }
  n /= a;
  d /= a;
  return d === 1n ? String(n) : `${n}/${d}`;
}
function compare([a, b]: Fraction, [c, d]: Fraction): number {
  const difference = a * d - c * b;
  return difference < 0n ? -1 : difference > 0n ? 1 : 0;
}
function originalPowerMinus(raw: string, power: number, constant: number): string {
  const [n, d] = read(raw),
    p = BigInt(power);
  return reduced(n ** p - BigInt(constant) * d ** p, d ** p);
}

describe("exact bisection certificates", () => {
  const monotone = [
    { id: "cube-two", power: 3, c: 2 },
    { id: "square-two", power: 2, c: 2 },
    { id: "cube-five", power: 3, c: 5 },
  ];
  it.each(monotone)("matches an independent exhaustive dyadic-grid oracle for $id", ({ id, power, c }) => {
    for (let requested = 0; requested <= 12; requested++) {
      const result = bisect(id, requested)!;
      const scale = 2n ** BigInt(requested);
      // Locate the root's cell on the entire final grid. This is not bisection.
      let right = scale;
      while (right ** BigInt(power) < BigInt(c) * scale ** BigInt(power)) right++;
      const left = right - 1n;
      expect(result.left).toBe(reduced(left, scale));
      expect(result.right).toBe(reduced(right, scale));
      expect(result.width).toBe(reduced(1n, scale));
      expect(result.errorBound).toBe(reduced(1n, 2n * scale));
      expect(result.termination).toBe("budget");
      expect(result.rows).toHaveLength(requested);
      for (const row of result.rows) {
        expect(row.value).toBe(originalPowerMinus(row.midpoint, power, c));
        expect(compare(read(originalPowerMinus(row.left, power, c)), [0n, 1n])).toBe(-1);
        expect(compare(read(originalPowerMinus(row.right, power, c)), [0n, 1n])).toBe(1);
        expect(row.width).toBe(reduced(1n, 2n ** BigInt(row.step)));
      }
    }
  });
  it("terminates exactly at a midpoint even when the initial interval contains several roots", () => {
    const untouched = bisect("midpoint-root", 0)!;
    expect(untouched).toMatchObject({
      left: "-3/2",
      right: "3/2",
      width: "3",
      errorBound: "3/2",
      termination: "budget",
      iterations: 0,
    });
    for (let requested = 1; requested <= 12; requested++) {
      const result = bisect("midpoint-root", requested)!;
      expect(result).toMatchObject({
        left: "0",
        right: "0",
        width: "0",
        estimate: "0",
        errorBound: "0",
        termination: "midpoint-root",
        iterations: 1,
      });
      expect(result.rows).toEqual([
        {
          step: 1,
          midpoint: "0",
          value: "0",
          left: "0",
          right: "0",
          width: "0",
        },
      ]);
      expect(result.explanation.join(" ")).toContain("No uniqueness is assumed");
    }
  });
  it("checks endpoint roots before spending any requested midpoint evaluations", () => {
    for (let requested = 0; requested <= 12; requested++) {
      expect(bisect("endpoint-root", requested)).toMatchObject({
        left: "1",
        right: "1",
        width: "0",
        estimate: "1",
        errorBound: "0",
        termination: "endpoint-root",
        iterations: 0,
        rows: [],
      });
    }
  });
  it("rejects unknown families and unbounded or fractional work budgets", () => {
    for (const value of [-1, 13, 1.5, NaN, Infinity]) expect(bisect("cube-two", value)).toBeNull();
    for (const id of ["unknown", "constructor", "x => alert(1)"]) expect(bisect(id, 3)).toBeNull();
  });
});

describe("punctured branches and separate point assignments", () => {
  it("checks original rational formulas at exact probes and keeps the limit independent of the point value", () => {
    for (let a = -2; a <= 2; a++)
      for (let point = -6; point <= 6; point++) {
        const result = nearbyLimits("removable", a, point)!;
        expect(result).toMatchObject({
          left: String(2 * a),
          right: String(2 * a),
          twoSided: String(2 * a),
          limit: 2 * a,
          classification: point === 2 * a ? "continuous" : "removable",
        });
        for (const probe of result.probes) {
          const [n, d] = read(probe.input);
          // Evaluate (x²−a²)/(x−a), without the model's cancellation shortcut.
          const expected = reduced(n * n - BigInt(a * a) * d * d, d * (n - BigInt(a) * d));
          expect(probe.output).toBe(expected);
        }
      }
  });
  it("establishes jump and positive-infinite classifications for every allowed point assignment", () => {
    for (let a = -2; a <= 2; a++)
      for (let point = -6; point <= 6; point++) {
        const jump = nearbyLimits("jump", a, point)!,
          infinite = nearbyLimits("infinite", a, point)!;
        expect(jump).toMatchObject({
          left: "−1",
          right: "2",
          classification: "jump",
          limit: null,
          twoSided: "No two-sided limit",
        });
        expect(infinite).toMatchObject({
          left: "+∞",
          right: "+∞",
          classification: "infinite",
          limit: null,
        });
        for (const probe of infinite.probes) {
          const [n, d] = read(probe.input),
            distanceNumerator = n - BigInt(a) * d;
          expect(probe.output).toBe(reduced(d * d, distanceNumerator * distanceNumerator));
        }
      }
  });
  it("uses a squeeze certificate rather than claiming a limit of the oscillating factor", () => {
    for (let a = -2; a <= 2; a++) {
      const result = nearbyLimits("squeeze", a, 0)!;
      expect(result).toMatchObject({
        classification: "continuous",
        left: "0",
        right: "0",
        limit: 0,
      });
      expect(result.explanation[0]).toContain("squeeze proves");
      expect(result.explanation[0]).toContain("oscillating factor has no limit");
      expect(nearbyLimits("squeeze", a, 1)?.classification).toBe("removable");
      for (const branch of result.branches)
        for (const [x, y] of branch.points) {
          expect(Math.abs(y)).toBeLessThanOrEqual((x - a) ** 2 + 1e-14);
          expect(Number.isFinite(y)).toBe(true);
        }
      expect(result.probes.every((probe) => probe.output.includes("rounded"))).toBe(true);
    }
  });
  it("keeps every sampled branch punctured and never bridges a jump or a pole", () => {
    for (const family of ["removable", "jump", "infinite", "squeeze"])
      for (let a = -2; a <= 2; a++) {
        const result = nearbyLimits(family, a, 0)!;
        expect(result.branches).toHaveLength(2);
        expect(result.branches[0]!.points.every(([x, y]) => x < a && Number.isFinite(y))).toBe(true);
        expect(result.branches[1]!.points.every(([x, y]) => x > a && Number.isFinite(y))).toBe(true);
        expect(result.probes.every((probe) => compare(read(probe.input), [BigInt(a), 1n]) !== 0)).toBe(true);
      }
    expect(nearbyLimits("infinite", 0, 0)!.branches[0]!.points.some(([, y]) => y > 7)).toBe(true); // unclamped; renderer clips.
  });
  it("rejects unsupported formulas and invalid integer controls", () => {
    expect(nearbyLimits("x*x", 0, 0)).toBeNull();
    for (const a of [-3, 3, 0.5, Infinity]) expect(nearbyLimits("jump", a, 0)).toBeNull();
    for (const value of [-7, 7, 0.5, NaN]) expect(nearbyLimits("jump", 0, value)).toBeNull();
  });
});

describe("epsilon–delta quantifiers and exact radius certificates", () => {
  it("matches independent exact cross-products across signs, constants and thousands of bounded rational tolerances", () => {
    for (let m = -5; m <= 5; m++)
      for (const a of [-3, 0, 3])
        for (const numerator of [1, 2, 3])
          for (const denominator of [2, 5, 10])
            for (const deltaNumerator of [1, 2, 3])
              for (const deltaDenominator of [2, 5, 10]) {
                const epsilon = `${numerator}/${denominator}`,
                  delta = `${deltaNumerator}/${deltaDenominator}`;
                const result = epsilonCertificate("linear", m, a, -2, epsilon, delta)!;
                const expected = Math.abs(m) * deltaNumerator * denominator <= numerator * deltaDenominator;
                expect(result.certified).toBe(expected);
                expect(result.limit).toBe(String(m * a - 2));
                if (!expected) {
                  expect(result.witness).not.toBeNull();
                  const [xn, xd] = read(result.witness!.input),
                    distance: Fraction = [xn - BigInt(a) * xd, xd];
                  expect(compare(distance, read(delta))).toBe(-1);
                  expect(compare(distance, [0n, 1n])).toBe(1);
                  const error: Fraction = [BigInt(Math.abs(m)) * distance[0], distance[1]];
                  expect(compare(error, read(epsilon))).toBe(0);
                } else expect(result.witness).toBeNull();
              }
  });
  it("accepts equality at the excluded radius boundary and distinguishes an actual interior violating input", () => {
    const equality = epsilonCertificate("linear", -3, 2, -1, "3/50", "1/50")!;
    expect(equality).toMatchObject({
      certified: true,
      boundary: "equality",
      bound: "3/50",
      witness: null,
    });
    expect(equality.explanation.join(" ")).toContain("excluded boundary is not a counterexample");
    const failing = epsilonCertificate("linear", 3, 2, -1, "3/50", "1/49")!;
    expect(failing).toMatchObject({
      certified: false,
      witness: { input: "101/50", distance: "1/50", error: "3/50" },
    });
    expect(epsilonCertificate("linear", 0, 3, 5, "1/1000", "2")).toMatchObject({
      certified: true,
      bound: "0",
      limit: "5",
      witness: null,
    });
  });
  it("treats the quadratic estimate as sufficient and does not invent a counterexample when it fails", () => {
    for (let a = -3; a <= 3; a++)
      for (const eps of ["1/2", "1", "2"])
        for (const delta of ["1/7", "1/5", "1/2", "1", "2"]) {
          const [en, ed] = read(eps),
            [dn, dd] = read(delta),
            factor = BigInt(2 * Math.abs(a) + 1);
          const expected = dn <= dd && factor * dn * ed <= en * dd;
          expect(epsilonCertificate("quadratic", 0, a, 0, eps, delta)).toMatchObject({
            certified: expected,
            witness: null,
          });
        }
    const conservative = epsilonCertificate("quadratic", 0, 2, 0, "1", "23/100")!;
    expect(conservative).toMatchObject({
      certified: false,
      witness: null,
      bound: "23/20",
    });
    // On this actual interval x>0, the quadratic error boundary supremum is at 2+delta:
    // delta(4+delta)=9729/10000 < 1, so a sharper proof succeeds.
    expect(23n * (400n + 23n)).toBeLessThan(10000n);
    expect(conservative.explanation.join(" ")).toContain(
      "does not prove that the actual quadratic error violates",
    );
    expect(epsilonCertificate("quadratic", 0, -2, 0, "1", "1/5")).toMatchObject({
      certified: true,
      boundary: "equality",
    });
    expect(epsilonCertificate("quadratic", 0, 0, 0, "2", "2")).toMatchObject({
      certified: false,
      witness: null,
    }); // radius cap fails.
  });
  it("rejects zero, negative, malformed, oversized and executable tolerances", () => {
    for (const raw of [
      "",
      "0",
      "-1/3",
      "1/0",
      "1/-2",
      "0.5",
      "NaN",
      "Infinity",
      "1/1001",
      "1001/1000",
      "3",
      "1+1",
      "alert(1)",
      "9".repeat(100),
    ]) {
      expect(epsilonCertificate("linear", 3, 2, -1, raw, "1/50")).toBeNull();
      expect(epsilonCertificate("linear", 3, 2, -1, "3/50", raw)).toBeNull();
    }
    expect(epsilonCertificate("unknown", 3, 2, -1, "1", "1")).toBeNull();
    for (const value of [6, 1.2, NaN]) expect(epsilonCertificate("linear", value, 2, 0, "1", "1")).toBeNull();
  });
});

describe("bounded inputs and canonical lesson discovery", () => {
  it("strictly renders generated mathematics across every bounded family and sign combination", () => {
    const formulas: string[] = [];
    for (const family of ["removable", "jump", "infinite", "squeeze"])
      for (let a = -2; a <= 2; a++)
        for (const point of [-6, 0, 6]) formulas.push(nearbyLimits(family, a, point)!.formula);
    for (const family of ["linear", "quadratic"])
      for (let m = -5; m <= 5; m++)
        for (let a = -3; a <= 3; a++)
          for (const b of [-5, 0, 5])
            formulas.push(epsilonCertificate(family, m, a, b, "1/10", "1/20")!.formula);
    for (const formula of formulas)
      for (const match of formula.matchAll(/\$([^$\n]+)\$/g))
        expect(() =>
          katex.renderToString(match[1]!, {
            throwOnError: true,
            strict: "error",
            trust: false,
          }),
        ).not.toThrow();
  });
  it("compares fractions exactly, including the smallest displayed bisection width", () => {
    expect(rationalPrediction("1/4096", bisect("cube-two", 12)!.width)).toBe("match");
    expect(rationalPrediction("2/8192", "1/4096")).toBe("match");
    expect(rationalPrediction("1/4095", "1/4096")).toBe("different");
    expect(rationalPrediction("0", "1/4096")).toBe("different");
    expect(rationalPrediction("", "1/8")).toBe("blank");
    for (const raw of ["0.125", "1/0", "1/65537", "1 + 1", "Infinity", "9".repeat(25)])
      expect(rationalPrediction(raw, "1/8")).toBe("invalid");
    for (const raw of ["", "1.5", "1/2", "NaN", "13", "1e1"]) expect(integerInput(raw, 0, 12)).toBeNull();
    expect(integerInput("0", 0, 12)).toBe(0);
    expect(integerInput("12", 0, 12)).toBe(12);
  });
  it("maps exactly the six canonical second-stage topics and safely defaults unknown queries", () => {
    expect(LIMIT_TOPIC_MODES.map((item) => item.topic)).toEqual([
      "numerical-graphical-and-algebraic-limits",
      "one-sided-and-infinite-limits",
      "limit-laws-and-squeeze-theorem",
      "continuity-and-discontinuities",
      "intermediate-and-extreme-value-theorems",
      "epsilon-delta-intuition",
    ]);
    for (const item of LIMIT_TOPIC_MODES) expect(limitsModeForTopic(item.topic)).toBe(item.mode);
    expect(nearbyFamilyForTopic("limit-laws-and-squeeze-theorem")).toBe("squeeze");
    expect(nearbyFamilyForTopic("one-sided-and-infinite-limits")).toBe("infinite");
    for (const query of [
      undefined,
      null,
      {},
      ["epsilon-delta-intuition"],
      "constructor",
      "differential-calculus",
    ]) {
      expect(limitsModeForTopic(query)).toBe("one-sided");
      expect(nearbyFamilyForTopic(query)).toBe("removable");
    }
  });
});
