# Real analysis stage 2: content and independent review

Status: authored and frozen after final checks for cycle 24; ready for the root agent's integration. No served bank, existing learner data, application grader, or legacy stage was modified. The construction-of-the-reals lesson explicitly remains an overview; it proves selected steps and does not claim to have constructed every field operation.

## Scope and originality

The six lessons follow the canonical second-stage topic order: ordered-field properties; completeness axiom; Archimedean property; density of rationals and irrationals; nested intervals; construction of the reals overview. They contain 24 substantial sections, 12 solved examples and 60 questions. Each lesson has eight practice questions and two reserved assessment questions, including foundation and core practice for diagnostic balance. The bank contains 27 numerical/vector questions, 21 choices and 12 structured proofs. Prose, examples, numerical instances, distractors and proof tasks were originally authored for BrainHub.

The material goes beyond the preceding supremum/infimum introduction: hypotheses for order transformations; sharp ratio and error bounds; noncircular positive-root construction; rational gaps; independently chosen sum witnesses; exact and uniform integer thresholds; density witnesses with endpoint control; nested-interval existence versus uniqueness; exact bisection; rational Cauchy-class equivalence; and bounded unions of cuts.

The root agent independently reviewed all six lessons, all 60 questions, all 12 examples and all proof graphs. Two subsequent improvements were incorporated: the repetitive Archimedean q05 threshold was replaced with a uniform witness over an open parameter interval, and every proof's displayed steps were scrambled with all private references remapped.

## Numerical independence

`real-analysis-stage-2-models.mjs` exports 27 `{id, prompt, expected}` models with complete literal prompt bindings. The module performs no I/O and imports no bank, stored key, application code or grading logic. Expected results derive from separately specified mathematical inputs and pure functions.

- BigInt rational arithmetic performs exact addition, multiplication, division, comparison, negative floors and ceilings. Conversion to Number occurs only at the result boundary.
- Strict rational thresholds use floor-plus-one; the uniform open-interval task instead uses a ceiling of the limiting bound. Its model checks a successful global endpoint condition and constructs an interior counterexample for the preceding integer. Every smaller positive multiplier fails at that same positive witness.
- Sharp absolute-difference models enumerate the complete four-sign domain. Sum-error models pair the triangle-inequality global upper bound with a same-sign attaining corner. Ratio extrema are justified by exact cross-multiplied monotonicity identities before evaluating the attaining corners.
- Positive roots use exact rational bisection, maintaining a bracketing invariant for the unique completeness-defined root. Eighty halvings certify width less than 10^-20 here. Integer-square comparisons determine strict root grids and minimal square thresholds without rounded square roots.
- Infinite suprema and intersections are not inferred from finite samples. The sum supremum uses the theorem for independent summands plus reciprocal approximation and a separately attained maximum; the nested reciprocal intersection uses an explicitly documented Archimedean uniqueness argument.
- Cubic bisection compares exact rational powers. Exponential interval widths are checked against the target exactly, with predecessor failure and monotonicity establishing minimality.

## Choice review

Every choice has exactly one correct option under the stated quantifiers and domain. Each incorrect option was checked, including endpoint exclusions and undefined reciprocals.

