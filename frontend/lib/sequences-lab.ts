/** Exact proofs for stated families; bounded prefixes are observations only. */
import type { CertificateInput, PeriodicInput, SeriesInput } from "@/lib/sequences-lab-types";

type Q = Readonly<{ n: bigint; d: bigint }>;
export type SequenceValue = { exact: string; approximate: number };
export class SequenceLabError extends RangeError {
  constructor(
    message: string,
    readonly field?: string,
  ) {
    super(message);
  }
}
const MAX_BITS = 1024,
  MAX_INDEX = 1_000_000_000_000n;
function gcd(a: bigint, b: bigint) {
  a = a < 0n ? -a : a;
  while (b) [a, b] = [b, a % b];
  return a;
}
function q(n: bigint, d = 1n): Q {
  if (d === 0n) throw new SequenceLabError("A denominator must be nonzero.");
  if (d < 0n) {
    n = -n;
    d = -d;
  }
  const g = gcd(n, d);
  n /= g;
  d /= g;
  if ([n, d].some((value) => (value < 0n ? -value : value).toString(2).length > MAX_BITS))
    throw new SequenceLabError(
      "This calculation exceeds the bounded exact-arithmetic budget. Use simpler fractions; raw inputs are unchanged.",
    );
  return { n, d };
}
const ZERO = q(0n),
  ONE = q(1n);
const add = (a: Q, b: Q) => q(a.n * b.d + b.n * a.d, a.d * b.d),
  neg = (a: Q) => ({ n: -a.n, d: a.d }),
  sub = (a: Q, b: Q) => add(a, neg(b));
const mul = (a: Q, b: Q) => q(a.n * b.n, a.d * b.d),
  div = (a: Q, b: Q) => q(a.n * b.d, a.d * b.n);
const abs = (a: Q) => ({ n: a.n < 0n ? -a.n : a.n, d: a.d });
const compare = (a: Q, b: Q) => (a.n * b.d < b.n * a.d ? -1 : a.n * b.d > b.n * a.d ? 1 : 0);
const floor = (a: Q) => (a.n >= 0n ? a.n / a.d : -((-a.n + a.d - 1n) / a.d)),
  ceil = (a: Q) => -floor(neg(a));
const maxIndex = (a: bigint, b = 1n) => (a > b ? a : b);
function exact(value: Q): SequenceValue {
  const numerator = (value.n < 0n ? -value.n : value.n).toString(),
    denominator = value.d.toString();
  const n = numerator.slice(0, 15),
    d = denominator.slice(0, 15);
  const approximate =
    (((value.n < 0n ? -1 : 1) * Number(n)) / Number(d)) *
    10 ** (numerator.length - n.length - denominator.length + d.length);
  if (!Number.isFinite(approximate))
    throw new SequenceLabError("This value is outside the bounded plotting range. Use smaller parameters.");
  return { exact: value.d === 1n ? String(value.n) : `${value.n}/${value.d}`, approximate };
}
function parse(value: string, field: string): Q {
  if (
    typeof value !== "string" ||
    value.length > 24 ||
    !/^[+-]?\d{1,6}(?:\/[+-]?\d{1,6})?$/.test(value.trim())
  )
    throw new SequenceLabError(
      "Finish an integer or fraction with at most six digits per integer, such as -2 or 3/4.",
      field,
    );
  const [n, d = "1"] = value.trim().split("/");
  if (BigInt(d) === 0n) throw new SequenceLabError("A fraction denominator must be nonzero.", field);
  const result = q(BigInt(n), BigInt(d));
  if (abs(result).n > 10_000n * result.d)
    throw new SequenceLabError("Use a parameter with magnitude at most 10,000.", field);
  return result;
}
function positive(value: string, field: string): Q {
  const result = parse(value, field);
  if (result.n <= 0n) throw new SequenceLabError("Use a strictly positive value.", field);
  return result;
}
export function sequencePrediction(value: string): SequenceValue {
  return exact(parse(value, "prediction"));
}
function integer(value: string, field: string, max = MAX_INDEX): bigint {
  if (
    typeof value !== "string" ||
    value.length > 13 ||
    !/^\d{1,13}$/.test(value) ||
    BigInt(value) < 1n ||
    BigInt(value) > max
  )
    throw new SequenceLabError(`Use a positive whole index from 1 through ${max}.`, field);
  return BigInt(value);
}
function power(value: Q, exponent: number): Q {
  if (!Number.isInteger(exponent) || exponent < 0 || exponent > 32)
    throw new SequenceLabError("Exact geometric powers are bounded to exponents 0 through 32.");
  let result = ONE;
  for (let i = 0; i < exponent; i++) result = mul(result, value);
  return result;
}
function strictThreshold(c: Q, d: Q, b: Q, epsilon: Q) {
  return maxIndex(floor(div(sub(div(c, epsilon), b), d)) + 1n);
}

