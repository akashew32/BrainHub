# Discrete mathematics stage 2: review and handoff

Published source: `backend/app/roadmaps/stages/discrete-math-stage-2.json`, with independent models at `tools/stages/discrete-math-stage-2.mjs` and an explicit release-manifest entry. The author’s isolated development scripts are not part of the release.

The bank has the six canonical topics in public catalog order, **24 teaching sections, 12 worked examples and 60 questions**. Each lesson has eight practice questions (four foundation, four core) and two reserved questions. The mix is **32 number/vector/matrix questions, 21 choices and seven structured proofs**. Every numeric key has its own complete literal prompt binding and independent finite construction/enumeration in the model module; it imports no curriculum, answer key, grader or author script.

The teaching moves from membership proofs and power-set encodings through function fibers, quotient well-definedness, minimal versus least elements, Hasse covers, positive versus reflexive path reachability and finite DAG reduction. Empty sets, empty indexing families, zero-length paths and isolated vertices are handled explicitly. The quotient exercises do not confuse a class with its representative, and order exercises consistently use the declared ambient set.

## Review findings and improvements

- The indexed-complement question explicitly restricts its arbitrary element to the universe; otherwise the universal-exclusion alternative would also hold for objects outside the complement's universe.
- Power-set and product examples keep types distinct even when two constructions happen to have the same finite size. The separate constrained-product question requires selecting different numbers of pairs in the two rows.
- Inverse-image questions use increasing element order, and relation/mapping matrices explicitly specify both row and column labels.
- Finite bijection arguments explicitly retain finiteness. Composition questions distinguish the property forced on the first map from the one forced on the second.
- Equivalence closure completes whole forced blocks, including diagonals, rather than treating listed links as the entire equivalence relation.
- Minimal/least and maximal/greatest are tested separately; the integer 1 is never silently inserted into a divisor poset that excludes it.
- Every closure question defines positive-length versus zero-length conventions. The cyclic closure example has self-reachability on cycle vertices and no positive self-reachability at its terminal vertex.
- Reduction uniqueness is restricted to finite DAGs. The explanation now gives opposing three-cycle orientations as a concrete reason not to extend uniqueness to general cyclic graphs.
- Proofs use prerequisite graphs rather than a single arbitrary total ordering. Independent injectivity/surjectivity or axiom checks may occur in either order when their logic permits it. All seven graphs are acyclic and contain no duplicate or redundant dependency edge.

## Choice review

Every choice has one correct answer and three distinct distractors. These mathematical checks supplement the grader's exact-choice contract.

| Topic / question | Correct claim and independent review                                                                                                                  |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sets 03          | De Morgan requires both complement memberships; a union of complements permits an element absent from only one set.                                   |
| Sets 05          | The empty set is both an element of the displayed singleton and a subset of it; the singleton has size one.                                           |
| Sets 08          | Excluding every indexed set is universal, including the empty-index case; the element is restricted to the fixed universe.                            |
| Sets 10          | Both sides require membership in A and B and exclusion from C; the other identities lose or misplace a condition.                                     |
| Products 03      | Distinct first coordinates disprove equality of the two swapped ordered pairs.                                                                        |
| Products 05      | Containment in an intersection is exactly simultaneous containment in both sets; union and difference candidates fail, including on the empty subset. |
| Products 10      | Choose a subset of each factor independently, giving 2^(m+n), rather than subsets of all mn pairs.                                                    |
| Functions 02     | Equal affine outputs force equal integer inputs, but zero has no integer preimage.                                                                    |
| Functions 05     | A collision in f survives composition; unused intermediate values can still collide under g.                                                          |
| Functions 08     | One output lies in an intersection exactly when it lies in both factors; images can lose equality through collisions or missed targets.               |
| Equivalence 03   | The neighbor relation has self-pairs and reversed pairs, but 0R1 and 1R2 fail to imply 0R2.                                                           |
| Equivalence 05   | A shared class member forces the whole classes equal; representatives themselves need not be equal.                                                   |
| Equivalence 08   | Equal quotient inputs require identical outputs under every representative, which means h is constant on classes.                                     |
| Equivalence 10   | Intersection preserves all three axioms. A union can chain an R-edge and S-edge without containing their consequence.                                 |
| Orders 03        | Two incomparable minimal elements prevent a least element; the top element is above every node.                                                       |
| Orders 05        | Antisymmetry restricts mutual comparisons to equality; the distractors state symmetry, prohibit comparability or demand totality.                     |
| Orders 08        | The ambient upper bound 12 is outside the selected pair; neither 3 nor 4 is greatest under divisibility.                                              |
| Orders 10        | b,a,d,c satisfies a<c, b<c and b<d; each other listed sequence violates at least one specified comparison.                                            |
| Closures 03      | Symmetry adds reversals but not every path consequence; the other claims delete original data or confuse positive and reflexive closure.              |
| Closures 06      | Finite DAG cover edges are unique; opposing directed three-cycles show why general reachability reductions need not be unique.                        |
| Closures 10      | Undirected finite-path reachability with identity is an equivalence relation and is forced inside every equivalence superrelation.                    |

