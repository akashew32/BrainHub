/**
 * Independent numerical models for the original probability stage-three tasks.
 * No content bank, answer fixture, app grader or publication loader is imported.
 * Literal complete prompts bind the separate editorial calculations below.
 * Finite laws are enumerated by weighted outcomes; infinite-law tasks use their
 * stated geometric/Poisson identities, not finite truncations of infinite tails.
 */
const sum = (values) => values.reduce((total, value) => total + value, 0);
function mass(rows, predicate) {
  return (
    sum(
      rows.filter(([value]) => predicate(value)).map(([, weight]) => weight),
    ) / sum(rows.map(([, weight]) => weight))
  );
}
function expectation(rows, transform) {
  return (
    sum(rows.map(([value, weight]) => transform(value) * weight)) /
    sum(rows.map(([, weight]) => weight))
  );
}
const moment = (rows, exponent) => expectation(rows, (x) => x ** exponent);
function variance(rows) {
  const mean = moment(rows, 1);
  return expectation(rows, (value) => (value - mean) ** 2);
}
function conditionalMass(rows, predicate, condition) {
  return mass(
    rows.filter(([value]) => condition(value)),
    predicate,
  );
}
function quantile(rows, threshold) {
  const total = sum(rows.map(([, weight]) => weight));
  let accumulated = 0;
  for (const [value, weight] of rows) {
    accumulated += weight;
    if (accumulated / total >= threshold) return value;
  }
  throw new Error("The threshold must be reached by a proper finite law.");
}
const increments = (values) =>
  values.slice(1).map((value, i) => value - values[i]);
function bitOutcomes(length) {
  return Array.from({ length: 2 ** length }, (_, mask) =>
    Array.from({ length }, (_, i) => (mask >> i) & 1),
  );
}
function bernoulliCount(length, p, target) {
  return sum(
    bitOutcomes(length).map((row) => {
      const successes = sum(row);
      return successes === target
        ? p ** successes * (1 - p) ** (length - successes)
        : 0;
    }),
  );
}
function poissonMass(parameter, value) {
  const factorial = Array.from({ length: value }, (_, i) => i + 1).reduce(
    (a, b) => a * b,
    1,
  );
  return (Math.exp(-parameter) * parameter ** value) / factorial;
}
function geometricFailureMean(p) {
  // The nonnegative tail sum is q+q²+..., and q=1-p<1.
  const q = 1 - p;
  return q / (1 - q);
}
function geometricFailureMoments(p) {
  const q = 1 - p;
  const tailSum = q / (1 - q);
  const indexWeightedTailSum = q / (1 - q) ** 2;
  return [tailSum, 2 * indexWeightedTailSum - tailSum];
}
const affineMean = (coefficients, means, offset) =>
  sum(coefficients.map((coefficient, i) => coefficient * means[i])) + offset;
const affineVariance = (scale, originalVariance) =>
  scale ** 2 * originalVariance;
