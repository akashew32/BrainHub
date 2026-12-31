# Derivative and Local Models Lab

The separate calculus derivative route adds three original public experiments. It preserves the function and limits labs, and connects only four relevant third-stage topics: first-principles derivatives, product/quotient/chain rules, Taylor polynomials and automatic differentiation. Implicit curves and transcendental derivatives are not advertised as experiments here.

## Mathematical contracts

**Secants.** Learners edit the five rational coefficients of a polynomial of degree at most four, a center, a nonzero initial increment and zero through six additional halvings. Every probe uses the exact original difference quotient. Separately, an exact centered expansion supplies coefficients t0 through t4. Dividing its increment by nonzero h gives t1 + t2 h + t3 h² + t4 h³. The nonconstant terms tend to zero, proving that the derivative is t1. The finite probe table illustrates this conclusion; it is never the asserted proof. A stationary cubic demonstrates that a zero derivative can coexist with nonzero finite secants.

**Forward pairs.** Three fixed computation graphs cover a product, a quotient and a cubic composition with an added linear path. The learner edits rational parameters, input and seed. A forward trace records every node's primal value and tangent. A separate unit-seed pass supplies the ordinary derivative, so a zero seed never forces a false zero derivative or causes division by a seed. The quotient's actual denominator must be nonzero at the input, even when canceling factors could define a different extension. Polynomial denominators and numerators are differentiable on a neighborhood of each valid input, justifying the local quotient rule. There is no arbitrary expression, user-defined AST, executable source, nonsmooth branch or transcendental approximation.

**Taylor models.** Exact formal polynomial shifting gives the coefficients in powers of displacement from the selected center. The derivative column includes the factorial factor. A degree-zero through degree-four truncation is evaluated exactly, alongside the original polynomial and signed residual. For a positive radius R, the sum of the absolute tail coefficients multiplied by R to their respective powers bounds the residual throughout that radius. If the selected evaluation lies outside it, the exact evaluation remains available but the radius certificate is explicitly not applied there. Equality at the boundary is included. A full degree-four truncation has an empty tail and reproduces the polynomial; no infinite-series convergence claim is made.

## Bounded arithmetic and state

All calculations use reduced BigInt fractions. Written scalar syntax is an integer or p/q with a positive denominator, at most six digits per part and twenty-four raw characters. Coefficients/graph parameters have magnitude at most 100; centers and inputs at most 10; offsets and radii at most two. Written denominators are at most 1,000, or 10,000 for a secant/evaluation increment. Intermediate normalized numerator/denominator sizes are capped at 256 bits. Predictions use the same exact fraction convention with a separate 160-character/256-bit cap so a large valid model result can still be predicted. Zero denominators, nonpositive certificate radii, unsupported operators, excessive dimensions and unknown graph templates are rejected before a result is exposed.

Raw text is never normalized back into an editor. Invalid partial fractions remain visible. Setup, preset, mode or prediction edits hide previous results; setup/mode changes clear the now-inapplicable prediction. Polynomial and forward setup drafts and per-experiment explanations stay in memory during the visit. Custom preset selection preserves the current raw fields. These temporary drafts close when the page is refreshed or left, and that scope is stated in the interface.

The model and UI have no learning API, storage, cookie, score, mastery or study-time calls. Topic discovery imports only metadata connections rather than the arithmetic model. The route uses awaited Next search parameters and a scalar-only canonical lesson mapper; malformed repeated or unrelated queries receive the default experiment. No existing route preference or assessment behavior is changed.

## Verification and review

- Fifty authoring cases pass: twenty-five pure-model cases, fourteen interface/hydration cases and eleven route/connection cases.
- Independent test-only rational polynomial algebra exhausts 2,500 small secant cases, 1,215 graph/parameter/input/seed cases and 2,430 quartic Taylor jets. It uses direct monomial calculus and formal convolution/composition rather than application graph or shifted-coefficient helpers. Each sampled inside-radius residual satisfies its independently computed exact bound.
- Boundary checks cover negative increments, zero secants, zero/nonunit tangent seeds, a canceled but originally undefined quotient, full/zero Taylor degrees, equal/outside radii, the largest admitted prediction integer and an integer exceeding the 256-bit cap.
- Real server-render-to-hydrate tests execute the handlers in all three modes. They assert no recoverable hydration errors, valid distinct associated control IDs, no KaTeX errors in the revealed formulas, invalidation after a partial edit and no network/storage writes.
- Associated syntax errors, native controls, deliberate reveal, preserved focus, per-mode explanation drafts and forty-four-pixel button classes are covered. Actual mobile geometry remains a root browser-verification gate.
- A total of 136 focused new and related frontend cases pass, including the prior limits model/UI, function model/routes, accessible mathematics and canonical-topic parity.
- Full TypeScript, scoped zero-warning ESLint, formatting and diff checks pass.

Review tightened written denominator limits rather than accepting oversized unreduced input, made prediction parsing reject non-string values and tested the exact bit boundary. It also verifies KaTeX output while the revealed formulas are still mounted. The test helper initially used an unsupported Testing Library role option; removing that option resolves the typecheck without weakening accessible-name checks.

No backend, dependency or migration changes are needed. Main aggregate tests, directory count synchronization, production build, live browser checks, GitHub push and remote CI remain root integration gates.

Root independently read the exact model, UI and separate oracle algebra. The mathematics and domain checks agree. Root review improved all horizontally scrolling coefficient/secant/forward tables with explicitly named keyboard-focusable regions and visible focus outlines; three permanent interaction cases cover every mode. This brings the new cases to53. Cumulative directory counts are reconciled during integration.
