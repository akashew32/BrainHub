# Real-analysis stage-two alternate practice review

This release adds 24 original alternate practice forms to the six canonical second-stage real-analysis lessons: four distinct existing families per lesson, comprising 14 numerical forms and 10 reviewed choice forms. Every alternate preserves its parent's kind, concept, difficulty and family identity. No reserved or proof parent receives an alternate. The original authored lessons, questions, proof graphs, reserved identities, foundation forms and frozen-session mechanisms are unchanged.

## Reasoning diversity

| Lesson                    | Existing family suffixes | New work required                                                                                                                                                                                                                                                                 |
| ------------------------- | ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Ordered fields            | 01, 02, 04, 06           | Infer a signed coefficient from its solution ray; convert an absolute-value domain to reciprocal bounds; identify a least strict bound with an unattained supremum; retain a canceled interior domain hole in a sign chart.                                                       |
| Completeness              | 02, 04, 07, 08           | Separate supremum from membership in an unbounded-below set; infer a difference-set supremum from arbitrary independent sets without attained extrema; distinguish real infimum from rational greatest lower bound; reverse an exact root bracket through negation.               |
| Archimedean property      | 03, 04, 05, 08           | Handle a shifted reciprocal equality boundary; refute an invalid quantifier reversal with a witness depending on the proposed bound; include a closed lower endpoint in a strict uniform guarantee; infer negative floor/ceiling values from a noninteger's known floor.          |
| Density                   | 03, 04, 05, 08           | Prove irrationality under a nonzero rational affine map; restore an index shift after an exact squared threshold; compare negative rational candidates with an irrational endpoint; recover an endpoint from a rational midpoint.                                                 |
| Nested intervals          | 01, 04, 05, 07           | Recover a singleton intersection from a known common point; count middle-third construction steps from an explicitly indexed initial interval; infer a positive width lower bound from two common points; distinguish a successful particular open family from a general theorem. |
| Construction of the reals | 02, 03, 04, 06           | Compare two distinct finite approximants of the same completed class; repair rather than diagnose a missing cut branch; remove parity when bounding two alternating representatives; construct a reciprocal class despite a finite zero prefix.                                   |

These tasks change inference direction, domain, quantifiers, endpoint inclusion, or representation reasoning rather than merely replacing constants. Numerical responses remain uniquely specified. Choice answers use an irregular schedule with position counts 3, 3, 2, 2, without repeating periods of length one through four. Each form has two original hints and an explanatory solution.

## Mathematical review

The strict sum-error form has one open component bound. Its sum bound works strictly, although the supremum is not attained. An exact family of approaching witnesses rules out every smaller proposed bound. The difference-set supremum uses two independent epsilon/2 approximations, so it does not assume maxima or a relationship between the two chosen elements.

The rational-inequality form records both original denominator zeros before cancellation. One is an interior hole of the reduced negative region and remains excluded. Negative square-root brackets are derived from positive exact squared comparisons and then negated with order reversed. The multiplier form includes its lower endpoint, so equality there fails the strict guarantee. The shifted square-root threshold restores the index shift after comparing consecutive integer squares.

For the inverse nested-interval task, the common-point conclusion is proved for arbitrary positive integer indices: any different point is excluded by an Archimedean choice of index. Middle-third widths use the stated initial index zero. An open symmetric family has a common point, but its success does not remove closedness from the general sufficient theorem.

The cut repair adds every negative rational, not merely those whose squares are small. The Cauchy-equivalence threshold is independent of alternating parity after taking magnitude. A zero in one finite prefix does not make a class zero: the reciprocal tail is bounded away from singularity and differs from a fixed rational by an explicitly vanishing rational error. Its product with the original representative equals one eventually. No finite sample is used as an infinite-set proof.

## Independent checking

`tools/stages/real-analysis-stage-2-forms.mjs` imports nothing and reads no files, banks, keys or graders. Its 14 numerical models use reduced BigInt fractions and exact integer comparisons, with bounded first-success searches and predecessor failures. Four vector models give 18 independently mutated numerical coordinates in total. Infinite-set answers use the stated analytical deductions. All 24 complete prompts are literal bindings; all 10 choice lists, correct options and substantive rationales have separate literal editorial bindings.

The new Node suite checks every numerical coordinate, every choice key and distractor, full prompts including specific domain/strictness/index changes, malformed shapes, missing models and family/metadata/private-field violations. Exact additional evidence covers canceled holes, equality boundaries, negative candidate comparisons and a reciprocal-tail error.

