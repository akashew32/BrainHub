import { describe, expect, it } from "vitest";
import {
  analyzeBoundedCompositions,
  analyzeCapacityThreshold,
  analyzeMarkedIncidences,
  compareCountPrediction,
  ConstrainedCountingError,
  COUNT_WITNESS_LIMIT,
  type CompositionInput,
} from "@/lib/constrained-counting-lab";
import { constrainedCountingDefaults } from "@/lib/constrained-counting-lab-types";

const tuples = <T>(alphabet: readonly T[], length: number): T[][] =>
  length === 0
    ? [[]]
    : tuples(alphabet, length - 1).flatMap((prefix) => alphabet.map((value) => [...prefix, value]));
const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);
function boundedVectors(bounds: readonly { lower: number; upper: number }[]): number[][] {
  if (!bounds.length) return [[]];
  const [first, ...rest] = bounds;
  if (first.lower > first.upper) return [];
  return Array.from({ length: first.upper - first.lower + 1 }, (_, i) => first.lower + i).flatMap((value) =>
    boundedVectors(rest).map((tail) => [value, ...tail]),
  );
}
const asInput = (total: number, bounds: readonly { lower: number; upper: number }[]): CompositionInput => ({
  total: String(total),
  bounds: bounds.map(({ lower, upper }) => ({ lower: String(lower), upper: String(upper) })),
});
const factorial = (n: number) =>
  Array.from({ length: n }, (_, i) => BigInt(i + 1)).reduce((a, b) => a * b, 1n);
const binomialByFactorials = (n: number, k: number) => factorial(n) / (factorial(k) * factorial(n - k));

