/**
 * Independent constructions for every original numeric/vector/matrix key.
 *
 * These models use the quantities and conditions in the authored prompts. They
 * never read an application's answer to compute an expected result and never
 * invoke its grader. Exact prompt bindings require an editorial review whenever
 * a question changes. Finite enumeration is used only for finite problems;
 * limit/bound fixtures below explicitly use the relevant mathematical theorem.
 */
import { readFileSync } from "node:fs";

const prompts = JSON.parse(
  readFileSync(
    new URL("./fixtures/original_math_prompts.json", import.meta.url),
    "utf8",
  ),
);

function range(start, end) {
  return Array.from(
    { length: Math.max(0, end - start + 1) },
    (_, i) => start + i,
  );
}
function sum(values) {
  return values.reduce((total, value) => total + value, 0);
}
function factorial(n) {
  return range(1, n).reduce((product, value) => product * value, 1);
}
function* tuples(alphabet, length, prefix = []) {
  if (length === 0) yield prefix;
  else
    for (const entry of alphabet)
      yield* tuples(alphabet, length - 1, [...prefix, entry]);
}
function countTuples(alphabet, length, predicate) {
  let count = 0;
  for (const tuple of tuples(alphabet, length)) if (predicate(tuple)) count++;
  return count;
}
function* permutations(entries) {
  if (!entries.length) yield [];
  else
    for (const [index, value] of entries.entries())
      for (const tail of permutations(entries.filter((_, i) => i !== index)))
        yield [value, ...tail];
}
function* subsets(entries, size, start = 0, prefix = []) {
  if (prefix.length === size) yield prefix;
  else
    for (let i = start; i < entries.length; i++)
      yield* subsets(entries, size, i + 1, [...prefix, entries[i]]);
}
function selections(entries, size, predicate = () => true) {
  let count = 0;
  for (const selection of subsets(entries, size))
    if (predicate(selection)) count++;
  return count;
}
function occupations(values, categories) {
  return categories.map(
    (category) => values.filter((entry) => entry === category).length,
  );
}
function same(left, right) {
  return (
    left.length === right.length && left.every((entry, i) => entry === right[i])
  );
}
function* pairings(entries) {
  if (!entries.length) yield [];
  else
    for (let partner = 1; partner < entries.length; partner++)
      for (const tail of pairings(
        entries.filter((_, index) => index !== 0 && index !== partner),
      ))
        yield [[entries[0], entries[partner]], ...tail];
}
function arrangementsOfWord(word) {
  const counts = new Map();
  for (const letter of word) counts.set(letter, (counts.get(letter) ?? 0) + 1);
  return (
    factorial(word.length) /
    [...counts.values()].reduce((product, n) => product * factorial(n), 1)
  );
}
function dot(left, right) {
  return sum(left.map((entry, i) => entry * right[i]));
}
function scale(coefficient, vector) {
  return vector.map((entry) => coefficient * entry);
}
function add(left, right) {
  return left.map((entry, i) => entry + right[i]);
}
function subtract(left, right) {
  return add(left, scale(-1, right));
}
function multiply(left, right) {
  return left.map((row) =>
    right[0].map((_, col) =>
      dot(
        row,
        right.map((r) => r[col]),
      ),
    ),
  );
}
function transpose(matrix) {
  return matrix[0].map((_, col) => matrix.map((row) => row[col]));
}
function matrixSubtract(left, right) {
  return left.map((row, i) => subtract(row, right[i]));
}
function apply(matrix, vector) {
  return matrix.map((row) => dot(row, vector));
}
function solve2(matrix, target) {
  const [[a, b], [c, d]] = matrix,
    [u, v] = target;
  const determinant = a * d - b * c;
  if (!determinant)
    throw new Error(
      "The independently specified linear system must be invertible.",
    );
  return [(u * d - b * v) / determinant, (a * v - u * c) / determinant];
}
function inverse2(matrix) {
  return transpose(
    [
      [1, 0],
      [0, 1],
    ].map((column) => solve2(matrix, column)),
  );
}
function homogeneousMatrix(map) {
  const translation = map([0, 0]);
  const linear = transpose(
    [
      [1, 0],
      [0, 1],
    ].map((basis) => subtract(map(basis), translation)),
  );
  return [...linear.map((row, i) => [...row, translation[i]]), [0, 0, 1]];
}
function projectionMatrix(direction) {
  return direction.map((a) =>
    direction.map((b) => (a * b) / dot(direction, direction)),
  );
}
function projection(vector, direction) {
  return apply(projectionMatrix(direction), vector);
}
function iterate(initial, update, times) {
  let value = initial;
  for (let i = 0; i < times; i++) value = update(value);
  return value;
}
function fibonacci(a, b, index) {
  if (index === 0) return a;
  for (let i = 1; i < index; i++) [a, b] = [b, a + b];
  return b;
}
function gcd(a, b) {
  while (b) [a, b] = [b, a % b];
  return a;
}
function polynomialAt(coefficients, value) {
  return coefficients.reduce(
    (total, coefficient) => total * value + coefficient,
    0,
  );
}
function divideLinear(coefficients, root) {
  const result = [coefficients[0]];
  for (const coefficient of coefficients.slice(1))
    result.push(coefficient + root * result.at(-1));
  return result;
}
function rootMultiplicity(coefficients, root) {
  let count = 0;
  while (coefficients.length > 1 && polynomialAt(coefficients, root) === 0) {
    coefficients = divideLinear(coefficients, root).slice(0, -1);
    count++;
  }
  return count;
}
function convolve(left, right) {
  const result = Array(left.length + right.length - 1).fill(0);
  left.forEach((a, i) =>
    right.forEach((b, j) => {
      result[i + j] += a * b;
    }),
  );
  return result;
}
function rationalLimitAtInfinity(numerator, denominator) {
  // Divide numerator and denominator by the highest denominator power.
  if (numerator.length < denominator.length) return 0;
  if (numerator.length === denominator.length)
    return numerator[0] / denominator[0];
  throw new Error("This fixture requires a finite rational-function limit.");
}
function geometricLimit(constant, coefficient, ratio) {
  // For |ratio| < 1, ratio^n tends to zero, independent of any finite sampling.
  if (!(Math.abs(ratio) < 1))
    throw new Error("The geometric-limit theorem's hypothesis fails.");
  return constant + coefficient * 0;
}
function affineRecurrenceLimit(initial, ratio, offset) {
  // Subtracting L = offset/(1-ratio) yields (a_n-L)=ratio^(n-1)(a_1-L).
  if (!(Math.abs(ratio) < 1))
    throw new Error("The recurrence convergence theorem's hypothesis fails.");
  const limit = offset / (1 - ratio);
  return geometricLimit(limit, initial - limit, ratio);
}
function leastStrictReciprocalThreshold(tolerance) {
  // 1/n is decreasing for n>0: check both the candidate and its predecessor.
  const candidate = Math.floor(1 / tolerance) + 1;
  if (!(
    1 / candidate < tolerance &&
    (candidate === 1 || 1 / (candidate - 1) >= tolerance)
  ))
    throw new Error("The strict reciprocal threshold is not minimal.");
  return candidate;
}

