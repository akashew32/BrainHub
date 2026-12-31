# Probability stage three: editorial and numerical review

This release authors the six canonical topics of **Discrete random variables**, stage index 2. It adds six lessons, 24 substantive teaching sections, twelve distinct worked examples and sixty original questions: forty scalar tasks, five vectors, ten choices and five structured proofs. Each lesson retains eight practice questions, two reserved questions and foundation/core material for diagnostics. Original and earlier-stage identities remain intact.

The numerical model module is independent of the app banks and grader. Every one of the forty-five numerical questions is bound to its entire literal prompt. Finite masses, conditional events, nonlinear transformations and central moments use weighted outcome calculations. Bernoulli counts enumerate labeled outcomes; fixed points enumerate permutations; occupancy and collision tasks enumerate ball placements; finite sampling enumerates subsets; graph triangles and overlapping patterns enumerate the actual outcomes. Infinite geometric tails and exact Poisson masses use their stated analytic laws, without presenting a finite truncation as an infinite proof. PGF polynomial coefficients and moments are checked by polynomial operations and the encoded finite outcome law.

The exposition and exercises were checked for these boundaries:

- CDF values include the right endpoint, while the left limit excludes its atom. Finite-support step functions are distinguished from countably supported laws with potentially dense support; their jump identity remains valid. The lower-quantile convention is explicit. A review improvement makes one vector task compare a strict versus an inclusive lower endpoint, rather than asking twice for the same atom.
- Geometric trial and failure counts have different supports and means. Conditional memorylessness is stated only when the conditioning event has positive probability. The p=0 and p=1 endpoints are distinguished.
- Binomial assumptions include both independence and a common success probability. A batch-wide latent mode is not replaced by a fresh per-trial average probability. A Poisson approximation is labeled separately from the exact finite binomial law; zero-parameter Poisson degeneracy is explicit rather than relying on an unstated zero-power convention.
- Tail sums for nonnegative counts may have infinite values. Signed expectations require the stated integrability condition; no infinity-minus-infinity expression is treated as defined. Capped positive waiting times start their tail count at probability one.
- Covariance needs a joint law. Zero covariance does not imply independence. Correlation requires positive finite variances; a constant variable has no ordinary correlation ratio.
- Indicator means do not require independent indicators. Pair and subgraph counts use distinct unordered index sets, while pattern variances retain overlap probabilities.
- PGF derivatives recover factorial moments. At one, derivatives are approached from the interior and may be infinite. The variance identity is used only with finite second moments. Random-sum composition includes independence of the count and the iid summand sequence, and the worked batch example explicitly makes the potential item size independent of batch presence.

Proof displays are scrambled, with substantive per-step rationales. The tail-sum, fixed-point and PGF-product proofs retain genuine independent branches. The grader is exercised against every permutation of every new proof, accepting exactly the dependency-compatible orders. Simple ascending display order is invalid for all five. Choice keys are distributed across all four displayed positions with counts differing by at most one. A text-integrity guard rejects control characters that could silently replace mathematical escapes; authoring review corrected one such escape before release.

New API journeys preserve an active middle-stage raw draft and deadline while completing the new stage, keep earlier exams locked, and recover/grade actual stage-three practice and diagnostics through invalid replacement publication without disclosing unpublished keys. The generic published-stage journey also exercises all six new practices, its reserved exam and diagnostic. Browser/production integration is recorded separately by the delivery ledger.

Primary references were consulted for definitions and conditions; all exposition, examples and questions are original BrainHub material:

- [MIT OpenCourseWare 18.05, discrete random variables and expectation](https://ocw.mit.edu/courses/18-05-introduction-to-probability-and-statistics-spring-2014/resources/mit18_05s14_class4slides/)
- [MIT OpenCourseWare 18.05 probability readings](https://ocw.mit.edu/courses/18-05-introduction-to-probability-and-statistics-spring-2022/mit18_05_s22_probability.pdf)
- [University of Cambridge probability notes, Richard Weber](https://www.statslab.cam.ac.uk/~rrw1/prob/prob-weber.pdf)