describe("exact bounded-allocation constructions", () => {
  it("matches direct tuple enumeration for 3,304 small bounded composition cases", () => {
    const twoOptions = tuples([0, 1, 2, 3], 2).map(([lower, upper]) => ({ lower, upper }));
    const threeOptions = [
      { lower: 0, upper: 0 },
      { lower: 0, upper: 1 },
      { lower: 0, upper: 2 },
      { lower: 1, upper: 1 },
      { lower: 1, upper: 2 },
      { lower: 2, upper: 2 },
    ];
    let cases = 0;
    for (const [count, options] of [
      [2, twoOptions],
      [3, threeOptions],
    ] as const)
      for (const bounds of tuples(options, count)) {
        const vectors = boundedVectors(bounds);
        for (let total = 0; total <= 6; total++) {
          const expected = vectors.filter((vector) => sum(vector) === total);
          const input = asInput(total, bounds),
            before = structuredClone(input);
          const value = analyzeBoundedCompositions(input);
          expect(value.count).toBe(String(expected.length));
          expect(input).toEqual(before);
          expect(value.sampleComplete).toBe(true);
          expect(new Set(value.witnesses.map((vector) => vector.join(",")))).toEqual(
            new Set(expected.map((vector) => vector.join(","))),
          );
          if (bounds.some((bound) => bound.lower > bound.upper)) {
            expect(value.dpCount).toBeNull();
            expect(value.inclusionCount).toBeNull();
            expect(value.terms).toEqual([]);
          } else {
            expect(value.dpCount).toBe(value.inclusionCount);
            expect(value.count).toBe(value.dpCount);
          }
          cases++;
        }
      }
    expect(cases).toBe(3304);
  });
  it("checks every displayed inclusion intersection against actual unrestricted vectors", () => {
    const defaults = constrainedCountingDefaults().compositions;
    const value = analyzeBoundedCompositions({
      total: defaults.total,
      bounds: defaults.lower
        .slice(0, defaults.boxes)
        .map((lower, i) => ({ lower, upper: defaults.upper[i] })),
    });
    const caps = value.bounds.map((bound) => bound.upper - bound.lower);
    const universe = tuples(
      Array.from({ length: value.translatedTotal + 1 }, (_, i) => i),
      caps.length,
    ).filter((vector) => sum(vector) === value.translatedTotal);
    let alternating = 0n;
    for (const term of value.terms) {
      const intersection = universe.filter((vector) =>
        term.boxes.every((box) => vector[box - 1] >= caps[box - 1] + 1),
      );
      expect(term.count).toBe(String(intersection.length));
      expect(term.shift).toBe(sum(term.boxes.map((box) => caps[box - 1] + 1)));
      expect(term.remaining).toBe(value.translatedTotal - term.shift);
      expect(term.signedCount).toBe(String(BigInt(intersection.length) * (term.sign === "+" ? 1n : -1n)));
      alternating += BigInt(term.signedCount);
    }
    expect(String(alternating)).toBe(value.count);
    expect(value.witnesses).toHaveLength(COUNT_WITNESS_LIMIT);
    expect(value.sampleComplete).toBe(false);
    expect(value.prefixCounts).toHaveLength(caps.length + 1);
    expect(value.prefixCounts.at(-1)).toBe(value.count);
  });
  it("handles zero total, excessive lower sums, exhausted upper sums and empty ranges distinctly", () => {
    expect(analyzeBoundedCompositions(asInput(0, [{ lower: 0, upper: 3 }])).witnesses).toEqual([[0]]);
    const lower = analyzeBoundedCompositions(asInput(1, [{ lower: 2, upper: 3 }]));
    expect(lower).toMatchObject({
      count: "0",
      translatedTotal: -1,
      dpCount: "0",
      inclusionCount: "0",
      prefixCounts: [],
    });
    expect(lower.terms.every((term) => term.count === "0")).toBe(true);
    expect(analyzeBoundedCompositions(asInput(5, [{ lower: 0, upper: 2 }])).count).toBe("0");
    expect(analyzeBoundedCompositions(asInput(4, [{ lower: 3, upper: 2 }]))).toMatchObject({
      count: "0",
      emptyRange: 1,
      inclusionCount: null,
      dpCount: null,
      witnesses: [],
      sampleComplete: true,
    });
  });
  it("accepts the largest valid composition dimensions and gives a bounded genuine witness sample", () => {
    const value = analyzeBoundedCompositions(
      asInput(
        120,
        Array.from({ length: 6 }, () => ({ lower: 0, upper: 120 })),
      ),
    );
    expect(BigInt(value.count)).toBe(binomialByFactorials(125, 5));
    expect(value.witnesses).toHaveLength(COUNT_WITNESS_LIMIT);
    expect(value.sampleComplete).toBe(false);
    expect(value.terms).toHaveLength(64);
    expect(
      value.witnesses.every(
        (vector) => vector.length === 6 && sum(vector) === 120 && vector.every((x) => x >= 0 && x <= 120),
      ),
    ).toBe(true);
    expect(JSON.stringify(value).length).toBeLessThan(25000);
  });
});

