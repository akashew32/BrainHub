/** Public fixed families. No private questions, executable expressions or owned data. */
type Rational = { readonly n: bigint; readonly d: bigint };
const gcd = (a: bigint, b: bigint): bigint => {
  let x = a < 0n ? -a : a,
    y = b < 0n ? -b : b;
  while (y) [x, y] = [y, x % y];
  return x;
};
const rational = (n: bigint | number, d: bigint | number = 1): Rational => {
  let numerator = BigInt(n),
    denominator = BigInt(d);
  if (!denominator) throw new RangeError("A denominator must be positive.");
  if (denominator < 0n) {
    numerator = -numerator;
    denominator = -denominator;
  }
  const factor = gcd(numerator, denominator);
  return { n: numerator / factor, d: denominator / factor };
};
const add = (a: Rational, b: Rational) => rational(a.n * b.d + b.n * a.d, a.d * b.d);
const sub = (a: Rational, b: Rational) => rational(a.n * b.d - b.n * a.d, a.d * b.d);
const mul = (a: Rational, b: Rational) => rational(a.n * b.n, a.d * b.d);
const div = (a: Rational, b: Rational) => rational(a.n * b.d, a.d * b.n);
const abs = (a: Rational) => rational(a.n < 0n ? -a.n : a.n, a.d);
const compare = (a: Rational, b: Rational) => {
  const difference = a.n * b.d - b.n * a.d;
  return difference < 0n ? -1 : difference > 0n ? 1 : 0;
};
const text = (a: Rational) => (a.d === 1n ? String(a.n) : `${a.n}/${a.d}`);
const number = (a: Rational) => Number(a.n) / Number(a.d);
const half = (a: Rational, b: Rational) => div(add(a, b), rational(2));

/** Only bounded integers or p/q, never JavaScript or a general expression grammar. */
function readRational(raw: unknown, bound = 1000): Rational | null {
  if (typeof raw !== "string" || raw.length > 24) return null;
  const match = /^([+-]?\d{1,6})(?:\/(\d{1,6}))?$/.exec(raw.trim());
  if (!match) return null;
  const n = Number(match[1]),
    d = Number(match[2] ?? 1);
  return Math.abs(n) <= bound && d >= 1 && d <= bound ? rational(n, d) : null;
}
export function rationalPrediction(
  raw: string,
  expected: string,
): "blank" | "invalid" | "match" | "different" {
  if (!raw.trim()) return "blank";
  const actual = readRational(raw, 65536),
    target = readRational(expected, 65536);
  if (!actual || !target) return "invalid";
  return compare(actual, target) === 0 ? "match" : "different";
}
export function integerInput(raw: string, minimum: number, maximum: number): number | null {
  if (raw.length > 12 || !/^[+-]?\d+$/.test(raw.trim())) return null;
  const result = Number(raw);
  return Number.isSafeInteger(result) && result >= minimum && result <= maximum ? result : null;
}
const positiveTolerance = (raw: string): Rational | null => {
  const value = readRational(raw);
  return value && compare(value, rational(0)) > 0 && compare(value, rational(2)) <= 0 ? value : null;
};

export const LIMIT_MODES = ["bisection", "one-sided", "epsilon-delta"] as const;
export type LimitsMode = (typeof LIMIT_MODES)[number];
export const LIMIT_MODE_TITLES: Record<LimitsMode, string> = {
  bisection: "Bisection and root guarantees",
  "one-sided": "Nearby limits and a point value",
  "epsilon-delta": "Epsilon–delta certificates",
};
export const LIMIT_TOPIC_MODES = [
  { topic: "numerical-graphical-and-algebraic-limits", mode: "one-sided" },
  { topic: "one-sided-and-infinite-limits", mode: "one-sided" },
  { topic: "limit-laws-and-squeeze-theorem", mode: "one-sided" },
  { topic: "continuity-and-discontinuities", mode: "one-sided" },
  { topic: "intermediate-and-extreme-value-theorems", mode: "bisection" },
  { topic: "epsilon-delta-intuition", mode: "epsilon-delta" },
] as const;
export function limitsModeForTopic(topic: unknown): LimitsMode {
  return LIMIT_TOPIC_MODES.find((item) => item.topic === topic)?.mode ?? "one-sided";
}
export function nearbyFamilyForTopic(topic: unknown): NearbyFamily {
  return topic === "limit-laws-and-squeeze-theorem"
    ? "squeeze"
    : topic === "one-sided-and-infinite-limits"
      ? "infinite"
      : "removable";
}

