/**
 * Independent exact models and literal editorial bindings for 24 original
 * real-analysis stage-two practice forms. No bank, answer key, grader,
 * application code, imports or I/O are used by this module.
 * BigInt fractions and bounded exact integer searches establish numeric keys.
 * Infinite-set conclusions use the stated analytic arguments, never a finite
 * prefix extrapolation. Expected values are converted only at the JSON boundary.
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
  check(d !== 0n, "Nonzero denominator");
  if (d < 0n) {
    n = -n;
    d = -d;
  }
  const g = gcd(n, d);
  return [n / g, d / g];
}
const add = (a, b) => Q(a[0] * b[1] + b[0] * a[1], a[1] * b[1]);
const sub = (a, b) => Q(a[0] * b[1] - b[0] * a[1], a[1] * b[1]);
const mul = (a, b) => Q(a[0] * b[0], a[1] * b[1]);
const div = (a, b) => Q(a[0] * b[1], a[1] * b[0]);
const abs = (a) => Q(a[0] < 0n ? -a[0] : a[0], a[1]);
const less = (a, b) => a[0] * b[1] < b[0] * a[1];
const equal = (a, b) => a[0] * b[1] === b[0] * a[1];
const value = (a) => Number(a[0]) / Number(a[1]);
function firstPositive(predicate) {
  for (let n = 1; n <= 1024; n++)
    if (predicate(n)) {
      check(n === 1 || !predicate(n - 1), "Predecessor must fail");
      return n;
    }
  throw new Error("Exact search bound insufficient");
}
function openSharpSum() {
  // Triangle inequality gives the upper bound. A positive endpoint witness
  // y+2=1/6, x-3=2/5-1/k has error exactly B-1/k for arbitrary k>=3.
  // For any B'<B, Archimedes supplies k with 1/k<B-B': this proves leastness.
  const B = add(Q(2, 5), Q(1, 6));
  for (const k of [3, 7, 31, 101]) {
    const xError = sub(Q(2, 5), Q(1, k));
    check(less(abs(xError), Q(2, 5)), "Strict domain witness");
    check(equal(sub(B, add(xError, Q(1, 6))), Q(1, k)), "Exact gap identity");
  }
  return value(B);
}
function negativeRootBracket(radicand, scale) {
  let lower = 0n;
  while ((lower + 1n) ** 2n < radicand * scale ** 2n) lower++;
  const upper = lower + 1n;
  check(
    lower ** 2n < radicand * scale ** 2n &&
      radicand * scale ** 2n < upper ** 2n,
    "Strict root bracket",
  );
  return [-Number(upper), -Number(lower)];
}
function negativeIntegerPartsFromNonintegerFloor(floor) {
  // floor<x<floor+1, so -floor-1<-x<-floor; both endpoints are integers.
  return [-floor - 1, -floor];
}
function singletonFromCommonPoint(point) {
  // For any a, shrinking endpoints a-1/n and a+2/n have intersection {a}:
  // for z!=a, take n>2/|z-a| to exclude z. The supplied common point thus
  // determines a itself. This is an all-later analytic argument, not sampling.
  return [value(point), value(point)];
}

/** Exact independent sign and boundary witnesses used in focused tests. */
export const boundaryEvidence = Object.freeze({
  rationalDomainHoles: [-1, 1],
  negativeQuotientProbes: [-3, 0].map((x) => {
    const numerator = (x + 4) * (x + 1),
      denominator = (x - 1) * (x + 1);
    check(
      denominator !== 0 && numerator * denominator < 0,
      "Negative interior probe",
    );
    return x;
  }),
  strictReciprocalEquality: equal(Q(3, 21), Q(1, 7)),
  closedMultiplierEquality: equal(mul(Q(12), Q(2, 3)), Q(8)),
  shiftedRootSquares: [14n ** 2n < 200n, 15n ** 2n > 200n],
  oscillatingEquality: equal(Q(5, 6 * 50), Q(1, 60)),
  reciprocalTailError: value(abs(sub(div(Q(1), add(Q(2), Q(1, 7))), Q(1, 2)))),
  negativeIntervalComparison: [36 > 35, 144 < 147, 49 > 48, -24 > -25],
});