The new backend suite exercises the real lesson and assessment routes across all six lessons. It verifies original-first and four-family alternate rotation, independent practice qualification, stage-specific readiness, reserved-only exams, public privacy, exact fraction/vector grading and wrong-boundary rejection. Both newly assigned alternate forms and existing original assignments retain replay, recovery and frozen grading after the current alternate bank is corrupted. Raw partial drafts and hints remain usable from frozen definitions. Tests use only the isolated worktree's disposable SQLite database after checking the imported app path and engine URL.

## Release-auditor review improvement

Frozen cycle-51 loader infrastructure was copied only into this isolated checkout. A third private literal reviewed release entry authorizes exactly these 24 families, 14 numerical models, 10 choices, and fixed bank/model filenames. Manifest data cannot authorize arbitrary releases or paths. The generic form auditor is unchanged. Foundation 120-form checks and all 179 original numerical key checks remain enforced.

A mutation found that Node's ESM cache could hide removal or modification of a model file after a successful audit of the same root. The loader now checks existence and reads the current bytes at the fixed reviewed model path before importing. A SHA-256 digest of those bytes becomes a query parameter on that same pinned file URL. This permits reuse for identical bytes and re-evaluation for changed bytes; manifest values never select the import path. Regressions cover same-root deletion, edited model coverage and restoration, plus a complete unauthorized fourth bank whose model must not execute.

The local cumulative verification fixture contains probability, linear-algebra and real-analysis stage-two releases: 72 forms, 47 independent numerical models and 25 reviewed choice bindings. Copied cycle-51 banks/models and the shared loader, manifest, verifier and fixture-test overlap are listed separately in the handoff for parent integration with other cycles.

## Completed checks

- Independent second-agent review read all 24 prompts, keys, hints, solutions and choice lists, then separately recomputed all 14 numerical forms using Python fractions and bounded searches without importing this model or the application. It found no mathematical or editorial errors.
- All 89 Node audit cases pass, including the 16 new real-analysis form/model/loader cases. The complete curriculum verifier passes: 90 authored lessons, 900 original questions, 120 foundation alternate forms, 180 reserved items, 179 independently checked baseline numerical keys, 361 independently checked later-stage original numerical keys, and 72 explicitly manifested later-stage forms in this local three-bank fixture. All 9,151 math fragments render and all 89 private proof graphs validate.
- All 56 related isolated backend cases pass: the 12 new real-analysis stage-two cases, the existing probability stage-two suite and the existing family/frozen-session suite. The only warnings are existing dependency deprecations.
- Scoped Ruff lint and format checks pass for the new Python test. Prettier checks and `git diff --check` pass for applicable changed files. The two copied cycle-51 bank/model files remain byte-identical to the frozen source.

No build, server, browser, commit or push was performed in this isolated cycle. Parent integration must deliberately merge the shared reviewed allowlist and cumulative counts with the other form releases, then run the combined production gates.

## References

General order, completeness, Archimedean and density facts were checked against John K. Hunter's [Chapter 2: Numbers](https://www.math.ucdavis.edu/~hunter/intro_analysis_pdf/ch2.pdf); sequence and Cauchy context against [Chapter 3: Sequences](https://www.math.ucdavis.edu/~hunter/intro_analysis_pdf/ch3.pdf). The rational-domain and lower-set conventions were checked against Sikora, Hundley and Cowen's [Introduction to Higher Mathematics, Appendix C](https://math.buffalo.edu/~asikora/introhighermath4-8.pdf). These references verify standard facts and definitions. All 24 prompts, choices, hints, solutions, examples of reasoning and exact models in this release are original; no source exercises or prose were copied.

Root independently reworked all 24 questions and conditions. A second reviewer separately recomputed all 14 numerical keys with Fraction/searches and reviewed all 24 prompts/solutions/options, with no findings. Integration retains the separately reviewed calculus release and adds a literal four-bank fixture boundary; no manifest-derived executable path is permitted. Missing-model and changed-current-byte cache regressions pass. Initial cumulative tests exposed three stale exact-release-count expectations; they now use a separately pinned four-release test expectation while the production verifier retains independent exact aggregate guards. All 108 Node audits and 1,082 backend cases pass; full release evidence appears in the ledger.