const fixtures = [];
function topic(subject, slug, cases) {
  for (const [number, expected] of cases)
    fixtures.push({
      subject,
      id: `${slug}-${String(number).padStart(2, "0")}`,
      expected,
    });
}

// Finite probability models: enumerate elementary outcomes or count equivalent
// permutations/subsets using their stated labels, order and repetition rules.
topic("probability", "sum-and-product-rules", [
  [1, countTuples(range(1, 5), 1, () => true) * range(1, 3).length],
  [2, range(1, 6).length + range(1, 4).length],
  [3, 26 ** 3],
  [4, range(1000, 9999).filter((n) => new Set(String(n)).size === 4).length],
  [5, 2 * 3 + 4 * 2],
  [
    6,
    countTuples(
      ["H", "T"],
      3,
      (coins) => coins.filter((coin) => coin === "H").length === 1,
    ),
  ],
  [8, 1 / (26 * 10)],
  [9, countTuples(range(1, 5), 3, ([first, , last]) => first !== last)],
  [10, 3 * 2 + 4 * 3],
]);
topic("probability", "permutations-and-combinations", [
  [1, [...permutations(range(1, 5))].length],
  [2, countTuples(range(1, 8), 3, (people) => new Set(people).size === 3)],
  [3, selections(range(1, 9), 4)],
  [4, [...permutations(range(2, 7))].length], // Fix person 1; clockwise orders distinguish reflections.
  [5, selections(range(1, 5), 2) * selections(range(1, 6), 3)],
  [6, arrangementsOfWord("MISSISSIPPI")],
  [
    7,
    selections(
      range(1, 8).filter((person) => person !== 1),
      3,
    ),
  ],
  [
    9,
    selections(
      range(1, 9),
      3,
      (balls) => balls.filter((ball) => ball <= 5).length === 2,
    ) / selections(range(1, 9), 3),
  ],
  [
    10,
    [...permutations(["A", "B", "C", "D", "E", "F"])].filter(
      (p) => Math.abs(p.indexOf("A") - p.indexOf("B")) === 1,
    ).length,
  ],
]);
let categoryProbability = 0;
for (const outcomes of tuples(["A", "B", "C"], 5))
  if (same(occupations(outcomes, ["A", "B", "C"]), [2, 2, 1]))
    categoryProbability += outcomes.reduce(
      (product, category) => product * { A: 0.5, B: 0.3, C: 0.2 }[category],
      1,
    );
