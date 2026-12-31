/**
 * Exact independent models for discrete-mathematics stage three.
 * No bank, stored answer, grader or authoring module is imported.
 * All counting accumulators and combinatorial arithmetic use BigInt; only final
 * safe integers are converted to the numeric public-grading representation.
 */
function integer(value) {
  const result = BigInt(value);
  if (typeof value === "number" && !Number.isSafeInteger(value))
    throw new Error("Unsafe input");
  return result;
}
function result(value) {
  if (
    value > BigInt(Number.MAX_SAFE_INTEGER) ||
    value < BigInt(Number.MIN_SAFE_INTEGER)
  )
    throw new Error("The exact model result cannot be represented safely.");
  return Number(value);
}
const sum = (values) => values.reduce((total, value) => total + value, 0n);
function exactDivision(numerator, denominator) {
  if (denominator <= 0n || numerator % denominator !== 0n)
    throw new Error("Not a uniform integer division");
  return numerator / denominator;
}
function tuples(base, length) {
  if (length === 0) return [[]];
  return tuples(base, length - 1).flatMap((prefix) =>
    Array.from({ length: base }, (_, value) => [...prefix, value]),
  );
}
function subsets(values, size) {
  if (size === 0) return [[]];
  if (size > values.length) return [];
  return values.flatMap((value, index) =>
    subsets(values.slice(index + 1), size - 1).map((tail) => [value, ...tail]),
  );
}
const range = (length, start = 0) =>
  Array.from({ length }, (_, i) => i + start);
function permutations(values) {
  if (!values.length) return [[]];
  return values.flatMap((value, index) =>
    permutations(values.filter((_, i) => i !== index)).map((tail) => [
      value,
      ...tail,
    ]),
  );
}
function count(rows, predicate) {
  let total = 0n;
  for (const row of rows) if (predicate(row)) total++;
  return total;
}
function taggedBranchCount(largestFirst, symbols) {
  let total = integer(symbols);
  for (let a = 0; a <= largestFirst; a++) for (let b = 0; b <= a; b++) total++;
  return result(total);
}
const uniformFiberTargets = (domain, fiber) =>
  result(exactDivision(integer(domain), integer(fiber)));
function binaryParityCount(length, parity) {
  return result(
    count(
      tuples(2, length),
      (row) => row.reduce((total, bit) => total + bit, 0) % 2 === parity,
    ),
  );
}
function binaryRotationStatistics(length, ones) {
  const classes = new Map();
  for (const row of tuples(2, length)) {
    if (row.reduce((a, b) => a + b, 0) !== ones) continue;
    const rotated = new Set(
      range(length).map((offset) =>
        [...row.slice(offset), ...row.slice(0, offset)].join(""),
      ),
    );
    classes.set([...rotated].sort()[0], rotated.size);
  }
  return [
    result(integer(classes.size)),
    result(integer(Math.max(...classes.values()))),
  ];
}
function binaryReversalStatistics(length) {
  let palindromes = 0n;
  const classes = new Set();
  for (const row of tuples(2, length)) {
    const word = row.join(""),
      reversed = [...row].reverse().join("");
    if (word === reversed) palindromes++;
    classes.add([word, reversed].sort()[0]);
  }
  return [result(palindromes), result(integer(classes.size))];
}
function binaryComplementClasses(length) {
  const classes = new Set();
  for (const row of tuples(2, length))
    classes.add([row.join(""), row.map((bit) => 1 - bit).join("")].sort()[0]);
  return result(integer(classes.size));
}
function nonconsecutiveSubsets(population, size) {
  return result(
    count(subsets(range(population, 1), size), (row) =>
      row.every((value, i) => i === 0 || value - row[i - 1] > 1),
    ),
  );
}
function pairedRelativeOrders(size, pairs) {
  return result(
    count(permutations(range(size)), (row) =>
      pairs.every(([a, b]) => row.indexOf(a) < row.indexOf(b)),
    ),
  );
}
function multisetWordsWithoutAdjacent(multiplicities, forbidden) {
  let total = 0n;
  function visit(remaining, previous) {
    if (remaining.every((value) => value === 0)) {
      total++;
      return;
    }
    for (let symbol = 0; symbol < remaining.length; symbol++) {
      if (
        remaining[symbol] === 0 ||
        (symbol === forbidden && previous === forbidden)
      )
        continue;
      const next = [...remaining];
      next[symbol]--;
      visit(next, symbol);
    }
  }
  visit([...multiplicities], -1);
  return result(total);
}
function twoBlockPartitions(size, firstSize) {
  const labels = range(size),
    classes = new Set();
  for (const first of subsets(labels, firstSize)) {
    const set = new Set(first),
      second = labels.filter((value) => !set.has(value));
    classes.add([first.join(","), second.join(",")].sort().join("|"));
  }
  return result(integer(classes.size));
}
function weightedBinaryCoefficient(power, xExponent, xWeight, yWeight) {
  let total = 0n;
  for (const row of tuples(2, power)) {
    if (row.reduce((a, b) => a + b, 0) !== xExponent) continue;
    total += row.reduce(
      (weight, isX) => weight * integer(isX ? xWeight : yWeight),
      1n,
    );
  }
  return result(total);
}
function inversionCounts(size, targets) {
  const counts = new Map(targets.map((value) => [value, 0n]));
  for (const row of permutations(range(size))) {
    let inversions = 0;
    for (let i = 0; i < size; i++)
      for (let j = i + 1; j < size; j++) if (row[i] > row[j]) inversions++;
    if (counts.has(inversions))
      counts.set(inversions, counts.get(inversions) + 1n);
  }
  return targets.map((target) => result(counts.get(target)));
}
function parityPositionDerangements(size) {
  return result(
    count(permutations(range(size, 1)), (row) =>
      row.every(
        (value, i) => (i + 1) % 2 !== 0 || (value % 2 === 0 && value !== i + 1),
      ),
    ),
  );
}
function compositionRows(total, caps) {
  const rows = [];
  function visit(rest, index, prefix) {
    if (index === caps.length) {
      if (rest === 0) rows.push(prefix);
      return;
    }
    for (let value = 0; value <= Math.min(caps[index], rest); value++)
      visit(rest - value, index + 1, [...prefix, value]);
  }
  visit(total, 0, []);
  return rows;
}
const boundedCompositionCount = (total, caps) =>
  result(count(compositionRows(total, caps), () => true));
