/** Finite relations on {1,...,n}, 1 <= n <= 6. No I/O or persistent state. */
export type Relation = readonly (readonly boolean[])[];
export type Pair = [number, number];
export type RelationProperty = "reflexive" | "symmetric" | "antisymmetric" | "transitive";
export type ClosureMode = "reflexive" | "transitive" | "reflexive-transitive";
export const RELATIONS_LAB_TOPICS = [
  "set-operations-and-identities",
  "cartesian-products-and-power-sets",
  "injective-surjective-and-bijective-maps",
  "equivalence-relations-and-partitions",
  "partial-orders-and-hasse-diagrams",
  "closures-and-transitive-reduction",
] as const;
/** Only canonical string topics select an initial experiment; arrays are ignored. */
export function relationExperimentForTopic(topic: unknown): {
  preset: number;
  focus: "relations" | "maps";
} {
  if (topic === "injective-surjective-and-bijective-maps") return { preset: 5, focus: "maps" };
  if (topic === "equivalence-relations-and-partitions") return { preset: 1, focus: "relations" };
  if (topic === "partial-orders-and-hasse-diagrams") return { preset: 2, focus: "relations" };
  return { preset: 0, focus: "relations" };
}
export type PropertyResult = { holds: boolean; witness: number[] | null };
export type FunctionAnalysis = {
  outputs: number[];
  fibers: Array<{ value: number; inputs: number[] }>;
  injective: boolean;
  surjective: boolean;
  bijective: boolean;
  collision: [number, number, number] | null;
  missingValue: number | null;
};
export type RelationAnalysis = {
  size: number;
  pairs: Pair[];
  properties: Record<RelationProperty, PropertyResult>;
  equivalenceClasses: number[][] | null;
  hasse: { edges: Pair[]; levels: number[][] } | null;
  functionView:
    { valid: true; analysis: FunctionAnalysis } | { valid: false; input: number; outputs: number[] };
};

function sizeCheck(size: number): void {
  if (!Number.isInteger(size) || size < 1 || size > 6)
    throw new RangeError("Use a finite universe of one to six elements.");
}
function checked(raw: Relation): boolean[][] {
  if (!Array.isArray(raw)) throw new RangeError("Enter a boolean relation matrix.");
  sizeCheck(raw.length);
  const n = raw.length;
  if (
    Array.from(raw).some(
      (row) =>
        !Array.isArray(row) ||
        row.length !== n ||
        Array.from(row).some((value) => typeof value !== "boolean"),
    )
  )
    throw new RangeError("A relation needs a square matrix of explicit booleans.");
  return raw.map((row) => [...row]);
}
export function emptyRelation(size: number): boolean[][] {
  sizeCheck(size);
  return Array.from({ length: size }, () => Array<boolean>(size).fill(false));
}
export function resizeRelation(raw: Relation, size: number): boolean[][] {
  const matrix = checked(raw);
  const next = emptyRelation(size);
  for (let a = 0; a < Math.min(matrix.length, size); a++)
    for (let b = 0; b < Math.min(matrix.length, size); b++) next[a][b] = matrix[a][b];
  return next;
}
export function pairsOf(raw: Relation): Pair[] {
  const matrix = checked(raw),
    pairs: Pair[] = [];
  matrix.forEach((row, a) =>
    row.forEach((value, b) => {
      if (value) pairs.push([a + 1, b + 1]);
    }),
  );
  return pairs;
}
export function complementRelation(raw: Relation): boolean[][] {
  return checked(raw).map((row) => row.map((value) => !value));
}
export function inverseRelation(raw: Relation): boolean[][] {
  const matrix = checked(raw);
  return matrix.map((_, a) => matrix.map((row) => row[a]));
}

/** Positive-length reachability: diagonal pairs are added only for cycles. */
export function transitiveClosure(raw: Relation): boolean[][] {
  const reach = checked(raw);
  for (let via = 0; via < reach.length; via++)
    for (let a = 0; a < reach.length; a++)
      for (let b = 0; b < reach.length; b++) reach[a][b] ||= reach[a][via] && reach[via][b];
  return reach;
}
export function relationClosure(raw: Relation, mode: ClosureMode): boolean[][] {
  if (!["reflexive", "transitive", "reflexive-transitive"].includes(mode))
    throw new RangeError("Choose a supported closure operation.");
  const matrix = mode === "reflexive" ? checked(raw) : transitiveClosure(raw);
  if (mode !== "transitive") for (let a = 0; a < matrix.length; a++) matrix[a][a] = true;
  return matrix;
}

