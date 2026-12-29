/**
 * Independent models for the explicitly released probability stage-2 forms.
 * No application bank, stored key, solution, grader or I/O is imported/read.
 * Every prompt and choice list is bound literally; all numerical arithmetic
 * uses BigInt fractions before final conversion. Infinite tails use the exact
 * geometric-series theorem, never extrapolation from a finite sample prefix.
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
const add = (a, b) => Q(a[0] * b[1] + b[0] * a[1], a[1] * b[1]);
const neg = (a) => [-a[0], a[1]];
const sub = (a, b) => add(a, neg(b));
const mul = (a, b) => Q(a[0] * b[0], a[1] * b[1]);
const div = (a, b) => Q(a[0] * b[1], a[1] * b[0]);
const value = (a) => Number(a[0]) / Number(a[1]);
const equal = (a, b) => a[0] * b[1] === b[0] * a[1];
const less = (a, b) => a[0] * b[1] < b[0] * a[1];
const sum = (items) => items.reduce(add, Q(0));
const power = (a, n) =>
  Array.from({ length: n }).reduce((product) => mul(product, a), Q(1));
function normalize(weights) {
  const denominator = sum(weights);
  check(less(Q(0), denominator), "Positive conditioning mass required");
  return weights.map((w) => value(div(w, denominator)));
}
function wordsWithIdle() {
  const records = new Set(["I"]);
  for (const first of ["A", "B", "C"])
    for (const second of ["A", "B", "C"]) records.add(first + second);
  return records.size;
}
function constrainedBlockUnions() {
  let count = 0;
  for (let mask = 0; mask < 16; mask++)
    if (mask & (1 << 2) && !(mask & (1 << 1))) count++;
  return count;
}
function atomCount() {
  const A = new Set([1, 2, 3, 4]),
    B = new Set([3, 4, 5, 6]),
    C = new Set([1, 2, 5, 6]);
  return new Set(
    Array.from({ length: 8 }, (_, i) =>
      [A.has(i + 1), B.has(i + 1), C.has(i + 1)].join(","),
    ),
  ).size;
}
function sharpZeroIntersection() {
  const a = Q(2, 5),
    b = Q(1, 2),
    algebraic = sub(add(a, b), Q(1));
  const bound = less(algebraic, Q(0)) ? Q(0) : algebraic;
  // Frechet/nonnegativity gives the global bound. Ten equiprobable atoms with
  // A={1,2,3,4}, B={5,6,7,8,9} attain it, proving sharpness.
  const A = new Set([1, 2, 3, 4]),
    B = new Set([5, 6, 7, 8, 9]);
  const overlap = [...A].filter((x) => B.has(x)).length;
  check(
    equal(bound, Q(overlap, 10)),
    "Attaining construction must match bound",
  );
  return value(bound);
}
function conditionalUrnPairs() {
  const tokens = ["R", "R", "R", "R", "R", "B", "B", "B"];
  let conditioned = 0,
    favorable = 0;
  for (let a = 0; a < tokens.length; a++)
    for (let b = 0; b < tokens.length; b++) {
      if (a === b) continue;
      const blueA = tokens[a] === "B",
        blueB = tokens[b] === "B";
      if (blueA || blueB) {
        conditioned++;
        if (blueA && blueB) favorable++;
      }
    }
  return value(Q(favorable, conditioned));
}
function conditionalEvenSum() {
  let conditioned = 0,
    favorable = 0;
  for (let a = 1; a <= 5; a++)
    for (let b = 1; b <= 5; b++) {
      if (a === b || (a + b) % 2) continue;
      conditioned++;
      if (Math.max(a, b) >= 4) favorable++;
    }
  return value(Q(favorable, conditioned));
}
function priorFromPosterior(posterior, likelihoodH, likelihoodOther) {
  const posteriorOdds = div(posterior, sub(Q(1), posterior)),
    ratio = div(likelihoodH, likelihoodOther),
    priorOdds = div(posteriorOdds, ratio);
  return value(div(priorOdds, add(Q(1), priorOdds)));
}
function posteriorFromOppositeRatio(priorOdds, oppositeRatio) {
  const posteriorOdds = div(priorOdds, oppositeRatio);
  return value(div(posteriorOdds, add(Q(1), posteriorOdds)));
}
function mixtureExcess() {
  const regimes = [
    { weight: Q(1, 2), pa: Q(9, 10), pb: Q(1, 10) },
    { weight: Q(1, 2), pa: Q(1, 10), pb: Q(9, 10) },
  ];
  let joint = Q(0),
    marginalA = Q(0),
    marginalB = Q(0),
    total = Q(0);
  for (const regime of regimes)
    for (const a of [false, true])
      for (const b of [false, true]) {
        const mass = mul(
          regime.weight,
          mul(
            a ? regime.pa : sub(Q(1), regime.pa),
            b ? regime.pb : sub(Q(1), regime.pb),
          ),
        );
        total = add(total, mass);
        if (a) marginalA = add(marginalA, mass);
        if (b) marginalB = add(marginalB, mass);
        if (a && b) joint = add(joint, mass);
      }
  check(equal(total, Q(1)), "Mixture must normalize");
  return value(sub(joint, mul(marginalA, marginalB)));
}
function coarseNonEventIndex() {
  const blocks = [
      ["p", "q"],
      ["r", "s", "t"],
    ],
    options = [[], ["p", "q", "r", "s", "t"], ["p", "q"], ["p", "q", "r"]];
  const bad = options
    .map((elements, index) => ({
      index,
      valid: blocks.every(
        (block) =>
          block.every((x) => elements.includes(x)) ||
          block.every((x) => !elements.includes(x)),
      ),
    }))
    .filter((row) => !row.valid);
  check(bad.length === 1, "Exactly one nonobservable subset required");
  return bad[0].index;
}
function monotonicViolationIndex() {
  const valid = [
    !less(Q(1, 2), Q(3, 5)),
    !less(Q(3, 4), Q(1, 4)),
    !less(Q(1), add(Q(1, 5), Q(4, 5))),
    equal(Q(2, 3), Q(2, 3)),
  ];
  const bad = valid.flatMap((isValid, i) => (isValid ? [] : [i]));
  check(bad.length === 1, "Exactly one inconsistent configuration required");
  return bad[0];
}
function jointLikelihoodChoiceIndex() {
  const hJoint = Q(2, 5),
    otherJoint = Q(1, 5),
    hFirst = Q(4, 5),
    hSecond = Q(1, 2),
    otherFirst = Q(2, 5),
    otherSecond = Q(1, 4);
  check(equal(hJoint, mul(hFirst, hSecond)), "H must factor");
  check(
    !equal(otherJoint, mul(otherFirst, otherSecond)),
    "Alternative must not factor",
  );
  const ratio = div(hJoint, otherJoint),
    candidates = [Q(2), Q(4), Q(1), Q(8)];
  return candidates.findIndex((candidate) => equal(candidate, ratio));
}
function nullIndependentIndex() {
  const joint = Q(0),
    product = mul(Q(0), Q(3, 5));
  check(
    equal(joint, product),
    "Null disjoint event satisfies product identity",
  );
  return 0;
}
function parityClassificationIndex() {
  const outcomes = [
      [0, 0, 0],
      [0, 1, 1],
      [1, 0, 1],
      [1, 1, 0],
    ],
    mass = Q(1, outcomes.length);
  const marginal = [0, 1, 2].map((i) =>
    mul(Q(outcomes.filter((row) => row[i] === 1).length), mass),
  );
  const pairwise = [
    [0, 1],
    [0, 2],
    [1, 2],
  ].every(([a, b]) =>
    equal(
      mul(Q(outcomes.filter((row) => row[a] && row[b]).length), mass),
      mul(marginal[a], marginal[b]),
    ),
  );
  const triple = mul(
      Q(outcomes.filter((row) => row.every(Boolean)).length),
      mass,
    ),
    mutual =
      pairwise &&
      equal(triple, mul(marginal[0], mul(marginal[1], marginal[2])));
  check(
    pairwise && !mutual,
    "Parity sample must be pairwise but not mutually independent",
  );
  return 0;
}

export const numericModels = [
  {
    id: "sample-spaces-and-sigma-algebra-intuition-01--alt-01",
    prompt:
      "A recorder stores either the idle symbol I or an ordered two-character word over {A, B, C}. Idle is a separate record, every word is possible, and repeated characters are allowed. How many sample points are in this recorded space?",
    expected: wordsWithIdle(),
  },
  {
    id: "sample-spaces-and-sigma-algebra-intuition-03--alt-01",
    prompt:
      "A sensor distinguishes exactly the four blocks {1,2,3}, {4,5}, {6}, and {7,8}. Observable events are unions of whole blocks. How many observable events contain 6 but contain neither 4 nor 5?",
    expected: constrainedBlockUnions(),
  },
  {
    id: "sample-spaces-and-sigma-algebra-intuition-07--alt-01",
    prompt:
      "On $\\Omega=\\{1,2,3,4,5,6,7,8\\}$ let $A=\\{1,2,3,4\\}$, $B=\\{3,4,5,6\\}$ and $C=\\{1,2,5,6\\}$. How many nonempty atoms are generated by A, B and C?",
    expected: atomCount(),
  },
  {
    id: "kolmogorov-axioms-01--alt-01",
    prompt:
      "A finite sample space is $\\{1,2,3,4\\}$, with $P(\\{k\\})=ck$ for each k in that space. What normalization constant c makes this a probability measure?",
    expected: value(div(Q(1), sum([1, 2, 3, 4].map((n) => Q(n))))),
  },
  {
    id: "kolmogorov-axioms-04--alt-01",
    prompt:
      "Events A and B satisfy $P(A)=2/5$ and $P(B)=1/2$. What is the smallest possible value of $P(A\\cap B)$?",
    expected: sharpZeroIntersection(),
  },
  {
    id: "kolmogorov-axioms-07--alt-01",
    prompt:
      "A positive-integer-valued random variable N has tail probabilities $P(N\\ge n)=(2/5)^{n-1}$ for every integer $n\\ge1$. Find $P(N=3)$.",
    expected: value(mul(power(Q(2, 5), 2), sub(Q(1), Q(2, 5)))),
  },
  {
    id: "event-algebra-and-continuity-02--alt-01",
    prompt:
      "The symmetric difference of A and B has probability $3/5$, and $P(A\\cup B)=4/5$. Find $P(A\\cap B)$.",
    expected: value(sub(Q(4, 5), Q(3, 5))),
  },
  {
    id: "event-algebra-and-continuity-04--alt-01",
    prompt:
      "Increasing events $A_1\\subseteq A_2\\subseteq\\cdots$ satisfy $P(A_n)=n/(n+2)$. Define the disjoint increment $D_4=A_4\\setminus A_3$. Find $P(D_4)$.",
    expected: value(sub(Q(4, 6), Q(3, 5))),
  },
  {
    id: "event-algebra-and-continuity-06--alt-01",
    prompt:
      "On the positive integers, sample point n has probability $2^{-n}$. Let $E_m=\\{2,4,\\ldots,2m\\}$. Find the probability of $(\\bigcup_{m\\ge1}E_m)^c\\setminus\\{1\\}$.",
    expected: value(div(power(Q(1, 2), 3), sub(Q(1), power(Q(1, 2), 2)))),
  },
  {
    id: "conditional-probability-03--alt-01",
    prompt:
      "An urn contains five red and three blue tokens. Two tokens are drawn uniformly without replacement. Given that at least one drawn token is blue, what is the probability that both are blue?",
    expected: conditionalUrnPairs(),
  },
  {
    id: "conditional-probability-04--alt-01",
    prompt:
      "Choose an ordered pair of distinct numbers uniformly from {1,2,3,4,5}. Given that the sum of the pair is even, what is the probability that its maximum is at least 4?",
    expected: conditionalEvenSum(),
  },
  {
    id: "conditional-probability-07--alt-01",
    prompt:
      "Events $E_1,E_2,E_3,E_4$ partition the space, with probabilities $[1/12,1/4,1/6,1/2]$. Let $B=E_1\\cup E_3\\cup E_4$. Enter $[P(E_1\\mid B),P(E_3\\mid B),P(E_4\\mid B)]$.",
    expected: normalize([Q(1, 12), Q(1, 6), Q(1, 2)]),
  },
  {
    id: "bayes-theorem-and-odds-02--alt-01",
    prompt:
      "Evidence E has likelihood $P(E\\mid H)=3/4$ and $P(E\\mid H^c)=1/4$. Suppose $P(H\\mid E)=3/5$ and $0<P(H)<1$. Recover the prior probability P(H).",
    expected: priorFromPosterior(Q(3, 5), Q(3, 4), Q(1, 4)),
  },
  {
    id: "bayes-theorem-and-odds-03--alt-01",
    prompt:
      "Prior odds in favor of H are 3:7. For positive-probability evidence E, the likelihood ratio in the opposite direction is $P(E\\mid H^c)/P(E\\mid H)=9/14$, with both likelihoods positive. What is the posterior probability of H?",
    expected: posteriorFromOppositeRatio(Q(3, 7), Q(9, 14)),
  },
  {
    id: "bayes-theorem-and-odds-06--alt-01",
    prompt:
      "Exactly one of $H_1,H_2,H_3$ holds, with priors $[1/2,1/3,1/6]$. Evidence E has likelihoods $[1/4,0,3/4]$ under these hypotheses. Enter the posterior vector $[P(H_1\\mid E),P(H_2\\mid E),P(H_3\\mid E)]$.",
    expected: normalize([
      mul(Q(1, 2), Q(1, 4)),
      mul(Q(1, 3), Q(0)),
      mul(Q(1, 6), Q(3, 4)),
    ]),
  },
  {
    id: "independence-and-conditional-independence-07--alt-01",
    prompt:
      "Events A and B are conditionally independent given C, where $0<P(C)<1$. Suppose $P(A\\mid C)=1/2$, $P(B\\mid C)=3/5$, and $P(A\\cap B\\cap C)=3/50$. Recover P(C).",
    expected: value(div(Q(3, 50), mul(Q(1, 2), Q(3, 5)))),
  },
  {
    id: "independence-and-conditional-independence-08--alt-01",
    prompt:
      "Let $P(C)=1/2$. Given C, A and B are independent with probabilities 9/10 and 1/10. Given $C^c$, they are independent with probabilities 1/10 and 9/10. Find $P(A\\cap B)-P(A)P(B)$.",
    expected: mixtureExcess(),
  },
];

export const choiceModels = [
  {
    id: "sample-spaces-and-sigma-algebra-intuition-04--alt-01",
    prompt:
      "On $\\Omega=\\{p,q,r,s,t\\}$, the only observable information distinguishes the blocks $\\{p,q\\}$ and $\\{r,s,t\\}$. Which listed subset is NOT in the sigma-algebra of unions of whole blocks?",
    choices: ["$\\varnothing$", "$\\Omega$", "$\\{p,q,r\\}$", "$\\{p,q\\}$"],
    expected: ["$\\varnothing$", "$\\Omega$", "$\\{p,q\\}$", "$\\{p,q,r\\}$"][
      coarseNonEventIndex()
    ],
    rationale:
      "A subset is a union of observation blocks exactly when its membership indicator is constant on every block. Only the subset {p,q,r} splits a block.",
  },
  {
    id: "kolmogorov-axioms-05--alt-01",
    prompt:
      "Which proposed configuration violates monotonicity of a probability measure?",
    choices: [
      "$A\\subseteq B$, $P(A)=1/4$, $P(B)=3/4$.",
      "$A\\subseteq B$, $P(A)=3/5$, $P(B)=1/2$.",
      "$A\\cap B=\\varnothing$, $P(A)=1/5$, $P(B)=4/5$.",
      "$A=B$, $P(A)=P(B)=2/3$.",
    ],
    expected: [
      "$A\\subseteq B$, $P(A)=3/5$, $P(B)=1/2$.",
      "$A\\subseteq B$, $P(A)=1/4$, $P(B)=3/4$.",
      "$A\\cap B=\\varnothing$, $P(A)=1/5$, $P(B)=4/5$.",
      "$A=B$, $P(A)=P(B)=2/3$.",
    ][monotonicViolationIndex()],
    rationale:
      "Subset monotonicity excludes the configuration with A contained in B but probabilities 3/5 > 1/2. The other subset has ordered masses, the disjoint pair exhausts the space, and the equal-event configuration is realizable.",
  },
  {
    id: "event-algebra-and-continuity-03--alt-01",
    prompt:
      "Which event is the complement of $\\bigcup_{n\\ge1}(A_n\\cap B_n)$?",
    choices: [
      "$\\bigcup_{n\\ge1}(A_n^c\\cup B_n^c)$",
      "$\\bigcap_{n\\ge1}(A_n^c\\cap B_n^c)$",
      "$\\bigcup_{n\\ge1}(A_n\\cap B_n)$",
      "$\\bigcap_{n\\ge1}(A_n^c\\cup B_n^c)$",
    ],
    expected: [
      "$\\bigcap_{n\\ge1}(A_n^c\\cup B_n^c)$",
      "$\\bigcup_{n\\ge1}(A_n^c\\cup B_n^c)$",
      "$\\bigcap_{n\\ge1}(A_n^c\\cap B_n^c)$",
      "$\\bigcup_{n\\ge1}(A_n\\cap B_n)$",
    ][0],
    rationale:
      "For an arbitrary sample point, exclusion from the union means exclusion from every indexed intersection. At every index that is equivalent to exclusion from at least one of its two events; this is the displayed intersection of unions of complements.",
  },
  {
    id: "conditional-probability-05--alt-01",
    prompt:
      "Let X be uniform on [0,1], $A=\\{X\\le3/4\\}$ and $B=\\{X=1/2\\}$. What does the elementary ratio $P(A\\mid B)=P(A\\cap B)/P(B)$ determine?",
    choices: [
      "It is undefined because the ratio is 0/0, even though B is a subset of A.",
      "It equals 1 because B is a subset of A, with no additional convention.",
      "It equals 0 because P(B)=0.",
      "It equals P(A)=3/4 because every singleton is automatically independent evidence.",
    ],
    expected: [
      "It is undefined because the ratio is 0/0, even though B is a subset of A.",
      "It equals 1 because B is a subset of A, with no additional convention.",
      "It equals 0 because P(B)=0.",
      "It equals P(A)=3/4 because every singleton is automatically independent evidence.",
    ][0],
    rationale:
      "The conditioning singleton and its intersection with A have zero continuous-uniform mass. The elementary conditional ratio is 0/0 and does not define a value, regardless of containment or product independence.",
  },
  {
    id: "bayes-theorem-and-odds-07--alt-01",
    prompt:
      "Under H, evidence events have probabilities $P(E_1\\mid H)=4/5$, $P(E_2\\mid H)=1/2$ and joint probability 2/5. Under $H^c$, the respective probabilities are 2/5, 1/4 and joint probability 1/5. What is the likelihood ratio for observing both events, in favor of H?",
    choices: ["$4$", "$1$", "$2$", "$8$"],
    expected: ["$2$", "$4$", "$1$", "$8$"][jointLikelihoodChoiceIndex()],
    rationale:
      "The ratio of the two positive joint likelihoods is 2. Only the numerator factors into the supplied marginals; the alternative joint differs from their product, so multiplying the individual ratios gives the wrong answer 4.",
  },
  {
    id: "independence-and-conditional-independence-03--alt-01",
    prompt:
      "Events A and B are disjoint with $P(A)=0$ and $P(B)=3/5$. Which conclusion about independence is correct?",
    choices: [
      "They are dependent because disjoint events are always dependent.",
      "They are independent only if B also has probability zero.",
      "Independence cannot be defined without dividing by P(A).",
      "They are independent because both the joint probability and the product of the marginals are zero.",
    ],
    expected: [
      "They are independent because both the joint probability and the product of the marginals are zero.",
      "They are dependent because disjoint events are always dependent.",
      "They are independent only if B also has probability zero.",
      "Independence cannot be defined without dividing by P(A).",
    ][nullIndependentIndex()],
    rationale:
      "Disjointness gives zero joint mass and a null marginal makes the product zero. Independence follows from the product criterion, while ratio conditioning on the null event remains undefined.",
  },
  {
    id: "independence-and-conditional-independence-06--alt-01",
    prompt:
      "Choose uniformly from the bit strings 000, 011, 101 and 110. Let A, B and C be the events that the first, second and third bit respectively equals 1. Which independence claim is correct?",
    choices: [
      "They are mutually independent.",
      "They are pairwise independent but not mutually independent.",
      "No pair is independent.",
      "Exactly one of the three pairs is independent.",
    ],
    expected: [
      "They are pairwise independent but not mutually independent.",
      "They are mutually independent.",
      "No pair is independent.",
      "Exactly one of the three pairs is independent.",
    ][parityClassificationIndex()],
    rationale:
      "Exact enumeration gives marginal masses 1/2 and all three pairwise joint masses 1/4. The triple intersection is absent, so its mass 0 differs from 1/8 and mutual independence fails.",
  },
];
