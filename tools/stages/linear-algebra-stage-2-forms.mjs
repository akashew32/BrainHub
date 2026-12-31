/**
 * Independent exact models for the reviewed linear-algebra stage-two forms.
 * No bank, stored key, solution, application grader or I/O is imported.
 * Full prompt and option literals bind the separately reviewed conditions.
 * Rational elimination, normalization, reconstruction and triangular solves
 * compute numerical expectations; choice rationales record editorial review.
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
  const factor = gcd(n, d);
  return [n / factor, d / factor];
}
const asQ = (x) =>
  Array.isArray(x) && x.length === 2 && typeof x[0] === "bigint" ? x : Q(x);
const add = (a, b) => Q(a[0] * b[1] + b[0] * a[1], a[1] * b[1]);
const neg = (a) => [-a[0], a[1]];
const sub = (a, b) => add(a, neg(b));
const mul = (a, b) => Q(a[0] * b[0], a[1] * b[1]);
const div = (a, b) => Q(a[0] * b[1], a[1] * b[0]);
const same = (a, b) => a[0] * b[1] === b[0] * a[1];
const value = (a) => Number(a[0]) / Number(a[1]);
const text = (a) =>
  a[1] === 1n ? String(a[0]) : String(a[0]) + "/" + String(a[1]);
const numbers = (row) => row.map((x) => value(asQ(x)));
const numericMatrix = (matrix) => matrix.map(numbers);
function rowAdd(target, source, multiplier) {
  return target.map((x, i) => add(asQ(x), mul(multiplier, asQ(source[i]))));
}
function rref(raw) {
  const a = raw.map((row) => row.map(asQ));
  let next = 0;
  for (let column = 0; column < a[0].length && next < a.length; column++) {
    const pivot = a.findIndex((row, i) => i >= next && row[column][0] !== 0n);
    if (pivot < 0) continue;
    [a[next], a[pivot]] = [a[pivot], a[next]];
    const scale = a[next][column];
    a[next] = a[next].map((x) => div(x, scale));
    for (let row = 0; row < a.length; row++) {
      if (row === next || a[row][column][0] === 0n) continue;
      const amount = neg(a[row][column]);
      a[row] = rowAdd(a[row], a[next], amount);
    }
    next++;
  }
  return a;
}
const rank = (matrix) =>
  rref(matrix).filter((row) => row.some((x) => x[0] !== 0n)).length;
const pivotColumns = (matrix) =>
  matrix
    .map((row) => row.findIndex((x) => asQ(x)[0] !== 0n) + 1)
    .filter((x) => x > 0);
function solve(matrix, rhs) {
  const width = matrix[0].length;
  const reduced = rref(matrix.map((row, i) => [...row, rhs[i]]));
  check(
    !reduced.some(
      (row) =>
        row.slice(0, width).every((x) => x[0] === 0n) && row[width][0] !== 0n,
    ),
    "Inconsistent model system",
  );
  const result = Array(width);
  for (const row of reduced) {
    const pivot = row.slice(0, width).findIndex((x) => x[0] !== 0n);
    if (pivot >= 0) result[pivot] = row[width];
  }
  check(
    result.every(Boolean) && result.filter(Boolean).length === width,
    "Unique model solution required",
  );
  return result;
}
function matrixVector(matrix, vector) {
  return matrix.map((row) =>
    row.reduce((total, x, i) => add(total, mul(asQ(x), asQ(vector[i]))), Q(0)),
  );
}
function equalVectors(a, b) {
  return a.length === b.length && a.every((x, i) => same(asQ(x), asQ(b[i])));
}
function recoverFreeCoordinates() {
  const [s, t] = solve(
    [
      [2, -1],
      [0, 3],
    ],
    [3, 3],
  );
  const result = [Q(2), s, Q(-1), t];
  check(
    equalVectors(
      matrixVector(
        [
          [1, 2, 0, -1],
          [0, 0, 1, 3],
        ],
        result,
      ),
      [5, 2],
    ),
    "Recovered vector must solve the reduced equations",
  );
  return numbers(result);
}
function canonicalFreeDirections(vectors, free) {
  const pattern = free.map((index) => vectors.map((v) => v[index]));
  return free.map((_, j) => {
    const coefficients = solve(
      pattern,
      free.map((_, k) => (j === k ? 1 : 0)),
    );
    const direction = vectors[0].map((_, i) =>
      vectors.reduce(
        (total, v, k) => add(total, mul(coefficients[k], asQ(v[i]))),
        Q(0),
      ),
    );
    check(
      free.every((index, k) => same(direction[index], Q(j === k ? 1 : 0))),
      "Unit free pattern required",
    );
    return numbers(direction);
  });
}
function affineContinuation(matrix, rhs, p, q) {
  check(
    equalVectors(matrixVector(matrix, p), rhs) &&
      equalVectors(matrixVector(matrix, q), rhs),
    "Both endpoints must be solutions",
  );
  const result = p.map((x, i) =>
    add(asQ(x), mul(Q(2), sub(asQ(q[i]), asQ(x)))),
  );
  check(
    equalVectors(matrixVector(matrix, result), rhs),
    "Affine continuation must retain the same right-hand side",
  );
  return numbers(result);
}
const permuteRows = (matrix, order) =>
  order.map((index) => matrix[index].map(asQ));
function triangularSolve(raw, rhs, lower) {
  const matrix = raw.map((row) => row.map(asQ)),
    result = rhs.map(asQ),
    n = matrix.length;
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++)
      if ((lower && j > i) || (!lower && j < i))
        check(matrix[i][j][0] === 0n, "Triangular structure required");
  for (let step = 0; step < n; step++) {
    const i = lower ? step : n - 1 - step;
    let residual = asQ(rhs[i]);
    for (let j = 0; j < n; j++)
      if (lower ? j < i : j > i)
        residual = sub(residual, mul(matrix[i][j], result[j]));
    result[i] = div(residual, matrix[i][i]);
  }
  return result;
}
function lowerMatrixSolve(lower, rhs) {
  const columns = rhs[0].map((_, j) =>
    triangularSolve(
      lower,
      rhs.map((row) => row[j]),
      true,
    ),
  );
  return rhs.map((_, i) => columns.map((column) => column[i]));
}
function permutedTriangularSolve(lower, upper, rhs, order) {
  const permuted = order.map((index) => rhs[index]);
  const intermediate = triangularSolve(lower, permuted, true);
  const solution = triangularSolve(upper, intermediate, false);
  check(
    equalVectors(matrixVector(lower, matrixVector(upper, solution)), permuted),
    "PA=LU reconstruction must equal Pb",
  );
  return numbers(solution);
}
function isRef(raw) {
  let previous = -1,
    zeroSeen = false;
  for (const row of raw) {
    const pivot = row.findIndex((x) => asQ(x)[0] !== 0n);
    if (pivot < 0) {
      zeroSeen = true;
      continue;
    }
    if (zeroSeen || pivot <= previous) return false;
    previous = pivot;
  }
  return true;
}
function isRref(raw) {
  if (!isRef(raw)) return false;
  return raw.every((row, i) => {
    const pivot = row.findIndex((x) => asQ(x)[0] !== 0n);
    return (
      pivot < 0 ||
      (same(asQ(row[pivot]), Q(1)) &&
        raw.every((other, j) => i === j || asQ(other[pivot])[0] === 0n))
    );
  });
}
function rhsCorrectionReview() {
  const result = rowAdd([1, -1, 1], [1, 1, 3], Q(-1));
  check(equalVectors(result, [0, -2, -2]), "Complete augmented subtraction");
  return (
    "The right-hand side must also change to $" +
    text(result[2]) +
    "$; leaving it at $1$ changes the system."
  );
}
function refStatusReview() {
  const matrix = [
    [0, 2, -4],
    [0, 0, 3],
    [0, 0, 0],
  ];
  check(isRef(matrix) && !isRref(matrix), "Nonunit echelon matrix");
  return "It is in REF but not RREF: its leading entries are not all one, and column 3 has a nonzero entry above its pivot.";
}
function differentReducedReview() {
  const r = [
      [1, 0, 2],
      [0, 1, -1],
    ],
    s = [
      [1, 0, 3],
      [0, 1, -1],
    ];
  check(
    isRref(r) && isRref(s) && !equalVectors(r[0], s[0]),
    "Both displayed forms are reduced and unequal",
  );
  return "Both displayed matrices are RREF, but they cannot both be valid final RREF reductions of the same input.";
}
function freeCountReview() {
  const matrix = [
    [1, 0, 0, -2],
    [0, 1, 0, 1],
    [0, 0, 1, 0],
  ];
  check(
    matrix[0].length - rank(matrix) === 1,
    "One unconstrained real coordinate",
  );
  return "The two vectors are valid examples, but there are infinitely many solutions because the free coordinate x4 ranges over all real numbers.";
}
function zeroSolutionReview() {
  check(
    equalVectors(
      matrixVector(
        [
          [2, -1],
          [0, 3],
        ],
        [0, 0],
      ),
      [0, 0],
    ),
    "Zero input has zero image",
  );
  return "The right-hand side is zero, so the system is homogeneous.";
}
function differenceReview() {
  check(
    same(add(Q(1), Q(1)), Q(2)) && same(sub(Q(1), Q(1)), Q(0)),
    "Linear-combination right-hand-side coefficients",
  );
  return "The sum solves $Az=2b$, while $x-y$ solves $Az=0$; use the difference for a homogeneous solution.";
}
function rankMismatchReview() {
  check(
    rank([
      [1, 2, 3],
      [2, 4, 7],
    ]) -
      rank([
        [1, 2],
        [2, 4],
      ]) ===
      1,
    "A contradictory added column increases rank by one",
  );
  return "The augmented rank is exactly one larger than the coefficient rank.";
}
function permutedRhsReview() {
  const rhs = [2, -1, 4],
    image = [2, 0, 1].map((index) => rhs[index]);
  return "$(" + image.join(",") + ")$";
}

export const numericModels = [];
numericModels.push({
  id: "gaussian-and-gauss-jordan-elimination-01--alt-01",
  prompt:
    "An augmented row log records $R_2\\leftarrow R_2+3R_1$. The unchanged row is $R_1=(1,2,-1,4)$ and the resulting row is $(2,-1,7,5)$, with the last entry the right-hand side. Recover the original four-entry $R_2$.",
  expected: numbers(rowAdd([2, -1, 7, 5], [1, 2, -1, 4], Q(-3))),
});
numericModels.push({
  id: "gaussian-and-gauss-jordan-elimination-02--alt-01",
  prompt:
    "A pivot row is $R_1=(4,-2,6)$. A log says $R_{2,\\mathrm{new}}=R_{2,\\mathrm{old}}-\\ell R_1=(0,5,-1)$. The second entry of $R_{2,\\mathrm{old}}$ was $-1$. Find the elimination multiplier $\\ell$.",
  expected: value(div(sub(Q(-1), Q(5)), Q(-2))),
});
numericModels.push({
  id: "gaussian-and-gauss-jordan-elimination-04--alt-01",
  prompt:
    "A forward-elimination log applies $R_2\\leftarrow R_2-2R_1$ and $R_3\\leftarrow R_3+R_1$, both using the unchanged first augmented row. Its output is $\\begin{pmatrix}1&-1&2&3\\\\0&3&-2&1\\\\0&4&1&-5\\end{pmatrix}$. Recover the entire original three-by-four augmented matrix.",
  expected: numericMatrix([
    [1, -1, 2, 3],
    rowAdd([0, 3, -2, 1], [1, -1, 2, 3], Q(2)),
    rowAdd([0, 4, 1, -5], [1, -1, 2, 3], Q(-1)),
  ]),
});
numericModels.push({
  id: "row-echelon-and-reduced-row-echelon-form-03--alt-01",
  prompt:
    "An unknown two-by-three matrix A is obtained from $B=\\begin{pmatrix}1&2&1\\\\0&1&3\\end{pmatrix}$ by a finite sequence of valid elementary row operations. Without knowing that sequence, enter the RREF of A.",
  expected: numericMatrix(
    rref([
      [1, 2, 1],
      [0, 1, 3],
    ]),
  ),
});
numericModels.push({
  id: "row-echelon-and-reduced-row-echelon-form-05--alt-01",
  prompt:
    "A real three-by-five coefficient matrix has an RREF whose free columns are exactly columns 1 and 4. List all its pivot-column indices in increasing order, using indices starting at 1.",
  expected: pivotColumns(
    rref([
      [0, 1, 0, 2, 0],
      [0, 0, 1, -3, 0],
      [0, 0, 0, 0, 1],
    ]),
  ),
});
numericModels.push({
  id: "pivot-and-free-variables-01--alt-01",
  prompt:
    "A consistent real linear system has six unknowns and exactly two free coordinates. How many coefficient pivots must it have?",
  expected: 6 - 2,
});
numericModels.push({
  id: "pivot-and-free-variables-02--alt-01",
  prompt:
    "A reduced system is $x_1+2x_2-x_4=5$ and $x_3+3x_4=2$. You are told that a solution has pivot coordinates $x_1=2$ and $x_3=-1$. Recover the full vector $[x_1,x_2,x_3,x_4]$.",
  expected: recoverFreeCoordinates(),
});
numericModels.push({
  id: "pivot-and-free-variables-04--alt-01",
  prompt:
    "A homogeneous solution space is spanned by $u=(0,2,1,1)$ and $v=(-3,1,2,2)$. Its free coordinates are columns 2 and 4. Return the canonical special directions as rows: first the vector with free-coordinate pattern $(1,0)$, then the vector with pattern $(0,1)$.",
  expected: canonicalFreeDirections(
    [
      [0, 2, 1, 1],
      [-3, 1, 2, 2],
    ],
    [1, 3],
  ),
});
numericModels.push({
  id: "homogeneous-and-nonhomogeneous-systems-03--alt-01",
  prompt:
    "For $A=\\begin{pmatrix}1&1&0\\\\0&1&1\\end{pmatrix}$ and $b=(3,1)$, two solutions are $p=(2,1,0)$ and $q=(3,0,1)$. Starting at p, move twice by the displacement from p to q. Enter the resulting solution vector.",
  expected: affineContinuation(
    [
      [1, 1, 0],
      [0, 1, 1],
    ],
    [3, 1],
    [2, 1, 0],
    [3, 0, 1],
  ),
});
numericModels.push({
  id: "homogeneous-and-nonhomogeneous-systems-06--alt-01",
  prompt:
    "Solve the homogeneous equations $x_1-2x_2+x_3=0$ and $x_2-3x_3=0$, with the additional specified value $x_1-2x_3=12$. Enter all three coordinates.",
  expected: numbers(
    solve(
      [
        [1, -2, 1],
        [0, 1, -3],
        [1, 0, -2],
      ],
      [0, 0, 12],
    ),
  ),
});
numericModels.push({
  id: "rank-and-consistency-01--alt-01",
  prompt:
    "A matrix has three rows $r_1=2r_3$ and $r_2=-r_3$, where $r_3$ is nonzero. What is its rank?",
  expected: rank([
    [2, -4, 6],
    [-1, 2, -3],
    [1, -2, 3],
  ]),
});
numericModels.push({
  id: "rank-and-consistency-03--alt-01",
  prompt:
    "The first two coefficient rows of a three-equation, two-unknown real system are $(1,0)$ and $(0,1)$. An exact audit says its consistent right-hand-side triples $(s,t,u)$ are precisely those satisfying $-2s+3t+u=0$. Recover the third coefficient row, listing its two entries.",
  expected: [-2, 3].map((coefficient) => value(div(neg(Q(coefficient)), Q(1)))),
});
numericModels.push({
  id: "rank-and-consistency-06--alt-01",
  prompt:
    "The coefficient rows of a four-equation system are $(1,2)$, $(0,1)$, $(1,3)$ and $(2,3)$. The last two right-hand sides are 5 and 1. Recover the first two right-hand sides $[b_1,b_2]$ required for consistency.",
  expected: numbers(
    solve(
      [
        [1, 1],
        [2, -1],
      ],
      [5, 1],
    ),
  ),
});
numericModels.push({
  id: "lu-factorization-01--alt-01",
  prompt:
    "Without exchanges or row rescaling, a forward-elimination log clears the first entry below a pivot using $R_2\\leftarrow R_2+(3/2)R_1$. What entry $\\ell_{21}$ is stored in the unit-lower factor L?",
  expected: value(neg(Q(3, 2))),
});
numericModels.push({
  id: "lu-factorization-02--alt-01",
  prompt:
    "Let $A=\\begin{pmatrix}4&5\\\\2&1\\end{pmatrix}$, let P interchange its two rows, and let $L=\\begin{pmatrix}1&0\\\\2&1\\end{pmatrix}$. Under $PA=LU$, enter U, with no pivot-row normalization.",
  expected: numericMatrix(
    lowerMatrixSolve(
      [
        [1, 0],
        [2, 1],
      ],
      permuteRows(
        [
          [4, 5],
          [2, 1],
        ],
        [1, 0],
      ),
    ),
  ),
});
numericModels.push({
  id: "lu-factorization-05--alt-01",
  prompt:
    "Use $PA=LU$, where $P(b_1,b_2,b_3)=(b_3,b_1,b_2)$, $L=\\begin{pmatrix}1&0&0\\\\-1&1&0\\\\2&0&1\\end{pmatrix}$ and $U=\\begin{pmatrix}2&1&0\\\\0&3&1\\\\0&0&2\\end{pmatrix}$. For $b=(4,1,5)$, solve $Ax=b$ and enter the three coordinates.",
  expected: permutedTriangularSolve(
    [
      [1, 0, 0],
      [-1, 1, 0],
      [2, 0, 1],
    ],
    [
      [2, 1, 0],
      [0, 3, 1],
      [0, 0, 2],
    ],
    [4, 1, 5],
    [2, 0, 1],
  ),
});
export const choiceModels = [];
choiceModels.push({
  id: "gaussian-and-gauss-jordan-elimination-05--alt-01",
  prompt:
    "The equations are $x+y=3$ and $x-y=1$. A learner subtracts the first coefficient row from the second, obtaining $(0,-2)$, but keeps the second right-hand side equal to $1$. Why is this not a solution-preserving augmented row replacement?",
  choices: [
    "Any row replacement involving a negative coefficient destroys reversibility.",
    "Right-hand sides are never involved in row operations.",
    "The right-hand side must also change to $-2$; leaving it at $1$ changes the system.",
    "Subtracting two different rows always removes every solution.",
  ],
  expected: rhsCorrectionReview(),
  rationale:
    "The complete subtraction has right-hand side 1-3=-2; retaining 1 changes an equation and rejects the original solution.",
});
choiceModels.push({
  id: "row-echelon-and-reduced-row-echelon-form-01--alt-01",
  prompt:
    "Consider $\\begin{pmatrix}0&2&-4\\\\0&0&3\\\\0&0&0\\end{pmatrix}$. Which description of its echelon status is correct?",
  choices: [
    "It is in REF but not RREF: its leading entries are not all one, and column 3 has a nonzero entry above its pivot.",
    "It is RREF because zeros below leading entries are the only reduced conditions.",
    "It is not REF because its first column is entirely zero.",
    "It is not REF because any zero row is forbidden.",
  ],
  expected: refStatusReview(),
  rationale:
    "The leading columns increase from two to three and the zero row is last. Reduced form additionally needs unit pivots and zeros above them.",
});
choiceModels.push({
  id: "row-echelon-and-reduced-row-echelon-form-07--alt-01",
  prompt:
    "Two logs claim to reduce the same two-by-three matrix completely to $R=\\begin{pmatrix}1&0&2\\\\0&1&-1\\end{pmatrix}$ and $S=\\begin{pmatrix}1&0&3\\\\0&1&-1\\end{pmatrix}$. What can be concluded without knowing the original matrix?",
  choices: [
    "Both logs must be valid, because different pivot choices always give different RREF matrices.",
    "The original matrix must have been square and invertible.",
    "The two different canonical outputs show that RREF is not unique.",
    "Both displayed matrices are RREF, but they cannot both be valid final RREF reductions of the same input.",
  ],
  expected: differentReducedReview(),
  rationale:
    "The two matrices are individually reduced but unequal; the uniqueness theorem forbids both as valid canonical reductions of one input.",
});
choiceModels.push({
  id: "pivot-and-free-variables-05--alt-01",
  prompt:
    "A consistent real reduced system is $x_1-2x_4=1$, $x_2+x_4=0$, $x_3=2$. A learner lists the solutions with $x_4=0$ and $x_4=1$ and claims that these are the only two. Which conclusion is correct?",
  choices: [
    "There are exactly two solutions because three pivots leave two permitted choices.",
    "The two vectors are valid examples, but there are infinitely many solutions because the free coordinate x4 ranges over all real numbers.",
    "The system has no solutions because one coefficient column has no pivot.",
    "The two displayed choices exhaust the solutions because all free coordinates must be zero or one.",
  ],
  expected: freeCountReview(),
  rationale:
    "The three coefficient pivots leave one real free coordinate, so its two sampled values cannot exhaust the infinite solution family.",
});
choiceModels.push({
  id: "homogeneous-and-nonhomogeneous-systems-01--alt-01",
  prompt:
    "For a real matrix A and a right-hand side b, substituting the zero vector into $Ax=b$ succeeds. What must be true about this system?",
  choices: [
    "The right-hand side is zero, so the system is homogeneous.",
    "A must be square and invertible.",
    "Every vector necessarily solves the system.",
    "The system must have a nonzero right-hand side.",
  ],
  expected: zeroSolutionReview(),
  rationale:
    "Matrix multiplication sends zero to zero, so success of the zero vector forces the right-hand side to be zero; no invertibility follows.",
});
choiceModels.push({
  id: "homogeneous-and-nonhomogeneous-systems-04--alt-01",
  prompt:
    "Two vectors satisfy $Ax=b$ and $Ay=b$ for a nonzero real vector b. A learner claims x+y solves the homogeneous equation because both vectors solve the original system. Which correction is valid?",
  choices: [
    "The sum and the difference always solve the homogeneous equation, even for nonzero b.",
    "The sum solves $Az=0$, while the difference solves $Az=2b$.",
    "The sum solves $Az=2b$, while $x-y$ solves $Az=0$; use the difference for a homogeneous solution.",
    "No linear combination of the two vectors can solve a homogeneous equation.",
  ],
  expected: differenceReview(),
  rationale:
    "The sum has right-hand-side coefficient two and the difference coefficient zero. The assumed nonzero real b makes only the latter homogeneous.",
});
choiceModels.push({
  id: "rank-and-consistency-02--alt-01",
  prompt:
    "Valid elimination of a real augmented system produces a row with all coefficient entries zero and a nonzero right-hand side. Which relationship between the two ranks is forced?",
  choices: [
    "The augmented rank is one smaller than the coefficient rank.",
    "The two ranks must be equal because row operations preserve rank.",
    "The augmented rank must be at least two larger than the coefficient rank.",
    "The augmented rank is exactly one larger than the coefficient rank.",
  ],
  expected: rankMismatchReview(),
  rationale:
    "A contradiction certifies that the extra right-hand-side column increases rank. A single extra column can increase it only by one.",
});
choiceModels.push({
  id: "lu-factorization-06--alt-01",
  prompt:
    "A factorization uses $PA=LU$ with $P(b_1,b_2,b_3)=(b_3,b_1,b_2)$. For $b=(2,-1,4)$, which right-hand side belongs in the first triangular system $Ly=\\ ?$?",
  choices: ["$(2,-1,4)$", "$(4,2,-1)$", "$(-1,4,2)$", "$(-4,-2,1)$"],
  expected: permutedRhsReview(),
  rationale:
    "The stated permutation selects original coordinates three, one and two, producing (4,2,-1); its inverse is different.",
});