export type CertificateResult = {
  index: string;
  term: SequenceValue;
  limit: SequenceValue;
  error: SequenceValue;
  epsilon: SequenceValue;
  monotonicity: "nonincreasing" | "nondecreasing" | "constant";
  limitCertificate: {
    valid: boolean;
    minimum: string;
    witness: null | { index: string; term: SequenceValue; error: SequenceValue };
  };
  cauchyCertificate: {
    valid: boolean;
    minimum: string;
    supremum: SequenceValue;
    supremumAttained: boolean;
    witness: null | { first: string; second: string; distance: SequenceValue };
  };
};
export function sequenceCertificates(input: CertificateInput): CertificateResult {
  const L = parse(input.center, "center"),
    c = parse(input.coefficient, "coefficient"),
    d = positive(input.scale, "scale"),
    b = parse(input.offset, "offset"),
    epsilon = positive(input.epsilon, "epsilon"),
    N = integer(input.index, "index");
  if (compare(add(d, b), ZERO) <= 0)
    throw new SequenceLabError(
      "The denominator d + b must be positive at n = 1; d is already positive.",
      "offset",
    );
  const k = abs(c),
    errorAt = (n: bigint) => div(k, add(mul(d, q(n)), b)),
    termAt = (n: bigint) => add(L, div(c, add(mul(d, q(n)), b)));
  const error = errorAt(N),
    limitValid = compare(error, epsilon) < 0,
    cauchyValid = compare(error, epsilon) <= 0;
  const limitMinimum = k.n === 0n ? 1n : strictThreshold(k, d, b, epsilon),
    cauchyMinimum = k.n === 0n ? 1n : maxIndex(ceil(div(sub(div(k, epsilon), b), d)));
  let pair: CertificateResult["cauchyCertificate"]["witness"] = null;
  if (!cauchyValid) {
    const gap = sub(error, epsilon),
      m = maxIndex(strictThreshold(k, d, b, gap), N + 1n),
      distance = sub(error, errorAt(m));
    if (compare(distance, epsilon) <= 0)
      throw new SequenceLabError("The finite Cauchy witness could not be certified within the exact model.");
    pair = { first: String(N), second: String(m), distance: exact(distance) };
  }
  return {
    index: String(N),
    term: exact(termAt(N)),
    limit: exact(L),
    error: exact(error),
    epsilon: exact(epsilon),
    monotonicity: c.n === 0n ? "constant" : c.n > 0n ? "nonincreasing" : "nondecreasing",
    limitCertificate: {
      valid: limitValid,
      minimum: String(limitMinimum),
      witness: limitValid ? null : { index: String(N), term: exact(termAt(N)), error: exact(error) },
    },
    cauchyCertificate: {
      valid: cauchyValid,
      minimum: String(cauchyMinimum),
      supremum: exact(error),
      supremumAttained: c.n === 0n,
      witness: pair,
    },
  };
}

