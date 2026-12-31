# Focused study interface review

Cycle 56 adds an explicit topic focus to the study planner and preserves the frozen assignment as a separate workspace. The server contract is documented in `FOCUSED_STUDY_API.md` (cycle 55).

## Public entry and scope

A shareable preview uses `/roadmaps/study?subject=calculus&topic=topic-a&topic=topic-b&minutes=5`. The `subject` and `minutes` parameters are singletons; `topic` repeats. Topics must be one to six distinct canonical slugs in one explicit canonical subject. Empty values, duplicate topics, unknown/cross-subject topics, unsupported parameters and invalid budgets produce a visible error. Nothing is silently removed or broadened. Topic availability comes from the public authored index; outlines are excluded, and an outage is labelled unknown.

`frontend/lib/study-focus.ts` owns parsing, canonical ordering, order-insensitive identity, strict public focus validation and `studyHref(subject, topics?, minutes?)`. It generates the same URL for a set of topics regardless of selection order. Its registry checks use a canonical subject Set, avoiding inherited object-property membership. A new choice is persisted only by the explicit choose action. Existing version-1 roadmap-wide choices remain readable.

Authored lessons open a focused planner in a new tab. Ordered collection links preserve browsing order, group confirmed authored topics by subject and split groups into batches of at most six. These links only preview; they do not start a session or save preferences. A short budget may fit only some of the selected topics.

## Preview and frozen work

The server page awaits Next.js `searchParams`; the client planner is wrapped in Suspense and has deterministic server and initial hydration output. Live query updates and Back/Forward update only the preview. A generation guard invalidates an old recommendation immediately on popstate, including the interval before a non-null router hook catches up. Delayed responses and old DOM click handlers cannot choose a stale preview.

The active choice and its AssessmentPanel key/props remain unchanged through preview, URL, topic, budget, availability and preference changes. Current frozen focus is labelled separately from preview focus. Assigned/result focus must agree exactly, including frozen title and stage metadata; assigned questions and feedback must remain within it. Numeric and enum fields are checked by type before membership comparisons. Legacy missing/null focus remains roadmap-wide.

Frozen topic metadata validates without current publication membership so a selected retired-topic resource remains recoverable. Legacy unfocused resources may also outlive an archived subject; their bounded safe frozen slugs reject prototype-property names while avoiding a dependency on the current publication registry. New locations, choices and focused subjects still require canonical subjects.

## Draft and recovery boundaries

Focused cache and start-intent scope includes subject, order-insensitive selected topics and the requested/frozen budget. Existing unfocused cache keys are preserved. An explicitly selected session derives its scope and budget from its immutable plan and recovers only that resource ID, including raw unsynced answers in an old generic cache during a publication outage. No other attempt is opened as a fallback.

Before replacing a shared-key draft from another resource, the old draft is archived under its exact resource ID. Archive failure aborts replacement. Existing resource copies with higher revision or a completed/expired state are preserved. The same protection also guards the primary key, assigned resource key and selected-session shared mirror against stale same-resource writers. A protected or failed save retains the current raw input in memory and displays the failed device-save status. Explicit selected recovery projects the newest raw cached answers and revision rather than replacing them with an older embedded server draft. Recorded intervals remain merged.

## Review improvements and verification

Independent review identified and corrected three gaps: prototype subject names in legacy study projection, non-null router-hook lag on Back, and a focus cache collision across budgets. Follow-up review added archive-failure atomicity and newer/terminal copy protection for all write paths. The broad compatibility gate caught and corrected archived legacy-subject feedback recovery.

New tests cover strict URLs/SSR parameters, malformed/empty/duplicate/outline focus, UTF-8 surrogate handling, identical topic names in separate subjects, exact repeated query/JSON payloads, focused response validation, deterministic hydration, live URL/Back races, stale response isolation, unchanged active input nodes/raw expressions, preference updates, preview-only behavior, legacy choices/caches, topic/budget/request-ID isolation, frozen outage recovery, focus-safe history, collection batching, archive quota failures and stale writer preservation. Existing assessment start/lifecycle/selected-session/accessibility/structured-answer/diagnostic/study/planner/guidance/preferences, collection and lesson-note/cache suites remain in the focused integration gate. TypeScript and changed-file ESLint/Prettier checks are required before handoff.

No backend, database schema, local learning data or remote services were changed by this interface implementation. No server, production build, commit or push was run in the isolated author checkout; integration and disposable-database browser checks belong to the root delivery gate.

Root cumulative integration passes 2,022 frontend cases and all quality checks.
The production build caught and corrected an optional/default Page argument;
the page now requires asynchronous query props. Main Turbopack and isolated
Webpack QA builds pass. A separate-origin disposable browser journey preserves
raw `1/` through preview scope changes, Back and reload, then grades 3/3 correct
under the original five-minute focus with zero topic-progress rows. Mobile 390px
checks find no overflow or KaTeX error. Actual owned database rows are unchanged.
