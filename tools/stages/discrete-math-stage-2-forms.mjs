/**
 * Independent exact models for the reviewed discrete-math stage-two forms.
 * No bank, key, grader, filesystem or application imports. Prompt/option bindings
 * below are complete literals. Counts use BigInt enumeration; matrix entries
 * are exact Boolean membership/reachability indicators, never rounded values.
 */
function check(condition, message) {
  if (!condition) throw new Error(message);
}
const count = (items) => Number(items.reduce((n) => n + 1n, 0n));
const range = (n) => Array.from({ length: n }, (_, i) => i + 1);
function powerset(items) {
  return Array.from({ length: 2 ** items.length }, (_, mask) =>
    items.filter((_, i) => mask & (1 << i)),
  );
}
const product = (left, right) => left.flatMap((a) => right.map((b) => [a, b]));
function membershipAfterRemoval() {
  const labels = ["p", "q", "r", "s", "t", "u"];
  const A = new Set(["q", "r", "t", "u"]);
  const B = new Set(["p", "q", "t"]);
  const union = new Set([...A, ...B]);
  return labels.map((label) => Number(union.has(label) && !B.has(label)));
}
function overlapFromOccurrenceExcess() {
  // A concrete list realizes the two given cardinalities. For any such list,
  // each intersection element has multiplicity two and every other one has one.
  const entries = [...range(19), ...range(12)];
  const frequencies = new Map();
  for (const label of entries)
    frequencies.set(label, (frequencies.get(label) ?? 0n) + 1n);
  check(
    entries.length === 31 && frequencies.size === 19,
    "Occurrence premises",
  );
  return count([...frequencies.values()].filter((value) => value === 2n));
}
function complementedTruthMatrix() {
  return [
    [1, 1],
    [0, 0],
    [1, 0],
    [0, 1],
  ].map(([a, b]) => [Number(!(a || b)), Number(Boolean(a) === Boolean(b))]);
}
function nestedEmptyCardinalities() {
  const empty = [],
    singletonOfEmpty = [empty];
  return [
    count(product(powerset(empty), powerset(singletonOfEmpty))),
    count(powerset(product(empty, singletonOfEmpty))),
    count(product(empty, powerset(powerset(empty)))),
  ];
}
function recoverFactorCardinality() {
  const possible = range(13)
    .map((x) => x - 1)
    .filter((size) => 2n ** (2n * BigInt(size)) === 4096n);
  check(possible.length === 1, "Unique nonnegative factor cardinality");
  return possible[0];
}
function constrainedPairSets() {
  const pairs = product(["a", "b", "c"], [0, 1, 2]);
  let total = 0n;
  for (const relation of powerset(pairs)) {
    const has = (a, b) => relation.some(([x, y]) => x === a && y === b);
    if (has("a", 0) && !relation.some(([x]) => x === "b") && !has("c", 2))
      total++;
  }
  return Number(total);
}
function compositeFibers() {
  const f = ["a", "b", "a", "c", "d", "c"];
  const q = new Map([
    ["a", "u"],
    ["b", "v"],
    ["c", "u"],
    ["d", "v"],
  ]);
  const h = f.map((x) => q.get(x));
  const codomain = ["u", "v", "w"];
  const sizes = codomain.map((y) => count(h.filter((x) => x === y)));
  return [
    count(sizes.filter((n) => n > 0)),
    count(sizes.filter((n) => n === 0)),
    Math.max(...sizes),
  ];
}
function injectiveExtensions() {
  let total = 0n;
  for (const [r, s] of product(range(6), range(6))) {
    if (new Set([2, 5, r, s]).size === 4) total++;
  }
  return Number(total);
}
function fiberSaturationOutsideSubset() {
  const outputs = [0, 1, 0, 2, 1],
    S = new Set([1, 2]);
  const image = new Set([...S].map((x) => outputs[x - 1]));
  return range(outputs.length).filter(
    (x) => image.has(outputs[x - 1]) && !S.has(x),
  );
}
function equivalencePairsAfterMissingBlock() {
  const ground = range(10),
    knownSizes = [2, 3];
  const assigned = knownSizes.reduce((n, size) => n + size, 0);
  const block = (x) => (x <= knownSizes[0] ? 0 : x <= assigned ? 1 : 2);
  check(
    count(ground.filter((x) => block(x) === 2)) === 10 - assigned,
    "Missing block exists",
  );
  return count(
    product(ground, ground).filter(([x, y]) => block(x) === block(y)),
  );
}
function binaryWeightQuotient() {
  const words = product(product([0, 1], [0, 1]), [0, 1]).map(([[a, b], c]) => [
    a,
    b,
    c,
  ]);
  const weight = (word) => word.reduce((n, x) => n + x, 0);
  return [
    count(words.filter((word) => weight(word) === weight([1, 0, 1]))),
    new Set(words.map(weight)).size,
  ];
}
function inducedDivisorCovers() {
  const P = [1, 4, 6, 12];
  const strict = (a, b) => a !== b && b % a === 0;
  return count(
    product(P, P).filter(
      ([a, b]) => strict(a, b) && !P.some((c) => strict(a, c) && strict(c, b)),
    ),
  );
}
function mixedProductOrder() {
  const points = [
    [0, 0],
    [1, 0],
    [0, 1],
    [1, 1],
  ];
  return points.map((x) =>
    points.map((y) => Number(x[0] <= y[0] && x[1] >= y[1])),
  );
}
function reachable(n, edges) {
  return range(n).map((source) => {
    const seen = new Set(),
      queue = edges.filter(([a]) => a === source).map(([, b]) => b);
    while (queue.length) {
      const next = queue.shift();
      if (seen.has(next)) continue;
      seen.add(next);
      for (const [a, b] of edges) if (a === next && !seen.has(b)) queue.push(b);
    }
    return range(n).map((target) => Number(seen.has(target)));
  });
}
function cycleClosureMatrix() {
  return reachable(3, [
    [1, 2],
    [2, 1],
    [2, 3],
  ]);
}
function positiveVersusReflexive() {
  const positive = reachable(4, [
    [1, 2],
    [2, 1],
    [2, 3],
  ]);
  const reflexive = positive.map((row, i) =>
    row.map((value, j) => Number(value || i === j)),
  );
  return [
    count(positive.flat().filter(Boolean)),
    count(reflexive.flat().filter(Boolean)),
  ];
}
function updatedReductionCounts() {
  const edges = [
    [1, 2],
    [1, 3],
    [2, 4],
    [3, 4],
    [2, 3],
  ];
  const target = JSON.stringify(reachable(4, edges));
  const preserving = powerset(edges).filter(
    (subset) => JSON.stringify(reachable(4, subset)) === target,
  );
  const minimum = Math.min(...preserving.map((subset) => subset.length));
  const minimizers = preserving.filter((subset) => subset.length === minimum);
  check(minimizers.length === 1, "Unique minimum subgraph for this DAG");
  check(
    JSON.stringify(minimizers[0]) ===
      JSON.stringify([
        [1, 2],
        [3, 4],
        [2, 3],
      ]),
    "Expected actual retained chain",
  );
  return [minimum, edges.length - minimum];
}

