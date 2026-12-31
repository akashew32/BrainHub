/** Independent exact algebra and reviewed theory for calculus stage-two forms.
 * No bank, stored answer, grader, application module, or I/O import is used.
 * Full prompt/option literals bind the reviewed hypotheses to these models. */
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
  check(d !== 0n, "zero denominator");
  if (d < 0n) {
    n = -n;
    d = -d;
  }
  const g = gcd(n, d);
  return [n / g, d / g];
}
const add = (a, b) => Q(a[0] * b[1] + b[0] * a[1], a[1] * b[1]);
const neg = (a) => [-a[0], a[1]];
const sub = (a, b) => add(a, neg(b));
const mul = (a, b) => Q(a[0] * b[0], a[1] * b[1]);
const div = (a, b) => Q(a[0] * b[1], a[1] * b[0]);
const square = (a) => mul(a, a);
const cmp = (a, b) =>
  a[0] * b[1] < b[0] * a[1] ? -1 : a[0] * b[1] > b[0] * a[1] ? 1 : 0;
const abs = (a) => (a[0] < 0n ? neg(a) : a);
const value = (a) => Number(a[0]) / Number(a[1]);
const numbers = (row) => row.map(value);
const floorQ = (a) =>
  a[0] >= 0n ? a[0] / a[1] : -((-a[0] + a[1] - 1n) / a[1]);
