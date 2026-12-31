# Authoritative stage coverage and passive browsing

`/roadmaps/coverage` shows all five subjects, all 50 planned stages and all 300 canonical topic links. Published teaching and owned readiness are separate facts. In the current release, 15 stages have authored lessons and 35 remain outlines. A missing or failed request never relabels authored material as an outline or turns unknown evidence into a zero score.

## Server contract

`GET /api/roadmaps/coverage` is private and `no-store`. Its version-one response contains a request timestamp, `basis: owned_current_full_practice`, pass score, profile state, advisory notice, and five subject records. Each subject contains ten ordered stage records with:

- `stage_index`, six ordered canonical `topic_slugs`, and a stage overview URL;
- `availability: authored | outline`, and an exam URL only for an authored stage;
- `readiness_state: available | unavailable | profile_needed | not_applicable`;
- either the existing full `ExamReadiness` result or null, with a safe error message when unavailable.

An established canonical owner is read once without initialization or fallback to a different user. The same owner and request time boundary are passed to `readiness_for_stage` for each authored stage. That existing function remains the sole source of eligibility, qualifying lessons, independent scores and reasons. No new grading, table, schema, progress-cache inference or client readiness assertion is introduced. The aggregate is bounded to five subjects and ten stages each; current evidence evaluation retains the existing readiness function's history semantics.

An absent canonical profile produces `uninitialized` with `profile_needed` on authored stages. It means owned evidence is unknown; it does not claim the owner has zero work. A dangling owner mapping or database outage returns a private 503. Viewing coverage does not bootstrap a user or mapping. No user IDs, session IDs, questions, answers, solutions, hint text or proof keys are returned.

The canonical catalog is validated for exact subjects, bounded topic identities, 60 unique topics each and consistency with published authored stages. A publication/catalog failure aborts the response with 503 before any outline claims are emitted. A single malformed practice-form bank leaves that stage's authored availability intact but marks its readiness unavailable; unaffected authored stages retain their authoritative results. Unknown and unavailable results never unlock an exam. Actual exam start still rechecks readiness through its existing endpoint.

## Frontend behavior

The server page owns static metadata and navigation. A client component requests the complete aggregate once, validates its canonical subject/stage/topic identities and response structure, and filters it locally. It never calculates readiness from scores or cached progress. Internal count/eligibility inconsistencies are rejected as malformed responses rather than repaired or promoted. All topic browsing remains available during loading and errors.

Refresh immediately removes the previous authoritative snapshot while the new one is pending. Abort controllers, a 20-second deadline and request generations prevent an older response from replacing a newer one; unmount aborts the active request. The transport uses ordinary `AbortController` and timer cleanup rather than requiring `AbortSignal.any`. Retry works after transport, publication and contract failures. There are no writes on filter or view, and no storage is used by the coverage component.

Each authored card shows its qualifying-lesson count and server eligibility. Topic details show the server's reason and both independent and overall full-practice scores. A null independent score reads as not established, while an actual zero remains zero. Stage-three actions use the correct `?stage=3` exam scope. Outline cards explicitly describe unreleased teaching and omit exam links. Preparation order is advisory and does not lock browsing. Native details/select controls, associated labels, status/error regions, 44px targets, wrapping grids and links support keyboard and narrow-screen use. Initial SSR markup consistently says publication/readiness unknown; real hydration replaces it with confirmed data without recovery errors.

Landing and learning pages receive additive coverage links. No assessment component is wrapped in coverage loading state or keyed by a readiness response.

## Passive provider shell

The shared roadmap layout retains exactly the same progress/bookmark provider tree and instances. A client shell sets `enabled=false` only on the exact paths `/roadmaps/coverage`, `/roadmaps/notes`, `/roadmaps/reference` and `/roadmaps/revise`, as authorized for the coverage, note-library, public-reference and visit-local revision work. Cycle60 adds the exact revision path while retaining the existing lifecycle semantics. Descendants, similarly named paths and other roadmap pages retain their existing behavior.