| Question                                | Unique reason for the key; exclusion of distractors                                                                                                                                  |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| ordered-field-properties-03             | Translation preserves every strict order. Squaring fails across signs, reciprocals may be undefined or cross zero, and arbitrary multipliers can reverse or erase strictness.        |
| ordered-field-properties-06             | The ratio is negative exactly between -1 and 3; the pole and zero are excluded by domain and strictness.                                                                             |
| ordered-field-properties-10             | A nonzero square is positive in an ordered field, contradicting i squared = -1. The other options falsely describe field size, addition, or negative elements.                       |
| completeness-axiom-02                   | A supremum need not be a member, as (0,1) shows. Finiteness is unnecessary and arbitrary upper bounds are not maxima.                                                                |
| completeness-axiom-05                   | Nonempty and bounded above are exactly the axiom's hypotheses. Empty, lower-bounded-only, and unrestricted multi-element sets do not suffice.                                        |
| completeness-axiom-07                   | The real supremum is irrational sqrt(2); rational bounds exist but none is least. Neither 3/2 nor a largest rational member works.                                                   |
| completeness-axiom-10                   | The half-line has no upper bound. The interval, finite set and reciprocal sequence alternatives each have an upper bound.                                                            |
| archimedean-property-04                 | The integer depends on the proposed real bound. Reversing quantifiers would require one integer larger than all reals; the remaining options are contradictory or universally false. |
| archimedean-property-07                 | Choosing n greater than 1/h contradicts h <= 1/n. A fixed small positive rational fails for sufficiently large n, and reciprocals remain positive.                                   |
| density-of-rationals-and-irrationals-03 | Rational translation cannot make an irrational rational. Self-subtraction and self-division are rational; squaring sqrt(2) also gives a rational.                                    |
| density-of-rationals-and-irrationals-05 | (29/20)^2 = 841/400 > 2 and 29/20 < 3/2. The candidate 7/5 lies below the root, 3/2 is excluded, and 8/5 is above the interval.                                                      |
| density-of-rationals-and-irrationals-07 | Disjoint open subintervals supply distinct irrational witnesses. Rational endpoints do not exclude irrationals.                                                                      |
| density-of-rationals-and-irrationals-09 | Translating q by sqrt(2) puts it inside (a,b), and rational subtraction rules out a rational result. The opposite translation or endpoint claim has no justification.                |
| nested-intervals-03                     | Closed bounded nonempty nesting gives existence without shrinking. The other choices omit closedness, nesting or boundedness and have counterexamples in the lesson.                 |
| nested-intervals-05                     | All of [0,2] survives; any x>2 eventually fails by an Archimedean reciprocal bound. Hence neither a singleton, [0,3] nor the empty set works.                                        |
| nested-intervals-07                     | The open intervals omit their only possible common point, zero. They are nested and bounded, and all widths are positive.                                                            |
| nested-intervals-08                     | The intervals are closed, nested and individually nonempty, but unbounded. Every finite proposed common point is eventually excluded.                                                |
| construction-of-the-reals-overview-01   | All four cut conditions are required. Finite sets have a greatest element, upward closure is the wrong direction, and the full rationals are not proper.                             |
| construction-of-the-reals-overview-03   | The omitted -2 is less than the included 1, directly violating downward closure. The set is neither empty nor all rationals, and irrational sqrt(2) is outside its rational domain.  |
| construction-of-the-reals-overview-06   | The sequence 1/n represents zero despite its nonzero terms, while n is not Cauchy. The remaining assertions confuse termwise and class properties or rationality.                    |
| construction-of-the-reals-overview-09   | Only 1+1/n has error from 1 tending to zero. The other nonalternating options represent -1 and 0, while the alternating option is not Cauchy.                                        |

## Proof graph review

All 12 displayed lists are scrambled, all 12 canonical permutations differ, and the natural displayed order 1,2,... is invalid for every task. Dependencies describe logical use, allowing independently established branches to commute. Private rationales were remapped to the new displayed step numbers. Every permutation was compared with the existing proof grader; the 480 decisions agree with the graph contract. Every supplied key is a valid topological ordering, every reversed key fails, and no rationale is missing.

| Question                                | Valid orderings | Dependency explanation                                                                                                                  |
| --------------------------------------- | --------------: | --------------------------------------------------------------------------------------------------------------------------------------- |
| ordered-field-properties-07             |               2 | The two positive factors are independent prerequisites of product positivity, followed by factorization.                                |
| completeness-axiom-03                   |               2 | After defining the supremum of the reflected set, lower-bound and greatest-bound arguments are independent.                             |
| completeness-axiom-06                   |               1 | Perturbation choice, square-increment bound, membership, and contradiction form a genuine chain.                                        |
| completeness-axiom-09                   |               3 | The upper-bound calculation is independent of witness construction, but both are needed for the conclusion.                             |
| archimedean-property-06                 |               1 | Assumed boundedness introduces a supremum, which provides the near-bound witness and its contradicting successor.                       |
| archimedean-property-10                 |               1 | An integer upper bound gives finite maximization; maximality gives the unit interval, then uniqueness follows.                          |
| density-of-rationals-and-irrationals-06 |               1 | The mesh integer is chosen before its floor numerator, then endpoint inequalities certify the rational witness.                         |
| nested-intervals-06                     |               2 | Existence of the supremum and the fixed-right-endpoint comparison are independent inputs to both endpoint bounds.                       |
| nested-intervals-10                     |               3 | Existence is independent of the hypothetical two-point contradiction; both feed the exactly-one conclusion.                             |
| construction-of-the-reals-overview-05   |               1 | An arbitrary cut member gives a rational midpoint, then a larger member, excluding a greatest one.                                      |
| construction-of-the-reals-overview-08   |               2 | After fixing epsilon, the two epsilon/2 thresholds are independent; their maximum enables the triangle inequality.                      |
| construction-of-the-reals-overview-10   |               6 | Nonempty/proper, downward closure and no greatest member are three independent cut checks before upper-bound and leastness conclusions. |