topic("probability", "multinomial-coefficients", [
  [1, arrangementsOfWord("RRRBBBGG")],
  [2, arrangementsOfWord("xxyyyz")],
  [
    3,
    countTuples(["A", "B", "C"], 9, (teams) =>
      same(occupations(teams, ["A", "B", "C"]), [2, 3, 4]),
    ),
  ],
  [
    4,
    countTuples(["L", "M", "R"], 4, (boxes) =>
      same(occupations(boxes, ["L", "M", "R"]), [2, 1, 1]),
    ),
  ],
  [5, categoryProbability],
  [6, [...pairings(range(1, 6))].length],
  [7, arrangementsOfWord("aaaaabbbcc")],
  [
    9,
    countTuples(["A", "B", "C"], 10, (jobs) =>
      same(occupations(jobs, ["A", "B", "C"]), [4, 3, 3]),
    ),
  ],
  [
    10,
    countTuples(["A", "B", "C", "D"], 4, (draws) =>
      same(occupations(draws, ["A", "B", "C", "D"]), [2, 1, 1, 0]),
    ) /
      4 ** 4,
  ],
]);
topic("probability", "stars-and-bars", [
  [1, countTuples(range(0, 8), 3, (values) => sum(values) === 8)],
  [2, countTuples(range(1, 9), 4, (values) => sum(values) === 9)],
  [3, countTuples(range(2, 10), 3, (values) => sum(values) === 10)],
  [4, countTuples(range(0, 5), 3, (values) => sum(values) <= 5)],
  [5, countTuples(range(0, 6), 3, ([x, y, z]) => x <= 2 && x + y + z === 6)],
  [6, countTuples(range(0, 6), 4, (values) => sum(values) === 6)],
  [
    7,
    countTuples(
      range(0, 5),
      3,
      (values) =>
        sum(values) === 5 && values.filter((value) => value === 0).length === 1,
    ),
  ],
  [
    9,
    countTuples(
      range(0, 12),
      3,
      ([x, y, z]) => x >= 1 && y >= 2 && x + y + z === 12,
    ),
  ],
  [10, countTuples(range(1, 12), 3, ([x, y, z]) => x <= 5 && x + y + z === 12)],
]);
topic("probability", "inclusion-exclusion", [
  [1, 18 + 15 - 6],
  [2, range(1, 100).filter((n) => n % 2 === 0 || n % 3 === 0).length],
  [3, 40 - (20 + 15 - 7)],
  [
    4,
    range(1, 60).filter((n) => [2, 3, 5].some((divisor) => n % divisor === 0))
      .length,
  ],
  [
    5,
    [...permutations(range(1, 4))].filter((p) =>
      p.every((entry, index) => entry !== index + 1),
    ).length,
  ],
  [6, countTuples([1, 2], 3, (outputs) => new Set(outputs).size === 2)],
  [7, 12 - 4 + (10 - 4)],
  [9, countTuples(["A", "B", "C"], 5, (word) => new Set(word).size === 3)],
  [10, range(1, 200).filter((n) => (n % 4 === 0) !== (n % 6 === 0)).length],
]);
topic("probability", "pigeonhole-principle", [
  [1, 5 * (2 - 1) + 1],
  [2, 12 * (3 - 1) + 1],
  [3, Math.ceil(19 / 6)],
  [4, Math.ceil(17 / 8)],
  [6, Math.ceil(13 / 12)],
  [7, 4 * (5 - 1) + 1],
  [9, Math.ceil(31 / 5)],
]);