const ceilQ = (a) => -floorQ(neg(a));
function positiveSquareRoot(a) {
  check(a[0] > 0n, "positive radicand");
  const root = (n) => {
    let lo = 0n,
      hi = n + 1n;
    while (hi - lo > 1n) {
      const mid = (lo + hi) / 2n;
      if (mid * mid <= n) lo = mid;
      else hi = mid;
    }
    check(lo * lo === n, "exact rational square required");
    return lo;
  };
  return Q(root(a[0]), root(a[1]));
}
function polynomial(coefficients, x) {
  return coefficients.reduceRight((total, c) => add(mul(total, x), c), Q(0));
}
function removableCoefficients(center, target) {
  // For monic numerator (x-center)(x+c), the canceled limit is center+c.
  const c = sub(target, center),
    a = sub(c, center),
    b = neg(mul(center, c));
  check(
    cmp(polynomial([b, a, Q(1)], center), Q(0)) === 0,
    "cancellation condition",
  );
  check(cmp(add(center, c), target) === 0, "prescribed canceled limit");
  return numbers([a, b]);
}
function fitAbsoluteSides(left) {
  const coefficient = neg(left);
  check(cmp(neg(coefficient), left) === 0, "left branch sign");
  return numbers([coefficient, coefficient]);
}
const tailError = (x) => abs(sub(div(x, add(x, Q(1))), Q(1)));
function twoJoinParameters() {
  // Middle is b*x+1; the left and right formulas are x+a and 3*x-1.
  const a = Q(1),
    join = Q(2),
    right = polynomial([Q(-1), Q(3)], join);
  const b = div(sub(right, Q(1)), join);
  check(
    cmp(add(Q(0), a), Q(1)) === 0,
    "first join matches assigned middle value",
  );
  check(cmp(add(mul(b, join), Q(1)), right) === 0, "second join matches");
  return numbers([a, b]);
}
function recoverHoleParameter(height, d) {
  const a = div(mul(height, d), sub(Q(2), height));
  check(
    cmp(a, Q(0)) > 0 && cmp(a, d) !== 0,
    "parameter domain and uncanceled pole",
  );
  check(
    cmp(sub(square(neg(d)), square(a)), Q(0)) !== 0,
    "original numerator nonzero at pole",
  );
  check(cmp(div(mul(Q(2), a), add(a, d)), height) === 0, "hole height");
  return numbers([a, neg(d)]);
}
function previousRightHalf(left, right) {
  const prior = sub(mul(Q(2), left), right),
    coeff = [Q(-5), Q(0), Q(1)];
  const f0 = polynomial(coeff, prior),
    fm = polynomial(coeff, left),
    f1 = polynomial(coeff, right);
  check(
    f0[0] < 0n && fm[0] < 0n && f1[0] > 0n,
    "original and retained brackets have opposite signs",
  );
  check(
    cmp(div(add(prior, right), Q(2)), left) === 0,
    "midpoint reconstruction",
  );
  return numbers([prior, right]);
}
function strictMidpointStoppingCount(width, threshold) {
  let n = 0,
    certificate = div(width, Q(2));
  while (cmp(certificate, threshold) >= 0) {
    certificate = div(certificate, Q(2));
    n++;
    check(n <= 100, "bounded exact stopping search");
  }
  if (n)
    check(
      cmp(mul(certificate, Q(2)), threshold) >= 0,
      "previous step does not stop",
    );
  return n;
}
function recoverDistanceExtrema(minimum, anchor, left, right) {
  const c = add(anchor, minimum);
  check(cmp(c, Q(-1)) >= 0 && cmp(c, Q(3)) <= 0, "parameter range");
  const points = [left, right, anchor, c].filter(
    (x) => cmp(x, left) >= 0 && cmp(x, right) <= 0,
  );
  const outputs = points.map((x) => add(abs(sub(x, c)), abs(sub(x, anchor))));
  const smallest = outputs.reduce((a, b) => (cmp(a, b) <= 0 ? a : b));
  const largest = outputs.reduce((a, b) => (cmp(a, b) >= 0 ? a : b));
  check(cmp(smallest, minimum) === 0, "flat minimum attained between centers");
  return numbers([c, largest]);
}
function finiteSampleReview() {
  // General proof: a finite nonzero set has positive minimum distance from zero.
  const samples = [Q(-1), Q(1, 2), Q(3, 4)];
  const radius = samples.map(abs).reduce((a, b) => (cmp(a, b) < 0 ? a : b));
  check(radius[0] > 0n, "finite sample gap is positive");
  return "Define $f(x)=2$ on S and $f(x)=3$ at all other nonzero inputs; its limit at 0 is 3.";
}
function negativePoleReview() {
  const numeratorAtPole = sub(Q(-1), Q(2));
  check(numeratorAtPole[0] < 0n, "negative numerator reverses both pole signs");
  return "The numerator is negative near -1, so the actual left/right limits are $(+\\infty,-\\infty)$.";
}
function quotientReview() {
  check(cmp(div(Q(3), Q(-2)), Q(-3, 2)) === 0, "nonzero limiting denominator");
  return "The quotient still tends to $-3/2$; its denominator is eventually nonzero away from a, although the quotient is undefined at a.";
}
function unequalSqueezeReview() {
  // For every real x: -|x| <= 0 <= 1 <= 1+|x|.
  return "Both $h(x)=0$ and $h(x)=1$ satisfy the bounds and have finite limits; unequal outer limits do not prove nonexistence.";
}
function compositionReview() {
  // Algebraic square nonnegativity keeps the entire inner image on the 1 branch.
  return "The composite is constant 1 and continuous at 0 even though f is discontinuous at g(0); the usual hypotheses are sufficient, not necessary.";
}
function ivtCounterexampleReview() {
  const coefficients = [Q(0), Q(-1), Q(0), Q(1)];
  check(
    cmp(polynomial(coefficients, Q(-2)), Q(-6)) === 0 &&
      cmp(polynomial(coefficients, Q(2)), Q(6)) === 0,
    "endpoint data",
  );
  check(
    [-1, 0, 1].every((root) => polynomial(coefficients, Q(root))[0] === 0n),
    "three distinct interior roots",
  );
  return "$f(x)=x^3-x$, whose zeros are $-1,0,1$.";
}
function quantifierReview() {
  return "A single positive delta must be chosen before the universal input x and work for every later permitted x; choosing it after x does not prove a limit.";
}
function radiusCounterexampleReview() {
  const witness = Q(3, 2);
  check(
    cmp(abs(witness), Q(2)) < 0 && cmp(abs(witness), Q(1)) >= 0,
    "strict input and failed output witness",
  );
  return "The enlargement fails: $x=3/2$ is inside the new punctured neighborhood but has error $3/2\\ge1$; a smaller radius $1/2$ would still work.";
}

