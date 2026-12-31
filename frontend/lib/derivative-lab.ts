/** Bounded exact public experiments. No evaluated input, hidden keys or owned data. */
type Q = Readonly<{ n: bigint; d: bigint }>;
export type Calculation<T> = { ok: true; value: T } | { ok: false; error: string };
export type PolynomialDraft = { coefficients: readonly string[]; center: string };
export type SecantDraft = PolynomialDraft & { increment: string; halvings: string };
export type TaylorDraft = PolynomialDraft & { offset: string; degree: string; radius: string };
export type ForwardDraft = {
  template: string;
  p: string;
  q: string;
  r: string;
  at: string;
  seed: string;
};
export type SecantResult = {
  coefficients: string[];
  center: string;
  pointValue: string;
  derivative: string;
  centeredCoefficients: string[];
  rows: Array<{ increment: string; slope: string; difference: string }>;
};
export type TaylorResult = {
  center: string;
  offset: string;
  degree: number;
  radius: string;
  at: string;
  value: string;
  approximation: string;
  residual: string;
  absoluteResidual: string;
  uniformBound: string;
  covered: boolean;
  coefficients: string[];
  derivatives: string[];
};
export type ForwardResult = {
  template: string;
  value: string;
  derivative: string;
  tangent: string;
  at: string;
  seed: string;
  trace: Array<{ node: string; operation: string; value: string; tangent: string }>;
};
export const POLYNOMIAL_PRESETS = [
  { id: "quadratic", label: "A quadratic at 1", coefficients: ["0", "0", "1", "0", "0"], center: "1" },
  {
    id: "stationary",
    label: "A stationary cubic at 0",
    coefficients: ["0", "0", "0", "1", "0"],
    center: "0",
  },
  { id: "affine", label: "A line at 2", coefficients: ["3", "-2", "0", "0", "0"], center: "2" },
] as const;
export const FORWARD_TEMPLATES = [
  { id: "product", label: "Product: (p x + q)(x² + r)", formula: "$(p x+q)(x^2+r)$" },
  { id: "quotient", label: "Quotient: (x² + p)/(q x + r)", formula: "$(x^2+p)/(q x+r)$" },
  { id: "composition", label: "Composition: (p x² + q)³ + r x", formula: "$(p x^2+q)^3+r x$" },
] as const;

