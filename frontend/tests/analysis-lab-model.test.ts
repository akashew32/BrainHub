import { describe, expect, it } from "vitest";
import {
  ANALYSIS_MODES,
  DENSITY_PRESETS,
  NESTED_FAMILIES,
  analysisModeForTopic,
  defaultAnalysisDraft,
  evaluateAnalysis,
  evaluateDensity,
  evaluateNested,
  evaluateSequenceBounds,
  parseAnalysisPrediction,
  type ExactReal,
} from "@/lib/analysis-lab";
function value<T>(result: { ok: true; value: T } | { ok: false; error: string }): T {
  if (!result.ok) throw new Error(result.error);
  return result.value;
}
function fraction(actual: ExactReal, n: bigint | number, d: bigint | number = 1) {
  expect(BigInt(actual.numerator) * BigInt(d)).toBe(BigInt(n) * BigInt(actual.denominator));
}
function comparison(a: ExactReal, b: ExactReal) {
  const difference =
    BigInt(a.numerator) * BigInt(b.denominator) - BigInt(b.numerator) * BigInt(a.denominator);
  return difference < 0n ? -1 : difference > 0n ? 1 : 0;
}
const finite = (actual: unknown) => {
  function visit(item: unknown) {
    if (typeof item === "number") expect(Number.isFinite(item)).toBe(true);
    else if (Array.isArray(item)) item.forEach(visit);
    else if (item && typeof item === "object") Object.values(item).forEach(visit);
  }
  visit(actual);
  const serialized = JSON.stringify(actual);
  expect(serialized).not.toMatch(/NaN|Infinity/);
};

describe("constructive rational density", () => {
  it("separates a sufficient strict mesh test from two different equal-mesh outcomes", () => {
    const works = value(evaluateDensity("1/10", "11/10", "1")),
      fails = value(evaluateDensity("0", "1", "1"));
    expect(works.certified).toBe(false);
    expect(works.interior).toBe(true);
    expect(works.candidate.exact).toBe("1");
    expect(fails.certified).toBe(false);
    expect(fails.interior).toBe(false);
    expect(fails.gridCount).toBe("0");
    expect(fails.candidate.exact).toBe(fails.b.exact);
    expect(fails.sufficientN).toBe("2");
  });
  it("floors negative products downward rather than truncating toward zero", () => {
    const result = value(evaluateDensity("-7/5", "-3/5", "2"));
    expect(result.floorNa).toBe("-3");
    expect(result.m).toBe("-2");
    expect(result.candidate.exact).toBe("-1");
    expect(result.interior).toBe(true);
    expect(result.certified).toBe(true);
    expect(value(evaluateDensity("-3/2", "-1", "2")).floorNa).toBe("-3");
  });
  it("keeps a required denominator beyond the safe integer range exact and does not enumerate it", () => {
    const result = value(evaluateDensity("999999997/999999998", "999999998/999999999", "10000"));
    expect(BigInt(result.sufficientN)).toBe(999999998n * 999999999n + 1n);
    expect(BigInt(result.sufficientN) > BigInt(Number.MAX_SAFE_INTEGER)).toBe(true);
    expect(result.gridPoints).toEqual([]);
    expect(result.interior).toBe(false);
    finite(result);
  });
  it("bounds a large deterministic listing and distinguishes it from a complete list", () => {
    const large = value(evaluateDensity("-10000", "10000", "10000"));
    expect(large.gridCount).toBe("199999999");
    expect(large.gridPoints).toHaveLength(12);
    expect(large.completeListing).toBe(false);
    expect(value(evaluateDensity("0", "1", "4")).gridPoints.map((point) => point.exact)).toEqual([
      "1/4",
      "1/2",
      "3/4",
    ]);
    expect(value(evaluateDensity("0", "1", "4")).completeListing).toBe(true);
  });
  it("agrees with independent bounded integer enumeration on 1,224 signed endpoint/grid combinations", () => {
    let checked = 0;
    for (let left = -8; left < 8; left += 1)
      for (let right = left + 1; right <= 8; right += 1)
        for (let n = 1; n <= 9; n += 1) {
          // Endpoints left/3 and right/3; enumerate integers directly using cross multiplication.
          const expected: number[] = [];
          for (let k = -30; k <= 30; k += 1) if (3 * k > left * n && 3 * k < right * n) expected.push(k);
          const result = value(evaluateDensity(`${left}/3`, `${right}/3`, String(n)));
          expect(result.gridCount).toBe(String(expected.length));
          expect(result.interior).toBe(expected.length > 0);
          expect(result.certified).toBe(3 < n * (right - left));
          if (expected.length > 0) fraction(result.candidate, expected[0]!, n);
          expect(comparison(result.candidate, result.a)).toBe(1);
          if (result.certified) expect(result.interior).toBe(true);
          result.gridPoints.forEach((point, index) => fraction(point, expected[index]!, n));
          checked += 1;
        }
    expect(checked).toBe(1224);
  });
  it.each(DENSITY_PRESETS)("has a valid $id preset with exact bounds and bounded output", (preset) => {
    const result = value(evaluateDensity(preset.a, preset.b, preset.grid));
    finite(result);
    expect(result.gridPoints.length).toBeLessThanOrEqual(12);
    expect(
      result.candidatePosition === null || (result.candidatePosition > 0 && result.candidatePosition < 1),
    ).toBe(true);
  });
});