// Coordinate models use explicit matrix-vector products and invertible systems.
topic("linear-algebra", "vector-arithmetic-and-linear-combinations", [
  [1, subtract(scale(3, [2, -1, 3]), scale(2, [-1, 4, 2]))],
  [
    2,
    solve2(
      [
        [2, -1],
        [1, 1],
      ],
      [1, 5],
    ),
  ],
  [4, 3 * (4 / 2)],
  [
    5,
    apply(
      [
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
      ],
      [-2, 7, 1],
    ),
  ],
  [8, subtract([-2, 4, 1], scale(2, [3, -1, 2]))],
  [
    9,
    solve2(
      [
        [1, 3],
        [2, -1],
      ],
      [7, 0],
    ),
  ],
]);
topic("linear-algebra", "dot-products-norms-and-angles", [
  [1, dot([2, -3, 1], [4, 2, -5])],
  [2, Math.sqrt(dot([2, -3, 6], [2, -3, 6]))],
  [3, Math.hypot(...subtract([1, -2], [4, 2]))],
  [4, -(1 * 3 + 2 * -1) / 2],
  [
    5,
    (Math.acos(
      dot([1, 0], [1, Math.sqrt(3)]) /
        (Math.hypot(1, 0) * Math.hypot(1, Math.sqrt(3))),
    ) *
      180) /
      Math.PI,
  ],
  [6, projection([2, 3], [1, 1])],
  [9, subtract([4, 1], projection([4, 1], [2, -1]))],
]);
topic("linear-algebra", "matrix-arithmetic", [
  [
    2,
    matrixSubtract(
      [
        [1, -2],
        [3, 0],
      ].map((row) => scale(2, row)),
      [
        [4, 1],
        [-1, 2],
      ],
    ),
  ],
  [
    3,
    multiply(
      [
        [1, 2],
        [3, 4],
      ],
      [
        [2, -1],
        [0, 3],
      ],
    ),
  ],
  [
    4,
    apply(
      [
        [1, -2, 3],
        [0, 4, -1],
      ],
      [2, 1, -1],
    ),
  ],
  [
    5,
    transpose([
      [1, 2, 3],
      [-1, 0, 4],
    ]),
  ],
  [
    7,
    multiply(
      [
        [2, 1, -1],
        [0, 3, 4],
      ],
      [
        [1, 2],
        [-2, 0],
        [3, 1],
      ],
    )[0][1],
  ],
  [
    9,
    matrixSubtract(
      multiply(
        [
          [1, 1],
          [0, 1],
        ],
        [
          [1, 0],
          [2, 1],
        ],
      ),
      multiply(
        [
          [1, 0],
          [2, 1],
        ],
        [
          [1, 1],
          [0, 1],
        ],
      ),
    ),
  ],
  [
    10,
    transpose(
      multiply(
        [
          [1, 2],
          [0, -1],
        ],
        [
          [3, 0],
          [1, 2],
        ],
      ),
    ),
  ],
]);
topic("linear-algebra", "linear-transformations-in-coordinates", [
  [
    1,
    transpose([
      [1, 3],
      [-2, 4],
    ]),
  ],
  [
    2,
    apply(
      transpose([
        [1, 3],
        [-2, 4],
      ]),
      [3, -2],
    ),
  ],
  [
    4,
    apply(
      [
        [2, 0],
        [0, 3],
      ],
      apply(
        [
          [1, 1],
          [0, 1],
        ],
        [1, 2],
      ),
    ),
  ],
  [5, -2 * 3],
  [
    9,
    multiply(
      [
        [0, -1],
        [1, 0],
      ],
      [
        [1, 2],
        [0, 1],
      ],
    ),
  ],
  [
    10,
    (() => {
      const [a, b] = solve2(
        [
          [1, 1],
          [1, -1],
        ],
        [3, 1],
      );
      return add(scale(a, [3, 1]), scale(b, [1, 5]));
    })(),
  ],
]);
topic("linear-algebra", "rotations-reflections-projections-and-shears", [
  [
    1,
    apply(
      [
        [0, -1],
        [1, 0],
      ],
      [3, -2],
    ),
  ],
  [
    2,
    apply(
      [
        [0, 1],
        [1, 0],
      ],
      [-4, 7],
    ),
  ],
  [3, projection([4, -3], [1, 0])],
  [
    4,
    apply(
      [
        [1, 3],
        [0, 1],
      ],
      [-1, 2],
    ),
  ],
  [
    5,
    inverse2([
      [1, 2],
      [0, 1],
    ]),
  ],
  [6, projectionMatrix([1, 1])],
  [
    9,
    apply(
      [
        [0, -1],
        [1, 0],
      ],
      apply(
        [
          [1, 2],
          [0, 1],
        ],
        [1, 3],
      ),
    ),
  ],
]);
topic("linear-algebra", "affine-versus-linear-maps", [
  [
    2,
    add(
      apply(
        [
          [2, -1],
          [0, 3],
        ],
        [0, 0],
      ),
      [4, -2],
    ),
  ],
  [
    3,
    add(
      apply(
        [
          [2, 0],
          [0, 1],
        ],
        [4, 2],
      ),
      [1, -3],
    ),
  ],
  [4, 0], // F(0,0)=(0,k), so linearity forces and is sufficient for k=0.
  [
    5,
    apply(
      [
        [2, -1],
        [1, 1],
      ],
      subtract([3, 4], [1, 1]),
    ),
  ],
  [
    6,
    solve2(
      [
        [2, 0],
        [0, 1],
      ],
      subtract([11, 5], [3, -4]),
    ),
  ],
  [8, homogeneousMatrix(([x, y]) => [2 * x + y + 3, -y + 4])],
  [
    9,
    add(
      apply(
        [
          [3, 0],
          [0, 1],
        ],
        add(
          apply(
            [
              [1, 0],
              [0, 2],
            ],
            [2, 5],
          ),
          [1, -3],
        ),
      ),
      [0, 4],
    ),
  ],
]);

