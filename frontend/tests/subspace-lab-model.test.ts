import { describe, expect, it } from "vitest";
import {
  analyzeSubspaces,
  SubspaceLabError,
  subspaceEntryError,
  type Membership,
  type SubspaceAnalysis,
} from "@/lib/subspace-lab";
import { SUBSPACE_PRESETS, subspacePreset, type SubspaceInput } from "@/lib/subspace-lab-types";

// Certificate checking uses unreduced integer pairs and direct products, never
// the model's fraction implementation or its elimination routine.
type F = readonly [bigint, bigint];
const f = (value: string | number | bigint): F => {
  const [n, d = "1"] = String(value).split("/");
  return [BigInt(n), BigInt(d)];
};
const plus = (a: F, b: F): F => [a[0] * b[1] + b[0] * a[1], a[1] * b[1]];
const times = (a: F, b: F): F => [a[0] * b[0], a[1] * b[1]];
const equal = (a: F, b: F) => a[0] * b[1] === b[0] * a[1];
const dot = (a: readonly string[], b: readonly string[]) =>
  a.reduce((sum, value, i) => plus(sum, times(f(value), f(b[i]))), f(0));
const combination = (
  columns: readonly (readonly string[])[],
  coefficients: readonly string[],
  dimension: number,
) =>
  Array.from({ length: dimension }, (_, i) =>
    columns.reduce((sum, column, j) => plus(sum, times(f(column[i]), f(coefficients[j]))), f(0)),
  );
function checkMember(value: Membership, columns: readonly (readonly string[])[], target: readonly string[]) {
  if (value.inSpan) {
    expect(value.coefficients).toHaveLength(columns.length);
    combination(columns, value.coefficients, target.length).forEach((entry, i) =>
      expect(equal(entry, f(target[i]))).toBe(true),
    );
  } else {
    expect(value.separation.functional).toHaveLength(target.length);
    columns.forEach((column) => expect(equal(dot(value.separation.functional, column), f(0))).toBe(true));
    expect(equal(dot(value.separation.functional, target), f(1))).toBe(true);
  }
}
function checkCertificates(result: SubspaceAnalysis) {
  checkMember(result.membership, result.generators, result.target);
  checkMember(
    result.comparison.sumMembership,
    [...result.generators, ...result.otherGenerators],
    result.target,
  );
  expect(result.basis).toEqual(result.basisIndices.map((i) => result.generators[i - 1]));
  expect(result.relationBasis).toHaveLength(result.nullity);
  result.relationBasis.forEach((relation, index) => {
    combination(result.generators, relation, result.dimension).forEach((entry) =>
      expect(equal(entry, f(0))).toBe(true),
    );
    result.freeIndices.forEach((free, j) => expect(relation[free - 1]).toBe(index === j ? "1" : "0"));
  });
  expect(result.leftNullBasis).toHaveLength(result.dimension - result.rank);
  result.leftNullBasis.forEach((y) =>
    result.generators.forEach((column) => expect(equal(dot(y, column), f(0))).toBe(true)),
  );
  result.comparison.intersectionBasis.forEach((item) => {
    combination(result.generators, item.coefficientsA, result.dimension).forEach((entry, i) =>
      expect(equal(entry, f(item.vector[i]))).toBe(true),
    );
    combination(result.otherGenerators, item.coefficientsB, result.dimension).forEach((entry, i) =>
      expect(equal(entry, f(item.vector[i]))).toBe(true),
    );
  });
  result.comparison.sumBasis.forEach((item) =>
    expect(item.vector).toEqual(
      (item.family === "A" ? result.generators : result.otherGenerators)[item.index - 1],
    ),
  );
  const split = result.comparison.decomposition;
  if (split) {
    split.vectorA.forEach((entry, i) =>
      expect(equal(plus(f(entry), f(split.vectorB[i])), f(result.target[i]))).toBe(true),
    );
    combination(result.generators, split.coefficientsA, result.dimension).forEach((entry, i) =>
      expect(equal(entry, f(split.vectorA[i]))).toBe(true),
    );
    combination(result.otherGenerators, split.coefficientsB, result.dimension).forEach((entry, i) =>
      expect(equal(entry, f(split.vectorB[i]))).toBe(true),
    );
  }
}
const cross2 = (u: readonly number[], v: readonly number[]) => u[0] * v[1] - u[1] * v[0];
const cross3 = (u: readonly number[], v: readonly number[]) => [
  u[1] * v[2] - u[2] * v[1],
  u[2] * v[0] - u[0] * v[2],
  u[0] * v[1] - u[1] * v[0],
];
const nonzero = (vector: readonly number[]) => vector.some((value) => value !== 0);
const numericInput = (
  dimension: number,
  A: number[][],
  target: number[],
  B: number[][] = [],
): SubspaceInput => ({
  dimension,
  generators: A.map((v) => v.map(String)),
  target: target.map(String),
  otherGenerators: B.map((v) => v.map(String)),
});