export const BISECTION_PRESETS = [
  {
    id: "cube-two",
    label: "x³ − 2 on [1, 2]",
    coefficients: [1, 0, 0, -2],
    left: 1,
    right: 2,
  },
  {
    id: "square-two",
    label: "x² − 2 on [1, 2]",
    coefficients: [1, 0, -2],
    left: 1,
    right: 2,
  },
  {
    id: "cube-five",
    label: "x³ − 5 on [1, 2]",
    coefficients: [1, 0, 0, -5],
    left: 1,
    right: 2,
  },
  {
    id: "midpoint-root",
    label: "x³ − x on [−3/2, 3/2]",
    coefficients: [1, 0, -1, 0],
    left: -1.5,
    right: 1.5,
  },
  {
    id: "endpoint-root",
    label: "x² − 1 on [1, 2]",
    coefficients: [1, 0, -1],
    left: 1,
    right: 2,
  },
] as const;
export type BisectionPresetId = (typeof BISECTION_PRESETS)[number]["id"];
export type BisectionRow = {
  step: number;
  midpoint: string;
  value: string;
  left: string;
  right: string;
  width: string;
};
export type BisectionResult = {
  preset: BisectionPresetId;
  requested: number;
  iterations: number;
  termination: "budget" | "midpoint-root" | "endpoint-root";
  left: string;
  right: string;
  width: string;
  estimate: string;
  errorBound: string;
  initialLeft: number;
  initialRight: number;
  leftNumber: number;
  rightNumber: number;
  rows: BisectionRow[];
  explanation: string[];
};
function polynomial(coefficients: readonly number[], x: Rational): Rational {
  return coefficients.reduce((value, coefficient) => add(mul(value, x), rational(coefficient)), rational(0));
}
export function bisect(presetId: string, requested: number): BisectionResult | null {
  const preset = BISECTION_PRESETS.find((item) => item.id === presetId);
  if (!preset || !Number.isInteger(requested) || requested < 0 || requested > 12) return null;
  let left = rational(preset.left * 2, 2),
    right = rational(preset.right * 2, 2);
  let fLeft = polynomial(preset.coefficients, left),
    fRight = polynomial(preset.coefficients, right);
  const rows: BisectionRow[] = [];
  let termination: BisectionResult["termination"] = "budget";
  if (fLeft.n === 0n || fRight.n === 0n) {
    left = right = fLeft.n === 0n ? left : right;
    termination = "endpoint-root";
  } else if (fLeft.n * fRight.n >= 0n) return null;
  for (let step = 1; step <= requested && termination === "budget"; step++) {
    const midpoint = half(left, right),
      value = polynomial(preset.coefficients, midpoint);
    if (value.n === 0n) {
      left = right = midpoint;
      termination = "midpoint-root";
    } else if (fLeft.n * value.n < 0n) {
      right = midpoint;
      fRight = value;
    } else {
      left = midpoint;
      fLeft = value;
    }
    rows.push({
      step,
      midpoint: text(midpoint),
      value: text(value),
      left: text(left),
      right: text(right),
      width: text(sub(right, left)),
    });
  }
  const width = sub(right, left),
    estimate = half(left, right);
  return {
    preset: preset.id,
    requested,
    iterations: rows.length,
    termination,
    left: text(left),
    right: text(right),
    width: text(width),
    estimate: text(estimate),
    errorBound: text(div(width, rational(2))),
    initialLeft: preset.left,
    initialRight: preset.right,
    leftNumber: number(left),
    rightNumber: number(right),
    rows,
    explanation: [
      "Every preset is a polynomial, continuous on its entire stated closed interval. An exact endpoint zero already locates a root; otherwise the preset endpoints have opposite signs, so the intermediate value theorem guarantees at least one root. No uniqueness is assumed.",
      termination === "budget"
        ? `No exact root was encountered. After ${rows.length} exact halvings, the retained interval still has opposite endpoint signs and width ${text(width)}.`
        : `An exact ${termination === "endpoint-root" ? "endpoint" : "midpoint"} root was found. The interval is collapsed to that input and the algorithm stops after ${rows.length} midpoint ${rows.length === 1 ? "evaluation" : "evaluations"}, even if more were requested.`,
      `The estimate ${text(estimate)} is the final bracket midpoint. Its distance from some retained root is at most ${text(div(width, rational(2)))}. Width and midpoint error are different guarantees.`,
      "A finite table is not the existence proof: continuity and the exact sign invariant supply the theorem certificate. All signs and displayed fractions were computed with rational arithmetic.",
    ],
  };
}

