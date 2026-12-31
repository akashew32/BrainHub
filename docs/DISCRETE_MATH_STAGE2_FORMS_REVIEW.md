# Discrete mathematics stage two: alternate-form review

This release adds **24 original alternate practice forms**, exactly four distinct nonproof families for each of the six sets, maps and relations lessons (stage index 1). The bank contains six scalar answers, seven vectors, three matrices and eight choices. All 59 numerical coordinates have independent exact model coverage. Choice positions are balanced twice per position, with a varied display schedule.

Every form preserves its original parent's kind, concept, difficulty and stable family ID. The sixty original questions and twelve reserved questions are unchanged; no reserved or proof family gains an alternate. Each lesson still has ten original questions and eight practice families, with twelve physical practice forms after this addition. Existing foundation forms and frozen assignments remain separate.

## Changes in reasoning

| Lesson                  | Four distinct alternate tasks                                                                                                                                                                                                                                                    |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Set operations          | Normalize a union followed by removal from input membership vectors; recover overlap from duplicate-entry evidence; remove an empty element without recursively removing a nested element; encode complemented union/exclusive membership in a prescribed nonstandard row order. |
| Products and power sets | Evaluate nested empty-set products and power sets; characterize fixed pairs of a coordinate-swap encoder; recover a factor size from a power-set size; select arbitrary relations under required, forbidden and absent-row constraints.                                          |
| Maps                    | Track fibers after a codomain-merging composition; classify an affine map over the rationals; extend a fixed partial injection; find the additional points introduced by image-then-preimage saturation.                                                                         |
| Equivalence relations   | Recover a missing class before counting ordered relation pairs; diagnose a word-coordinate transitivity failure; distinguish a binary-word class from the quotient of all weight classes; test representative independence of integer-valued rules on a quotient.                |
| Partial orders          | Recompute covers after removing ambient divisors; use finite unique minimality to infer leastness; encode a mixed product with the second coordinate reversed; distinguish two incomparable upper bounds from a least upper bound.                                               |
| Closures and reduction  | Recover positive-cycle diagonals without zero-length paths; compare two genuinely noncommuting closure compositions; count only missing diagonals when adding reflexivity; recompute a DAG reduction after one new edge makes two old edges redundant.                           |

These variations change the input representation, inference direction, constraints or boundary argument. They are not copies of the original calculation with substituted numbers.

## Mathematical review

The independent module imports no bank, key, grader, application code or I/O. It binds each full prompt literally; choices additionally bind the full option list and a substantive editorial rationale. Numerical models construct actual finite sets, relation subsets, fibers and assignments; Boolean truth conditions and positive-path BFS determine matrices. BigInt counts and power comparisons remain exact before safe conversion of these small final values. The DAG reduction independently searches every edge subset preserving reachability and checks its unique minimizing chain.

Review checked the following boundaries:

- Empty set, singleton of empty set, and singleton of that singleton are distinct. Set difference removes elements at the stated outer level.
- A power set of an empty set has one element; an empty product factor makes the product empty. Parentheses are part of each complete prompt binding.
- Binary relations are arbitrary subsets of the pair universe, not necessarily functions. Fixed present/absent constraints concern distinct pairs.
- The affine-map domain and codomain are rational, so solving for the preimage stays in the domain. Inverse images remain meaningful for noninjective maps.
- Class-pair counts include diagonal ordered pairs. Quotient elements are whole classes, not individual representatives. Congruence modulo four preserves parity even for negative representatives.
- A unique minimal element is least under the explicit nonempty **finite** hypothesis: descent below any element ends at that unique minimal element. This is not asserted for arbitrary infinite posets.
- Covers are recomputed within the retained poset, and a least upper bound must be below all other upper bounds in the same ambient order.
- Positive-length reachability can contain diagonal pairs created by cycles. It need not contain isolated-vertex diagonals. Every prompt states whether zero-length paths are admitted; no notation alone supplies that convention.
- A final symmetric union does not perform another transitive completion. DAG reduction is recomputed after an edge addition, rather than retaining an obsolete previous cover set.

Relation, partition and order definitions were checked against original university teaching material. All new wording, finite data, questions, hints and explanations are authored for BrainHub. [MIT 6.042 relations notes](https://web.mit.edu/neboat/Public/6.042/relations.pdf)

The representative-independence criterion was checked against Cornell's discussion of functions on equivalence classes. [Cornell CS 2800 equivalence classes](https://www.cs.cornell.edu/courses/cs2800/2017fa/lectures/lec19-equivalence.html)

Relation matrices and closure minimality were checked against Cornell's relation notes. That source uses a different path-star naming convention; these BrainHub prompts explicitly define positive versus zero-length reachability. [Cornell CS 280 relation matrices and closures](https://www.cs.cornell.edu/courses/cs280/2001sp/handouts/h27.pdf)

## Independent review and regression evidence

A second agent read all 24 forms against their parents, reviewed all eight choice sets, and independently recomputed all sixteen numerical forms without importing the authored model or application. No mathematical or editorial defect was found. Its independent enumeration checked all 242 labeled partial orders on one through four elements; all 88 with a unique minimal element have it least. It also checked quotient parity on negative and positive representatives and independently verified the revised DAG reachability. The committed audit suite repeats the exhaustive poset check and uses Boolean matrix path powers, separate from the model's adjacency-list BFS, to verify cycle diagonals and closure-order differences.

Twenty dedicated Node tests cover every numerical coordinate mutation, every complete prompt binding, each choice key and distractor, field/shape corruption, reserved/proof parents, model coverage, four-per-lesson coverage and normalized row ordering. The model's import/I/O independence has a source-boundary regression. Repository mutations require the exact reviewed banks, families, counts and filenames; even a complete additional bank/model cannot authorize itself through a manifest edit.

The isolated fixture deliberately includes the prior probability and linear-algebra releases. Its private literal policy authorizes exactly those two releases plus this discrete-math release, pinning each bank/model filename, 24-family set and numerical/choice count. The verifier requires exactly 3 later releases, 72 forms, 49 numerical models and 23 reviewed choices. These are separate from the unchanged **120 foundation forms** and **179 original numerical models**. Integration must reconcile the deliberately reviewed calculus/analysis releases without changing the manifest into an arbitrary module loader.

Twelve real backend cases cover all six topic rotations, independent qualification without stage-zero/stage-three effects, unchanged reserved exams, integer-vector/matrix grading, row-order and cycle-diagonal rejection, incomplete raw matrix drafts, unsubmitted assignment and owned-export privacy, frozen replay/hints/grading after invalid current publication, recovery across first form publication, and six invalid-bank mutations. The broad related backend run passes 167 cases; the final twelve cases pass after strengthening export checks to exclude every new private solution. Full application mypy, changed-file Ruff, Prettier, the full curriculum verifier and related Node audits pass. Exact commands and integration limitations are in the isolated handoff; no build, server or remote push is claimed here.

Root independently reworked all 24 prompts, keys, solutions and option sets. A separate calculus reviewer recomputed all 16 numerical keys without the authored model or grader and checked 242 labeled posets, all 88 unique-minimal cases, quotient representatives and reachability/reduction constructions, finding no defect. Cumulative integration preserves the current-byte model guard and all four previous releases, with a literal five-bank expectation and exact 120/79/41 aggregate. Initial exact-count/ordinal fixture assumptions were reconciled without weakening any unreviewed-file rejection. Final 128 Node suites and 1,094 backend cases pass; full evidence appears in the ledger.