// Algebraic degree and geometric-limit arguments justify infinite limits; a
// long finite sample is deliberately not used as a proof of convergence.
topic("calculus", "function-composition-and-inverses", [
  [1, 2 * (2 ** 2 - 3) + 1],
  [2, (2 * 2 + 1) ** 2 - 3],
  [3, (11 + 4) / 5],
  [5, [(-1 - Math.sqrt(1 + 8)) / 2, (-1 + Math.sqrt(1 + 8)) / 2]], // Zeros of x²+x-2.
  [7, (2 + 4) / (1 - 4)], // y(x+1)=x-2 => x=(y+2)/(1-y).
]);
topic("calculus", "polynomial-and-rational-behavior", [
  [
    1,
    rootMultiplicity(
      convolve(
        convolve(convolve([1, -2], [1, -2]), [1, -2]),
        convolve([1, 1], [1, 1]),
      ),
      2,
    ),
  ],
  [3, rationalLimitAtInfinity([3, 0, 1], [2, 0, -5])],
  [4, [3, polynomialAt(divideLinear([1, 0, -9], 3).slice(0, -1), 3)]],
  [6, rationalLimitAtInfinity([5, 1], [1, 0, 2])],
  [7, divideLinear([1, -4, 7], 2)],
  [9, polynomialAt(divideLinear([1, 0, -4], 2).slice(0, -1), 2) / (2 + 3)],
]);
topic("calculus", "exponential-and-logarithmic-functions", [
  [1, range(-10, 10).find((power) => 2 ** power === 32)],
  [2, Math.log(Math.exp(3))],
  [3, Math.log(Math.exp(4)) + Math.log(Math.exp(-1))],
  [5, 2 ** (9 / 3)],
  [6, 1 + 3 ** 2],
  [8, 50 * (200 / 50) ** (3 / 2)],
  [9, Math.sqrt(15 + 1)], // (x-1)(x+1)=15; x>1 eliminates the negative root.
]);
topic("calculus", "trigonometric-functions-and-identities", [
  [1, 150 / 180],
  [2, Math.sin(Math.PI / 6)],
  [3, -Math.sqrt(1 - (3 / 5) ** 2)],
  [4, Math.abs(3)],
  [5, (2 * Math.PI) / Math.abs(2) / Math.PI],
  [6, [0, 1].map((k) => (Math.PI / 2 + k * Math.PI) / Math.PI)],
  [8, 2 * (3 / 5) * (4 / 5)],
  [
    9,
    (() => {
      const a = Math.asin(Math.sqrt(1 / 2));
      return [a, Math.PI - a, Math.PI + a, 2 * Math.PI - a].map(
        (angle) => angle / Math.PI,
      );
    })(),
  ],
]);
topic("calculus", "parametric-and-polar-curves", [
  [1, [2 * 3 - 1, 3 ** 2 + 1]],
  [2, [2 * Math.cos(Math.PI / 2), 2 * Math.sin(Math.PI / 2)]],
  [3, Math.hypot(3, 4)],
  [6, [Math.abs(3), Math.abs(2)]],
  [7, [6 / 2, 0, Math.abs(6 / 2)]], // Complete the square: x²+y²=6x.
  [9, (3 * (2 * Math.PI - 0)) / (2 * Math.PI)],
  [10, [-4 * Math.cos(Math.PI), -4 * Math.sin(Math.PI)]],
]);
topic("calculus", "sequences-and-informal-limiting-behavior", [
  [1, 2 * 4 ** 2 - 1],
  [2, iterate(3, (a) => 2 * a - 1, 2)],
  [3, rationalLimitAtInfinity([5, 2], [2, 1])],
  [4, geometricLimit(7, 3, 1 / 4)],
  [7, leastStrictReciprocalThreshold(0.05)],
  [8, affineRecurrenceLimit(0, 1 / 3, 4)],
  [10, 1 / (Math.sqrt(1 + 0) + 1)], // Divide by n>0; 1/n→0 and sqrt is continuous at 1.
]);