describe("exact generated-subspace model", () => {
  it.each(SUBSPACE_PRESETS.map((_, i) => i))(
    "supplies valid independent certificates for preset %i",
    (index) => {
      const input = subspacePreset(index),
        before = structuredClone(input),
        result = analyzeSubspaces(input);
      checkCertificates(result);
      expect(input).toEqual(before);
      expect(result.steps.length).toBeLessThanOrEqual(21);
      expect(JSON.stringify(result).length).toBeLessThan(100000);
    },
  );
  it("selects actual original generators and describes coefficient dependence separately", () => {
    const result = analyzeSubspaces(subspacePreset(0));
    expect(result).toMatchObject({
      rank: 2,
      nullity: 1,
      independent: false,
      spansAmbient: false,
      basisIndices: [1, 2],
      basis: [
        ["1", "0", "1"],
        ["0", "1", "1"],
      ],
      relationBasis: [["-1", "-1", "1"]],
      membership: { inSpan: true, coefficients: ["2", "-1", "0"] },
    });
    expect(result.rowBasis).toEqual([
      ["1", "0", "1"],
      ["0", "1", "1"],
    ]);
    expect(result.comparison).toMatchObject({
      otherRank: 1,
      sumDimension: 3,
      intersectionDimension: 0,
      direct: true,
      sumIsAmbient: true,
      decomposition: { uniqueVectors: true },
    });
  });
  it("gives an exact separating functional and still decomposes the target in a larger sum", () => {
    const result = analyzeSubspaces(subspacePreset(1));
    expect(result.membership.inSpan).toBe(false);
    expect(result.comparison.sumMembership.inSpan).toBe(true);
    expect(result.comparison.decomposition).toMatchObject({
      vectorA: ["1", "1", "2"],
      vectorB: ["0", "0", "-2"],
      uniqueVectors: true,
    });
    checkCertificates(result);
  });
  it("constructs the actual intersection with witnesses on both sides", () => {
    const result = analyzeSubspaces(subspacePreset(2));
    expect(result.comparison).toMatchObject({
      sumDimension: 3,
      intersectionDimension: 1,
      direct: false,
      sumIsAmbient: true,
    });
    expect(result.comparison.intersectionBasis).toEqual([
      { vector: ["0", "1", "0"], coefficientsA: ["0", "1"], coefficientsB: ["1", "0"] },
    ]);
    checkCertificates(result);
  });
  it("retains exact nonterminating fractions in unique basis coordinates", () => {
    const result = analyzeSubspaces(subspacePreset(3));
    expect(result.membership).toEqual({ inSpan: true, coefficients: ["6/5", "2/5"], separation: null });
    expect(result.quotientDimension).toBe(0);
  });
  it("distinguishes the empty independent list from a dependent list containing zero", () => {
    const empty = analyzeSubspaces(numericInput(2, [], [0, 0]));
    expect(empty).toMatchObject({
      rank: 0,
      nullity: 0,
      independent: true,
      basis: [],
      relationBasis: [],
      membership: { inSpan: true, coefficients: [] },
      leftNullBasis: [
        ["1", "0"],
        ["0", "1"],
      ],
    });
    const zeroVector = analyzeSubspaces(numericInput(2, [[0, 0]], [0, 0]));
    expect(zeroVector).toMatchObject({
      rank: 0,
      nullity: 1,
      independent: false,
      basis: [],
      relationBasis: [["1"]],
      membership: { inSpan: true, coefficients: ["0"] },
    });
    const outside = analyzeSubspaces(numericInput(2, [], [0, 1]));
    expect(outside.membership.inSpan).toBe(false);
    checkCertificates(outside);
  });
  it("does not confuse vector-pair uniqueness with unique generator coefficients", () => {
    const result = analyzeSubspaces(
      numericInput(
        2,
        [
          [1, 0],
          [2, 0],
        ],
        [3, 4],
        [
          [0, 1],
          [0, 2],
        ],
      ),
    );
    expect(result.nullity).toBe(1);
    expect(result.comparison).toMatchObject({
      otherRank: 1,
      direct: true,
      intersectionDimension: 0,
      decomposition: { uniqueVectors: true, vectorA: ["3", "0"], vectorB: ["0", "4"] },
    });
  });
  it("normalizes signs and zeros in output while keeping input spelling intact", () => {
    const input: SubspaceInput = {
      dimension: 1,
      generators: [[" +2/-4 "]],
      otherGenerators: [],
      target: ["-0"],
    };
    const before = structuredClone(input),
      result = analyzeSubspaces(input);
    expect(result.generators).toEqual([["-1/2"]]);
    expect(result.target).toEqual(["0"]);
    expect(input).toEqual(before);
  });
  it.each(["", " ", "1/", "1/0", "1/-0", "0.5", "1e3", "sqrt(2)", "1+2", "1 /2", "1000000", "9".repeat(25)])(
    "rejects invalid raw input %s without inventing a value",
    (value) => {
      const input: SubspaceInput = {
        dimension: 1,
        generators: [[value]],
        otherGenerators: [],
        target: ["0"],
      };
      const before = structuredClone(input);
      expect(() => analyzeSubspaces(input)).toThrow(SubspaceLabError);
      expect(subspaceEntryError(value)).not.toBeNull();
      expect(input).toEqual(before);
      try {
        analyzeSubspaces(input);
      } catch (error) {
        expect((error as SubspaceLabError).field).toBe("A-0-0");
      }
    },
  );
  it.each([0, 5, 1.5, NaN, Infinity])("rejects unsupported dimension %s", (dimension) => {
    expect(() => analyzeSubspaces({ ...subspacePreset(0), dimension })).toThrow(/dimension/);
  });
  it("rejects oversized, ragged or sparse generator/target lists before computation", () => {
    for (const change of [
      { generators: Array.from({ length: 5 }, () => ["1", "0"]) },
      { generators: [["1"]] },
      { target: ["0"] },
      { generators: Array(2) as string[][] },
      { target: Array(2) as string[] },
    ])
      expect(() => analyzeSubspaces({ ...numericInput(2, [[1, 0]], [0, 0]), ...change })).toThrow(
        SubspaceLabError,
      );
  });
  it("refuses excessive exact arithmetic while preserving valid raw fractions", () => {
    const denominators = [
      999983, 999979, 999961, 999959, 999953, 999931, 999917, 999907, 999883, 999863, 999853, 999809, 999773,
      999769, 999763, 999749,
    ];
    const input: SubspaceInput = {
      dimension: 4,
      generators: Array.from({ length: 4 }, (_, j) =>
        Array.from({ length: 4 }, (_, i) => `1/${denominators[4 * j + i]}`),
      ),
      otherGenerators: [],
      target: ["1", "2", "3", "4"],
    };
    const before = structuredClone(input);
    expect(() => analyzeSubspaces(input)).toThrow(/arithmetic budget/);
    expect(input).toEqual(before);
  });
  it("matches determinant and line collinearity oracles for all 729 small two-coordinate systems", () => {
    const vectors = [-1, 0, 1].flatMap((x) => [-1, 0, 1].map((y) => [x, y]));
    let cases = 0;
    for (const a of vectors)
      for (const b of vectors)
        for (const target of vectors) {
          const det = cross2(a, b),
            r = det !== 0 ? 2 : nonzero(a) || nonzero(b) ? 1 : 0;
          const direction = nonzero(a) ? a : b;
          const member = r === 2 || (r === 1 ? cross2(direction, target) === 0 : !nonzero(target));
          const result = analyzeSubspaces(numericInput(2, [a, b], target));
          expect(result.rank).toBe(r);
          expect(result.membership.inSpan).toBe(member);
          expect(result.basisIndices).toEqual(r === 2 ? [1, 2] : r === 1 ? [nonzero(a) ? 1 : 2] : []);
          checkCertificates(result);
          cases++;
        }
    expect(cases).toBe(729);
  });
  it("matches cross-product and scalar-triple-product membership oracles in all 512 binary 3D cases", () => {
    const vectors = Array.from({ length: 8 }, (_, mask) => [mask & 1, (mask >> 1) & 1, (mask >> 2) & 1]);
    let cases = 0;
    for (const a of vectors)
      for (const b of vectors)
        for (const target of vectors) {
          const normal = cross3(a, b),
            r = nonzero(normal) ? 2 : nonzero(a) || nonzero(b) ? 1 : 0;
          const direction = nonzero(a) ? a : b;
          const member =
            r === 2
              ? normal.reduce((sum, value, i) => sum + value * target[i], 0) === 0
              : r === 1
                ? !nonzero(cross3(direction, target))
                : !nonzero(target);
          const result = analyzeSubspaces(numericInput(3, [a, b], target));
          expect(result.rank).toBe(r);
          expect(result.membership.inSpan).toBe(member);
          checkCertificates(result);
          cases++;
        }
    expect(cases).toBe(512);
  });
  it("matches set-union and set-intersection oracles for all 64 pairs of coordinate subspaces", () => {
    let cases = 0;
    for (let a = 0; a < 8; a++)
      for (let b = 0; b < 8; b++) {
        const axes = (mask: number) => [0, 1, 2].filter((i) => Boolean(mask & (1 << i))),
          columns = (mask: number) => axes(mask).map((i) => [0, 1, 2].map((j) => (i === j ? 1 : 0)));
        const result = analyzeSubspaces(numericInput(3, columns(a), [1, 1, 1], columns(b)));
        expect(result.comparison.sumDimension).toBe(axes(a | b).length);
        expect(result.comparison.intersectionDimension).toBe(axes(a & b).length);
        expect(result.comparison.direct).toBe((a & b) === 0);
        for (const item of result.comparison.intersectionBasis)
          item.vector.forEach((entry, i) => {
            if (!(a & b & (1 << i))) expect(entry).toBe("0");
          });
        checkCertificates(result);
        cases++;
      }
    expect(cases).toBe(64);
  });
  it("checks thirty-two four-dimensional unique witnesses against independent determinant expansion and Cramer's rule", () => {
    const permutations = (values: number[]): number[][] =>
      values.length
        ? values.flatMap((value, i) =>
            permutations(values.filter((_, j) => i !== j)).map((tail) => [value, ...tail]),
          )
        : [[]];
    const orders = permutations([0, 1, 2, 3]);
    const determinant = (rows: number[][]) =>
      orders.reduce((total, order) => {
        let inversions = 0;
        order.forEach((value, i) =>
          order.slice(i + 1).forEach((later) => {
            if (value > later) inversions++;
          }),
        );
        return (
          total +
          (inversions % 2 ? -1 : 1) * order.reduce((product, column, row) => product * rows[row][column], 1)
        );
      }, 0);
    let seed = 479,
      checked = 0;
    const next = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return (seed % 3) - 1;
    };
    for (let attempt = 0; attempt < 200 && checked < 32; attempt++) {
      const rows = Array.from({ length: 4 }, () => Array.from({ length: 4 }, next)),
        denominator = determinant(rows);
      if (denominator === 0) continue;
      const target = [-2, 1, 3, 0],
        columns = rows[0].map((_, j) => rows.map((row) => row[j]));
      const result = analyzeSubspaces(numericInput(4, columns, target));
      expect(result.rank).toBe(4);
      expect(result.membership.inSpan).toBe(true);
      if (!result.membership.inSpan) throw new Error("An invertible generator matrix must span R4");
      result.membership.coefficients.forEach((value, column) => {
        const numerator = determinant(
          rows.map((row, i) => row.map((entry, j) => (j === column ? target[i] : entry))),
        );
        expect(equal(f(value), [BigInt(numerator), BigInt(denominator)])).toBe(true);
      });
      checkCertificates(result);
      checked++;
    }
    expect(checked).toBe(32);
  });
  it("replays every displayed exact row step on the full generator/target table", () => {
    for (let index = 0; index < SUBSPACE_PRESETS.length; index++) {
      const result = analyzeSubspaces(subspacePreset(index));
      let previous = result.steps[0].augmented.map((row) => row.map(f));
      for (const current of result.steps.slice(1)) {
        const next = previous.map((row) => [...row]);
        const swap = /^Exchange rows (\d) and (\d)$/.exec(current.label),
          scale = /^Multiply all of row (\d) by (.+)$/.exec(current.label),
          add = /^Add (.+) times row (\d) to row (\d)$/.exec(current.label);
        if (swap) {
          const a = Number(swap[1]) - 1,
            b = Number(swap[2]) - 1;
          [next[a], next[b]] = [next[b], next[a]];
        } else if (scale) {
          const row = Number(scale[1]) - 1;
          next[row] = next[row].map((value) => times(value, f(scale[2])));
        } else if (add) {
          const source = Number(add[2]) - 1,
            target = Number(add[3]) - 1;
          next[target] = next[target].map((value, j) => plus(value, times(f(add[1]), next[source][j])));
        } else throw new Error(`Unverifiable step: ${current.label}`);
        current.augmented.forEach((row, i) =>
          row.forEach((value, j) => expect(equal(next[i][j], f(value))).toBe(true)),
        );
        previous = next;
      }
    }
  });
});
