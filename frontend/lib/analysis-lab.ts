export const ANALYSIS_MODES = ["density", "nested", "bounds"] as const;
export type AnalysisMode = (typeof ANALYSIS_MODES)[number];
export const NESTED_FAMILIES = [
  "closed-shrinking",
  "closed-nonshrinking",
  "open-empty",
  "unbounded-empty",
] as const;
export type NestedFamily = (typeof NESTED_FAMILIES)[number];
export const MAX_ANALYSIS_PREFIX = 24;
export const MAX_DENSITY_GRID = 10_000;

export type ExactReal = {
  numerator: string;
  denominator: string;
  exact: string;
  approximate: number;
};
type Rational = { n: bigint; d: bigint };
type Outcome<T> = { ok: true; value: T } | { ok: false; error: string };
export type AnalysisDraft = {
  a: string;
  b: string;
  grid: string;
  center: string;
  scale: string;
  prefix: string;
  epsilon: string;
  family: NestedFamily;
  direction: "above" | "below";
  boundTarget: "supremum" | "infimum";
};
export type DensityData = {
  a: ExactReal;
  b: ExactReal;
  n: number;
  width: ExactReal;
  mesh: ExactReal;
  floorNa: string;
  m: string;
  candidate: ExactReal;
  interior: boolean;
  certified: boolean;
  sufficientN: string;
  gridPoints: ExactReal[];
  gridCount: string;
  completeListing: boolean;
  candidatePosition: number | null;
};
export type ExactInterval = {
  lower: ExactReal;
  upper: ExactReal | null;
  lowerClosed: boolean;
  upperClosed: boolean;
};
export type NestedData = {
  family: NestedFamily;
  c: ExactReal;
  r: ExactReal;
  prefix: number;
  intervals: ExactInterval[];
  finiteIntersection: ExactInterval;
  prefixWitness: ExactReal;
  infiniteKind: "point" | "interval" | "empty";
  infiniteIntersection: ExactInterval | null;
  proof: string[];
  theorem: string;
  plot: { left: ExactReal; right: ExactReal; clipped: boolean };
  bars: Array<{ left: number; right: number; extendsRight: boolean }>;
};
export type SequenceBoundsData = {
  direction: "above" | "below";
  c: ExactReal;
  d: ExactReal;
  prefix: number;
  terms: Array<{ n: number; value: ExactReal; unitPosition: number }>;
  finiteMinimum: ExactReal;
  finiteMaximum: ExactReal;
  supremum: { value: ExactReal; attained: boolean; firstIndex: string | null };
  infimum: { value: ExactReal; attained: boolean; firstIndex: string | null };
  epsilon: ExactReal;
  threshold: string;
  witness: ExactReal;
  witnessDistance: ExactReal;
  precedingDistance: ExactReal | null;
  epsilonBand: number;
  epsilonBandClipped: boolean;
};
export type AnalysisResult =
  | { mode: "density"; data: DensityData; answer: ExactReal }
  | { mode: "nested"; data: NestedData; answer: NestedData["infiniteKind"] }
  | { mode: "bounds"; data: SequenceBoundsData; answer: ExactReal };