export const NEARBY_FAMILIES = [
  { id: "removable", label: "A cancelled rational expression" },
  { id: "jump", label: "Two branches with a jump" },
  { id: "infinite", label: "A positive squared reciprocal" },
  { id: "squeeze", label: "Oscillation with vanishing amplitude" },
] as const;
export type NearbyFamily = (typeof NEARBY_FAMILIES)[number]["id"];
export type NearbyClass = "continuous" | "removable" | "jump" | "infinite";
export const NEARBY_CLASS_LABELS: Record<NearbyClass, string> = {
  continuous: "Continuous at the marked input",
  removable: "A removable point-value mismatch",
  jump: "A jump: the one-sided limits differ",
  infinite: "Infinite divergence: no finite limit",
};
export type NearbyResult = {
  family: NearbyFamily;
  center: number;
  pointValue: number;
  formula: string;
  left: string;
  right: string;
  twoSided: string;
  classification: NearbyClass;
  limit: number | null;
  explanation: string[];
  probes: Array<{ side: string; input: string; output: string }>;
  branches: Array<{ label: string; points: Array<[number, number]> }>;
};
export function nearbyLimits(familyId: string, center: number, pointValue: number): NearbyResult | null {
  const family = NEARBY_FAMILIES.find((item) => item.id === familyId)?.id;
  if (
    !family ||
    !Number.isInteger(center) ||
    center < -2 ||
    center > 2 ||
    !Number.isInteger(pointValue) ||
    pointValue < -6 ||
    pointValue > 6
  )
    return null;
  const limit = family === "removable" ? 2 * center : family === "squeeze" ? 0 : null;
  const classification: NearbyClass =
    family === "jump"
      ? "jump"
      : family === "infinite"
        ? "infinite"
        : pointValue === limit
          ? "continuous"
          : "removable";
  const left = family === "jump" ? "−1" : family === "infinite" ? "+∞" : String(limit);
  const right = family === "jump" ? "2" : left;
  const evaluate = (x: Rational) => {
    const distance = sub(x, rational(center));
    if (distance.n === 0n) return null;
    if (family === "removable") return add(x, rational(center));
    if (family === "jump") return add(distance, rational(distance.n < 0n ? -1 : 2));
    if (family === "infinite") return div(rational(1), mul(distance, distance));
    return number(distance) ** 2 * Math.sin(1 / number(distance));
  };
  const probes: NearbyResult["probes"] = [];
  for (const denominator of [2, 4, 8, 16])
    for (const sign of [-1, 1]) {
      const input = add(rational(center), rational(sign, denominator)),
        output = evaluate(input)!;
      probes.push({
        side: sign < 0 ? "left" : "right",
        input: text(input),
        output: typeof output === "number" ? `${output.toPrecision(7)} (rounded)` : text(output),
      });
    }
  const branches: NearbyResult["branches"] = [-1, 1].map((sign) => ({
    label: sign < 0 ? "Left punctured branch" : "Right punctured branch",
    points: Array.from({ length: 80 }, (_, index) => {
      const input = add(rational(center), rational(sign * (index + 1), 40)),
        output = evaluate(input)!;
      return [number(input), typeof output === "number" ? output : number(output)] as [number, number];
    }),
  }));
  const formula =
    family === "removable"
      ? `$f(x)=\\frac{x^2-(${center})^2}{x-(${center})}$ for $x\\ne${center}$; $f(${center})=${pointValue}$.`
      : family === "jump"
        ? `$f(x)=x-(${center})-1$ for $x<${center}$, $f(x)=x-(${center})+2$ for $x>${center}$; $f(${center})=${pointValue}$.`
        : family === "infinite"
          ? `$f(x)=1/(x-(${center}))^2$ for $x\\ne${center}$; $f(${center})=${pointValue}$.`
          : `$f(x)=(x-(${center}))^2\\sin(1/(x-(${center})))$ for $x\\ne${center}$; $f(${center})=${pointValue}$.`;
  const certificate =
    family === "removable"
      ? `For every x other than ${center}, factoring and cancellation give f(x)=x+(${center}). Both one-sided limits are therefore ${limit}, irrespective of the assigned point value.`
      : family === "jump"
        ? "The left branch tends to −1 and the right branch to 2. These exact affine formulas prove a jump; changing a single point cannot make the one-sided limits agree."
        : family === "infinite"
          ? "For any M>0, the punctured condition 0<|x−a|<1/√M forces f(x)>M on both sides. This is a positive infinite limit, not a finite real value."
          : "For every punctured input, −(x−a)² ≤ f(x) ≤ (x−a)². Both outer polynomials tend to zero, so squeeze proves both one-sided limits and the finite two-sided limit are zero. The oscillating factor has no limit of its own.";
  return {
    family,
    center,
    pointValue,
    formula,
    left,
    right,
    twoSided:
      family === "jump"
        ? "No two-sided limit"
        : family === "infinite"
          ? "+∞ (not a finite real limit)"
          : String(limit),
    classification,
    limit,
    probes,
    branches,
    explanation: [
      certificate,
      limit === null
        ? `The separately assigned value f(${center})=${pointValue} does not alter nearby behavior and cannot repair this discontinuity.`
        : `The finite limit is ${limit}, while the point value is ${pointValue}. ${pointValue === limit ? "They agree, so the function is continuous at the marked input." : "They differ; assigning the finite limit would repair the mismatch."}`,
      "The finite probe table and clipped sampled plot illustrate behavior, but cannot prove a limit for every nearby input. The displayed identity, sign argument or squeeze bound is the certificate.",
    ],
  };
}