describe("two decompositions of marked-subset incidences", () => {
  it("matches actual subsets and distinguished labels in 240 small parameter cases", () => {
    let cases = 0;
    for (let n = 0; n <= 7; n++)
      for (let k = 0; k <= n + 1; k++)
        for (let m = 0; m <= n; m++) {
          const subsets = tuples([0, 1], n)
            .filter((bits) => sum(bits) === k)
            .map((bits) => bits.flatMap((bit, i) => (bit ? [i + 1] : [])));
          const pairs = subsets.flatMap((subset) =>
            subset.filter((label) => label <= m).map((label) => ({ subset, label })),
          );
          const value = analyzeMarkedIncidences({
            universe: String(n),
            subsetSize: String(k),
            marked: String(m),
          });
          expect(value.count).toBe(String(pairs.length));
          expect(value.subsetFirstCount).toBe(value.markFirstCount);
          for (const row of value.rows) {
            const grouped = subsets.filter(
              (subset) => subset.filter((label) => label <= m).length === row.markedInside,
            );
            expect(row.subsets).toBe(String(grouped.length));
            expect(row.incidences).toBe(String(grouped.length * row.markedInside));
          }
          const all = new Set(pairs.map(({ subset, label }) => `${subset.join(",")}:${label}`));
          const shown = value.witnesses.map(({ subset, markedLabel, markedInside }) => {
            expect(subset).toHaveLength(k);
            expect(markedInside).toBe(subset.filter((label) => label <= m).length);
            return `${subset.join(",")}:${markedLabel}`;
          });
          expect(new Set(shown).size).toBe(shown.length);
          expect(shown.every((key) => all.has(key))).toBe(true);
          expect(shown).toHaveLength(Math.min(COUNT_WITNESS_LIMIT, pairs.length));
          expect(value.sampleComplete).toBe(pairs.length <= COUNT_WITNESS_LIMIT);
          if (value.sampleComplete) expect(new Set(shown)).toEqual(all);
          cases++;
        }
    expect(cases).toBe(240);
  });
  it("keeps a beyond-safe-integer result exact and supports exact prediction comparison", () => {
    const value = analyzeMarkedIncidences({ universe: "60", subsetSize: "30", marked: "60" });
    const exact = 30n * binomialByFactorials(60, 30);
    expect(exact).toBeGreaterThan(BigInt(Number.MAX_SAFE_INTEGER));
    expect(value.count).toBe(String(exact));
    expect(compareCountPrediction(String(exact), value.count)).toMatchObject({
      kind: "compared",
      agrees: true,
    });
    expect(compareCountPrediction(String(exact + 1n), value.count)).toMatchObject({
      kind: "compared",
      agrees: false,
    });
    expect(value.witnesses).toHaveLength(COUNT_WITNESS_LIMIT);
    expect(value.sampleComplete).toBe(false);
    expect(JSON.stringify(value).length).toBeLessThan(25000);
  });
  it("handles an empty universe and empty or unavailable subset sizes without negative binomial indices", () => {
    expect(analyzeMarkedIncidences({ universe: "0", subsetSize: "0", marked: "0" })).toMatchObject({
      count: "0",
      rows: [{ markedInside: 0, subsets: "1", incidences: "0" }],
      witnesses: [],
      sampleComplete: true,
    });
    expect(analyzeMarkedIncidences({ universe: "3", subsetSize: "0", marked: "2" }).count).toBe("0");
    expect(analyzeMarkedIncidences({ universe: "3", subsetSize: "4", marked: "2" }).count).toBe("0");
    expect(analyzeMarkedIncidences({ universe: "3", subsetSize: "3", marked: "0" }).count).toBe("0");
  });
});

describe("sharp finite capacity thresholds", () => {
  it("checks every load vector in 666 small capacity/inspected-total cases", () => {
    let cases = 0;
    for (let count = 1; count <= 4; count++)
      for (const capacities of tuples([0, 1, 2], count)) {
        const vectors = boundedVectors(capacities.map((upper) => ({ lower: 0, upper })));
        const maximum = sum(capacities);
        for (let total = 0; total <= maximum + 1; total++) {
          const matching = vectors.filter((vector) => sum(vector) === total);
          const value = analyzeCapacityThreshold({
            objects: String(total),
            capacities: capacities.map(String),
          });
          expect(value.count).toBe(String(maximum + 1));
          expect(value.justBelow).toEqual(capacities);
          expect(sum(value.justBelow)).toBe(maximum);
          expect(value.avoidingLoadCount).toBe(String(matching.length));
          expect(value.forced).toBe(matching.length === 0);
          if (value.inspectedAvoiding) {
            expect(sum(value.inspectedAvoiding)).toBe(total);
            expect(value.inspectedAvoiding.every((load, i) => load <= capacities[i])).toBe(true);
            expect(value.inspectedViolation).toBeNull();
          } else {
            expect(value.inspectedViolation).not.toBeNull();
            expect(sum(value.inspectedViolation!)).toBe(total);
            expect(value.inspectedViolation!.some((load, i) => load > capacities[i])).toBe(true);
          }
          cases++;
        }
      }
    expect(cases).toBe(666);
  });
  it("covers one zero-capacity category and the maximal allowed capacity and total inputs", () => {
    expect(analyzeCapacityThreshold({ objects: "0", capacities: ["0"] })).toMatchObject({
      count: "1",
      forced: false,
      avoidingLoadCount: "1",
      inspectedAvoiding: [0],
    });
    expect(analyzeCapacityThreshold({ objects: "1", capacities: ["0"] })).toMatchObject({
      count: "1",
      forced: true,
      avoidingLoadCount: "0",
      inspectedViolation: [1],
    });
    expect(analyzeCapacityThreshold({ objects: "720", capacities: Array(6).fill("120") })).toMatchObject({
      count: "721",
      forced: false,
      avoidingLoadCount: "1",
      inspectedAvoiding: Array(6).fill(120),
    });
    expect(analyzeCapacityThreshold({ objects: "800", capacities: Array(6).fill("120") })).toMatchObject({
      count: "721",
      forced: true,
      avoidingLoadCount: "0",
      inspectedViolation: [120, 120, 120, 120, 120, 200],
    });
  });
});

