# Calculus stage 2 editorial review

Released content. The canonical second calculus stage is **Limits and continuity** (index 1), not differential calculus. Its six titles and topic slugs match catalog positions 6–11 exactly. Its publication is additive; existing assignments, progress records and the first-stage bank remain intact.

The teaching and questions are original writing. Standard identities and theorem hypotheses were checked against these university sources, accessed during authoring:

- [UBC CLP-1: the limit of a function](https://personal.math.ubc.ca/~CLP/CLP1/clp_1_dc/sec_lim_func.html) for point values, one-sided limits, and nearby behavior.
- [UBC CLP-1: calculating limits with limit laws](https://personal.math.ubc.ca/~CLP/CLP1/clp_1_dc/sec_1_4.html) for algebraic laws and the common-outer-limit requirement of squeeze.
- [UBC CLP-1: limits at infinity](https://personal.math.ubc.ca/~CLP/CLP1/clp_1_dc/sec_1_5.html) for tail behavior and dominant terms.
- [UBC CLP-1: continuity](https://personal.math.ubc.ca/~CLP/CLP1/clp_1_dc/sec_1_6.html) for continuity and the intermediate value theorem.
- [UBC CLP-1: formal limits](https://personal.math.ubc.ca/~CLP/CLP1/clp_1_dc/sec_opt_formal_limit.html) for quantifier order and epsilon–delta proofs.
- [MIT 18.014 course notes](https://ocw.mit.edu/courses/18-014-calculus-with-theory-fall-2010/d5305fffd94bc1db8da13d6c9e2cce82_MIT18_014F10_course_notes.pdf) for the extreme value theorem on a closed bounded interval.

No university exercise or explanatory paragraph was copied. The exercises use separately authored conditions, distractors, hints, and feedback. Numerical calculations are in a companion pure module that reads neither this JSON nor an application grading function. Analytic limit identities and theorem applications receive editorial review; the arithmetic audit does not claim to be a symbolic theorem prover.

## Scope and teaching review

- Six complete lessons, four substantive sections each, four objectives each, two solved examples each.
- Sixty questions: 48 practice and 12 reserved (8 + 2 per topic); every topic has foundation and core practice for diagnostic sampling.
- Twenty-five scalar questions, eight vector questions, 23 choices, four proofs. All 33 scalar/vector questions have full literal prompt bindings and independent computations.
- Tasks vary across cancellation, conjugates, a real parameter, isolated point values, finite tables, sign charts, exact tail bounds, oscillating sequences, failed theorem hypotheses, compositions, bisection, attained extrema, target-level counting, and quantifier reasoning.
- No derivatives, L'Hôpital rule, Taylor series, or machine-learned symbolic machinery is assumed. The sine-ratio proof is geometric and uses radians explicitly.
- Choice keys occupy all four positions. Proof steps are scrambled and dependencies/rationales remapped; a learner cannot solve these by leaving every step in its displayed order.
- Solved examples use different coefficients or functions from the corresponding assessed questions. Transfer of the method is required rather than copying the worked numerical answer.
- The integer certificate questions distinguish a **sufficient bound** from the optimal actual neighborhood whenever those differ. Strict input endpoints are stated explicitly.

## Review of all 12 worked examples

| Lesson/example  | Independently reworked conclusion                                             | Hypotheses and steps checked                                                                                                                     |
| --------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Algebraic 1     | Limit 8; point value −5                                                       | Factor x²−16, cancel only off 4, evaluate x+4. A single assigned value is excluded from the limit calculation.                                   |
| Algebraic 2     | 1/8                                                                           | Conjugation gives 1/(sqrt(16+x)+4); radicand and nonzero denominator hold near zero.                                                             |
| One-sided 1     | Left −∞; right +∞                                                             | With distance below 1, numerator x+2 is above 3. Distance below min(1,3/M) certifies magnitude above every positive M with the correct signs.    |
| One-sided 2     | −4                                                                            | Rationalization and sqrt(x²)=−x on the negative tail give −8/(sqrt(1+8/x)+1). Domain holds for sufficiently negative x.                          |
| Squeeze 1       | 0                                                                             | Nonnegative x⁴ preserves sine bounds; both outer limits are zero. No nonexistent oscillatory factor limit is multiplied.                         |
| Squeeze 2       | 18                                                                            | Half-angle identity gives 18 times the square of sin(3x)/(3x). Angles are radians; no derivative or series is used.                              |
| Continuity 1    | a=1, b=4                                                                      | Both branch limits equal the separately assigned value 7 at input 2. Neither equation is omitted.                                                |
| Continuity 2    | Hole at 4 of height 4/3; pole at −2                                           | Both original exclusions are retained. After cancellation, the remaining numerator at −2 is 2 and the denominator still vanishes.                |
| IVT/EVT 1       | Next bracket [3/2,2]; after four halvings width 1/16 and midpoint error ≤1/32 | Signs −4, 3, and −13/8 checked exactly. The count is four total halvings from the original bracket, with the no-exact-root qualification stated. |
| IVT/EVT 2       | Minimum 2 at 3; maximum 18 at 7                                               | Complete square (x−3)²+2; center lies in [0,7]. Endpoint distances are 3 and 4; compactness and continuity justify attainment.                   |
| Epsilon–delta 1 | Delta 0.03 for epsilon 0.15                                                   | Exact error 5 times input distance, strict multiplication, radius independent of the later input.                                                |
| Epsilon–delta 2 | Delta min(1,epsilon/7) at center 3                                            | The cap gives 2<x<4 and abs(x+3)<7; error is strictly below 7 delta ≤epsilon. Sufficient is not described as optimal.                            |

## Review of all 60 questions

Rows 09 and 10 of each topic are reserved. Numbers below refer to the last two digits of the full question ID within the named topic. A listed choice position is one-based and refers to the final draft order.

### Numerical, graphical, and algebraic limits

| Item | Reviewed key and reasoning                                                                                                                                                                   |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 01   | 6. Difference of squares gives x+3 for x≠3; evaluate only the simplified nearby formula.                                                                                                     |
| 02   | Choice 3. Limit 6 and assigned value −8 coexist. The other options confuse a filled point, continuity, or a zero numerator with a limit.                                                     |
| 03   | 1/6. Conjugation gives reciprocal of sqrt(9+x)+3; the denominator is nonzero near zero.                                                                                                      |
| 04   | 12. Difference of cubes gives x²+2x+4, not a derivative assumption.                                                                                                                          |
| 05   | Choice 1. A finite table leaves unsampled nearby inputs; spikes on a sequence can defeat a proposed limit. Decimal precision and an assigned point value do not establish a universal bound. |
| 06   | [4,4,−1]. Both branches follow the line; the third coordinate is the separate point assignment. Coordinate order is explicit.                                                                |
| 07   | 4/3. Cancel x−2; the remaining denominator x+1 is nonzero near 2. The distant excluded point −1 is not erased.                                                                               |
| 08   | [1,5]. A finite limit first forces 4+2a−6=0; with a=1, actual factorization verifies the finite limit, so necessity is not mistaken for sufficiency.                                         |
| 09   | 1/4. Conjugation yields 1/(sqrt(x)+2), with the real domain valid near 4.                                                                                                                    |
| 10   | Choice 4. Only changing f(a) always preserves a limit. Changes along a converging sequence, adding 1 nearby, or rescaling an arbitrary L can change it.                                      |

### One-sided and infinite limits

| Item | Reviewed key and reasoning                                                                                                                                     |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 01   | [−1,1]. Replace the absolute value separately on the two sides. The independent model computes the sign ratios rather than copying the output vector.          |
| 02   | Choice 2. Unequal one-sided finite limits rule out a two-sided limit; averaging or a point assignment cannot fix them.                                         |
| 03   | Choice 3. A positive squared reciprocal exceeds any positive height near 4. It is an infinite limit, not a finite real value or a sign reversal.               |
| 04   | Choice 4. Positive numerator and denominator sign change give left −∞, right +∞. The numerator's limit 2 is not the quotient's limit.                          |
| 05   | −1/2. Divide by x³; lower-order terms vanish even on the negative tail.                                                                                        |
| 06   | Choice 1. Reciprocal phase sequences tend to zero from the right with outputs 1 and −1. Boundedness or absence of f(0) alone would not disprove a limit.       |
| 07   | 5. Desired distance is strictly below 1/5; delta=1/5 works because the boundary is excluded. Every k<5 allows a violating distance. Integer exactness matters. |
| 08   | 99. Tail error is 1/(x+1), so all real x>99 satisfy the strict bound. Every smaller integer R permits x=99, which violates strictness.                         |
| 09   | Choice 2. The two signs of infinity disagree. Magnitude growth alone cannot establish a common signed limit, and changing a point assignment does not help.    |
| 10   | −3. Rationalize and use the negative-tail absolute value, giving −6/(sqrt(1+6/x)+1). The sign and sufficiently negative real domain were checked.              |

### Limit laws and squeeze theorem

| Item | Reviewed key and reasoning                                                                                                                                                                                                                                 |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 01   | 12. Compute 3·2−2(−3); finite-limit law applies with no point-value condition.                                                                                                                                                                             |
| 02   | 0. Bounds −x² and x² converge to zero; do not multiply by a nonexistent cosine limit.                                                                                                                                                                      |
| 03   | 5. Radian sine ratio at input 5x multiplied by 5.                                                                                                                                                                                                          |
| 04   | 2. Identity 1−cos(2x)=2 sin²x reduces the expression to a squared sine ratio.                                                                                                                                                                              |
| 05   | Choice 4. The quotient law needs a nonzero denominator limit; x/x, x²/x, and x/x² show the indeterminate form does not decide behavior.                                                                                                                    |
| 06   | Choice 3. Outer limits are 0 and 2. Both h=x and h=x+x² satisfy the inequalities with different limits, so neither a unique limit nor nonexistence is forced.                                                                                              |
| 07   | Proof. Canonical displayed-step order [2,4,1,3]. Geometric ratio bounds and the outer-limit estimate must both precede squeeze. The cosine estimate uses an elementary sine bound rather than the desired ratio limit. Three topological orders are valid. |
| 08   | 3/2. Separate the two scaled sine ratios; the denominator ratio tends to 1 and is nonzero in a small punctured interval.                                                                                                                                   |
| 09   | 1/4. Conjugation plus x/sin(2x)→1/2 gives the result. The radical and sine domains are valid locally.                                                                                                                                                      |
| 10   | Choice 2. The constant −2 is a complete counterexample; squaring loses sign. Taking sqrt(f²) recovers abs(f), not generally f.                                                                                                                             |

### Continuity and discontinuities

| Item | Reviewed key and reasoning                                                                                                                                                                                        |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 01   | 2. The missing value must equal the limit of x+1.                                                                                                                                                                 |
| 02   | [3,4]. Both one-sided values must equal the assigned 5, producing two independent equations.                                                                                                                      |
| 03   | Choice 1. A jump from 1 to 3 cannot be repaired by one point value; averaging, choosing one branch, or deleting a value does not supply a two-sided limit.                                                        |
| 04   | [3/2,−1]. The canceled zero is a hole; the remaining denominator zero has nonzero numerator. The first coordinate is a height, the second an input.                                                               |
| 05   | Choice 3. Correct composition points are a for the inner function and g(a) for the outer; domain compatibility is explicitly assumed. Boundedness or a mismatched inner limit is insufficient.                    |
| 06   | Choice 2. Persistent oscillation cannot be repaired at one point. Boundedness and an assigned intermediate output are weaker than convergence, and there are no finite one-sided jump limits.                     |
| 07   | 1. Left floor limit 1, right floor limit 2; subtract in the requested order.                                                                                                                                      |
| 08   | Proof. Canonical order [3,2,4,1]. Both finite component limits precede the product law, then the product's actual point value is matched. Two independent-step orders are valid.                                  |
| 09   | 7. The radian scaled sine ratio sets the unique continuous extension value.                                                                                                                                       |
| 10   | Choice 4. Logarithm is undefined at the inner value zero. No continuity claim at a point can omit having a value there. The solution explains how a positive inner value would instead support the usual theorem. |

### Intermediate and extreme value theorems

| Item | Reviewed key and reasoning                                                                                                                                                                                        |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 01   | Choice 1. Strictly intermediate zero occurs at an interior input. Neither uniqueness nor midpoint location is implied.                                                                                            |
| 02   | [1,3/2]. Midpoint cube 27/8 minus 2 is positive; the retained left endpoint has negative value.                                                                                                                   |
| 03   | [3,12]. Completing the square identifies center 2 and farthest endpoint 5; both belong to the interval.                                                                                                           |
| 04   | Choice 2. The open interval omits both extremal bounds. Every permitted input has a smaller and a larger permitted neighbor.                                                                                      |
| 05   | 7. Width condition is 2^n≥96; the adjacent powers 64 and 128 prove minimality. The question asks width, not midpoint error.                                                                                       |
| 06   | Proof. Canonical order [3,4,1,2]. Define g=f−1 before its properties, then continuity and opposite signs before IVT. Endpoint target values are strict, so the resulting input is interior. Two orders are valid. |
| 07   | Choice 3. Range (0,1] has infimum zero but no minimum. The endpoint discontinuity defeats EVT; a compact domain by itself does not guarantee attainment.                                                          |
| 08   | [3,7]. Split at −1 and 2; the middle segment is constant 3 and both outer endpoints give 7. Extrema are attained.                                                                                                 |
| 09   | 4. Exactly the levels −1,0,1,2 lie strictly between endpoint outputs. The line −2+5x shows neither endpoint level is additionally guaranteed in the interior.                                                     |
| 10   | Choice 1. A jump with outputs only ±1 supplies an explicit no-root counterexample. Sign change alone cannot replace continuity.                                                                                   |

### Epsilon–delta intuition

| Item | Reviewed key and reasoning                                                                                                                                                                                                          |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 01   | 50. Exact error is three times distance, and 3/k≤0.06. Equality at the excluded radius boundary is allowed; every smaller k admits error exactly epsilon.                                                                           |
| 02   | 0.2. The question explicitly specifies C=4(0.05), avoiding an ambiguous request to choose any larger working bound.                                                                                                                 |
| 03   | Choice 4. Quantifiers are every epsilon, then one delta, then every permitted input. Other options incorrectly fix a universal radius, reverse dependencies, or replace all nearby inputs by one sample.                            |
| 04   | 34. The stated sufficient certificate requires 3k≥100. It does not ask for the largest actual quadratic neighborhood; the cap delta≤1 holds automatically.                                                                          |
| 05   | Proof. Canonical order [3,2,4,1]. Tolerance precedes delta, which precedes arbitrary input and its output estimate. One topological order is valid.                                                                                 |
| 06   | Choice 2. Fixed epsilon 1/2, every positive delta, then a sufficiently late reciprocal-phase input with error 1. A fixed nonzero bad input or one bad neighborhood is insufficient.                                                 |
| 07   | 10. Solve the explicitly requested reciprocal certificate 1/(2k)≤1/20 with the denominator cap. This is not a claim about the optimal actual radius.                                                                                |
| 08   | Choice 4. A smaller positive neighborhood is a subset of a working one. No point-value information or larger-radius guarantee follows.                                                                                              |
| 09   | 200. With t=distance<delta≤1, error≤3t+t²≤4t<4delta. The exact sufficient inequality 4/k≤1/50 has integer minimum 200.                                                                                                              |
| 10   | Choice 3. Delta=epsilon² works for every positive epsilon on the real square-root domain. Delta=epsilon fails for some small tolerances, fixed delta=1 cannot meet arbitrary accuracy, and excluded negative inputs are irrelevant. |

## Independent validation evidence

The draft was validated in isolated one-off scripts; no pytest process, database, publication manifest, or application server was used.

1. Imported `auditReleasedStage` and reused the production verifier's question/proof and strict KaTeX render functions in memory. Checked exact envelope and teaching fields, the canonical six-topic slice, 6×10 questions, 8/2 allocation per lesson, diagnostic foundation/core availability, no baseline ID/prompt collisions, finite keys, complete full-prompt model bindings, all proof graphs/rationales, and every math fragment.
2. All 33 scalar/vector keys matched the independently computed numerical models. Integer expectations use exact equality in the audit; nonintegers use its 1e−12 comparison. The model module imports no application files, answers, or graders.
3. Imported only the pure application grading functions and submitted all 60 authored reference answers: all accepted. Tested an off-by-one scalar or perturbed vector for every numerical question: all 33 rejected. Tested all 92 listed choice options: only the intended answer for each question accepted.
4. Enumerated all 24 step permutations for each of the four proofs (96 total): application grading matched graph validity for every order, accepting 8 valid topological orders and rejecting 88 invalid ones. Canonical reference orders were also checked against the graph.
5. Tested an exact rational near-miss `integer + 1/10000000` for all 18 integer scalar keys: all rejected, including threshold questions where rounding would undermine the strict inequality.
6. Reworked the examples, all choice distractors, all four proof graphs and rationales, all domain restrictions, and all boundary/minimality claims as recorded above. The strict-bound questions explicitly say when a requested k is certified by a stated sufficient estimate.

This is authored and editorially reviewed stage content, not an exhaustive automatic proof of arbitrary real functions. Parent review and publication checks are recorded in ROADMAP_DELIVERY_21_40.md, including the full API assessment journey and browser rendering.

Final post-edit audit: 6 lessons, 60 questions, 33 independently checked numerical keys, 12 reserved questions, 4 proofs, and **1,006 strict KaTeX fragments**, with no errors or warnings. Replacing each of the 33 numerical keys in turn with a wrong value was detected; changing a bound prompt was also detected. Six exact-rational adjacent-integer threshold checks independently verified the minimal certificate counts. Final correct-choice positions are distributed 5/6/6/6 across positions 1/2/3/4. A separate parent editorial pass reworked all 60 questions, all 12 solved examples, and all four proof graphs and requested only removal of assessment metadata from one mathematical prompt; that wording and its full model binding were updated before the final audit.
