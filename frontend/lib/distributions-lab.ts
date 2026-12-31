import { DISTRIBUTION_MAX_ROWS, type DistributionInput } from "@/lib/distributions-lab-types";

type Q = { n: bigint; d: bigint };
export type ExactDistributionValue = { exact: string; approximate: number };
export type DistributionPoint = {
  value: ExactDistributionValue;
  probability: ExactDistributionValue;
  cumulative: ExactDistributionValue;
};
export type DistributionSummary = {
  points: DistributionPoint[];
  mean: ExactDistributionValue;
  secondMoment: ExactDistributionValue;
  variance: ExactDistributionValue;
  threshold: ExactDistributionValue;
  atOrBelow: ExactDistributionValue;
  quantileLevel: ExactDistributionValue;
  lowerQuantile: ExactDistributionValue;
  pgf:
    | {
        available: true;
        at: ExactDistributionValue;
        value: ExactDistributionValue;
        factorialSecond: ExactDistributionValue;
        tailSum: ExactDistributionValue;
      }
    | { available: false; reason: string };
};
export type DistributionResult = { ok: true; law: DistributionSummary } | { ok: false; error: string };
export type DistributionTransform = "square" | "affine" | "cap";
function fail(message: string): never {
  throw new Error(message);
}
function gcd(a: bigint, b: bigint) {
  a = a < 0n ? -a : a;
  while (b) [a, b] = [b, a % b];
  return a;
}
function q(n: bigint, d = 1n): Q {
  if (d === 0n) fail("A denominator must be positive and nonzero.");
  if (d < 0n) {
    n = -n;
    d = -d;
  }
  const g = gcd(n, d);
  n /= g;
  d /= g;
  if ((n < 0n ? -n : n).toString(2).length > 1024 || d.toString(2).length > 1024)
    fail(
      "This exact calculation exceeds the lab's bounded arithmetic. Use smaller fractions or fewer rows; your input is retained.",
    );
  return { n, d };
}
const ZERO = q(0n),
  ONE = q(1n);