topic("real-analysis", "propositions-quantifiers-and-negation", [
  [2, [-2, -1, 0, 1, 2].filter((x) => x * x < 2).length],
  [7, Math.abs(0)], // |x|≥0 for all reals, and x=0 violates x²≥1.
]);
topic("real-analysis", "direct-contrapositive-and-contradiction-proofs", [
  [2, range(1, 10).find((n) => !(n ** 2 > 2 * n))],
  [
    5,
    sum(
      convolve([2, 1], [2, 1])
        .slice(0, -1)
        .map((coefficient) => coefficient / 2),
    ),
  ],
]);
topic("real-analysis", "induction-and-recursive-arguments", [
  [1, sum(range(1, 12))],
  [2, sum(range(0, 4).map((power) => 2 ** power))],
  [3, iterate(2, (a) => 2 * a + 3, 2)],
  [5, iterate(1, (a) => 3 * a, 4)],
  [7, 2 + 3], // Substitute n=1 into a_n=c*2^(n-1)-3.
  [9, fibonacci(0, 1, 7)],
]);
topic("real-analysis", "sets-functions-images-and-preimages", [
  [1, new Set([-2, -1, 0, 1, 2].map((x) => x * x)).size],
  [2, [3, 7].map((y) => (y - 1) / 2)],
  [3, [0 ** 2, Math.max((-1) ** 2, 2 ** 2)]], // x=0 is the stationary minimum; endpoints determine maximum.
  [7, 0], // Every real square is nonnegative, so a negative target has no real preimage.
]);
topic("real-analysis", "countability-and-diagonal-arguments", [
  [2, countTuples([false, true], 5, () => true)],
  [
    4,
    range(2, 5).flatMap((diagonal) =>
      range(1, diagonal - 1).map((i) => [i, diagonal - i]),
    )[4],
  ],
  [6, [0, 1, 1, 0].map((bit) => 1 - bit)],
]);
topic("real-analysis", "suprema-infima-and-order", [
  [1, 1], // 1 bounds [0,1); every smaller bound fails by a point between it and 1.
  [2, 0], // All 1/n>0; for epsilon>0 choose integer n>1/epsilon, so no positive lower bound works.
  [4, [Math.min(-3, 2, 7), Math.max(-3, 2, 7)]],
  [5, 4 + 3], // Translation carries the least-upper-bound approximation property to sup S+3.
  [6, [-2 * 5, -2 * -2]], // Negative scaling reverses order and swaps extremal bounds.
  [8, 2 - 3 / 1], // n>=1 makes 3/n<=3; n=1 attains the lower bound.
]);