const sumVariance = (variances, covariance) => sum(variances) + 2 * covariance;
const correlationFromMoments = (vx, vy, cov) => cov / Math.sqrt(vx * vy);
function jointMoments(rows) {
  const total = sum(rows.map(([, , weight]) => weight));
  const meanX = sum(rows.map(([x, , weight]) => x * weight)) / total;
  const meanY = sum(rows.map(([, y, weight]) => y * weight)) / total;
  const varianceX =
    sum(rows.map(([x, , weight]) => (x - meanX) ** 2 * weight)) / total;
  const varianceY =
    sum(rows.map(([, y, weight]) => (y - meanY) ** 2 * weight)) / total;
  const covariance =
    sum(rows.map(([x, y, weight]) => (x - meanX) * (y - meanY) * weight)) /
    total;
  return {
    covariance,
    correlation: covariance / Math.sqrt(varianceX * varianceY),
  };
}
function disjointIndicatorMoments(pA, pB) {
  const rows = [
    [1, 0, pA],
    [0, 1, pB],
    [0, 0, 1 - pA - pB],
  ];
  return [
    jointMoments(rows).covariance,
    variance(rows.map(([a, b, w]) => [a + b, w])),
  ];
}
function meanOccupancy(boxes, balls) {
  let count = 0,
    occupiedTotal = 0;
  function visit(placements) {
    if (placements.length === balls) {
      count++;
      occupiedTotal += new Set(placements).size;
      return;
    }
    for (let box = 0; box < boxes; box++) visit([...placements, box]);
  }
  visit([]);
  return occupiedTotal / count;
}
function permutations(values) {
  if (!values.length) return [[]];
  return values.flatMap((value, i) =>
    permutations(values.filter((_, j) => j !== i)).map((tail) => [
      value,
      ...tail,
    ]),
  );
}
function meanFixedPoints(size) {
  const arrangements = permutations(Array.from({ length: size }, (_, i) => i));
  return (
    sum(
      arrangements.map((row) => row.filter((value, i) => value === i).length),
    ) / arrangements.length
  );
}
function meanCollisionPairs(boxes, balls) {
  let total = 0,
    outcomes = 0;
  function visit(row) {
    if (row.length === balls) {
      outcomes++;
      for (let i = 0; i < balls; i++)
        for (let j = i + 1; j < balls; j++) if (row[i] === row[j]) total++;
      return;
    }
    for (let box = 0; box < boxes; box++) visit([...row, box]);
  }
  visit([]);
  return total / outcomes;
}
function patternMoments(length) {
  const counts = bitOutcomes(length).map((row) =>
    sum(row.slice(0, -1).map((bit, i) => bit * row[i + 1])),
  );
  const mean = sum(counts) / counts.length;
  return {
    mean,
    variance: sum(counts.map((count) => (count - mean) ** 2)) / counts.length,
  };
}
function chooseSubsets(values, size) {
  if (size === 0) return [[]];
  return values.flatMap((value, i) =>
    chooseSubsets(values.slice(i + 1), size - 1).map((tail) => [
      value,
      ...tail,
    ]),
  );
}
function sampleMarkedMean(population, marked, size) {
  const samples = chooseSubsets(
    Array.from({ length: population }, (_, i) => i),
    size,
  );
  return (
    sum(
      samples.map((sample) => sample.filter((value) => value < marked).length),
    ) / samples.length
  );
}
function meanTriangleCount(vertices) {
  const labels = Array.from({ length: vertices }, (_, i) => i);
  const edges = chooseSubsets(labels, 2),
    triples = chooseSubsets(labels, 3);
  const graphs = bitOutcomes(edges.length);
  const index = new Map(edges.map((edge, i) => [edge.join(","), i]));
  return (
    sum(
      graphs.map(
        (graph) =>
          triples.filter(
            ([a, b, c]) =>
              graph[index.get([a, b].join(","))] &&
              graph[index.get([a, c].join(","))] &&
              graph[index.get([b, c].join(","))],
          ).length,
      ),
    ) / graphs.length
  );
}
function polynomialProbability(coefficients, power) {
  return (coefficients[power] ?? 0) / sum(coefficients);
}
function evaluatePgf(coefficients, z) {
  let value = 0;
  for (let i = coefficients.length - 1; i >= 0; i--)
    value = value * z + coefficients[i];
  return value / sum(coefficients);
}
function polynomialProduct(left, right) {
  const result = Array(left.length + right.length - 1).fill(0);
  for (let i = 0; i < left.length; i++)
    for (let j = 0; j < right.length; j++) result[i + j] += left[i] * right[j];
  return result;
}
function polynomialPower(coefficients, power) {
  let result = [1];
  for (let i = 0; i < power; i++)
    result = polynomialProduct(result, coefficients);
  return result;
}
function pgfMoments(coefficients) {
  // Independently treat coefficients as the weighted finite outcome law and
  // compute the central moment directly, rather than reuse an editorial key.
  const rows = coefficients.map((weight, value) => [value, weight]);
  return { mean: moment(rows, 1), variance: variance(rows) };
}
function randomBernoulliSumZero(countWeights, p) {
  return (
    sum(countWeights.map((weight, n) => weight * bernoulliCount(n, p, 0))) /
    sum(countWeights)
  );
}