export type PeriodicResult = {
  period: number;
  coefficient: SequenceValue;
  prefix: Array<{ index: string; value: SequenceValue }>;
  observedMinimum: SequenceValue;
  observedMaximum: SequenceValue;
  clusterValues: SequenceValue[];
  limsup: SequenceValue;
  liminf: SequenceValue;
  converges: boolean;
  tail: string;
  tailSupremum: { value: SequenceValue; attained: boolean; index: string | null };
  tailInfimum: { value: SequenceValue; attained: boolean; index: string | null };
  branches: Array<{
    residue: number;
    limit: SequenceValue;
    firstTailIndex: string;
    firstTailValue: SequenceValue;
  }>;
  selected: {
    branch: string;
    selectedIndex: string;
    originalIndex: string;
    value: SequenceValue;
    limit: SequenceValue;
  };
};
export function periodicSequence(input: PeriodicInput): PeriodicResult {
  if (!Array.isArray(input.bases) || input.bases.length < 1 || input.bases.length > 4)
    throw new SequenceLabError("Use one through four periodic base values.", "period");
  const bases = Array.from(input.bases, (value, i) => parse(value, `base-${i}`)),
    c = parse(input.coefficient, "coefficient"),
    count = integer(input.prefix, "prefix", 48n),
    N = integer(input.tail, "tail"),
    r = integer(input.branch, "branch", BigInt(bases.length)),
    j = integer(input.selected, "selected");
  const period = BigInt(bases.length),
    at = (n: bigint) => add(bases[Number((n - 1n) % period)], div(c, q(n)));
  const prefix = Array.from({ length: Number(count) }, (_, i) => ({
    index: String(i + 1),
    raw: at(BigInt(i + 1)),
  }));
  const sorted = [...bases].sort(compare),
    low = sorted[0],
    high = sorted.at(-1)!;
  const candidates = bases.map((value, i) => {
    const residue = BigInt(i + 1),
      first = N + ((((residue - N) % period) + period) % period);
    return { residue: i + 1, base: value, index: first, value: at(first) };
  });
  const byValue = (a: (typeof candidates)[number], b: (typeof candidates)[number]) =>
    compare(a.value, b.value) || (a.index < b.index ? -1 : a.index > b.index ? 1 : 0);
  const minimum = [...candidates].sort(byValue)[0],
    maximum = [...candidates].sort(
      (a, b) => compare(b.value, a.value) || (a.index < b.index ? -1 : a.index > b.index ? 1 : 0),
    )[0];
  const sup =
    c.n > 0n
      ? { value: maximum.value, attained: true, index: String(maximum.index) }
      : c.n === 0n
        ? {
            value: high,
            attained: true,
            index: String(
              candidates
                .filter((x) => compare(x.base, high) === 0)
                .reduce((a, b) => (a.index < b.index ? a : b)).index,
            ),
          }
        : { value: high, attained: false, index: null };
  const inf =
    c.n < 0n
      ? { value: minimum.value, attained: true, index: String(minimum.index) }
      : c.n === 0n
        ? {
            value: low,
            attained: true,
            index: String(
              candidates
                .filter((x) => compare(x.base, low) === 0)
                .reduce((a, b) => (a.index < b.index ? a : b)).index,
            ),
          }
        : { value: low, attained: false, index: null };
  const clusters = sorted.filter((value, i) => i === 0 || compare(value, sorted[i - 1]) !== 0),
    selectedIndex = r + period * (j - 1n);
  return {
    period: bases.length,
    coefficient: exact(c),
    prefix: prefix.map((item) => ({ index: item.index, value: exact(item.raw) })),
    observedMinimum: exact(prefix.reduce((a, b) => (compare(a.raw, b.raw) < 0 ? a : b)).raw),
    observedMaximum: exact(prefix.reduce((a, b) => (compare(a.raw, b.raw) > 0 ? a : b)).raw),
    clusterValues: clusters.map(exact),
    limsup: exact(high),
    liminf: exact(low),
    converges: clusters.length === 1,
    tail: String(N),
    tailSupremum: { ...sup, value: exact(sup.value) },
    tailInfimum: { ...inf, value: exact(inf.value) },
    branches: candidates.map((item) => ({
      residue: item.residue,
      limit: exact(item.base),
      firstTailIndex: String(item.index),
      firstTailValue: exact(item.value),
    })),
    selected: {
      branch: String(r),
      selectedIndex: String(j),
      originalIndex: String(selectedIndex),
      value: exact(at(selectedIndex)),
      limit: exact(bases[Number(r - 1n)]),
    },
  };
}