const abs = (n: bigint) => (n < 0n ? -n : n);
function gcd(a: bigint, b: bigint): bigint {
  a = abs(a);
  while (b !== 0n) [a, b] = [b, a % b];
  return a;
}
function rational(n: bigint, d: bigint): Rational {
  if (d === 0n) throw new Error("A fraction must have a positive denominator.");
  if (d < 0n) {
    n = -n;
    d = -d;
  }
  const g = gcd(n, d);
  return { n: n / g, d: d / g };
}
const integer = (value: bigint | number) => rational(BigInt(value), 1n);
const add = (a: Rational, b: Rational) => rational(a.n * b.d + b.n * a.d, a.d * b.d);
const subtract = (a: Rational, b: Rational) => rational(a.n * b.d - b.n * a.d, a.d * b.d);
const multiply = (a: Rational, b: Rational) => rational(a.n * b.n, a.d * b.d);
function divide(a: Rational, b: Rational) {
  if (b.n === 0n) throw new Error("A denominator cannot be zero.");
  return rational(a.n * b.d, a.d * b.n);
}
const compare = (a: Rational, b: Rational) => (a.n * b.d < b.n * a.d ? -1 : a.n * b.d > b.n * a.d ? 1 : 0);
function floor(value: Rational) {
  const q = value.n / value.d;
  return value.n < 0n && value.n % value.d !== 0n ? q - 1n : q;
}
const ceil = (value: Rational) => -floor({ n: -value.n, d: value.d });
function exact(value: Rational): ExactReal {
  return {
    numerator: String(value.n),
    denominator: String(value.d),
    exact: value.d === 1n ? String(value.n) : `${value.n}/${value.d}`,
    approximate: Number(value.n) / Number(value.d),
  };
}
function parse(source: string, limit = 10_000): Rational {
  if (typeof source !== "string" || source.length > 32)
    throw new Error(
      "Use a signed decimal with at most six decimal places or an integer fraction (up to nine digits per part).",
    );
  const text = source.trim(),
    fraction = /^([+-]?\d{1,9})\s*\/\s*(\d{1,9})$/.exec(text);
  let value: Rational;
  if (fraction) {
    if (BigInt(fraction[2]!) === 0n) throw new Error("A fraction must have a positive denominator.");
    value = rational(BigInt(fraction[1]!), BigInt(fraction[2]!));
  } else if (/^[+-]?(?:\d{1,7}(?:\.\d{1,6})?|\.\d{1,6})$/.test(text)) {
    const sign = text.startsWith("-") ? -1n : 1n,
      [whole = "", digits = ""] = text.replace(/^[+-]/, "").split(".");
    value = rational(sign * BigInt(`${whole || "0"}${digits}`), 10n ** BigInt(digits.length));
  } else
    throw new Error(
      "Use a signed decimal with at most six decimal places or an integer fraction (up to nine digits per part).",
    );
  if (abs(value.n) > BigInt(limit) * value.d)
    throw new Error(
      `Keep each value between -${limit.toLocaleString("en-US")} and ${limit.toLocaleString("en-US")}.`,
    );
  return value;
}
function positive(value: Rational, label: string, allowZero = false) {
  if (value.n < 0n || (!allowZero && value.n === 0n))
    throw new Error(`${label} must be ${allowZero ? "nonnegative" : "positive"}.`);
  return value;
}
function whole(source: string, max: number, label: string) {
  if (typeof source !== "string" || !/^[1-9]\d{0,4}$/.test(source) || Number(source) > max)
    throw new Error(`${label} must be a whole number from 1 to ${max}.`);
  return Number(source);
}
function guard<T>(operation: () => T): Outcome<T> {
  try {
    return { ok: true, value: operation() };
  } catch (problem) {
    return {
      ok: false,
      error: problem instanceof Error ? problem.message : "The experiment inputs are invalid.",
    };
  }
}
export function parseAnalysisPrediction(source: string): ExactReal {
  return exact(parse(source, 1_000_000));
}
export function analysisNumberError(source: string, positiveOnly = false, allowZero = false) {
  try {
    const value = parse(source);
    if (positiveOnly) positive(value, "This value", allowZero);
    return null;
  } catch (problem) {
    return problem instanceof Error ? problem.message : "Enter a valid value.";
  }
}
export function analysisIntegerError(source: string, max: number, label: string) {
  try {
    whole(source, max, label);
    return null;
  } catch (problem) {
    return problem instanceof Error ? problem.message : "Enter a valid integer.";
  }
}

