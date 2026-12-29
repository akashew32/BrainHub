/** Exact, bounded row operations on small real systems. No floating-point pivots. */
type Q = Readonly<{ n: bigint; d: bigint }>;
type Matrix = Q[][];
export type RowOperation =
  | { type: "swap"; a: number; b: number }
  | { type: "scale"; row: number; factor: string }
  | { type: "add"; target: number; source: number; factor: string };
export type Reduction = {
  rref: string[][];
  steps: Array<{ operation: RowOperation; matrix: string[][] }>;
  rankA: number;
  rankAugmented: number;
  classification: "unique" | "infinite" | "inconsistent";
  pivotColumns: number[];
  freeColumns: number[];
  particular: string[] | null;
  nullDirections: string[][];
};

function gcd(a: bigint, b: bigint): bigint {
  a = a < 0n ? -a : a;
  b = b < 0n ? -b : b;
  while (b !== 0n) [a, b] = [b, a % b];
  return a;
}
function q(n: bigint, d = 1n): Q {
  if (d === 0n) throw new RangeError("A denominator cannot be zero.");
  const divisor = gcd(n, d);
  const sign = d < 0n ? -1n : 1n;
  const result = { n: (sign * n) / divisor, d: (sign * d) / divisor };
  if ([result.n, result.d].some((value) => (value < 0n ? -value : value).toString(2).length > 256))
    throw new RangeError(
      "This operation exceeds the exact-arithmetic size limit. Reset or use smaller values.",
    );
  return result;
}
const add = (a: Q, b: Q) => q(a.n * b.d + b.n * a.d, a.d * b.d);
const mul = (a: Q, b: Q) => q(a.n * b.n, a.d * b.d);
const neg = (a: Q) => q(-a.n, a.d);
const reciprocal = (a: Q) => q(a.d, a.n);
const format = (a: Q) => (a.d === 1n ? String(a.n) : `${a.n}/${a.d}`);
const formatMatrix = (matrix: Matrix) => matrix.map((row) => row.map(format));

function parse(value: string): Q {
  if (
    typeof value !== "string" ||
    value.length > 160 ||
    !/^[+-]?\d{1,78}(?:\/[+-]?\d{1,78})?$/.test(value.trim())
  )
    throw new RangeError("Use an integer or fraction such as -2 or 3/4.");
  const [numerator, denominator = "1"] = value.trim().split("/");
  const n = BigInt(numerator),
    d = BigInt(denominator);
  if ([n, d].some((v) => (v < 0n ? -v : v).toString(2).length > 256))
    throw new RangeError("Use smaller integers or fractions for this experiment.");
  return q(n, d);
}
export function normalizeRationalEntry(value: string): string {
  return format(parse(value));
}

function parseMatrix(raw: readonly (readonly string[])[]): Matrix {
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > 4 || !Array.isArray(raw[0]))
    throw new RangeError("Enter one to four augmented rows.");
  const width = raw[0].length;
  if (width < 2 || width > 5 || Array.from(raw).some((row) => !Array.isArray(row) || row.length !== width))
    throw new RangeError("Every row needs one to four coefficient entries and one right-hand side.");
  return raw.map((row) => Array.from(row, parse));
}
function rowIndex(index: number, matrix: Matrix) {
  if (!Number.isInteger(index) || index < 0 || index >= matrix.length)
    throw new RangeError("Choose an existing row.");
}
function operation(matrix: Matrix, op: RowOperation): Matrix {
  const next = matrix.map((row) => [...row]);
  if (op.type === "swap") {
    rowIndex(op.a, matrix);
    rowIndex(op.b, matrix);
    [next[op.a], next[op.b]] = [next[op.b], next[op.a]];
  } else if (op.type === "scale") {
    rowIndex(op.row, matrix);
    const factor = parse(op.factor);
    if (factor.n === 0n)
      throw new RangeError(
        "Multiplication by zero erases an equation and is not an elementary row operation.",
      );
    next[op.row] = next[op.row].map((value) => mul(factor, value));
  } else if (op.type === "add") {
    rowIndex(op.target, matrix);
    rowIndex(op.source, matrix);
    if (op.target === op.source) throw new RangeError("A row replacement needs two different rows.");
    const factor = parse(op.factor);
    next[op.target] = next[op.target].map((value, j) => add(value, mul(factor, next[op.source][j])));
  } else {
    throw new RangeError("Choose a supported elementary row operation.");
  }
  return next;
}

/** This entry point includes the augmented column in every operation. */
export function transformSystem(raw: readonly (readonly string[])[], op: RowOperation): string[][] {
  return formatMatrix(operation(parseMatrix(raw), op));
}

