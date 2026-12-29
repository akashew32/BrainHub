# Linear algebra stage 2 review

Released content follows the six canonical second-stage topics in their catalog order. It contains 24 original teaching sections, 12 fully solved examples and 60 questions: 38 numerical/vector/matrix items, 17 choices and five structured proofs. Each lesson has eight practice questions, two reserved exam questions and at least one foundation and one core practice question.

## Numerical evidence

The pure `tools/stages/linear-algebra-stage-2.mjs` module exports all 38 numerical targets as `{id, prompt, expected}`. It imports no application bank or grader and performs no file I/O. Its independent reduction, triangular substitution and LU reconstruction use exact BigInt rational arithmetic; ordinary numbers are produced only for the final expected values. Full literal prompts bind the calculations to their hypotheses.

The models check complete augmented-row updates, unique solutions, rectangular and rank-deficient RREFs, pivot indices, free-coordinate special solutions, specified particular solutions, null-direction shifts, ranks, right-hand-side compatibility and permuted triangular solves. Proposed particular/null premises are checked before computing their translated vector. Every computed LU is reconstructed exactly against its original matrix.

Exceptional real parameter values are derived from symbolic linear conditions, not inferred from a finite grid. The accompanying comments distinguish a redundant zero row from a contradictory one and explain why all other real parameter values have the stated classification. Canonical normalizations, free-coordinate choices, vector order and matrix-row presentation are specified wherever an otherwise nonunique mathematical answer would be inappropriate for a fixed-answer grader.

## Choice review

| Question                                    | Unique-choice justification                                                                                                                                                                              |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| gaussian-and-gauss-jordan-elimination-05    | Adding a multiple of a different whole augmented row is always reversible; the other operations can erase, change or fail to define an equation.                                                         |
| row-echelon-and-reduced-row-echelon-form-01 | Exactly one matrix has a valid staircase but fails the extra unit-pivot/cleared-column requirements. The alternatives are reduced or fail echelon conditions.                                            |
| row-echelon-and-reduced-row-echelon-form-04 | Unit pivots and zeros above as well as below each pivot are the additional reduced conditions; square shape or all-column pivots are unnecessary.                                                        |
| row-echelon-and-reduced-row-echelon-form-07 | Complete RREF is unique; operation sequences and intermediate echelon matrices need not agree.                                                                                                           |
| row-echelon-and-reduced-row-echelon-form-08 | The augmented-only pivot represents zero equal to one, not a pivot for the second unknown.                                                                                                               |
| pivot-and-free-variables-05                 | Consistency plus one genuinely free real coordinate produces infinitely many distinct solutions.                                                                                                         |
| pivot-and-free-variables-06                 | The proposed one-parameter family satisfies the equation but omits allowed nonzero third coordinates; a concrete omitted solution is provided.                                                           |
| pivot-and-free-variables-10                 | Only the selected independent two-parameter family both satisfies the equation and covers every pair of free coordinates. The other families have a wrong sign, fixed free coordinate or missing offset. |
| homogeneous-and-nonhomogeneous-systems-01   | The zero vector always solves a homogeneous system, but need not be its only solution.                                                                                                                   |
| homogeneous-and-nonhomogeneous-systems-04   | Subtracting solutions cancels their equal nonzero images. The competing expressions retain a nonzero multiple of the right-hand side.                                                                    |
| homogeneous-and-nonhomogeneous-systems-05   | A trivial nullspace proves at most one solution without promising that every right-hand side is reached.                                                                                                 |
| homogeneous-and-nonhomogeneous-systems-10   | Two coefficient-row pivots give consistency for every two-dimensional right-hand side; three unknowns leave one affine-line parameter.                                                                   |
| rank-and-consistency-02                     | An increased augmented rank is exactly the inconsistency criterion, even if its value equals the unknown count.                                                                                          |
| rank-and-consistency-05                     | Full column rank makes a consistent tall system unique, while full row rank would be needed for every right-hand side.                                                                                   |
| rank-and-consistency-10                     | The repeated left-hand side forces equality of its two right-hand sides; the other coefficient row stays independent for every value of its parameter.                                                   |
| lu-factorization-06                         | Under the explicit convention PA=LU, the lower solve uses Pb before the upper solve. A general permutation need not equal its transpose.                                                                 |
| lu-factorization-08                         | A zero proposed diagonal pivot can obstruct no-exchange LU even for an invertible matrix; the lower-left entry gives a direct contradiction to an unpermuted triangular product.                         |

## Proof review

Each graph is acyclic, contains only genuine logical prerequisites and has a substantive private rationale for every step. A converse or independent reduction path is not forced into an artificial total order.

| Question                                    | Dependency argument                                                                                                                                                                                                |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| gaussian-and-gauss-jordan-elimination-08    | Old solutions satisfy the replacement equation; new solutions satisfy the old equation after inversion. Equality requires both directions.                                                                         |
| row-echelon-and-reduced-row-echelon-form-10 | Invert the B-to-R path, then compose it with A-to-R. The two initial paths can be established independently.                                                                                                       |
| pivot-and-free-variables-07                 | In an assumed zero relation, each free coordinate exposes its corresponding coefficient. The zero right-hand side forces every coefficient to vanish.                                                              |
| homogeneous-and-nonhomogeneous-systems-07   | Subtract a particular solution to obtain a null vector, and check the converse by adding an arbitrary null vector. These prove both set inclusions.                                                                |
| rank-and-consistency-08                     | A solution turns right-hand-side entries into row dot products. The specified row dependence then imposes the necessary weighted compatibility condition. No claim of sufficiency for a single dependence is made. |

## Worked-example review

All 12 examples were checked independently: a three-equation elimination/back-substitution solve; a required row exchange with fixed variable order; conversion from REF to RREF; two different REF matrices with one canonical reduced form; a complete two-parameter affine family; independent homogeneous special directions; compatible versus incompatible dependent equations; sums versus differences of nonhomogeneous solutions; equal versus increased augmented rank; a real parameter separating a unique solution from redundancy or inconsistency; no-exchange LU followed by two triangular solves; and PA=LU with the correctly permuted right-hand side.

The LU discussion explicitly excludes pivot-row rescaling from the ordinary multiplier construction, does not claim that invertibility guarantees no row exchanges, and states the permutation convention. The final reserved solve uses a three-cycle permutation so that silently replacing P with its inverse would change the computation.

## Scope references

Definitions and topic coverage were checked against primary MIT materials. All teaching prose, numerical data, examples and questions are original BrainHub content.

- [MIT 18.06 syllabus: systems, pivots, complete solutions and LU](https://ocw.mit.edu/courses/18-06-linear-algebra-spring-2010/pages/syllabus/).
- [MIT 18.06 Lecture 7: pivot variables and special solutions](https://ocw.mit.edu/courses/18-06-linear-algebra-spring-2010/resources/lecture-7-solving-ax-0-pivot-variables-special-solutions/).
- [MIT elimination and factorization notes](https://ocw.mit.edu/courses/18-06-linear-algebra-spring-2010/4d876a9159e32543eb0d73b4d4382f4c_MIT18_06S10ZoomNotes.pdf).

The parent independently reviewed every item and verified the real published stage through teaching, all six practice sets, stage-specific readiness, its reserved exam, diagnostics, privacy projection and browser rendering. Detailed release evidence is recorded in ROADMAP_DELIVERY_21_40.md.