export function evaluateDensity(aText: string, bText: string, nText: string): Outcome<DensityData> {
  return guard(() => {
    const a = parse(aText),
      b = parse(bText),
      n = whole(nText, MAX_DENSITY_GRID, "Grid denominator N");
    if (compare(a, b) >= 0) throw new Error("Require a < b; the target is a nonempty open interval.");
    const width = subtract(b, a),
      mesh = rational(1n, BigInt(n)),
      floorNa = floor(multiply(integer(n), a)),
      m = floorNa + 1n,
      candidate = rational(m, BigInt(n));
    const count = ceil(multiply(integer(n), b)) - m;
    const gridCount = count > 0n ? count : 0n;
    const listed = Number(gridCount > 12n ? 12n : gridCount);
    const interior = compare(candidate, b) < 0;
    return {
      a: exact(a),
      b: exact(b),
      n,
      width: exact(width),
      mesh: exact(mesh),
      floorNa: String(floorNa),
      m: String(m),
      candidate: exact(candidate),
      interior,
      certified: compare(mesh, width) < 0,
      sufficientN: String(floor(divide(integer(1), width)) + 1n),
      gridPoints: Array.from({ length: listed }, (_, i) => exact(rational(m + BigInt(i), BigInt(n)))),
      gridCount: String(gridCount),
      completeListing: gridCount <= 12n,
      candidatePosition: interior ? exact(divide(subtract(candidate, a), width)).approximate : null,
    };
  });
}

type Interval = {
  lower: Rational;
  upper: Rational | null;
  lowerClosed: boolean;
  upperClosed: boolean;
};
function publicInterval(value: Interval): ExactInterval {
  return {
    ...value,
    lower: exact(value.lower),
    upper: value.upper ? exact(value.upper) : null,
  };
}
function intersect(intervals: Interval[]): Interval {
  let result = intervals[0]!;
  for (const interval of intervals.slice(1)) {
    const lowerComparison = compare(interval.lower, result.lower);
    const upperComparison =
      interval.upper === null ? 1 : result.upper === null ? -1 : compare(interval.upper, result.upper);
    result = {
      lower: lowerComparison > 0 ? interval.lower : result.lower,
      lowerClosed:
        lowerComparison > 0
          ? interval.lowerClosed
          : lowerComparison < 0
            ? result.lowerClosed
            : interval.lowerClosed && result.lowerClosed,
      upper: upperComparison < 0 ? interval.upper : result.upper,
      upperClosed:
        upperComparison < 0
          ? interval.upperClosed
          : upperComparison > 0
            ? result.upperClosed
            : interval.upperClosed && result.upperClosed,
    };
  }
  return result;
}
export function evaluateNested(
  family: NestedFamily,
  cText: string,
  rText: string,
  prefixText: string,
): Outcome<NestedData> {
  return guard(() => {
    if (!NESTED_FAMILIES.includes(family))
      throw new Error("Choose one of the four analytic interval families.");
    const c = parse(cText),
      r = positive(parse(rText), "Interval scale r"),
      prefix = whole(prefixText, MAX_ANALYSIS_PREFIX, "Finite prefix M");
    const intervals = Array.from({ length: prefix }, (_, index): Interval => {
      const n = integer(index + 1),
        tail = divide(r, n);
      if (family === "closed-shrinking")
        return {
          lower: subtract(c, tail),
          upper: add(c, tail),
          lowerClosed: true,
          upperClosed: true,
        };
      if (family === "closed-nonshrinking")
        return {
          lower: subtract(c, add(r, tail)),
          upper: add(c, add(r, tail)),
          lowerClosed: true,
          upperClosed: true,
        };
      if (family === "open-empty")
        return {
          lower: c,
          upper: add(c, tail),
          lowerClosed: false,
          upperClosed: false,
        };
      return {
        lower: add(c, multiply(n, r)),
        upper: null,
        lowerClosed: true,
        upperClosed: false,
      };
    });
    const finite = intersect(intervals);
    const witness = finite.upper ? divide(add(finite.lower, finite.upper), integer(2)) : finite.lower;
    let infiniteKind: NestedData["infiniteKind"], infinite: Interval | null, theorem: string, proof: string[];
    if (family === "closed-shrinking") {
      infiniteKind = "point";
      infinite = { lower: c, upper: c, lowerClosed: true, upperClosed: true };
      theorem =
        "The nested closed interval theorem applies: nonempty closed intervals lie inside a bounded first interval. Shrinking lengths give uniqueness.";
      proof = [
        "The center c lies in every interval because r/n is positive.",
        "For x ≠ c, the Archimedean property supplies an integer n > r/|x−c|. Then r/n < |x−c|, so x is excluded from that interval.",
        "Thus the full infinite intersection is exactly {c}. A finite prefix calculation alone would not prove this conclusion.",
      ];
    } else if (family === "closed-nonshrinking") {
      infiniteKind = "interval";
      infinite = {
        lower: subtract(c, r),
        upper: add(c, r),
        lowerClosed: true,
        upperClosed: true,
      };
      theorem =
        "The nested closed interval theorem guarantees a nonempty intersection, but the lengths approach 2r rather than zero, so it does not imply uniqueness.";
      proof = [
        "Every x in [c−r,c+r] lies in every larger displayed-family interval, including both endpoint values.",
        "For a point outside [c−r,c+r], let δ be its positive distance from that interval. Choose an integer n > r/δ; the extra margin r/n is then too small to include x.",
        "The exact infinite intersection is [c−r,c+r], a nontrivial interval because r > 0.",
      ];
    } else if (family === "open-empty") {
      infiniteKind = "empty";
      infinite = null;
      theorem =
        "These intervals are open. The nested closed interval theorem does not apply, even though every finite prefix has a nonempty intersection.";
      proof = [
        "Any x ≤ c is excluded from every interval because the left endpoint is open.",
        "For any fixed x > c, choose an integer n > r/(x−c). Then c+r/n < x, so that interval excludes x too.",
        "Every real candidate is excluded somewhere. The finite-prefix midpoint depends on M and is not a witness for all n.",
      ];
    } else {
      infiniteKind = "empty";
      infinite = null;
      theorem =
        "These intervals are closed but the first interval is unbounded. The bounded-first-interval hypothesis is missing; closedness and nesting alone are insufficient.";
      proof = [
        "For any fixed real x, the Archimedean property supplies a positive integer n > (x−c)/r.",
        "Then c+nr > x, so x lies below the left endpoint of that interval and is excluded.",
        "The intersection of all intervals is empty. Each finite prefix still contains its left endpoint and an entire unbounded ray.",
      ];
    }
    const left = intervals[0]!.lower,
      right = intervals[0]!.upper ?? add(finite.lower, r),
      span = subtract(right, left);
    return {
      family,
      c: exact(c),
      r: exact(r),
      prefix,
      intervals: intervals.map(publicInterval),
      finiteIntersection: publicInterval(finite),
      prefixWitness: exact(witness),
      infiniteKind,
      infiniteIntersection: infinite ? publicInterval(infinite) : null,
      proof,
      theorem,
      plot: {
        left: exact(left),
        right: exact(right),
        clipped: family === "unbounded-empty",
      },
      bars: intervals.map((interval) => ({
        left: exact(divide(subtract(interval.lower, left), span)).approximate,
        right: interval.upper ? exact(divide(subtract(interval.upper, left), span)).approximate : 1,
        extendsRight: interval.upper === null,
      })),
    };
  });
}

