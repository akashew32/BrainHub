/**
 * Independently computed numerical models for calculus stage three.
 *
 * Literal prompts bind the authored mathematical conditions. Stored keys,
 * curriculum files and application grading code are never read or imported.
 * Polynomial coefficient calculus, dual propagation, implicit bivariate
 * derivatives and reverse graph accumulation provide separate computations.
 * Static choice/proof bindings record editorial review, not automated proofs.
 */
function factorial(n) {
  let value = 1;
  for (let k = 2; k <= n; k++) value *= k;
  return value;
}
function polynomialValue(coefficients, input) {
  return coefficients.reduceRight(
    (value, coefficient) => value * input + coefficient,
    0,
  );
}
function polynomialDerivative(coefficients, input, order = 1) {
  let current = [...coefficients];
  for (let count = 0; count < order; count++)
    current = current
      .slice(1)
      .map((coefficient, index) => (index + 1) * coefficient);
  return polynomialValue(current, input);
}
function choose(n, k) {
  if (k > n) return 0;
  let result = 1;
  for (let j = 1; j <= k; j++) result = (result * (n - j + 1)) / j;
  return result;
}
function polynomialTaylor(coefficients, center, degree) {
  return Array.from({ length: degree + 1 }, (_, k) =>
    coefficients.reduce(
      (total, coefficient, power) =>
        power < k
          ? total
          : total + coefficient * choose(power, k) * center ** (power - k),
      0,
    ),
  );
}
function exponentialTaylor(rate, center, degree) {
  return Array.from(
    { length: degree + 1 },
    (_, k) => (Math.exp(rate * center) * rate ** k) / factorial(k),
  );
}
function logarithmTaylorAtOne(degree) {
  // Integrate the finite coefficient jet of 1/(1+h); no infinite equality is assumed.
  return Array.from({ length: degree + 1 }, (_, k) =>
    k === 0 ? 0 : (-1) ** (k - 1) / k,
  );
}
function remainderBound(maximum, displacement, degree) {
  return (
    (maximum * Math.abs(displacement) ** (degree + 1)) / factorial(degree + 1)
  );
}
function leastCertifiedDegree(displacement, target) {
  for (let degree = 0; degree <= 100; degree++)
    if (remainderBound(1, displacement, degree) < target) return degree;
  throw new Error("The bounded certificate search did not find a degree.");
}
const dual = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1]],
  mul: (a, b) => [a[0] * b[0], a[1] * b[0] + a[0] * b[1]],
  div: (a, b) => {
    if (b[0] === 0) throw new Error("A dual quotient denominator is zero.");
    return [a[0] / b[0], (a[1] * b[0] - a[0] * b[1]) / b[0] ** 2];
  },
  pow: (a, exponent) =>
    exponent === 0
      ? [1, 0]
      : [a[0] ** exponent, exponent * a[0] ** (exponent - 1) * a[1]],
  exp: (a) => [Math.exp(a[0]), Math.exp(a[0]) * a[1]],
  log: (a) => {
    if (a[0] <= 0) throw new Error("A real logarithm requires positive input.");
    return [Math.log(a[0]), a[1] / a[0]];
  },
  sin: (a) => [Math.sin(a[0]), Math.cos(a[0]) * a[1]],
  cos: (a) => [Math.cos(a[0]), -Math.sin(a[0]) * a[1]],
  atan: (a) => [Math.atan(a[0]), a[1] / (1 + a[0] ** 2)],
  asin: (a) => {
    if (Math.abs(a[0]) >= 1)
      throw new Error("The finite arcsine derivative requires interior input.");
    return [Math.asin(a[0]), a[1] / Math.sqrt(1 - a[0] ** 2)];
  },
};
function localCompose(inner, outer) {
  if (inner[0] !== outer.input)
    throw new Error("The outer derivative uses the wrong preimage.");
  return [outer.value, outer.slope * inner[1]];
}
function inverseSlope(originalSlope) {
  if (originalSlope === 0)
    throw new Error("The reciprocal derivative requires a nonzero slope.");
  return 1 / originalSlope;
}
function falling(power, order) {
  let result = 1;
  for (let k = 0; k < order; k++) result *= power - k;
  return result;
}
function partial(terms, x, y, dx, dy) {
  return terms.reduce(
    (total, [coefficient, px, py]) =>
      px < dx || py < dy
        ? total
        : total +
          coefficient *
            falling(px, dx) *
            falling(py, dy) *
            x ** (px - dx) *
            y ** (py - dy),
    0,
  );
}
function implicitSlope(terms, x, y) {
  if (partial(terms, x, y, 0, 0) !== 0)
    throw new Error("The implicit point is off the curve.");
  const fy = partial(terms, x, y, 0, 1);
  if (fy === 0)
    throw new Error("The implicit graph condition is not available.");
  return -partial(terms, x, y, 1, 0) / fy;
}
function implicitSecond(terms, x, y) {
  const slope = implicitSlope(terms, x, y);
  return (
    -(
      partial(terms, x, y, 2, 0) +
      2 * partial(terms, x, y, 1, 1) * slope +
      partial(terms, x, y, 0, 2) * slope ** 2
    ) / partial(terms, x, y, 0, 1)
  );
}
const reverseNode = (value, parents = []) => ({ value, parents, adjoint: 0 });
const reverseAdd = (a, b) =>
  reverseNode(a.value + b.value, [
    [a, 1],
    [b, 1],
  ]);
