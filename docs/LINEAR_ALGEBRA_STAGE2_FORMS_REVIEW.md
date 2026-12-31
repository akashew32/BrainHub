# Linear algebra stage two: reviewed alternate forms

This release adds 24 original practice forms to elimination and LU: four distinct
nonproof families in each of six lessons. The 60 original questions, 12 reserved
questions, all earlier alternate forms, and all stable identities are preserved.
There are 16 numerical forms (four scalars, eight vectors, four matrices) and
eight four-option choices. Correct options occupy each raw position twice.

## Mathematical and editorial review

The exercises use real systems, complete augmented operations, coefficient-rank
conventions, and the explicitly stated factorization convention `PA = LU`.
Special directions have ordered unit free-coordinate patterns; this specifies a
unique output rather than accepting one arbitrary spanning basis. A nontrivial
three-cycle distinguishes `P` from its inverse. A nonzero right-hand side is
stated where it is needed to distinguish a sum from a homogeneous solution.

Each alternate changes the inference, representation, or error diagnosis from
its parent. The family suffix below identifies the preserved original family.

| Lesson                   | Families       | New reasoning task                                                                                                                                                                                                                                              |
| ------------------------ | -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Gaussian elimination     | 01, 02, 04, 05 | Recover an old augmented row; infer a multiplier from a nonpivot log entry; invert a complete elimination stage; diagnose a forgotten right-hand-side operation.                                                                                                |
| REF and RREF             | 01, 03, 05, 07 | Explain a skipped-column echelon classification; use row equivalence to reduce an unknown input; infer pivots from free columns; detect incompatible canonical outputs.                                                                                         |
| Pivot and free variables | 01, 02, 04, 05 | Infer rank from freedom; recover free values from given pivot values; normalize an arbitrary spanning pair; reject a two-sample claim about a real solution family.                                                                                             |
| Homogeneous systems      | 01, 03, 04, 06 | Infer a zero right-hand side from a successful zero substitution; derive a null displacement from two affine solutions; correct a sum-versus-difference argument; use an additional linear measurement to select a homogeneous solution.                        |
| Rank and consistency     | 01, 02, 03, 06 | Determine rank from a symbolic row dependence and nonzero lower bound; infer a rank gap from a contradiction; reconstruct a missing coefficient row from the admissible right-hand-side plane; recover independent right-hand-side entries from redundant ones. |
| LU factorization         | 01, 02, 05, 06 | Translate an additive log to a stored reconstruction multiplier; obtain U after a specified permutation; solve a three-dimensional permuted factorization; apply the specified three-cycle to the lower right-hand side.                                        |

Review corrected the pivot-recovery example so its displayed equations genuinely
have coefficient pivots in columns 1 and 3. The compatibility exercise was also
revised from a larger version of its parent to the reverse missing-row inference.
These corrections were made before freezing the source and its literal bindings.

The independent module computes expectations using reduced BigInt fractions,
elimination, row reconstruction, free-coordinate normalization, and triangular
solves. It imports no application bank, stored answer, grader, or I/O helper.
Every full prompt and choice list is separately bound. The eight choices include
reviewed rationales, with structural or numerical checks where applicable;
mathematical theorem use still received editorial review.

Primary references checked for the underlying conventions were MIT's
[pivot variables and special solutions lecture](https://ocw.mit.edu/courses/18-06-linear-algebra-spring-2010/resources/lecture-7-solving-ax-0-pivot-variables-special-solutions/)
and [LU factorization lecture](https://ocw.mit.edu/courses/18-06-linear-algebra-spring-2010/resources/lecture-4-factorization-into-a-lu/).
The exercises, wording, numbers, hints and explanations here are newly authored.

## Release authorization

The later-form loader pins exactly `probability:1` and `linear-algebra:1` in a
literal reviewed allowlist. Each entry pins its family set, numerical and choice
counts, canonical bank filename, and canonical independent module filename.
Neither a new manifest entry nor a copied source and module can authorize a
third release. The manifest itself cannot supply paths. The separate exact 120
foundation-form and 179 original numerical-model guarantees remain unchanged.

The aggregate later-form gate now requires 48 forms, 33 numerical models and
15 bound choice reviews across those two releases. Existing probability mutation
tests retain their individual assertions and receive complete two-release file
fixtures, rather than suppressing the new loader requirements.

## Verification

The dedicated Node suite mutates every one of the 58 numerical coordinates,
every choice key, each complete prompt and each distractor. It also checks
matrix shape, nonfinite values, normalized direction order and scaling,
missing/duplicate/extra models, reserved and proof parents, private fields,
balanced option positions, missing original stages, exact release identities,
fixed family/count policies, path injection, and complete unauthorized releases.
CI runs this suite explicitly alongside the existing probability suite.

Real API tests cover all six lesson rotations, one form per family, independent
qualification of stage two, isolation of stages one and three, unchanged
reserved exams, fractions and normalized matrices through the actual grader,
unfinished matrix text drafts, frozen replay/hints/grading after current-bank
corruption, original frozen assignments across first publication, private
unsubmitted projection and owned export, and six invalid-bank mutations.

The delivery handoff records commands and exact observed results. No browser,
server, build, commit or push is performed in the authoring worktree; integration
verification and publication belong to the parent delivery cycle.

Root independently reworked all 24 prompts and solutions. A separate reviewer recomputed all 16 numerical forms and 58 coordinates using Python Fraction arithmetic, last-row-pivot reduction, direct row-log reversal, free-coordinate normalization and a direct solve after reconstructing A=P^{-1}LU, without authored model/grader imports. Every answer agrees; no remaining mathematical or repetition finding was reported. Main integration passes all 73 cumulative Node suites and 9,102 strict math fragments; final backend/release evidence follows in the ledger.