function gcd(a: bigint, b: bigint) {
  a = a < 0n ? -a : a;
  b = b < 0n ? -b : b;
  while (b) [a, b] = [b, a % b];
  return a;
}
function rational(n: bigint, d = 1n): Q {
  if (d === 0n) throw new RangeError("A quotient denominator is zero at this input. No extension is chosen.");
  const factor = gcd(n, d),
    sign = d < 0n ? -1n : 1n;
  const value = { n: (sign * n) / factor, d: (sign * d) / factor };
  if ([value.n, value.d].some((part) => (part < 0n ? -part : part).toString(2).length > 256))
    throw new RangeError(
      "This calculation exceeds the bounded exact-arithmetic size. Use smaller fractions.",
    );
  return value;
}
const zero = () => rational(0n);
const one = () => rational(1n);
const add = (a: Q, b: Q) => rational(a.n * b.d + b.n * a.d, a.d * b.d);
const neg = (a: Q) => rational(-a.n, a.d);
const sub = (a: Q, b: Q) => add(a, neg(b));
const mul = (a: Q, b: Q) => rational(a.n * b.n, a.d * b.d);
const div = (a: Q, b: Q) => rational(a.n * b.d, a.d * b.n);
const absolute = (a: Q) => rational(a.n < 0n ? -a.n : a.n, a.d);
const compare = (a: Q, b: Q) => {
  const difference = a.n * b.d - b.n * a.d;
  return difference < 0n ? -1 : difference > 0n ? 1 : 0;
};
const text = (a: Q) => (a.d === 1n ? String(a.n) : String(a.n) + "/" + String(a.d));
function power(value: Q, exponent: number): Q {
  if (!Number.isInteger(exponent) || exponent < 0 || exponent > 4)
    throw new RangeError("Only the fixed bounded powers in these experiments are allowed.");
  return rational(value.n ** BigInt(exponent), value.d ** BigInt(exponent));
}
function parse(raw: unknown, digits: number, maximumLength: number): Q | null {
  if (typeof raw !== "string" || raw.length > maximumLength) return null;
  const match = new RegExp("^([+-]?\\d{1," + digits + "})(?:/(\\d{1," + digits + "}))?$").exec(raw.trim());
  if (!match || BigInt(match[2] ?? "1") === 0n) return null;
  try {
    return rational(BigInt(match[1]), BigInt(match[2] ?? "1"));
  } catch {
    return null;
  }
}
function bounded(raw: unknown, limit: number, denominator = 1000): Q | null {
  const value = parse(raw, 6, 24);
  if (!value || value.d > BigInt(denominator) || compare(absolute(value), rational(BigInt(limit))) > 0)
    return null;
  // Bound the written numerator too, including unreduced representations.
  const written = typeof raw === "string" ? /^([+-]?\d+)(?:\/(\d+))?$/.exec(raw.trim()) : null;
  if (
    !written ||
    BigInt(written[2] ?? "1") > BigInt(denominator) ||
    absolute(rational(BigInt(written[1]))).n > 100000n
  )
    return null;
  return value;
}
export function scalarValid(
  raw: unknown,
  limit: number,
  denominator = 1000,
  sign: "any" | "positive" | "nonzero" = "any",
) {
  const value = bounded(raw, limit, denominator);
  return Boolean(value && (sign === "any" || (sign === "positive" ? value.n > 0n : value.n !== 0n)));
}
function requireScalar(
  raw: unknown,
  label: string,
  limit: number,
  denominator = 1000,
  sign: "any" | "positive" | "nonzero" = "any",
) {
  const value = bounded(raw, limit, denominator);
  if (!value || (sign === "positive" && value.n <= 0n) || (sign === "nonzero" && value.n === 0n))
    throw new RangeError(
      label +
        ": use " +
        (sign === "positive" ? "a positive " : sign === "nonzero" ? "a nonzero " : "an ") +
        "integer or p/q with magnitude at most " +
        limit +
        " and denominator at most " +
        denominator +
        ".",
    );
  return value;
}
function integer(raw: unknown, maximum: number) {
  if (typeof raw !== "string" || !/^\d$/.test(raw) || Number(raw) > maximum)
    throw new RangeError("Choose one of the bounded integer settings shown.");
  return Number(raw);
}
function record(input: unknown): Record<string, unknown> {
  if (input === null || typeof input !== "object" || Array.isArray(input))
    throw new RangeError("Choose a defined experiment and supply its bounded fields.");
  return input as Record<string, unknown>;
}
function polynomialInput(input: Record<string, unknown>) {
  if (!Array.isArray(input.coefficients) || input.coefficients.length !== 5)
    throw new RangeError("The polynomial requires exactly five coefficients, c0 through c4.");
  return {
    coefficients: input.coefficients.map((raw, index) => requireScalar(raw, "Coefficient c" + index, 100)),
    center: requireScalar(input.center, "Center a", 10),
  };
}
function attempt<T>(work: () => T): Calculation<T> {
  try {
    return { ok: true, value: work() };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof RangeError ? error.message : "The bounded calculation is unavailable.",
    };
  }
}
function polynomial(coefficients: readonly Q[], x: Q) {
  return coefficients.reduceRight((value, coefficient) => add(mul(value, x), coefficient), zero());
}
function binomial(n: number, k: number) {
  let value = 1;
  for (let j = 1; j <= k; j++) value = (value * (n - j + 1)) / j;
  return BigInt(value);
}
function shifted(coefficients: readonly Q[], center: Q) {
  return coefficients.map((_, degree) =>
    coefficients.reduce(
      (total, coefficient, exponent) =>
        exponent < degree
          ? total
          : add(
              total,
              mul(mul(coefficient, rational(binomial(exponent, degree))), power(center, exponent - degree)),
            ),
      zero(),
    ),
  );
}

export function secantAnalysis(raw: unknown): Calculation<SecantResult> {
  return attempt(() => {
    const input = record(raw),
      { coefficients, center } = polynomialInput(input);
    let increment = requireScalar(input.increment, "Secant increment h", 2, 10000, "nonzero");
    const halvings = integer(input.halvings, 6),
      pointValue = polynomial(coefficients, center);
    const centered = shifted(coefficients, center),
      derivative = centered[1];
    const rows: SecantResult["rows"] = [];
    for (let k = 0; k <= halvings; k++) {
      const slope = div(sub(polynomial(coefficients, add(center, increment)), pointValue), increment);
      rows.push({ increment: text(increment), slope: text(slope), difference: text(sub(slope, derivative)) });
      increment = div(increment, rational(2n));
    }
    return {
      coefficients: coefficients.map(text),
      center: text(center),
      pointValue: text(pointValue),
      derivative: text(derivative),
      centeredCoefficients: centered.map(text),
      rows,
    };
  });
}

export function taylorAnalysis(raw: unknown): Calculation<TaylorResult> {
  return attempt(() => {
    const input = record(raw),
      { coefficients, center } = polynomialInput(input);
    const offset = requireScalar(input.offset, "Evaluation offset h", 2, 10000),
      radius = requireScalar(input.radius, "Certificate radius R", 2, 1000, "positive"),
      degree = integer(input.degree, 4),
      centered = shifted(coefficients, center);
    const at = add(center, offset),
      value = polynomial(coefficients, at),
      approximation = polynomial(centered.slice(0, degree + 1), offset),
      residual = sub(value, approximation);
    const bound = centered.reduce(
      (sum, coefficient, k) => (k <= degree ? sum : add(sum, mul(absolute(coefficient), power(radius, k)))),
      zero(),
    );
    const derivatives = centered.map((coefficient, k) => {
      let factorial = 1n;
      for (let j = 2; j <= k; j++) factorial *= BigInt(j);
      return text(mul(coefficient, rational(factorial)));
    });
    return {
      center: text(center),
      offset: text(offset),
      degree,
      radius: text(radius),
      at: text(at),
      value: text(value),
      approximation: text(approximation),
      residual: text(residual),
      absoluteResidual: text(absolute(residual)),
      uniformBound: text(bound),
      covered: compare(absolute(offset), radius) <= 0,
      coefficients: centered.map(text),
      derivatives,
    };
  });
}