const reverseMul = (a, b) =>
  reverseNode(a.value * b.value, [
    [a, b.value],
    [b, a.value],
  ]);
function reverseGradient(computation, values) {
  const inputs = values.map((value) => reverseNode(value));
  const output = computation(...inputs);
  const visited = new Set(),
    order = [];
  function visit(node) {
    if (visited.has(node)) return;
    visited.add(node);
    for (const [parent] of node.parents) visit(parent);
    order.push(node);
  }
  visit(output);
  output.adjoint = 1;
  for (const node of order.reverse())
    for (const [parent, localSlope] of node.parents)
      parent.adjoint += node.adjoint * localSlope;
  return inputs.map((input) => input.adjoint);
}

export const numericModels = [];
numericModels.push({
  id: "derivative-from-first-principles-01",
  prompt: "Use the difference quotient to find $f'(3)$ for $f(x)=x^2-4x+7$.",
  expected: polynomialDerivative([7, -4, 1], 3),
});
numericModels.push({
  id: "derivative-from-first-principles-02",
  prompt:
    "For $f(x)=x^2$ at $a=2$, return $[\\text{secant quotient at }h=1/4,\\ f'(2)]$ in that order.",
  expected: [
    (polynomialValue([0, 0, 1], 2 + 1 / 4) - polynomialValue([0, 0, 1], 2)) /
      (1 / 4),
    polynomialDerivative([0, 0, 1], 2),
  ],
});
numericModels.push({
  id: "derivative-from-first-principles-04",
  prompt:
    "Use a conjugate to find the finite derivative of $f(x)=\\sqrt{x}$ at $x=9$.",
  expected: 1 / (2 * Math.sqrt(9)),
});
numericModels.push({
  id: "derivative-from-first-principles-05",
  prompt:
    "Starting from the difference quotient, find $f'(1)$ for $f(x)=1/(x+1)$.",
  expected: dual.div([1, 0], dual.add([1, 1], [1, 0]))[1],
});
numericModels.push({
  id: "derivative-from-first-principles-06",
  prompt:
    "Let $f(x)=ax+b$ for $x\\le0$ and $f(x)=x^2+3x+2$ for $x>0$. Find $[a,b]$ so that $f$ is differentiable at $0$.",
  expected: [polynomialDerivative([2, 3, 1], 0), polynomialValue([2, 3, 1], 0)],
});
numericModels.push({
  id: "derivative-from-first-principles-08",
  prompt:
    "A displacement is $s(t)=t^2+2t$ meters at time $t$ seconds. What is the instantaneous velocity at $t=3$? Give the numerical value in meters per second.",
  expected: polynomialDerivative([0, 2, 1], 3),
});
numericModels.push({
  id: "derivative-from-first-principles-09",
  prompt:
    "For $f(x)=cx^2+x$, the finite derivative at $x=2$ is $9$. Find the real constant $c$.",
  expected:
    (9 - polynomialDerivative([0, 1], 2)) / polynomialDerivative([0, 0, 1], 2),
});
numericModels.push({
  id: "product-quotient-and-chain-rules-01",
  prompt: "Find $p'(1)$ for $p(x)=(x^2+1)(x-3)$.",
  expected: dual.mul(
    dual.add(dual.pow([1, 1], 2), [1, 0]),
    dual.add([1, 1], [-3, 0]),
  )[1],
});
numericModels.push({
  id: "product-quotient-and-chain-rules-02",
  prompt: "Find $q'(0)$ for $q(x)=(3x+2)/(x^2+1)$.",
  expected: dual.div(
    dual.add(dual.mul([3, 0], [0, 1]), [2, 0]),
    dual.add(dual.pow([0, 1], 2), [1, 0]),
  )[1],
});
numericModels.push({
  id: "product-quotient-and-chain-rules-03",
  prompt: "Find $r'(1)$ for $r(x)=(2x^2-1)^3$.",
  expected: dual.pow(
    dual.add(dual.mul([2, 0], dual.pow([1, 1], 2)), [-1, 0]),
    3,
  )[1],
});
numericModels.push({
  id: "product-quotient-and-chain-rules-04",
  prompt:
    "Suppose $f(2)=3$, $f'(2)=-1$, $g(2)=4$ and $g'(2)=5$. Find $(f/g)'(2)$.",
  expected: dual.div([3, -1], [4, 5])[1],
});
numericModels.push({
  id: "product-quotient-and-chain-rules-06",
  prompt:
    "Suppose $g(1)=3$, $g'(1)=-2$, $f(3)=2$ and $f'(3)=7$. Find the derivative of $f(g(x))$ at $x=1$.",
  expected: localCompose([3, -2], { input: 3, value: 2, slope: 7 })[1],
});
numericModels.push({
  id: "product-quotient-and-chain-rules-08",
  prompt:
    "Let $r(x)=(x+1)/(x-1)$. Return $[r'(3),\\ \\frac{d}{dx}r(2x)\\big|_{x=3/2}]$.",
  expected: [
    dual.div(dual.add([3, 1], [1, 0]), dual.add([3, 1], [-1, 0]))[1],
    dual.div(
      dual.add(dual.mul([2, 0], [3 / 2, 1]), [1, 0]),
      dual.add(dual.mul([2, 0], [3 / 2, 1]), [-1, 0]),
    )[1],
  ],
});
numericModels.push({
  id: "product-quotient-and-chain-rules-09",
  prompt: "Find the derivative at $x=1$ of $F(x)=(1+x^3)^5$.",
  expected: dual.pow(dual.add([1, 0], dual.pow([1, 1], 3)), 5)[1],
});
numericModels.push({
  id: "implicit-and-logarithmic-differentiation-01",
  prompt:
    "On the circle $x^2+y^2=25$, find the derivative $y'$ at the curve point $(3,4)$.",
  expected: implicitSlope(
    [
      [1, 2, 0],
      [1, 0, 2],
      [-25, 0, 0],
    ],
    3,
    4,
  ),
});
numericModels.push({
  id: "implicit-and-logarithmic-differentiation-02",
  prompt:
    "At the point $(1,2)$ on $xy+y^3=10$, find the slope $y'$ of the local $y(x)$ branch.",
  expected: implicitSlope(
    [
      [1, 1, 1],
      [1, 0, 3],
      [-10, 0, 0],
    ],
    1,
    2,
  ),
});
numericModels.push({
  id: "implicit-and-logarithmic-differentiation-03",
  prompt: "For the curve $x^2+xy+y^2=3$, find $y'$ at $(1,1)$.",
  expected: implicitSlope(
    [
      [1, 2, 0],
      [1, 1, 1],
      [1, 0, 2],
      [-3, 0, 0],
    ],
    1,
    1,
  ),
});
numericModels.push({
  id: "implicit-and-logarithmic-differentiation-04",
  prompt: "For $y=x^x$ on $x>0$, find $y'(1)$.",
  expected: dual.exp(dual.mul([1, 1], dual.log([1, 1])))[1],
});
numericModels.push({
  id: "implicit-and-logarithmic-differentiation-05",
  prompt:
    "Let $y=(x-1)^2(x+2)^3$. Use logarithmic differentiation on a neighborhood of $0$ to find $y'(0)$.",
  expected: dual.mul(
    dual.pow(dual.add([0, 1], [-1, 0]), 2),
    dual.pow(dual.add([0, 1], [2, 0]), 3),
  )[1],
});
numericModels.push({
  id: "implicit-and-logarithmic-differentiation-08",
  prompt:
    "The equation $e^y+x^2=2$ passes through $(1,0)$. Find the slope $y'$ of its local branch there.",
  expected: -polynomialDerivative([-2, 0, 1], 1) / Math.exp(0),
});
numericModels.push({
  id: "implicit-and-logarithmic-differentiation-09",
  prompt:
    "For the local upper branch of $x^2+y^2=25$ through $(0,5)$, find $y''$ at that point.",
  expected: implicitSecond(
    [
      [1, 2, 0],
      [1, 0, 2],
      [-25, 0, 0],
    ],
    0,
    5,
  ),
});
numericModels.push({
  id: "implicit-and-logarithmic-differentiation-10",
  prompt:
    "A positive function $y(x)$ satisfies $y(x)^x=e^{x+1}$ on a neighborhood of $x=1$. Find the logarithmic derivative $y'(1)/y(1)$.",
  expected: implicitSlope(
    [
      [1, 1, 1],
      [-1, 1, 0],
      [-1, 0, 0],
    ],
    1,
    2,
  ),
});
numericModels.push({
  id: "derivatives-of-inverse-and-transcendental-functions-01",
  prompt:
    "A continuously differentiable function has a differentiable local inverse $g$ near $f(2)=5$, and $f'(2)=-4$. Find $g'(5)$.",
  expected: inverseSlope(-4),
});
numericModels.push({
  id: "derivatives-of-inverse-and-transcendental-functions-02",
  prompt: "Find the derivative at $x=1$ of $f(x)=\\ln(3x+2)$.",
  expected: dual.log(dual.add(dual.mul([3, 0], [1, 1]), [2, 0]))[1],
});
numericModels.push({
  id: "derivatives-of-inverse-and-transcendental-functions-03",
  prompt:
    "Find the derivative at $x=0$ of $f(x)=2^x$. Give a decimal approximation.",
  expected: dual.exp(dual.mul([0, 1], [Math.log(2), 0]))[1],
});
numericModels.push({
  id: "derivatives-of-inverse-and-transcendental-functions-04",
  prompt:
    "Angles are in radians. Find the derivative of $s(x)=\\sin(2x)$ at $x=\\pi/3$.",
  expected: dual.sin(dual.mul([2, 0], [Math.PI / 3, 1]))[1],
});
numericModels.push({
  id: "derivatives-of-inverse-and-transcendental-functions-05",
  prompt: "Find the derivative of the principal $\\arctan x$ at $x=1$.",
  expected: dual.atan([1, 1])[1],
});
numericModels.push({
  id: "derivatives-of-inverse-and-transcendental-functions-07",
  prompt: "Find the derivative of the principal $\\arcsin x$ at $x=3/5$.",
  expected: dual.asin([3 / 5, 1])[1],
});
numericModels.push({
  id: "derivatives-of-inverse-and-transcendental-functions-08",
  prompt:
    "Return $[\\frac{d}{dx}\\log_3 x\\big|_{x=1},\\ \\frac{d}{dx}\\cos(4x)\\big|_{x=0}]$, with radian angles. A decimal approximation may be used for the first entry.",
  expected: [
    dual.div(dual.log([1, 1]), [Math.log(3), 0])[1],
    dual.cos(dual.mul([4, 0], [0, 1]))[1],
  ],
});
numericModels.push({
  id: "derivatives-of-inverse-and-transcendental-functions-09",
  prompt: "Let $g$ be the inverse of $f(x)=e^{2x}-1$. Find $g'(3)$.",
  expected: inverseSlope(
    dual.add(dual.exp(dual.mul([2, 0], [Math.log(4) / 2, 1])), [-1, 0])[1],
  ),
});
numericModels.push({
  id: "higher-derivatives-and-taylor-polynomials-01",
  prompt: "For $f(x)=x^4-3x^2$, find $f''(1)$.",
  expected: polynomialDerivative([0, 0, -3, 0, 1], 1, 2),
});
numericModels.push({
  id: "higher-derivatives-and-taylor-polynomials-02",
  prompt:
    "What is the coefficient of $x^3$ in the degree-three Taylor polynomial of $e^{2x}$ centered at $0$?",
  expected: exponentialTaylor(2, 0, 3)[3],
});
numericModels.push({
  id: "higher-derivatives-and-taylor-polynomials-03",
  prompt:
    "Write the degree-two Taylor polynomial of $f(x)=x^3$ at $a=1$ as $c_0+c_1(x-1)+c_2(x-1)^2$. Return $[c_0,c_1,c_2]$.",
  expected: polynomialTaylor([0, 0, 0, 1], 1, 2),
});
numericModels.push({
  id: "higher-derivatives-and-taylor-polynomials-04",
  prompt:
    "A function has $f'''(a)=18$. What is the coefficient of $(x-a)^3$ in its third-degree Taylor polynomial at $a$?",
  expected: 18 / factorial(3),
});
numericModels.push({
  id: "higher-derivatives-and-taylor-polynomials-06",
  prompt: "Let $P(t)=e^{-3t}$. Find $P''(0)$.",
  expected: exponentialTaylor(-3, 0, 2)[2] * factorial(2),
});
numericModels.push({
  id: "higher-derivatives-and-taylor-polynomials-08",
  prompt:
    "On the interval from $a$ to $x$, suppose $|f'''(t)|\\le12$ and $|x-a|\\le1/4$. What upper bound does the degree-two Lagrange remainder formula give for $|f(x)-T_2(x)|$ using these data?",
  expected: remainderBound(12, 1 / 4, 2),
});
numericModels.push({
  id: "higher-derivatives-and-taylor-polynomials-09",
  prompt:
    "Write the degree-three Taylor polynomial of $\\ln x$ at $a=1$ as $c_0+c_1(x-1)+c_2(x-1)^2+c_3(x-1)^3$. Return $[c_0,c_1,c_2,c_3]$.",
  expected: logarithmTaylorAtOne(3),
});
numericModels.push({
  id: "higher-derivatives-and-taylor-polynomials-10",
  prompt:
    "For $\\sin x$ centered at $0$, use the general bound $|f^{(n+1)}(t)|\\le1$. What is the least nonnegative degree $n$ whose Lagrange certificate $|x|^{n+1}/(n+1)!$ is strictly less than $1/1000$ at $|x|=1/2$?",
  expected: leastCertifiedDegree(1 / 2, 1 / 1000),
});
numericModels.push({
  id: "automatic-differentiation-intuition-01",
  prompt:
    "Multiply forward pairs $(3,2)$ and $(4,-1)$ using dual-number arithmetic. Return $[\\text{primal},\\text{tangent}]$.",
  expected: dual.mul([3, 2], [4, -1]),
});
numericModels.push({
  id: "automatic-differentiation-intuition-02",
  prompt:
    "Seed $x=(2,1)$, compute $u=x\\cdot x$ and then $y=u+3x$. Return the output pair $[\\text{primal},\\text{tangent}]$.",
  expected: dual.add(dual.mul([2, 1], [2, 1]), dual.mul([3, 0], [2, 1])),
});
numericModels.push({
  id: "automatic-differentiation-intuition-03",
  prompt:
    "Propagate $f(x)=x^3$ from input pair $(2,3)$. Return $[f(2),\\text{output tangent}]$; the seed is deliberately not one.",
  expected: dual.pow([2, 3], 3),
});
numericModels.push({
  id: "automatic-differentiation-intuition-05",
  prompt:
    "With unit input seed at $x=1$, compute $u=x^2$ and $v=u^2+u$. What is the output tangent of $v$?",
  expected: (() => {
    const u = dual.mul([1, 1], [1, 1]);
    return dual.add(dual.mul(u, u), u)[1];
  })(),
});
numericModels.push({
  id: "automatic-differentiation-intuition-06",
  prompt:
    "For the scalar graph $y=uv+u$, reverse-propagate output seed $1$ at $(u,v)=(2,5)$. Return $[\\partial y/\\partial u,\\partial y/\\partial v]$.",
  expected: reverseGradient((u, v) => reverseAdd(reverseMul(u, v), u), [2, 5]),
});
numericModels.push({
  id: "automatic-differentiation-intuition-09",
  prompt:
    "Seed $x=(1,1)$ and evaluate $y=(x^2+1)/(x+2)$ by forward pairs. Return $[\\text{primal},\\text{tangent}]$.",
  expected: dual.div(
    dual.add(dual.pow([1, 1], 2), [1, 0]),
    dual.add([1, 1], [2, 0]),
  ),
});
numericModels.push({
  id: "automatic-differentiation-intuition-10",
  prompt:
    "For $t=ab$ and $F=t^2+t$, reverse-propagate output seed $1$ at $(a,b)=(2,3)$. Return $[\\partial F/\\partial a,\\partial F/\\partial b]$, adding every path contribution.",
  expected: reverseGradient(
    (a, b) => {
      const t = reverseMul(a, b);
      return reverseAdd(reverseMul(t, t), t);
    },
    [2, 3],
  ),
});

