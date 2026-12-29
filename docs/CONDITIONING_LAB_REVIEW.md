# Conditioning laboratory: mathematical review

Published at `/roadmaps/explore/probability/conditioning`, alongside the existing Counting Lab. The public model is `frontend/lib/probability-lab.ts`, with the interactive component and route in their corresponding frontend directories. Plural discovery lists both implemented probability labs while preserving the original single-lab lookup contract.

## Model and input contract

- Each atom has a stable unique `id`, a distinct nonempty `label` of at most 60 characters, a raw string `weight`, and Boolean `inA`/`inB` memberships.
- Use 1–12 atoms. Relative weights can be zero, but the total weight must be positive. An all-zero space is invalid; it is never normalized.
- Weights support nonnegative decimal literals with at most six decimal places, or integer fractions whose parts have at most nine digits. Individual values must be at most 1,000,000. The 32-character input cap bounds parsing. No expression evaluation, exponents or special numeric names are accepted.
- `evaluateFiniteProbability` uses reduced BigInt rational arithmetic internally and returns JSON-safe strings plus finite rounded numeric previews. It does not mutate input.
- The model returns P(A), P(B), P(A∩B), P(A∪B), complements, both conditional directions, four disjoint region masses and the normalized distribution within B.
- Independence compares P(A∩B) and P(A)P(B) **exactly**, without a floating-point tolerance.
- When P(B)=0, P(A|B) is an explicit `{defined:false,reason}` result, without a numeric value. The surrounding probability space remains valid. A numerical prediction is rejected until it is cleared. A conditional probability of zero with positive conditioning mass remains valid and is displayed as zero.
- Zero-probability events satisfy the ordinary product definition of independence even when one conditional direction is undefined. The explanation states this distinction.
- The lab tests ordinary two-event independence. It explicitly states that it does not test conditional independence given a third event.

## Teaching and interaction

Five authored presets cover independent weighted events, a dependent overlap, positive disjoint events, a rare-defect inspection reversal and zero-probability evidence. The inspection example uses a fictional 1,000-item batch with 9 flagged defective items and 99 flagged sound items: P(defect|flag)=1/12, while P(flag|defect)=9/10.

The UI follows predict → reveal → explain. Changes retain raw partial input, invalidate stale results and leave an optional reflection available during the visit. Each form control has a visible label, invalid controls have associated error text, the result has a polite announcement, and revealing does not programmatically move focus. The colored partition has an exact text/table equivalent. All edits are local React state: no API calls, storage writes, progress updates, mastery updates or timer writes.

## Isolated verification

Frozen draft checks passed: **50 tests** (32 model, 18 interaction/route/hydration), isolated TypeScript, and ESLint with the production Next/React rules. The final test run includes the reviewed preset explanations and accessible name errors.

Parent integration passes all 967 frontend tests, TypeScript, ESLint, Prettier and the production build. Five discovery regressions supplement the fifty author tests. Desktop/mobile browser and real-data preservation evidence is recorded in ROADMAP_DELIVERY_21_40.md.

The independent model oracle expands relative integer weights into equally likely tickets and checks **1,664 weighted event pairs**, including zero weights, event intersections, unions, independence and conditioning. Other tests cover rational scaling, near-independent exact differences, input boundaries, zero/certain/disjoint events, preset isolation, no mutation, finite serialized previews, partial input, outcome bounds, predictions, accessibility errors, no network/storage writes and hydration after an actual HTML parse.