function positiveSupportCompositions(total, coordinates, active) {
  return result(
    count(
      compositionRows(total, Array(coordinates).fill(total)),
      (row) => row.filter((value) => value > 0).length === active,
    ),
  );
}
function parityCompositionCount(total) {
  return result(
    count(
      compositionRows(total, Array(3).fill(total)),
      (row) => row[0] % 2 === 0 && row[1] % 2 === 1,
    ),
  );
}
function weightedCompositionCount(total, weights) {
  let counted = 0n;
  function visit(rest, index) {
    if (index === weights.length) {
      if (rest === 0) counted++;
      return;
    }
    for (let quantity = 0; quantity * weights[index] <= rest; quantity++)
      visit(rest - quantity * weights[index], index + 1);
  }
  visit(total, 0);
  return result(counted);
}
const boundedCompositionInequality = (total, caps) =>
  boundedCompositionCount(total, [...caps, total]);
function increasingSequencesWithEndpoints(length, largest) {
  let counted = 0n;
  function visit(prefix) {
    if (prefix.length === length) {
      if (prefix[0] === 0 && prefix.at(-1) === largest) counted++;
      return;
    }
    for (let next = prefix.at(-1) ?? 0; next <= largest; next++)
      visit([...prefix, next]);
  }
  visit([]);
  return result(counted);
}
function threeSetRegions(singles, pairs, triple) {
  const [a, b, c] = singles.map(integer),
    [ab, ac, bc] = pairs.map(integer),
    abc = integer(triple);
  const regions = new Map([
    [7, abc],
    [3, ab - abc],
    [5, ac - abc],
    [6, bc - abc],
    [1, a - ab - ac + abc],
    [2, b - ab - bc + abc],
    [4, c - ac - bc + abc],
  ]);
  if ([...regions.values()].some((value) => value < 0n))
    throw new Error("Impossible intersection data");
  return regions;
}
const threeSetUnion = (singles, pairs, triple) =>
  result(sum([...threeSetRegions(singles, pairs, triple).values()]));
const exactlyTwoFromIntersections = (pairs, triple) =>
  result(sum(pairs.map((value) => integer(value) - integer(triple))));
function partialDerangements(size, restricted) {
  return result(
    count(permutations(range(size)), (row) =>
      restricted.every((position) => row[position] !== position),
    ),
  );
}
function ontoWithFirstAvoided(domain, codomain, forbidden) {
  return result(
    count(
      tuples(codomain, domain),
      (row) => new Set(row).size === codomain && row[0] !== forbidden,
    ),
  );
}
function binaryWordsWithBothRuns(length) {
  return result(
    count(
      tuples(2, length),
      (row) => row.join("").includes("00") && row.join("").includes("11"),
    ),
  );
}
function threeSetMembershipLevels(universe, singles, pairs, triple) {
  const regions = threeSetRegions(singles, pairs, triple),
    levels = [0n, 0n, 0n, 0n];
  for (const [mask, total] of regions)
    levels[mask.toString(2).replaceAll("0", "").length] += total;
  levels[0] = integer(universe) - sum(levels);
  if (levels[0] < 0n) throw new Error("Universe smaller than union");
  return levels.map(result);
}
function forbiddenBoardPermutations(size, forbiddenCells) {
  return result(
    count(permutations(range(size)), (row) =>
      forbiddenCells.every(([position, label]) => row[position] !== label),
    ),
  );
}
const edgesFromDegreeIncidences = (degrees) =>
  result(exactDivision(sum(degrees.map(integer)), 2n));
const studentsFromIncidences = (clubs, members, perStudent) =>
  result(exactDivision(integer(clubs) * integer(members), integer(perStudent)));
function markedSubsetCount(size) {
  let total = 0n;
  for (const membership of tuples(2, size))
    for (const bit of membership) if (bit) total++;
  return result(total);
}
function comparableSubsetPairs(size) {
  const choices = tuples(2, size);
  let total = 0n;
  for (const left of choices)
    for (const right of choices)
      if (left.every((bit, i) => bit <= right[i])) total++;
  return result(total);
}
function centeredNeighborPairs(leftSize, rightSize) {
  let total = 0n;
  const left = range(leftSize),
    right = range(rightSize, leftSize);
  for (const center of [...left, ...right]) {
    const neighbors = center < leftSize ? right : left;
    for (const pair of subsets(neighbors, 2)) if (pair[0] !== pair[1]) total++;
  }
  return result(total);
}
function subsetIntersectionWeight(size, subsetSize, marked) {
  const fixed = new Set(marked);
  let total = 0n;
  for (const subset of subsets(range(size), subsetSize))
    for (const value of subset) if (fixed.has(value)) total++;
  return result(total);
}
function pairBalancedTripleParameters() {
  // Construct one genuine admissible family independently: the seven nonzero
  // three-bit labels and the triples whose coordinatewise xor is zero.
  const labels = range(7, 1),
    blocks = subsets(labels, 3).filter(([a, b, c]) => (a ^ b ^ c) === 0);
  for (const pair of subsets(labels, 2)) {
    if (
      blocks.filter((block) => pair.every((value) => block.includes(value)))
        .length !== 1
    )
      throw new Error("The independent incidence construction is invalid");
  }
  return [
    result(integer(blocks.length)),
    result(count(blocks, (block) => block.includes(1))),
  ];
}
const capacityForcingThreshold = (capacities) =>
  result(sum(capacities.map(integer)) + 1n);