## Verification evidence

Reproduce the authoritative current mathematics audit from the repository root:

```powershell
node tools/verify_math_curriculum.mjs
node --test tools/tests/original-math-answers.test.mjs tools/tests/released-stages.test.mjs
```

The stage audit checks canonical catalog identity/order, exact envelope/lesson fields, original IDs/prompts against the baseline, independent values for **32 numeric keys**, all hints/feedback, the practice/reserved split, all matrix/vector shapes, and strict KaTeX on every mathematical fragment. It also enumerates every permutation of each proof's four or five steps: **18 valid and 246 invalid orders**.

The frozen audit rendered **751 strict KaTeX fragments** successfully. Every displayed proof is scrambled: ascending step order is rejected by both the graph audit and the actual grader. Final formatting and the draft grader-check script's Ruff checks passed.

The separate read-only application-grader check calls the existing pure `grade` function with no pytest, API, database or curriculum writes. It verifies all **60 reference keys**, all **84 offered choice options**, rejects one changed numeric coordinate in every numeric question, and checks the same **264 proof permutations** against their dependency requirements. Scalar equivalent-fraction inputs are accepted. Numeric models independently establish the keys; grader checks establish functional compatibility.

Checked primary references, used to verify standard definitions and assumptions rather than to copy teaching text or exercises:

- [MIT OpenCourseWare: Mathematics for Computer Science](https://ocw.mit.edu/courses/6-042j-mathematics-for-computer-science-spring-2015/resources/mit6_042js15_textbook_pdf/)
- [Cornell CS 2800: equivalence classes and quotient sets](https://www.cs.cornell.edu/courses/cs2800/2017fa/lectures/lec19-equivalence.html)
- [Cornell CS 280: relation matrices, closures and path reachability](https://www.cs.cornell.edu/courses/cs280/2001sp/handouts/h27.pdf)

## Parent review and publication

The parent independently read all sixty questions, every teaching section and worked example, and all seven graphs. It corrected the missing command backslashes in the intersection-of-equivalences choices, changed the assessed class sizes to 3/3/2 (22 ordered pairs), and changed the assessed divisor poset to {2,3,4,6,8,12} (two minimal, two maximal, no least or greatest). These instances now differ from the worked examples. The corresponding pure enumeration inputs and full literal bindings were updated together. The cyclic-reduction explanation now specifies one common six-edge original graph whose two directed-cycle subgraphs demonstrate nonuniqueness.

The current stage renders 754 strict mathematics fragments; its 32 independently checked numerical keys and all actual assessment journeys pass. Full cumulative backend verification passes 865 tests. Source/remote release evidence is recorded in ROADMAP_DELIVERY_21_40.md.
