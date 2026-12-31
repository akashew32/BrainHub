/** Bounded exact linear algebra for public examples; never an assessment grader. */
import type { SubspaceInput } from "@/lib/subspace-lab-types";

type Q = Readonly<{ n: bigint; d: bigint }>;
type Matrix = Q[][];
export const SUBSPACE_ENTRY_LENGTH = 24;
const MAX_BITS = 256;
const MAX_OPERATIONS = 6000;
export class SubspaceLabError extends RangeError {
  constructor(
    message: string,
    readonly field?: string,
  ) {
    super(message);
  }
}
export type Membership =
  | { inSpan: true; coefficients: string[]; separation: null }
  | { inSpan: false; coefficients: null; separation: { functional: string[]; value: "1" } };
export type SubspaceAnalysis = {
  dimension: number;
  generators: string[][];
  otherGenerators: string[][];
  target: string[];
  rank: number;
  nullity: number;
  independent: boolean;
  spansAmbient: boolean;
  basisIndices: number[];
  basis: string[][];
  freeIndices: number[];
  relationBasis: string[][];
  rowBasis: string[][];
  leftNullBasis: string[][];
  quotientDimension: number;
  membership: Membership;
  steps: Array<{ label: string; augmented: string[][] }>;
  comparison: {
    otherRank: number;
    otherBasisIndices: number[];
    sumDimension: number;
    sumBasis: Array<{ family: "A" | "B"; index: number; vector: string[] }>;
    intersectionDimension: number;
    intersectionBasis: Array<{ vector: string[]; coefficientsA: string[]; coefficientsB: string[] }>;
    direct: boolean;
    sumIsAmbient: boolean;
    sumMembership: Membership;
    decomposition: null | {
      vectorA: string[];
      vectorB: string[];
      coefficientsA: string[];
      coefficientsB: string[];
      uniqueVectors: boolean;
    };
  };
};

function gcd(a: bigint, b: bigint): bigint {
  a = a < 0n ? -a : a;
  b = b < 0n ? -b : b;
  while (b) [a, b] = [b, a % b];
  return a;
}
function fraction(n: bigint, d = 1n): Q {
  if (d === 0n) throw new SubspaceLabError("A fraction denominator must be nonzero.");
  const sign = d < 0n ? -1n : 1n,
    g = gcd(n, d);
  const value = { n: (sign * n) / g, d: (sign * d) / g };
  if ([value.n, value.d].some((entry) => (entry < 0n ? -entry : entry).toString(2).length > MAX_BITS))
    throw new SubspaceLabError(
      "This exact calculation exceeds the 256-bit arithmetic budget. Use smaller integers or simpler fractions; your entries are unchanged.",
    );
  return value;
}
const zero = fraction(0n),
  one = fraction(1n);
const format = (value: Q) => (value.d === 1n ? String(value.n) : `${value.n}/${value.d}`);
const formatted = (values: readonly Q[]) => values.map(format);
function parse(value: string, field?: string): Q {
  if (
    typeof value !== "string" ||
    value.length > SUBSPACE_ENTRY_LENGTH ||
    !/^[+-]?\d{1,6}(?:\/[+-]?\d{1,6})?$/.test(value.trim())
  )
    throw new SubspaceLabError(
      "Use a complete integer or fraction, with at most six digits per integer, such as -2 or 3/4. Decimals and expressions are not used in this lab.",
      field,
    );
  const [n, d = "1"] = value.trim().split("/");
  if (BigInt(d) === 0n) throw new SubspaceLabError("A fraction denominator must be nonzero.", field);
  return fraction(BigInt(n), BigInt(d));
}
export function subspaceEntryError(value: string): string | null {
  try {
    parse(value);
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : "Use a complete integer or fraction.";
  }
}