// Full literal bindings. Numerical functions do not access the bank or its keys.
export const numericModels = [
  {
    id: "set-operations-and-identities-01--alt-01",
    prompt:
      "In the order $p,q,r,s,t,u$, the membership vectors are $1_A=[0,1,1,0,1,1]$ and $1_B=[1,1,0,0,1,0]$. Return the membership vector of $(A\\cup B)\\setminus B$ in the same order.",
    expected: membershipAfterRemoval(),
  },
  {
    id: "set-operations-and-identities-02--alt-01",
    prompt:
      "For finite sets A and B, a list contains every element of A once followed by every element of B once. The list has $31$ entries; deleting repeated occurrences leaves $19$ distinct elements. How many elements belong to both A and B?",
    expected: overlapFromOccurrenceExcess(),
  },
  {
    id: "set-operations-and-identities-06--alt-01",
    prompt:
      "Rows are ordered by $(1_A(x),1_B(x))=(1,1),(0,0),(1,0),(0,1)$. Return the $4\\times2$ matrix whose columns are $1_{(A\\cup B)^c}(x)$ and $1_{(A\\triangle B)^c}(x)$, using one fixed universe.",
    expected: complementedTruthMatrix(),
  },
  {
    id: "cartesian-products-and-power-sets-02--alt-01",
    prompt:
      "Return $[|\\mathcal P(\\varnothing)\\times\\mathcal P(\\{\\varnothing\\})|,|\\mathcal P(\\varnothing\\times\\{\\varnothing\\})|,|\\varnothing\\times\\mathcal P(\\mathcal P(\\varnothing))|]$. The operations are nested exactly as parenthesized.",
    expected: nestedEmptyCardinalities(),
  },
  {
    id: "cartesian-products-and-power-sets-04--alt-01",
    prompt:
      "Finite sets A and B satisfy $|A|=2$ and $|\\mathcal P(A\\times B)|=4096$. What is $|B|$?",
    expected: recoverFactorCardinality(),
  },
  {
    id: "cartesian-products-and-power-sets-07--alt-01",
    prompt:
      "Let $A=\\{a,b,c\\}$ and $B=\\{0,1,2\\}$. Count arbitrary binary relations $R\\subseteq A\\times B$ that contain $(a,0)$, contain no pair with first coordinate b, and do not contain $(c,2)$. R is not required to be a function.",
    expected: constrainedPairSets(),
  },
  {
    id: "injective-surjective-and-bijective-maps-01--alt-01",
    prompt:
      "A function f on $A=\\{1,2,3,4,5,6\\}$ has output list $[a,b,a,c,d,c]$. Define $q:\\{a,b,c,d\\}\\to B=\\{u,v,w\\}$ by $q(a)=q(c)=u$ and $q(b)=q(d)=v$. For $h=q\\circ f$, return $[|h(A)|,|B\\setminus h(A)|,\\max_{y\\in B}|h^{-1}(\\{y\\})|]$.",
    expected: compositeFibers(),
  },
  {
    id: "injective-surjective-and-bijective-maps-04--alt-01",
    prompt:
      "How many injective functions $f:\\{p,q,r,s\\}\\to\\{1,2,3,4,5,6\\}$ extend the fixed assignments $f(p)=2$ and $f(q)=5$?",
    expected: injectiveExtensions(),
  },
  {
    id: "injective-surjective-and-bijective-maps-06--alt-01",
    prompt:
      "Let $f:\\{1,2,3,4,5\\}\\to\\{0,1,2\\}$ have output list $[0,1,0,2,1]$, and let $S=\\{1,2\\}$. Return the elements of $f^{-1}(f(S))\\setminus S$ as a vector in increasing order.",
    expected: fiberSaturationOutsideSubset(),
  },
  {
    id: "equivalence-relations-and-partitions-01--alt-01",
    prompt:
      "An equivalence relation on a ten-element set has exactly three equivalence classes. Two classes have sizes 2 and 3. How many ordered pairs belong to the relation?",
    expected: equivalencePairsAfterMissingBlock(),
  },
  {
    id: "equivalence-relations-and-partitions-04--alt-01",
    prompt:
      "On $A=\\{0,1\\}^3$, define $xRy$ when x and y have the same number of coordinates equal to 1. Return $[|[(1,0,1)]|,|A/R|]$.",
    expected: binaryWeightQuotient(),
  },
  {
    id: "partial-orders-and-hasse-diagrams-01--alt-01",
    prompt:
      "Retain only $P=\\{1,4,6,12\\}$ from the positive divisors of 12, ordered by divisibility. Recompute cover relations in this retained poset. How many edges does its Hasse diagram have?",
    expected: inducedDivisorCovers(),
  },
  {
    id: "partial-orders-and-hasse-diagrams-06--alt-01",
    prompt:
      "Order $a=(0,0),b=(1,0),c=(0,1),d=(1,1)$ by $x\\preceq y$ iff $x_1\\le y_1$ and $x_2\\ge y_2$: the second coordinate uses the reverse order. Return the $4\\times4$ weak-order matrix in row and column order a,b,c,d.",
    expected: mixedProductOrder(),
  },
  {
    id: "closures-and-transitive-reduction-01--alt-01",
    prompt:
      "On ordered vertices $1,2,3$, let $R=\\{(1,2),(2,1),(2,3)\\}$. Return the $3\\times3$ matrix of the positive-length transitive closure $R^+$, using row-to-column reachability. Zero-length paths are excluded.",
    expected: cycleClosureMatrix(),
  },
  {
    id: "closures-and-transitive-reduction-04--alt-01",
    prompt:
      "On $A=\\{1,2,3,4\\}$ let $R=\\{(1,2),(2,1),(2,3)\\}$. Return $[|R^+|,|R^*|]$, where $R^+$ uses positive-length paths and $R^*$ also permits zero-length paths. Vertex 4 is isolated.",
    expected: positiveVersusReflexive(),
  },
  {
    id: "closures-and-transitive-reduction-05--alt-01",
    prompt:
      "A DAG initially has edges $(1,2),(1,3),(2,4),(3,4)$. Add the edge $(2,3)$, then recompute its transitive reduction. Return $[\\text{edges retained},\\text{edges removed}]$ relative to the five edges after the addition.",
    expected: updatedReductionCounts(),
  },
];

