# Probability stage 2 editorial and independent-model review

Draft scope: six canonical stage-two topics in catalog order, 24 original teaching sections, 12 fully solved examples, and 60 original questions. Every lesson has eight practice items and two separately reserved exam items, with at least one foundation and one core practice item. Of the 60 questions, 41 are numerical/vector questions, 15 are choices, and four are structured proofs.

The JSON contains only the existing private stage-bank fields. It is not served until the parent publishes the reviewed file through the stage loader. Answer keys, hints and proof prerequisites remain private assessment definitions; no frontend import is needed.

## Independent numerical evidence

[`tools/stages/probability-stage-2.mjs`](../tools/stages/probability-stage-2.mjs) exports exactly 41 `{id, prompt, expected}` models. It imports no application bank or grader and performs no file I/O. Each complete literal prompt binds independently authored arithmetic to the actual assumptions. Models use complete finite outcome enumeration, atom membership, normalized path masses, geometric-series tails, conditional population counts, odds conversion, mixture calculations and the explicit reciprocal-limit/periodic-membership arguments noted in source comments. A finite prefix is never used to claim a general event-limit theorem.

The numerical audit compares scalar/vector shapes and finite values to the models, verifies exact prompt bindings and requires exact target-set coverage. All 41 agree. This complements structural self-grading; it does not treat grading an answer against itself as independent evidence.

## Choice review

| Question                                     | Reason the selected choice is uniquely justified                                                                                                                                    |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| sample-spaces-and-sigma-algebra-intuition-02 | Only the subset of recorded counts is an event on the stated recorded sample space; an unrecorded trial string is a different kind of object.                                       |
| sample-spaces-and-sigma-algebra-intuition-04 | The selected set is one of the explicitly supplied atoms; the other offered sets split an atom.                                                                                     |
| sample-spaces-and-sigma-algebra-intuition-06 | A singleton in the uniform continuous model is measurable and nonempty but has zero mass.                                                                                           |
| sample-spaces-and-sigma-algebra-intuition-10 | The singleton is outside the specified sigma-algebra, so the specified probability function has no value there; a finer extension is additional information.                        |
| kolmogorov-axioms-05                         | Exactly one proposed intersection exceeds one of its containing-event probabilities. The other triples meet both sharp intersection bounds.                                         |
| kolmogorov-axioms-10                         | A countable disjoint union of zero-mass singletons contradicts total mass one. This does not apply to the uncountable singleton decomposition of a continuous interval.             |
| event-algebra-and-continuity-03              | Being outside an intersection means being outside at least one member, giving a union of complements.                                                                               |
| event-algebra-and-continuity-07              | The first event has finite mass automatically under a probability measure; its number of sample points need not be finite.                                                          |
| conditional-probability-05                   | The elementary event-conditioning ratio is undefined on a zero denominator; the answer does not deny the existence of more advanced conditional models with extra structure.        |
| conditional-probability-08                   | Disjoint exhaustive positive-probability cases justify the weighted total-probability identity for every event A. The other expressions are not guaranteed identities.              |
| bayes-theorem-and-odds-07                    | Positive individual and joint likelihoods make every displayed ratio well-defined. Factorization under the hypothesis alone does not factor the alternative likelihood denominator. |
| independence-and-conditional-independence-03 | Disjoint positive-mass events have joint mass zero and a positive marginal product.                                                                                                 |
| independence-and-conditional-independence-05 | A null event meets the product definition of independence, while conditioning on that null event still has no elementary ratio value.                                               |
| independence-and-conditional-independence-06 | All pair intersections have the required product, but the triple intersection fails the three-factor product.                                                                       |
| independence-and-conditional-independence-09 | In the explicitly restricted three-outcome space, the joint is one-third and each marginal is two-thirds, so the product equality fails.                                            |

## Proof review

All four graphs are acyclic, their reference orders satisfy every edge, and every numbered step has a substantive private rationale. Exhaustive permutation checks give one valid ordering for each of the first three chains and 12 valid orderings for the branched Bayes argument. Reversing a reference order fails in every case.

| Question                                     | Logical dependencies                                                                                                                                                                                                                                |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| sample-spaces-and-sigma-algebra-intuition-08 | Complement each measurable event, form a countable union and its complement, identify the target by De Morgan, then conclude membership.                                                                                                            |
| kolmogorov-axioms-08                         | Establish the disjoint complement partition, apply finite additivity, substitute normalization, then rearrange. Finite additivity is established earlier from countable additivity after deriving the empty-event mass.                             |
| event-algebra-and-continuity-08              | Identify increasing complements and their union, apply increasing continuity, convert probabilities through complements, then rearrange the limit.                                                                                                  |
| bayes-theorem-and-odds-08                    | The evidence partition precedes its total mass. The numerator, denominator and target conditional ratio must all be available before the final substitution. The numerator and conditional ratio need not be developed in a single arbitrary order. |

## Worked-example review

All 12 examples were checked separately: finite partition/sensor event count and mass; uniform interval/singleton distinction; finite normalization followed by a disjoint union; an infinite geometric tail; finite event difference/symmetric difference; exact increasing and decreasing continuous events; sampling without replacement; weighted total probability; supplier reversal using an expected-count table; sequential likelihood-ratio odds; a pairwise-but-not-mutually-independent bit construction; and conditional independence within regimes with marginal dependence after mixing.

Review improvements include an explicit positive-likelihood assumption in the likelihood-ratio question and a noncircular derivation of empty-event mass and finite additivity before the complement rule. The continuous examples retain the distinction between a set limit and its probability. Expected-count tables are labelled model expectations, not guaranteed realized sample counts.

## Scope benchmarks

The scope and standard definitions were checked against these primary sources; all prose, examples and questions are original BrainHub material:

- [MIT 18.175 Lecture 1: probability spaces and sigma-algebras](https://ocw.mit.edu/courses/18-175-theory-of-probability-spring-2014/e793116b0f70b437cca5e9cf75754cab_MIT18_175S14_Lecture1.pdf).
- [MIT 18.05 Reading 3: conditional probability, independence and Bayes](https://ocw.mit.edu/courses/18-05-introduction-to-probability-and-statistics-spring-2022/mit18_05_s22_class03-prep.pdf).

These checks establish the content draft and its independent numerical evidence. Parent integration must still verify the released loader, stage boundaries, private/public projections, API grading, readiness/diagnostics, rendering and browser flow before publication is considered complete.