describe("known nested interval families", () => {
  it.each(NESTED_FAMILIES)(
    "computes every finite %s prefix and a witness without inferring infinity from it",
    (family) => {
      for (let m = 1; m <= 24; m += 1) {
        const result = value(evaluateNested(family, "-2/3", "5/4", String(m)));
        expect(result.intervals).toHaveLength(m);
        for (const interval of result.intervals) {
          const left = comparison(result.prefixWitness, interval.lower);
          expect(left >= 0).toBe(true);
          if (!interval.lowerClosed) expect(left).toBe(1);
          if (interval.upper) {
            const right = comparison(result.prefixWitness, interval.upper);
            expect(right <= 0).toBe(true);
            if (!interval.upperClosed) expect(right).toBe(-1);
          }
        }
        const last = result.finiteIntersection;
        if (family === "closed-shrinking") {
          fraction(last.lower, -8 * m - 15, 12 * m);
          fraction(last.upper!, -8 * m + 15, 12 * m);
          expect(result.infiniteKind).toBe("point");
          fraction(result.infiniteIntersection!.lower, -2, 3);
        }
        if (family === "closed-nonshrinking") {
          fraction(last.lower, -23 * m - 15, 12 * m);
          fraction(last.upper!, 7 * m + 15, 12 * m);
          expect(result.infiniteKind).toBe("interval");
          fraction(result.infiniteIntersection!.lower, -23, 12);
          fraction(result.infiniteIntersection!.upper!, 7, 12);
        }
        if (family === "open-empty") {
          fraction(last.lower, -2, 3);
          fraction(last.upper!, -8 * m + 15, 12 * m);
          expect(last.lowerClosed).toBe(false);
          expect(last.upperClosed).toBe(false);
          expect(result.infiniteIntersection).toBeNull();
        }
        if (family === "unbounded-empty") {
          fraction(last.lower, -8 + 15 * m, 12);
          expect(last.upper).toBeNull();
          expect(result.plot.clipped).toBe(true);
          expect(result.infiniteIntersection).toBeNull();
        }
        result.bars.forEach((bar) => {
          expect(bar.left >= 0 && bar.left <= 1).toBe(true);
          expect(bar.right >= bar.left && bar.right <= 1).toBe(true);
        });
        finite(result);
      }
    },
  );
  it("separates missing closedness and missing boundedness from a shrinking-length uniqueness assumption", () => {
    const shrinking = value(evaluateNested("closed-shrinking", "0", "1", "6")),
      wide = value(evaluateNested("closed-nonshrinking", "0", "1", "6"));
    expect(shrinking.theorem).toMatch(/Shrinking lengths give uniqueness/);
    expect(wide.theorem).toMatch(/does not imply uniqueness/);
    const open = value(evaluateNested("open-empty", "0", "1", "6")),
      ray = value(evaluateNested("unbounded-empty", "0", "1", "6"));
    expect(open.theorem).toMatch(/intervals are open/);
    expect(ray.theorem).toMatch(/first interval is unbounded/);
    expect(open.infiniteKind).toBe("empty");
    expect(ray.infiniteKind).toBe("empty");
  });
  it("constructs independent exclusion indices for fixed candidates in the empty infinite families", () => {
    // c=0,r=1. For any positive candidate x=p/q, choose n=q+1 when p>=1.
    for (let p = 1; p <= 12; p += 1)
      for (let q = 1; q <= 12; q += 1) {
        const n = q + 1;
        expect(p * n > q).toBe(true); // x > 1/n, hence excluded from the open interval.
        const rayIndex = p + 1;
        expect(rayIndex * q > p).toBe(true); // [n,+∞) excludes x at this index.
      }
    const prefix = value(evaluateNested("open-empty", "0", "1", "24"));
    expect(prefix.prefixWitness.exact).toBe("1/48");
    expect(1 / 49 < 1 / 48).toBe(true); // that same finite-prefix witness fails at n=49.
  });
});

