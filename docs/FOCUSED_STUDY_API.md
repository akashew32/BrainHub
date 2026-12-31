# Topic-focused short study

A focused study session restricts due, weak and unseen practice candidates to
one through six selected authored lessons within one explicit roadmap. The
topics may span authored stages. This is short retrieval practice: it does not
complete lessons, establish mastery or unlock an exam. Existing preferences,
budgets, family deduplication, assistance tracking and recall scheduling remain
in effect.

## Requests

The existing start endpoint accepts an optional `study_topics` field:

```json
{
  "mode": "study",
  "stage_index": 0,
  "study_topics": [
    "epsilon-delta-intuition",
    "numerical-graphical-and-algebraic-limits"
  ],
  "budget_minutes": 10,
  "request_id": "7bf44de1-1b9f-4c0e-b324-b7aa0b535695"
}
```

Send this body to `POST /api/roadmaps/calculus/assessments`. Omit
`study_topics`, or use null, for the existing roadmap-wide study behavior.
Focused requests must omit `topic_slug` or set it to null; they cannot combine
focus with a practice topic, review filters or a nonzero request `stage_index`.
Other assessment modes reject a nonnull study focus. Their existing contracts
remain unchanged. In particular, legacy ignored `topic_slug` context in an
unfocused study request remains compatible with old replay behavior.

Topic values must be exact strings of at most 160 characters in lowercase
canonical slug syntax. Lists must contain one through six distinct values;
empty, duplicate, coerced, whitespace-padded, malformed and overlong values are
rejected. Inputs are not trimmed or deduplicated into a different request.
Unknown, cross-subject and outline-only topics are rejected for new allocation.
Only current authored lesson data supplies membership, canonical order, titles
and stage metadata.

The existing preview endpoint accepts repeated singular `topic` parameters:

```text
GET /api/roadmaps/study-plan?roadmap_slug=calculus&topic=epsilon-delta-intuition&topic=numerical-graphical-and-algebraic-limits&budget_minutes=10
```

A focused preview requires exactly one explicit `roadmap_slug`. It accepts at
most one budget and no other query fields; this prevents ignored `stage_index`,
`mode`, `topic_slug` or concept parameters from implying a scope that was never
applied. Unfocused previews preserve their existing request behavior.

Invalid scope returns 422 and allocates no assessment, attempt, progress or
preference record. Requests use the existing owned local-profile resolution;
this change does not introduce a new identity mechanism.

## Public focus shape

```typescript
type StudyFocus = {
  version: 1;
  roadmap_slug: string;
  topics: {
    topic_slug: string;
    title: string;
    stage_index: number;
  }[];
};
```

The topic list is in current authored lesson order for new allocation, regardless
of request order. `stage_index` is the real authored zero-based stage index for
that topic. It is not the request's study context index.

The preview has `focus: StudyFocus | null`; an available recommendation also has
the same `focus`. Focused previews return one subject entry, with due, weak and
unseen counts restricted to the selected topics. Its guidance object remains
the existing full-roadmap advisory guidance, rather than claiming short focused
practice has satisfied complete-lesson requirements. Unfocused previews retain
all five subject entries.

An exhausted focused preview returns `recommendation: null`, preserves the
explicit focus and supplies `empty_reason`. A start for the same exhausted scope
returns 409. It never silently chooses another topic or subject. Due recall
comes first; new practice follows existing authored-stage and lesson-gap order.
The budget and 20-question cap can mean that some selected topics do not fit one
session. Focus restricts the candidate set; it does not promise one question for
every selected topic.

The public assessment includes `study_plan.focus`, and its graded result includes
`study_summary.focus`. Historical roadmap-wide sessions project null. Public
session `scope` stays `roadmap`, public `stage_index` stays null and `topic_slug`
stays null, preserving roadmap-wide study conventions. The submitted request
still uses `stage_index: 0` even when selected topics belong to later stages.

History and owned export project `study_focus` through an explicit whitelist.
Damaged scope produces `study_focus_unavailable: true` there and disables the
history recovery link; it does not prevent exporting the learner's remaining
owned records. Recovery/replay itself returns 409 for a damaged focus.

## Frozen identity and recovery

The scope lives in the existing private JSON assignment snapshot. There is no
database column, migration or saved preference for focus. The snapshot contains
the public focus plus a bounded normalized requested-topic identity, allowing a
lost focus to be detected rather than treated as roadmap-wide study.

Validation is deliberately split:

1. Request shape, bounds, distinctness and combinations are checked first,
   without consulting current publication.
2. An owned existing request ID is compared with its saved mode, roadmap,
   stage context, budget and frozen topic set. Topic order does not change the
   request identity; adding, removing or changing focus returns 409.
3. Only a genuinely new allocation validates membership and metadata against
   the current authored lessons, then filters all candidate sources before
   selecting distinct nonreserved practice families.

Matching replay and recovery therefore keep the original titles, stage metadata,
question presentation, selection reasons, budget, raw unfinished drafts and
grading definitions when current publication is removed, renamed or unavailable.
They do not need current authored content to revalidate a previously valid
scope. Malformed scope still fails structural validation; a different validly
shaped scope on an existing request ID conflicts before current membership is
consulted. Request IDs remain owner-scoped.

Public projections allow only the documented focus fields, validate the frozen
topic set against the assigned nonreserved question topics/stages and ignore
unknown helper fields. Private definitions and unsubmitted answer keys are
never copied into focus, history or export. The usual graded feedback remains
available after submission.

## Verification and review

The new real API suite covers three-stage and inclusive six-topic selection,
canonical ordering and titles, strict request/query bounds and combinations,
no allocation/preferences on invalid requests, due/weak/unseen filtering with
foreign/stale/future/reserved evidence, distinct families, immutable budgets and
reasons, title changes, owner-scoped replay, current-publication removal/outage,
partial raw drafts, hints and grading, private extra-field injection, seven
damaged-scope cases, honest exhaustion, unchanged legacy paths and absence of
short-study mastery or exam readiness.

Two opt-in PostgreSQL race cases synchronize concurrent initial request misses.
They require one frozen assignment for matching reordered focus, and one winner
plus a conflict for different focus under the same owned request ID. They use
the existing isolated disposable PostgreSQL 16/17 schema fixtures and run in the
existing CI integration job. No database service is launched by this change.

Review tightened focused preview singleton/unknown-query handling, removed an
unnecessary complex replay expression, added a frozen requested-topic marker
against accidental scope loss, checked all safe projections and strengthened
preference/title-change and exhaustive-state scenarios. The handoff records
the exact checks and observed local PostgreSQL availability.

Independent review added nine regressions for valid Unicode versus malformed
surrogate titles and an initial lookup miss followed by a concurrent committed
winner during publication failure. Frozen titles must be UTF-8 encodable. On
that narrow outage path, one additional owner-scoped request lookup can replay
the frozen winner; an unavailable extra read preserves the original safe 503.