export const numericModels = [];
numericModels.push({
  id: "numerical-graphical-and-algebraic-limits-01--alt-01",
  prompt:
    "A real parameter a satisfies $\\lim_{x\\to a}(x^2-a^2)/(x-a)=-8$. Recover a using a factorization on the punctured neighborhood.",
  expected: value(div(Q(-8), Q(2))),
});
numericModels.push({
  id: "numerical-graphical-and-algebraic-limits-03--alt-01",
  prompt:
    "For a positive real number b, $\\lim_{h\\to0}(\\sqrt{b+h}-\\sqrt b)/h=1/10$. Recover b by rationalizing, without a differentiation rule.",
  expected: value(square(div(Q(1), mul(Q(2), Q(1, 10))))),
});
numericModels.push({
  id: "numerical-graphical-and-algebraic-limits-08--alt-01",
  prompt:
    "Choose real a and b so that $(x^2+ax+b)/(x-1)$ has a finite limit of 4 as $x\\to1$. Return $[a,b]$, checking both cancellation and the prescribed limit.",
  expected: removableCoefficients(Q(1), Q(4)),
});
numericModels.push({
  id: "one-sided-and-infinite-limits-01--alt-01",
  prompt:
    "For $f_c(x)=c|x-2|/(x-2)$ on $x\\ne2$, the left-hand limit at 2 is 6. Recover $[c,\\text{the right-hand limit at }2]$.",
  expected: fitAbsoluteSides(Q(6)),
});
numericModels.push({
  id: "one-sided-and-infinite-limits-07--alt-01",
  prompt:
    "Fix $\\delta=1/6$. What is the largest integer M such that every real x with $0<|x-1|<\\delta$ satisfies $2/(x-1)^2>M$?",
  expected: Number(floorQ(div(Q(2), square(Q(1, 6))))),
});
numericModels.push({
  id: "one-sided-and-infinite-limits-08--alt-01",
  prompt:
    "For $q(x)=x/(x+1)$, an accuracy guarantee must include the endpoint $x=19$ as well as every larger real input. What is the largest positive integer m such that $|q(x)-1|<1/m$ for all $x\\ge19$?",
  expected: Number(ceilQ(div(Q(1), tailError(Q(19)))) - 1n),
});
numericModels.push({
  id: "limit-laws-and-squeeze-theorem-01--alt-01",
  prompt:
    "As $x\\to a$, f has an unknown finite limit L, $g(x)\\to-2$, and $3f(x)-2g(x)\\to10$. Recover L using the finite-limit laws.",
  expected: value(div(sub(Q(10), mul(Q(-2), Q(-2))), Q(3))),
});
numericModels.push({
  id: "limit-laws-and-squeeze-theorem-04--alt-01",
  prompt:
    "Angles are in radians and k is positive. If $\\lim_{x\\to0}(1-\\cos(kx))/x^2=18$, recover k using the half-angle identity and the fundamental sine limit.",
  expected: value(positiveSquareRoot(mul(Q(2), Q(18)))),
});
numericModels.push({
  id: "continuity-and-discontinuities-02--alt-01",
  prompt:
    "Define $F(x)=x+a$ for $x<0$, $F(x)=bx+1$ for $0\\le x\\le2$, and $F(x)=3x-1$ for $x>2$. Find $[a,b]$ so F is continuous at both joining inputs.",
  expected: twoJoinParameters(),
});
numericModels.push({
  id: "continuity-and-discontinuities-04--alt-01",
  prompt:
    "For $a>0$ with $a\\ne2$, let $r(x)=(x^2-a^2)/((x-a)(x+2))$ on its original domain. Its removable hole has height $3/2$. Recover $[a,\\text{location of the remaining pole}]$.",
  expected: recoverHoleParameter(Q(3, 2), Q(2)),
});
numericModels.push({
  id: "continuity-and-discontinuities-07--alt-01",
  prompt:
    "For $f(x)=a\\lfloor x\\rfloor$ with real a, the signed jump $\\lim_{x\\to2^+}f(x)-\\lim_{x\\to2^-}f(x)$ equals -3. Recover a.",
  expected: value(div(Q(-3), sub(Q(2), Q(1)))),
});
numericModels.push({
  id: "intermediate-and-extreme-value-theorems-02--alt-01",
  prompt:
    "For $f(x)=x^2-5$, an exact bisection update retains $[2,3]$, and this is the right half of its previous bracket. Recover the previous bracket $[\\text{left},\\text{right}]$ and verify the sign-changing condition.",
  expected: previousRightHalf(Q(2), Q(3)),
});
numericModels.push({
  id: "intermediate-and-extreme-value-theorems-05--alt-01",
  prompt:
    "A bisection routine starts with bracket width 4 and, after n exact halvings, reports the midpoint with bound $\\text{width}/2$. Its stopping rule requires that reported bound itself be strictly less than $1/8$. Assuming no exact root is found, what is the least n meeting that rule?",
  expected: strictMidpointStoppingCount(Q(4), Q(1, 8)),
});
numericModels.push({
  id: "intermediate-and-extreme-value-theorems-08--alt-01",
  prompt:
    "For $-1\\le c\\le3$, define $q_c(x)=|x-c|+|x+2|$ on $[-4,5]$. Its minimum value is 4. Recover $[c,\\text{maximum value of }q_c]$.",
  expected: recoverDistanceExtrema(Q(4), Q(-2), Q(-4), Q(5)),
});
numericModels.push({
  id: "epsilon-delta-intuition-01--alt-01",
  prompt:
    "For $f(x)=mx+1$ with positive integer m at $a=2$, fix $\\delta=1/40$ and $\\epsilon=3/20$. What is the largest m such that every $0<|x-2|<\\delta$ gives $|f(x)-f(2)|<\\epsilon$?",
  expected: Number(floorQ(div(Q(3, 20), Q(1, 40)))),
});
numericModels.push({
  id: "epsilon-delta-intuition-04--alt-01",
  prompt:
    "Use only the certificate $|x^2-4|<5\\delta$ for $0<|x-2|<\\delta\\le1$. A routine fixes $\\delta=1/12$ and represents its requested output tolerance as $\\epsilon=p/100$ for a positive integer p. What is the smallest p certified by $5/12\\le p/100$? Do not optimize the actual quadratic error.",
  expected: Number(ceilQ(mul(Q(100), mul(Q(5), Q(1, 12))))),
});
export const choiceModels = [];
choiceModels.push({
  id: "numerical-graphical-and-algebraic-limits-05--alt-01",
  prompt:
    "A nonempty finite set S of nonzero sampled inputs near 0 records $f(s)=2$ for every $s\\in S$. Which construction shows that these samples alone do not force the limit at 0 to be 2?",
  choices: [
    "Keep $f(x)=2$ for every nonzero x and change only $f(0)$ to 3; the limit then becomes 3.",
    "Define $f(x)=2$ on S and $f(x)=3$ at all other nonzero inputs; its limit at 0 is 3.",
    "Every function agreeing on S must be constant 2 on some punctured neighborhood.",
    "Changing the recorded values on S is necessary to obtain any limit other than 2.",
  ],
  expected: finiteSampleReview(),
  rationale:
    "A finite set of nonzero samples has positive minimum absolute value. Below that distance the constructed function is identically three, independently of its finitely many sampled values. Changing only the value at zero would not change a punctured-neighborhood limit.",
});
choiceModels.push({
  id: "one-sided-and-infinite-limits-04--alt-01",
  prompt:
    "For $r(x)=(x-2)/(x+1)$ near $x=-1$, a learner checks only the denominator and predicts left/right limits $(-\\infty,+\\infty)$. Which correction accounts for the numerator?",
  choices: [
    "The learner is correct because the numerator never affects signs of infinite limits.",
    "Both one-sided limits are $+\\infty$ because the denominator tends to zero.",
    "Both one-sided limits are zero because the denominator changes sign.",
    "The numerator is negative near -1, so the actual left/right limits are $(+\\infty,-\\infty)$.",
  ],
  expected: negativePoleReview(),
  rationale:
    "The numerator tends to minus three and stays negative in a punctured neighborhood. A negative denominator on the left gives positive divergence, while a positive denominator on the right gives negative divergence. Checking only the denominator reverses both signs.",
});
choiceModels.push({
  id: "limit-laws-and-squeeze-theorem-05--alt-01",
  prompt:
    "Real functions u and v are defined in a neighborhood of a, with $u(x)\\to3$, $v(x)\\to-2$ as $x\\to a$, but $v(a)=0$. A learner rejects the quotient law solely because of that point value. Which statement is correct?",
  choices: [
    "The quotient still tends to $-3/2$; its denominator is eventually nonzero away from a, although the quotient is undefined at a.",
    "The quotient has no limit because every function with a limit must be defined at the approached input.",
    "The quotient law gives zero because the assigned denominator at a is zero.",
    "The quotient tends to $+\\infty$ whenever the denominator vanishes at a single input.",
  ],
  expected: quotientReview(),
  rationale:
    "The relevant hypothesis is a nonzero denominator limit, not a nonzero point assignment. Near a, excluding a, v is bounded away from zero and the quotient limit is three divided by minus two. Its missing value at a is irrelevant to the limit.",
});
choiceModels.push({
  id: "limit-laws-and-squeeze-theorem-06--alt-01",
  prompt:
    "Near 0, bounds $-|x|\\le h(x)\\le1+|x|$ have different limiting outer values. A learner concludes that h therefore cannot have a finite limit. Which pair refutes that conclusion?",
  choices: [
    "The bounds force every permitted h to oscillate without a limit.",
    "Only the lower-bound function is permitted; all other functions violate the inequalities.",
    "Both $h(x)=0$ and $h(x)=1$ satisfy the bounds and have finite limits; unequal outer limits do not prove nonexistence.",
    "The bounds force a limit of $1/2$, the midpoint of the two outer limits.",
  ],
  expected: unequalSqueezeReview(),
  rationale:
    "Both constant functions satisfy the inequalities for all real inputs because the lower bound is nonpositive and the upper bound is at least one. Their existing distinct limits show that an inapplicable squeeze theorem neither determines the limit nor proves it absent.",
});
choiceModels.push({
  id: "continuity-and-discontinuities-05--alt-01",
  prompt:
    "Let $g(x)=x^2$ on the reals and let $f(t)=1$ for $t\\ge0$, $f(t)=0$ for $t<0$. What does the composite $f(g(x))$ at 0 show about the usual continuity-composition theorem?",
  choices: [
    "The composite is discontinuous because any discontinuous outer function makes every composite discontinuous.",
    "The composite is undefined at zero because g(0)=0.",
    "The composite has limit zero but assigned value one.",
    "The composite is constant 1 and continuous at 0 even though f is discontinuous at g(0); the usual hypotheses are sufficient, not necessary.",
  ],
  expected: compositionReview(),
  rationale:
    "The inner image is contained in the nonnegative half-line, where the outer function is identically one. The composite therefore is constant one. The outer function has a jump at zero, so continuity at the inner point is a sufficient theorem hypothesis but not a necessary condition for each particular composite.",
});
choiceModels.push({
  id: "intermediate-and-extreme-value-theorems-01--alt-01",
  prompt:
    "A learner claims that every continuous f on $[-2,2]$ with $f(-2)=-6$ and $f(2)=6$ has exactly one zero, by the intermediate value theorem. Which candidate meets the endpoint data and refutes uniqueness?",
  choices: [
    "$f(x)=x$, because its endpoint values are $-6$ and $6$.",
    "$f(x)=x^3-x$, whose zeros are $-1,0,1$.",
    "$f(x)=x^3+2$, because its endpoint values are $-6$ and $6$.",
    "$f(x)=0$, because both endpoint values meet the data.",
  ],
  expected: ivtCounterexampleReview(),
  rationale:
    "Factoring the cubic gives the three distinct interior roots minus one, zero and one. Evaluation at minus two and two gives minus six and six, respectively. The polynomial meets continuity and both endpoint conditions, so it directly disproves the asserted uniqueness.",
});
choiceModels.push({
  id: "epsilon-delta-intuition-03--alt-01",
  prompt:
    "A function is defined on a real neighborhood of a. A proposed proof chooses, for each $\\epsilon>0$ and each domain input $x\\ne a$, the radius $\\delta=|x-a|/2$. Its implication is then vacuous for that x, so the author claims to have proved any candidate limit L. Which quantifier issue invalidates the argument?",
  choices: [
    "The proof works, because any false antecedent proves a limit for every function.",
    "The only issue is that delta must be negative rather than positive.",
    "A single positive delta must be chosen before the universal input x and work for every later permitted x; choosing it after x does not prove a limit.",
    "The proof fails only because the point value f(a) was not included.",
  ],
  expected: quantifierReview(),
  rationale:
    "The existential radius precedes the universal domain-input quantifier. The attempted construction makes the radius depend on the very input it should uniformly control. Vacuity separately for each input does not yield one neighborhood that handles all sufficiently near inputs.",
});
choiceModels.push({
  id: "epsilon-delta-intuition-08--alt-01",
  prompt:
    "For $f(x)=x$ at 0 and $\\epsilon=1$, radius $\\delta_0=1$ works. A reviewer enlarges it to $\\delta=2$, arguing that a larger neighborhood should preserve the guarantee. Which response supplies a valid check?",
  choices: [
    "The enlargement fails: $x=3/2$ is inside the new punctured neighborhood but has error $3/2\\ge1$; a smaller radius $1/2$ would still work.",
    "The enlargement works because a guarantee on fewer inputs automatically extends to more inputs.",
    "The enlargement fails only because x=0 is excluded from the test.",
    "Neither radius works, because the successful radius must be unique.",
  ],
  expected: radiusCounterexampleReview(),
  rationale:
    "The concrete witness three halves lies strictly within radius two and has output error at least one. It disproves the enlarged-radius guarantee. Radius one half is contained in the original successful radius one, so it preserves the same universal input condition.",
});
