/**
 * Independent mathematical models for all 24 numerical originals in analysis stage 3.
 * No bank, stored answer or application grader is read or imported. Full literal prompts
 * bind the calculations. Infinite conclusions use the proved family characterizations,
 * never extrapolation of samples. Strict thresholds are tested with exact BigInt products.
 */
const check = (value) => {
  if (!value) throw new Error("Invalid independent-model parameters");
};
const gcd = (a, b) => {
  a = a < 0n ? -a : a;
  b = b < 0n ? -b : b;
  while (b) [a, b] = [b, a % b];
  return a;
};
function Q(n, d = 1) {
  n = BigInt(n);
  d = BigInt(d);
  check(d !== 0n);
  if (d < 0n) {
    n = -n;
    d = -d;
  }
  const g = gcd(n, d);
  return [n / g, d / g];
}
const qAdd = (a, b) => Q(a[0] * b[1] + b[0] * a[1], a[1] * b[1]);
const qSub = (a, b) => Q(a[0] * b[1] - b[0] * a[1], a[1] * b[1]);
const qDiv = (a, b) => Q(a[0] * b[1], a[1] * b[0]);
const qValue = (a) => Number(a[0]) / Number(a[1]);
function firstPositive(test) {
  for (let n = 1; n < 100000; n++) if (test(BigInt(n))) return n;
  throw new Error("Independent search bound exceeded");
}
function reciprocalThreshold(c, scale, offset, ep, eq) {
  [c, scale, offset, ep, eq] = [c, scale, offset, ep, eq].map(BigInt);
  check(c > 0n && scale > 0n && scale + offset > 0n && ep > 0n && eq > 0n);
  // The positive affine denominator increases: the boundary test certifies the full tail.
  return firstPositive((n) => c * eq < ep * (scale * n + offset));
}
function cauchyReciprocalThreshold(c, ep, eq) {
  [c, ep, eq] = [c, ep, eq].map(BigInt);
  // Pair distances c/n-c/m have supremum c/N, not attained by any finite pair.
  // Hence equality of that supremum to epsilon is allowed, unlike a one-index error.
  return firstPositive((n) => c * eq <= ep * n);
}
function powerThreshold(c, base, ep, eq) {
  [c, base, ep, eq] = [c, base, ep, eq].map(BigInt);
  check(base > 1n);
  return firstPositive((n) => c * eq < ep * base ** n);
}
function polynomialThreshold(coeff, c, ep, eq) {
  const values = coeff.map(BigInt);
  [c, ep, eq] = [c, ep, eq].map(BigInt);
  check(values.every((v) => v >= 0n));
  return firstPositive(
    (n) =>
      c * eq < ep * values.reduce((sum, v, i) => sum + v * n ** BigInt(i), 0n),
  );
}
function affineReciprocalLimit(center, coefficient) {
  check(Number.isFinite(center) && Number.isFinite(coefficient));
  // For each epsilon>0, n>|coefficient|/epsilon removes the reciprocal error.
  return center;
}
function periodicLimit(values, residue) {
  check(residue >= 0 && residue < values.length);
  return values[residue];
}
function periodicExtrema(values) {
  return [Math.max(...values), Math.min(...values)];
}
function periodicWidth(values) {
  const [high, low] = periodicExtrema(values);
  return high - low;
}
function affineExtrema(offset, scale, low, high) {
  check(low <= high);
  const values = [offset + scale * low, offset + scale * high];
  return periodicExtrema(values);
}
function geometricSum(first, ratio) {
  check(ratio[0] < ratio[1] && ratio[0] > -ratio[1]);
  return qValue(qDiv(first, qSub(Q(1), ratio)));
}
function telescoping(first, last) {
  // Sum the actual finite rational differences, independently of endpoint cancellation.
  let sum = Q(0);
  for (let n = first; n <= last; n++)
    sum = qAdd(sum, qSub(Q(1, n), Q(1, n + 1)));
  return qValue(sum);
}
function geometricTailThreshold(numerator, denominator, base, ep, eq) {
  [numerator, denominator, base, ep, eq] = [
    numerator,
    denominator,
    base,
    ep,
    eq,
  ].map(BigInt);
  return firstPositive((n) => numerator * eq < denominator * base ** n * ep);
}
function cesaroAlternating(count) {
  let partial = 0,
    total = 0;
  for (let n = 0; n < count; n++) {
    partial += n % 2 === 0 ? 1 : -1;
    total += partial;
  }
  return qValue(Q(total, count));
}