export const numericModels = [
  {
    id: "ordered-field-properties-01--alt-01",
    prompt:
      "A positive real parameter a makes $-ax+7<-8$ equivalent to $x>5$. Enter a.",
    expected: value(div(Q(15), Q(5))),
  },
  {
    id: "ordered-field-properties-02--alt-01",
    prompt:
      "A real x satisfies $|x-4|\\le1$. Enter the sharp bounds [lower, upper] for $1/x$.",
    expected: [value(div(Q(1), Q(5))), value(div(Q(1), Q(3)))],
  },
  {
    id: "ordered-field-properties-04--alt-01",
    prompt:
      "Independently chosen reals satisfy $|x-3|<2/5$ and $|y+2|\\le1/6$. What is the least nonnegative B for which $|x+y-1|<B$ always holds?",
    expected: openSharpSum(),
  },
  {
    id: "completeness-axiom-04--alt-01",
    prompt:
      "Nonempty real sets A and B satisfy $\\sup A=5/2$ and $\\inf B=-1/3$. With a and b chosen independently, find $\\sup\\{a-b:a\\in A,b\\in B\\}$. No extrema are assumed attained.",
    expected: value(sub(Q(5, 2), Q(-1, 3))),
  },
  {
    id: "completeness-axiom-08--alt-01",
    prompt:
      "Let $s=\\sup\\{x\\in\\mathbb R:x\\ge0,\\ x^2<2\\}$. Enter the consecutive integers [k, k+1] for which $k/100<-s<(k+1)/100$. Use exact square comparisons.",
    expected: negativeRootBracket(2n, 100n),
  },
  {
    id: "archimedean-property-03--alt-01",
    prompt: "What is the least positive integer n such that $3/(2n+1)<1/7$?",
    expected: firstPositive((n) => less(Q(3, 2 * n + 1), Q(1, 7))),
  },
  {
    id: "archimedean-property-05--alt-01",
    prompt:
      "What is the least positive integer N guaranteeing $Na>8$ for every real a with $2/3\\le a<1$?",
    expected: firstPositive((n) => less(Q(8), mul(Q(n), Q(2, 3)))),
  },
  {
    id: "archimedean-property-08--alt-01",
    prompt:
      "A noninteger real x has $\\lfloor x\\rfloor=4$. Enter $[\\lfloor -x\\rfloor,\\lceil -x\\rceil]$.",
    expected: negativeIntegerPartsFromNonintegerFloor(4),
  },
  {
    id: "density-of-rationals-and-irrationals-04--alt-01",
    prompt:
      "What is the least integer n>=2 such that $\\sqrt2/(n-1)<1/10$? Verify the threshold without decimal approximations.",
    expected: firstPositive((n) => n >= 2 && BigInt(n - 1) ** 2n > 200n),
  },
  {
    id: "density-of-rationals-and-irrationals-08--alt-01",
    prompt:
      "A rational interval has left endpoint 5/6 and midpoint 11/12. Enter its right endpoint.",
    expected: value(sub(mul(Q(2), Q(11, 12)), Q(5, 6))),
  },
  {
    id: "nested-intervals-01--alt-01",
    prompt:
      "For a real parameter a, let $I_n=[a-1/n,a+2/n]$ for positive integers n. If -3 belongs to every I_n, enter the endpoints [lower, upper] of their intersection.",
    expected: singletonFromCommonPoint(Q(-3)),
  },
  {
    id: "nested-intervals-04--alt-01",
    prompt:
      "Start with $I_0=[-3,5]$. At each step retain the closed middle third of the preceding interval. What is the least positive step n for which the width of I_n is strictly below 1/20?",
    expected: firstPositive((n) =>
      less(div(Q(8), Q(3n ** BigInt(n))), Q(1, 20)),
    ),
  },
  {
    id: "construction-of-the-reals-overview-02--alt-01",
    prompt:
      "For rational sequences $a_n=1-10^{-n}$ and $b_n=1-10^{-(n+1)}$, enter the exact finite error $|a_3-b_3|$.",
    expected: value(
      abs(sub(sub(Q(1), Q(1, 10n ** 3n)), sub(Q(1), Q(1, 10n ** 4n)))),
    ),
  },
  {
    id: "construction-of-the-reals-overview-04--alt-01",
    prompt:
      "Let $a_n=3+(-1)^n/(2n)$ and $b_n=3-(-1)^n/(3n)$. What is the least positive integer N for which $|a_n-b_n|<1/60$ for every integer n>=N?",
    expected: firstPositive((n) => less(Q(5, 6 * n), Q(1, 60))),
  },
];