## Worked-example checks

1. The rational sign chart includes numerator zero -1 and excludes denominator zero 2, yielding the two correct nonnegative branches.
2. The sum error is bounded by 3/10; the product identity gives (1/10)(6/5)+2/5 = 13/25 with strict inequalities.
3. The rational gap proof handles every upper candidate: upward perturbation for square below 2; parity obstruction at equality; downward perturbation for square above 2. The illustrative 17/12 has square 289/144 > 2.
4. The sum-set witnesses have delta <= 1/2, so both belong to the stated intervals; 2 delta <= 2 epsilon/3 < epsilon gives arbitrary accuracy below 3 without attainment.
5. The exact products 3(66)=198 and 3(67)=201 certify the least reciprocal-error threshold.
6. The affine-denominator tail is equivalent to n>48; equality at 48 fails, and decreasing terms prove the entire tail from 49.
7. The equal-width negative grid reaches the excluded endpoint; the finer grid gives -419/1000 strictly inside.
8. The irrational witness is certified by 50>36 and 8<9 after positive squaring, and its nonzero rational scale preserves irrationality.
9. The reciprocal intervals all contain 2, are nested, and have width 3/n; the quantified Archimedean bound proves uniqueness.
10. The square bisection uses 9/4<3, 49/16>3 and 169/64<3, ending at [13/8,7/4]. The bounded square-difference estimate supplies the infinite identification without invoking the intermediate value theorem.
11. The rational midpoint proves no greatest member; the irrational cut includes -2 via its negative branch, includes 7/5, omits 3/2, and has the stated downward-closure and larger-member arguments.
12. The representative errors 1/n, 2/n and product error 1/n^2 become smaller than any positive rational error. The strict product threshold is 11, with equality failing at 10.

## Final verification evidence

- Canonical catalog order: all six topic slugs match real-analysis stage index 1 exactly.
- Structure: 6 lessons, 24 sections, 12 worked examples, 60 unique prompts and IDs, 48 practice questions, 12 reserved questions; each lesson has foundation and core practice.
- Independent numerical coverage: 27 of 27 numeric/vector questions have exact full-prompt model bindings; every expected value agrees with the private key within 10^-12, including array shapes.
- Rendering: all 331 inline mathematical fragments render with KaTeX throwOnError and strict error mode; no unmatched math delimiter or illegal control escape remains.
- Grader interface: all 60 authored keys pass; all 27 numerical perturbations and all 63 incorrect choice options are rejected.
- Proof interface: all 480 permutations agree with the dependency graph contract; all 12 natural displayed orders and reversed canonical keys are rejected, and all 12 canonical permutations differ.
- Legacy preservation: no exact prompt duplicates with the existing real-analysis first-stage bank; only the three assigned draft files were authored.
- Formatting: Prettier check passes for the JSON, pure model module and this review document.

## Primary references and boundaries

Both primary-source URLs in the JSON were opened successfully and their topic scope checked. They are benchmarks for definitions and stage scope, not copied question banks:

- [MIT 18.100A complete lecture notes](https://ocw.mit.edu/courses/18-100a-real-analysis-fall-2020/mit18_100af20_lec_full.pdf): ordered fields, completeness, rational gaps, the Archimedean property, density and absolute values.
- [MIT 18.S190 lecture 5](https://ocw.mit.edu/courses/18-s190-introduction-to-metric-spaces-january-iap-2023/mit18_s190iap23_lec5.pdf): the completion perspective and its connection to Dedekind cuts and Cauchy-sequence equivalence classes.

The numeric model covers computational keys independently; theorem-level arguments, choices and proof dependency meanings also received editorial and root-agent mathematical review. Passing a stored key through the existing grader is an interface check, not an independent correctness proof. No backend pytest was run by this content agent. Publication, API privacy checks, broader regressions and remote evidence belong to root integration.

Parent publication verification is recorded in ROADMAP_DELIVERY_21_40.md. This bank is now included in the canonical release manifest; the first-stage bank and existing learning data remain unchanged.