export function analyzeSystem(raw: readonly (readonly string[])[]): Reduction {
  let matrix = parseMatrix(raw);
  const variables = matrix[0].length - 1;
  const steps: Reduction["steps"] = [];
  const pivots: number[] = [];
  let row = 0;
  // Derived factors remain exact and bounded, and never pass through a rounded
  // decimal representation before the next row operation.
  function record(op: RowOperation, next: Matrix) {
    matrix = next;
    steps.push({ operation: op, matrix: formatMatrix(matrix) });
  }
  for (let column = 0; column <= variables && row < matrix.length; column++) {
    const candidate = matrix.findIndex((values, i) => i >= row && values[column].n !== 0n);
    if (candidate < 0) continue;
    if (candidate !== row)
      record(
        { type: "swap", a: row, b: candidate },
        operation(matrix, { type: "swap", a: row, b: candidate }),
      );
    const scale = reciprocal(matrix[row][column]);
    if (scale.n !== scale.d) {
      const next = matrix.map((values) => [...values]);
      next[row] = next[row].map((value) => mul(value, scale));
      record({ type: "scale", row, factor: format(scale) }, next);
    }
    for (let other = 0; other < matrix.length; other++) {
      if (other === row || matrix[other][column].n === 0n) continue;
      const factor = neg(matrix[other][column]);
      const next = matrix.map((values) => [...values]);
      next[other] = next[other].map((value, j) => add(value, mul(factor, matrix[row][j])));
      record({ type: "add", target: other, source: row, factor: format(factor) }, next);
    }
    pivots.push(column);
    row++;
  }
  const coefficientPivots = pivots.filter((column) => column < variables);
  const rankA = coefficientPivots.length;
  const free = Array.from({ length: variables }, (_, i) => i).filter((i) => !coefficientPivots.includes(i));
  const inconsistent = pivots.includes(variables);
  const particular = Array.from({ length: variables }, () => q(0n));
  if (!inconsistent)
    coefficientPivots.forEach((column, i) => {
      particular[column] = matrix[i][variables];
    });
  // The nullspace belongs to A even when Ax=b is inconsistent. Reduce A with a
  // zero right-hand side independently so an augmented-only pivot cannot hide it.
  const homogeneous = inconsistent ? analyzeSystem(raw.map((values) => [...values.slice(0, -1), "0"])) : null;
  const nullDirections =
    homogeneous?.nullDirections ??
    free.map((freeColumn) => {
      const direction = Array.from({ length: variables }, () => q(0n));
      direction[freeColumn] = q(1n);
      coefficientPivots.forEach((column, i) => {
        direction[column] = neg(matrix[i][freeColumn]);
      });
      return direction.map(format);
    });
  return {
    rref: formatMatrix(matrix),
    steps,
    rankA,
    rankAugmented: pivots.length,
    classification: inconsistent ? "inconsistent" : free.length ? "infinite" : "unique",
    pivotColumns: coefficientPivots.map((column) => column + 1),
    freeColumns: free.map((column) => column + 1),
    particular: inconsistent ? null : particular.map(format),
    nullDirections,
  };
}

export const SYSTEM_PRESETS = [
  {
    name: "Unique solution",
    rows: [
      ["1", "1", "1", "4"],
      ["2", "3", "1", "4"],
      ["1", "-1", "2", "9"],
    ],
  },
  {
    name: "A row exchange is necessary",
    rows: [
      ["0", "2", "8"],
      ["3", "1", "7"],
    ],
  },
  {
    name: "Two free variables",
    rows: [
      ["1", "2", "0", "-1", "3"],
      ["0", "0", "1", "4", "2"],
    ],
  },
  {
    name: "Inconsistent equations",
    rows: [
      ["1", "2", "3"],
      ["2", "4", "7"],
    ],
  },
  {
    name: "A homogeneous solution family",
    rows: [
      ["1", "-2", "1", "0"],
      ["0", "1", "3", "0"],
    ],
  },
  {
    name: "Fractions remain exact",
    rows: [
      ["1/2", "1/3", "1"],
      ["1", "-1", "0"],
    ],
  },
] as const;

export const ROW_REDUCTION_TOPICS = [
  "gaussian-and-gauss-jordan-elimination",
  "row-echelon-and-reduced-row-echelon-form",
  "pivot-and-free-variables",
  "homogeneous-and-nonhomogeneous-systems",
  "rank-and-consistency",
] as const;
export function rowReductionPresetForTopic(topic: unknown): number {
  switch (topic) {
    case "row-echelon-and-reduced-row-echelon-form":
      return 1;
    case "pivot-and-free-variables":
      return 2;
    case "homogeneous-and-nonhomogeneous-systems":
      return 4;
    case "rank-and-consistency":
      return 3;
    default:
      return 0;
  }
}