export type SeriesResult = {
  family: SeriesInput["family"];
  terms: string;
  firstIndex: string;
  partialSum: SequenceValue;
  prefix: Array<{ index: string; term: SequenceValue; partial: SequenceValue }>;
  ordinary: {
    classification: "absolute" | "conditional" | "divergent";
    sum: SequenceValue | null;
    reason: string;
  };
  certificate: null | {
    kind: "exact-error" | "sufficient-bound";
    bound: SequenceValue;
    signedRemainder: SequenceValue | null;
    epsilon: SequenceValue;
    valid: boolean;
    minimum: string | null;
    searchLimit: number | null;
    interval: null | { lower: SequenceValue; upper: SequenceValue };
  };
  cesaro: null | { finiteMean: SequenceValue; limit: SequenceValue; error: SequenceValue };
};
export function seriesExperiment(input: SeriesInput): SeriesResult {
  if (!["geometric", "telescoping", "alternating", "grandi"].includes(input.family))
    throw new SequenceLabError("Choose one of the four stated public series families.", "family");
  const c = parse(input.coefficient, "coefficient"),
    max = input.family === "geometric" ? 32n : input.family === "alternating" ? 256n : 1_000_000n,
    N = integer(input.terms, "terms", max);
  // Only the selected family's parameters are parsed; hidden partial inputs survive.
  const epsilon = input.family === "grandi" ? null : positive(input.epsilon, "epsilon");
  const prefix: SeriesResult["prefix"] = [];
  let partial = ZERO;
  function record(index: bigint, term: Q) {
    partial = add(partial, term);
    if (prefix.length < 32) prefix.push({ index: String(index), term: exact(term), partial: exact(partial) });
  }
  if (input.family === "grandi") {
    for (let i = 1n; i <= N && i <= 32n; i++) record(i, i % 2n ? c : neg(c));
    const final = N % 2n ? c : ZERO,
      average = div(mul(c, q((N + 1n) / 2n)), q(N)),
      limit = div(c, q(2n));
    return {
      family: input.family,
      terms: String(N),
      firstIndex: "1",
      partialSum: exact(final),
      prefix,
      ordinary: {
        classification: c.n === 0n ? "absolute" : "divergent",
        sum: c.n === 0n ? exact(ZERO) : null,
        reason:
          c.n === 0n
            ? "Every term is zero."
            : "Terms do not tend to zero; partial sums alternate between c and zero.",
      },
      certificate: null,
      cesaro: { finiteMean: exact(average), limit: exact(limit), error: exact(abs(sub(average, limit))) },
    };
  }
  if (input.family === "geometric") {
    const ratio = parse(input.ratio, "ratio");
    if (compare(abs(ratio), ONE) >= 0)
      throw new SequenceLabError("Use a geometric ratio with absolute value strictly below one.", "ratio");
    for (let i = 0; i < Number(N); i++) record(BigInt(i + 1), mul(c, power(ratio, i)));
    const sum = div(c, sub(ONE, ratio)),
      remainder = div(mul(c, power(ratio, Number(N))), sub(ONE, ratio)),
      bound = abs(remainder);
    let minimum: string | null = null;
    for (let i = 1; i <= 32; i++)
      if (compare(abs(div(mul(c, power(ratio, i)), sub(ONE, ratio))), epsilon!) < 0) {
        minimum = String(i);
        break;
      }
    return {
      family: input.family,
      terms: String(N),
      firstIndex: "1",
      partialSum: exact(partial),
      prefix,
      ordinary: {
        classification: "absolute",
        sum: exact(sum),
        reason:
          "The geometric ratio has absolute value below one; the finite identity and vanishing power prove the infinite sum.",
      },
      certificate: {
        kind: "exact-error",
        bound: exact(bound),
        signedRemainder: exact(remainder),
        epsilon: exact(epsilon!),
        valid: compare(bound, epsilon!) < 0,
        minimum,
        searchLimit: 32,
        interval: null,
      },
      cesaro: null,
    };
  }
  if (input.family === "telescoping") {
    const start = integer(input.start, "start", 1_000_000n);
    for (let i = 0n; i < N && i < 32n; i++) {
      const n = start + i;
      record(n, div(c, q(n * (n + 1n))));
    }
    const sum = div(c, q(start)),
      remainder = div(c, q(start + N)),
      sumN = sub(sum, remainder),
      bound = abs(remainder),
      minimum = maxIndex(floor(sub(div(abs(c), epsilon!), q(start))) + 1n);
    return {
      family: input.family,
      terms: String(N),
      firstIndex: String(start),
      partialSum: exact(sumN),
      prefix,
      ordinary: {
        classification: "absolute",
        sum: exact(sum),
        reason:
          "Each term is c(1/n − 1/(n+1)); finite cancellation and the vanishing reciprocal give the exact sum.",
      },
      certificate: {
        kind: "exact-error",
        bound: exact(bound),
        signedRemainder: exact(remainder),
        epsilon: exact(epsilon!),
        valid: compare(bound, epsilon!) < 0,
        minimum: String(minimum),
        searchLimit: null,
        interval: null,
      },
      cesaro: null,
    };
  }
  for (let n = 1n; n <= N; n++) record(n, div(n % 2n ? c : neg(c), q(n)));
  const next = div((N + 1n) % 2n ? c : neg(c), q(N + 1n)),
    bound = abs(next),
    other = add(partial, next),
    lower = compare(partial, other) < 0 ? partial : other,
    upper = compare(partial, other) > 0 ? partial : other;
  const minimum = maxIndex(floor(div(abs(c), epsilon!)));
  return {
    family: input.family,
    terms: String(N),
    firstIndex: "1",
    partialSum: exact(partial),
    prefix,
    ordinary: {
      classification: c.n === 0n ? "absolute" : "conditional",
      sum: c.n === 0n ? exact(ZERO) : null,
      reason:
        c.n === 0n
          ? "Every term is zero."
          : "Alternating magnitudes |c|/n decrease to zero, so the alternating-series theorem proves convergence; the nonzero absolute harmonic series diverges.",
    },
    certificate: {
      kind: "sufficient-bound",
      bound: exact(bound),
      signedRemainder: null,
      epsilon: exact(epsilon!),
      valid: compare(bound, epsilon!) < 0,
      minimum: String(minimum),
      searchLimit: null,
      interval: { lower: exact(lower), upper: exact(upper) },
    },
    cesaro: null,
  };
}