export function evaluateSequenceBounds(
  direction: "above" | "below",
  cText: string,
  dText: string,
  prefixText: string,
  epsilonText: string,
): Outcome<SequenceBoundsData> {
  return guard(() => {
    if (direction !== "above" && direction !== "below") throw new Error("Choose c + d/n or c − d/n.");
    const c = parse(cText),
      d = positive(parse(dText), "Sequence spread d", true),
      prefix = whole(prefixText, MAX_ANALYSIS_PREFIX, "Finite prefix M"),
      epsilon = positive(parse(epsilonText), "Epsilon ε");
    const term = (n: bigint) =>
      direction === "above" ? add(c, divide(d, integer(n))) : subtract(c, divide(d, integer(n)));
    const first = term(1n),
      last = term(BigInt(prefix)),
      constant = d.n === 0n;
    const threshold = floor(divide(d, epsilon)) + 1n;
    const upper = direction === "above" ? first : c,
      lower = direction === "above" ? c : first;
    return {
      direction,
      c: exact(c),
      d: exact(d),
      prefix,
      terms: Array.from({ length: prefix }, (_, i) => ({
        n: i + 1,
        value: exact(term(BigInt(i + 1))),
        unitPosition: constant ? 0.5 : direction === "above" ? 1 / (i + 1) : 1 - 1 / (i + 1),
      })),
      finiteMinimum: exact(direction === "above" ? last : first),
      finiteMaximum: exact(direction === "above" ? first : last),
      supremum: {
        value: exact(upper),
        attained: constant || direction === "above",
        firstIndex: constant || direction === "above" ? "1" : null,
      },
      infimum: {
        value: exact(lower),
        attained: constant || direction === "below",
        firstIndex: constant || direction === "below" ? "1" : null,
      },
      epsilon: exact(epsilon),
      threshold: String(threshold),
      witness: exact(term(threshold)),
      witnessDistance: exact(divide(d, integer(threshold))),
      precedingDistance: threshold > 1n ? exact(divide(d, integer(threshold - 1n))) : null,
      epsilonBand: constant ? 1 : Math.min(1, exact(divide(epsilon, d)).approximate),
      epsilonBandClipped: constant || compare(epsilon, d) > 0,
    };
  });
}

