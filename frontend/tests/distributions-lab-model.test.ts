import { describe, expect, it } from "vitest";
import {
  binomialDistribution,
  finiteDistribution,
  independentCopySum,
  parseDistributionNumber,
  transformedDistribution,
  type DistributionResult,
} from "@/lib/distributions-lab";
import { distributionPreset, type DistributionInput } from "@/lib/distributions-lab-types";

function law(result: DistributionResult) {
  if (!result.ok) throw new Error(result.error);
  return result.law;
}
function rows(values: number[], weights: number[]): DistributionInput[] {
  return values.map((value, i) => ({ id: String(i), value: String(value), weight: String(weights[i]) }));
}
function numeric(exact: string) {
  const [n, d = "1"] = exact.split("/");
  return Number(n) / Number(d);
}
function tickets(weights: number[]) {
  return [-1, 0, 2].flatMap((value, i) => Array(weights[i]).fill(value) as number[]);
}
function expectTicketLaw(result: DistributionResult, outcomes: number[]) {
  const answer = law(result),
    mean = outcomes.reduce((a, b) => a + b, 0) / outcomes.length;
  const variance = outcomes.reduce((a, b) => a + (b - mean) ** 2, 0) / outcomes.length;
  expect(numeric(answer.mean.exact)).toBeCloseTo(mean, 11);
  expect(numeric(answer.variance.exact)).toBeCloseTo(variance, 11);
  const counts = new Map<number, number>();
  for (const value of outcomes) counts.set(value, (counts.get(value) ?? 0) + 1);
  expect(answer.points.map((p) => numeric(p.value.exact))).toEqual([...counts.keys()].sort((a, b) => a - b));
  let cumulative = 0;
  for (const point of answer.points) {
    const count = counts.get(numeric(point.value.exact))!;
    cumulative += count;
    expect(numeric(point.probability.exact)).toBeCloseTo(count / outcomes.length, 12);
    expect(numeric(point.cumulative.exact)).toBeCloseTo(cumulative / outcomes.length, 12);
  }
  expect(answer.points.at(-1)!.cumulative.exact).toBe("1");
  expect(numeric(answer.atOrBelow.exact)).toBeCloseTo(
    outcomes.filter((x) => x <= 0).length / outcomes.length,
    12,
  );
  const sorted = [...outcomes].sort((a, b) => a - b);
  expect(numeric(answer.lowerQuantile.exact)).toBe(sorted[Math.ceil(outcomes.length / 2) - 1]);
}

describe("exact finite distribution mathematics", () => {
  it("merges equal rational values, excludes zero-mass support and keeps inclusive CDF endpoints", () => {
    const input = distributionPreset("merged").rows;
    const result = law(finiteDistribution(input, "1/2", "1"));
    expect(result.points.map((p) => [p.value.exact, p.probability.exact, p.cumulative.exact])).toEqual([
      ["0", "1/4", "1/4"],
      ["1/2", "3/4", "1"],
    ]);
    expect(result.lowerQuantile.exact).toBe("1/2");
    expect(result.atOrBelow.exact).toBe("1");
    expect(result.mean.exact).toBe("3/8");
    expect(result.variance.exact).toBe("3/64");
    expect(law(finiteDistribution(input, ".499999")).atOrBelow.exact).toBe("1/4");
    expect(result.pgf.available).toBe(false);
  });
  it("checks all63 nonzero small weighted laws against independently enumerated tickets", () => {
    let checked = 0;
    for (let a = 0; a <= 3; a++)
      for (let b = 0; b <= 3; b++)
        for (let c = 0; c <= 3; c++) {
          if (a + b + c === 0) continue;
          const input = rows([-1, 0, 2], [a, b, c]),
            sample = tickets([a, b, c]);
          expectTicketLaw(finiteDistribution(input), sample);
          expectTicketLaw(
            transformedDistribution(input, "square"),
            sample.map((x) => x * x),
          );
          expectTicketLaw(
            transformedDistribution(input, "affine", "-2", "3"),
            sample.map((x) => 3 - 2 * x),
          );
          expectTicketLaw(
            transformedDistribution(input, "cap", "1"),
            sample.map((x) => Math.min(x, 1)),
          );
          expectTicketLaw(
            independentCopySum(input),
            sample.flatMap((x) => sample.map((y) => x + y)),
          );
          checked++;
        }
    expect(checked).toBe(63);
  });
  it("separates nonlinear transformation, independent copies and a repeated realization", () => {
    const input = distributionPreset("squared").rows;
    expect(law(finiteDistribution(input)).mean.exact).toBe("0");
    expect(law(transformedDistribution(input, "square")).mean.exact).toBe("2/3");
    expect(law(transformedDistribution(input, "square")).variance.exact).toBe("2/9");
    expect(law(independentCopySum(input)).variance.exact).toBe("4/3");
    expect(law(transformedDistribution(input, "affine", "2", "0")).variance.exact).toBe("8/3");
    expect(law(transformedDistribution(input, "cap", "1/2")).variance.exact).toBe("7/18");
  });
  it("evaluates PGFs with the0^0 convention and factorial second moment", () => {
    const input = rows([0, 1, 3], [2, 3, 5]);
    const atZero = law(finiteDistribution(input, "0", "1/2", "0"));
    if (!atZero.pgf.available) throw new Error("Expected a count law");
    expect(atZero.pgf.value.exact).toBe("1/5");
    expect(atZero.pgf.factorialSecond.exact).toBe("3");
    expect(atZero.pgf.tailSum.exact).toBe(atZero.mean.exact);
    const atOne = law(finiteDistribution(input, "0", "1/2", "1"));
    expect(atOne.pgf.available && atOne.pgf.value.exact).toBe("1");
    expect(atOne.secondMoment.exact).toBe("24/5");
    expect(atOne.variance.exact).toBe("39/25");
  });
  it("labels large count PGF support as a lab limit without invalidating the finite law", () => {
    const result = law(finiteDistribution(rows([30], [1])));
    expect(result.mean.exact).toBe("30");
    expect(result.variance.exact).toBe("0");
    expect(result.pgf.available).toBe(false);
    if (!result.pgf.available) expect(result.pgf.reason).toContain("finite law is still valid");
  });
  it("does not parse hidden transformation parameters for another selected rule", () => {
    const input = distributionPreset("signed").rows;
    expect(transformedDistribution(input, "square", "1/", "1/").ok).toBe(true);
    expect(transformedDistribution(input, "cap", "2", "1/").ok).toBe(true);
    expect(transformedDistribution(input, "affine", "2", "1/").ok).toBe(false);
  });
  it("does not mutate a frozen public input or share preset row objects", () => {
    const input = distributionPreset("signed").rows;
    input.forEach(Object.freeze);
    Object.freeze(input);
    expect(finiteDistribution(input).ok).toBe(true);
    expect(independentCopySum(input).ok).toBe(true);
    const first = distributionPreset("signed"),
      second = distributionPreset("signed");
    first.rows[0].value = "999";
    expect(second.rows[0].value).toBe("-1");
  });
});

