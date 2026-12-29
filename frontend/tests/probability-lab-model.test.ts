import { describe, expect, it } from "vitest";
import {
  MAX_PROBABILITY_ATOMS,
  PROBABILITY_PRESETS,
  evaluateFiniteProbability,
  parseAtomWeight,
  parseProbabilityPrediction,
  probabilityPreset,
  probabilityPresetForTopic,
  type ExactProbabilityValue,
  type ProbabilityAtom,
} from "@/lib/probability-lab";

function evaluated(atoms: readonly ProbabilityAtom[]) {
  const result = evaluateFiniteProbability(atoms);
  if (!result.ok) throw new Error(result.error);
  return result;
}
function expectFraction(actual: ExactProbabilityValue, numerator: number, denominator: number) {
  expect(BigInt(actual.numerator) * BigInt(denominator)).toBe(BigInt(numerator) * BigInt(actual.denominator));
  expect(actual.approximate).toBeCloseTo(numerator / denominator, 13);
}
const atom = (id: number, weight: string, inA: boolean, inB: boolean): ProbabilityAtom => ({
  id: `id-${id}`,
  label: `Outcome ${id}`,
  weight,
  inA,
  inB,
});

describe("exact weighted finite sample spaces", () => {
  it("calculates the independently derived 1,000-item inspection table in both directions", () => {
    const result = evaluated(probabilityPreset("rare-evidence").atoms);
    expect(result.totalWeight.exact).toBe("1000");
    expectFraction(result.a, 10, 1000);
    expectFraction(result.b, 108, 1000);
    expectFraction(result.intersection, 9, 1000);
    expect(result.aGivenB).toMatchObject({
      defined: true,
      value: { exact: "1/12" },
    });
    expect(result.bGivenA).toMatchObject({
      defined: true,
      value: { exact: "9/10" },
    });
    expect(result.independent).toBe(false);
    expect(result.conditionedOnB.map((outcome) => outcome.probability.exact)).toEqual(["1/12", "11/12"]);
    expectFraction(result.union, 109, 1000);
  });
  it("compares independence exactly, including a tiny departure hidden by rounded percentages", () => {
    const base = probabilityPreset("independent").atoms;
    const exactDecimal = base.map((value, index) => ({
      ...value,
      weight: ["0.1", "0.2", "0.2", "0.4"][index]!,
    }));
    const result = evaluated(exactDecimal);
    expect(result.independent).toBe(true);
    expect(result.intersection.exact).toBe("1/9");
    expect(
      evaluated(exactDecimal.map((value, index) => (index === 3 ? { ...value, weight: "0.400001" } : value)))
        .independent,
    ).toBe(false);
  });
  it("normalizes rational weights and remains unchanged by a common scaling factor", () => {
    const base = probabilityPreset("independent").atoms;
    const fractions = evaluated(
      base.map((value, index) => ({
        ...value,
        weight: ["1/2", "1/4", "3/4", "1"][index]!,
      })),
    );
    const tickets = evaluated(
      base.map((value, index) => ({
        ...value,
        weight: ["6", "3", "9", "12"][index]!,
      })),
    );
    expect(fractions.totalWeight.exact).toBe("5/2");
    for (const key of ["a", "b", "intersection", "union", "notA", "notB", "product"] as const)
      expect(fractions[key]).toEqual(tickets[key]);
    expect(fractions.aGivenB).toEqual(tickets.aGivenB);
    expect(fractions.independent).toBe(tickets.independent);
    expect(fractions.regions.map((region) => region.probability)).toEqual(
      tickets.regions.map((region) => region.probability),
    );
  });
  it("distinguishes zero-probability conditioning from a conditional probability of zero", () => {
    const zeroEvidence = evaluated(probabilityPreset("zero-evidence").atoms);
    expect(zeroEvidence.b.exact).toBe("0");
    expect(zeroEvidence.aGivenB).toMatchObject({
      defined: false,
      reason: expect.stringContaining("P(B) = 0"),
    });
    expect(zeroEvidence.conditionedOnB).toEqual([]);
    expect(zeroEvidence.independent).toBe(true);
    expect(zeroEvidence.bGivenA).toMatchObject({
      defined: true,
      value: { exact: "0" },
    });
    const disjoint = evaluated(probabilityPreset("disjoint").atoms);
    expect(disjoint.aGivenB).toMatchObject({
      defined: true,
      value: { exact: "0" },
    });
    expect(disjoint.independent).toBe(false);
  });
  it("handles empty, certain and identical events with positive total mass", () => {
    const none = evaluated([atom(1, "2", false, true), atom(2, "1", false, false)]);
    expect(none.a.exact).toBe("0");
    expect(none.aGivenB).toMatchObject({
      defined: true,
      value: { exact: "0" },
    });
    expect(none.bGivenA.defined).toBe(false);
    expect(none.independent).toBe(true);
    const certain = evaluated([atom(1, "2", true, true), atom(2, "1", true, false)]);
    expect(certain.a.exact).toBe("1");
    expect(certain.aGivenB).toMatchObject({
      defined: true,
      value: { exact: "1" },
    });
    expect(certain.independent).toBe(true);
    expect(evaluated([atom(1, "1", true, true), atom(2, "1", false, false)]).independent).toBe(false);
  });
  it("rejects impossible total normalization and invalid outcome identities or membership", () => {
    expect(evaluateFiniteProbability([])).toMatchObject({ ok: false });
    expect(
      evaluateFiniteProbability(
        Array.from({ length: MAX_PROBABILITY_ATOMS + 1 }, (_, i) => atom(i, "1", false, false)),
      ),
    ).toMatchObject({ ok: false });
    expect(evaluateFiniteProbability([atom(1, "0", true, false)])).toMatchObject({
      ok: false,
      error: expect.stringContaining("Total weight must be positive"),
    });
    for (const invalid of [
      [atom(1, "1", true, false), atom(1, "2", false, true)],
      [{ ...atom(1, "1", true, false), label: "  " }],
      [atom(1, "1", true, false), { ...atom(2, "1", false, true), label: "Outcome 1" }],
      [{ ...atom(1, "1", true, false), label: "x".repeat(61) }],
      [{ ...atom(1, "1", true, false), inA: "true" }],
      [{ ...atom(1, "1", true, false), weight: null }],
    ])
      expect(evaluateFiniteProbability(invalid as ProbabilityAtom[])).toMatchObject({ ok: false });
  });
  it("does not mutate input and keeps bounded fractions serializable with finite previews", () => {
    const scene = Object.freeze(
      Array.from({ length: 12 }, (_, index) =>
        Object.freeze(
          atom(
            index,
            `9999999/${[999999937, 999999929, 999999893, 999999883, 999999797, 999999761][index % 6]}`,
            index % 2 === 0,
            index % 3 === 0,
          ),
        ),
      ),
    );
    const before = JSON.stringify(scene);
    const result = evaluated(scene);
    expect(JSON.stringify(scene)).toBe(before);
    expect(JSON.stringify(result)).not.toMatch(/NaN|Infinity|undefined/);
    for (const value of [result.a, result.b, result.product, ...result.atoms.map((item) => item.probability)])
      expect(Number.isFinite(value.approximate)).toBe(true);
  });
  it("matches an independent ticket-enumeration oracle across 1,664 small weighted event pairs", () => {
    let checked = 0;
    for (let code = 1; code < 27; code += 1) {
      const weights = [code % 3, Math.floor(code / 3) % 3, Math.floor(code / 9) % 3];
      for (let aMask = 0; aMask < 8; aMask += 1)
        for (let bMask = 0; bMask < 8; bMask += 1) {
          const scene = weights.map((value, index) =>
            atom(index, String(value), Boolean(aMask & (1 << index)), Boolean(bMask & (1 << index))),
          );
          // Expand relative integer weights into equally likely tickets, independently of rational arithmetic.
          const tickets = scene.flatMap((outcome, index) =>
            Array.from({ length: weights[index]! }, () => outcome),
          );
          const a = tickets.filter((outcome) => outcome.inA).length;
          const b = tickets.filter((outcome) => outcome.inB).length;
          const both = tickets.filter((outcome) => outcome.inA && outcome.inB).length;
          const result = evaluated(scene);
          expectFraction(result.a, a, tickets.length);
          expectFraction(result.b, b, tickets.length);
          expectFraction(result.intersection, both, tickets.length);
          expectFraction(result.union, a + b - both, tickets.length);
          expect(result.independent).toBe(both * tickets.length === a * b);
          if (b > 0 && result.aGivenB.defined) expectFraction(result.aGivenB.value, both, b);
          else expect(result.aGivenB.defined).toBe(false);
          expect(result.regions.reduce((sum, region) => sum + region.probability.approximate, 0)).toBeCloseTo(
            1,
            13,
          );
          checked += 1;
        }
    }
    expect(checked).toBe(1664);
  });
});