export const numericModels = [
  {
    id: "epsilon-definition-of-sequence-limits-01",
    prompt:
      "For $a_n=7+4/(3n+1)$, what is the least positive integer N such that $|a_n-7|<1/5$ for every $n\\ge N$?",
    expected: reciprocalThreshold(4, 3, 1, 1, 5),
  },
  {
    id: "epsilon-definition-of-sequence-limits-03",
    prompt:
      "Let $a_n=(5n-2)/(2n+3)$. Find the least positive N for which $|a_n-5/2|<1/8$ for all $n\\ge N$.",
    expected: reciprocalThreshold(19, 4, 6, 1, 8),
  },
  {
    id: "epsilon-definition-of-sequence-limits-06",
    prompt:
      "For $a_n=(-1)^n\\,3/(n+4)$, find the least positive N with $|a_n|<1/12$ for every $n\\ge N$.",
    expected: reciprocalThreshold(3, 1, 4, 1, 12),
  },
  {
    id: "epsilon-definition-of-sequence-limits-07",
    prompt:
      "Suppose only the bound $|a_n-L|\\le2/n$ is available. What is the smallest positive N for which this bound alone proves $|a_n-L|<1/100$ for every $n\\ge N$?",
    expected: reciprocalThreshold(2, 1, 0, 1, 100),
  },
  {
    id: "epsilon-definition-of-sequence-limits-10",
    prompt:
      "Let $a_n=4+(-1)^n/(5n)$. Enter [the limit, the least positive N guaranteeing $|a_n-4|<1/50$ for all $n\\ge N$].",
    expected: [4, reciprocalThreshold(1, 5, 0, 1, 50)],
  },
  {
    id: "monotone-and-cauchy-sequences-01",
    prompt:
      "For the nondecreasing sequence $a_n=6-5/(n+1)$, enter its least upper bound.",
    expected: affineReciprocalLimit(6, 5),
  },
  {
    id: "monotone-and-cauchy-sequences-03",
    prompt:
      "Let $a_n=2+3/n$. What is the least positive N such that $|a_m-a_n|<1/10$ for every pair of integers m,n>=N?",
    expected: cauchyReciprocalThreshold(3, 1, 10),
  },
  {
    id: "monotone-and-cauchy-sequences-06",
    prompt:
      "Assume $|a_{k+1}-a_k|\\le 3/2^k$ for every k>=1. Using the infinite geometric tail, what is the least positive N making the bound $\\sum_{k=N}^{\\infty}3/2^k$ strictly less than 1/20?",
    expected: powerThreshold(6, 2, 1, 20),
  },
  {
    id: "monotone-and-cauchy-sequences-09",
    prompt:
      "For $a_n=5-2/n$, find the smallest positive N such that $a_N>49/10$.",
    expected: reciprocalThreshold(2, 1, 0, 1, 10),
  },
  {
    id: "subsequences-and-bolzano-weierstrass-01",
    prompt:
      "For $a_n=2-1/n$ and the subsequence indices $n_k=3k+1$, find the selected term at k=4.",
    expected: qValue(qSub(Q(2), Q(1, 3 * 4 + 1))),
  },
  {
    id: "subsequences-and-bolzano-weierstrass-04",
    prompt:
      "Let $a_n=3+2(-1)^n+1/n$. Enter [the even-index subsequence limit, the odd-index subsequence limit].",
    expected: [
      periodicLimit([3 + 2, 3 - 2], 0),
      periodicLimit([3 + 2, 3 - 2], 1),
    ],
  },
  {
    id: "subsequences-and-bolzano-weierstrass-06",
    prompt:
      "For $a_n=5/n$ and $n_k=k^2+k$, find the least positive K such that $|a_{n_k}|<1/18$ for every $k\\ge K$.",
    expected: polynomialThreshold([0, 1, 1], 5, 1, 18),
  },
  {
    id: "limsup-and-liminf-01",
    prompt:
      "Let $b_n$ repeat the base values 0,3,-2 in that order, and let $a_n=b_n+1/(n+1)$. Enter [limsup a_n, liminf a_n].",
    expected: periodicExtrema([0, 3, -2]),
  },
  {
    id: "limsup-and-liminf-04",
    prompt: "For $a_n=3+2/n$, enter [sup{a_n:n>=5}, inf{a_n:n>=5}].",
    expected: [qValue(qAdd(Q(3), Q(2, 5))), affineReciprocalLimit(3, 2)],
  },
  {
    id: "limsup-and-liminf-06",
    prompt: "Let $a_n=4+(-1)^n/2+1/n$. What is limsup a_n minus liminf a_n?",
    expected: periodicWidth([4 + 1 / 2, 4 - 1 / 2]),
  },
  {
    id: "limsup-and-liminf-09",
    prompt:
      "A bounded sequence has limsup 5 and liminf -3. For b_n=7-2a_n, enter [limsup b_n, liminf b_n].",
    expected: affineExtrema(7, -2, -3, 5),
  },
  {
    id: "series-and-absolute-convergence-01",
    prompt:
      "Find the sum of the convergent geometric series $\\sum_{n=1}^{\\infty}2/4^n$.",
    expected: geometricSum(Q(1, 2), Q(1, 4)),
  },
  {
    id: "series-and-absolute-convergence-03",
    prompt:
      "Evaluate the finite telescoping sum $\\sum_{n=3}^{9}(1/n-1/(n+1))$.",
    expected: telescoping(3, 9),
  },
  {
    id: "series-and-absolute-convergence-05",
    prompt:
      "For $\\sum_{n=1}^{\\infty}1/n^2$, use only the integral remainder bound $R_N\\le1/N$. Find the least positive N making this bound itself strictly less than 1/80.",
    expected: reciprocalThreshold(1, 1, 0, 1, 80),
  },
  {
    id: "series-and-absolute-convergence-07",
    prompt:
      "For $\\sum_{n=1}^{\\infty}3/5^n$, what is the least positive N whose exact omitted remainder after N terms is strictly below 1/100?",
    expected: geometricTailThreshold(3, 4, 5, 1, 100),
  },
  {
    id: "series-and-absolute-convergence-09",
    prompt:
      "The alternating series $\\sum_{n=1}^{\\infty}(-1)^{n-1}/(2n-1)$ has remainder bound $|R_N|\\le1/(2N+1)$. Find the least positive N making that bound strictly less than 1/25.",
    expected: reciprocalThreshold(1, 2, 1, 1, 25),
  },
  {
    id: "rearrangements-and-summability-01",
    prompt:
      "For terms 1,-1,1,-1,... starting with 1, what is the Cesaro mean of the first nine partial sums?",
    expected: cesaroAlternating(9),
  },
  {
    id: "rearrangements-and-summability-05",
    prompt:
      "For $a_n=(-1)^n$ indexed from n=0, evaluate the convergent weighted series $\\sum_{n=0}^{\\infty}a_n(2/3)^n$.",
    expected: geometricSum(Q(1), Q(-2, 3)),
  },
  {
    id: "rearrangements-and-summability-09",
    prompt:
      "An arbitrary bijection rearranges the absolutely convergent series $\\sum_{n=1}^{\\infty}(-1)^{n-1}/3^n$. What is its sum?",
    expected: geometricSum(Q(1, 3), Q(-1, 3)),
  },
];