topic("discrete-math", "propositional-and-predicate-logic", [
  [2, countTuples([false, true], 4, () => true)],
  [3, [0, 1, 2, 3].filter((x) => x ** 2 === x).length],
  [6, range(0, 10).find((n) => !(n ** 2 > n))],
  [
    7,
    range(2, 10).find(
      (n) => n % 2 === 0 && range(2, n - 1).every((d) => n % d !== 0),
    ),
  ],
]);
topic("discrete-math", "truth-tables-and-logical-equivalence", [
  [1, countTuples([false, true], 2, ([p, q]) => p || q)],
  [2, countTuples([false, true], 2, ([p, q]) => p !== q)],
  [3, countTuples([false, true], 2, ([p, q]) => (!p || q) && (!q || p))],
  [6, countTuples([false, true], 3, ([p, q, r]) => p && (q || r))],
  [7, countTuples([false, true], 3, ([p, q]) => !p || q)],
]);
topic("discrete-math", "quantifiers-and-nested-negation", [
  [4, countTuples([1, 2, 3], 2, ([x, y]) => x < y)],
  [7, countTuples([1, 2], 2, ([x, y]) => x <= y)],
  [9, leastStrictReciprocalThreshold(1 / 10)],
]);
topic("discrete-math", "direct-contrapositive-and-contradiction-proofs", [
  [5, 5 * 3],
  [6, range(1, 20).find((n) => n % 2 === 0 && n % 4 !== 0)],
]);
topic("discrete-math", "induction-and-strong-induction", [
  [1, sum(range(1, 20))],
  [2, sum(range(1, 12).map((n) => 2 * n - 1))],
  [4, 3], // A step adding 3 requires a base representative for each of its three residue classes.
  [5, iterate(2, (a) => 3 * a, 4)],
  [8, (7 ** 5 - 1) / 6],
  [9, fibonacci(1, 1, 6)],
]);
topic("discrete-math", "invariants-and-extremal-arguments", [
  [4, gcd(252, 105)],
  [5, sum([1, 2, 3])],
  [8, 20 / 1], // Nonnegative potential permits at most floor(initial/minimum drop) moves.
  [9, gcd(132, 84)],
]);

function close(actual, expected) {
  if (Array.isArray(expected))
    return (
      Array.isArray(actual) &&
      actual.length === expected.length &&
      actual.every((entry, i) => close(entry, expected[i]))
    );
  return (
    typeof actual === "number" &&
    Number.isFinite(actual) &&
    Number.isFinite(expected) &&
    Math.abs(actual - expected) <= 1e-12 * Math.max(1, Math.abs(expected))
  );
}

/** Return counts only after checking coverage, bound prompts, shapes and keys. */
export function verifyOriginalNumericAnswers(banks, assert) {
  const actual = new Map();
  for (const [subject, bank] of banks)
    for (const lesson of bank.lessons ?? [])
      for (const question of lesson.questions ?? [])
        if (["number", "vector", "matrix"].includes(question.kind))
          actual.set(`${subject}:${question.id}`, question);
  const seen = new Set(),
    bySubject = {};
  for (const { subject, id, expected } of fixtures) {
    const key = `${subject}:${id}`,
      question = actual.get(key);
    assert(!seen.has(key), `${key}: duplicate independent arithmetic fixture`);
    seen.add(key);
    assert(
      Boolean(question),
      `${key}: independent fixture no longer targets an original numeric question`,
    );
    if (!question) continue;
    assert(
      prompts[key] === question.prompt,
      `${key}: prompt changed; independently review its arithmetic fixture and exact prompt binding`,
    );
    assert(
      close(question.answer, expected),
      `${key}: independently computed ${JSON.stringify(expected)} differs from stored ${JSON.stringify(question.answer)}`,
    );
    bySubject[subject] = (bySubject[subject] ?? 0) + 1;
  }
  for (const key of actual.keys())
    assert(
      seen.has(key),
      `${key}: original numeric question lacks an independent arithmetic fixture`,
    );
  for (const key of Object.keys(prompts))
    assert(seen.has(key), `${key}: obsolete independent prompt binding`);
  assert(
    Object.keys(prompts).length === seen.size,
    "Every independent arithmetic fixture needs one exact prompt binding",
  );
  return { count: seen.size, bySubject };
}