export const ANALYSIS_DEFAULT_DRAFT: AnalysisDraft = {
  a: "1/5",
  b: "4/5",
  grid: "2",
  center: "2",
  scale: "1",
  prefix: "6",
  epsilon: "1/10",
  family: "closed-shrinking",
  direction: "below",
  boundTarget: "supremum",
};
export function defaultAnalysisDraft(): AnalysisDraft {
  return { ...ANALYSIS_DEFAULT_DRAFT };
}
export const DENSITY_PRESETS = [
  {
    id: "certified",
    label: "Strict mesh guarantee",
    a: "1/5",
    b: "4/5",
    grid: "2",
  },
  {
    id: "uncertified-success",
    label: "Equal mesh, actual witness",
    a: "1/10",
    b: "11/10",
    grid: "1",
  },
  {
    id: "endpoint-failure",
    label: "Equal mesh, endpoint is excluded",
    a: "0",
    b: "1",
    grid: "1",
  },
  {
    id: "negative",
    label: "Negative endpoints and floor",
    a: "-7/5",
    b: "-3/5",
    grid: "2",
  },
  {
    id: "fine-required",
    label: "A finer grid than this lab can display",
    a: "1/3",
    b: "333334/1000000",
    grid: "10000",
  },
] as const;
export function analysisModeForTopic(topic: unknown): AnalysisMode {
  if (topic === "nested-intervals") return "nested";
  if (topic === "completeness-axiom" || topic === "archimedean-property") return "bounds";
  return "density";
}
export function evaluateAnalysis(mode: AnalysisMode, draft: AnalysisDraft): Outcome<AnalysisResult> {
  if (!ANALYSIS_MODES.includes(mode) || !draft || typeof draft !== "object")
    return {
      ok: false,
      error: "Choose a supported analysis experiment and its inputs.",
    };
  if (mode === "bounds" && draft.boundTarget !== "supremum" && draft.boundTarget !== "infimum")
    return {
      ok: false,
      error: "Choose supremum or infimum as the prediction target.",
    };
  if (mode === "density") {
    const result = evaluateDensity(draft.a, draft.b, draft.grid);
    return result.ok
      ? {
          ok: true,
          value: { mode, data: result.value, answer: result.value.candidate },
        }
      : result;
  }
  if (mode === "nested") {
    const result = evaluateNested(draft.family, draft.center, draft.scale, draft.prefix);
    return result.ok
      ? {
          ok: true,
          value: {
            mode,
            data: result.value,
            answer: result.value.infiniteKind,
          },
        }
      : result;
  }
  const result = evaluateSequenceBounds(
    draft.direction,
    draft.center,
    draft.scale,
    draft.prefix,
    draft.epsilon,
  );
  return result.ok
    ? {
        ok: true,
        value: {
          mode: "bounds",
          data: result.value,
          answer: result.value[draft.boundTarget].value,
        },
      }
    : result;
}
