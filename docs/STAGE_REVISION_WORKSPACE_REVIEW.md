# Stage revision workspace

`/roadmaps/revise` brings the six canonical topics of one mathematics stage into a visit-local revision plan. All five subjects and all 50 stages remain browsable. The page reads the existing authoritative coverage endpoint; it does not infer eligibility from personal checks, progress caches, short study, diagnostics or client scores.

## Scope and authoritative evidence

The URL accepts only one exact canonical `subject` and one human stage number from `1` through `10`. An absent scope clearly defaults to Probability Stage 1; a subject without a stage clearly defaults to its Stage 1. Repeated parameters, unsupported parameters, prototype names, missing subjects, whitespace, leading zeroes and malformed numbers produce an explicit invalid state without substituting another stage. Pure URL helpers round-trip all 50 identities.

One bounded, private, no-store `GET /api/roadmaps/coverage` supplies authored availability and owned current full-practice readiness for the visit. The existing strict coverage validator checks the complete canonical response. The workspace displays server qualifying-lesson counts, independent and overall scores, eligibility and reasons without calculating new readiness. Null scores remain unknown rather than zero. Authored availability remains distinct from missing owned evidence, and an outline is never presented as a released lesson or exam. Earlier-stage performance does not qualify a later stage. Preparation order is advisory.

Explicit refresh immediately clears the old snapshot. Abort controllers, request generations, a mounted guard and the existing transport deadline prevent obsolete responses from restoring stale evidence. A failed or malformed response leaves publication/readiness unknown and supports retry. The local plan survives errors and publication loss, while focused-study links wait for current authored confirmation.

## Plans and deliberate transitions

Each complete subject-plus-stage key owns its selected topics, raw minute budget, topic checklists, unfinished scratch drafts, reflection and local view filter. Changing stage, subject or filters within the mounted workspace preserves every existing plan. Shared topic slugs such as `stars-and-bars` cannot merge plans from different subjects. Reset affects only the current stage. Nothing is persisted: reloading or leaving the mounted workspace may lose the plan, as the interface explains before editing.

Reflection is bounded to 6,000 characters, each scratch draft to 8,000 characters, and the raw budget to two characters. Only canonical stage/topic identities can create records, bounding the workspace to 50 stages and six topics per stage. Partial text is preserved; raw invalid budgets are not coerced. Personal checklists are explicitly unverified and never award credit.

Focused study requires one through six distinct released topics from this exact stage and an integer budget from 5 through 60. Coverage must match both the stage index and its complete ordered canonical topic set. The URL is produced by the reviewed cycle56 `studyHref` helper, preserving its exact canonical topic and budget contract. A study link prepares the separate planner; it starts no assessment, changes no saved choice and promises no complete coverage of every selected topic. The planner remains authoritative when the user explicitly acts there.

Filters hide rows without changing selected topics or their drafts. In particular, a selected qualifying topic stays in the exact study focus when the gaps filter hides it. Publication loss retains the prior selection visibly, disables adding unavailable topics and allows explicitly clearing them. It never broadens to an unrestricted plan.

The browser pathname and search string are authoritative while Next Page props or query updates lag. A deterministic server snapshot initially uses the parsed server scope; real hydration then applies the live browser scope without a markup mismatch. A `popstate` subscription handles immediate Back/forward navigation, and the Next query subscription handles router transitions. Late old props cannot restore old scope. Action-time URL checks also prevent stale edits and link activation after eventless history push/replace, before any subscription rerenders. A blocked action triggers a fresh render and retains the old stage's exact draft.

Stage-dependent lesson, study, overview, exam, reference, notes and public-lab links all guard click, auxiliary-click and context-menu activation against stale scope. Resources open in new tabs with prefetch disabled, so the current visit and any assessment elsewhere are preserved. Saved history is a deliberate link; viewing this workspace performs no history request or automatic recovery. Public labs are discovered only by the exact subject and actual connected canonical topics, avoiding cross-subject slug collisions.

## Passive shell and accessibility