describe("exact binomial construction", () => {
  it.each(Array.from({ length: 9 }, (_, n) => n))("matches all labeled Bernoulli outcomes for n=%s", (n) => {
    for (const numerator of [0, 1, 2, 3, 4]) {
      const p = numerator / 4,
        outcomes = new Map<number, number>();
      for (let mask = 0; mask < 2 ** n; mask++) {
        let k = 0,
          weight = 1;
        for (let i = 0; i < n; i++) {
          const success = (mask >> i) & 1;
          k += success;
          weight *= success ? p : 1 - p;
        }
        outcomes.set(k, (outcomes.get(k) ?? 0) + weight);
      }
      const result = law(binomialDistribution(String(n), `${numerator}/4`));
      expect(numeric(result.mean.exact)).toBeCloseTo(n * p, 12);
      expect(numeric(result.variance.exact)).toBeCloseTo(n * p * (1 - p), 12);
      for (const point of result.points)
        expect(numeric(point.probability.exact)).toBeCloseTo(outcomes.get(numeric(point.value.exact))!, 12);
      expect(result.points.every((point) => numeric(point.probability.exact) > 0)).toBe(true);
      if (!result.pgf.available) throw new Error("Binomial counts must have a PGF");
      expect(result.pgf.tailSum.exact).toBe(result.mean.exact);
      expect(numeric(result.pgf.value.exact)).toBeCloseTo((1 - p + p / 2) ** n, 12);
      expect(numeric(result.pgf.factorialSecond.exact)).toBeCloseTo(n * (n - 1) * p * p, 12);
    }
  });
  it("keeps zero trials and degenerate success endpoints honest", () => {
    expect(law(binomialDistribution("0", "1/3")).points.map((x) => x.value.exact)).toEqual(["0"]);
    expect(law(binomialDistribution("12", "0")).points.map((x) => x.value.exact)).toEqual(["0"]);
    expect(law(binomialDistribution("12", "1")).points.map((x) => x.value.exact)).toEqual(["12"]);
  });
});

describe("bounded source validation", () => {
  it.each([
    "",
    "1/",
    "-",
    "1/0",
    "1e5",
    "2**3",
    "sqrt(2)",
    "1/2/3",
    "1\n/2",
    "1/0000000",
    "10001",
    "999999999999999999999999999999999999",
  ])("rejects invalid value%j without throwing from analysis", (source) => {
    expect(finiteDistribution([{ id: "x", value: source, weight: "1" }]).ok).toBe(false);
    expect(() => parseDistributionNumber(source)).toThrow();
  });
  it.each(["-1", "1/0", "1/", "NaN"])("rejects invalid weights%j", (weight) => {
    expect(finiteDistribution([{ id: "x", value: "0", weight }]).ok).toBe(false);
  });
  it("requires positive total mass and distinct bounded row identities", () => {
    expect(finiteDistribution(rows([0, 1], [0, 0])).ok).toBe(false);
    expect(
      finiteDistribution([
        { id: "a", value: "0", weight: "1" },
        { id: "a", value: "1", weight: "1" },
      ]).ok,
    ).toBe(false);
    expect(finiteDistribution([]).ok).toBe(false);
    expect(finiteDistribution(rows(Array(13).fill(0), Array(13).fill(1))).ok).toBe(false);
  });
  it.each(["0", "-1/2", "1.1", "1/"])("rejects invalid lower-quantile levels%j", (level) => {
    expect(finiteDistribution(distributionPreset("signed").rows, "0", level).ok).toBe(false);
  });
  it.each(["", "13", "-1", "1/2", "2.0", "999999"])("rejects invalid trial counts%j", (count) => {
    expect(binomialDistribution(count, "1/2").ok).toBe(false);
  });
  it.each(["-1/2", "3/2", "1/", "NaN"])("rejects invalid success probabilities%j", (p) => {
    expect(binomialDistribution("4", p).ok).toBe(false);
  });
});
