# Sequence and Series Lab review

The public route is `/roadmaps/explore/real-analysis/sequences`. Three bounded, fixed-family experiments connect the six canonical third-stage real-analysis topics. Results are computed locally from public parameters. No question banks, private graders, lesson answers, owned learning data, API, storage, cookie, time, or credit writes are involved. Earlier exploration URLs and singular lesson selection remain intact.

## Mathematical contracts

### Limit and Cauchy certificates

For positive integer indices, `a_n = L + c/(d n+b)`, with `d>0` and `d+b>0`. The tail error `E_N=|c|/(dN+b)` is attained at `N`. Thus the strict all-later limit budget holds exactly when `E_N<epsilon`. The least positive successful index is computed by a strict floor threshold, without scanning.

For `c!=0`, all finite pair distances on the tail are strictly less than `E_N`, and their supremum is `E_N`. Consequently the strict Cauchy budget holds exactly when `E_N<=epsilon`. The least positive successful index uses a ceiling threshold. A failed test supplies two actual finite indices whose exact distance exceeds epsilon. For `c=0`, all distances are zero and the zero supremum is attained; the UI does not apply the unattained-supremum claim to that case. Every certificate explicitly uses `n>=N`, or `m,n>=N`.

### Periodic branches

The family is `a_n=b_r+c/n`, where `r=1+((n-1) mod p)` and `1<=p<=4`. Each residue is visited infinitely often. The distinct base values are the full cluster set, their minimum and maximum give liminf and limsup, and the full sequence converges exactly when all bases agree. Selected subsequences retain original indices `n_j=r+p(j-1)`.

For each actual infinite tail, exact modulo arithmetic finds the earliest eligible index of every residue. Positive `c` gives an attained supremum among these terms and an unattained infimum at the smallest base. Negative `c` reverses those roles; zero `c` has attained extrema. Equal rational aliases are merged for the cluster set, without discarding branch identities. The finite prefix and dot plot are labeled observations, never proofs of an infinite claim.

### Series

- Geometric: for `|r|<1`, compute the finite sum, ordinary absolute sum, and signed remainder `c r^N/(1-r)` exactly. An exact error-budget search is deliberately limited to counts 1 through 32. If no count succeeds, the UI states that the first successful count is beyond the search range rather than inventing its value.
- Telescoping: starting at positive `s`, compute `c/s-c/(s+N)`, ordinary absolute sum `c/s`, signed remainder `c/(s+N)`, and the exact least count for the strict error budget.
- Alternating harmonic: compute the exact finite partial sum, an interval between successive partial sums, and the sufficient next-term bound `|c|/(N+1)`. The minimum belongs to this stated bound, not to the unknown actual remainder. A failed sufficient bound is never called an actual-error failure. Nonzero `c` gives conditional convergence; zero `c` is absolutely convergent to zero. No rational value is invented for the ordinary sum.
- Scaled Grandi: exact finite sums alternate between `c` and zero. For nonzero `c`, ordinary divergence is explicit. The finite mean of partial sums is `c ceil(N/2)/N` and converges in the Cesaro sense to `c/2`. This averaging value is separate from an ordinary sum. Pair grouping is described only as a subsequence of partial sums. The zero case has ordinary absolute sum zero.

Closed-form analytic minima can exceed finite entry or finite computation limits. They remain exact, and a conditional notice explains this instead of clipping the answer or suggesting that a capped display refutes the theorem.

## Resource and interaction bounds

Rational fields accept complete signed integers or fractions, at most six decimal digits per integer, 24 raw characters, and absolute value at most 10,000. Decimals, exponents, expressions, partial fractions, and zero denominators are rejected without coercion. Exact normalized numerators and denominators have a 1,024-bit cap. Positive index input has at most 13 raw digits and a maximum of `10^12` unless a smaller experiment bound applies. Derived branch indices may reach `4*10^12`.

Periodic samples are capped at 48 and period at four. Geometric computations and searches are capped at 32 terms; alternating rational summation at 256. Telescoping and Grandi accept up to one million terms but use closed forms and display at most 32 prefix terms. Parsing checks precede BigInt conversion, and no user value controls an unbounded loop. Plot coordinates are approximate visual aids; all comparisons and displayed mathematical answers use exact rational arithmetic.

Explicit Reveal validates active fields and optional predictions before publishing a result. Partial and hidden inputs survive family and experiment switches. Parameter edits clear the corresponding result and predictions; reflection survives edits and reset. Reset restores the experiment preset while preserving the selected series family. Hide returns focus to Reveal. Invalid input retains its raw value, receives associated error text and `aria-invalid`, and takes focus. Controls meet the 44px target, formula/output regions wrap or scroll on narrow screens, and plot descriptions distinguish observations from proofs.

The optional limsup prediction is validated and frozen only at Reveal. Rendering never parses an unchecked partial prediction. This was a specific second-review correction, covered before and after Hide. SSR markup is deterministic; all three experiments have real `hydrateRoot` tests with no recovery errors.

## Verification

The three new suites contain **77 passing cases**: 43 model, 21 interaction/hydration, and 13 route/discovery cases. Independent unnormalised fraction-pair oracles do not import the model's arithmetic. Their **1,468 parameter instances** comprise 640 reciprocal threshold/witness cases, 468 periodic tail/cluster cases, 144 geometric direct-summation cases, 108 telescope direct-cancellation cases, 48 alternating cases, and 60 directly averaged Grandi cases. Boundary tests include attained versus unattained equality, zero coefficients, negative coefficients and ratios, shifted denominator domains, hidden partial fields, maximum bounds, analytically large indices and minima, and failed sufficient bounds.

A broader eight-suite run had 224 cases: 220 passed and four pre-existing `analysis-lab.test.tsx` route assertions failed because they expect exactly the two old real-analysis exploration URLs. The new third URL is the sole observed mismatch. Those assertions and existing global directory-count assertions are deliberately unchanged for cumulative integration by the parent agent. This is not a full-suite-green claim.

Final full frontend TypeScript, scoped ESLint with zero warnings, scoped Prettier, and `git diff --check` passed. No build, server, browser, backend database work, commit, or push was performed in this isolated cycle.

## Reference check

Definitions of Cauchy sequences, limsup/liminf, convergence by partial sums, alternating-series convergence, and Cesaro means were checked against Jiri Lebl's [Basic Analysis I, chapter 2, hosted by MIT OpenCourseWare](https://ocw.mit.edu/courses/18-100a-real-analysis-fall-2020/mit18_100af20_basic_analysis.pdf). These fixed-family calculations, examples, explanations and tests were authored for this lab; no source prose or exercises were copied. The family-specific sharp boundaries and extrema are derived above and checked independently by exact tests.

Root independently rederived the reciprocal threshold/witness and periodic infinite-tail formulas, all four series and the zero/sign cases. Two additional adversarial rational cases check a negative coefficient with fractional positive scale/negative shift, its exact finite failure pair, and a three-residue negative correction with a nontrivial subsequence index. This brings new cases to79. Root read the model/UI conditions and retained the honest distinction between sufficient bounds, actual errors and finite observations.
