/**
 * Independent mathematical models for every numerical original in real-analysis stage 2.
 * No bank, stored answer, grading implementation, filesystem or application import is used.
 * Full literal prompts bind exact hypotheses to independently implemented models.
 *
 * Rational arithmetic and every strict threshold use BigInt. Root approximation is
 * certified by rational bisection; it is not inferred from a finite sequence prefix.
 * Suprema and infinite intersections use the proved mathematical characterizations
 * documented at their model sites, never extrapolation from sampled terms.
 */
function check(condition, message) {
  if (!condition) throw new Error(message);
}
function gcd(a, b) {
  a = a < 0n ? -a : a;
  b = b < 0n ? -b : b;
  while (b) [a, b] = [b, a % b];
  return a;
}
function Q(n, d = 1n) {
  n = BigInt(n);
  d = BigInt(d);
  check(d !== 0n, "Zero denominator");
  if (d < 0n) {
    n = -n;
    d = -d;
  }
  const g = gcd(n, d);
  return [n / g, d / g];
}
function add(a, b) {
  return Q(a[0] * b[1] + b[0] * a[1], a[1] * b[1]);
}
function neg(a) {
  return [-a[0], a[1]];
}
function sub(a, b) {
  return add(a, neg(b));
}
function mul(a, b) {
  return Q(a[0] * b[0], a[1] * b[1]);
}
function div(a, b) {
  return Q(a[0] * b[1], a[1] * b[0]);
}
function cmp(a, b) {
  const d = a[0] * b[1] - b[0] * a[1];
  return d < 0n ? -1 : d > 0n ? 1 : 0;
}
function abs(a) {
  return a[0] < 0n ? neg(a) : a;
}
function value(a) {
  return Number(a[0]) / Number(a[1]);
}
function floorQ(a) {
  const integer = a[0] / a[1];
  return a[0] < 0n && a[0] % a[1] !== 0n ? integer - 1n : integer;
}
function ceilQ(a) {
  return -floorQ(neg(a));
}
function strictIntegerAbove(a) {
  const n = floorQ(a) + 1n;
  return Number(n < 1n ? 1n : n);
}
function uniformOpenIntervalMultiplier(lower, upper, target) {
  check(
    cmp(lower, Q(0)) > 0 && cmp(lower, upper) < 0 && cmp(target, Q(0)) > 0,
    "A positive open interval and target are required",
  );
  const candidate = ceilQ(div(target, lower));
  const N = candidate < 1n ? 1n : candidate;
  // For all a>lower, N*a > N*lower >= target. Unlike a closed lower
  // endpoint with a strict target, equality at N*lower is permitted here.
  check(cmp(mul(Q(N), lower), target) >= 0, "Uniform limiting bound must hold");
  if (N > 1n) {
    const previous = Q(N - 1n);
    // Since previous*lower<target, the midpoint of lower and the smaller
    // of upper or target/previous is an interior counterexample.
    const witness = div(add(lower, minQ([upper, div(target, previous)])), Q(2));
    check(
      cmp(lower, witness) < 0 && cmp(witness, upper) < 0,
      "Counterexample must be interior",
    );
    check(cmp(mul(previous, witness), target) < 0, "Predecessor must fail");
    // All smaller positive multipliers also fail at this same positive witness.
  }
  return Number(N);
}
function minQ(values) {
  return values.reduce((a, b) => (cmp(a, b) < 0 ? a : b));
}
function maxQ(values) {
  return values.reduce((a, b) => (cmp(a, b) > 0 ? a : b));
}
function square(a) {
  return mul(a, a);
}
function power(a, n) {
  let product = Q(1);
  for (let k = 0; k < n; k++) product = mul(product, a);
  return product;
}
function leastIntegerWithSquareAbove(bound) {
  check(cmp(bound, Q(0)) >= 0, "Nonnegative square threshold required");
  let low = 0n,
    high = 1n;
  while (cmp(Q(high * high), bound) <= 0) high *= 2n;
  while (high - low > 1n) {
    const middle = (high + low) / 2n;
    if (cmp(Q(middle * middle), bound) > 0) high = middle;
    else low = middle;
  }
  // Positive squaring is increasing, so adjacent failing/succeeding integers
  // establish global minimality, rather than just success at the returned n.
  check(cmp(Q((high - 1n) * (high - 1n)), bound) <= 0, "Predecessor must fail");
  return Number(high);
}
function bisectPower(target, exponent, lower, upper, iterations) {
  check(
    cmp(power(lower, exponent), target) <= 0 &&
      cmp(power(upper, exponent), target) >= 0,
    "Initial endpoints must bracket the positive target power",
  );
  for (let i = 0; i < iterations; i++) {
    const middle = div(add(lower, upper), Q(2));
    if (cmp(power(middle, exponent), target) <= 0) lower = middle;
    else upper = middle;
  }
  check(
    cmp(power(lower, exponent), target) <= 0 &&
      cmp(power(upper, exponent), target) >= 0,
    "Bisection invariant lost",
  );
  return [lower, upper];
}
function certifiedPositiveRoot(target) {
  // Completeness gives a unique positive square root. Every rational bracket
  // encloses it by positive squaring; after 80 halvings width < 1e-22 here.
  const [lower, upper] = bisectPower(target, 2, Q(0), add(target, Q(1)), 80);
  check(
    cmp(sub(upper, lower), Q(1, 10n ** 20n)) < 0,
    "Insufficient root precision",
  );
  return value(div(add(lower, upper), Q(2)));
}
function hundredthRootBracket(target) {
  const scaled = mul(target, Q(10000));
  const upper = BigInt(leastIntegerWithSquareAbove(scaled));
  const lower = upper - 1n;
  check(cmp(Q(lower * lower), scaled) < 0, "Strict lower bracket needed");
  return [Number(lower), Number(upper)];
}
function rationalGrid(a, b, N) {
  check(
    cmp(div(Q(1), Q(N)), sub(b, a)) < 0,
    "Mesh must be strictly finer than gap",
  );
  const k = floorQ(mul(Q(N), a)) + 1n;
  const witness = Q(k, BigInt(N));
  check(
    cmp(a, witness) < 0 && cmp(witness, b) < 0,
    "Grid witness not interior",
  );
  return [Number(k), Number(N)];
}
function sumErrorMaximum(dx, dy) {
  // The triangle inequality gives a global bound. A same-sign extreme corner
  // attains it, and the full four permitted signed corners confirm attainment.
  const errors = [
    add(dx, dy),
    add(dx, neg(dy)),
    add(neg(dx), dy),
    add(neg(dx), neg(dy)),
  ];
  return value(maxQ(errors.map(abs)));
}
function absoluteDifferenceMinimum(u, v) {
  // |u| and |v| fixed leave exactly four sign choices, a complete finite domain.
  return value(
    minQ(
      [sub(u, v), sub(u, neg(v)), sub(neg(u), v), sub(neg(u), neg(v))].map(abs),
    ),
  );
}
function positiveRatioBounds(xlo, xhi, ylo, yhi) {
  check(cmp(xlo, Q(0)) > 0 && cmp(ylo, Q(0)) > 0, "Positive ranges required");
  check(cmp(xlo, xhi) <= 0 && cmp(ylo, yhi) <= 0, "Ordered endpoints required");
  // f(x,y)=(x-y)/(x+y) increases with x and decreases with y:
  // the x increment numerator is 2*y*(x2-x1), the y increment numerator
  // is -2*x*(y2-y1), with all cross-multiplied denominators positive.
  // Hence the two corner evaluations are certified global extrema.
  const f = (x, y) => div(sub(x, y), add(x, y));
  return [value(f(xlo, yhi)), value(f(xhi, ylo))];
}
function leastExponentialWidthIndex(initialWidth, divisor, target) {
  // Width_n=initialWidth/divisor^n, n starts at 1. Positive divisor>1
  // makes this monotone; exact predecessor failure certifies minimality.
  check(cmp(divisor, Q(1)) > 0, "Width divisor must exceed one");
  let n = 1,
    denominator = divisor;
  while (cmp(div(initialWidth, denominator), target) >= 0) {
    n++;
    denominator = mul(denominator, divisor);
  }
  if (n > 1)
    check(
      cmp(div(initialWidth, div(denominator, divisor)), target) >= 0,
      "Previous width must fail strict target",
    );
  return n;
}
function reciprocalIntervalIntersection(center, leftError, rightError) {
  check(
    cmp(leftError, Q(0)) > 0 && cmp(rightError, Q(0)) > 0,
    "Positive reciprocal error coefficients required",
  );
  // Every [center-leftError/n,center+rightError/n] contains center.
  // Archimedean reciprocals make the widths smaller than any positive gap,
  // excluding every other point. This theorem handles all indices exactly.
  return [value(center), value(center)];
}