describe("bounded exact weight input", () => {
  it.each([
    "",
    " ",
    "-1",
    "NaN",
    "Infinity",
    "1e3",
    "1/0",
    "1/-2",
    "1.",
    "1/",
    "1/2/3",
    "2+2",
    "0.0000001",
    "1000001",
    "1000000000/1",
    "1/1000000000",
    "1".repeat(33),
  ])("rejects invalid or partial weight %j", (source) => {
    expect(() => parseAtomWeight(source)).toThrow();
    expect(evaluateFiniteProbability([atom(1, source, true, true)])).toMatchObject({ ok: false });
  });
  it.each([
    [".25", "1/4"],
    ["0.100000", "1/10"],
    [" 6 / 8 ", "3/4"],
    ["0/27", "0"],
    ["1000000", "1000000"],
  ])("normalizes %s to %s", (source, expected) => {
    expect(parseAtomWeight(source!).exact).toBe(expected);
  });
  it("compares exact predictions and rejects values outside the probability interval", () => {
    expect(parseProbabilityPrediction("2/4").exact).toBe("1/2");
    expect(parseProbabilityPrediction("0.5").exact).toBe("1/2");
    expect(() => parseProbabilityPrediction("1.000001")).toThrow("between 0 and 1");
  });
  it("keeps preset copies independent and maps only recognized lesson strings", () => {
    for (const preset of PROBABILITY_PRESETS) expect(evaluateFiniteProbability(preset.atoms).ok).toBe(true);
    const copy = probabilityPreset("independent");
    copy.atoms[0]!.weight = "999";
    expect(probabilityPreset("independent").atoms[0]!.weight).toBe("1");
    expect(probabilityPresetForTopic("conditional-probability")).toBe("dependent");
    expect(probabilityPresetForTopic("bayes-theorem-and-odds")).toBe("rare-evidence");
    for (const invalid of [
      null,
      "unknown",
      ["conditional-probability"],
      { topic: "conditional-probability" },
    ])
      expect(probabilityPresetForTopic(invalid)).toBe("independent");
  });
});