/** Human-reviewed literal bindings, not an automated theorem prover. */
export const editorialModels = [
  {
    id: "epsilon-definition-of-sequence-limits-02",
    prompt:
      "Which quantifier order states convergence of a real sequence to L under the convention used here?",
    kind: "choice",
    expected:
      "For every epsilon>0 there is N such that every n>=N has |a_n-L|<epsilon.",
    choices: [
      "For every epsilon>0 there is N such that every n>=N has |a_n-L|<epsilon.",
      "There is N such that every epsilon>0 and every n>=N have |a_n-L|<epsilon.",
      "For every N there is some n>=N with |a_n-L|<1.",
      "For every epsilon>0 there is at least one n with |a_n-L|<epsilon.",
    ],
    solution:
      "The tail index is chosen after epsilon, and every index in that tail must meet the same error budget. A single close term, even in each tail, is not enough.",
  },
  {
    id: "epsilon-definition-of-sequence-limits-04",
    prompt:
      "A sequence has one term within 1/k of L somewhere after every index k. What can be concluded from this fact alone?",
    kind: "choice",
    expected: "This does not establish convergence of the whole sequence to L.",
    choices: [
      "Every sufficiently late term is within every positive error budget.",
      "The sequence is eventually constant at L.",
      "The sequence cannot have any other subsequential limit.",
      "This does not establish convergence of the whole sequence to L.",
    ],
    solution:
      "A sequence alternating between L and L+1 has arbitrarily late terms exactly equal to L, while the other terms stay a fixed distance away. The hypothesis controls selected terms only.",
  },
  {
    id: "epsilon-definition-of-sequence-limits-05",
    prompt:
      "Order a proof that a real sequence cannot converge to two distinct limits L and M.",
    kind: "proof",
    expected: [3, 2, 1, 4],
    choices: [
      "For any n at least N, the triangle inequality gives $|L-M|\\le|L-a_n|+|a_n-M|<2\\varepsilon$.",
      "Use convergence to each limit and choose N at least both resulting indices.",
      "Assume $L\\ne M$ and put $\\varepsilon=|L-M|/3>0$.",
      "But $2\\varepsilon=2|L-M|/3<|L-M|$, a contradiction.",
    ],
    solution:
      "Assume two distinct limits and use one third of their separation as the error budget. Both tail estimates hold together beyond the larger index, contradicting the triangle inequality.",
    dependencies: [
      [3, 2],
      [2, 1],
      [1, 4],
    ],
    rationales: {
      3: "A positive separation allows an error budget that is strictly too small to connect the proposed limits.",
      2: "Taking the larger index makes both eventual estimates hold for the same arbitrary term.",
      1: "Both closeness bounds apply to the same term, so the triangle inequality compares the proposed limits.",
      4: "The strict separation contradicts the previous upper bound and rejects two distinct limits.",
    },
  },
  {
    id: "epsilon-definition-of-sequence-limits-08",
    prompt:
      "Assume $a_n\\to a$ and $b_n\\to b$. Order an epsilon proof that $a_n+b_n\\to a+b$.",
    kind: "proof",
    expected: [3, 4, 1, 2],
    choices: [
      "For every $n\\ge N$, $|(a_n+b_n)-(a+b)|\\le|a_n-a|+|b_n-b|<\\varepsilon$.",
      "Since epsilon was arbitrary, the required all-later condition holds for the sum.",
      "Fix any $\\varepsilon>0$. Choose $N_1$ with $|a_n-a|<\\varepsilon/2$ for all $n\\ge N_1$.",
      "Choose $N_2$ with $|b_n-b|<\\varepsilon/2$ for all $n\\ge N_2$, and set $N=\\max(N_1,N_2)$.",
    ],
    solution:
      "Each summand receives half the error budget. Taking the maximum of their tail indices allows the triangle inequality to prove the desired sum bound for every later term.",
    dependencies: [
      [3, 4],
      [4, 1],
      [1, 2],
    ],
    rationales: {
      3: "The first convergence hypothesis supplies a tail for half of the total error budget.",
      4: "The second tail and the maximum index ensure that both estimates apply together.",
      1: "The triangle inequality adds the two strict half-budget errors at every later index.",
      2: "The arbitrary error budget and established universal tail condition are exactly the limit definition.",
    },
  },
  {
    id: "epsilon-definition-of-sequence-limits-09",
    prompt:
      "Which statement is the negation of convergence of a sequence to a specified real number L?",
    kind: "choice",
    expected:
      "There is epsilon0>0 such that every positive N has some n>=N with |a_n-L|>=epsilon0.",
    choices: [
      "For every epsilon0>0 all terms are farther than epsilon0 from L.",
      "There is a single n farther from L than every positive error budget.",
      "There is epsilon0>0 such that every positive N has some n>=N with |a_n-L|>=epsilon0.",
      "There is epsilon0>0 for which all sufficiently late terms equal L.",
    ],
    solution:
      "Negation fixes one positive error threshold that is violated arbitrarily far out. It swaps the eventual universal index condition for the existence of a violating later index in every tail.",
  },
  {
    id: "monotone-and-cauchy-sequences-02",
    prompt:
      "Which hypothesis guarantees convergence of a nonincreasing real sequence?",
    kind: "choice",
    expected: "It is bounded below.",
    choices: [
      "It is bounded above only.",
      "The difference between consecutive terms tends to zero.",
      "It is bounded below.",
      "Its consecutive differences are merely finite.",
    ],
    solution:
      "A nonincreasing sequence bounded below converges to the infimum of its range. An upper bound alone allows the sequence -n, which decreases without a finite real limit.",
  },
  {
    id: "monotone-and-cauchy-sequences-04",
    prompt:
      "Harmonic partial sums have consecutive increments tending to zero. Why does that not prove they are Cauchy?",
    kind: "choice",
    expected:
      "The difference between terms at indices N and 2N stays at least 1/2.",
    choices: [
      "The terms of every convergent series must eventually be zero.",
      "Every increasing sequence is automatically divergent.",
      "The difference between terms at indices N and 2N stays at least 1/2.",
      "The Cauchy condition examines only adjacent terms.",
    ],
    solution:
      "The block from N+1 through 2N contains N terms, each at least 1/(2N). Its sum is at least 1/2 at arbitrarily large indices, violating a fixed positive error budget.",
  },
  {
    id: "monotone-and-cauchy-sequences-05",
    prompt:
      "Order a proof that a nondecreasing real sequence bounded above converges to the supremum s of its range.",
    kind: "proof",
    expected: [4, 1, 2, 3],
    choices: [
      "Given $\\varepsilon>0$, choose a term $a_N>s-\\varepsilon$ by the least-upper-bound property.",
      "For every $n\\ge N$, monotonicity and the upper-bound property give $s-\\varepsilon<a_N\\le a_n\\le s$.",
      "Hence $|a_n-s|<\\varepsilon$ on that entire tail, proving convergence to s.",
      "Completeness gives a real supremum s of the nonempty bounded range.",
    ],
    solution:
      "Completeness supplies the candidate supremum, its least property supplies a near-bound witness, and monotonicity upgrades that witness to an all-later estimate.",
    dependencies: [
      [4, 1],
      [1, 2],
      [2, 3],
    ],
    rationales: {
      4: "The assumed bounded nonempty real set is exactly the setting where completeness gives a supremum.",
      1: "If no such term existed, s minus epsilon would already be a smaller upper bound.",
      2: "Monotonicity propagates the one near-bound witness through every later term.",
      3: "The two-sided tail estimate is precisely the quantified limit condition.",
    },
  },
  {
    id: "monotone-and-cauchy-sequences-07",
    prompt:
      "Which statement correctly uses completeness in the Cauchy convergence theorem?",
    kind: "choice",
    expected:
      "Every real Cauchy sequence converges to a real number; a rational Cauchy sequence need not have a rational limit.",
    choices: [
      "Every Cauchy sequence in every metric space converges.",
      "Cauchy convergence does not depend on the ambient space.",
      "A rational Cauchy sequence can only approach a rational number.",
      "Every real Cauchy sequence converges to a real number; a rational Cauchy sequence need not have a rational limit.",
    ],
    solution:
      "Rational approximations to sqrt(2) are Cauchy in the ordinary distance but have no rational limit. Their real limit exists because the real number system is complete.",
  },
  {
    id: "monotone-and-cauchy-sequences-08",
    prompt:
      "Order a proof that a convergent real sequence $a_n\\to L$ is Cauchy.",
    kind: "proof",
    expected: [3, 1, 2, 4],
    choices: [
      "Take any two indices m,n at least N so that the same tail estimate applies to both.",
      "The triangle inequality gives $|a_m-a_n|\\le|a_m-L|+|a_n-L|<\\varepsilon$.",
      "Given $\\varepsilon>0$, choose N with $|a_k-L|<\\varepsilon/2$ for every $k\\ge N$.",
      "This bound holds for every such pair, establishing the Cauchy condition.",
    ],
    solution:
      "Choose a tail uniformly close to the common limit. Every pair in the tail then has distance strictly below epsilon by the triangle inequality.",
    dependencies: [
      [3, 1],
      [1, 2],
      [2, 4],
    ],
    rationales: {
      3: "Convergence to L supplies a uniform tail bound for half of the desired pairwise error.",
      1: "The Cauchy condition requires arbitrary pairs, not an index depending on the other one.",
      2: "Comparing each term to the common limit controls their distance by two half-budgets.",
      4: "The arbitrary pairwise estimate is the full two-index definition of being Cauchy.",
    },
  },
  {
    id: "monotone-and-cauchy-sequences-10",
    prompt:
      "A sequence is nondecreasing and bounded above, but its first terms are negative. Which conclusion remains valid?",
    kind: "choice",
    expected: "It still converges to the supremum of its range.",
    choices: [
      "It must converge to zero.",
      "It still converges to the supremum of its range.",
      "It cannot converge because monotone convergence requires nonnegative terms.",
      "It must attain its supremum at a finite index.",
    ],
    solution:
      "The monotone convergence theorem depends on order and the relevant bound, not on the sign of the terms or attainment of the supremum. Negative increasing sequences are covered as well.",
  },
  {
    id: "subsequences-and-bolzano-weierstrass-02",
    prompt:
      "Which index rule defines a subsequence of every real sequence indexed by positive integers?",
    kind: "choice",
    expected: "n_k=k^2+1 for every positive integer k.",
    choices: [
      "n_k=1 for every positive integer k.",
      "n_k=k^2+1 for every positive integer k.",
      "n_k=2 when k is even and 1 when k is odd.",
      "n_k=1/k for every positive integer k.",
    ],
    solution:
      "The rule k squared plus one gives positive integer indices and positive successive differences 2k+1. The other rules repeat, reverse or leave the positive integers.",
  },
  {
    id: "subsequences-and-bolzano-weierstrass-03",
    prompt:
      "Order a proof that every subsequence of $a_n\\to L$ also converges to L.",
    kind: "proof",
    expected: [2, 3, 1, 4],
    choices: [
      "Therefore k at least N implies $n_k\\ge N$, so $|a_{n_k}-L|<\\varepsilon$.",
      "Fix $\\varepsilon>0$ and choose N such that $|a_n-L|<\\varepsilon$ for every $n\\ge N$.",
      "For strictly increasing positive indices, $n_k\\ge k$ for every positive k.",
      "The selected sequence satisfies the required all-later estimate and thus converges to L.",
    ],
    solution:
      "The index inequality n_k>=k puts every sufficiently late selected term in the original convergence tail. No assumption on how rapidly the indices grow is needed.",
    dependencies: [
      [2, 1],
      [3, 1],
      [1, 4],
    ],
    rationales: {
      2: "The original convergence hypothesis first provides a uniform bound on a tail of original indices.",
      3: "Strict increase by at least one establishes the link between selected and original indices.",
      1: "Combining the index bound with the original tail estimate controls every sufficiently late selected term.",
      4: "The arbitrary error budget and selected-tail bound are the definition of subsequence convergence.",
    },
  },
  {
    id: "subsequences-and-bolzano-weierstrass-05",
    prompt:
      "What does Bolzano–Weierstrass guarantee for a bounded real sequence?",
    kind: "choice",
    expected: "At least one subsequence converges to a real number.",
    choices: [
      "The whole sequence converges to its first term.",
      "Every subsequence has the same limit.",
      "At least one subsequence converges to a real number.",
      "Every point between its infimum and supremum is a subsequential limit.",
    ],
    solution:
      "Boundedness supplies a convergent subsequence, not convergence of the whole sequence or a complete interval of limits. Alternating between two values already defeats the stronger claims.",
  },
  {
    id: "subsequences-and-bolzano-weierstrass-07",
    prompt: "Can an unbounded real sequence have a convergent subsequence?",
    kind: "choice",
    expected:
      "Yes: take zero at even indices and the index itself at odd indices.",
    choices: [
      "Yes: take zero at even indices and the index itself at odd indices.",
      "No, because convergence of one branch forces every term to be bounded.",
      "No, because every subsequence of an unbounded sequence is unbounded.",
      "Yes, but only if the convergent subsequence repeats one fixed original index.",
    ],
    solution:
      "The zero-valued even-index branch is a genuine constant subsequence with increasing original indices, while odd terms grow without bound. One bounded branch does not bound the whole range.",
  },
  {
    id: "subsequences-and-bolzano-weierstrass-08",
    prompt:
      "A real Cauchy sequence has a subsequence $a_{n_k}\\to L$. Order a proof that the full sequence converges to L.",
    kind: "proof",
    expected: [4, 2, 3, 1],
    choices: [
      "This establishes the complete convergence tail, not merely another subsequence.",
      "Choose k with $n_k\\ge N$ and $|a_{n_k}-L|<\\varepsilon/2$ using the convergent subsequence.",
      "For every n at least N, $|a_n-L|\\le|a_n-a_{n_k}|+|a_{n_k}-L|<\\varepsilon$.",
      "Given $\\varepsilon>0$, choose N so $|a_m-a_n|<\\varepsilon/2$ whenever m,n are at least N.",
    ],
    solution:
      "A single close subsequence term can be chosen inside the uniform Cauchy tail. The two half-budget bounds then control every original term in that tail.",
    dependencies: [
      [4, 2],
      [2, 3],
      [3, 1],
    ],
    rationales: {
      4: "The Cauchy condition controls every pair of indices in one uniform tail.",
      2: "The selected term must satisfy both the original-index tail condition and the limit estimate.",
      3: "The triangle inequality transfers closeness from one selected tail term to every original tail term.",
      1: "The resulting bound holds at all later original indices and gives convergence of the whole sequence.",
    },
  },
  {
    id: "subsequences-and-bolzano-weierstrass-09",
    prompt:
      "A real sequence takes values only in the finite set {-2,4,9}. Which conclusion always follows?",
    kind: "choice",
    expected:
      "At least one of these values occurs infinitely often and yields a constant subsequence.",
    choices: [
      "At least one of these values occurs infinitely often and yields a constant subsequence.",
      "The smallest of the three values must occur infinitely often.",
      "The full sequence must eventually be constant.",
      "Every one of the three values must be a subsequential limit.",
    ],
    solution:
      "If every value occurred only finitely many times, their finite union of occurrence sets could not cover all positive indices. An infinitely recurring value gives a strictly indexed constant subsequence.",
  },
  {
    id: "subsequences-and-bolzano-weierstrass-10",
    prompt:
      "A sequence equals 0 at every perfect-square index and 2 at all other indices. Which are exactly its subsequential limits?",
    kind: "choice",
    expected: "{0,2}.",
    choices: [
      "{2} only, because square indices become sparse.",
      "Every real number in [0,2].",
      "The empty set, because the full sequence diverges.",
      "{0,2}.",
    ],
    solution:
      "Both square and nonsquare index sets are infinite, so both constant branches exist. A convergent sequence taking only 0 and 2 must eventually stay near one of those two isolated values, excluding any other limit.",
  },
  {
    id: "limsup-and-liminf-02",
    prompt:
      "How do the tail bounds u_N=sup{a_n:n>=N} and ell_N=inf{a_n:n>=N} move for a bounded real sequence?",
    kind: "choice",
    expected: "u_N is nonincreasing and ell_N is nondecreasing.",
    choices: [
      "u_N is nonincreasing and ell_N is nondecreasing.",
      "Both are strictly increasing.",
      "u_N is nondecreasing and ell_N is nonincreasing.",
      "Neither has any monotonicity even when all terms are bounded.",
    ],
    solution:
      "The later tail is a subset of the earlier one. Its supremum can only stay the same or decrease, while its infimum can only stay the same or increase; neither change has to be strict.",
  },
  {
    id: "limsup-and-liminf-03",
    prompt:
      "For a bounded real sequence with finite limsup=liminf=L, order a proof of convergence to L.",
    kind: "proof",
    expected: [2, 4, 3, 1],
    choices: [
      "Hence every such term has $|a_n-L|<\\varepsilon$, proving convergence.",
      "Fix $\\varepsilon>0$. Tail-supremum convergence gives an index N1 with $u_N<L+\\varepsilon$ for all $N\\ge N1$.",
      "For every $n\\ge N$, $L-\\varepsilon<\\ell_N\\le a_n\\le u_N<L+\\varepsilon$.",
      "Tail-infimum convergence gives N2 with $\\ell_N>L-\\varepsilon$ for all $N\\ge N2$; set N=max(N1,N2).",
    ],
    solution:
      "Both tail bounds approach the same finite L. Beyond a common index they trap all later terms inside an arbitrary open epsilon interval about L.",
    dependencies: [
      [2, 4],
      [4, 3],
      [3, 1],
    ],
    rationales: {
      2: "The upper tail bounds approach L and can therefore be placed below the upper error barrier.",
      4: "The lower tail bound and maximum index make both barriers apply on one common tail.",
      3: "Every element of that tail is trapped between its infimum and supremum.",
      1: "The two-sided inequality gives the exact all-later absolute error required for a limit.",
    },
  },
  {
    id: "limsup-and-liminf-05",
    prompt:
      "Replacing the first million terms of a bounded sequence changes which of the following?",
    kind: "choice",
    expected:
      "It can change the range maximum but cannot change limsup or liminf.",
    choices: [
      "It always changes the limsup.",
      "It can change the range maximum but cannot change limsup or liminf.",
      "It can change the liminf while leaving all later terms untouched.",
      "It makes every subsequence converge.",
    ],
    solution:
      "Every tail after the last modified index is identical for both sequences. Their eventual tail bounds and hence limsup/liminf coincide, although the overall range may acquire a new maximum.",
  },
  {
    id: "limsup-and-liminf-07",
    prompt: "For $a_n=n+(-1)^n$, which extended-real statement is correct?",
    kind: "choice",
    expected:
      "Both liminf and limsup are positive infinity, so there is no finite real limit.",
    choices: [
      "The liminf is -1 and the limsup is 1.",
      "Both liminf and limsup are positive infinity, so there is no finite real limit.",
      "Both tail limits equal zero.",
      "The limsup is positive infinity but liminf is negative infinity.",
    ],
    solution:
      "The lower bound a_n>=n-1 tends beyond every finite barrier. Thus all late terms are arbitrarily large, giving positive-infinite liminf and limsup under the extended-real convention.",
  },
  {
    id: "limsup-and-liminf-08",
    prompt:
      "For a bounded real sequence with limsup s, order a construction of a subsequence converging to s.",
    kind: "proof",
    expected: [4, 2, 1, 3],
    choices: [
      "Then the selected indices strictly increase and $s-1/k<a_{n_k}\\le u_{N_k}<s+1/k$.",
      "By the supremum property choose $n_k\\ge N_k$ with $a_{n_k}>u_{N_k}-1/k$.",
      "These shrinking bounds imply $a_{n_k}\\to s$.",
      "Start with $n_0=0$. For each positive k, choose N_k greater than $n_{k-1}$ and with $s\\le u_{N_k}<s+1/k$.",
    ],
    solution:
      "Choose successively later tails with upper bounds close to s and select terms close below those bounds. This produces genuinely increasing indices and a vanishing error around s.",
    dependencies: [
      [4, 2],
      [2, 1],
      [1, 3],
    ],
    rationales: {
      4: "Tail-supremum convergence permits arbitrary late tails whose bound lies as close to s as required.",
      2: "A supremum has elements within every positive distance below it, even if it is not attained.",
      1: "The tail-index choice enforces strict increase and combines both inequalities around s.",
      3: "The explicit error bound by 1/k tends to zero and proves the selected limit.",
    },
  },
  {
    id: "limsup-and-liminf-10",
    prompt:
      "If a bounded real sequence has liminf -1 and limsup 1, must every point in [-1,1] be a subsequential limit?",
    kind: "choice",
    expected:
      "No; the sequence (-1)^n has only the two endpoint subsequential limits.",
    choices: [
      "Yes, by the intermediate value theorem for arbitrary sequences.",
      "Yes, because all bounded sequences visit every point between their extrema.",
      "No; neither endpoint can ever be a subsequential limit.",
      "No; the sequence (-1)^n has only the two endpoint subsequential limits.",
    ],
    solution:
      "Alternating between -1 and 1 gives both endpoint cluster values and no others. A sequence is not a continuous path, so an intermediate value principle cannot fill the gap.",
  },
  {
    id: "series-and-absolute-convergence-02",
    prompt: "What follows merely from $a_n\\to0$?",
    kind: "choice",
    expected:
      "The necessary term condition holds, but the series sum a_n may still diverge.",
    choices: [
      "The necessary term condition holds, but the series sum a_n may still diverge.",
      "The series must converge absolutely.",
      "The series must converge conditionally.",
      "The partial sums must be bounded.",
    ],
    solution:
      "The harmonic terms 1/n tend to zero, while their series diverges. Vanishing terms are required for a convergent series but do not bound the accumulated tail.",
  },
  {
    id: "series-and-absolute-convergence-04",
    prompt:
      "Order a proof that absolute convergence of a real series implies convergence.",
    kind: "proof",
    expected: [3, 1, 4, 2],
    choices: [
      "For m>n at least N, the triangle inequality bounds $|s_m-s_n|$ by that finite absolute tail.",
      "Completeness gives convergence of the partial sums, which is convergence of the series.",
      "Given $\\varepsilon>0$, convergence of $\\sum |a_n|$ supplies N such that every finite absolute tail beyond N has sum below epsilon.",
      "Thus the partial-sum sequence is Cauchy in the real numbers.",
    ],
    solution:
      "Absolute-tail control transfers to every signed partial-sum difference by the triangle inequality. The real Cauchy convergence theorem then supplies the sum.",
    dependencies: [
      [3, 1],
      [1, 4],
      [4, 2],
    ],
    rationales: {
      3: "Convergence of the nonnegative absolute series gives uniform control over all sufficiently late finite tails.",
      1: "The difference of two partial sums is exactly a signed finite tail bounded by its absolute terms.",
      4: "The arbitrary pairwise tail bound is precisely the Cauchy property for partial sums.",
      2: "A real Cauchy sequence converges, and a series is defined through the limit of these partial sums.",
    },
  },
  {
    id: "series-and-absolute-convergence-06",
    prompt:
      "How is the real series $\\sum_{n=1}^{\\infty}(-1)^{n-1}/n$ classified?",
    kind: "choice",
    expected: "It converges conditionally.",
    choices: [
      "It converges absolutely.",
      "It diverges because all alternating series diverge.",
      "It is a positive-term series with an infinite sum.",
      "It converges conditionally.",
    ],
    solution:
      "The magnitudes decrease to zero, so the alternating-series test gives convergence. Their absolute series is the divergent harmonic series, preventing absolute convergence.",
  },
  {
    id: "series-and-absolute-convergence-08",
    prompt:
      "Use dyadic blocks to order a proof that harmonic partial sums are unbounded.",
    kind: "proof",
    expected: [1, 3, 4, 2],
    choices: [
      "For every integer j at least 0, the block of indices $2^j+1$ through $2^{j+1}$ contains $2^j$ terms.",
      "As K increases this lower bound is unbounded, so the harmonic series diverges.",
      "Each reciprocal in that block is at least $1/2^{j+1}$, so the block sum is at least 1/2.",
      "Therefore the partial sum through $2^K$ is at least $1+K/2$.",
    ],
    solution:
      "Each successive dyadic block contributes at least one half. Adding arbitrarily many such blocks forces harmonic partial sums beyond every finite bound.",
    dependencies: [
      [1, 3],
      [3, 4],
      [4, 2],
    ],
    rationales: {
      1: "The dyadic endpoints give the exact number of terms in each disjoint block.",
      3: "The largest denominator in a block gives a common lower bound for all its positive terms.",
      4: "Adding the first term and K disjoint block lower bounds gives a growing partial-sum lower bound.",
      2: "A sequence of partial sums with unbounded lower estimates cannot have a finite real limit.",
    },
  },
  {
    id: "series-and-absolute-convergence-10",
    prompt:
      "A positive-term series has limiting consecutive-term ratio 1. What does the ratio test conclude?",
    kind: "choice",
    expected: "The ratio test is inconclusive.",
    choices: [
      "The series necessarily converges absolutely.",
      "The ratio test is inconclusive.",
      "The series necessarily diverges.",
      "The partial sums are eventually constant.",
    ],
    solution:
      "Both 1/n and 1/n squared have consecutive-term ratios approaching 1, yet one series diverges and the other converges. The test requires a strict comparison with 1.",
  },
  {
    id: "rearrangements-and-summability-02",
    prompt: "Which statement correctly describes the terms 1,-1,1,-1,...?",
    kind: "choice",
    expected:
      "The ordinary partial sums diverge, but their Cesaro means converge to 1/2.",
    choices: [
      "The ordinary partial sums diverge, but their Cesaro means converge to 1/2.",
      "The ordinary series converges to 1/2 because that is its Cesaro value.",
      "The ordinary series converges to 0 because pairs cancel.",
      "No averaging method can have a limit when ordinary partial sums diverge.",
    ],
    solution:
      "Ordinary partial sums alternate between 1 and 0. Their arithmetic averages tend to 1/2. The assigned average limit is useful but does not change the ordinary convergence definition.",
  },
  {
    id: "rearrangements-and-summability-03",
    prompt:
      "Order the absolute-tail argument that every rearrangement of an absolutely convergent real series has the same sum s.",
    kind: "proof",
    expected: [1, 4, 3, 2],
    choices: [
      "Given $\\varepsilon>0$, choose M so the original head sum h differs from s by less than epsilon/2 and the absolute tail after M is less than epsilon/2.",
      "The triangle inequality bounds its distance from s by epsilon, proving the same limit.",
      "For every N at least K, the rearranged partial sum equals h plus some finite subset of the original absolute-small tail, so its distance from h is below epsilon/2.",
      "Because the index map is a bijection, choose K so every original index 1 through M occurs among its first K selected indices.",
    ],
    solution:
      "Capture a finite head carrying nearly all of the sum and absolute mass. Any late rearranged partial sum contains that head, and its extra tail terms cannot change the sum by more than the remaining error budget.",
    dependencies: [
      [1, 4],
      [4, 3],
      [3, 2],
    ],
    rationales: {
      1: "Ordinary and absolute convergence jointly control the original finite head error and all remaining absolute mass.",
      4: "Every member of a fixed finite index set appears at a finite position under a bijection.",
      3: "Once the complete head is present, any additional selected terms are controlled by the absolute tail bound.",
      2: "Adding the two half-budget errors proves convergence of every sufficiently late rearranged partial sum.",
    },
  },
  {
    id: "rearrangements-and-summability-04",
    prompt:
      "Which rule actually defines a rearrangement of an infinite series?",
    kind: "choice",
    expected: "A bijection of the original positive integer indices.",
    choices: [
      "Any rule that uses the numerically largest remaining term, even if some terms never appear.",
      "Listing every positive term before any negative term when each sign has infinitely many terms.",
      "A bijection of the original positive integer indices.",
      "Keeping each original term zero or more times without restriction.",
    ],
    solution:
      "A rearrangement uses each original term identity exactly once. Neither repeated terms, omitted indices nor an impossible completion of an infinite first block satisfy that requirement.",
  },
  {
    id: "rearrangements-and-summability-06",
    prompt:
      "Does permuting only a fixed finite number of terms change the limit of an ordinarily convergent real series?",
    kind: "choice",
    expected:
      "No; all partial sums beyond a sufficiently large original index are unchanged.",
    choices: [
      "Yes, whenever the series is conditionally convergent.",
      "Yes, every nontrivial permutation changes the sum.",
      "No; all partial sums beyond a sufficiently large original index are unchanged.",
      "Only if every term is positive.",
    ],
    solution:
      "After all finitely moved indices have been included, later partial sums contain exactly the same terms as before. Conditional sensitivity concerns infinite rearrangements, not a fixed finite permutation.",
  },
  {
    id: "rearrangements-and-summability-07",
    prompt:
      "Let partial sums $s_n\\to s$. Order a proof that their Cesaro means also converge to s.",
    kind: "proof",
    expected: [4, 3, 2, 1],
    choices: [
      "The arbitrary error budget therefore controls the entire tail of Cesaro means.",
      "For any such N, $|N^{-1}\\sum_{j=1}^N s_j-s|\\le H/N+N^{-1}\\sum_{j=J}^N|s_j-s|<\\varepsilon$.",
      "Let $H=\\sum_{j=1}^{J-1}|s_j-s|$ and choose N at least J with H/N<epsilon/2; the same bound holds at every larger index.",
      "Fix $\\varepsilon>0$ and choose J so $|s_j-s|<\\varepsilon/2$ for every $j\\ge J$.",
    ],
    solution:
      "Split the average into a fixed finite prefix and the uniformly close tail. The prefix contribution vanishes as the averaging denominator grows, while the tail stays within half the error budget.",
    dependencies: [
      [4, 3],
      [3, 2],
      [2, 1],
    ],
    rationales: {
      4: "Ordinary convergence controls all late partial sums uniformly by half the target budget.",
      3: "The earlier errors form one fixed finite constant, whose contribution vanishes after division by N.",
      2: "Split the average error into its finite head and uniformly small tail, then use the triangle inequality.",
      1: "The all-later bound for every positive error budget is convergence of the averages to the original limit.",
    },
  },
  {
    id: "rearrangements-and-summability-08",
    prompt: "Which claim holds for every conditionally convergent real series?",
    kind: "choice",
    expected:
      "For every prescribed real target, some rearrangement converges to that target.",
    choices: [
      "Every rearrangement has the original sum.",
      "For every prescribed real target, some rearrangement converges to that target.",
      "A rearrangement may repeat convenient terms as long as the total looks plausible.",
      "Every rearrangement must diverge to positive infinity.",
    ],
    solution:
      "Positive and negative parts each have infinite magnitude while individual terms tend to zero. Taking unused positive terms until above a target and unused negative terms until below it yields shrinking overshoots and preserves both sign orders. Interleave the next unused zero after each full crossing cycle so zero terms also retain their identities and all original indices appear.",
  },
  {
    id: "rearrangements-and-summability-10",
    prompt:
      "Why does grouping Grandi terms as (1-1)+(1-1)+... fail to prove that the original ordinary sum is zero?",
    kind: "choice",
    expected:
      "It only tracks even-index original partial sums and ignores the other subsequence.",
    choices: [
      "A finite pair 1-1 is not zero.",
      "Every grouped series must have the Cesaro value of the original.",
      "Every divergent series has the same ordinary sum under all groupings.",
      "It only tracks even-index original partial sums and ignores the other subsequence.",
    ],
    solution:
      "The grouped partial sums are the even original partial sums, all zero. Odd original partial sums remain one, so the whole original partial-sum sequence still has no limit. A convergent subsequence is insufficient.",
  },
];