export const numericModels = [
  {
    id: "ordered-field-properties-01",
    prompt: "The inequality $-3x+5<14$ has solution $x>c$. Enter c.",
    expected: value(div(sub(Q(14), Q(5)), Q(-3))),
  },
  {
    id: "ordered-field-properties-02",
    prompt:
      "For $2\\le x\\le5$, enter the sharp lower and upper bounds of $1/x$ as [lower, upper].",
    expected: [value(div(Q(1), Q(5))), value(div(Q(1), Q(2)))],
  },
  {
    id: "ordered-field-properties-04",
    prompt:
      "Assume $|x-2|\\le1/10$ and $|y+1|\\le1/5$. What is the smallest universal B such that $|x+y-1|\\le B$?",
    expected: sumErrorMaximum(Q(1, 10), Q(1, 5)),
  },
  {
    id: "ordered-field-properties-05",
    prompt:
      "Among real u and v satisfying $|u|=3$ and $|v|=5$, what is the smallest possible value of $|u-v|$?",
    expected: absoluteDifferenceMinimum(Q(3), Q(5)),
  },
  // The sign hypothesis chooses the negative of the unique positive square root.
  {
    id: "ordered-field-properties-08",
    prompt: "A real number a satisfies $a^2=16$ and $a<0$. Enter a.",
    expected: -certifiedPositiveRoot(Q(16)),
  },
  {
    id: "ordered-field-properties-09",
    prompt:
      "For $3\\le x\\le4$ and $1\\le y\\le2$, enter the sharp lower and upper bounds of $(x-y)/(x+y)$ as [lower, upper].",
    expected: positiveRatioBounds(Q(3), Q(4), Q(1), Q(2)),
  },
  {
    id: "completeness-axiom-01",
    prompt:
      "What is $\\sup\\{x\\in\\mathbb R:x\\ge0,\\ x^2<5\\}$? Enter its numerical value.",
    expected: certifiedPositiveRoot(Q(5)),
  },
  // sup(4-1/n)=4: reciprocal errors vanish by Archimedean reasoning.
  // max(-3+2/m) occurs at m=1 because positive reciprocals decrease.
  // Independent choices imply sup(A+B)=sup(A)+sup(B).
  {
    id: "completeness-axiom-04",
    prompt:
      "Let $A=\\{4-1/n:n\\ge1\\}$ and $B=\\{-3+2/m:m\\ge1\\}$, where n and m are positive integers chosen independently. Find $\\sup\\{a+b:a\\in A,b\\in B\\}$.",
    expected: value(add(Q(4), add(Q(-3), div(Q(2), Q(1))))),
  },
  {
    id: "completeness-axiom-08",
    prompt:
      "Let $s=\\sup\\{x\\ge0:x^2<3\\}$. Find the consecutive integers [k, k+1] for which $k/100<s<(k+1)/100$.",
    expected: hundredthRootBracket(Q(3)),
  },
  {
    id: "archimedean-property-01",
    prompt: "What is the least positive integer n satisfying $n>17.4$?",
    expected: strictIntegerAbove(Q(174, 10)),
  },
  {
    id: "archimedean-property-02",
    prompt: "What is the least positive integer n satisfying $(7/100)n>2$?",
    expected: strictIntegerAbove(div(Q(2), Q(7, 100))),
  },
  {
    id: "archimedean-property-03",
    prompt: "What is the least positive integer n such that $1/n<1/64$?",
    expected: strictIntegerAbove(div(Q(1), Q(1, 64))),
  },
  {
    id: "archimedean-property-05",
    prompt:
      "Given only $2<a<3$, what is the least positive integer N that guarantees $Na>10$ for every such real a?",
    expected: uniformOpenIntervalMultiplier(Q(2), Q(3), Q(10)),
  },
  {
    id: "archimedean-property-08",
    prompt: "Enter [floor(x), ceiling(x)] for $x=-11/4$.",
    expected: [Number(floorQ(Q(-11, 4))), Number(ceilQ(Q(-11, 4)))],
  },
  // Positive denominators give n > ((7/(1/15))+1)/2.
  // The expression decreases with n; the first successful index is the tail threshold.
  {
    id: "archimedean-property-09",
    prompt:
      "What is the least positive integer N for which $7/(2n-1)<1/15$ holds for every integer $n\\ge N$?",
    expected: strictIntegerAbove(div(add(div(Q(7), Q(1, 15)), Q(1)), Q(2))),
  },
  {
    id: "density-of-rationals-and-irrationals-01",
    prompt:
      "Apply the rational grid construction to $(a,b)=(3/10,7/20)$ with N=100. Enter the integer $k=\\lfloor Na\\rfloor+1$.",
    expected: rationalGrid(Q(3, 10), Q(7, 20), 100)[0],
  },
  {
    id: "density-of-rationals-and-irrationals-02",
    prompt:
      "Apply the grid construction to $(a,b)=(-7/10,-2/3)$ with N=60. Enter [k, N], where $k=\\lfloor Na\\rfloor+1$.",
    expected: rationalGrid(Q(-7, 10), Q(-2, 3), 60),
  },
  {
    id: "density-of-rationals-and-irrationals-04",
    prompt: "What is the least positive integer n such that $\\sqrt2/n<1/100$?",
    expected: leastIntegerWithSquareAbove(mul(Q(2), square(Q(100)))),
  },
  {
    id: "density-of-rationals-and-irrationals-08",
    prompt:
      "Using the midpoint construction, enter the rational halfway between $7/12$ and $5/8$.",
    expected: value(div(add(Q(7, 12), Q(5, 8)), Q(2))),
  },
  {
    id: "density-of-rationals-and-irrationals-10",
    prompt:
      "For $(a,b)=(11/20,14/25)$, choose the smallest positive integer N with $1/N<b-a$, then set $k=\\lfloor Na\\rfloor+1$. Enter [N, k].",
    expected: (() => {
      const a = Q(11, 20),
        b = Q(14, 25),
        N = strictIntegerAbove(div(Q(1), sub(b, a)));
      const [k] = rationalGrid(a, b, N);
      return [N, k];
    })(),
  },
  {
    id: "nested-intervals-01",
    prompt:
      "For $I_n=[3-2/n,3+1/n]$ with n a positive integer, enter the endpoints [lower, upper] of $\\bigcap_{n\\ge1}I_n$.",
    expected: reciprocalIntervalIntersection(Q(3), Q(2), Q(1)),
  },
  {
    id: "nested-intervals-02",
    prompt: "For $I_n=[-1/n,2/n]$, what is the interval width when n=12?",
    expected: value(sub(Q(2, 12), Q(-1, 12))),
  },
  {
    id: "nested-intervals-04",
    prompt:
      "For $I_n=[1-2^{-n},1+2^{-n}]$ with n a positive integer, what is the least n for which the width is strictly less than 1/100?",
    expected: leastExponentialWidthIndex(Q(2), Q(2), Q(1, 100)),
  },
  {
    id: "nested-intervals-09",
    prompt:
      "To bracket the positive root of $x^3=2$, start with [1,2] and perform three midpoint bisections, retaining the half whose endpoint cubes bracket 2. Enter the final [lower, upper] endpoints.",
    expected: bisectPower(Q(2), 3, Q(1), Q(2), 3).map(value),
  },
  {
    id: "construction-of-the-reals-overview-02",
    prompt:
      "For the rational sequence $a_n=1-10^{-n}$, enter the exact error $|a_3-1|$.",
    expected: value(abs(sub(sub(Q(1), Q(1, 10n ** 3n)), Q(1)))),
  },
  // Constants 2 cancel; coefficient difference 1-(-3) controls the exact error.
  // Positive reciprocal decay makes the least successful index the full-tail threshold.
  {
    id: "construction-of-the-reals-overview-04",
    prompt:
      "Let $a_n=2+1/n$ and $b_n=2-3/n$. What is the least positive integer N such that $|a_n-b_n|<1/100$ for every integer $n\\ge N$?",
    expected: strictIntegerAbove(div(abs(sub(Q(1), Q(-3))), Q(1, 100))),
  },
  // Exact algebra (1+1/n)(1-1/n)-1=-1/n^2 yields n^2>100.
  {
    id: "construction-of-the-reals-overview-07",
    prompt:
      "What is the least positive integer n for which the product $(1+1/n)(1-1/n)$ differs from 1 by strictly less than 1/100?",
    expected: leastIntegerWithSquareAbove(div(Q(1), Q(1, 100))),
  },
];
