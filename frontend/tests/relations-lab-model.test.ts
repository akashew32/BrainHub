import { describe, expect, it } from "vitest";
import {
  analyzeFunction,
  analyzeRelation,
  closureAdditions,
  complementRelation,
  emptyRelation,
  inverseRelation,
  pairsOf,
  positivePath,
  relationClosure,
  relationExperimentForTopic,
  resizeRelation,
  transitiveClosure,
  type Relation,
} from "@/lib/relations-lab";

const key = (a: number, b: number) => `${a},${b}`;
function matrixFromMask(n: number, mask: number): boolean[][] {
  return Array.from({ length: n }, (_, a) =>
    Array.from({ length: n }, (_, b) => Boolean(mask & (1 << (a * n + b)))),
  );
}
// Independent oracle: relation properties are set inclusion/composition statements.
function propertyOracle(matrix: Relation) {
  const n = matrix.length,
    included = new Set<string>();
  for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) if (matrix[a][b]) included.add(key(a, b));
  const pairs = [...included].map((entry) => entry.split(",").map(Number));
  const composed = new Set<string>();
  for (const [a, b] of pairs) for (const [c, d] of pairs) if (b === c) composed.add(key(a, d));
  return {
    reflexive: Array.from({ length: n }, (_, a) => included.has(key(a, a))).every(Boolean),
    symmetric: pairs.every(([a, b]) => included.has(key(b, a))),
    antisymmetric: pairs.every(([a, b]) => a === b || !included.has(key(b, a))),
    transitive: [...composed].every((entry) => included.has(entry)),
  };
}
// Independent reachability oracle: union adjacency powers A,...,A^n.
// Any reachable distinct endpoint has a simple path of <=n-1 edges, and a
// positive return path has a simple cycle of <=n edges. No Floyd algorithm.
function powerReachability(matrix: Relation): boolean[][] {
  const n = matrix.length,
    adjacency = matrix.map((row) => row.map(Number));
  let power = adjacency.map((row) => [...row]);
  const union = emptyRelation(n);
  for (let length = 1; length <= n; length++) {
    for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) union[a][b] ||= power[a][b] > 0;
    const next = Array.from({ length: n }, () => Array<number>(n).fill(0));
    for (let a = 0; a < n; a++)
      for (let b = 0; b < n; b++) for (let c = 0; c < n; c++) next[a][b] += power[a][c] * adjacency[c][b];
    power = next;
  }
  return union;
}
// Independent partition oracle: undirected components, used only after the
// equivalence axioms have independently been verified.
function partitionOracle(matrix: Relation): number[][] {
  const remaining = new Set(Array.from({ length: matrix.length }, (_, a) => a));
  const classes: number[][] = [];
  while (remaining.size) {
    const seed = [...remaining][0],
      component = new Set([seed]),
      queue = [seed];
    for (let i = 0; i < queue.length; i++)
      for (const b of [...remaining])
        if (matrix[queue[i]][b] && !component.has(b)) {
          component.add(b);
          queue.push(b);
        }
    const members = [...component].sort((a, b) => a - b);
    members.forEach((a) => remaining.delete(a));
    classes.push(members.map((a) => a + 1));
  }
  return classes;
}
describe("bounded exact relation mathematics", () => {
  it("uses only canonical string topics to choose an initial experiment", () => {
    expect(relationExperimentForTopic("injective-surjective-and-bijective-maps")).toEqual({
      preset: 5,
      focus: "maps",
    });
    expect(relationExperimentForTopic("equivalence-relations-and-partitions")).toEqual({
      preset: 1,
      focus: "relations",
    });
    expect(relationExperimentForTopic("partial-orders-and-hasse-diagrams")).toEqual({
      preset: 2,
      focus: "relations",
    });
    for (const value of [undefined, null, ["partial-orders-and-hasse-diagrams"], "__proto__", "not-a-lesson"])
      expect(relationExperimentForTopic(value)).toEqual({
        preset: 0,
        focus: "relations",
      });
  });
  it("exhausts all 512 three-element relations against independent property and path-power oracles", () => {
    let equivalences = 0,
      partialOrders = 0;
    for (let mask = 0; mask < 512; mask++) {
      const matrix = matrixFromMask(3, mask),
        result = analyzeRelation(matrix),
        oracle = propertyOracle(matrix),
        reach = powerReachability(matrix);
      for (const property of ["reflexive", "symmetric", "antisymmetric", "transitive"] as const) {
        expect(result.properties[property].holds).toBe(oracle[property]);
        const witness = result.properties[property].witness;
        if (oracle[property]) expect(witness).toBeNull();
        else {
          expect(witness).not.toBeNull();
          const [a, b, c] = witness!.map((value) => value - 1);
          if (property === "reflexive") expect(matrix[a][a]).toBe(false);
          if (property === "symmetric") expect(matrix[a][b] && !matrix[b][a]).toBe(true);
          if (property === "antisymmetric") expect(a !== b && matrix[a][b] && matrix[b][a]).toBe(true);
          if (property === "transitive") expect(matrix[a][b] && matrix[b][c] && !matrix[a][c]).toBe(true);
        }
      }
      expect(transitiveClosure(matrix)).toEqual(reach);
      const reflexiveReach = reach.map((row, a) => row.map((edge, b) => edge || a === b));
      expect(relationClosure(matrix, "reflexive-transitive")).toEqual(reflexiveReach);
      expect(relationClosure(matrix, "reflexive")).toEqual(
        matrix.map((row, a) => row.map((edge, b) => edge || a === b)),
      );
      expect(transitiveClosure(reach)).toEqual(reach);
      for (let a = 0; a < 3; a++)
        for (let b = 0; b < 3; b++) {
          const path = positivePath(matrix, a + 1, b + 1);
          expect(path !== null).toBe(reach[a][b]);
          if (path) {
            expect(path[0]).toBe(a + 1);
            expect(path.at(-1)).toBe(b + 1);
            expect(path.length).toBeGreaterThan(1);
            expect(path.length).toBeLessThanOrEqual(4);
            for (let i = 1; i < path.length; i++) expect(matrix[path[i - 1] - 1][path[i] - 1]).toBe(true);
          }
        }
      const isEquivalence = oracle.reflexive && oracle.symmetric && oracle.transitive;
      expect(result.equivalenceClasses !== null).toBe(isEquivalence);
      if (isEquivalence) {
        equivalences++;
        expect(result.equivalenceClasses).toEqual(partitionOracle(matrix));
      }
      const isPartialOrder = oracle.reflexive && oracle.antisymmetric && oracle.transitive;
      expect(result.hasse !== null).toBe(isPartialOrder);
      if (isPartialOrder) {
        partialOrders++;
        const strict = matrix.map((row, a) => row.map((edge, b) => edge && a !== b));
        const oracleCovers: number[][] = [];
        // Remove each edge from the full strict DAG. It is a cover iff no
        // alternative positive path still reaches that pair after removal.
        for (let a = 0; a < 3; a++)
          for (let b = 0; b < 3; b++)
            if (strict[a][b]) {
              const removed = strict.map((row) => [...row]);
              removed[a][b] = false;
              if (!powerReachability(removed)[a][b]) oracleCovers.push([a + 1, b + 1]);
            }
        expect(result.hasse!.edges).toEqual(oracleCovers);
        const covers = emptyRelation(3);
        result.hasse!.edges.forEach(([a, b]) => {
          covers[a - 1][b - 1] = true;
        });
        expect(powerReachability(covers)).toEqual(strict);
        expect(result.hasse!.levels.flat().sort()).toEqual([1, 2, 3]);
        const levelOf = new Map<number, number>();
        result.hasse!.levels.forEach((level, i) => level.forEach((a) => levelOf.set(a, i)));
        for (const [a, b] of result.hasse!.edges) expect(levelOf.get(a)!).toBeLessThan(levelOf.get(b)!);
      }
    }
    expect(equivalences).toBe(5);
    expect(partialOrders).toBe(19);
  });
  it("binds every closure addition to an exact path witness across all three-element relations", () => {
    for (let mask = 0; mask < 512; mask++) {
      const matrix = matrixFromMask(3, mask);
      const positive = powerReachability(matrix);
      for (const mode of ["reflexive", "transitive", "reflexive-transitive"] as const) {
        const expected = (mode === "reflexive" ? matrix : positive).map((row, a) =>
          row.map((edge, b) => edge || (mode !== "transitive" && a === b)),
        );
        const required: number[][] = [];
        for (let a = 0; a < 3; a++)
          for (let b = 0; b < 3; b++) if (expected[a][b] && !matrix[a][b]) required.push([a + 1, b + 1]);
        const additions = closureAdditions(matrix, mode);
        expect(additions.map((addition) => addition.pair)).toEqual(required);
        for (const addition of additions) {
          expect(addition.path[0]).toBe(addition.pair[0]);
          expect(addition.path.at(-1)).toBe(addition.pair[1]);
          if (addition.reason === "zero-length") {
            expect(addition.path).toHaveLength(1);
            expect(mode).not.toBe("transitive");
          } else {
            expect(addition.path.length).toBeGreaterThan(1);
            for (let i = 1; i < addition.path.length; i++)
              expect(matrix[addition.path[i - 1] - 1][addition.path[i] - 1]).toBe(true);
          }
        }
      }
    }
  });
  it("distinguishes zero-length paths from positive cycles and isolated vertices", () => {
    const matrix = [
      [false, true, false],
      [true, false, false],
      [false, false, false],
    ];
    expect(transitiveClosure(matrix)).toEqual([
      [true, true, false],
      [true, true, false],
      [false, false, false],
    ]);
    expect(positivePath(matrix, 1, 1)).toEqual([1, 2, 1]);
    expect(positivePath(matrix, 3, 3)).toBeNull();
    expect(closureAdditions(matrix, "transitive")).toEqual([
      { pair: [1, 1], path: [1, 2, 1], reason: "positive-length" },
      { pair: [2, 2], path: [2, 1, 2], reason: "positive-length" },
    ]);
    expect(closureAdditions(matrix, "reflexive-transitive").find((a) => a.pair[0] === 3)).toEqual({
      pair: [3, 3],
      path: [3],
      reason: "zero-length",
    });
  });
  it("uses a shortest positive path as a checkable closure witness", () => {
    const matrix = [
      [false, true, false, true],
      [false, false, true, false],
      [false, false, false, true],
      [false, false, false, false],
    ];
    expect(positivePath(matrix, 1, 4)).toEqual([1, 4]);
    expect(positivePath(matrix, 1, 3)).toEqual([1, 2, 3]);
    for (const addition of closureAdditions(matrix, "transitive"))
      for (let i = 1; i < addition.path.length; i++)
        expect(matrix[addition.path[i - 1] - 1][addition.path[i] - 1]).toBe(true);
  });
  it("treats antisymmetry separately from asymmetry and lack of symmetry", () => {
    const equality = [
        [true, false],
        [false, true],
      ],
      empty = emptyRelation(2),
      mutual = [
        [true, true],
        [true, true],
      ];
    expect(analyzeRelation(equality).properties.antisymmetric.holds).toBe(true);
    expect(analyzeRelation(equality).properties.symmetric.holds).toBe(true);
    expect(analyzeRelation(empty).properties).toMatchObject({
      reflexive: { holds: false },
      symmetric: { holds: true },
      antisymmetric: { holds: true },
      transitive: { holds: true },
    });
    expect(analyzeRelation(mutual).properties.antisymmetric.holds).toBe(false);
  });
  it("does not confuse a relation with a function, and gives the first bad row", () => {
    expect(
      analyzeRelation([
        [false, false],
        [true, false],
      ]).functionView,
    ).toEqual({ valid: false, input: 1, outputs: [] });
    expect(
      analyzeRelation([
        [true, true],
        [false, true],
      ]).functionView,
    ).toEqual({ valid: false, input: 1, outputs: [1, 2] });
    const view = analyzeRelation([
      [false, true],
      [true, false],
    ]).functionView;
    expect(view.valid).toBe(true);
    if (view.valid) expect(view.analysis).toMatchObject({ outputs: [2, 1], bijective: true });
  });
  it("preserves input ownership through all transformations and returned structures", () => {
    const raw = [
        [true, true, false],
        [false, true, true],
        [false, false, true],
      ],
      saved = structuredClone(raw);
    analyzeRelation(raw);
    relationClosure(raw, "reflexive-transitive");
    closureAdditions(raw, "transitive");
    const resized = resizeRelation(raw, 4);
    resized[0][0] = false;
    const reversed = inverseRelation(raw);
    reversed[0][0] = false;
    const closure = transitiveClosure(raw);
    closure[0][0] = false;
    const result = analyzeRelation(raw);
    result.pairs[0][0] = 99;
    expect(raw).toEqual(saved);
  });
  it("computes complement and inverse over the same exact Cartesian product", () => {
    const matrix = [
      [true, true],
      [false, false],
    ];
    expect(complementRelation(matrix)).toEqual([
      [false, false],
      [true, true],
    ]);
    expect(inverseRelation(matrix)).toEqual([
      [true, false],
      [true, false],
    ]);
    expect(complementRelation(complementRelation(matrix))).toEqual(matrix);
    expect(inverseRelation(inverseRelation(matrix))).toEqual(matrix);
    expect(pairsOf(matrix)).toEqual([
      [1, 1],
      [1, 2],
    ]);
  });
  it("resizes using the retained subrelation and explicit false new pairs", () => {
    const raw = [
        [true, false],
        [true, true],
      ],
      bigger = resizeRelation(raw, 3);
    expect(bigger).toEqual([
      [true, false, false],
      [true, true, false],
      [false, false, false],
    ]);
    expect(resizeRelation(raw, 1)).toEqual([[true]]);
    expect(emptyRelation(6)).toHaveLength(6);
  });
  it("handles maximum bounded chain reachability without inserting zero-length loops", () => {
    const chain = emptyRelation(6);
    for (let a = 0; a < 5; a++) chain[a][a + 1] = true;
    expect(positivePath(chain, 1, 6)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(pairsOf(transitiveClosure(chain))).toHaveLength(15);
    expect(transitiveClosure(chain).every((row, a) => !row[a])).toBe(true);
    const order = relationClosure(chain, "reflexive-transitive");
    expect(analyzeRelation(order).hasse!.edges).toEqual([
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 5],
      [5, 6],
    ]);
  });
  it.each([
    [],
    Array(7).fill([false]),
    [[true, false]],
    [[1]],
    [[null]],
    Array(2),
    [[true], ,],
    [
      [true, undefined],
      [false, true],
    ],
  ])("rejects malformed, sparse or out-of-bounds relation %j", (bad) => {
    expect(() => analyzeRelation(bad as unknown as Relation)).toThrow(RangeError);
    expect(() => transitiveClosure(bad as unknown as Relation)).toThrow(RangeError);
  });
  it.each([0, -1, 7, 1.5, NaN, Infinity])("rejects invalid universe size %s", (size) =>
    expect(() => emptyRelation(size)).toThrow(RangeError),
  );
  it("rejects invalid path labels and closure modes instead of coercing them", () => {
    for (const endpoint of [0, 3, 1.5, NaN])
      expect(() =>
        positivePath(
          [
            [false, false],
            [false, false],
          ],
          1,
          endpoint,
        ),
      ).toThrow(RangeError);
    expect(() => relationClosure([[false]], "wrong" as "transitive")).toThrow(RangeError);
  });
});