const add = (a: Q, b: Q) => q(a.n * b.d + b.n * a.d, a.d * b.d);
const sub = (a: Q, b: Q) => q(a.n * b.d - b.n * a.d, a.d * b.d);
const mul = (a: Q, b: Q) => q(a.n * b.n, a.d * b.d);
const div = (a: Q, b: Q) => q(a.n * b.d, a.d * b.n);
const cmp = (a: Q, b: Q) => (a.n * b.d < b.n * a.d ? -1 : a.n * b.d > b.n * a.d ? 1 : 0);
const key = (a: Q) => `${a.n}/${a.d}`;
function exact(a: Q): ExactDistributionValue {
  return {
    exact: a.d === 1n ? String(a.n) : `${a.n}/${a.d}`,
    approximate: Number((a.n * 1_000_000_000n) / a.d) / 1e9,
  };
}
/** Fixed-size grammar: no exponent notation, executable expressions or partial-input coercion. */
function parse(source: string, kind: "value" | "weight" | "parameter" = "value"): Q {
  if (typeof source !== "string" || source.length > 32 || /[\u0000-\u001f\u007f]/u.test(source))
    fail("Use a decimal or integer fraction with at most six digits per part.");
  const text = source.trim();
  const fraction = /^(-?\d{1,6}) *\/ *(\d{1,6})$/.exec(text);
  let result: Q;
  if (fraction) {
    if (BigInt(fraction[2]) === 0n) fail("A fraction denominator must be positive and nonzero.");
    result = q(BigInt(fraction[1]), BigInt(fraction[2]));
  } else {
    if (!/^-?(?:\d{1,6}(?:\.\d{1,6})?|\.\d{1,6})$/.test(text))
      fail("Finish the decimal or fraction; partial text is retained and is not treated as zero.");
    const negative = text.startsWith("-");
    const unsigned = negative ? text.slice(1) : text;
    const [whole = "", part = ""] = unsigned.split(".");
    result = q((negative ? -1n : 1n) * BigInt(`${whole || "0"}${part}`), 10n ** BigInt(part.length));
  }
  const bound = kind === "weight" ? 1_000_000n : 10_000n;
  if ((result.n < 0n ? -result.n : result.n) > bound * result.d)
    fail(
      kind === "weight"
        ? "Each weight must be at most 1,000,000."
        : "Each input value or parameter must have magnitude at most 10,000.",
    );
  if (kind === "weight" && result.n < 0n) fail("Weights must be nonnegative.");
  return result;
}
export function parseDistributionNumber(source: string): ExactDistributionValue {
  return exact(parse(source));
}
export function parseDistributionWeight(source: string): ExactDistributionValue {
  return exact(parse(source, "weight"));
}
function probability(source: string, includeZero: boolean): Q {
  const value = parse(source, "parameter");
  if (value.n < 0n || (!includeZero && value.n === 0n) || value.n > value.d)
    fail(
      includeZero
        ? "Use a probability or PGF input between 0 and 1."
        : "The lower-quantile level must be greater than 0 and at most 1.",
    );
  return value;
}
export function parseDistributionProbability(source: string, lowerQuantile = false): ExactDistributionValue {
  return exact(probability(source, !lowerQuantile));
}
export function parseDistributionTrials(source: string): number {
  if (typeof source !== "string" || !/^(?:[0-9]|1[0-2])$/.test(source))
    fail("Use a whole trial count from 0 through 12.");
  return Number(source);
}
type Pair = { value: Q; weight: Q };
function pairs(rows: readonly DistributionInput[]): Pair[] {
  if (!Array.isArray(rows) || rows.length < 1 || rows.length > DISTRIBUTION_MAX_ROWS)
    fail(`Use between 1 and ${DISTRIBUTION_MAX_ROWS} rows.`);
  const ids = new Set<string>();
  return rows.map((row, index) => {
    if (!row || typeof row.id !== "string" || !row.id || row.id.length > 40 || ids.has(row.id))
      fail("Every input row needs a distinct bounded identity.");
    ids.add(row.id);
    try {
      return { value: parse(row.value), weight: parse(row.weight, "weight") };
    } catch (error) {
      return fail(
        `Row ${index + 1}: ${error instanceof Error ? error.message : "Check the value and weight."}`,
      );
    }
  });
}
function normalized(input: Pair[]): Pair[] {
  const total = input.reduce((s, item) => add(s, item.weight), ZERO);
  if (total.n <= 0n)
    fail("At least one weight must be positive. Zero-weight rows do not create positive-mass support.");
  const merged = new Map<string, Pair>();
  for (const item of input) {
    if (item.weight.n === 0n) continue;
    const id = key(item.value),
      previous = merged.get(id);
    merged.set(id, { value: item.value, weight: previous ? add(previous.weight, item.weight) : item.weight });
  }
  return [...merged.values()]
    .sort((a, b) => cmp(a.value, b.value))
    .map((item) => ({ value: item.value, weight: div(item.weight, total) }));
}
function power(value: Q, exponent: number): Q {
  if (!Number.isInteger(exponent) || exponent < 0 || exponent > 24)
    fail("PGF exponents are bounded to integer counts from 0 to 24.");
  let result = ONE;
  for (let i = 0; i < exponent; i++) result = mul(result, value);
  return result;
}
function summarize(input: Pair[], threshold: Q, level: Q, z: Q): DistributionSummary {
  const law = normalized(input);
  let mean = ZERO,
    second = ZERO,
    cumulative = ZERO,
    atOrBelow = ZERO;
  let lower: Q | undefined;
  const points = law.map((item) => {
    cumulative = add(cumulative, item.weight);
    mean = add(mean, mul(item.value, item.weight));
    second = add(second, mul(mul(item.value, item.value), item.weight));
    if (cmp(item.value, threshold) <= 0) atOrBelow = add(atOrBelow, item.weight);
    if (!lower && cmp(cumulative, level) >= 0) lower = item.value;
    return { value: exact(item.value), probability: exact(item.weight), cumulative: exact(cumulative) };
  });
  if (!lower) fail("The quantile level was not reached by a proper finite law.");
  const variance = sub(second, mul(mean, mean));
  if (variance.n < 0n) fail("The exact variance calculation did not produce a nonnegative value.");
  const countLaw = law.every((item) => item.value.d === 1n && item.value.n >= 0n && item.value.n <= 24n);
  let pgf: DistributionSummary["pgf"];
  if (countLaw) {
    const value = law.reduce((s, item) => add(s, mul(item.weight, power(z, Number(item.value.n)))), ZERO);
    const factorialSecond = law.reduce(
      (s, item) => add(s, mul(mul(item.value, sub(item.value, ONE)), item.weight)),
      ZERO,
    );
    let tailSum = ZERO;
    const maximum = Number(law[law.length - 1].value.n);
    for (let k = 1; k <= maximum; k++)
      tailSum = add(
        tailSum,
        law.filter((item) => item.value.n >= BigInt(k)).reduce((sum, item) => add(sum, item.weight), ZERO),
      );
    pgf = {
      available: true,
      at: exact(z),
      value: exact(value),
      factorialSecond: exact(factorialSecond),
      tailSum: exact(tailSum),
    };
  } else
    pgf = {
      available: false,
      reason:
        "This bounded PGF panel evaluates integer counts from 0 to 24 only. The current finite law is still valid; other supports need a different transform or a larger model.",
    };
  return {
    points,
    mean: exact(mean),
    secondMoment: exact(second),
    variance: exact(variance),
    threshold: exact(threshold),
    atOrBelow: exact(atOrBelow),
    quantileLevel: exact(level),
    lowerQuantile: exact(lower),
    pgf,
  };
}
function result(compute: () => DistributionSummary): DistributionResult {
  try {
    return { ok: true, law: compute() };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Check the bounded finite-law inputs.",
    };
  }
}
export function finiteDistribution(
  rows: readonly DistributionInput[],
  threshold = "0",
  level = "1/2",
  z = "1/2",
): DistributionResult {
  return result(() =>
    summarize(pairs(rows), parse(threshold), probability(level, false), probability(z, true)),
  );
}
export function transformedDistribution(
  rows: readonly DistributionInput[],
  mode: DistributionTransform,
  first = "2",
  second = "1",
): DistributionResult {
  return result(() => {
    if (!["square", "affine", "cap"].includes(mode))
      fail("Choose one of the stated finite transformation rules.");
    // Hidden inputs are not parsed for a different selected rule.
    const a = mode === "square" ? ZERO : parse(first, "parameter"),
      b = mode === "affine" ? parse(second, "parameter") : ZERO;
    const input = pairs(rows).map((item) => ({
      ...item,
      value:
        mode === "square"
          ? mul(item.value, item.value)
          : mode === "cap"
            ? cmp(item.value, a) > 0
              ? a
              : item.value
            : add(mul(a, item.value), b),
    }));
    return summarize(input, ZERO, q(1n, 2n), q(1n, 2n));
  });
}
export function independentCopySum(rows: readonly DistributionInput[]): DistributionResult {
  return result(() => {
    const law = normalized(pairs(rows));
    // Cartesian products model two independent draws, not twice one realized draw.
    const input = law.flatMap((a) =>
      law.map((b) => ({ value: add(a.value, b.value), weight: mul(a.weight, b.weight) })),
    );
    return summarize(input, ZERO, q(1n, 2n), q(1n, 2n));
  });
}
export function binomialDistribution(trials: string, p: string, z = "1/2"): DistributionResult {
  return result(() => {
    const count = parseDistributionTrials(trials),
      success = probability(p, true),
      failure = sub(ONE, success);
    let masses = [ONE];
    for (let n = 0; n < count; n++) {
      const next = Array.from({ length: masses.length + 1 }, () => ZERO);
      masses.forEach((mass, k) => {
        next[k] = add(next[k], mul(mass, failure));
        next[k + 1] = add(next[k + 1], mul(mass, success));
      });
      masses = next;
    }
    return summarize(
      masses.map((weight, index) => ({ value: q(BigInt(index)), weight })),
      ZERO,
      q(1n, 2n),
      probability(z, true),
    );
  });
}