describe("bounded raw grammar and nonmutation", () => {
  it.each(["", " ", "-", "-1", "1/", "1/2", "1.0", "1e2", "+2", "Infinity", "NaN", "0000", "1".repeat(13)])(
    "rejects raw %j without replacing the caller's partial string",
    (raw) => {
      const input = { total: raw, bounds: [{ lower: "0", upper: "2" }] },
        before = structuredClone(input);
      expect(() => analyzeBoundedCompositions(input)).toThrow(ConstrainedCountingError);
      expect(input).toEqual(before);
      try {
        analyzeBoundedCompositions(input);
      } catch (error) {
        expect((error as ConstrainedCountingError).field).toBe("composition-total");
      }
    },
  );
  it("preserves padded whole-number spelling and refuses excessive dimensions or out-of-range parameters", () => {
    const input = { total: " 003 ", bounds: [{ lower: "000", upper: " 003 " }] },
      before = structuredClone(input);
    expect(analyzeBoundedCompositions(input).witnesses).toEqual([[3]]);
    expect(input).toEqual(before);
    for (const bounds of [[], Array(7).fill({ lower: "0", upper: "1" }), Array(2), [null]])
      expect(() => analyzeBoundedCompositions({ total: "0", bounds } as CompositionInput)).toThrow(
        ConstrainedCountingError,
      );
    expect(() => analyzeBoundedCompositions({ total: "121", bounds: [{ lower: "0", upper: "1" }] })).toThrow(
      /120/,
    );
    expect(() => analyzeMarkedIncidences({ universe: "3", subsetSize: "2", marked: "4" })).toThrow(/subset/);
    expect(() => analyzeMarkedIncidences({ universe: "61", subsetSize: "2", marked: "0" })).toThrow(/60/);
    expect(() => analyzeCapacityThreshold({ objects: "801", capacities: ["1"] })).toThrow(/800/);
    expect(() => analyzeCapacityThreshold({ objects: "1", capacities: [] })).toThrow(/six/);
    expect(() => analyzeCapacityThreshold({ objects: "1", capacities: Array(2) })).toThrow(
      ConstrainedCountingError,
    );
  });
  it("leaves an optional prediction blank, retains raw spelling, and rejects incomplete or overlong counts", () => {
    expect(compareCountPrediction("  ", "0")).toEqual({ kind: "omitted" });
    expect(compareCountPrediction(" 00043 ", "43")).toEqual({
      kind: "compared",
      raw: " 00043 ",
      agrees: true,
    });
    for (const prediction of ["1/", "-1", "1e2", "2.0", "9".repeat(25), " ".repeat(29)])
      expect(() => compareCountPrediction(prediction, "0")).toThrow(ConstrainedCountingError);
  });
});