export const choiceModels = [
  {
    id: "set-operations-and-identities-05--alt-01",
    prompt:
      "Let $E=\\{\\varnothing,\\{\\varnothing\\}\\}$. Remove the element $\\varnothing$ from E. Which set is $E\\setminus\\{\\varnothing\\}$?",
    choices: [
      "$\\varnothing$",
      "$\\{\\varnothing\\}$",
      "$\\{\\{\\varnothing\\}\\}$",
      "$\\{\\varnothing,\\{\\varnothing\\}\\}$",
    ],
    expected: "$\\{\\{\\varnothing\\}\\}$",
    rationale:
      "Removing only the empty-set element leaves the distinct singleton-of-empty element. The set of remaining elements therefore has one more outer pair of braces; set difference does not act recursively inside other elements.",
  },
  {
    id: "cartesian-products-and-power-sets-03--alt-01",
    prompt:
      "An encoder swaps coordinates by $T(x,y)=(y,x)$. Which condition on an input pair is necessary and sufficient for $T(x,y)=(x,y)$ under ordinary ordered-pair equality?",
    choices: [
      "$x=y$.",
      "$x\\ne y$.",
      "No input pair is fixed by swapping.",
      "Every input pair is fixed by swapping.",
    ],
    expected: "$x=y$.",
    rationale:
      "Coordinate equality forces y=x and x=y, and this single equality is sufficient for the swapped pair to equal the input. The claim is about ordered coordinates, so general unequal inputs are not fixed.",
  },
  {
    id: "injective-surjective-and-bijective-maps-02--alt-01",
    prompt:
      "Classify $f:\\mathbb Q\\to\\mathbb Q$ defined by $f(x)=3x+1$. The domain and codomain are both the rational numbers.",
    choices: [
      "Neither injective nor surjective.",
      "Injective but not surjective: rational outputs have a residue restriction.",
      "Surjective but not injective.",
      "Bijective: every $y\\in\\mathbb Q$ has the unique preimage $(y-1)/3\\in\\mathbb Q$.",
    ],
    expected:
      "Bijective: every $y\\in\\mathbb Q$ has the unique preimage $(y-1)/3\\in\\mathbb Q$.",
    rationale:
      "Over the rationals the inverse affine expression (y-1)/3 is defined and rational for every rational output. Cancellation proves uniqueness, unlike the integer residue obstruction; hence both properties hold.",
  },
  {
    id: "equivalence-relations-and-partitions-03--alt-01",
    prompt:
      "On the three words $\\{aa,ab,bb\\}$, define $xRy$ when x and y differ in at most one coordinate. Which equivalence-relation axiom fails?",
    choices: [
      "Reflexivity: a word is not related to itself.",
      "Transitivity: aa is related to ab and ab to bb, but aa is not related to bb.",
      "Symmetry: aa is related to ab but ab is not related to aa.",
      "No axiom fails; this is an equivalence relation.",
    ],
    expected:
      "Transitivity: aa is related to ab and ab to bb, but aa is not related to bb.",
    rationale:
      "Distance zero proves reflexivity and reversing coordinates preserves Hamming distance, proving symmetry. The three displayed words give distances one, one and two, which is an explicit transitivity counterexample.",
  },
  {
    id: "equivalence-relations-and-partitions-08--alt-01",
    prompt:
      "Let $[x]$ be the congruence class of an integer x modulo 4. Which displayed rule defines a well-defined function from $\\mathbb Z/4\\mathbb Z$ to the ordinary integers?",
    choices: [
      "$F([x])=\\lfloor x/4\\rfloor$.",
      "$F([x])=x$.",
      "$F([x])=(-1)^x$.",
      "$F([x])=x^2$.",
    ],
    expected: "$F([x])=(-1)^x$.",
    rationale:
      "Congruent integers modulo four have the same parity for all positive and negative representatives, so the parity sign is invariant. Representatives zero and four separately refute each other displayed integer-valued rule.",
  },
  {
    id: "partial-orders-and-hasse-diagrams-03--alt-01",
    prompt:
      "A nonempty finite poset has exactly one minimal element m. Which conclusion must follow? Finiteness and uniqueness are both part of the hypothesis.",
    choices: [
      "m is a least element: m is below every element.",
      "m need not be comparable with the other elements.",
      "m must also be a greatest element.",
      "The poset must consist only of m.",
    ],
    expected: "m is a least element: m is below every element.",
    rationale:
      "In a finite nonempty poset, descent from any x terminates at a minimal element below x. Unique minimality identifies that endpoint with m for every x, proving leastness. A two-element chain refutes the greatest and singleton claims.",
  },
  {
    id: "partial-orders-and-hasse-diagrams-08--alt-01",
    prompt:
      "A poset has exactly four elements a,b,u,v and covers $a\\prec u,a\\prec v,b\\prec u,b\\prec v$, with no further strict comparisons. For $S=\\{a,b\\}$, which description of upper bounds in this ambient poset is correct?",
    choices: [
      "u is the least upper bound of S.",
      "Both u and v are upper bounds of S, but S has no least upper bound.",
      "v is the least upper bound of S.",
      "S has no upper bounds in this poset.",
    ],
    expected:
      "Both u and v are upper bounds of S, but S has no least upper bound.",
    rationale:
      "The only common upper bounds of a and b are u and v. Neither is below the other; thus no member of the upper-bound set is least. Neither lower element can be an upper bound of the other incomparable lower element.",
  },
  {
    id: "closures-and-transitive-reduction-03--alt-01",
    prompt:
      "On $A=\\{1,2,3\\}$ take $R=\\{(1,2),(2,3)\\}$. Compare first taking the symmetric closure and then positive-length transitive closure with performing these operations in reverse order. Which statement is correct? Neither operation explicitly adds zero-length paths.",
    choices: [
      "Both orders of closure give only the six off-diagonal pairs.",
      "Both orders give all nine ordered pairs.",
      "Symmetrizing then closing transitively gives six pairs; the reverse order gives nine.",
      "Symmetrizing then closing transitively gives all nine pairs; closing transitively then symmetrizing gives only six off-diagonal pairs.",
    ],
    expected:
      "Symmetrizing then closing transitively gives all nine pairs; closing transitively then symmetrizing gives only six off-diagonal pairs.",
    rationale:
      "The bidirectional chain has all positive-length reachabilities including cycle diagonals. The one-way transitive chain has only three forward pairs; union with reversed pairs gives six off-diagonal pairs and does not add a diagonal.",
  },
];