export const numericModels = [
  {
    id: "pmfs-and-cdfs-01",
    prompt:
      "X takes values -2, 0 and 3 with respective nonnegative weights 1, 2 and 5. After normalization, what is $P(X=0)$?",
    expected: mass(
      [
        [-2, 1],
        [0, 2],
        [3, 5],
      ],
      (x) => x === 0,
    ),
  },
  {
    id: "pmfs-and-cdfs-02",
    prompt:
      "X takes values -2, 1 and 4 with respective probabilities 0.2, 0.5 and 0.3. What is its CDF value $F_X(-1)$?",
    expected: mass(
      [
        [-2, 2],
        [1, 5],
        [4, 3],
      ],
      (x) => x <= -1,
    ),
  },
  {
    id: "pmfs-and-cdfs-03",
    prompt:
      "X has masses 1/4, 1/2 and 1/4 at -1, 2 and 5. Find the CDF jump $F_X(2)-F_X(2^-)$.",
    expected: mass(
      [
        [-1, 1],
        [2, 2],
        [5, 1],
      ],
      (x) => x === 2,
    ),
  },
  {
    id: "pmfs-and-cdfs-04",
    prompt:
      "X has probabilities [0.1,0.2,0.4,0.3] at the ordered values [-1,1,4,7]. Enter $[P(1<X\\le4),P(1\\le X\\le4)]$.",
    expected: [
      mass(
        [
          [-1, 1],
          [1, 2],
          [4, 4],
          [7, 3],
        ],
        (x) => x > 1 && x <= 4,
      ),
      mass(
        [
          [-1, 1],
          [1, 2],
          [4, 4],
          [7, 3],
        ],
        (x) => x >= 1 && x <= 4,
      ),
    ],
  },
  {
    id: "pmfs-and-cdfs-05",
    prompt: "X is uniform on {-2,-1,0,1,2} and $Y=X^2$. What is $P(Y=1)$?",
    expected: mass(
      [-2, -1, 0, 1, 2].map((x) => [x * x, 1]),
      (y) => y === 1,
    ),
  },
  {
    id: "pmfs-and-cdfs-07",
    prompt:
      "The masses at 0, 2 and 6 are respectively 1/4, 1/2 and 1/4. With $q(u)=\\inf\\{x:F(x)\\ge u\\}$, find $q(0.6)$.",
    expected: quantile(
      [
        [0, 1],
        [2, 2],
        [6, 1],
      ],
      0.6,
    ),
  },
  {
    id: "pmfs-and-cdfs-09",
    prompt:
      "X has probabilities [0.1,0.2,0.4,0.3] at [0,1,3,6]. Given $X\\ge1$, find $P(X\\le3\\mid X\\ge1)$.",
    expected: conditionalMass(
      [
        [0, 1],
        [1, 2],
        [3, 4],
        [6, 3],
      ],
      (x) => x <= 3,
      (x) => x >= 1,
    ),
  },
  {
    id: "pmfs-and-cdfs-10",
    prompt:
      "X is supported only at 0, 2 and 5. Its CDF satisfies $F(0)=0.2$, $F(2)=0.7$, and $F(5)=1$. Enter its mass vector at [0,2,5].",
    expected: increments([0, 0.2, 0.7, 1]),
  },
  {
    id: "bernoulli-binomial-geometric-and-poisson-laws-01",
    prompt:
      "A Bernoulli variable B has success probability 0.3. What is $P(B=0)$?",
    expected: mass(
      [
        [0, 7],
        [1, 3],
      ],
      (x) => x === 0,
    ),
  },
  {
    id: "bernoulli-binomial-geometric-and-poisson-laws-02",
    prompt:
      "Five independent trials each succeed with probability 1/3. What is the probability of exactly two successes?",
    expected: bernoulliCount(5, 1 / 3, 2),
  },
  {
    id: "bernoulli-binomial-geometric-and-poisson-laws-03",
    prompt:
      "Independent attempts succeed with probability 0.4. T counts attempts through the first success, starting at one. Find $P(T>3)$.",
    expected: bernoulliCount(3, 0.4, 0),
  },
  {
    id: "bernoulli-binomial-geometric-and-poisson-laws-04",
    prompt: "N has the exact Poisson law with parameter 2. Find $P(N=1)$.",
    expected: poissonMass(2, 1),
  },
  {
    id: "bernoulli-binomial-geometric-and-poisson-laws-05",
    prompt:
      "Independent attempts succeed with probability 1/4. G counts failures before the first success, so G may be zero. Find $E[G]$.",
    expected: geometricFailureMean(1 / 4),
  },
  {
    id: "bernoulli-binomial-geometric-and-poisson-laws-07",
    prompt:
      "Independent variables A and B have Poisson parameters 1.2 and 0.8. What is $P(A+B=0)$?",
    expected: poissonMass(1.2, 0) * poissonMass(0.8, 0),
  },
  {
    id: "bernoulli-binomial-geometric-and-poisson-laws-09",
    prompt:
      "A mode is selected once, with equal chances of success probability 1/4 or 3/4. Given the selected mode, two trials are independent and use that same probability. Find the unconditional probability of exactly one success.",
    expected:
      0.5 * bernoulliCount(2, 1 / 4, 1) + 0.5 * bernoulliCount(2, 3 / 4, 1),
  },
  {
    id: "bernoulli-binomial-geometric-and-poisson-laws-10",
    prompt:
      "Independent trials succeed with probability 0.3. T is the number of trials through the first success. Given $T>2$, find $P(T\\le4\\mid T>2)$.",
    expected: 1 - bernoulliCount(2, 0.3, 0),
  },
  {
    id: "expectation-and-tail-sum-formulas-01",
    prompt:
      "A payoff X has values [-3,1,4] with probabilities [1/4,1/2,1/4]. Find $E[X]$.",
    expected: moment(
      [
        [-3, 1],
        [1, 2],
        [4, 1],
      ],
      1,
    ),
  },
  {
    id: "expectation-and-tail-sum-formulas-02",
    prompt:
      "X has values [-2,1,3] with respective probabilities [0.2,0.5,0.3]. Find $E[X^2]$.",
    expected: moment(
      [
        [-2, 2],
        [1, 5],
        [3, 3],
      ],
      2,
    ),
  },
  {
    id: "expectation-and-tail-sum-formulas-03",
    prompt:
      "N takes integer values from 0 through 4. Its tail probabilities $P(N\\ge1),P(N\\ge2),P(N\\ge3),P(N\\ge4)$ are [0.8,0.5,0.2,0.1]. Find $E[N]$.",
    expected: sum([0.8, 0.5, 0.2, 0.1]),
  },
  {
    id: "expectation-and-tail-sum-formulas-04",
    prompt:
      "Independent attempts succeed with probability 0.2. T counts attempts through the first success. Find $E[\\min(T,3)]$.",
    expected: sum(Array.from({ length: 3 }, (_, k) => (1 - 0.2) ** k)),
  },
  {
    id: "expectation-and-tail-sum-formulas-06",
    prompt:
      "Integrable X and Y satisfy $E[X]=2$ and $E[Y]=-1$. No independence is assumed. Find $E[3X+2Y+5]$.",
    expected: affineMean([3, 2], [2, -1], 5),
  },
  {
    id: "expectation-and-tail-sum-formulas-07",
    prompt:
      "X has values [0,2,5] with probabilities [0.3,0.4,0.3]. A capped net payoff is $Z=\\min(X,3)-1$. Find $E[Z]$.",
    expected: expectation(
      [
        [0, 3],
        [2, 4],
        [5, 3],
      ],
      (x) => Math.min(x, 3) - 1,
    ),
  },
  {
    id: "expectation-and-tail-sum-formulas-10",
    prompt:
      "A nonnegative integer N has $P(N\\ge k)=2^{-k}$ for every integer $k\\ge1$. Enter $[E[N],E[N^2]]$.",
    expected: geometricFailureMoments(1 / 2),
  },
  {
    id: "variance-covariance-and-correlation-01",
    prompt: "X has variance 4. Find the variance of $3X-2$.",
    expected: affineVariance(3, 4),
  },
  {
    id: "variance-covariance-and-correlation-02",
    prompt:
      "X takes values [0,1,3] with probabilities [1/4,1/2,1/4]. Find its variance.",
    expected: variance([
      [0, 1],
      [1, 2],
      [3, 1],
    ]),
  },
  {
    id: "variance-covariance-and-correlation-03",
    prompt:
      "The pairs $(X,Y)=(-1,1),(0,0),(1,1)$ are equally likely. Find $\\operatorname{Cov}(X,Y)$.",
    expected: jointMoments([
      [-1, 1, 1],
      [0, 0, 1],
      [1, 1, 1],
    ]).covariance,
  },
  {
    id: "variance-covariance-and-correlation-05",
    prompt:
      "X and Y have variances 9 and 4 and covariance -3. Find $\\operatorname{Var}(X+Y)$.",
    expected: sumVariance([9, 4], -3),
  },
  {
    id: "variance-covariance-and-correlation-06",
    prompt:
      "X and Y have variances 4 and 9 and covariance 3. Find their correlation.",
    expected: correlationFromMoments(4, 9, 3),
  },
  {
    id: "variance-covariance-and-correlation-07",
    prompt:
      "Events A and B are disjoint with probabilities 0.2 and 0.5. Put $I=\\mathbf1_A$ and $J=\\mathbf1_B$. Enter $[\\operatorname{Cov}(I,J),\\operatorname{Var}(I+J)]$.",
    expected: disjointIndicatorMoments(0.2, 0.5),
  },
  {
    id: "variance-covariance-and-correlation-09",
    prompt:
      "The joint pairs (0,0), (0,2), (1,0), (1,2) have probabilities [0.1,0.3,0.4,0.2]. Find the correlation of X and Y.",
    expected: jointMoments([
      [0, 0, 1],
      [0, 2, 3],
      [1, 0, 4],
      [1, 2, 2],
    ]).correlation,
  },
  {
    id: "indicators-and-linearity-of-expectation-01",
    prompt:
      "Eight event indicators each have probability 1/4 of being one. Their dependence is unspecified. Find the expectation of their sum.",
    expected: sum(Array(8).fill(1 / 4)),
  },
  {
    id: "indicators-and-linearity-of-expectation-02",
    prompt:
      "Seven balls are placed independently and uniformly into five labeled boxes. Find the expected number of occupied boxes.",
    expected: meanOccupancy(5, 7),
  },
  {
    id: "indicators-and-linearity-of-expectation-03",
    prompt:
      "A permutation of six labeled objects is selected uniformly from all 6! permutations. How many fixed points does it have in expectation?",
    expected: meanFixedPoints(6),
  },
  {
    id: "indicators-and-linearity-of-expectation-04",
    prompt:
      "Four balls independently choose one of three labeled boxes uniformly. A collision is an unordered pair of balls that choose the same box. Find the expected number of collision pairs.",
    expected: meanCollisionPairs(3, 4),
  },
  {
    id: "indicators-and-linearity-of-expectation-05",
    prompt:
      "Five independent fair coin tosses are written in order. Count each adjacent HH pattern by its starting position, allowing overlaps. Find the expected count.",
    expected: patternMoments(5).mean,
  },
  {
    id: "indicators-and-linearity-of-expectation-07",
    prompt:
      "A sample of four objects is drawn uniformly without replacement from nine labeled objects, three of which are marked. Find the expected number of marked objects in the sample.",
    expected: sampleMarkedMean(9, 3, 4),
  },
  {
    id: "indicators-and-linearity-of-expectation-09",
    prompt:
      "A simple graph has five labeled vertices. Each of its ten possible edges is included independently with probability 1/2. Find the expected number of triangles, counting each unordered triple of vertices once.",
    expected: meanTriangleCount(5),
  },
  {
    id: "indicators-and-linearity-of-expectation-10",
    prompt:
      "In four independent fair coin tosses, let C count adjacent HH patterns at starts 1, 2 and 3, allowing overlaps. Find $\\operatorname{Var}(C)$.",
    expected: patternMoments(4).variance,
  },
  {
    id: "probability-generating-functions-01",
    prompt:
      "A nonnegative integer X has PGF $G_X(z)=(1+2z+z^3)/4$. Find $P(X=3)$.",
    expected: polynomialProbability([1, 2, 0, 1], 3),
  },
  {
    id: "probability-generating-functions-02",
    prompt: "X has masses [1/4,1/2,1/4] at [0,1,2]. Find $G_X(1/2)$.",
    expected: evaluatePgf([1, 2, 1], 0.5),
  },
  {
    id: "probability-generating-functions-03",
    prompt: "X has PGF $G_X(z)=(0.4+0.6z)^3$. Find $E[X]$.",
    expected: pgfMoments(polynomialPower([0.4, 0.6], 3)).mean,
  },
  {
    id: "probability-generating-functions-04",
    prompt:
      "X has PGF $G_X(z)=(1+z+z^2)/3$. Enter $[E[X],\\operatorname{Var}(X)]$.",
    expected: [pgfMoments([1, 1, 1]).mean, pgfMoments([1, 1, 1]).variance],
  },
  {
    id: "probability-generating-functions-05",
    prompt:
      "Independent Bernoulli variables A and B have success probabilities 0.2 and 0.7. Find the coefficient of z in the PGF of A+B.",
    expected: polynomialProduct([0.8, 0.2], [0.3, 0.7])[1],
  },
  {
    id: "probability-generating-functions-07",
    prompt:
      "N is uniform on {0,1,2}. Independently of N, all item indicators are independent Bernoulli(1/2). Let S be their sum over the first N items, with S=0 when N=0. Find $P(S=0)$.",
    expected: randomBernoulliSumZero([1, 1, 1], 0.5),
  },
  {
    id: "probability-generating-functions-09",
    prompt:
      "X has PGF $G_X(z)=0.2+0.3z+0.5z^3$. Find $\\operatorname{Var}(X)$.",
    expected: pgfMoments([2, 3, 0, 5]).variance,
  },
];