describe("sharp bounds and exact all-later thresholds", () => {
  it("distinguishes an unattained supremum from its finite-prefix maximum", () => {
    const result = value(evaluateSequenceBounds("below", "2", "1", "6", "1/10"));
    expect(result.finiteMaximum.exact).toBe("11/6");
    expect(result.supremum.value.exact).toBe("2");
    expect(result.supremum.attained).toBe(false);
    expect(result.infimum.value.exact).toBe("1");
    expect(result.infimum.firstIndex).toBe("1");
    expect(result.threshold).toBe("11");
    expect(result.witness.exact).toBe("21/11");
    expect(result.witnessDistance.exact).toBe("1/11");
    expect(result.precedingDistance?.exact).toBe("1/10");
  });
  it("handles the opposite direction, negative center and an integer d/ε boundary", () => {
    const result = value(evaluateSequenceBounds("above", "-3/2", "2/3", "8", "2/9"));
    expect(result.infimum.value.exact).toBe("-3/2");
    expect(result.infimum.attained).toBe(false);
    expect(result.supremum.value.exact).toBe("-5/6");
    expect(result.supremum.attained).toBe(true);
    expect(result.threshold).toBe("4");
    expect(result.witnessDistance.exact).toBe("1/6");
    expect(result.precedingDistance?.exact).toBe("2/9");
  });
  it("handles the constant family and a tolerance larger than the entire spread", () => {
    const constant = value(evaluateSequenceBounds("below", "-7/3", "0", "1", "1/9"));
    expect(constant.supremum.attained && constant.infimum.attained).toBe(true);
    expect(constant.threshold).toBe("1");
    expect(constant.witness.exact).toBe("-7/3");
    expect(constant.witnessDistance.exact).toBe("0");
    expect(constant.precedingDistance).toBeNull();
    const large = value(evaluateSequenceBounds("above", "0", "1/4", "24", "1"));
    expect(large.threshold).toBe("1");
    expect(large.epsilonBand).toBe(1);
    expect(large.epsilonBandClipped).toBe(true);
    expect(value(evaluateSequenceBounds("above", "0", "1", "6", "1")).epsilonBandClipped).toBe(false);
  });
  it("matches a linear-search threshold oracle, then verifies all later sampled inequalities exactly", () => {
    let checked = 0;
    for (const direction of ["above", "below"] as const)
      for (const p of [0, 1, 2, 5])
        for (const q of [1, 2, 3])
          for (const e of [1, 2, 3, 5]) {
            const result = value(evaluateSequenceBounds(direction, "-2/3", `${p}/${q}`, "24", `${e}/7`));
            let first = 1;
            while (7 * p >= e * q * first) first += 1;
            expect(result.threshold).toBe(String(first));
            for (let n = first; n < first + 40; n += 1) expect(7 * p < e * q * n).toBe(true);
            for (const term of result.terms) {
              const numerator = direction === "above" ? -2 * q * term.n + 3 * p : -2 * q * term.n - 3 * p;
              fraction(term.value, numerator, 3 * q * term.n);
              expect(term.unitPosition >= 0 && term.unitPosition <= 1).toBe(true);
            }
            expect(comparison(result.witnessDistance, result.epsilon)).toBe(-1);
            if (result.precedingDistance)
              expect(comparison(result.precedingDistance, result.epsilon) >= 0).toBe(true);
            finite(result);
            checked += 1;
          }
    expect(checked).toBe(96);
  });
});