function closePairForcingThreshold(population, distance) {
  let largestAvoiding = 0;
  for (const bits of tuples(2, population)) {
    const chosen = range(population).filter((value) => bits[value]);
    const avoids = subsets(chosen, 2).every(([a, b]) => b - a > distance);
    if (avoids) largestAvoiding = Math.max(largestAvoiding, chosen.length);
  }
  return result(integer(largestAvoiding) + 1n);
}
function allocationGuarantees(total, boxes) {
  // Finite dynamic programs independently minimize maximum occupancy and
  // repeated-pair cost over every possible nonnegative integer load vector.
  let maxCosts = Array(total + 1).fill(null),
    pairCosts = Array(total + 1).fill(null);
  maxCosts[0] = 0n;
  pairCosts[0] = 0n;
  for (let box = 0; box < boxes; box++) {
    const nextMax = Array(total + 1).fill(null),
      nextPair = Array(total + 1).fill(null);
    for (let used = 0; used <= total; used++) {
      if (maxCosts[used] === null) continue;
      for (let load = 0; used + load <= total; load++) {
        const target = used + load,
          l = integer(load);
        const proposedMax = maxCosts[used] > l ? maxCosts[used] : l;
        const proposedPair = pairCosts[used] + (l * (l - 1n)) / 2n;
        if (nextMax[target] === null || proposedMax < nextMax[target])
          nextMax[target] = proposedMax;
        if (nextPair[target] === null || proposedPair < nextPair[target])
          nextPair[target] = proposedPair;
      }
    }
    maxCosts = nextMax;
    pairCosts = nextPair;
  }
  return [result(maxCosts[total]), result(pairCosts[total])];
}
function cycleColoringMonochromaticTriangles(size) {
  const red = (a, b) => Math.abs(a - b) === 1 || Math.abs(a - b) === size - 1;
  return result(
    count(
      subsets(range(size), 3),
      ([a, b, c]) => red(a, b) === red(a, c) && red(a, b) === red(b, c),
    ),
  );
}
function minimumAdjacentPairs(size, selected) {
  let best = null;
  for (const choice of subsets(range(size, 1), selected)) {
    const candidate = count(subsets(choice, 2), ([a, b]) => b - a === 1);
    if (best === null || candidate < best) best = candidate;
  }
  return result(best);
}
function fixedDifferenceForcingThreshold(size, difference) {
  let largestAvoiding = 0;
  for (const bits of tuples(2, size)) {
    const chosen = range(size, 1).filter((value) => bits[value - 1]);
    if (subsets(chosen, 2).every(([a, b]) => b - a !== difference))
      largestAvoiding = Math.max(largestAvoiding, chosen.length);
  }
  return result(integer(largestAvoiding) + 1n);
}