/** Each call gets its own operation counter; no state leaks between experiments. */
function arithmetic() {
  let operations = 0;
  function tick() {
    if (++operations > MAX_OPERATIONS)
      throw new SubspaceLabError(
        "This experiment exceeds the bounded operation budget. Use fewer generators or simpler entries.",
      );
  }
  function add(a: Q, b: Q): Q {
    tick();
    return fraction(a.n * b.d + b.n * a.d, a.d * b.d);
  }
  function negate(a: Q): Q {
    tick();
    return { n: -a.n, d: a.d };
  }
  function mul(a: Q, b: Q): Q {
    tick();
    return fraction(a.n * b.n, a.d * b.d);
  }
  function div(a: Q, b: Q): Q {
    tick();
    return fraction(a.n * b.d, a.d * b.n);
  }
  function dot(a: readonly Q[], b: readonly Q[]): Q {
    return a.reduce((sum, value, i) => add(sum, mul(value, b[i])), zero);
  }
  function combination(
    columns: readonly (readonly Q[])[],
    coefficients: readonly Q[],
    dimension: number,
  ): Q[] {
    return Array.from({ length: dimension }, (_, i) =>
      columns.reduce((sum, column, j) => add(sum, mul(column[i], coefficients[j])), zero),
    );
  }
  function reduce(
    columns: readonly (readonly Q[])[],
    dimension: number,
    target?: readonly Q[],
    trace = false,
  ) {
    const width = columns.length;
    const rows: Matrix = Array.from({ length: dimension }, (_, i) => columns.map((column) => column[i]));
    const transform: Matrix = Array.from({ length: dimension }, (_, i) =>
      Array.from({ length: dimension }, (_, j) => (i === j ? one : zero)),
    );
    const pivots: number[] = [],
      steps: SubspaceAnalysis["steps"] = [];
    function record(label: string) {
      if (trace)
        steps.push({
          label,
          augmented: rows.map((row, i) => formatted([...row, target ? dot(transform[i], target) : zero])),
        });
    }
    record("Original generator columns with the target as the final column");
    let r = 0;
    for (let column = 0; column < width && r < dimension; column++) {
      const candidate = rows.findIndex((row, i) => i >= r && row[column].n !== 0n);
      if (candidate < 0) continue;
      if (candidate !== r) {
        [rows[r], rows[candidate]] = [rows[candidate], rows[r]];
        [transform[r], transform[candidate]] = [transform[candidate], transform[r]];
        record(`Exchange rows ${r + 1} and ${candidate + 1}`);
      }
      const scale = div(one, rows[r][column]);
      if (scale.n !== scale.d) {
        rows[r] = rows[r].map((value) => mul(value, scale));
        transform[r] = transform[r].map((value) => mul(value, scale));
        record(`Multiply all of row ${r + 1} by ${format(scale)}`);
      }
      for (let other = 0; other < dimension; other++) {
        if (other === r || rows[other][column].n === 0n) continue;
        const factor = negate(rows[other][column]);
        rows[other] = rows[other].map((value, j) => add(value, mul(factor, rows[r][j])));
        transform[other] = transform[other].map((value, j) => add(value, mul(factor, transform[r][j])));
        record(`Add ${format(factor)} times row ${r + 1} to row ${other + 1}`);
      }
      pivots.push(column);
      r++;
    }
    const free = Array.from({ length: width }, (_, i) => i).filter((i) => !pivots.includes(i));
    const kernel = free.map((column) => {
      const vector = Array.from({ length: width }, () => zero);
      vector[column] = one;
      pivots.forEach((pivot, i) => {
        vector[pivot] = negate(rows[i][column]);
      });
      return vector;
    });
    const leftNull = transform.filter((_, i) => rows[i].every((entry) => entry.n === 0n));
    return { rows, pivots, free, kernel, leftNull, transform, steps };
  }
  function membership(
    reduced: ReturnType<typeof reduce>,
    target: readonly Q[],
    width: number,
  ): { public: Membership; coefficients: Q[] | null } {
    const transformed = reduced.transform.map((row) => dot(row, target));
    const contradiction = reduced.rows.findIndex(
      (row, i) => row.every((value) => value.n === 0n) && transformed[i].n !== 0n,
    );
    if (contradiction >= 0) {
      const functional = reduced.transform[contradiction].map((value) =>
        div(value, transformed[contradiction]),
      );
      return {
        public: {
          inSpan: false,
          coefficients: null,
          separation: { functional: formatted(functional), value: "1" },
        },
        coefficients: null,
      };
    }
    const coefficients = Array.from({ length: width }, () => zero);
    reduced.pivots.forEach((column, i) => {
      coefficients[column] = transformed[i];
    });
    return {
      public: { inSpan: true, coefficients: formatted(coefficients), separation: null },
      coefficients,
    };
  }
  return { add, negate, mul, div, dot, combination, reduce, membership };
}