/** Return a shortest positive-length path, with one-based element labels. */
export function positivePath(raw: Relation, from: number, to: number): number[] | null {
  const matrix = checked(raw),
    n = matrix.length;
  if (![from, to].every((v) => Number.isInteger(v) && v >= 1 && v <= n))
    throw new RangeError("Path endpoints must belong to the universe.");
  const source = from - 1,
    target = to - 1,
    queue: number[][] = [];
  matrix[source].forEach((edge, next) => {
    if (edge) queue.push([source, next]);
  });
  const visited = new Set<number>();
  for (let head = 0; head < queue.length; head++) {
    const path = queue[head],
      last = path[path.length - 1];
    if (last === target) return path.map((v) => v + 1);
    if (visited.has(last)) continue;
    visited.add(last);
    matrix[last].forEach((edge, next) => {
      if (edge && !visited.has(next)) queue.push([...path, next]);
    });
  }
  return null;
}
export function closureAdditions(
  raw: Relation,
  mode: ClosureMode,
): Array<{
  pair: Pair;
  path: number[];
  reason: "zero-length" | "positive-length";
}> {
  const matrix = checked(raw),
    closure = relationClosure(matrix, mode);
  const additions: ReturnType<typeof closureAdditions> = [];
  for (let a = 0; a < matrix.length; a++)
    for (let b = 0; b < matrix.length; b++) {
      if (!closure[a][b] || matrix[a][b]) continue;
      if (a === b && mode !== "transitive")
        additions.push({
          pair: [a + 1, b + 1],
          path: [a + 1],
          reason: "zero-length",
        });
      else {
        const path = positivePath(matrix, a + 1, b + 1);
        if (!path) throw new Error("A positive closure pair needs a path witness.");
        additions.push({
          pair: [a + 1, b + 1],
          path,
          reason: "positive-length",
        });
      }
    }
  return additions;
}

/** Maps use one output index per input; public labels and witnesses are one-based. */
export function analyzeFunction(
  domainSize: number,
  codomainSize: number,
  outputs: readonly number[],
): FunctionAnalysis {
  sizeCheck(domainSize);
  sizeCheck(codomainSize);
  if (
    !Array.isArray(outputs) ||
    outputs.length !== domainSize ||
    Array.from(outputs).some((v) => !Number.isInteger(v) || v < 1 || v > codomainSize)
  )
    throw new RangeError("Choose exactly one codomain element for every input.");
  const fibers = Array.from({ length: codomainSize }, (_, b) => ({
    value: b + 1,
    inputs: Array.from({ length: domainSize }, (_, a) => a + 1).filter((a) => outputs[a - 1] === b + 1),
  }));
  const collisionFiber = fibers.find((fiber) => fiber.inputs.length > 1),
    missing = fibers.find((fiber) => !fiber.inputs.length),
    injective = !collisionFiber,
    surjective = !missing;
  return {
    outputs: [...outputs],
    fibers,
    injective,
    surjective,
    bijective: injective && surjective,
    collision: collisionFiber
      ? [collisionFiber.inputs[0], collisionFiber.inputs[1], collisionFiber.value]
      : null,
    missingValue: missing?.value ?? null,
  };
}

export function analyzeRelation(raw: Relation): RelationAnalysis {
  const matrix = checked(raw),
    n = matrix.length;
  const properties: RelationAnalysis["properties"] = {
    reflexive: { holds: true, witness: null },
    symmetric: { holds: true, witness: null },
    antisymmetric: { holds: true, witness: null },
    transitive: { holds: true, witness: null },
  };
  const fail = (property: RelationProperty, witness: number[]) => {
    if (properties[property].holds) properties[property] = { holds: false, witness };
  };
  for (let a = 0; a < n; a++) {
    if (!matrix[a][a]) fail("reflexive", [a + 1]);
    for (let b = 0; b < n; b++) {
      if (matrix[a][b] && !matrix[b][a]) fail("symmetric", [a + 1, b + 1]);
      if (a !== b && matrix[a][b] && matrix[b][a]) fail("antisymmetric", [a + 1, b + 1]);
      for (let c = 0; c < n; c++)
        if (matrix[a][b] && matrix[b][c] && !matrix[a][c]) fail("transitive", [a + 1, b + 1, c + 1]);
    }
  }
  let equivalenceClasses: number[][] | null = null;
  if (properties.reflexive.holds && properties.symmetric.holds && properties.transitive.holds) {
    equivalenceClasses = [];
    const assigned = new Set<number>();
    for (let a = 0; a < n; a++) {
      if (assigned.has(a + 1)) continue;
      const members = matrix[a].flatMap((edge, b) => (edge ? [b + 1] : []));
      equivalenceClasses.push(members);
      members.forEach((member) => assigned.add(member));
    }
  }
  let hasse: RelationAnalysis["hasse"] = null;
  if (properties.reflexive.holds && properties.antisymmetric.holds && properties.transitive.holds) {
    const edges: Pair[] = [];
    for (let a = 0; a < n; a++)
      for (let b = 0; b < n; b++)
        if (
          a !== b &&
          matrix[a][b] &&
          !matrix.some((_, c) => c !== a && c !== b && matrix[a][c] && matrix[c][b])
        )
          edges.push([a + 1, b + 1]);
    const remaining = new Set(Array.from({ length: n }, (_, a) => a + 1)),
      levels: number[][] = [];
    while (remaining.size) {
      const level = [...remaining].filter(
        (b) => !edges.some(([a, target]) => target === b && remaining.has(a)),
      );
      if (!level.length) throw new Error("A strict partial order cannot have a directed cycle.");
      levels.push(level);
      level.forEach((a) => remaining.delete(a));
    }
    hasse = { edges, levels };
  }
  const outputs = matrix.map((row) => row.flatMap((edge, b) => (edge ? [b + 1] : []))),
    badInput = outputs.findIndex((values) => values.length !== 1);
  return {
    size: n,
    pairs: pairsOf(matrix),
    properties,
    equivalenceClasses,
    hasse,
    functionView:
      badInput >= 0
        ? { valid: false, input: badInput + 1, outputs: outputs[badInput] }
        : {
            valid: true,
            analysis: analyzeFunction(
              n,
              n,
              outputs.map((values) => values[0]),
            ),
          },
  };
}
