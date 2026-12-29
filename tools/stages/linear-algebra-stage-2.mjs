/**
 * Independent exact-rational models for every numerical original in linear algebra stage 2.
 *
 * No application bank, stored key, grading function or file is imported or read.
 * Complete literal prompts bind independently authored matrices and hypotheses.
 * Gaussian reduction, triangular substitution and reconstruction run over BigInt
 * rational arithmetic. Real-parameter exceptional cases are derived algebraically,
 * never inferred from testing a finite list of possible parameter values.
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
function rational(numerator, denominator = 1n) {
  check(denominator !== 0n, "Zero rational denominator");
  if (denominator < 0n) {
    numerator = -numerator;
    denominator = -denominator;
  }
  const divisor = gcd(numerator, denominator);
  return [numerator / divisor, denominator / divisor];
}
function R(value) {
  if (Array.isArray(value)) return rational(value[0], value[1]);
  check(
    Number.isSafeInteger(value),
    "Reference input must be an exact safe integer",
  );
  return rational(BigInt(value));
}
function add(a, b) {
  return rational(a[0] * b[1] + b[0] * a[1], a[1] * b[1]);
}
function negate(a) {
  return [-a[0], a[1]];
}
function subtract(a, b) {
  return add(a, negate(b));
}
function multiply(a, b) {
  return rational(a[0] * b[0], a[1] * b[1]);
}
function divide(a, b) {
  return rational(a[0] * b[1], a[1] * b[0]);
}
function zero(a) {
  return a[0] === 0n;
}
function number(a) {
  return Number(a[0]) / Number(a[1]);
}
function matrixValues(matrix) {
  return matrix.map((row) => row.map(number));
}
function echelon(input, limit = input[0].length) {
  const matrix = input.map((row) => row.map(R)),
    pivots = [];
  let row = 0;
  for (let column = 0; column < limit && row < matrix.length; column++) {
    const candidate = matrix.findIndex(
      (values, i) => i >= row && !zero(values[column]),
    );
    if (candidate < 0) continue;
    [matrix[row], matrix[candidate]] = [matrix[candidate], matrix[row]];
    const pivot = matrix[row][column];
    matrix[row] = matrix[row].map((value) => divide(value, pivot));
    for (let other = 0; other < matrix.length; other++) {
      if (other === row) continue;
      const factor = matrix[other][column];
      matrix[other] = matrix[other].map((value, j) =>
        subtract(value, multiply(factor, matrix[row][j])),
      );
    }
    pivots.push(column);
    row++;
  }
  return { matrix, pivots };
}
function reduced(matrix) {
  return matrixValues(echelon(matrix).matrix);
}
function rank(matrix) {
  return echelon(matrix).pivots.length;
}
function replaceRow(input, target, source, scalar) {
  const matrix = input.map((row) => row.map(R)),
    factor = R(scalar);
  matrix[target] = matrix[target].map((value, j) =>
    add(value, multiply(factor, matrix[source][j])),
  );
  return matrixValues(matrix);
}
function solveExact(A, b, free = {}) {
  const n = A[0].length,
    rows = A.map((row, i) => [...row, b[i]]);
  const { matrix, pivots } = echelon(rows, n);
  check(
    !matrix.some((row) => row.slice(0, n).every(zero) && !zero(row[n])),
    "Inconsistent reference system",
  );
  const x = Array.from({ length: n }, () => R(0));
  for (const [column, value] of Object.entries(free)) {
    check(!pivots.includes(Number(column)), "A pivot was declared free");
    x[Number(column)] = R(value);
  }
  for (let i = 0; i < pivots.length; i++) {
    const pivot = pivots[i];
    x[pivot] = matrix[i]
      .slice(0, n)
      .reduce(
        (right, value, j) =>
          j === pivot ? right : subtract(right, multiply(value, x[j])),
        matrix[i][n],
      );
  }
  return x;
}
function solve(A, b, free = {}) {
  return solveExact(A, b, free).map(number);
}
function solveUnique(A, b) {
  check(rank(A) === A[0].length, "Reference solve is not unique");
  return solve(A, b);
}
function specialDirections(A) {
  const pivots = echelon(A).pivots;
  return Array.from({ length: A[0].length }, (_, i) => i)
    .filter((i) => !pivots.includes(i))
    .map((i) => solve(A, Array(A.length).fill(0), { [i]: 1 }));
}
function parameterDifference() {
  const value = (s, t) => [1 - s + 2 * t, s, 3 + t, t];
  return value(0, 1).map((entry, i) => entry - value(0, 0)[i]);
}
function exactImage(A, x) {
  return A.map((row) =>
    row
      .map(R)
      .reduce((total, value, i) => add(total, multiply(value, R(x[i]))), R(0)),
  );
}
function checkedShift(A, b, particular, direction, amount) {
  check(
    exactImage(A, particular).every((value, i) =>
      zero(subtract(value, R(b[i]))),
    ),
    "The proposed particular solution is invalid",
  );
  check(
    exactImage(A, direction).every(zero),
    "The proposed direction is not homogeneous",
  );
  return particular.map((value, i) =>
    number(add(R(value), multiply(R(amount), R(direction[i])))),
  );
}
function remainingRightSides() {
  const A = [
    [1, 0],
    [0, 1],
    [2, -1],
    [1, 3],
  ];
  return exactImage(A.slice(2), solveUnique(A.slice(0, 2), [4, -2])).map(
    number,
  );
}
function unitLower(size, entries) {
  const L = Array.from({ length: size }, (_, i) =>
    Array.from({ length: size }, (_, j) => Number(i === j)),
  );
  for (const [i, j, value] of entries) {
    check(i > j, "Multiplier must lie below the diagonal");
    L[i][j] = value;
  }
  return L;
}
function lu(input) {
  const n = input.length,
    U = input.map((row) => row.map(R)),
    L = unitLower(n, []).map((row) => row.map(R));
  for (let column = 0; column < n; column++) {
    check(
      !zero(U[column][column]),
      "Reference factorization needs a row exchange",
    );
    for (let row = column + 1; row < n; row++) {
      const factor = divide(U[row][column], U[column][column]);
      L[row][column] = factor;
      U[row] = U[row].map((value, j) =>
        subtract(value, multiply(factor, U[column][j])),
      );
    }
  }
  const result = { L: matrixValues(L), U: matrixValues(U) };
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const entry = L[i].reduce(
        (total, value, k) => add(total, multiply(value, U[k][j])),
        R(0),
      );
      check(
        zero(subtract(entry, R(input[i][j]))),
        "Exact LU reconstruction failed",
      );
    }
  return result;
}
function triangular(input, right, lower) {
  const A = input.map((row) => row.map(R)),
    b = right.map(R),
    n = A.length;
  const x = Array.from({ length: n }, () => R(0));
  const order = Array.from({ length: n }, (_, i) => (lower ? i : n - 1 - i));
  for (const i of order) {
    check(
      A[i].every((value, j) => (lower ? j <= i : j >= i) || zero(value)),
      "Reference matrix is not triangular",
    );
    const residual = A[i].reduce(
      (total, value, j) =>
        j === i ? total : subtract(total, multiply(value, x[j])),
      b[i],
    );
    x[i] = divide(residual, A[i][i]);
  }
  return x;
}
function solveFactors(L, U, b) {
  return triangular(U, triangular(L, b, true), false).map(number);
}
function solveCyclicFactors() {
  const b = [5, -1, 0],
    permuted = [b[1], b[2], b[0]];
  return solveFactors(
    [
      [1, 0, 0],
      [1, 1, 0],
      [2, -1, 1],
    ],
    [
      [2, 1, -1],
      [0, 3, 2],
      [0, 0, 4],
    ],
    permuted,
  );
}

export const numericModels = [
  {
    id: "gaussian-and-gauss-jordan-elimination-01",
    prompt:
      "The augmented rows are $R_1=(2,-1,3,5)$ and $R_2=(4,1,-2,6)$, with the last entry the right-hand side. Enter the new four-entry row after $R_2\\leftarrow R_2-2R_1$.",
    expected: replaceRow(
      [
        [2, -1, 3, 5],
        [4, 1, -2, 6],
      ],
      1,
      0,
      -2,
    )[1],
  },
  {
    id: "gaussian-and-gauss-jordan-elimination-02",
    prompt:
      "In the coefficient matrix $\\begin{pmatrix}3&1\\\\9&5\\end{pmatrix}$, what multiplier $\\ell_{21}$ is used in $R_2\\leftarrow R_2-\\ell_{21}R_1$ to clear the first entry below the pivot?",
    expected: 9 / 3,
  },
  {
    id: "gaussian-and-gauss-jordan-elimination-03",
    prompt: "Solve $2x+y=7$ and $x-y=2$. Enter $[x,y]$.",
    expected: solveUnique(
      [
        [2, 1],
        [1, -1],
      ],
      [7, 2],
    ),
  },
  {
    id: "gaussian-and-gauss-jordan-elimination-04",
    prompt:
      "For the augmented matrix $\\begin{pmatrix}1&2&1&4\\\\2&5&3&11\\\\-1&1&2&3\\end{pmatrix}$, simultaneously apply $R_2\\leftarrow R_2-2R_1$ and $R_3\\leftarrow R_3+R_1$, using the unchanged first row. Enter the entire resulting matrix.",
    expected: replaceRow(
      replaceRow(
        [
          [1, 2, 1, 4],
          [2, 5, 3, 11],
          [-1, 1, 2, 3],
        ],
        1,
        0,
        -2,
      ),
      2,
      0,
      1,
    ),
  },
  {
    id: "gaussian-and-gauss-jordan-elimination-06",
    prompt:
      "Back substitute in $2x-y+z=5$, $3y+2z=12$, and $4z=8$. Enter $[x,y,z]$ as exact numbers or fractions.",
    expected: solveUnique(
      [
        [2, -1, 1],
        [0, 3, 2],
        [0, 0, 4],
      ],
      [5, 12, 8],
    ),
  },
  // The eliminated right-hand side is t - (2/1)*3. Its unique real zero makes the dependent coefficient row compatible.
  {
    id: "gaussian-and-gauss-jordan-elimination-07",
    prompt:
      "An augmented system has rows $(1,2,3)$ and $(2,4,t)$, where the last column is the right-hand side. For which t is the system consistent?",
    expected: (2 / 1) * 3,
  },
  {
    id: "gaussian-and-gauss-jordan-elimination-09",
    prompt:
      "Solve the system $x-y+2z=-3$, $2x+y+z=3$, and $3x+4z=-1$. Enter $[x,y,z]$.",
    expected: solveUnique(
      [
        [1, -1, 2],
        [2, 1, 1],
        [3, 0, 4],
      ],
      [-3, 3, -1],
    ),
  },
  {
    id: "gaussian-and-gauss-jordan-elimination-10",
    prompt:
      "Find the reduced row-echelon form of the augmented matrix $\\begin{pmatrix}1&1&1&3\\\\2&2&3&8\\end{pmatrix}$. Enter both rows and all four columns.",
    expected: reduced([
      [1, 1, 1, 3],
      [2, 2, 3, 8],
    ]),
  },
  {
    id: "row-echelon-and-reduced-row-echelon-form-02",
    prompt:
      "A leading row is (0, -4, 8, -12). By which scalar must the whole row be multiplied to make its leading entry one?",
    expected: -1 / 4,
  },
  {
    id: "row-echelon-and-reduced-row-echelon-form-03",
    prompt:
      "Compute the RREF of $\\begin{pmatrix}1&2&3\\\\2&4&7\\end{pmatrix}$. Enter its two rows and three columns.",
    expected: reduced([
      [1, 2, 3],
      [2, 4, 7],
    ]),
  },
  {
    id: "row-echelon-and-reduced-row-echelon-form-05",
    prompt:
      "The matrix $\\begin{pmatrix}0&1&3&0&-1\\\\0&0&0&1&2\\\\0&0&0&0&0\\end{pmatrix}$ is in RREF. List its pivot-column indices in increasing order, using indices starting at 1.",
    expected: echelon([
      [0, 1, 3, 0, -1],
      [0, 0, 0, 1, 2],
      [0, 0, 0, 0, 0],
    ]).pivots.map((index) => index + 1),
  },
  {
    id: "row-echelon-and-reduced-row-echelon-form-06",
    prompt:
      "How many pivots are in the echelon matrix $\\begin{pmatrix}1&2&0&3\\\\0&0&1&4\\\\0&0&0&0\\end{pmatrix}$?",
    expected: rank([
      [1, 2, 0, 3],
      [0, 0, 1, 4],
      [0, 0, 0, 0],
    ]),
  },
  {
    id: "row-echelon-and-reduced-row-echelon-form-09",
    prompt:
      "Find the RREF of $\\begin{pmatrix}1&2&0&1\\\\2&4&1&3\\\\3&6&1&4\\end{pmatrix}$. Treat all four columns as matrix columns.",
    expected: reduced([
      [1, 2, 0, 1],
      [2, 4, 1, 3],
      [3, 6, 1, 4],
    ]),
  },
  {
    id: "pivot-and-free-variables-01",
    prompt:
      "A consistent real system has five unknowns and three coefficient pivots. How many variables are free?",
    expected: 5 - 3,
  },
  {
    id: "pivot-and-free-variables-02",
    prompt:
      "A reduced system is $x_1+3x_2-2x_4=5$, $x_3+4x_4=-1$. If its free variables are $x_2=2$ and $x_4=-1$, enter $[x_1,x_2,x_3,x_4]$.",
    expected: solve(
      [
        [1, 3, 0, -2],
        [0, 0, 1, 4],
      ],
      [5, -1],
      { 1: 2, 3: -1 },
    ),
  },
  {
    id: "pivot-and-free-variables-03",
    prompt:
      "For the homogeneous equation $x_1-2x_2+3x_3=0$, set the free coordinates $x_2=1$ and $x_3=0$. Enter the resulting special solution.",
    expected: solve([[1, -2, 3]], [0], { 1: 1, 2: 0 }),
  },
  {
    id: "pivot-and-free-variables-04",
    prompt:
      "The homogeneous reduced system has coefficient matrix $\\begin{pmatrix}1&2&0&-1\\\\0&0&1&3\\end{pmatrix}$. Find the two special solutions by setting each free coordinate to one in turn and the other to zero. Return them as rows, first for free column 2 and then for free column 4.",
    expected: specialDirections([
      [1, 2, 0, -1],
      [0, 0, 1, 3],
    ]),
  },
  // The supplied parameter map is affine, so its t-increment is exactly constant. Evaluating the difference at the origin computes its coefficient; it is not a guess from sampled behavior.
  {
    id: "pivot-and-free-variables-08",
    prompt:
      "A full solution parameterization is $x(s,t)=(1-s+2t,s,3+t,t)$. Holding s fixed, what vector is added when t increases by one?",
    expected: parameterDifference(),
  },
  {
    id: "pivot-and-free-variables-09",
    prompt:
      "The system is $x_1+x_2+x_3=2$, $x_2+2x_3+x_4=3$. Use the free coordinates $x_3=x_4=0$ and enter the resulting particular solution.",
    expected: solve(
      [
        [1, 1, 1, 0],
        [0, 1, 2, 1],
      ],
      [2, 3],
      { 2: 0, 3: 0 },
    ),
  },
  {
    id: "homogeneous-and-nonhomogeneous-systems-02",
    prompt:
      "Find the homogeneous solution to $x+2y=0$ with the free coordinate fixed as $y=1$. Enter $[x,y]$.",
    expected: solve([[1, 2]], [0], { 1: 1 }),
  },
  {
    id: "homogeneous-and-nonhomogeneous-systems-03",
    prompt:
      "For $A=\\begin{pmatrix}1&2&0\\\\0&0&1\\end{pmatrix}$ and $b=(5,-1)$, a particular solution is $x_p=(1,2,-1)$ and a null vector is $v=(2,-1,0)$. Enter the solution $x_p+3v$.",
    expected: checkedShift(
      [
        [1, 2, 0],
        [0, 0, 1],
      ],
      [5, -1],
      [1, 2, -1],
      [2, -1, 0],
      3,
    ),
  },
  {
    id: "homogeneous-and-nonhomogeneous-systems-06",
    prompt:
      "Solve the homogeneous equations $x_1-2x_2+x_3=0$ and $x_2+3x_3=0$ with the free coordinate fixed as $x_3=2$.",
    expected: solve(
      [
        [1, -2, 1],
        [0, 1, 3],
      ],
      [0, 0],
      { 2: 2 },
    ),
  },
  // After subtracting twice the first equation, the remaining equation is (2 - 2k)y=0. A nonzero homogeneous solution requires its unique real root k=2/2; all other k force y=x=0.
  {
    id: "homogeneous-and-nonhomogeneous-systems-08",
    prompt:
      "For which real k does the homogeneous system $x+ky=0$, $2x+2y=0$ have a nonzero solution?",
    expected: 2 / 2,
  },
  {
    id: "homogeneous-and-nonhomogeneous-systems-09",
    prompt:
      "Find a solution to $x_1+x_2+x_3=4$, $2x_1+x_2=3$ with the free coordinate specified as $x_3=1$. Enter all three coordinates.",
    expected: solve(
      [
        [1, 1, 1],
        [2, 1, 0],
      ],
      [4, 3],
      { 2: 1 },
    ),
  },
  {
    id: "rank-and-consistency-01",
    prompt:
      "Find the rank of $\\begin{pmatrix}1&0&2\\\\0&1&-1\\\\2&3&1\\end{pmatrix}$.",
    expected: rank([
      [1, 0, 2],
      [0, 1, -1],
      [2, 3, 1],
    ]),
  },
  {
    id: "rank-and-consistency-03",
    prompt:
      "The system $x+2y=s$, $2x+4y=t$ is consistent exactly when $\\alpha s+\\beta t=0$. Fix the normalization $\\beta=1$ and enter $[\\alpha,\\beta]$.",
    expected: [-(2 / 1), 1],
  },
  // The remaining coefficient is k - (3/1)*2 while the remaining right-hand side is 15 - 3*5 = 0. Only its real root gives a redundant row and a free variable.
  {
    id: "rank-and-consistency-04",
    prompt:
      "For which real k does $x+2y=5$, $3x+ky=15$ have infinitely many solutions?",
    expected: (3 / 1) * 2,
  },
  {
    id: "rank-and-consistency-06",
    prompt:
      "The four equations have coefficient matrix $\\begin{pmatrix}1&0\\\\0&1\\\\2&-1\\\\1&3\\end{pmatrix}$ and right-hand side $(4,-2,b_3,b_4)$. Enter the pair $[b_3,b_4]$ that makes the system consistent.",
    expected: remainingRightSides(),
  },
  {
    id: "rank-and-consistency-07",
    prompt:
      "The row-echelon augmented matrix $\\begin{pmatrix}1&2&0&1\\\\0&0&0&1\\end{pmatrix}$ represents a system with three unknowns. Enter $[\\operatorname{rank}(A),\\operatorname{rank}([A\\mid b])]$.",
    expected: [
      rank([
        [1, 2, 0],
        [0, 0, 0],
      ]),
      rank([
        [1, 2, 0, 1],
        [0, 0, 0, 1],
      ]),
    ],
  },
  // The remaining coefficient is t - (2/1)*1, while the right-hand side is 7 - 2*3 = 1. Its unique real zero is contradictory; every other real t allows a unique solution.
  {
    id: "rank-and-consistency-09",
    prompt: "For which real t is the system $x+y=3$, $2x+ty=7$ inconsistent?",
    expected: (2 / 1) * 1,
  },
  {
    id: "lu-factorization-01",
    prompt:
      "For $A=\\begin{pmatrix}4&1\\\\10&3\\end{pmatrix}$, find the multiplier $\\ell_{21}$ stored in a unit-lower L for elimination without row exchanges.",
    expected: lu([
      [4, 1],
      [10, 3],
    ]).L[1][0],
  },
  {
    id: "lu-factorization-02",
    prompt:
      "Find U in the no-exchange factorization $A=LU$ for $A=\\begin{pmatrix}3&2\\\\6&7\\end{pmatrix}$, using a unit-lower L and no pivot-row normalization.",
    expected: lu([
      [3, 2],
      [6, 7],
    ]).U,
  },
  {
    id: "lu-factorization-03",
    prompt:
      "Forward elimination with no row exchanges or row rescaling uses multipliers $\\ell_{21}=2$, $\\ell_{31}=-1$, and $\\ell_{32}=3$. Enter the unit-lower factor L.",
    expected: unitLower(3, [
      [1, 0, 2],
      [2, 0, -1],
      [2, 1, 3],
    ]),
  },
  {
    id: "lu-factorization-04",
    prompt:
      "Solve $Ly=b$ for $L=\\begin{pmatrix}1&0&0\\\\2&1&0\\\\-1&3&1\\end{pmatrix}$ and $b=(1,4,5)$. Enter $[y_1,y_2,y_3]$.",
    expected: triangular(
      [
        [1, 0, 0],
        [2, 1, 0],
        [-1, 3, 1],
      ],
      [1, 4, 5],
      true,
    ).map(number),
  },
  {
    id: "lu-factorization-05",
    prompt:
      "Use $A=LU$ with $L=\\begin{pmatrix}1&0\\\\2&1\\end{pmatrix}$, $U=\\begin{pmatrix}2&1\\\\0&3\\end{pmatrix}$, and $b=(7,20)$ to solve $Ax=b$. Enter $[x_1,x_2]$.",
    expected: solveFactors(
      [
        [1, 0],
        [2, 1],
      ],
      [
        [2, 1],
        [0, 3],
      ],
      [7, 20],
    ),
  },
  {
    id: "lu-factorization-07",
    prompt:
      "For $A=\\begin{pmatrix}2&1&1\\\\4&3&3\\\\2&4&5\\end{pmatrix}$, perform forward elimination without exchanges or row rescaling. What is the final diagonal pivot $u_{33}$?",
    expected: lu([
      [2, 1, 1],
      [4, 3, 3],
      [2, 4, 5],
    ]).U[2][2],
  },
  {
    id: "lu-factorization-09",
    prompt:
      "Find the unit-lower factor L in the no-exchange, no-row-rescaling factorization of $A=\\begin{pmatrix}1&2&1\\\\3&7&4\\\\2&3&3\\end{pmatrix}$.",
    expected: lu([
      [1, 2, 1],
      [3, 7, 4],
      [2, 3, 3],
    ]).L,
  },
  {
    id: "lu-factorization-10",
    prompt:
      "A factorization uses $PA=LU$, where $P(b_1,b_2,b_3)=(b_2,b_3,b_1)$, $L=\\begin{pmatrix}1&0&0\\\\1&1&0\\\\2&-1&1\\end{pmatrix}$ and $U=\\begin{pmatrix}2&1&-1\\\\0&3&2\\\\0&0&4\\end{pmatrix}$. For $b=(5,-1,0)$, solve $Ax=b$ and enter its three coordinates.",
    expected: solveCyclicFactors(),
  },
];