/** Explicit editorial bindings, not a symbolic proof checker. */
export const choiceReviews = [
  {
    id: "derivative-from-first-principles-03",
    prompt:
      "What happens to the finite two-sided derivative of $f(x)=|x-2|$ at $x=2$?",
    choices: [
      "It does not exist: the left quotient tends to $-1$ and the right quotient tends to $1$.",
      "It is $0$ because the point is a minimum.",
      "It is $1$ because absolute values are nonnegative.",
      "It is $-1$ because the left branch determines a two-sided limit.",
    ],
    expected:
      "It does not exist: the left quotient tends to $-1$ and the right quotient tends to $1$.",
  },
  {
    id: "derivative-from-first-principles-10",
    prompt:
      "For $f(x)=|x|^{2/3}$ with $f(0)=0$, which statement about differentiability at $0$ is correct?",
    choices: [
      "The derivative is $0$ because $f(0)=0$.",
      "The derivative is $2/3$ because that is the exponent.",
      "The function is continuous, but its quotient $\\operatorname{sgn}(h)|h|^{-1/3}$ has no finite two-sided limit.",
      "The function is discontinuous because its derivative is not finite.",
    ],
    expected:
      "The function is continuous, but its quotient $\\operatorname{sgn}(h)|h|^{-1/3}$ has no finite two-sided limit.",
  },
  {
    id: "product-quotient-and-chain-rules-05",
    prompt:
      "Assume $g$ is differentiable at $a$ and $f$ is differentiable at $g(a)$. Which is the derivative of $f(g(x))$ at $a$?",
    choices: [
      "$f'(a)g'(a)$",
      "$f'(g(a))g'(a)$",
      "$f(g'(a))$",
      "$f'(g(a))/g'(a)$ without any additional assumptions",
    ],
    expected: "$f'(g(a))g'(a)$",
  },
  {
    id: "product-quotient-and-chain-rules-10",
    prompt:
      "Suppose $g'(a)=0$ and $f$ is differentiable at $g(a)$ with a finite derivative. What follows about $(f\\circ g)'(a)$?",
    choices: [
      "It is undefined because the chain rule divides by $g'(a)$.",
      "It must equal $f'(a)$.",
      "No conclusion is possible unless $g'(a)$ is nonzero.",
      "It is zero, whether or not $g$ is locally one-to-one.",
    ],
    expected: "It is zero, whether or not $g$ is locally one-to-one.",
  },
  {
    id: "implicit-and-logarithmic-differentiation-06",
    prompt:
      "For $F(x,y)=x^2+y^2-1$ at $(1,0)$, what can the usual implicit graph-slope formula establish?",
    choices: [
      "It gives $y'=0$ because $y=0$.",
      "It cannot supply a finite $y'$ there because $F_y=0$; a separate local analysis is required.",
      "It gives $y'=-1$ by canceling a zero denominator.",
      "It proves that every nearby curve point belongs to a differentiable graph over an open interval containing $x=1$.",
    ],
    expected:
      "It cannot supply a finite $y'$ there because $F_y=0$; a separate local analysis is required.",
  },
  {
    id: "derivatives-of-inverse-and-transcendental-functions-06",
    prompt:
      "The function $f(x)=x^3$ has inverse $g(y)=\\sqrt[3]{y}$. What does the inverse-derivative rule say at $y=0$?",
    choices: [
      "It gives $g'(0)=0$ because $f'(0)=0$.",
      "It gives $g'(0)=1/3$ by taking the reciprocal exponent.",
      "Its nonzero-slope hypothesis fails, and $g$ has no finite derivative at zero.",
      "It proves that $g$ is discontinuous at zero.",
    ],
    expected:
      "Its nonzero-slope hypothesis fails, and $g$ has no finite derivative at zero.",
  },
  {
    id: "derivatives-of-inverse-and-transcendental-functions-10",
    prompt:
      "Which comparison of the principal inverse trigonometric derivatives is correct?",
    choices: [
      "$\\arctan x$ has derivative $1/2$ at $x=1$, while $\\arcsin x$ has no finite endpoint derivative at $x=1$.",
      "Both derivatives equal $1/2$ at $x=1$.",
      "Both functions are undefined at $x=1$.",
      "$\\arcsin'(1)=0$ because the principal arcsine has a maximum there.",
    ],
    expected:
      "$\\arctan x$ has derivative $1/2$ at $x=1$, while $\\arcsin x$ has no finite endpoint derivative at $x=1$.",
  },
  {
    id: "higher-derivatives-and-taylor-polynomials-05",
    prompt:
      "Which statement about a degree-$n$ Taylor polynomial of a sufficiently smooth function at $a$ is justified?",
    choices: [
      "It equals the function for every real input whenever all derivatives exist.",
      "Its coefficient of $(x-a)^k$ is always $f^{(k)}(a)$ without a factorial.",
      "A remainder bound needs a derivative bound only at the single center point.",
      "It matches the function's derivatives through order $n$ at $a$, but need not equal the function away from $a$.",
    ],
    expected:
      "It matches the function's derivatives through order $n$ at $a$, but need not equal the function away from $a$.",
  },
  {
    id: "automatic-differentiation-intuition-04",
    prompt:
      "Which description of automatic differentiation is accurate for a valid differentiable computation?",
    choices: [
      "It always estimates a slope from two nearby function evaluations.",
      "It guarantees exact real-number answers even when computations use floating-point arithmetic.",
      "It propagates chain-rule derivatives through the executed operations; floating-point rounding can still affect the numerical result.",
      "It must first construct a closed symbolic formula for the whole function.",
    ],
    expected:
      "It propagates chain-rule derivatives through the executed operations; floating-point rounding can still affect the numerical result.",
  },
  {
    id: "automatic-differentiation-intuition-08",
    prompt:
      "A program computes $|x|$ by returning $x$ when $x\\ge0$ and $-x$ otherwise. At $x=0$ an AD pass follows the first branch and reports tangent $1$. What is the correct conclusion?",
    choices: [
      "It proves that the derivative of $|x|$ at zero is $1$.",
      "This is the executed branch's slope; it does not establish a two-sided derivative of $|x|$ at zero.",
      "It proves that the two-sided derivative is $0$ because a minimum is present.",
      "It proves the function is discontinuous at zero.",
    ],
    expected:
      "This is the executed branch's slope; it does not establish a two-sided derivative of $|x|$ at zero.",
  },
];
export const proofReviews = [
  {
    id: "derivative-from-first-principles-07",
    prompt:
      "Order a proof that a finite derivative at an interior point $a$ implies continuity at $a$. Use every step; independent prerequisites may be arranged in either valid order.",
    choices: [
      "The increment tends to zero, so $\\lim_{h\\to0}f(a+h)=f(a)$ and $f$ is continuous at $a$.",
      "For sufficiently small $h\\ne0$, define $q(h)=[f(a+h)-f(a)]/h$.",
      "Differentiability states that $q(h)$ tends to the finite number $f'(a)$.",
      "The exact identity $f(a+h)-f(a)=h q(h)$ holds; the product tends to $0\\cdot f'(a)=0$ after the quotient limit is known.",
    ],
    expected: [2, 3, 4, 1],
    dependencies: [
      [2, 3],
      [3, 4],
      [4, 1],
    ],
    rationales: {
      1: "Continuity is the conclusion obtained after the entire function increment has limit zero.",
      2: "The punctured quotient must first be defined on domain inputs.",
      3: "The finite quotient limit is exactly the differentiability hypothesis.",
      4: "Multiplying a quantity tending to zero by one tending to a finite value makes the increment tend to zero.",
    },
  },
  {
    id: "product-quotient-and-chain-rules-07",
    prompt:
      "Order a chain-rule proof for differentiable $g$ at $a$ and differentiable $f$ at $b=g(a)$, allowing $g(a+h)-g(a)$ to be zero. Use every step; independent prerequisites may be arranged in either valid order.",
    choices: [
      "Substitute $k=\\Delta g$ and divide by $h\\ne0$ to obtain the quotient $[f'(b)+\\rho(\\Delta g)]\\Delta g/h$.",
      "Write $f(b+k)-f(b)=f'(b)k+k\\rho(k)$ with $\\rho(k)\\to0$ as $k\\to0$ and $\\rho(0)=0$.",
      "Because $\\Delta g\\to0$ and $\\Delta g/h\\to g'(a)$, the product limit is $f'(g(a))g'(a)$.",
      "Set $\\Delta g=g(a+h)-g(a)$. Differentiability of $g$ gives $\\Delta g=g'(a)h+h\\eta(h)$ with $\\eta(h)\\to0$.",
    ],
    expected: [4, 2, 1, 3],
    dependencies: [
      [4, 1],
      [2, 1],
      [1, 3],
    ],
    rationales: {
      1: "The substitution uses both first-order representations and divides only by the original nonzero increment.",
      2: "The remainder representation covers a zero inner increment instead of dividing by it.",
      3: "The two established limits justify the final product, including a zero inner derivative.",
      4: "The inner differentiability hypothesis supplies both its vanishing increment and its limiting quotient.",
    },
  },
  {
    id: "implicit-and-logarithmic-differentiation-07",
    prompt:
      "Order a proof of $(\\ln|u(x)|)'=u'(x)/u(x)$ near $a$, assuming $u$ is differentiable on a neighborhood of $a$ and $u(a)\\ne0$. Use every step.",
    choices: [
      "Because $|u|=su>0$ on this neighborhood, the chain rule gives $(\\ln|u|)'=(su')/(su)$.",
      "Cancel the nonzero sign $s$ to conclude $(\\ln|u|)'=u'/u$ on this neighborhood.",
      "Continuity of $u$ at $a$ gives a neighborhood where $u$ keeps its nonzero sign $s\\in\\{-1,1\\}$.",
      "On this neighborhood $|u|=su$, with constant $s$, so the derivative of $|u|$ is $su'$.",
    ],
    expected: [3, 4, 1, 2],
    dependencies: [
      [3, 4],
      [4, 1],
      [1, 2],
    ],
    rationales: {
      1: "The logarithm is applied only to a positive differentiable function.",
      2: "The fixed sign and original function value are both nonzero here.",
      3: "Differentiability implies continuity, which prevents a sign change sufficiently close to a nonzero value.",
      4: "Fixing the sign makes the absolute value a constant multiple locally.",
    },
  },
  {
    id: "higher-derivatives-and-taylor-polynomials-07",
    prompt:
      "Order a proof that two polynomials $P,Q$ of degree at most $n$ with equal derivatives of orders $0$ through $n$ at $a$ must be identical. Use every step.",
    choices: [
      "For each $k=0,\\ldots,n$, differentiating the centered expansion at $a$ gives $R^{(k)}(a)=k!c_k=0$.",
      "Set $R=P-Q$; all its derivatives of orders $0$ through $n$ vanish at $a$.",
      "Each factorial is nonzero, so all $c_k=0$; hence $R=0$ and $P=Q$ identically.",
      "Expand this polynomial uniquely in the centered monomial basis as $R(x)=\\sum_{k=0}^n c_k(x-a)^k$.",
    ],
    expected: [2, 4, 1, 3],
    dependencies: [
      [2, 4],
      [4, 1],
      [1, 3],
    ],
    rationales: {
      1: "At the center, the kth derivative singles out exactly the kth coefficient multiplied by k factorial.",
      2: "Taking the difference converts equality of data into zero derivative data.",
      3: "A polynomial with every centered coefficient zero is the zero polynomial.",
      4: "Every polynomial of bounded degree has an expansion in powers of the displacement from a.",
    },
  },
  {
    id: "automatic-differentiation-intuition-07",
    prompt:
      "Order a proof that forward pairs seeded by $(a,1)$ for $x$ and $(c,0)$ for constants return the value and derivative of every polynomial computation made from addition and multiplication. Use every step; independent rule cases may be arranged in either valid order.",
    choices: [
      "Structural induction over the finite computation shows that the final pair is $(p(a),p'(a))$.",
      "If two parent pairs contain correct values and derivatives, their product pair has tangent $u'v+uv'$, which is the product rule.",
      "The input seed and constant seeds have the correct values and derivatives, giving the base cases.",
      "If two parent pairs contain correct values and derivatives, their sum pair has tangent $u'+v'$, which is the sum rule.",
    ],
    expected: [3, 2, 4, 1],
    dependencies: [
      [3, 2],
      [3, 4],
      [2, 1],
      [4, 1],
    ],
    rationales: {
      1: "Once the base values and both allowed operation cases are justified, induction covers the finite polynomial graph.",
      2: "The product propagation formula matches the mathematical product derivative.",
      3: "The derivative of the identity input is one, while each fixed constant has derivative zero.",
      4: "Addition preserves the invariant by the sum rule.",
    },
  },
];