While passive, new provider initialization, progress cache effects, online-triggered queue flushing and bookmark initialization GETs are paused. Existing queues, state and raw child input remain in memory. A queued save already sent may complete and persist its acknowledgement; the next queued save waits. This is part of the already authorized save, not a new write triggered by viewing a passive page. A bookmark save already sent also retains its acknowledgement and clears its pending intent. Returning to an active page resumes normal loading and recovery without replacing the provider instances. Explicit user save methods are not disabled by this background-effects flag.

Tests exercise a real active `AssessmentPanel` with a raw partial answer across these transitions. Its input DOM node and answer persist, and no replacement assessment start or recovery request occurs. The tests also cover a late old GET, a two-item interrupted queue, bookmark acknowledgement, first passive view with queued storage, exact-route matching, all three passive SSR/hydration paths, and recovery upon returning active.

## Review improvements and release packaging

Review added structural rejection of contradictory readiness summaries, mixed current catalog/publication data, invalid outline identities, and safe private database-error handling. A real transport test exposed an unsupported `AbortSignal.any` assumption, leading to the portable controller/deadline implementation. A malformed-seed test was corrected to represent genuinely stale frozen content rather than corrupting a trusted server correctness row; existing readiness logic was preserved.

The generic `coverage/` artifact ignore rule initially hid the page source. Narrow exceptions in `.gitignore`, frontend `.prettierignore` and frontend `.dockerignore` retain only `app/roadmaps/coverage/**`. Coverage report artifacts remain ignored. This ensures the source is reviewable, formatted and included in the production container context.

No authored bank, original form, private key, reserved assignment, grading algorithm, assessment component, database schema or migration changes. No build, browser, server, commit or push was performed in this isolated cycle; parent integration owns combined production verification and delivery.

## Verification evidence

Root integration independently tightened three enum fields to require actual
strings and both blueprint summaries to contain only known keys totaling twelve.
Nine added mutations cover coercible arrays, empty maps, wrong totals and unknown
keys. The four focused coverage/provider/route suites now pass 63 cases; the full
cumulative frontend gate passes 1,858 with TypeScript, ESLint and formatting.

- Independent second-agent read-only review found no blocking issue in the canonical-owner lookup, aggregate publication/evidence semantics, request validation, exact passive route matching, retained queues/provider tree or in-flight acknowledgements.
- All 126 related frontend cases pass, including 54 new cases: 22 contract mutations, 10 coverage interactions/hydration, 17 passive-provider/recovery cases and five real route/transport/navigation cases. Existing bookmark, independent-progress, exam-readiness, multi-stage and learning-dashboard suites also pass.
- All 83 related isolated backend cases pass, including 18 new coverage cases plus existing exam-readiness, stage-guidance and local-profile suites. New cases compare every authored aggregate result with its direct readiness endpoint, qualify three stages via real practice, distinguish assistance/stale/untracked/foreign/nonpractice/future evidence, inspect all table counts for passive reads, and verify publication/catalog/database failure semantics. Existing dependency deprecation warnings remain.
- Full frontend TypeScript and scoped zero-warning ESLint pass. Full backend mypy passes for 60 source files. Scoped Ruff lint/format, applicable Prettier, canonical topic-catalog generation check and `git diff --check` pass. No original question/form data changed.

Backend tests ran only after verifying the worktree `app` import, explicit worktree backend `PYTHONPATH` and `sqlite:///./test_brainhub.db` resolving under `work-cycle59/backend`. The disposable database is removed by the test fixture. The profile helper is shared with the concurrent existing-only note-library read path; integrations should reuse its identical definition if that cycle lands first.

Root cumulative integration passes 1,172 backend cases, mypy across 61 app files,
Ruff check/format across 129 files, all 1,858 frontend cases and a 563-page
production build. Browser filters preserve correct stage-three exam scope and
seven later outline cards without exam links. The page has no overflow at 390px;
all fifteen actual database tables remain row-identical to the pre41 backup.