The existing stable progress/bookmark provider tree is retained. Only the exact `/roadmaps/revise` path is added to the three existing passive routes. New provider initialization, cache effects and queue starts remain paused there; queued intent and already-authorized in-flight acknowledgements retain the cycle59 behavior. Descendant and similarly named paths remain active. Landing, dashboard and all 50 coverage cards receive additive revision links without changing assessment keys or wrapping active assessments in loading state.

The page uses associated labels, native controls, fieldsets, status/error regions, keyboard-accessible new-tab links and targets at least 44px high. Topic cards wrap at narrow widths; text areas use readable mobile font sizes. Invalid budgets have a connected explanation and `aria-invalid`. Initial rendering communicates unknown evidence rather than a temporary zero or false qualification.

## Review and verification

Independent read-only review found and reproduced a stale URL/action window when Back had changed the address but server props had not caught up. The browser snapshot and action-time guards close it, with regressions holding old props during Back, malformed `stage=03`, late props and eventless push/replace. Review also added hidden selected-topic retention, cross-subject shared-slug isolation, mismatched authored-coverage rejection and an actual hydration case whose server and browser scopes differ. The independent reviewer rechecked the fixes and reported no remaining findings.

- 70 new cases pass: 40 pure scope/plan/helper cases, 21 interaction/SSR/hydration/race cases and nine real route/layout/navigation cases.
- 172 cases pass across those three suites and seven related existing coverage, passive-provider, selected-assessment, multi-stage and dashboard suites.
- Full frontend TypeScript, scoped zero-warning ESLint, applicable Prettier and `git diff --check` pass.
- No backend source, API, schema, banks, forms, private keys, assignments, graders or learning data changed. No workflow files were changed. No build, server, browser, commit or push was run in the isolated authoring worktree; parent integration owns production packaging, combined checks and delivery.

The isolated baseline predates cycle56. Its reviewed `frontend/lib/study-focus.ts` and a minimal `StudyFocus` type addition in `frontend/lib/curriculum.ts` were copied only as foreign compilation/test overlays. They are explicitly excluded from cycle60 integration and supplied by cycle56 first. The helper SHA256 is `60e7952a0f399c13c3e2092e436655777428c7d60bbe29789c924750f519655f`.

The server route uses Next's required Promise-valued `searchParams` prop and awaits it directly. It has no optional/default props argument, preserving compatibility with the generated production `PageProps` check; an empty query is represented by a resolved empty object.

## Production navigation timing correction

Parent production browser QA found an additional timing case: submitting a Stage 2 picker choice updated the address but left Stage 3 displayed until a later interaction. Installed Next's `HistoryUpdater` writes history in an insertion effect, after the query-context render. The URL external store could therefore read the old address during that render. Because its snapshot, reader and subscription were unchanged, React did not schedule a postcommit store resample; the history write itself emitted no native `popstate`.

The hook now serializes the returned Next query value and uses it as the dependency of a passive notification effect. Each hook owns its stable subscription and listener ref. After Next commits the history insertion effect, notification rereads the actual browser pathname/search and updates the display. The query token only schedules a fresh read; it never overrides browser authority. Native Back, late props, SSR hydration, eventless-history action guards and retained drafts keep their existing behavior. No global history methods are patched.

The new `revision-next-navigation` suite uses the real Next `SearchParamsContext`, unchanged Page props and a history insertion-effect harness. Both push and replace cases failed against the previously frozen hook with URL Stage 2/display Stage 3, then passed with this correction. They assert the Stage 2 exam scope, absence of leaked selected study links, separate reflection and exact Stage 3 scratch/selection restoration on return, without any `popstate`. Independent read-only runtime/source review confirmed the cause and fix with no further findings. Final cycle60 verification is now 72 new cases across four suites and 174 related cases across 11 suites; full TypeScript, scoped zero-warning lint and formatting pass. Production rebuild/browser rerun remains parent-owned.

Root final integration passes 2,094 frontend cases, full quality checks and a
566-page Turbopack build. Eight packaged destinations and their JavaScript serve
successfully. Actual browser picker transitions now refresh without another
interaction; Back restores exact scratch, reflection and selection. Outline
stages omit study/exam links, invalid minutes remove focused links and 390px
has no overflow. All fifteen actual database tables and eighteen pre-existing
roadmap files remain unchanged against the pre41 baseline.
