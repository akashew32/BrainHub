# Calculus stage two: reviewed alternate forms

This release adds 24 original practice forms to limits and continuity, four
distinct nonproof families in each of six canonical lessons. It preserves all
original questions, reserved items, previous forms, and stable family IDs. Ten
scalar forms and six two-coordinate vectors have independent exact numerical
models; eight four-option theory questions have full reviewed prompt, option and
rationale bindings. Each raw correct-option position occurs twice.

## Changes in reasoning

| Lesson                                    | Families       | New task relative to the original                                                                                                                                                                                                                                                                |
| ----------------------------------------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Numerical, graphical and algebraic limits | 01, 03, 05, 08 | Recover a canceled center from its limit; recover a positive radical parameter from a reciprocal limit; construct a finite-sample counterexample using a genuine sample-free neighborhood; fit two coefficients to cancellation and a prescribed finite limit.                                   |
| One-sided and infinite limits             | 01, 04, 07, 08 | Infer an absolute-value scale from the observed left limit; correct both pole signs when the numerator is negative; infer the largest strict blow-up bound from a fixed open radius; infer an accuracy denominator on a tail with its endpoint included.                                         |
| Limit laws and squeeze                    | 01, 04, 05, 06 | Recover an individual limit from a known combination; recover a positive frequency from a half-angle limit; distinguish a nonzero limiting denominator from a zero isolated point value; refute the claim that unequal outer limits imply nonexistence.                                          |
| Continuity and discontinuities            | 02, 04, 05, 07 | Join three branches at two inputs; infer a parameter from hole height while preserving a remaining pole; disprove necessity of the standard composition hypotheses using the inner image; recover a negative scale from a signed floor jump.                                                     |
| Intermediate and extreme values           | 01, 02, 05, 08 | Check a multiple-root counterexample against all endpoint data; reconstruct and validate a previous sign-changing bracket; distinguish a routine's strict certificate rule from its unknown actual error; infer a distance-function center from its flat minimum and find the resulting maximum. |
| Epsilon–delta intuition                   | 01, 03, 04, 08 | Infer the largest integer slope for a fixed open radius; diagnose an existential radius chosen after the input; recover a tolerance on a fixed discrete grid using only a stated certificate; supply a concrete witness against an enlarged neighborhood.                                        |

Each form preserves its parent's kind, concept and difficulty. Algebraic
conditions, inverse inference, counterexample validation, interval endpoints and
certificate scope are changed deliberately. None is obtained only by replacing
the parent's numbers, and none reproduces a worked example as an assessment.

## Conditions checked during review

All radical parameters used for a two-sided local calculation are positive.
Cancellation is restricted to a punctured neighborhood. Sine and cosine limits
explicitly use radians, with a positive frequency to remove the sign ambiguity.
The composition counterexample has a defined composite on every real input.
The hole/pole parameter excludes the accidental second cancellation.

The finite-sample counterexample specifies a nonempty finite set of nonzero
inputs; its positive minimum distance from zero supplies an actual neighborhood
on which the new function is constant. This is an exact construction rather
than an inference from additional samples.

The endpoint and certificate questions received a separate review:

- The open input radius in the blow-up problem excludes the boundary that would
  attain 72; the strict lower bound 72 is therefore valid and sharp.
- The closed tail begins at 19, where the error actually attains 1/20. A strict
  output bound of 1/m therefore permits at most the integer m=19.
- The linear error ball is open, so equality of slope times radius with epsilon
  is allowed. Its largest integer slope is 6.
- The bisection question explicitly asks when a routine's reported midpoint
  bound is itself strictly below 1/8. Four halvings give equality; five satisfy
  that stated stopping rule. It does not claim that the actual unknown root
  error cannot already be smaller.
- The quadratic tolerance question asks only what follows from its stipulated
  sufficient certificate. The smallest permitted tolerance numerator is 42,
  without claiming this certificate is the optimal quadratic estimate.

## Independent models and release policy

The numerical module imports no bank, stored answer, application code or grader.
It uses reduced BigInt fractions, polynomial coefficient matching and
evaluation, exact rational square roots, open/closed threshold arithmetic,
piecewise-linear breakpoint evaluation and an exact stopping-rule search. The
eight theory bindings have independently reviewed rationales, with numerical
witnesses where appropriate; theorem claims still receive editorial review.

The literal reviewed loader allowlist in this authoring checkout contains only
`probability:1`, `linear-algebra:1` and `calculus:1`. Each pins the exact family
set, canonical filenames and per-bank numerical/choice counts. Manifest edits,
source copies, path fields or a complete unreviewed fourth bank and module do
not authorize another release. Aggregate later-form counts are exactly 72
forms, 49 numerical models and 23 choice reviews. The separate exact 120
foundation-form and 179 original-model guarantees are unchanged.

## Verification and provenance

The dedicated Node suite mutates all 22 numerical coordinates, every complete
prompt, all choice answers and distractors, and theory rationale completeness.
It checks the endpoint and stopping-rule alternatives explicitly, as well as
shape/nonfinite values, model coverage, private fields, family metadata,
reserved/proof exclusion, balanced positions, exact allowlist identity and
paths, missing original stages and complete unauthorized releases. Existing
probability and linear algebra mutations remain active with three-release
fixtures. CI runs the new calculus suite explicitly.

Real API tests verify all six rotations, stage-specific mastery, unchanged
reserved exams, numerical/vector grading and order, unfinished raw vector
drafts, frozen replay/hints/grading despite current-bank corruption, original
assignment survival across publication, unsubmitted projection/export privacy,
and invalid-bank rejection. The handoff records exact commands and results.

Underlying definitions and hypotheses were checked against UBC's CLP-1 pages
on [function limits](https://personal.math.ubc.ca/~CLP/CLP1/clp_1_dc/sec_lim_func.html),
[continuity and intermediate values](https://personal.math.ubc.ca/~CLP/CLP1/clp_1_dc/sec_1_6.html)
and [formal limit quantifiers](https://personal.math.ubc.ca/~CLP/CLP1/clp_1_dc/sec_opt_formal_limit.html).
All exercises, choices, hints and explanations in this release are newly
authored. The authoring checkout performs no build, browser run, commit or push;
those integration actions belong to the parent delivery cycle.

Root independently reworked all 24 prompts/keys/solutions. A separate reviewer recomputed all 16 numerical keys with Fraction/algebra/bounded searches and checked all 24 prompts and eight choice sets, finding no mathematical or repetition defect. It found two stray literal backslashes before apostrophes in prose; root removed those without changing prompts, answers or the independent mathematical models. Final integration evidence follows in the delivery ledger.