describe("bounded model contracts", () => {
  it.each([
    "",
    " ",
    "1/",
    "1.",
    "1/0",
    "1/-2",
    "NaN",
    "Infinity",
    "1e3",
    "sqrt(2)",
    "0.0000001",
    "10001",
    "1".repeat(33),
  ])("retains invalid raw syntax %j as an error rather than coercing it", (source) => {
    expect(evaluateDensity(source, "2", "2").ok).toBe(false);
    expect(evaluateNested("closed-shrinking", source, "1", "6").ok).toBe(false);
  });
  it.each(["0", "-1", "1.5", "01", "10001", ""])("rejects unsupported grid denominator %j", (source) =>
    expect(evaluateDensity("0", "1", source).ok).toBe(false),
  );
  it("rejects unordered endpoints, zero scales/epsilon and malformed selectors", () => {
    expect(evaluateDensity("1", "1", "2").ok).toBe(false);
    expect(evaluateDensity("2", "1", "2").ok).toBe(false);
    expect(evaluateNested("open-empty", "0", "0", "6").ok).toBe(false);
    expect(evaluateNested("unbounded-empty", "0", "-1", "6").ok).toBe(false);
    expect(evaluateNested("unknown" as never, "0", "1", "6").ok).toBe(false);
    expect(evaluateNested("closed-shrinking", "0", "1", "25").ok).toBe(false);
    expect(evaluateSequenceBounds("below", "0", "-1", "6", "1").ok).toBe(false);
    expect(evaluateSequenceBounds("above", "0", "1", "6", "0").ok).toBe(false);
    expect(evaluateAnalysis("bad" as never, defaultAnalysisDraft()).ok).toBe(false);
    expect(
      evaluateAnalysis("bounds", {
        ...defaultAnalysisDraft(),
        boundTarget: "bad" as never,
      }).ok,
    ).toBe(false);
  });
  it("normalizes signed fractions exactly, isolates copies and safely maps only recognized topic strings", () => {
    expect(parseAnalysisPrediction("-6/8").exact).toBe("-3/4");
    expect(parseAnalysisPrediction("+.50").exact).toBe("1/2");
    expect(parseAnalysisPrediction("-0").exact).toBe("0");
    const copy = defaultAnalysisDraft();
    copy.center = "999";
    expect(defaultAnalysisDraft().center).toBe("2");
    expect(analysisModeForTopic("nested-intervals")).toBe("nested");
    expect(analysisModeForTopic("archimedean-property")).toBe("bounds");
    expect(analysisModeForTopic("completeness-axiom")).toBe("bounds");
    for (const unknown of [null, "unknown", ["nested-intervals"], { lesson: "nested-intervals" }])
      expect(analysisModeForTopic(unknown)).toBe("density");
    for (const mode of ANALYSIS_MODES)
      expect(evaluateAnalysis(mode, Object.freeze(defaultAnalysisDraft())).ok).toBe(true);
  });
});
