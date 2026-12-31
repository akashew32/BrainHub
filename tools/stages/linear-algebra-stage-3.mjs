/**
 * Independent numerical constructions for the 36 original numerical questions
 * in linear algebra stage 3. All inputs below are independently stated integers.
 * No application bank, grading function or answer file is read or imported.
 * Full prompt literals bind each model to the hypotheses that were reviewed.
 *
 * Rational reduction, basis selection and null directions use BigInt fractions.
 * Structural bounds are checked by their dimension argument and an actual
 * attaining construction. Nonnumerical bindings below are editorial evidence,
 * not a claim to decide arbitrary mathematical propositions mechanically.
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
function R(n, d = 1n) {
  if (Array.isArray(n)) return R(n[0], n[1]);
  if (typeof n === "number") {
    check(Number.isSafeInteger(n), "Reference inputs must be exact integers");
    n = BigInt(n);
  }
  check(d !== 0n, "Zero reference denominator");
  if (d < 0n) [n, d] = [-n, -d];
  const divisor = gcd(n, d);
  return [n / divisor, d / divisor];
}
const add = (a, b) => R(a[0] * b[1] + b[0] * a[1], a[1] * b[1]);
const negative = (a) => [-a[0], a[1]];
const subtract = (a, b) => add(a, negative(b));
const multiply = (a, b) => R(a[0] * b[0], a[1] * b[1]);
const divide = (a, b) => R(a[0] * b[1], a[1] * b[0]);
const zero = (a) => a[0] === 0n;
const number = (a) => Number(a[0]) / Number(a[1]);
function transpose(matrix) {
  return matrix[0].map((_, j) => matrix.map((row) => row[j]));
}
function reduction(input, coefficientColumns = input[0].length) {
  const rows = input.map((row) => row.map((value) => R(value))),
    pivots = [];
  let target = 0;
  for (let j = 0; j < coefficientColumns && target < rows.length; j++) {
    const candidate = rows.findIndex((row, i) => i >= target && !zero(row[j]));
    if (candidate < 0) continue;
    [rows[target], rows[candidate]] = [rows[candidate], rows[target]];
    const pivot = rows[target][j];
    rows[target] = rows[target].map((value) => divide(value, pivot));
    for (let i = 0; i < rows.length; i++) {
      if (i === target) continue;
      const factor = rows[i][j];
      rows[i] = rows[i].map((value, k) =>
        subtract(value, multiply(factor, rows[target][k])),
      );
    }
    pivots.push(j);
    target++;
  }
  return { rows, pivots };
}
function rank(input) {
  return reduction(input).pivots.length;
}
function solveUnique(A, b) {
  check(A.length === b.length, "Reference system has incompatible rows");
  const columns = A[0].length;
  const { rows, pivots } = reduction(
    A.map((row, i) => [...row, b[i]]),
    columns,
  );
  check(
    pivots.length === columns,
    "The specified normalization must determine a unique answer",
  );
  for (const row of rows)
    check(
      !row.slice(0, columns).every(zero) || zero(row[columns]),
      "Reference system is inconsistent",
    );
  const result = Array(columns).fill(0);
  pivots.forEach((column, i) => {
    result[column] = number(rows[i][columns]);
  });
  return result;
}
function combine(vectors, coefficients) {
  return vectors[0].map((_, j) =>
    number(
      vectors.reduce(
        (total, row, i) => add(total, multiply(R(row[j]), R(coefficients[i]))),
        R(0),
      ),
    ),
  );
}
function normalizedKernel(A, coordinate, value) {
  const normalization = A[0].map((_, j) => (j === coordinate ? 1 : 0));
  return solveUnique([...A, normalization], [...A.map(() => 0), value]);
}
function originalPivotColumns(A) {
  return reduction(A).pivots.map((j) => A.map((row) => row[j]));
}
function nonzeroReducedRows(A) {
  return reduction(A)
    .rows.filter((row) => !row.every(zero))
    .map((row) => row.map(number));
}
function greedyIndices(vectors) {
  const selected = [],
    indices = [];
  for (let i = 0; i < vectors.length; i++) {
    const candidate = [...selected, vectors[i]];
    if (rank(transpose(candidate)) > selected.length) {
      selected.push(vectors[i]);
      indices.push(i + 1);
    }
  }
  return indices;
}
function symmetricParameters(n) {
  const independentCells = [];
  for (let row = 0; row < n; row++)
    for (let column = row; column < n; column++)
      independentCells.push([row, column]);
  return independentCells.length;
}
function realCoordinates(complexPairs) {
  return complexPairs.flatMap(([real, imaginary]) => [real, imaginary]);
}
function determinant(input) {
  const rows = input.map((row) => row.map((value) => R(value)));
  check(
    rows.every((row) => row.length === rows.length),
    "A determinant requires a square matrix",
  );
  let product = R(1);
  for (let j = 0; j < rows.length; j++) {
    const candidate = rows.findIndex((row, i) => i >= j && !zero(row[j]));
    if (candidate < 0) return R(0);
    if (candidate !== j) {
      [rows[j], rows[candidate]] = [rows[candidate], rows[j]];
      product = negative(product);
    }
    const pivot = rows[j][j];
    product = multiply(product, pivot);
    for (let i = j + 1; i < rows.length; i++) {
      const factor = divide(rows[i][j], pivot);
      rows[i] = rows[i].map((value, k) =>
        subtract(value, multiply(factor, rows[j][k])),
      );
    }
  }
  return product;
}
function exceptionalLastEntry(A, row, column) {
  // A determinant is affine in one selected entry by multilinearity. These
  // two exact evaluations determine its coefficients, not a sampled-root guess.
  const atZero = A.map((values) => [...values]);
  atZero[row][column] = 0;
  const atOne = A.map((values) => [...values]);
  atOne[row][column] = 1;
  const constant = determinant(atZero);
  const slope = subtract(determinant(atOne), constant);
  check(!zero(slope), "The exceptional-entry equation must have a unique root");
  return number(divide(negative(constant), slope));
}
function realRootOnePlusCube() {
  // Real cubing is strictly increasing, so its inverse supplies the only root.
  // Equivalently the remaining factor t²-t+1 has discriminant -3.
  const constant = 1,
    leading = 1;
  const root = Math.cbrt(-constant / leading);
  check(
    root ** 3 + constant === 0 && (-1) ** 2 - 4 < 0,
    "Cubic root/factor verification failed",
  );
  return root;
}
function fourDimensions(A) {
  const r = rank(A);
  return [r, r, A[0].length - r, A.length - r];
}
function derivativeDimensions(degree) {
  const derivative = Array.from({ length: degree }, (_, row) =>
    Array.from({ length: degree + 1 }, (_, column) =>
      column === row + 1 ? column : 0,
    ),
  );
  const r = rank(derivative);
  return [degree + 1 - r, r];
}
function matrixProduct(A, B) {
  return A.map((row) =>
    B[0].map((_, j) =>
      row.reduce((total, value, k) => total + value * B[k][j], 0),
    ),
  );
}
function compositionRankExtremes() {
  const T = Array.from({ length: 5 }, (_, i) =>
    Array.from({ length: 6 }, (_, j) => (i === j && i < 4 ? 1 : 0)),
  );
  check(rank(T) === 4, "Composition example must have the stated first rank");
  const attained = [];
  for (let first = 0; first < 5; first++) {
    for (let second = first + 1; second < 5; second++) {
      const S = [
        Array.from({ length: 5 }, (_, j) => (j === first ? 1 : 0)),
        Array.from({ length: 5 }, (_, j) => (j === second ? 1 : 0)),
        Array(5).fill(0),
      ];
      check(
        rank(S) === 2,
        "Composition example must have the stated second rank",
      );
      attained.push(rank(matrixProduct(S, T)));
    }
  }
  const bounds = [Math.max(0, 4 + 2 - 5), Math.min(4, 2)];
  check(
    Math.min(...attained) === bounds[0] && Math.max(...attained) === bounds[1],
    "Both universal dimension bounds must actually be attained",
  );
  return [Math.min(...attained), Math.max(...attained)];
}
function squareZeroMaxRank(n) {
  const T = Array.from({ length: n }, () => Array(n).fill(0));
  for (let i = 0; i + 1 < n; i += 2) T[i][i + 1] = 1;
  check(
    matrixProduct(T, T).every((row) => row.every((value) => value === 0)),
    "The attaining map must be square-zero",
  );
  const r = rank(T);
  check(
    r === Math.floor(n / 2),
    "The image/kernel dimension bound must be attained",
  );
  return r;
}
function standardVector(n, index) {
  return Array.from({ length: n }, (_, i) => (i === index ? 1 : 0));
}
function sumSpaceExample() {
  const U = [0, 1, 2].map((i) => standardVector(6, i));
  const W = [1, 2, 3, 4].map((i) => standardVector(6, i));
  const u = rank(transpose(U)),
    w = rank(transpose(W)),
    sum = rank(transpose([...U, ...W]));
  check(
    u === 3 && w === 4 && u + w - sum === 2,
    "The concrete sum model must satisfy all stated dimensions",
  );
  return sum;
}
function intersectionSpaceExample() {
  const U = [0, 1, 2, 3].map((i) => standardVector(6, i));
  const W = [2, 3, 4, 5].map((i) => standardVector(6, i));
  const u = rank(transpose(U)),
    w = rank(transpose(W)),
    sum = rank(transpose([...U, ...W]));
  check(
    u === 4 && w === 4 && sum === 6,
    "The intersection construction must satisfy the given dimensions",
  );
  return u + w - sum;
}
function canonicalFirstZero(vector, direction) {
  check(
    direction[0] !== 0,
    "The specified representative convention must be unique",
  );
  const coefficient = divide(negative(R(vector[0])), R(direction[0]));
  return vector.map((value, i) =>
    number(add(R(value), multiply(coefficient, R(direction[i])))),
  );
}

export const reference = {
  reduction,
  rank,
  transpose,
  determinant,
  matrixProduct,
  normalizedKernel,
  solveUnique,
  originalPivotColumns,
  nonzeroReducedRows,
  greedyIndices,
};

export const numericModels = [
  {
    id: "vector-space-axioms-01",
    prompt:
      "In $P_2$ over $\\mathbb R$, let $p(t)=1+2t-t^2$ and $q(t)=2-t+3t^2$. Enter the coefficients of $3p-2q$ in order $(1,t,t^2)$.",
    expected: combine(
      [
        [1, 2, -1],
        [2, -1, 3],
      ],
      [3, -2],
    ),
  },
  {
    id: "vector-space-axioms-02",
    prompt:
      "The subspace $U=\\{p\\in P_2:p(1)=0\\}$ uses ordinary polynomial operations. What constant $c$ makes $p(t)=2t^2-5t+c$ belong to $U$?",
    expected: solveUnique([[1]], [0 - (2 - 5)])[0],
  },
  {
    id: "vector-space-axioms-04",
    prompt:
      "On $\\mathbb R^2$, use $u\\oplus v=u+v-(1,-2)$ and $a\\odot u=au+(1-a)(1,-2)$. Enter the additive identity as a two-entry vector.",
    expected: combine([[1, -2]], [1]),
  },
  {
    id: "vector-space-axioms-06",
    prompt:
      "Use the translated operations with $e=(1,-2)$: $u\\oplus v=u+v-e$ and $a\\odot u=au+(1-a)e$. What is the additive inverse of $u=(4,1)$? Enter a two-entry vector.",
    expected: combine(
      [
        [1, -2],
        [4, 1],
      ],
      [2, -1],
    ),
  },
  {
    id: "vector-space-axioms-07",
    prompt:
      "Let $U=\\{(x_1,x_2,x_3)\\in\\mathbb R^3:x_1-2x_2+3x_3=0\\}$. For which real $s$ does $(4,s,2)$ belong to $U$?",
    expected: solveUnique([[-2]], [-(4 + 3 * 2)])[0],
  },
  {
    id: "vector-space-axioms-09",
    prompt:
      "On the positive real numbers, define $u\\oplus v=uv$ and $a\\odot u=u^a$ for real scalars. Enter a two-entry vector: the additive inverse of $4$ in this structure, then $(-2)\\odot4$.",
    expected: [1 / 4, Math.pow(4, -2)],
  },
  {
    id: "span-and-linear-independence-01",
    prompt:
      "Let $v_1=(1,0,2)$ and $v_2=(0,1,-1)$ in $\\mathbb R^3$. Enter $-2v_1+3v_2$ as a three-entry vector.",
    expected: combine(
      [
        [1, 0, 2],
        [0, 1, -1],
      ],
      [-2, 3],
    ),
  },
  {
    id: "span-and-linear-independence-02",
    prompt:
      "For which real $s$ is $(3,1,s)$ in the span of $(1,0,1)$ and $(1,1,0)$?",
    expected: solveUnique(
      [
        [1, 1],
        [0, 1],
      ],
      [3, 1],
    )[0],
  },
  {
    id: "span-and-linear-independence-04",
    prompt:
      "Let $v_1=(2,1)$, $v_2=(1,2)$ and $v_3=(5,4)$. Enter the coefficients $(a,b,1)$ of the relation $av_1+bv_2+v_3=0$.",
    expected: [
      ...solveUnique(
        [
          [2, 1],
          [1, 2],
        ],
        [-5, -4],
      ),
      1,
    ],
  },
  {
    id: "span-and-linear-independence-06",
    prompt:
      "In $P_2$, write $2-t+3t^2=a(1+t)+b(t+t^2)+c(1+t^2)$. Enter $(a,b,c)$ in that order.",
    expected: solveUnique(
      [
        [1, 0, 1],
        [1, 1, 0],
        [0, 1, 1],
      ],
      [2, -1, 3],
    ),
  },
  {
    id: "span-and-linear-independence-07",
    prompt:
      "For which real $s$ is the list $(1,s,0)$, $(0,1,s)$, $(s,0,1)$ linearly dependent in $\\mathbb R^3$?",
    expected: realRootOnePlusCube(),
  },
  {
    id: "span-and-linear-independence-09",
    prompt:
      "What is the largest number of independent vectors that can be selected from $(1,0,0)$, $(0,1,0)$, $(1,1,0)$, $(1,0,1)$ in $\\mathbb R^3$?",
    expected: rank(
      transpose([
        [1, 0, 0],
        [0, 1, 0],
        [1, 1, 0],
        [1, 0, 1],
      ]),
    ),
  },
  {
    id: "bases-and-dimension-01",
    prompt:
      "Find the coordinates of $(4,5)$ in the ordered basis $B=((1,1),(1,-1))$ of $\\mathbb R^2$. Enter the two basis coefficients in order.",
    expected: solveUnique(
      [
        [1, 1],
        [1, -1],
      ],
      [4, 5],
    ),
  },
  {
    id: "bases-and-dimension-02",
    prompt:
      "Scan the ordered list $v_1=(1,1,0)$, $v_2=(2,2,0)$, $v_3=(0,1,1)$, $v_4=(1,0,1)$, retaining a vector exactly when it is outside the span of previously retained vectors. Enter the one-based retained indices in order.",
    expected: greedyIndices([
      [1, 1, 0],
      [2, 2, 0],
      [0, 1, 1],
      [1, 0, 1],
    ]),
  },
  {
    id: "bases-and-dimension-04",
    prompt:
      "What is the dimension over $\\mathbb R$ of $U=\\{p\\in P_5:p(0)=0\\text{ and }p'(0)=0\\}$? Here $P_5$ contains polynomials of degree at most five.",
    expected:
      6 -
      rank([
        [1, 0, 0, 0, 0, 0],
        [0, 1, 0, 0, 0, 0],
      ]),
  },
  {
    id: "bases-and-dimension-06",
    prompt:
      "What is the dimension over the reals of the space of symmetric 3-by-3 matrices?",
    expected: symmetricParameters(3),
  },
  {
    id: "bases-and-dimension-07",
    prompt:
      "View $\\mathbb C^2$ as a real vector space with ordered real basis $B=((1,0),(i,0),(0,1),(0,i))$. Enter the four real coordinates of $(2-i,3+4i)$ relative to B.",
    expected: realCoordinates([
      [2, -1],
      [3, 4],
    ]),
  },
  {
    id: "bases-and-dimension-09",
    prompt:
      "For which real a do the vectors $(1,0,1)$, $(0,1,1)$ and $(2,3,a)$ fail to form a basis of $\\mathbb R^3$?",
    expected: exceptionalLastEntry(
      [
        [1, 0, 2],
        [0, 1, 3],
        [1, 1, 0],
      ],
      2,
      2,
    ),
  },
  {
    id: "column-row-null-and-left-null-spaces-01",
    prompt:
      "For $A=\\begin{pmatrix}1&2&0\\\\0&1&1\\end{pmatrix}$, enter the dimensions in order: column space, row space, nullspace, left-nullspace.",
    expected: fourDimensions([
      [1, 2, 0],
      [0, 1, 1],
    ]),
  },
  {
    id: "column-row-null-and-left-null-spaces-02",
    prompt:
      "For $A=\\begin{pmatrix}1&2&3\\\\2&4&6\\end{pmatrix}$, take the original column at the first pivot-column index as the required one-vector column-space basis. Enter that column as a two-entry vector.",
    expected: originalPivotColumns([
      [1, 2, 3],
      [2, 4, 6],
    ])[0],
  },
  {
    id: "column-row-null-and-left-null-spaces-04",
    prompt:
      "For $A=\\begin{pmatrix}1&0&2\\\\0&1&-3\\end{pmatrix}$, find the null vector whose third coordinate is exactly one. Enter all three coordinates.",
    expected: normalizedKernel(
      [
        [1, 0, 2],
        [0, 1, -3],
      ],
      2,
      1,
    ),
  },
  {
    id: "column-row-null-and-left-null-spaces-06",
    prompt:
      "Let $A=\\begin{pmatrix}1&0\\\\0&1\\\\2&-1\\end{pmatrix}$. Find the left-null vector y normalized by $y_3=1$. Enter its three coordinates.",
    expected: normalizedKernel(
      transpose([
        [1, 0],
        [0, 1],
        [2, -1],
      ]),
      2,
      1,
    ),
  },
  {
    id: "column-row-null-and-left-null-spaces-07",
    prompt:
      "For $A=\\begin{pmatrix}1&2&-1\\\\2&4&-2\\\\0&1&3\\end{pmatrix}$, return the row-space basis consisting of the nonzero rows of its reduced row-echelon form, in their reduced-row order. Enter a matrix with those rows.",
    expected: nonzeroReducedRows([
      [1, 2, -1],
      [2, 4, -2],
      [0, 1, 3],
    ]),
  },
  {
    id: "column-row-null-and-left-null-spaces-09",
    prompt:
      "Let $A=\\begin{pmatrix}1&0\\\\0&1\\\\2&-1\\end{pmatrix}$ and $b=(3,-1,k)$. For which real k is $Ax=b$ consistent?",
    expected: combine([[3], [-1]], [2, -1])[0],
  },
  {
    id: "rank-nullity-theorem-01",
    prompt:
      "A real linear map $T:\\mathbb R^7\\to\\mathbb R^4$ has rank three. What is its nullity?",
    expected: 7 - 3,
  },
  {
    id: "rank-nullity-theorem-02",
    prompt:
      "For differentiation $D:P_5\\to P_4$ over $\\mathbb R$, enter the dimensions in order $(\\dim\\ker D,\\dim\\operatorname{im}D)$.",
    expected: derivativeDimensions(5),
  },
  {
    id: "rank-nullity-theorem-04",
    prompt:
      "Let $T:P_3\\to\\mathbb R^2$ be $T(p)=(p(0),p(1))$. What is the dimension of its kernel over $\\mathbb R$?",
    expected:
      4 -
      rank([
        [1, 0, 0, 0],
        [1, 1, 1, 1],
      ]),
  },
  {
    id: "rank-nullity-theorem-06",
    prompt:
      "For $T_s:\\mathbb R^3\\to\\mathbb R^2$ with matrix $\\begin{pmatrix}1&s&0\\\\0&s-2&s-2\\end{pmatrix}$, what is the nullity when $s=2$?",
    expected:
      3 -
      rank([
        [1, 2, 0],
        [0, 0, 0],
      ]),
  },
  {
    id: "rank-nullity-theorem-07",
    prompt:
      "Among real linear maps $T:\\mathbb R^6\\to\\mathbb R^5$ of rank four and $S:\\mathbb R^5\\to\\mathbb R^3$ of rank two, enter the minimum and maximum possible ranks of $ST$, in that order.",
    expected: compositionRankExtremes(),
  },
  {
    id: "rank-nullity-theorem-09",
    prompt:
      "What is the largest possible rank of a real linear map $T:\\mathbb R^7\\to\\mathbb R^7$ satisfying $T^2=0$?",
    expected: squareZeroMaxRank(7),
  },
  {
    id: "direct-sums-and-quotient-spaces-01",
    prompt:
      "Finite-dimensional subspaces U and W of $\\mathbb R^6$ have dimensions three and four, with $\\dim(U\\cap W)=2$. What is $\\dim(U+W)$?",
    expected: sumSpaceExample(),
  },
  {
    id: "direct-sums-and-quotient-spaces-02",
    prompt:
      "Suppose $\\dim U=\\dim W=4$ and $\\dim(U+W)=6$ for two subspaces of a finite-dimensional real vector space. What is $\\dim(U\\cap W)$?",
    expected: intersectionSpaceExample(),
  },
  {
    id: "direct-sums-and-quotient-spaces-04",
    prompt:
      "Let $U=\\operatorname{span}\\{e_1,e_2\\}\\subseteq\\mathbb R^3$ and $W=\\operatorname{span}\\{(1,1,1)\\}$. In the unique expression $(2,-1,5)=a e_1+b e_2+c(1,1,1)$, enter $(a,b,c)$.",
    expected: solveUnique(
      [
        [1, 0, 1],
        [0, 1, 1],
        [0, 0, 1],
      ],
      [2, -1, 5],
    ),
  },
  {
    id: "direct-sums-and-quotient-spaces-06",
    prompt:
      "Let $U=\\operatorname{span}\\{e_1,e_2\\}$ in $\\mathbb R^4$. What is the dimension of the quotient $\\mathbb R^4/U$?",
    expected:
      4 -
      rank(
        transpose([
          [1, 0, 0, 0],
          [0, 1, 0, 0],
        ]),
      ),
  },
  {
    id: "direct-sums-and-quotient-spaces-07",
    prompt:
      "In $\\mathbb R^3/U$ with $U=\\operatorname{span}\\{(1,1,0)\\}$, choose the representative of $(3,-2,4)+U$ whose first coordinate is zero. Enter that representative as a three-entry vector.",
    expected: canonicalFirstZero([3, -2, 4], [1, 1, 0]),
  },
  {
    id: "direct-sums-and-quotient-spaces-09",
    prompt:
      "Let $U=\\{p\\in P_4:p(0)=p(1)=0\\}$. What is the dimension over $\\mathbb R$ of the quotient $P_4/U$?",
    expected: rank([
      [1, 0, 0, 0, 0],
      [1, 1, 1, 1, 1],
    ]),
  },
];

/** Explicitly reviewed nonnumerical statements; no claim of automated theorem proving. */
export const editorialModels = [
  {
    id: "vector-space-axioms-03",
    prompt:
      "With ordinary polynomial operations over $\\mathbb R$, which subset of $P_2$ is a vector subspace?",
    choices: [
      "All polynomials $p$ satisfying $p(0)=1$.",
      "All polynomials of degree exactly two.",
      "All polynomials $p$ satisfying $p(0)=0$.",
      "All monic polynomials of degree two.",
    ],
    expected: "All polynomials $p$ satisfying $p(0)=0$.",
    rationale:
      "The condition $p(0)=0$ contains the zero polynomial and is preserved because $(ap+bq)(0)=ap(0)+bq(0)=0$. Every other proposed set excludes zero, so it cannot be a subspace.",
  },
  {
    id: "vector-space-axioms-05",
    prompt:
      "Which qualification is necessary when using closure under all two-vector linear combinations as a subspace test?",
    choices: [
      "The subset must also be nonempty.",
      "The subset must contain a nonzero vector.",
      "The subset must be finite.",
      "The ambient space must be two-dimensional.",
    ],
    expected: "The subset must also be nonempty.",
    rationale:
      "Nonemptiness permits choosing a vector and multiplying it by zero to obtain the additive identity. The empty set has no pair violating a closure implication, but has no identity and is not a vector space. A subspace need not contain a nonzero vector or be finite.",
  },
  {
    id: "vector-space-axioms-08",
    prompt:
      "Prove that $U\\cap W$ is a subspace of $V$ when $U$ and $W$ are subspaces of the same vector space over the same field. Arrange every step respecting its prerequisites.",
    choices: [
      "Closure in each subspace gives $ax+by\\in U$ and $ax+by\\in W$, hence $ax+by\\in U\\cap W$.",
      "Both subspaces contain $0_V$, so $0_V\\in U\\cap W$ and the intersection is nonempty.",
      "The nonempty linear-combination test therefore proves that the intersection is a subspace.",
      "Take $x,y\\in U\\cap W$ and scalars $a,b$. Then $x,y$ belong to each of $U$ and $W$.",
    ],
    expected: [2, 4, 1, 3],
    dependencies: [
      [4, 1],
      [2, 3],
      [1, 3],
    ],
    rationales: {
      2: "An intersection contains zero because each of its two defining membership conditions holds for zero.",
      4: "The closure test starts with arbitrary elements of the intersection and scalars in the common field.",
      1: "A vector in each subspace remains in each under a permitted linear combination, proving intersection membership.",
      3: "The argument supplies both nonemptiness and closure, exactly the two requirements of the stated subspace test.",
    },
  },
  {
    id: "vector-space-axioms-10",
    prompt:
      "Let $S=\\{(z_1,z_2)\\in\\mathbb C^2:z_1,z_2\\text{ are real}\\}$ with inherited operations. Which statement is correct?",
    choices: [
      "$S$ is a complex subspace because every element has two coordinates.",
      "$S$ is not a real subspace because its ambient set is complex.",
      "$S$ is a complex subspace but not a real one.",
      "$S$ is a real vector subspace, but is not a complex vector subspace of $\\mathbb C^2$.",
    ],
    expected:
      "$S$ is a real vector subspace, but is not a complex vector subspace of $\\mathbb C^2$.",
    rationale:
      "Closure holds for real scalars. Complex scalar multiplication fails: $(1,0)\\in S$ but $i(1,0)=(i,0)\\notin S$. The same subset can therefore satisfy one scalar-field version of the subspace claim and fail another.",
  },
  {
    id: "span-and-linear-independence-03",
    prompt:
      "Which statement is the definition of dependence for an ordered finite list of vectors?",
    choices: [
      "Every vector in the list is zero.",
      "At least one linear combination giving zero has a coefficient list that is not all zero.",
      "The all-zero coefficient list gives the zero vector.",
      "Two vectors in the list have the same length.",
    ],
    expected:
      "At least one linear combination giving zero has a coefficient list that is not all zero.",
    rationale:
      "A nontrivial zero relation is precisely what independence excludes. The all-zero relation is present for every list and therefore cannot distinguish dependent from independent lists. Equal lengths need not imply any linear relation.",
  },
  {
    id: "span-and-linear-independence-05",
    prompt:
      "In a finite ordered list, replace $v_1$ by $v_1+2v_2$, leaving the other vectors unchanged. Which assertion always holds?",
    choices: [
      "The new list is always independent.",
      "Both the span and whether the full list is independent are preserved.",
      "The span always gains a new dimension.",
      "The new first vector must equal the old first vector.",
    ],
    expected:
      "Both the span and whether the full list is independent are preserved.",
    rationale:
      "The inverse replacement subtracts $2v_2$, so each old generator is in the new span and each new generator is in the old span. The same invertible transformation of coefficients takes zero relations in either list to zero relations in the other. Independence is therefore preserved as well.",
  },
  {
    id: "span-and-linear-independence-08",
    prompt:
      "For a finite list $S=(v_1,\\ldots,v_k)$, prove that its span is contained in every subspace $U$ that contains all the $v_j$. Arrange all steps.",
    choices: [
      "Every generator $v_j$ lies in $U$ by the hypothesis on the containing subspace.",
      "Thus the arbitrary vector x lies in U, proving $\\operatorname{span}S\\subseteq U$.",
      "Take an arbitrary $x\\in\\operatorname{span}S$, so $x=\\sum_{j=1}^k a_jv_j$ for scalars $a_j$.",
      "Repeated closure under scalar multiplication and addition puts $\\sum_{j=1}^k a_jv_j$ in $U$.",
    ],
    expected: [3, 1, 4, 2],
    dependencies: [
      [3, 4],
      [1, 4],
      [4, 2],
    ],
    rationales: {
      3: "An arbitrary span element is described by its defining finite coefficient representation.",
      1: "The containing subspace assumption supplies membership of each generator before closure is used.",
      4: "Subspace closure is stable under any finite number of scalar multiplications and additions.",
      2: "Showing that every arbitrary element of the span belongs to U proves the required set containment.",
    },
  },
  {
    id: "span-and-linear-independence-10",
    prompt:
      "Consider the real-valued functions $1,t,|t|$. Which statement about their independence is correct?",
    choices: [
      "They are dependent on $\\mathbb R$, but independent on $[0,\\infty)$.",
      "They are independent on both domains.",
      "They are dependent on both domains because t and |t| always agree.",
      "They are independent on $\\mathbb R$, but dependent on $[0,\\infty)$.",
    ],
    expected:
      "They are independent on $\\mathbb R$, but dependent on $[0,\\infty)$.",
    rationale:
      "On the half-line the last two functions coincide, giving a nontrivial relation. On all reals, $a+bt+c|t|=0$ first gives $a=0$ at zero; positive arguments give $b+c=0$, and negative arguments give $b-c=0$. Thus b=c=0 and the full-line list is independent.",
  },
  {
    id: "bases-and-dimension-03",
    prompt:
      "Which statement correctly describes a basis for the zero vector space?",
    choices: [
      "The empty list is a basis, and its dimension is zero.",
      "The list containing the zero vector is an independent basis.",
      "The zero space has no basis.",
      "Every nonempty list is a basis for the zero space.",
    ],
    expected: "The empty list is a basis, and its dimension is zero.",
    rationale:
      "The empty list spans exactly the zero vector through its empty sum and has no nontrivial dependence relation. A list containing a zero entry is dependent, so it is not a basis even though it spans the zero space.",
  },
  {
    id: "bases-and-dimension-05",
    prompt:
      "Let V have finite dimension n over a field, and let L be a list of exactly n vectors in V. Which implication is always valid?",
    choices: [
      "If L contains no zero vector, then L is a basis of V.",
      "If the vectors in L are distinct, then L is a basis of V.",
      "If L is independent, then L is a basis of V.",
      "If one vector in L is in the span of the others, then L is a basis of V.",
    ],
    expected: "If L is independent, then L is a basis of V.",
    rationale:
      "If the independent n-vector list did not span, a vector outside its span would extend it to an independent list of length n+1, contradicting the dimension bound. The other listed conditions do not supply independence.",
  },
  {
    id: "bases-and-dimension-08",
    prompt:
      "Let $B=(b_1,\\ldots,b_n)$ be an independent spanning list. Prove that every vector has exactly one coordinate list relative to B. Arrange every step.",
    choices: [
      "Existence from spanning and uniqueness from independence together give exactly one coordinate list for every vector.",
      "If $v=\\sum_j a_jb_j=\\sum_j c_jb_j$, subtract the representations to obtain $\\sum_j(a_j-c_j)b_j=0$.",
      "Spanning gives at least one coefficient list for every $v\\in V$.",
      "Independence of B gives $a_j-c_j=0$ for every index j, so the two coefficient lists coincide.",
    ],
    expected: [3, 2, 4, 1],
    dependencies: [
      [2, 4],
      [3, 1],
      [4, 1],
    ],
    rationales: {
      3: "The spanning hypothesis supplies existence, which cannot be inferred from independence alone.",
      2: "Subtracting any two possible representations converts the uniqueness question to a zero relation.",
      4: "Independence forces each coefficient of that zero relation to vanish, equating corresponding coordinates.",
      1: "Exactly one requires both the existence claim and the absence of two distinct coordinate representations.",
    },
  },
  {
    id: "bases-and-dimension-10",
    prompt:
      "For a nonnegative integer d, which statement correctly distinguishes all real polynomials from polynomials of degree at most d?",
    choices: [
      "Both $P_d$ and $\\mathbb R[t]$ have dimension d.",
      "$\\mathbb R[t]$ is spanned by $(1,t,t^2)$ because every polynomial is a function.",
      "$P_d$ is not a vector space because polynomial addition can cancel leading coefficients.",
      "$P_d$ has finite dimension $d+1$, whereas $\\mathbb R[t]$ has no finite spanning list.",
    ],
    expected:
      "$P_d$ has finite dimension $d+1$, whereas $\\mathbb R[t]$ has no finite spanning list.",
    rationale:
      "The monomials $1,t,\\ldots,t^d$ form a basis of $P_d$. Any finite list in $\\mathbb R[t]$ has some maximum degree M, so its combinations cannot produce $t^{M+1}$. Thus no finite list spans all polynomials; cancellation does not violate a degree-at-most bound.",
  },
  {
    id: "column-row-null-and-left-null-spaces-03",
    prompt:
      "After row reducing a real matrix A, which procedure always constructs a basis of the original column space?",
    choices: [
      "Select the nonzero columns of the reduced form, with no reference to A.",
      "Use every nonzero row of A as a column-space basis.",
      "Select the original columns of A whose indices are pivot columns in its reduced form.",
      "Use all original columns, including dependent columns.",
    ],
    expected:
      "Select the original columns of A whose indices are pivot columns in its reduced form.",
    rationale:
      "The reduced form identifies which column relations are independent, but row operations may change each column's actual direction. Taking the corresponding original columns recovers an independent spanning list for the original image, rather than for its row-transformed image.",
  },
  {
    id: "column-row-null-and-left-null-spaces-05",
    prompt:
      "For a real $m$-by-$n$ matrix A, which ambient-space assignment is correct?",
    choices: [
      "All four spaces lie in $\\mathbb R^n$ regardless of m.",
      "The row space and $N(A)$ lie in $\\mathbb R^n$; the column space and $N(A^T)$ lie in $\\mathbb R^m$.",
      "The row space and column space always lie in the same ambient space.",
      "$N(A)$ lies in $\\mathbb R^m$ because A has m rows.",
    ],
    expected:
      "The row space and $N(A)$ lie in $\\mathbb R^n$; the column space and $N(A^T)$ lie in $\\mathbb R^m$.",
    rationale:
      "Each row and each input null vector has n coordinates. Each column and each input to the transposed matrix has m coordinates. Equal rank does not make the ambient dimensions or the actual spaces equal.",
  },
  {
    id: "column-row-null-and-left-null-spaces-08",
    prompt:
      "Prove the left-nullspace inconsistency certificate: if $A^Ty=0$ and $y^Tb\\ne0$, then $Ax=b$ has no solution. Arrange all steps of the contradiction argument.",
    choices: [
      "The given equation $A^Ty=0$ implies $y^TA=0^T$ after transposition.",
      "Assume for contradiction that some x satisfies $Ax=b$.",
      "This contradicts $y^Tb\\ne0$, so no such solution x exists.",
      "Multiplying the assumed equation by $y^T$ gives $y^Tb=y^TAx=0$.",
    ],
    expected: [2, 1, 4, 3],
    dependencies: [
      [2, 4],
      [1, 4],
      [4, 3],
    ],
    rationales: {
      2: "The contradiction argument temporarily assumes a solution in order to derive a necessary consequence.",
      1: "Transposing the left-null condition gives a row vector that annihilates A on the left.",
      4: "Associativity of matrix products combines the assumed solution with the annihilating row vector.",
      3: "The derived equality conflicts with the stated nonzero pairing, refuting existence of any solution.",
    },
  },
  {
    id: "column-row-null-and-left-null-spaces-10",
    prompt:
      "Which statement about invertible row operations on a real matrix is always true?",
    choices: [
      "They preserve its row space and nullspace, but can change its column space as an actual subset.",
      "They preserve every column as the same vector.",
      "They preserve the original column space and may change its nullspace.",
      "They preserve rank only when every row operation is a swap.",
    ],
    expected:
      "They preserve its row space and nullspace, but can change its column space as an actual subset.",
    rationale:
      "The rows before and after are mutually expressible by invertible combinations, so their spans agree. EAx=0 is equivalent to Ax=0 because E is invertible. The image instead becomes E applied to the old column space, which need not be the same subset even though its dimension is unchanged.",
  },
  {
    id: "rank-nullity-theorem-03",
    prompt: "For a linear map T, which condition is equivalent to injectivity?",
    choices: [
      "Its codomain has the same dimension as its domain, without another hypothesis.",
      "Its image contains a nonzero vector.",
      "Its kernel consists only of the zero vector.",
      "Its matrix has at least one pivot.",
    ],
    expected: "Its kernel consists only of the zero vector.",
    rationale:
      "If the kernel is zero, T(u)=T(v) implies T(u-v)=0 and hence u=v. Conversely injectivity forces a kernel vector to equal zero because it has the same image as zero. None of the other conditions rules out a nonzero kernel.",
  },
  {
    id: "rank-nullity-theorem-05",
    prompt:
      "Let $T:V\\to\\{0\\}$ be linear with finite $\\dim V=n$. Which rank/nullity pair is correct?",
    choices: [
      "Rank n and nullity zero.",
      "Rank zero and nullity n.",
      "Rank one and nullity n-1, even when n is zero.",
      "Both rank and nullity zero for every V.",
    ],
    expected: "Rank zero and nullity n.",
    rationale:
      "The image is the zero space and has dimension zero. The kernel is all of V because every vector maps to zero, so its dimension is n. This also handles the case n=0 without an exceptional convention.",
  },
  {
    id: "rank-nullity-theorem-08",
    prompt:
      "Prove rank–nullity for a linear map $T:V\\to W$ with finite $\\dim V=n$. Arrange all six steps, allowing independent branches where the prerequisites permit.",
    choices: [
      "Subtracting yields a relation in the extended basis, so all $a_j$ are zero; thus the $T(w_j)$ are independent.",
      "Extend it to a basis $u_1,\\ldots,u_k,w_1,\\ldots,w_{n-k}$ of V.",
      "The image therefore has basis $(T(w_1),\\ldots,T(w_{n-k}))$ and dimension n-k, giving $\\dim V=\\dim\\ker T+\\dim\\operatorname{im}T$.",
      "Applying T to any vector's expansion kills the $u_i$ terms, so the vectors $T(w_j)$ span $\\operatorname{im}T$.",
      "Choose a basis $u_1,\\ldots,u_k$ of $\\ker T$.",
      "If $\\sum_j a_jT(w_j)=0$, then $\\sum_j a_jw_j$ is in $\\ker T$ and equals some $\\sum_i b_iu_i$.",
    ],
    expected: [5, 2, 4, 6, 1, 3],
    dependencies: [
      [5, 2],
      [2, 4],
      [2, 6],
      [6, 1],
      [4, 3],
      [1, 3],
    ],
    rationales: {
      5: "A kernel is a subspace of a finite-dimensional space and therefore has a finite basis.",
      2: "The basis-extension result supplies a full domain basis while retaining every kernel basis vector.",
      4: "Linearity and the vanishing of all kernel-basis images show that the remaining images generate every output.",
      6: "A zero relation among images means the corresponding domain combination is in the kernel, where the chosen kernel basis represents it.",
      1: "Independence of the entire domain basis forces the coefficients of its added vectors to vanish.",
      3: "The two proved basis properties determine the image dimension, and counting the domain basis gives the identity.",
    },
  },
  {
    id: "rank-nullity-theorem-10",
    prompt:
      "Which example shows why injective implies surjective for an endomorphism needs the finite-dimensional hypothesis?",
    choices: [
      "On $\\mathbb R[t]$, the map $p(t)\\mapsto t p(t)$ is injective but never attains the constant polynomial 1.",
      "On $\\mathbb R^2$, the identity map is injective and surjective.",
      "On $\\mathbb R^2$, the zero map is not injective.",
      "On $P_2$, multiplication by t is an endomorphism of $P_2$.",
    ],
    expected:
      "On $\\mathbb R[t]$, the map $p(t)\\mapsto t p(t)$ is injective but never attains the constant polynomial 1.",
    rationale:
      "Multiplication by t is a linear map from all polynomials to themselves. If tp=tq, polynomial coefficients give p=q, so it is injective; every output has zero constant coefficient, so 1 is not attained. It is not an endomorphism of $P_2$, because it can produce degree three.",
  },
  {
    id: "direct-sums-and-quotient-spaces-03",
    prompt:
      "For two subspaces U and W, what condition is equivalent to $U+W$ being their internal direct sum?",
    choices: [
      "$\\dim U=\\dim W$.",
      "Both subspaces contain at least one nonzero vector.",
      "The subspaces are different sets.",
      "$U\\cap W=\\{0\\}$.",
    ],
    expected: "$U\\cap W=\\{0\\}$.",
    rationale:
      "If $u+w=u'+w'$, then $u-u'=w'-w\\in U\\cap W$, so zero intersection forces both pairs to agree. Conversely a nonzero z in the intersection gives two different decompositions $z=z+0=0+z$. Neither equal dimensions nor distinct names for the spaces controls this overlap.",
  },
  {
    id: "direct-sums-and-quotient-spaces-05",
    prompt:
      "Why does $(x+U)+(y+U)=(x+y)+U$ define addition independently of the representatives when U is a subspace?",
    choices: [
      "Changing x and y by elements u and v of U changes x+y by u+v, which still lies in U.",
      "Every coset contains only one vector.",
      "Representatives are required to have the shortest possible Euclidean norm.",
      "Any subset U makes all representative choices equivalent.",
    ],
    expected:
      "Changing x and y by elements u and v of U changes x+y by u+v, which still lies in U.",
    rationale:
      "The two sums differ by u+v. Closure of U means this difference lies in U, so the sums define the same coset. No preferred representative or inner product is needed. Arbitrary subsets need not be closed, so the argument would fail for them.",
  },
  {
    id: "direct-sums-and-quotient-spaces-08",
    prompt:
      "Let V have finite dimension n and let U have dimension k. Prove that $\\dim(V/U)=n-k$ by extending a basis. Arrange all five steps.",
    choices: [
      "The resulting zero relation in the extended basis forces every $a_j$ to be zero, proving independence of the cosets.",
      "Every coset has a representative expanded in that basis; the U terms disappear, so the cosets $w_j+U$ span $V/U$.",
      "The n-k cosets form a basis of $V/U$, so its dimension is n-k.",
      "Extend a basis $u_1,\\ldots,u_k$ of U to a basis $u_1,\\ldots,u_k,w_1,\\ldots,w_{n-k}$ of V.",
      "If $\\sum_j a_j(w_j+U)=U$, then $\\sum_j a_jw_j\\in U$ and can be written as $\\sum_i b_iu_i$.",
    ],
    expected: [4, 2, 5, 1, 3],
    dependencies: [
      [4, 2],
      [4, 5],
      [5, 1],
      [2, 3],
      [1, 3],
    ],
    rationales: {
      4: "The finite basis-extension theorem separates the subspace basis from the additional domain directions.",
      2: "A coset discards all changes from U, leaving a combination of the newly added basis cosets.",
      5: "A zero combination in the quotient means membership in its zero coset U, not equality to a particular representative vector.",
      1: "Independence of the entire V basis rules out a nontrivial relation between added directions and subspace directions.",
      3: "After spanning and independence are established, counting the retained cosets gives the quotient dimension.",
    },
  },
  {
    id: "direct-sums-and-quotient-spaces-10",
    prompt:
      "In a quotient space V/U, which statement correctly describes the zero element and equality?",
    choices: [
      "The zero element is always the singleton $\\{0\\}$, regardless of U.",
      "Two cosets are equal only when x=y as vectors of V.",
      "The zero element is the coset U, and $x+U=y+U$ exactly when $x-y\\in U$.",
      "The quotient consists only of the vectors outside U.",
    ],
    expected:
      "The zero element is the coset U, and $x+U=y+U$ exactly when $x-y\\in U$.",
    rationale:
      "All u in U satisfy u+U=U, so U itself is the additive identity of the quotient. The condition x-y∈U is precisely what makes their translates of U equal. A nonzero subspace U contains many representatives of the same zero coset; the quotient does not remove U and retain the other individual vectors.",
  },
];