type Pair = { value: Q; tangent: Q };
type Node = {
  id: number;
  label: string;
  operation: "input" | "constant" | "sum" | "product" | "quotient" | "power";
  parents: number[];
  constant?: Q;
  exponent?: number;
};
function templateGraph(template: string, parameters: Q[]): Node[] {
  const nodes: Node[] = [];
  function node(label: string, operation: Node["operation"], parents: number[], extra: Partial<Node> = {}) {
    const id = nodes.length;
    nodes.push({ id, label, operation, parents, ...extra });
    return id;
  }
  const x = node("x", "input", []),
    p = node("p", "constant", [], { constant: parameters[0] }),
    q = node("q", "constant", [], { constant: parameters[1] }),
    r = node("r", "constant", [], { constant: parameters[2] }),
    x2 = node("x²", "power", [x], { exponent: 2 });
  if (template === "product") {
    const px = node("p x", "product", [p, x]),
      u = node("u = p x + q", "sum", [px, q]),
      v = node("v = x² + r", "sum", [x2, r]);
    node("y = u v", "product", [u, v]);
  } else if (template === "quotient") {
    const u = node("u = x² + p", "sum", [x2, p]),
      qx = node("q x", "product", [q, x]),
      v = node("v = q x + r", "sum", [qx, r]);
    node("y = u / v", "quotient", [u, v]);
  } else if (template === "composition") {
    const px2 = node("p x²", "product", [p, x2]),
      u = node("u = p x² + q", "sum", [px2, q]),
      cube = node("u³", "power", [u], { exponent: 3 }),
      rx = node("r x", "product", [r, x]);
    node("y = u³ + r x", "sum", [cube, rx]);
  } else throw new RangeError("Choose one of the three fixed computation templates.");
  return nodes;
}
function propagate(nodes: Node[], input: Q, seed: Q): Pair[] {
  const pairs: Pair[] = [];
  for (const node of nodes) {
    const [a, b] = node.parents.map((parent) => pairs[parent]);
    let value: Pair;
    if (node.operation === "input") value = { value: input, tangent: seed };
    else if (node.operation === "constant") value = { value: node.constant!, tangent: zero() };
    else if (node.operation === "sum")
      value = {
        value: add(a.value, b.value),
        tangent: add(a.tangent, b.tangent),
      };
    else if (node.operation === "product")
      value = {
        value: mul(a.value, b.value),
        tangent: add(mul(a.tangent, b.value), mul(a.value, b.tangent)),
      };
    else if (node.operation === "quotient")
      value = {
        value: div(a.value, b.value),
        tangent: div(sub(mul(a.tangent, b.value), mul(a.value, b.tangent)), power(b.value, 2)),
      };
    else
      value = {
        value: power(a.value, node.exponent!),
        tangent: mul(mul(rational(BigInt(node.exponent!)), power(a.value, node.exponent! - 1)), a.tangent),
      };
    pairs.push(value);
  }
  return pairs;
}
export function forwardAnalysis(raw: unknown): Calculation<ForwardResult> {
  return attempt(() => {
    const input = record(raw);
    if (typeof input.template !== "string" || !FORWARD_TEMPLATES.some((item) => item.id === input.template))
      throw new RangeError("Choose one of the three fixed computation templates.");
    const parameters = ["p", "q", "r"].map((key) => requireScalar(input[key], "Parameter " + key, 100)),
      at = requireScalar(input.at, "Input a", 10),
      seed = requireScalar(input.seed, "Input seed", 100);
    const nodes = templateGraph(input.template, parameters),
      pairs = propagate(nodes, at, seed),
      ordinary = propagate(nodes, at, one());
    const output = pairs[pairs.length - 1];
    return {
      template: input.template,
      value: text(output.value),
      tangent: text(output.tangent),
      derivative: text(ordinary[ordinary.length - 1].tangent),
      at: text(at),
      seed: text(seed),
      trace: nodes.map((node) => ({
        node: node.label,
        operation: node.operation,
        value: text(pairs[node.id].value),
        tangent: text(pairs[node.id].tangent),
      })),
    };
  });
}

export function predictionState(
  raw: unknown,
  expected: unknown,
): "blank" | "invalid" | "match" | "different" {
  if (typeof raw !== "string") return "invalid";
  if (!raw.trim()) return "blank";
  const value = parse(raw, 78, 160),
    target = parse(expected, 78, 160);
  if (!value || !target) return "invalid";
  return compare(value, target) === 0 ? "match" : "different";
}