/** Invalid raw input is rejected without editing/coercing the caller's strings. */
export function analyzeSubspaces(input: SubspaceInput): SubspaceAnalysis {
  if (!input || !Number.isInteger(input.dimension) || input.dimension < 1 || input.dimension > 4)
    throw new SubspaceLabError("Choose an ambient dimension from one through four.", "dimension");
  const dimension = input.dimension;
  function columns(raw: string[][], family: "A" | "B") {
    if (!Array.isArray(raw) || raw.length > 4)
      throw new SubspaceLabError("Use zero through four generators in each family.", family);
    return Array.from(raw, (column, j) => {
      if (!Array.isArray(column) || column.length !== dimension)
        throw new SubspaceLabError("Each generator needs exactly one entry per ambient coordinate.", family);
      return Array.from(column, (entry, i) => parse(entry, `${family}-${j}-${i}`));
    });
  }
  const A = columns(input.generators, "A"),
    B = columns(input.otherGenerators, "B");
  if (!Array.isArray(input.target) || input.target.length !== dimension)
    throw new SubspaceLabError("The target needs exactly one entry per ambient coordinate.", "target");
  const target = Array.from(input.target, (entry, i) => parse(entry, `target-${i}`));
  const { negate, combination, reduce, membership } = arithmetic();
  const reducedA = reduce(A, dimension, target, true),
    reducedB = reduce(B, dimension);
  const all = [...A, ...B],
    sum = reduce(all, dimension);
  const memberA = membership(reducedA, target, A.length),
    memberSum = membership(sum, target, all.length);
  // A*a=B*b is the kernel equation [A,-B](a,b)=0. Images of a kernel
  // basis span the intersection; redundant/zero images are then removed.
  const equalImage = reduce([...A, ...B.map((column) => column.map(negate))], dimension);
  const candidates = equalImage.kernel.map((coefficients) => ({
    vector: combination(A, coefficients.slice(0, A.length), dimension),
    coefficientsA: coefficients.slice(0, A.length),
    coefficientsB: coefficients.slice(A.length),
  }));
  const intersection = reduce(
    candidates.map((candidate) => candidate.vector),
    dimension,
  );
  const intersectionDimension = intersection.pivots.length;
  if (intersectionDimension !== reducedA.pivots.length + reducedB.pivots.length - sum.pivots.length)
    throw new SubspaceLabError("The exact dimension check failed. Use a preset to restart this experiment.");
  const direct = intersectionDimension === 0;
  const split = memberSum.coefficients;
  return {
    dimension,
    generators: A.map(formatted),
    otherGenerators: B.map(formatted),
    target: formatted(target),
    rank: reducedA.pivots.length,
    nullity: A.length - reducedA.pivots.length,
    independent: reducedA.pivots.length === A.length,
    spansAmbient: reducedA.pivots.length === dimension,
    basisIndices: reducedA.pivots.map((i) => i + 1),
    basis: reducedA.pivots.map((i) => formatted(A[i])),
    freeIndices: reducedA.free.map((i) => i + 1),
    relationBasis: reducedA.kernel.map(formatted),
    rowBasis: reducedA.rows.filter((row) => row.some((entry) => entry.n !== 0n)).map(formatted),
    leftNullBasis: reducedA.leftNull.map(formatted),
    quotientDimension: dimension - reducedA.pivots.length,
    membership: memberA.public,
    steps: reducedA.steps,
    comparison: {
      otherRank: reducedB.pivots.length,
      otherBasisIndices: reducedB.pivots.map((i) => i + 1),
      sumDimension: sum.pivots.length,
      sumBasis: sum.pivots.map((i) => ({
        family: i < A.length ? "A" : "B",
        index: i < A.length ? i + 1 : i - A.length + 1,
        vector: formatted(all[i]),
      })),
      intersectionDimension,
      intersectionBasis: intersection.pivots.map((i) => ({
        vector: formatted(candidates[i].vector),
        coefficientsA: formatted(candidates[i].coefficientsA),
        coefficientsB: formatted(candidates[i].coefficientsB),
      })),
      direct,
      sumIsAmbient: sum.pivots.length === dimension,
      sumMembership: memberSum.public,
      decomposition: split
        ? {
            vectorA: formatted(combination(A, split.slice(0, A.length), dimension)),
            vectorB: formatted(combination(B, split.slice(A.length), dimension)),
            coefficientsA: formatted(split.slice(0, A.length)),
            coefficientsB: formatted(split.slice(A.length)),
            uniqueVectors: direct,
          }
        : null,
    },
  };
}