describe("finite maps with an explicit codomain", () => {
  it("exhausts all assignments for every domain and codomain size through four", () => {
    let total = 0;
    for (let d = 1; d <= 4; d++)
      for (let c = 1; c <= 4; c++)
        for (let code = 0; code < c ** d; code++) {
          let index = code;
          const outputs = Array.from({ length: d }, () => {
            const value = (index % c) + 1;
            index = Math.floor(index / c);
            return value;
          });
          const image = new Set(outputs),
            result = analyzeFunction(d, c, outputs);
          total++;
          expect(result.injective).toBe(image.size === d);
          expect(result.surjective).toBe(image.size === c);
          expect(result.bijective).toBe(image.size === d && image.size === c);
          expect(result.fibers.map((f) => f.inputs)).toEqual(
            Array.from({ length: c }, (_, b) => outputs.flatMap((out, a) => (out === b + 1 ? [a + 1] : []))),
          );
          if (result.collision) {
            const [a, b, value] = result.collision;
            expect(a).not.toBe(b);
            expect(outputs[a - 1]).toBe(value);
            expect(outputs[b - 1]).toBe(value);
          }
          if (result.missingValue !== null) expect(image.has(result.missingValue)).toBe(false);
          if (d > c) expect(result.injective).toBe(false);
          if (d < c) expect(result.surjective).toBe(false);
        }
    expect(total).toBe(494);
  });
  it("distinguishes injective-only, surjective-only, bijective and neither maps", () => {
    expect(analyzeFunction(2, 3, [1, 2])).toMatchObject({
      injective: true,
      surjective: false,
      missingValue: 3,
    });
    expect(analyzeFunction(3, 2, [1, 2, 1])).toMatchObject({
      injective: false,
      surjective: true,
      collision: [1, 3, 1],
    });
    expect(analyzeFunction(3, 3, [3, 1, 2]).bijective).toBe(true);
    expect(analyzeFunction(2, 3, [1, 1])).toMatchObject({
      injective: false,
      surjective: false,
    });
  });
  it("handles six-element maps, includes empty fibers and preserves the output array", () => {
    const outputs = [6, 5, 4, 3, 2, 1],
      result = analyzeFunction(6, 6, outputs);
    result.outputs[0] = 1;
    result.fibers[0].inputs.push(99);
    expect(outputs).toEqual([6, 5, 4, 3, 2, 1]);
    expect(analyzeFunction(1, 6, [6]).fibers.filter((f) => !f.inputs.length)).toHaveLength(5);
  });
  it.each([
    [2, 3, []],
    [2, 3, [1]],
    [2, 3, [1, 4]],
    [2, 3, [0, 1]],
    [2, 3, [1, 1.5]],
    [2, 3, Array(2)],
    [7, 3, [1, 1, 1, 1, 1, 1, 1]],
  ])("rejects invalid map parameters %j", (d, c, outputs) =>
    expect(() => analyzeFunction(d as number, c as number, outputs as number[])).toThrow(RangeError),
  );
});