export const numericModels = [
  {
    id: "sum-product-division-and-bijection-principles-01",
    prompt:
      "A specification is either a tagged pair (a,b), with a in {0,1,2} and integer $0\\le b\\le a$, or a tagged symbol L or R. The two kinds remain distinct. How many specifications are there?",
    expected: taggedBranchCount(2, 2),
  },
  {
    id: "sum-product-division-and-bijection-principles-02",
    prompt:
      "A surjection from a 42-element set onto a finite set B has exactly six preimages for every element of B. Find $|B|$.",
    expected: uniformFiberTargets(42, 6),
  },
  {
    id: "sum-product-division-and-bijection-principles-03",
    prompt: "How many length-six binary strings have an even number of ones?",
    expected: binaryParityCount(6, 0),
  },
  {
    id: "sum-product-division-and-bijection-principles-04",
    prompt:
      "Consider binary words of length four with exactly two ones, identified up to cyclic rotation; reflections are not additionally identified. Enter [number of rotation classes, largest class size].",
    expected: binaryRotationStatistics(4, 2),
  },
  {
    id: "sum-product-division-and-bijection-principles-06",
    prompt:
      "All length-five binary words are identified up to reversal only. Enter [number of palindromic words, number of reversal classes].",
    expected: binaryReversalStatistics(5),
  },
  {
    id: "sum-product-division-and-bijection-principles-09",
    prompt:
      "Functions from {1,2,3} to {0,1} are identified when one is obtained from the other by interchanging the output labels 0 and 1 everywhere. How many equivalence classes are there?",
    expected: binaryComplementClasses(3),
  },
  {
    id: "permutations-combinations-and-multinomials-01",
    prompt:
      "How many three-element subsets of {1,2,3,4,5,6,7,8} contain no consecutive integers?",
    expected: nonconsecutiveSubsets(8, 3),
  },
  {
    id: "permutations-combinations-and-multinomials-02",
    prompt:
      "How many permutations of the six distinct labels A,B,C,D,E,F place A before B and C before D?",
    expected: pairedRelativeOrders(6, [
      [0, 1],
      [2, 3],
    ]),
  },
  {
    id: "permutations-combinations-and-multinomials-03",
    prompt:
      "How many distinct words contain exactly two A's, two B's and two C's, with no adjacent A's?",
    expected: multisetWordsWithoutAdjacent([2, 2, 2], 0),
  },
  {
    id: "permutations-combinations-and-multinomials-04",
    prompt:
      "Eight distinct labels are partitioned into two unlabeled blocks. Enter [number of partitions with block sizes 3 and 5, number with block sizes 4 and 4].",
    expected: [twoBlockPartitions(8, 3), twoBlockPartitions(8, 4)],
  },
  {
    id: "permutations-combinations-and-multinomials-05",
    prompt: "Find the coefficient of $x^2y^3$ in $(2x-y)^5$.",
    expected: weightedBinaryCoefficient(5, 2, 2, -1),
  },
  {
    id: "permutations-combinations-and-multinomials-07",
    prompt:
      "Among permutations of {1,2,3,4}, an inversion is a pair of positions i<j whose entries satisfy $p_i>p_j$. Enter the numbers of permutations with respectively 0, 1 and 2 inversions.",
    expected: inversionCounts(4, [0, 1, 2]),
  },
  {
    id: "permutations-combinations-and-multinomials-09",
    prompt:
      "Permute {1,2,3,4,5,6} into positions 1 through 6. Every even label must occupy an even position, and no even label may occupy its matching position. How many permutations satisfy both requirements?",
    expected: parityPositionDerangements(6),
  },
  {
    id: "stars-and-bars-01",
    prompt:
      "How many integer triples satisfy $x_1+x_2+x_3=5$ and $0\\le x_i\\le3$ for all three coordinates?",
    expected: boundedCompositionCount(5, [3, 3, 3]),
  },
  {
    id: "stars-and-bars-02",
    prompt:
      "Six identical units are allocated among four labeled positions. Enter [number of allocations with exactly two positive coordinates, number with exactly three positive coordinates].",
    expected: [
      positiveSupportCompositions(6, 4, 2),
      positiveSupportCompositions(6, 4, 3),
    ],
  },
  {
    id: "stars-and-bars-03",
    prompt:
      "Count integer solutions of $x_1+x_2+x_3=9$ with $x_1\\ge0$ even, $x_2\\ge1$ odd, and $x_3\\ge0$.",
    expected: parityCompositionCount(9),
  },
  {
    id: "stars-and-bars-04",
    prompt: "How many nonnegative integer triples satisfy $a+2b+3c=10$?",
    expected: weightedCompositionCount(10, [1, 2, 3]),
  },
  {
    id: "stars-and-bars-06",
    prompt:
      "Count nonnegative integer quadruples with $x_1+x_2+x_3+x_4\\le6$, $x_1\\le1$ and $x_2\\le2$.",
    expected: boundedCompositionInequality(6, [1, 2, 6, 6]),
  },
  {
    id: "stars-and-bars-07",
    prompt:
      "How many weakly increasing length-four integer sequences have entries from {0,1,2,3,4} and contain both 0 and 4?",
    expected: increasingSequencesWithEndpoints(4, 4),
  },
  {
    id: "stars-and-bars-09",
    prompt:
      "Count nonnegative integer quadruples satisfying $x_1+x_2+x_3+x_4=5$ with upper bounds $[2,3,4,1]$ respectively.",
    expected: boundedCompositionCount(5, [2, 3, 4, 1]),
  },
  {
    id: "inclusion-exclusion-01",
    prompt:
      "Sets A, B and C have sizes [12,10,9]. Their pair intersections AB, AC and BC have sizes [4,3,2], and the triple intersection has size 1. Find the size of their union.",
    expected: threeSetUnion([12, 10, 9], [4, 3, 2], 1),
  },
  {
    id: "inclusion-exclusion-02",
    prompt:
      "For three finite sets, the pair intersections AB, AC and BC have sizes [5,4,3], and the triple intersection has size 2. How many objects belong to exactly two of the sets?",
    expected: exactlyTwoFromIntersections([5, 4, 3], 2),
  },
  {
    id: "inclusion-exclusion-03",
    prompt:
      "Permute {1,2,3,4,5} into positions 1 through 5. Labels 1, 2 and 3 must avoid their own matching positions; labels 4 and 5 have no such restriction. How many permutations are allowed?",
    expected: partialDerangements(5, [0, 1, 2]),
  },
  {
    id: "inclusion-exclusion-04",
    prompt:
      "Count functions $f:\\{1,2,3,4\\}\\to\\{1,2,3\\}$ that are onto and also satisfy $f(1)\\ne1$.",
    expected: ontoWithFirstAvoided(4, 3, 0),
  },
  {
    id: "inclusion-exclusion-06",
    prompt:
      "How many length-six binary words contain at least one occurrence of 00 and at least one occurrence of 11? Occurrences may overlap.",
    expected: binaryWordsWithBothRuns(6),
  },
  {
    id: "inclusion-exclusion-07",
    prompt:
      "A 20-object universe has sets of sizes [10,9,8], pair-intersection sizes AB=5, AC=4, BC=3, and triple-intersection size 2. Enter the counts belonging to exactly [0,1,2,3] sets, in that order.",
    expected: threeSetMembershipLevels(20, [10, 9, 8], [5, 4, 3], 2),
  },
  {
    id: "inclusion-exclusion-09",
    prompt:
      "Permute labels {1,2,3,4} into four ordered positions. Neither label 1 nor label 2 may occupy position 1 or position 2. How many permutations are allowed?",
    expected: forbiddenBoardPermutations(4, [
      [0, 0],
      [0, 1],
      [1, 0],
      [1, 1],
    ]),
  },
  {
    id: "double-counting-01",
    prompt:
      "A finite undirected simple graph has vertex degrees [3,3,2,2,2,2]. How many edges does it have?",
    expected: edgesFromDegreeIncidences([3, 3, 2, 2, 2, 2]),
  },
  {
    id: "double-counting-02",
    prompt:
      "A collection has twelve clubs of four members each, and every student in the collection belongs to exactly three clubs. How many students are in the collection?",
    expected: studentsFromIncidences(12, 4, 3),
  },
  {
    id: "double-counting-03",
    prompt:
      "For a seven-element labeled set E, count pairs (S,x) in which S is any subset of E and x is a distinguished element of S.",
    expected: markedSubsetCount(7),
  },
  {
    id: "double-counting-04",
    prompt:
      "For a five-element labeled set, how many ordered pairs of subsets (S,T) satisfy $S\\subseteq T$?",
    expected: comparableSubsetPairs(5),
  },
  {
    id: "double-counting-06",
    prompt:
      "In the complete bipartite graph with parts of sizes two and three, count objects $(v,\\{a,b\\})$ where a and b are two distinct neighbors of v and their pair is unordered.",
    expected: centeredNeighborPairs(2, 3),
  },
  {
    id: "double-counting-07",
    prompt:
      "Let E have eight labels and let A be a fixed three-element subset. Compute the sum of $|S\\cap A|$ over all four-element subsets S of E.",
    expected: subsetIntersectionWeight(8, 4, [0, 1, 2]),
  },
  {
    id: "double-counting-09",
    prompt:
      "A family of three-element subsets of seven labels is given in which every unordered pair of labels lies in exactly one block. Enter [number of blocks, number of blocks containing a fixed label].",
    expected: pairBalancedTripleParameters(),
  },
  {
    id: "pigeonhole-and-ramsey-style-arguments-01",
    prompt:
      "Four categories may hold at most [2,4,1,3] objects respectively without a violation. Arbitrary category placements are allowed. What is the least number of objects that guarantees a category exceeds its own limit?",
    expected: capacityForcingThreshold([2, 4, 1, 3]),
  },
  {
    id: "pigeonhole-and-ramsey-style-arguments-02",
    prompt:
      "What is the least number of distinct integers selected from {0,1,...,8} that guarantees two selected values differ by at most two?",
    expected: closePairForcingThreshold(9, 2),
  },
  {
    id: "pigeonhole-and-ramsey-style-arguments-03",
    prompt:
      "Seventeen specimens are classified by three binary features, with all eight feature types allowed. Enter [the largest L such that some type must contain at least L specimens, the minimum possible number of unordered same-type specimen pairs].",
    expected: allocationGuarantees(17, 8),
  },
  {
    id: "pigeonhole-and-ramsey-style-arguments-05",
    prompt:
      "On vertices {0,1,2,3,4}, color an edge red when its endpoints are consecutive modulo five, including {4,0}; color every other edge blue. How many vertex triples form a monochromatic triangle?",
    expected: cycleColoringMonochromaticTriangles(5),
  },
  {
    id: "pigeonhole-and-ramsey-style-arguments-07",
    prompt:
      "Six distinct integers are selected from {1,2,...,8}. What is the minimum possible number of selected unordered pairs differing by exactly one?",
    expected: minimumAdjacentPairs(8, 6),
  },
  {
    id: "pigeonhole-and-ramsey-style-arguments-09",
    prompt:
      "What is the least number of distinct integers selected from {1,2,...,12} that guarantees a pair differing by exactly four?",
    expected: fixedDifferenceForcingThreshold(12, 4),
  },
];

