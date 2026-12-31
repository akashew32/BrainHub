# Calculus stage three: differential calculus

This release authors the six canonical topics of stage index two. It adds six lessons, twenty-four teaching sections, twelve worked examples and sixty original exercises. Each lesson has eight practice items and two distinct reserved items. The bank contains thirty-three scalar questions, twelve vector questions, ten choices and five structured proofs.

The material progresses from finite difference-quotient limits to products and compositions, regular implicit curves, local inverses, finite Taylor jets and automatic differentiation. Later roadmaps remain outlines; this release does not claim to implement every application of derivatives or an automatic proof checker.

## Mathematical review

- First-principles questions distinguish a secant from its limit, continuity from differentiability, a finite derivative from an infinite slope, and the output/input units of a rate. Piecewise matching requires continuity before matching the finite one-sided slopes.
- The chain proof uses a first-order remainder with its value explicitly defined at a zero inner increment. It never divides by that increment, so a flat inner derivative and repeated inner values are covered.
- Implicit examples verify the point lies on the curve and give the nonzero partial derivative that justifies a local graph. Failure of that hypothesis is not treated as a classification theorem for every singular point.
- The logarithmic absolute-value proof explicitly assumes differentiability throughout a neighborhood. It fixes the nonzero sign locally and never silently applies a positive logarithm to a negative factor.
- Real variable powers use positive bases. The implicit variable-exponent question solves for the logarithmic derivative without requiring an unsupported logarithm expression in the answer parser.
- Inverse slopes use the preimage. The arcsine function's closed domain is separated from its open interval of finite derivatives, and every trigonometric derivative uses radian angles.
- Taylor coefficients use centered powers and factorials. Interval derivative bounds are required for Lagrange certificates. The least-degree exercise minimizes the specified sufficient certificate, not an actual error that the certificate may overestimate. A finite Taylor jet and existence of infinitely many derivatives do not imply global equality or an infinite-series representation.
- Dual-number pairs use a formal nilpotent symbol, not a small real finite-difference step. A nonunit seed scales the tangent. Reverse examples sum all contributions to a shared node, including two uses in a square and a third direct path. An executed branch slope does not establish differentiability at a corner; floating-point rounding is not claimed to disappear.

All forty-five scalar/vector keys have separate full-prompt-bound computations in tools/stages/calculus-stage-3.mjs. Those models import no bank, key or app grader. The models use coefficient differentiation and shifting, forward dual arithmetic, bivariate polynomial partial derivatives, reverse graph accumulation and explicit Taylor bounds. Numeric answers were also reworked manually during authorship; every one of their vector coordinates is covered by mutation checks.

All ten choice options and explanations received editorial review. Correct option positions are distributed 2, 3, 3 and 2 across the four positions. All five proof displays are scrambled. Their complete displayed statements, answer permutations, prerequisites and per-step rationales have explicit editorial bindings; these are change-review guards rather than a claim to prove arbitrary prose automatically. Tests enumerate every displayed permutation and confirm that the actual grader accepts exactly the dependency-respecting orders.

Review improved the neighborhood hypothesis of the absolute-log proof, the arcsine domain wording and the answer instructions for the derivative of 2^x. The last requests a decimal approximation because the current bounded learner grammar supports arithmetic and square roots, but does not evaluate ln.

## Verification

On the isolated baseline plus this stage:

- All forty-nine focused backend cases pass: twenty new stage-three cases plus the actual publication journeys and the synthetic multistage lifecycle suite.
- Real API tests complete all six third-stage practices, unlock only that stage's reserved exam and leave both earlier stages unqualified. Mismatched topic/stage requests are rejected.
- A saved incomplete vector, question order, request identity and expiry survive both removal and malformed replacement of the new publication. Frozen grading and feedback remain recoverable. A previously started second-stage assignment remains unchanged when the third stage appears.
- Public teaching and unsubmitted question checks preserve private answer, solution, exam and proof-graph fields.
- All thirty-seven Node cases pass, including eight new numerical, editorial and proof mutation suites. The existing actual-release mutation loop also checks every new numerical key.
- Strict curriculum verification validates all forty-five numerical models, fifty-eight cumulative proof graphs and 7,447 cumulative KaTeX fragments. Original foundation and earlier stage files are unchanged.
- Ruff checks and formatting pass for the added Python test file; mypy passes all fifty-eight app files. Test imports and the disposable SQLite path were confirmed inside the isolated worktree before running tests.

No database migration, dependency, client grammar, API contract or grading algorithm changes are introduced. Production build, browser checks and pushed CI are integration gates owned by the root agent; they are not claimed here.

## References checked

The linked primary teaching/documentation pages informed scope and hypotheses. BrainHub exposition, examples and exercise conditions are original; no exercise set or prose was copied.

- [MIT OpenCourseWare: introduction to derivatives](https://ocw.mit.edu/courses/18-01sc-single-variable-calculus-fall-2010/pages/1.-differentiation/part-a-definition-and-basic-rules/session-1-introduction-to-derivatives/)
- [MIT OpenCourseWare: implicit differentiation](https://ocw.mit.edu/courses/18-01sc-single-variable-calculus-fall-2010/pages/1.-differentiation/part-b-implicit-differentiation-and-inverse-functions/session-13-implicit-differentiation/)
- [UBC CLP-2: Taylor series and remainder hypotheses](https://personal.math.ubc.ca/~CLP/CLP2/clp_2_ic/chap_seq_ser-8.html)
- [ForwardDiff: how forward dual propagation works](https://juliadiff.org/ForwardDiff.jl/stable/dev/how_it_works/)
- [ForwardDiff: limitations at nondifferentiable operations](https://juliadiff.org/ForwardDiff.jl/stable/user/limitations/)

## Root integration review

Root independently reworked all sixty question keys and read all teaching/examples. The full suite found a redundant edge in the first-principles continuity proof: [2,4] was already implied by [2,3] and [3,4]. The source and editorial binding now store only immediate dependencies. Exhaustive enumeration proves the accepted-order set is identical before and after this reduction. All 130 focused proof/content/readiness cases pass. The older unreleased-stage error fixture now uses still-unreleased stage index nine. The clean full integration run passes 1,004 backend cases, mypy and Ruff; all 46 cumulative Node audits pass. Browser/remote delivery evidence is in the cycle ledger.