export const choiceModels = [
  {
    id: "ordered-field-properties-06--alt-01",
    prompt:
      "Find the complete real solution of $((x+4)(x+1))/((x-1)(x+1))<0$, retaining the original domain restrictions.",
    choices: [
      "$(-4,1)$",
      "$[-4,-1)\\cup(-1,1)$",
      "$(-4,-1)\\cup(-1,1)$",
      "$(-\\infty,-4)\\cup(1,\\infty)$",
    ],
    expected: "$(-4,-1)\\cup(-1,1)$",
    rationale:
      "The original denominator excludes -1 and 1 before cancellation. Exact sign probes on the reduced linear factors give negativity on (-4,1), and removing the interior canceled hole produces the stated two intervals. Strictness excludes the zero -4; the other options either restore a hole, include that zero, or reverse the sign.",
  },
  {
    id: "completeness-axiom-02--alt-01",
    prompt:
      "Let $S=\\{x\\in\\mathbb R:x<3\\}$. Which conclusion correctly uses its supremum without treating that bound as a member?",
    choices: [
      "S has supremum 3 and no maximum; completeness does not require the supremum to belong to S.",
      "S has maximum 3 because 3 is an upper bound.",
      "S has no supremum because it has no maximum.",
      "S has every real number above 3 as a supremum.",
    ],
    expected:
      "S has supremum 3 and no maximum; completeness does not require the supremum to belong to S.",
    rationale:
      "Every member is below 3 and its midpoint with 3 is a larger member, so no maximum exists. Every smaller proposed upper bound is itself in S and has a larger member. Thus 3 is the supremum even though it is outside S. The other options confuse an upper bound with the least upper bound or with a member.",
  },
  {
    id: "completeness-axiom-07--alt-01",
    prompt:
      "For $T=\\{q\\in\\mathbb Q:q>0,\\ q^2>2\\}$, which statement about lower bounds is correct?",
    choices: [
      "T has no rational lower bounds.",
      "The rational infimum is 0 because every member is positive.",
      "T contains sqrt(2) as its smallest member.",
      "The real infimum is sqrt(2), but T has no rational greatest lower bound.",
    ],
    expected:
      "The real infimum is sqrt(2), but T has no rational greatest lower bound.",
    rationale:
      "The positive rational square condition defines an upper tail with boundary sqrt(2). Rational density gives arbitrarily close members above that irrational boundary. Rational numbers below it are lower bounds but can be increased, and rationals above it fail as lower bounds. Thus real infimum and rational greatest-lower-bound existence differ.",
  },
  {
    id: "archimedean-property-04--alt-01",
    prompt:
      "Someone claims that one positive integer N can exceed every real x, by choosing an Archimedean witness once. What is the decisive objection?",
    choices: [
      "The claim fails only for irrational x.",
      "After N is proposed, the real x=N+1 defeats it; the witness may depend on x.",
      "The claim is correct if N is chosen sufficiently large.",
      "The claim fails because no positive integer exceeds any negative real.",
    ],
    expected:
      "After N is proposed, the real x=N+1 defeats it; the witness may depend on x.",
    rationale:
      "For each proposed universal integer N, the real N+1 is a direct counterexample. The witness integer in the valid property is chosen after the real parameter and may depend on it. Neither irrationality nor negativity is the obstruction, and no sufficiently large fixed N can avoid this construction.",
  },
  {
    id: "density-of-rationals-and-irrationals-03--alt-01",
    prompt:
      "For every irrational real x and every nonzero rational r, which expression is guaranteed irrational?",
    choices: ["$x-x$", "$x^2$", "$r(x/x)$", "$rx+r$"],
    expected: "$rx+r$",
    rationale:
      "If rx+r were rational, subtracting rational r and dividing by its nonzero rational value would force irrational x to be rational. In contrast x-x=0, x squared is rational at x=sqrt(2), and r(x/x)=r for every irrational nonzero x. The nonzero condition on r is essential.",
  },
  {
    id: "density-of-rationals-and-irrationals-05--alt-01",
    prompt:
      "Which rational number lies strictly in the interval $(-\\sqrt3,-5/3)$?",
    choices: ["$-12/7$", "$-7/4$", "$-5/3$", "$-8/5$"],
    expected: "$-12/7$",
    rationale:
      "Exact comparisons give 36>35 and 144<147, so 5/3<12/7<sqrt(3); reversing sign places -12/7 in the requested interval. For -7/4, 49>48 puts it below -sqrt(3). The endpoint -5/3 is excluded, and -8/5 exceeds -5/3 since -24>-25.",
  },
  {
    id: "nested-intervals-05--alt-01",
    prompt:
      "A nested sequence of nonempty closed bounded intervals contains both -1 and 2 in every interval. Which conclusion about its widths is forced?",
    choices: [
      "The widths must tend to zero because the intervals are nested.",
      "Every width is exactly 3.",
      "Every width is at least 3, so the widths cannot tend to zero.",
      "The common intersection is empty.",
    ],
    expected: "Every width is at least 3, so the widths cannot tend to zero.",
    rationale:
      "Any containing interval has left endpoint at most -1 and right endpoint at least 2, so its width is at least three. Widths could be larger and need not shrink. The two fixed distinct common points directly preclude both an empty intersection and widths tending to zero.",
  },
  {
    id: "nested-intervals-07--alt-01",
    prompt:
      "The open intervals $J_n=(-1/n,1/n)$ have intersection {0}. What is the correct lesson about the closedness hypothesis in the nested-interval theorem?",
    choices: [
      "All open nested bounded interval families have a nonempty intersection.",
      "Closedness is sufficient for the theorem, but some particular open nested families still have a common point.",
      "These J_n are actually closed because they contain 0.",
      "A point belongs to the intersection only when it is an endpoint of every interval.",
    ],
    expected:
      "Closedness is sufficient for the theorem, but some particular open nested families still have a common point.",
    rationale:
      "Zero belongs to every open symmetric interval, and each nonzero point is eventually excluded by the Archimedean property. This proves the particular intersection is a singleton, without a general theorem for open intervals. The asymmetric open family (0,1/n) remains a counterexample to such a generalization.",
  },
  {
    id: "construction-of-the-reals-overview-03--alt-01",
    prompt:
      "An attempted lower cut for the positive square-root-of-5 boundary is $E=\\{q\\in\\mathbb Q:0\\le q,\\ q^2<5\\}$. Which modification repairs its missing negative branch while preserving that boundary?",
    choices: [
      "Replace E by the union of E with all negative rational numbers.",
      "Replace E by the rationals satisfying q squared<5, with no sign branch.",
      "Replace E by only the negative rationals.",
      "Adjoin the irrational sqrt(5) to E as a greatest member.",
    ],
    expected: "Replace E by the union of E with all negative rational numbers.",
    rationale:
      "The intended square-root lower cut must include all negative rationals. Adding exactly that branch to E preserves the positive square-root boundary. Dropping the sign condition still excludes large-magnitude negatives; taking only negatives changes the boundary; adjoining an irrational violates the required rational domain.",
  },
  {
    id: "construction-of-the-reals-overview-06--alt-01",
    prompt:
      "A rational Cauchy representative has $u_1=0$ and $u_n=2+1/n$ for n>=2. Does the single zero term prevent its nonzero class from having a reciprocal class?",
    choices: [
      "Yes; every representative of an invertible class must be nonzero at every index.",
      "No; assign any rational first reciprocal term and reciprocate the tail, which is bounded away from zero.",
      "Yes; one zero term forces the entire equivalence class to be zero.",
      "No; the tail reciprocals grow without bound and therefore represent a reciprocal real.",
    ],
    expected:
      "No; assign any rational first reciprocal term and reciprocate the tail, which is bounded away from zero.",
    rationale:
      "For n>=2 the representative exceeds two and so is bounded away from zero. Tail reciprocals differ from 1/2 by exactly 1/(4n+2), proving their rational Cauchy equivalence. An arbitrary first reciprocal value affects only a finite prefix and the product is eventually one. A zero at a single index does not force the class to be zero.",
  },
];
