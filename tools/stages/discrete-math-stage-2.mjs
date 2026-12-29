/** Independent finite models. No curriculum, stored answer, grader or author script is imported.
 * Each complete literal prompt is bound to a construction/enumeration of its mathematical data.
 * Proofs and choices require separate mathematical/editorial review.
 */
const t = String.raw;
const range = (n, start = 0) => Array.from({ length: n }, (_, i) => start + i);
const product = (a, b) => a.flatMap((x) => b.map((y) => [x, y]));
function subsets(items) {
  let result = [[]];
  for (const item of items)
    result = [...result, ...result.map((current) => [...current, item])];
  return result;
}
const subset = (a, b) => a.every((x) => b.includes(x));
const matrix = (vertices, related) =>
  vertices.map((a) => vertices.map((b) => Number(related(a, b))));
function properties(vertices, order) {
  const minimal = vertices.filter(
    (a) => !vertices.some((b) => b !== a && order(b, a)),
  );
  const maximal = vertices.filter(
    (a) => !vertices.some((b) => b !== a && order(a, b)),
  );
  const least = vertices.filter((a) => vertices.every((b) => order(a, b)));
  const greatest = vertices.filter((a) => vertices.every((b) => order(b, a)));
  return [
    minimal.length,
    maximal.length,
    Number(least.length > 0),
    Number(greatest.length > 0),
  ];
}
function covers(vertices, order) {
  return product(vertices, vertices).filter(
    ([a, b]) =>
      a !== b &&
      order(a, b) &&
      !vertices.some(
        (middle) =>
          middle !== a && middle !== b && order(a, middle) && order(middle, b),
      ),
  );
}
/** Follow actual edges with a queue, rather than using a closure formula or the stored matrix. */
function reachable(vertices, edges, source, positiveOnly = true) {
  const seen = new Set(positiveOnly ? [] : [source]);
  const pending = edges.filter(([from]) => from === source).map(([, to]) => to);
  for (let cursor = 0; cursor < pending.length; cursor += 1) {
    const current = pending[cursor];
    if (seen.has(current)) continue;
    seen.add(current);
    for (const [from, to] of edges)
      if (from === current && !seen.has(to)) pending.push(to);
  }
  return vertices.filter((vertex) => seen.has(vertex));
}
function reachMatrix(vertices, edges, positiveOnly = true) {
  return vertices.map((a) => {
    const reached = reachable(vertices, edges, a, positiveOnly);
    return vertices.map((b) => Number(reached.includes(b)));
  });
}
function modelsOf(n, outputs) {
  let assignments = [[]];
  for (let i = 0; i < n; i += 1)
    assignments = assignments.flatMap((prior) =>
      outputs.map((value) => [...prior, value]),
    );
  return assignments;
}
export const numericModels = [
  {
    id: "set-operations-and-identities-01",
    prompt: t`Let $U=\{1,2,3,4,5,6\}$, $A=\{1,2,4,6\}$ and $B=\{2,3,6\}$. Return the $0$–$1$ membership vector of $A\setminus B$ in the order $1,2,3,4,5,6$.`,
    expected: range(6, 1).map((x) =>
      Number([1, 2, 4, 6].includes(x) && ![2, 3, 6].includes(x)),
    ),
  },
  {
    id: "set-operations-and-identities-02",
    prompt: t`For finite sets, $|A|=13$, $|B|=10$, and $|A\cap B|=4$. Find $|A\cup B|$.`,
    expected: (() => {
      const shared = range(4).map((i) => `shared-${i}`);
      const a = [...shared, ...range(13 - shared.length).map((i) => `A-${i}`)];
      const b = [...shared, ...range(10 - shared.length).map((i) => `B-${i}`)];
      return new Set([...a, ...b]).size;
    })(),
  },
  {
    id: "set-operations-and-identities-04",
    prompt: t`Let $A=\{1,2,4,7\}$ and $B=\{2,3,7,8,9\}$. Return $[|A\triangle B|,|A\setminus B|,|B\setminus A|]$.`,
    expected: (() => {
      const a = [1, 2, 4, 7],
        b = [2, 3, 7, 8, 9];
      const left = a.filter((x) => !b.includes(x)),
        right = b.filter((x) => !a.includes(x));
      return [new Set([...left, ...right]).size, left.length, right.length];
    })(),
  },
  {
    id: "set-operations-and-identities-06",
    prompt: t`Rows correspond to membership pairs $(1_A(x),1_B(x))=(0,0),(0,1),(1,0),(1,1)$ in that order. Return the $4\times2$ matrix whose columns are $1_{A\setminus B}(x)$ and $1_{A\triangle B}(x)$.`,
    expected: product([0, 1], [0, 1]).map(([a, b]) => [
      Number(Boolean(a) && !b),
      Number(a !== b),
    ]),
  },
  {
    id: "set-operations-and-identities-09",
    prompt: t`In $U=\{1,2,\ldots,10\}$, let $A$ be the even elements and $B$ the multiples of $3$. Return $[|(A\cup B)^c|,|A\triangle B|]$.`,
    expected: (() => {
      const u = range(10, 1);
      return [
        u.filter((x) => x % 2 !== 0 && x % 3 !== 0).length,
        u.filter((x) => (x % 2 === 0) !== (x % 3 === 0)).length,
      ];
    })(),
  },
  {
    id: "cartesian-products-and-power-sets-01",
    prompt: t`Let $A=\{\mathrm{red},\mathrm{blue}\}$ and $B=\{0,1,2,3\}$. How many ordered pairs belong to $A\times B$?`,
    expected: product(["red", "blue"], [0, 1, 2, 3]).length,
  },
  {
    id: "cartesian-products-and-power-sets-02",
    prompt: t`For any set $A$, return $[|A\times\varnothing|,|\mathcal P(\varnothing)|,|\mathcal P(\{\varnothing\})|]$.`,
    expected: [
      product(["arbitrary-domain-element"], []).length,
      subsets([]).length,
      subsets([[]]).length,
    ],
  },
  {
    id: "cartesian-products-and-power-sets-04",
    prompt: t`If $|A|=3$ and $|B|=2$, how many elements belong to $\mathcal P(A\times B)$?`,
    expected: subsets(product(range(3), range(2))).length,
  },
  {
    id: "cartesian-products-and-power-sets-06",
    prompt: t`Order the subsets of $\{a,b\}$ as $\varnothing,\{a\},\{b\},\{a,b\}$. Return their $4\times2$ characteristic matrix with columns labelled $a,b$.`,
    expected: [[], ["a"], ["b"], ["a", "b"]].map((s) =>
      ["a", "b"].map((x) => Number(s.includes(x))),
    ),
  },
  {
    id: "cartesian-products-and-power-sets-07",
    prompt: t`Let $|A|=3$ and $|B|=2$, and fix one particular pair $p\in A\times B$. How many binary relations $R\subseteq A\times B$ contain $p$?`,
    expected: (() => {
      const pairs = product(range(3), range(2));
      const p = pairs[0];
      return subsets(pairs).filter((relation) => relation.includes(p)).length;
    })(),
  },
  {
    id: "cartesian-products-and-power-sets-09",
    prompt: t`Let $A=\{0,1\}$ and $B=\{x,y,z\}$. How many subsets $S\subseteq A\times B$ contain exactly one pair with first coordinate $0$ and exactly two pairs with first coordinate $1$?`,
    expected: subsets(product([0, 1], ["x", "y", "z"])).filter(
      (s) =>
        s.filter(([a]) => a === 0).length === 1 &&
        s.filter(([a]) => a === 1).length === 2,
    ).length,
  },
  {
    id: "injective-surjective-and-bijective-maps-01",
    prompt: t`Let $f:\{0,1,2\}\to\{a,b,c\}$ satisfy $f(0)=b$, $f(1)=a$, $f(2)=b$. Return $[|f(A)|,|B\setminus f(A)|,\max_{y\in B}|f^{-1}(\{y\})|]$, where $A$ and $B$ are the displayed domain and codomain.`,
    expected: (() => {
      const outputs = ["b", "a", "b"],
        target = ["a", "b", "c"];
      return [
        new Set(outputs).size,
        target.filter((y) => !outputs.includes(y)).length,
        Math.max(
          ...target.map((y) => outputs.filter((value) => value === y).length),
        ),
      ];
    })(),
  },
  {
    id: "injective-surjective-and-bijective-maps-03",
    prompt: t`A bijection of $\{1,2,3,4\}$ has values $[f(1),f(2),f(3),f(4)]=[3,1,4,2]$. Return $[f^{-1}(1),f^{-1}(2),f^{-1}(3),f^{-1}(4)]$.`,
    expected: range(4, 1).map((target) => [3, 1, 4, 2].indexOf(target) + 1),
  },
  {
    id: "injective-surjective-and-bijective-maps-04",
    prompt: t`How many injective functions map a labelled three-element domain to a labelled five-element codomain?`,
    expected: modelsOf(3, range(5)).filter(
      (outputs) => new Set(outputs).size === 3,
    ).length,
  },
  {
    id: "injective-surjective-and-bijective-maps-06",
    prompt: t`A function on $\{1,2,3,4,5\}$ has output list $[a,b,a,c,b]$. Return the elements of $f^{-1}(\{a,c\})$ as a vector in increasing order.`,
    expected: ["a", "b", "a", "c", "b"].flatMap((value, index) =>
      ["a", "c"].includes(value) ? [index + 1] : [],
    ),
  },
  {
    id: "injective-surjective-and-bijective-maps-09",
    prompt: t`Let $f:\{a,b,c,d\}\to\{1,2,3\}$ have values $[2,1,2,3]$ in the displayed domain order. Return its $4\times3$ incidence matrix, with entry $1$ exactly when the row element maps to the column label.`,
    expected: [2, 1, 2, 3].map((value) =>
      range(3, 1).map((target) => Number(value === target)),
    ),
  },
  {
    id: "equivalence-relations-and-partitions-01",
    prompt: t`An equivalence relation has exactly three classes, of sizes $3$, $3$ and $2$. How many ordered pairs belong to the relation?`,
    expected: [["a", "b", "c"], ["d", "e", "f"], ["g", "h"]].flatMap((block) =>
      product(block, block),
    ).length,
  },
  {
    id: "equivalence-relations-and-partitions-02",
    prompt: t`On $A=\{0,1,\ldots,8\}$, define $xRy$ when $\lfloor x/3\rfloor=\lfloor y/3\rfloor$. Return the elements of $[4]$ in increasing order.`,
    expected: range(9).filter((x) => Math.floor(x / 3) === Math.floor(4 / 3)),
  },
  {
    id: "equivalence-relations-and-partitions-04",
    prompt: t`On $A=\{-3,-2,-1,0,1,2,3\}$ let $xRy$ mean $|x|=|y|$. Return $[|[-2]|,|A/R|]$.`,
    expected: (() => {
      const a = range(7, -3);
      return [
        a.filter((x) => Math.abs(x) === Math.abs(-2)).length,
        new Set(a.map(Math.abs)).size,
      ];
    })(),
  },
  {
    id: "equivalence-relations-and-partitions-06",
    prompt: t`The partition of $\{1,2,3,4\}$ is $\{1,3\},\{2,4\}$. Return the $4\times4$ matrix of its equivalence relation in row and column order $1,2,3,4$.`,
    expected: matrix([1, 2, 3, 4], (a, b) =>
      [
        [1, 3],
        [2, 4],
      ].some((block) => block.includes(a) && block.includes(b)),
    ),
  },
  {
    id: "equivalence-relations-and-partitions-09",
    prompt: t`On $A=\{1,2,3,4,5\}$, start with $R=\{(1,2),(3,4),(4,5)\}$. How many new ordered pairs must be added to obtain the smallest equivalence relation containing $R$?`,
    expected: (() => {
      const vertices = range(5, 1),
        edges = [
          [1, 2],
          [3, 4],
          [4, 5],
        ];
      const bidirectional = [...edges, ...edges.map(([a, b]) => [b, a])];
      return (
        vertices.reduce(
          (count, source) =>
            count + reachable(vertices, bidirectional, source, false).length,
          0,
        ) - edges.length
      );
    })(),
  },
  {
    id: "partial-orders-and-hasse-diagrams-01",
    prompt: t`Let $P=\{1,2,3,6,9,18\}$ be ordered by divisibility. How many cover edges appear in its Hasse diagram?`,
    expected: covers([1, 2, 3, 6, 9, 18], (a, b) => b % a === 0).length,
  },
  {
    id: "partial-orders-and-hasse-diagrams-02",
    prompt: t`For $\mathcal P(\{a,b\})$ ordered by inclusion, return $[\text{number of minimal elements},\text{number of maximal elements},\text{number of cover edges}]$.`,
    expected: (() => {
      const vertices = subsets(["a", "b"]),
        p = properties(vertices, subset);
      return [p[0], p[1], covers(vertices, subset).length];
    })(),
  },
  {
    id: "partial-orders-and-hasse-diagrams-04",
    prompt: t`In the divisibility poset $P=\{2,3,4,6,8,12\}$, return $[\text{number of minimal elements},\text{number of maximal elements},\text{least exists},\text{greatest exists}]$, encoding each existence answer by $1$ for yes and $0$ for no.`,
    expected: properties([2, 3, 4, 6, 8, 12], (a, b) => b % a === 0),
  },
  {
    id: "partial-orders-and-hasse-diagrams-06",
    prompt: t`Order the points $p=(0,1)$, $q=(1,0)$, $r=(1,1)$ coordinatewise: $(u_1,u_2)\preceq(v_1,v_2)$ iff both coordinates are at most their counterparts. Return the $3\times3$ weak-order matrix in row and column order $p,q,r$.`,
    expected: matrix(
      [
        [0, 1],
        [1, 0],
        [1, 1],
      ],
      (a, b) => a.every((coordinate, i) => coordinate <= b[i]),
    ),
  },
  {
    id: "partial-orders-and-hasse-diagrams-09",
    prompt: t`In $\mathcal P(\{a,b,c\})$ ordered by inclusion, how many unordered pairs of distinct subsets are incomparable? Count each pair only once.`,
    expected: (() => {
      const vertices = subsets(["a", "b", "c"]);
      let count = 0;
      for (let i = 0; i < vertices.length; i += 1)
        for (let j = i + 1; j < vertices.length; j += 1)
          if (
            !subset(vertices[i], vertices[j]) &&
            !subset(vertices[j], vertices[i])
          )
            count += 1;
      return count;
    })(),
  },
  {
    id: "closures-and-transitive-reduction-01",
    prompt: t`On ordered vertices $1,2,3$, let $R=\{(1,2),(2,3)\}$. Return the $3\times3$ matrix of the positive-length transitive closure $R^+$, using row-to-column reachability.`,
    expected: reachMatrix(
      [1, 2, 3],
      [
        [1, 2],
        [2, 3],
      ],
    ),
  },
  {
    id: "closures-and-transitive-reduction-02",
    prompt: t`On $A=\{1,2,3\}$ let $R=\{(1,1),(1,2),(3,2)\}$. How many pairs are added by taking the reflexive closure?`,
    expected: [1, 2, 3].filter(
      (vertex) =>
        ![
          [1, 1],
          [1, 2],
          [3, 2],
        ].some(([a, b]) => a === vertex && b === vertex),
    ).length,
  },
  {
    id: "closures-and-transitive-reduction-04",
    prompt: t`On $A=\{1,2,3,4\}$ let $R=\{(1,2),(2,3),(2,4)\}$. Return $[|R^+|,|R^*|]$, where $R^+$ uses positive-length paths and $R^*$ also permits zero-length paths.`,
    expected: [true, false].map((positiveOnly) =>
      reachMatrix(
        [1, 2, 3, 4],
        [
          [1, 2],
          [2, 3],
          [2, 4],
        ],
        positiveOnly,
      )
        .flat()
        .reduce((a, b) => a + b, 0),
    ),
  },
  {
    id: "closures-and-transitive-reduction-05",
    prompt: t`A DAG on $1,2,3,4,5$ has edges $(1,2),(1,3),(2,4),(3,4),(1,4),(4,5),(2,5),(3,5),(1,5)$. Return $[\text{edges retained in its transitive reduction},\text{edges removed}]$.`,
    expected: (() => {
      const v = [1, 2, 3, 4, 5],
        e = [
          [1, 2],
          [1, 3],
          [2, 4],
          [3, 4],
          [1, 4],
          [4, 5],
          [2, 5],
          [3, 5],
          [1, 5],
        ];
      const retained = e.filter(
        ([a, b], index) =>
          !reachable(
            v,
            e.filter((_, i) => i !== index),
            a,
          ).includes(b),
      ).length;
      return [retained, e.length - retained];
    })(),
  },
  {
    id: "closures-and-transitive-reduction-08",
    prompt: t`On ordered vertices $1,2,3$, take $R=\{(1,2),(2,3)\}$. Return the $3\times3$ matrix of the symmetric closure $R\cup R^{-1}$ only.`,
    expected: (() => {
      const r = [
        [1, 2],
        [2, 3],
      ];
      return matrix([1, 2, 3], (a, b) =>
        r.some(([x, y]) => (a === x && b === y) || (a === y && b === x)),
      );
    })(),
  },
  {
    id: "closures-and-transitive-reduction-09",
    prompt: t`On ordered vertices $1,2,3$, let $R=\{(1,2),(2,1),(2,3)\}$. Return the matrix of its positive-length transitive closure $R^+$.`,
    expected: reachMatrix(
      [1, 2, 3],
      [
        [1, 2],
        [2, 1],
        [2, 3],
      ],
    ),
  },
];