export type CertificateFamily = "linear" | "quadratic";
export type CertificateResult = {
  family: CertificateFamily;
  certified: boolean;
  epsilon: string;
  delta: string;
  bound: string;
  boundary: "equality" | "strict" | "not-certified";
  limit: string;
  formula: string;
  witness: { input: string; distance: string; error: string } | null;
  explanation: string[];
};
export function epsilonCertificate(
  family: string,
  slope: number,
  center: number,
  intercept: number,
  epsilonRaw: string,
  deltaRaw: string,
): CertificateResult | null {
  if (
    (family !== "linear" && family !== "quadratic") ||
    ![slope, center, intercept].every(Number.isInteger) ||
    Math.abs(slope) > 5 ||
    Math.abs(center) > 3 ||
    Math.abs(intercept) > 5
  )
    return null;
  const epsilon = positiveTolerance(epsilonRaw),
    delta = positiveTolerance(deltaRaw);
  if (!epsilon || !delta) return null;
  const factor = rational(family === "linear" ? Math.abs(slope) : 2 * Math.abs(center) + 1);
  const bound = mul(factor, delta),
    respectsCap = family === "linear" || compare(delta, rational(1)) <= 0;
  const relation = compare(bound, epsilon),
    certified = respectsCap && relation <= 0;
  const boundary = certified ? (relation === 0 ? "equality" : "strict") : "not-certified";
  const limit = family === "linear" ? rational(slope * center + intercept) : rational(center ** 2);
  let witness: CertificateResult["witness"] = null;
  if (family === "linear" && !certified && slope !== 0) {
    const distance = div(epsilon, abs(rational(slope))),
      input = add(rational(center), distance);
    witness = {
      input: text(input),
      distance: text(distance),
      error: text(epsilon),
    };
  }
  return {
    family,
    certified,
    epsilon: text(epsilon),
    delta: text(delta),
    bound: text(bound),
    boundary,
    limit: text(limit),
    witness,
    formula:
      family === "linear"
        ? `$f(x)=${slope}x+(${intercept})$, $a=${center}$, $L=${text(limit)}$.`
        : `$f(x)=x^2$, $a=${center}$, $L=${text(limit)}$.`,
    explanation:
      family === "linear"
        ? [
            `The exact identity is |f(x)−L|=${Math.abs(slope)}|x−a|. Test only 0<|x−a|<${text(delta)}; the radius boundary and the point a are excluded.`,
            slope === 0
              ? "The output error is identically zero, so every positive radius in this lab works for every positive epsilon."
              : `For every permitted input, the error is strictly below ${text(bound)}. Compare this exact boundary value with epsilon ${text(epsilon)}.`,
            certified
              ? relation === 0
                ? "The boundary error equals epsilon, and the certificate still holds: every permitted input is strictly inside the radius, so its error is strictly smaller. The excluded boundary is not a counterexample."
                : "The boundary error is already below epsilon, so the whole punctured neighborhood satisfies the strict output requirement."
              : `The input ${witness!.input} is strictly inside the proposed radius, with error exactly ${text(epsilon)}. Equality violates the strict output requirement and disproves this radius for this epsilon, not the limit itself.`,
            "All fraction comparisons are exact. Delta is chosen after epsilon and must work for every later permitted input; a finite collection of successful probes would not prove this statement.",
          ]
        : [
            `Factor |x²−a²|=|x−a||x+a|. Under the cap |x−a|<δ≤1, |x+a|<2|a|+1=${text(factor)}, hence the error is strictly below ${text(factor)}δ.`,
            `This sufficient certificate requires both δ≤1 and ${text(factor)}δ≤ε. The proposed values give δ=${text(delta)}, bound=${text(bound)}, and ε=${text(epsilon)}.`,
            certified
              ? "Both certificate conditions hold. Boundary equality with epsilon is allowed because the earlier input/error estimates are strict."
              : "This bound does not certify the proposed radius. It does not prove that the actual quadratic error violates epsilon: a sharper estimate could succeed. No violating input is claimed.",
            "The theorem proves a statement for all permitted real inputs; a finite sample plot cannot establish this guarantee. The radius cap is part of this selected proof, not a claim that it is an optimal radius.",
          ],
  };
}