/** Literal bindings record human review; they are not a numerical proof oracle. */
export const editorialModels = [
  {
    id: "sum-product-division-and-bijection-principles-05",
    kind: "choice",
    prompt:
      "A finite group of m transformations acts on a finite representation set A. Which condition justifies counting equivalence classes by $|A|/m$?",
    expected:
      "Every representation has exactly m distinct transforms; equivalently, the action is free.",
    choices: [
      "The group has m elements, even if some transformations fix a representation.",
      "Every orbit has size at most m, which is enough to divide by m.",
      "Every representation has exactly m distinct transforms; equivalently, the action is free.",
      "At least one representation has m distinct transforms, regardless of the other orbits.",
    ],
    solution:
      "Division by m requires every equivalence class to contain exactly m representations. A free action supplies that uniform orbit size. The group order alone provides only an upper bound on orbit sizes, not equality for every object.",
  },
  {
    id: "sum-product-division-and-bijection-principles-07",
    kind: "proof",
    prompt:
      "A surjection $f:A\\to B$ between finite sets has exactly m preimages of each target, where $m\\ge1$. Order a proof that $|A|=m|B|$.",
    expected: [2, 4, 1, 3],
    choices: [
      "The sum rule gives $|A|=\\sum_{b\\in B}|F_b|$.",
      "For each $b\\in B$, let $F_b=\\{a\\in A:f(a)=b\\}$ be its fiber.",
      "Each fiber has size m, giving $|A|=\\sum_{b\\in B}m=m|B|$.",
      "Every element of A lies in exactly one fiber, so the fibers form a disjoint partition of A.",
    ],
    solution:
      "Define the fibers, establish that they partition the domain, apply the sum rule, and substitute their common size. Uniformity is the reason that one division factor is valid.",
    dependencies: [
      [2, 4],
      [4, 1],
      [1, 3],
    ],
    rationales: {
      2: "The fiber definition records all representations belonging to one target.",
      4: "A function assigns exactly one target to each domain element, which gives coverage and disjointness.",
      1: "A finite disjoint partition can be counted by adding the sizes of all its parts.",
      3: "The uniform-fiber hypothesis makes every summand equal to the same specified integer.",
    },
  },
  {
    id: "sum-product-division-and-bijection-principles-08",
    kind: "choice",
    prompt:
      "A proposed counting correspondence has maps $f:A\\to B$ and $g:B\\to A$. Which verification establishes that they are mutually inverse bijections?",
    expected:
      "Check $g(f(a))=a$ for every a in A and $f(g(b))=b$ for every b in B.",
    choices: [
      "Check $g(f(a))=a$ for every a in A and $f(g(b))=b$ for every b in B.",
      "Check only that f sends at least one object of A to an object of B.",
      "Check $g(f(a))=a$ only; this alone also guarantees that f is onto B.",
      "Check that A and B have convenient descriptions, without checking either composition.",
    ],
    solution:
      "The first composition supplies a left inverse for f and hence injectivity. The second supplies a right inverse and hence surjectivity. Both checks certify the claimed correspondence rather than leaving unused targets or merged objects.",
  },
  {
    id: "sum-product-division-and-bijection-principles-10",
    kind: "proof",
    prompt:
      "Let E be an n-element finite set and $0\\le k\\le n$. Order a bijection proof that the number of k-element subsets equals the number of $(n-k)$-element subsets.",
    expected: [4, 2, 5, 1, 3],
    choices: [
      "The same complement rule is therefore an inverse on the target family, giving a bijection.",
      "Its complement has size $n-k$, so the map has the stated target family.",
      "Finite sets in bijection have equal cardinality, proving the claimed equality.",
      "Send each k-element subset S to its complement $E\\setminus S$.",
      "Complementing a second time returns S: $E\\setminus(E\\setminus S)=S$.",
    ],
    solution:
      "Complementation changes the subset size from k to n-k and is its own inverse. It gives a bijection between the two finite families and therefore equal counts.",
    dependencies: [
      [4, 2],
      [4, 5],
      [2, 1],
      [5, 1],
      [1, 3],
    ],
    rationales: {
      4: "The proposed correspondence must first specify which target object belongs to every source subset.",
      2: "The sizes of a subset and its disjoint complement add to the size of the ambient set.",
      5: "The involution identity proves that the information needed to recover the source is retained.",
      1: "Applying the involution to either subset family supplies both required inverse compositions.",
      3: "The established bijection transfers cardinality between the two finite subset families.",
    },
  },
  {
    id: "permutations-combinations-and-multinomials-06",
    kind: "choice",
    prompt:
      "From n distinct people, choose disjoint labeled groups A and B of sizes a and b, with $a+b\\le n$. Which count is correct?",
    expected: "$\\binom na\\binom{n-a}{b}$.",
    choices: [
      "$\\binom na\\binom nb$, since the two groups may be chosen independently even when they must be disjoint.",
      "$\\binom n{a+b}$ only, because a union determines its two labeled groups.",
      "$\\binom na\\binom{n-a}{b}/2$ always, because there are two groups.",
      "$\\binom na\\binom{n-a}{b}$.",
    ],
    solution:
      "Choose group A first, then choose B from the remaining people. The group names preserve their roles, so there is no automatic division by two. Choosing a union alone does not determine the labeled split.",
  },
  {
    id: "permutations-combinations-and-multinomials-08",
    kind: "proof",
    prompt:
      "For nonnegative integers $m_1,\\ldots,m_s$ summing to n, order a uniform-fiber proof that words with these symbol multiplicities number $n!/\\prod_i m_i!$.",
    expected: [3, 1, 4, 5, 2],
    choices: [
      "The resulting n distinguishable occurrences have $n!$ linear orders.",
      "Uniform-fiber division therefore gives $n!/\\prod_i m_i!$ words, using $0!=1$.",
      "Temporarily give a distinct internal label to each of the n symbol occurrences.",
      "Erase the internal labels to map these orders onto words with multiplicities $m_1,\\ldots,m_s$.",
      "Every final word has exactly $\\prod_i m_i!$ preimages, obtained by permuting the internal labels within each symbol type.",
    ],
    solution:
      "Label repeated occurrences, count all distinct orders, and then erase only those temporary labels. Every final word has the product of the multiplicity factorials as its fiber, so the division rule gives the formula.",
    dependencies: [
      [3, 1],
      [1, 4],
      [4, 5],
      [5, 2],
    ],
    rationales: {
      3: "Temporary labels create an ordered representation set whose objects are all distinguishable.",
      1: "All n positions can now be filled by the usual distinct-label permutation count.",
      4: "Forgetting only the internal occurrence labels preserves the required symbol multiplicities and reaches every target word.",
      5: "Each word has the same multiplicities, so the independent internal reorderings give an identical fiber size.",
      2: "The established surjection with constant fiber size permits the specified division, including absent symbol types.",
    },
  },
  {
    id: "permutations-combinations-and-multinomials-10",
    kind: "choice",
    prompt:
      "For n distinct labels on a cycle with $n\\ge3$, rotations and reflections both count as the same arrangement. Which argument gives the count?",
    expected:
      "There are n distinct rotations and two distinct orientations per arrangement, so the count is $n!/(2n)=(n-1)!/2$.",
    choices: [
      "The count is $n!/2$, because reflections matter but rotations do not identify representations.",
      "There are n distinct rotations and two distinct orientations per arrangement, so the count is $n!/(2n)=(n-1)!/2$.",
      "The count is $(n-1)!$, because distinct labels make the two orientations identical.",
      "The count is $n!/(2n)$ even with arbitrary repeated labels, without checking stabilizers.",
    ],
    solution:
      "With at least three distinct labels, no nonidentity rotation or reflection fixes a labeled cyclic order. Each unoriented cycle therefore has exactly 2n linear representations. Repeated labels can destroy that uniform size and require a new argument.",
  },
  {
    id: "stars-and-bars-05",
    kind: "choice",
    prompt:
      "Which problem is counted directly by the ordinary weak-composition formula $\\binom{n+k-1}{k-1}$, for $n\\ge0$ and $k\\ge1$?",
    expected:
      "Distribute n identical units among k labeled positions, with nonnegative integer quantities and no capacities.",
    choices: [
      "Distribute n distinguishable units among k labeled positions; labels of individual units matter.",
      "Distribute n identical units among k labeled positions, with nonnegative integer quantities and no capacities.",
      "Partition n identical units among k unlabeled boxes, identifying permutations of the boxes.",
      "Choose arbitrary nonnegative real quantities summing to n in k positions.",
    ],
    solution:
      "Stars and bars encodes an ordered vector of nonnegative integer quantities, with each coordinate label retained. Distinguishable units, unlabeled boxes and real-valued quantities have different outcome spaces.",
  },
  {
    id: "stars-and-bars-08",
    kind: "proof",
    prompt:
      "For integers $n\\ge0$, $k\\ge1$ and $b\\ge0$, order an inclusion–exclusion proof for the number of weak compositions of n into k parts bounded by b. Interpret a count with a negative residual total as zero.",
    expected: [3, 5, 2, 4, 1],
    choices: [
      "There are $\\binom kj$ index sets of size j, giving $\\sum_{j=0}^k(-1)^j\\binom kj\\binom{n-j(b+1)+k-1}{k-1}$.",
      "Thus the intersection count is $\\binom{n-|J|(b+1)+k-1}{k-1}$, or zero for a negative residual total.",
      "In the unrestricted weak-composition set define $A_i=\\{x_i\\ge b+1\\}$ for each coordinate i.",
      "Excluding all violations by inclusion–exclusion gives the sum of these counts over J with sign $(-1)^{|J|}$.",
      "For any selected index set J, subtract b+1 from each coordinate in J; this bijects $\\bigcap_{i\\in J}A_i$ with weak compositions of $n-|J|(b+1)$ into k parts.",
    ],
    solution:
      "A selected collection of cap violations forces an additive shift in those coordinates. Count each resulting intersection by an unrestricted composition count, use inclusion–exclusion, and group the intersections by their selected-coordinate count.",
    dependencies: [
      [3, 5],
      [5, 2],
      [2, 4],
      [4, 1],
    ],
    rationales: {
      3: "Each upper-cap failure is represented as a specific forbidden subset of the unrestricted composition family.",
      5: "The shift removes precisely the forced excess at the selected coordinates and has a reversible nonnegative inverse.",
      2: "Stars and bars counts the shifted family when its total is nonnegative, while a negative total has no solutions.",
      4: "The admissible vectors lie outside the union of all violation sets, which is exactly the inclusion–exclusion complement count.",
      1: "The common cap makes the intersection cardinality depend only on the number of selected indices, permitting grouping by that number.",
    },
  },
  {
    id: "stars-and-bars-10",
    kind: "choice",
    prompt:
      "A composition has k positive integer coordinates summing to n, with k positive. Which boundary statement is correct?",
    expected: "There are no solutions if n<k, and exactly one solution if n=k.",
    choices: [
      "There are no solutions if n<k, and exactly one solution if n=k.",
      "The formula always counts at least one composition, even when n<k.",
      "When n=k there are k! solutions because the identical ones can be permuted.",
      "The n=0 all-zero vector is a positive composition for every k.",
    ],
    solution:
      "Every positive coordinate contributes at least one, so n must be at least k. At equality all coordinates are forced to one, producing one ordered vector; permuting identical entries creates no new vector.",
  },
  {
    id: "inclusion-exclusion-05",
    kind: "choice",
    prompt:
      "For a finite family of finite sets, let $s_1$ be the sum of their sizes and $s_2$ the sum of all pair-intersection sizes. Which bound on union size U is always valid?",
    expected: "$s_1-s_2\\le U\\le s_1$; the lower expression may be negative.",
    choices: [
      "$U=s_1-s_2$ for every number of sets.",
      "$s_1\\le U\\le s_1+s_2$, because intersections create new union elements.",
      "$s_1-s_2\\le U\\le s_1$; the lower expression may be negative.",
      "$U\\le s_1-s_2$ always, even when triple intersections are nonempty.",
    ],
    solution:
      "These are the first two Bonferroni bounds. Single-set addition overcounts the union, while its pair-corrected partial sum is a lower bound. Missing higher intersection terms prevent treating the lower expression as an exact answer.",
  },
  {
    id: "inclusion-exclusion-08",
    kind: "proof",
    prompt:
      "Order a pointwise coefficient proof of inclusion–exclusion for the union of a finite family of finite sets.",
    expected: [3, 5, 1, 4, 2],
    choices: [
      "The binomial identity $(1-1)^r=0$ shows that this coefficient equals one for $r\\ge1$.",
      "Thus each union member is counted once and each nonmember zero times; summing over objects proves the union formula.",
      "Fix one object and let r be the number of sets containing it.",
      "If r=0, the object appears in no intersection term and has coefficient zero.",
      "If $r\\ge1$, that object appears in $\\binom rj$ of the j-fold intersections, so its alternating union coefficient is $\\sum_{j=1}^r(-1)^{j+1}\\binom rj$.",
    ],
    solution:
      "Fix an object, count the intersections in which it appears, and apply the finite binomial identity when its membership number is positive. The zero-membership case contributes nothing. Summing these indicator contributions yields the union cardinality.",
    dependencies: [
      [3, 5],
      [5, 1],
      [3, 4],
      [1, 2],
      [4, 2],
    ],
    rationales: {
      3: "Fixing an arbitrary object permits comparison of its exact contribution to both sides of the desired identity.",
      5: "A j-fold intersection containing that object is determined by choosing j of its r containing sets.",
      1: "Expanding the zero power expression identifies the finite alternating binomial sum without any convergence issue.",
      4: "An object outside the whole family cannot contribute to any nonempty intersection in the union sum.",
      2: "The two membership cases have the exact indicator coefficients required by union cardinality, so finite summation establishes the formula.",
    },
  },
  {
    id: "inclusion-exclusion-10",
    kind: "choice",
    prompt:
      "Proposed intersection data include $|A\\cap B|=1$ and $|A\\cap B\\cap C|=2$. Why can these not describe actual finite sets?",
    expected:
      "$A\\cap B\\cap C\\subseteq A\\cap B$, so its size cannot exceed one.",
    choices: [
      "Every pair intersection must be empty whenever a triple intersection is nonempty.",
      "Inclusion–exclusion requires that the three sets be independent events.",
      "All three set sizes must be different for a triple intersection to be allowed.",
      "$A\\cap B\\cap C\\subseteq A\\cap B$, so its size cannot exceed one.",
    ],
    solution:
      "The containment relation alone rules out the data: a subset cannot have more elements than the finite set containing it. No probabilistic independence assumption is involved in this cardinality argument.",
  },
  {
    id: "double-counting-05",
    kind: "choice",
    prompt:
      "To count pairs (S,x), where S is a k-subset of an n-element set and $x\\in S$, which expression counts the same objects by choosing x first? Assume $1\\le k\\le n$.",
    expected: "$n\\binom{n-1}{k-1}$.",
    choices: [
      "$n\\binom{n-1}{k-1}$.",
      "$n\\binom nk$, because S may omit the distinguished x.",
      "$\\binom nk/k$, because marking an element always removes k representations.",
      "$\\binom n{k-1}$, because the marked element has no label.",
    ],
    solution:
      "There are n choices for the marked element. The remaining k-1 members must then be selected from the other n-1 labels, guaranteeing that the chosen mark belongs to S.",
  },
  {
    id: "double-counting-08",
    kind: "proof",
    prompt:
      "Order a double-counting and parity proof that every finite undirected simple graph has an even number of odd-degree vertices.",
    expected: [3, 1, 5, 2, 4],
    choices: [
      "Counting D by vertices gives $|D|=\\sum_v\\deg(v)$, while counting it by edges gives $|D|=2|E|$.",
      "Modulo two, each even degree contributes zero and each odd degree contributes one, so the degree sum has the parity of the number of odd-degree vertices.",
      "Let D contain pairs (e,v), where e is an edge and v is one of its endpoints.",
      "Because that sum is even, the number of odd-degree vertices is even.",
      "Thus the degree sum is even.",
    ],
    solution:
      "Count the same edge–endpoint pairs by vertices and by edges to obtain an even degree sum. Its parity equals the number of odd-degree vertices, so that number must be even.",
    dependencies: [
      [3, 1],
      [1, 5],
      [1, 2],
      [5, 4],
      [2, 4],
    ],
    rationales: {
      3: "The incidence set retains one choice of endpoint, so it can be counted from either graph object type.",
      1: "Every vertex contributes its incident-edge count and every simple edge contributes its two distinct endpoints.",
      5: "Twice an integer edge count is even, which determines the parity of the equal degree sum.",
      2: "Replacing each integer degree by its parity turns the total into the count of odd summands modulo two.",
      4: "The already established even total forces an even count of the degrees contributing one modulo two.",
    },
  },
  {
    id: "double-counting-10",
    kind: "choice",
    prompt:
      "Nonnegative integers $v,b,k,r,\\lambda$ with $1\\le k\\le v$ satisfy $vr=bk$ and $r(k-1)=\\lambda(v-1)$. What follows from these two equalities alone?",
    expected:
      "They pass two necessary incidence-count consistency checks; existence of a block family still requires further justification.",
    choices: [
      "A block family with all the required pair and point incidences necessarily exists.",
      "Every family with b arbitrary k-element blocks automatically has those exact pair multiplicities.",
      "They pass two necessary incidence-count consistency checks; existence of a block family still requires further justification.",
      "No incidence construction can exist, because a design may not obey two counting equations at once.",
    ],
    solution:
      "Double counting derives necessary equations from a hypothetical regular family. Satisfying those equations does not reverse the implication or produce the blocks. A construction or an applicable existence theorem is still required.",
  },
  {
    id: "pigeonhole-and-ramsey-style-arguments-04",
    kind: "choice",
    prompt:
      "For a property preserved when additional objects are included, an argument proves every selection of N objects has the property. What else establishes that N is the least forcing size?",
    expected:
      "An allowed selection of N-1 objects that does not have the property.",
    choices: [
      "One selection of N objects that does have the property.",
      "An allowed selection of N-1 objects that does not have the property.",
      "A random sample whose average behavior resembles the property.",
      "A second proof of the same sufficient N, without any smaller counterexample.",
    ],
    solution:
      "The universal argument shows sufficiency. A property-avoiding selection of N-1 establishes failure at that size, and monotonicity rules out any smaller size as a universal forcing threshold. An example satisfying the property cannot show minimality.",
  },
  {
    id: "pigeonhole-and-ramsey-style-arguments-06",
    kind: "choice",
    prompt:
      "Every edge of a complete graph on six vertices is colored red or blue. Which conclusion is forced by the elementary triangle argument?",
    expected:
      "There is a red triangle or a blue triangle, but a particular one of the two colors is not prescribed.",
    choices: [
      "There must be a red triangle, even if every edge is blue.",
      "There must be a triangle containing both colors.",
      "Every selected triple of vertices has a monochromatic triangle.",
      "There is a red triangle or a blue triangle, but a particular one of the two colors is not prescribed.",
    ],
    solution:
      "The argument first finds three same-color edges from one vertex, then splits into two cases. One case gives a triangle in that color and the other gives a triangle in the opposite color. All-blue and all-red colorings show why neither specific color is universally forced.",
  },
  {
    id: "pigeonhole-and-ramsey-style-arguments-08",
    kind: "proof",
    prompt:
      "Order the elementary proof that every red/blue edge coloring of the complete graph on six vertices contains a monochromatic triangle.",
    expected: [2, 4, 1, 5, 3],
    choices: [
      "If an edge among a,b,c is red, its endpoints and v form a red triangle.",
      "Fix a vertex v and consider its five incident edges.",
      "These cases exhaust the edges among a,b,c, so a monochromatic triangle always exists.",
      "At least three of these edges share a color; rename that color red and call their other endpoints a,b,c.",
      "If no edge among a,b,c is red, all three such edges are blue and a,b,c form a blue triangle.",
    ],
    solution:
      "Choose a vertex, find three edges in one color, and inspect the edges between their other endpoints. A matching-color edge closes a triangle through the chosen vertex; if there is none, those three endpoints form an opposite-color triangle.",
    dependencies: [
      [2, 4],
      [4, 1],
      [4, 5],
      [1, 3],
      [5, 3],
    ],
    rationales: {
      2: "A complete graph on six vertices supplies exactly five edges at the chosen vertex.",
      4: "Five objects in two color categories force at least three in one category; renaming colors is permitted by the symmetry of the claim.",
      1: "Both endpoint-to-v edges are red by their selection, so a red edge between those endpoints completes the three red sides.",
      5: "Only two colors are allowed, so absence of a red edge on those three vertices forces every edge there to be blue.",
      3: "Either there is a red edge among the selected endpoints or there is none, and each established case gives the required structure.",
    },
  },
  {
    id: "pigeonhole-and-ramsey-style-arguments-10",
    kind: "proof",
    prompt:
      "Let n objects be allocated to b labeled boxes, where $b\\ge1$ and $n=qb+r$ with $0\\le r<b$. A box of size t contributes $\\binom t2$ unordered same-box pairs. Order a proof that the sharp minimum pair count is $r\\binom{q+1}{2}+(b-r)\\binom q2$.",
    expected: [4, 2, 5, 3, 1],
    choices: [
      "Its pair count is $r\\binom{q+1}{2}+(b-r)\\binom q2$, equal to the minimizing form and attained by this construction.",
      "In a minimizing allocation, loads $a\\ge c+2$ are impossible: moving one object from a to c lowers the pair count by $a-c-1>0$.",
      "An allocation with r boxes of size q+1 and b-r boxes of size q exists, since these are nonnegative integer loads summing to n.",
      "The finite nonempty set of allocations has an allocation minimizing the nonnegative integer pair count.",
      "Thus minimizing loads differ by at most one; their total forces exactly r loads q+1 and b-r loads q.",
    ],
    solution:
      "A minimum exists. A transfer lowers its pair count whenever two loads differ by at least two, so every minimizer has quotient–remainder-balanced loads. Such a load vector is feasible and has the stated pair count, which proves both the bound and its attainment.",
    dependencies: [
      [4, 2],
      [2, 5],
      [5, 1],
      [3, 1],
    ],
    rationales: {
      4: "There are finitely many assignments into a positive finite number of boxes, and at least one exists, so a minimum is attained.",
      2: "The explicit change in the two affected binomial pair counts contradicts minimality whenever the loads differ by at least two.",
      5: "A balanced integer load vector with the stated total has only the quotient and quotient-plus-one as entries, with remainder-many larger entries.",
      3: "The quotient–remainder load vector is feasible independently of the argument that every minimizing vector must be balanced.",
      1: "Both the minimizing shape and a feasible allocation share the calculated pair cost, proving the lower bound is sharp.",
    },
  },
];
