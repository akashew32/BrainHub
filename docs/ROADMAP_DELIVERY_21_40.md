# Mathematics learning improvements, cycles 21â€“40

User request: repeat the completed twenty-cycle improvement process. Each additional cycle must identify useful additions or needed updates, implement them, review and improve the result, verify the relevant behavior and required checks, and push a substantive source change to GitHub. A plan or documentation-only commit is not a completed cycle.

Starting release: `57b81712c0c787b847c01350c2f7d906f9782015`, with a clean worktree and matching `origin/main`. The previous baseline and cycles 1â€“20 remain recorded in [ROADMAP_DELIVERY.md](ROADMAP_DELIVERY.md) and [ROADMAP_RELEASE_AUDIT.md](ROADMAP_RELEASE_AUDIT.md).

The next releases prioritize deeper teaching beyond the first authored stage. Existing user records, question identities, frozen assignments, private answers, independent mastery and truthful outline labels remain invariants. Planned batches below may adapt to actual findings, but all twenty cycles still require implementation, review, verification and a push.

| Cycle | Planned focus | State | Source commit and verification |
| --- | --- | --- | --- |
| 21 | Stage-aware learning and a complete probability-conditioning stage | In progress | |
| 22 | A second authored linear-algebra stage | Pending | |
| 23 | A second authored calculus stage | Pending | |
| 24 | A second authored real-analysis stage | Pending | |
| 25 | A second authored discrete-mathematics stage | Pending | |
| 26 | Conditional-probability and information exploration | Pending | |
| 27 | Linear-system and row-reduction exploration | Pending | |
| 28 | Derivative and local-linearization exploration | Pending | |
| 29 | Analysis bounds, convergence and counterexample exploration | Pending | |
| 30 | Sets, relations and discrete constructions | Pending | |
| 31 | Stage navigation, assessment history and study progression | Pending | |
| 32 | Prerequisite-aware study guidance | Pending | |
| 33 | Targeted concept practice and retrieval controls | Pending | |
| 34 | Deeper mistake explanations and lesson connections | Pending | |
| 35 | Personal exercise collections and review intentions | Pending | |
| 36 | Additional rigorous answer formats and feedback | Pending | |
| 37 | More independently verified alternate exercises | Pending | |
| 38 | Durable personal study notes and recovery | Pending | |
| 39 | Accessibility, responsive behavior and performance review | Pending | |
| 40 | Independent content audit and full release integration | Pending | |

## Cycle 21 â€” stage-aware teaching and probability conditioning

Initial audit found single-stage assumptions throughout the content loader, practice/exam allocation, readiness, diagnostic selection, alternate-form coverage, topic rendering, lesson caches and dashboard. Merely appending lessons would either make the existing subject unavailable or attribute later-stage work to stage one.

Keep the five existing stage-zero source banks intact. Additional private stage banks use the same content schema in a dedicated directory, with canonical six-topic slices, unique identities and explicit stage metadata. Preserve subject-wide question lookup for frozen history, while new practice, diagnostic and exam sessions select only their requested authored stage. Stage-zero URLs and existing lesson caches retain their intended compatibility. Personal review and study remain intentionally subject-wide and must advertise that scope accurately.

The first new teaching release is probability stage two: probability spaces and sigma-algebra intuition, axioms, event continuity, conditioning, Bayes/odds and independence. It requires six substantive original lessons, twelve worked examples, sixty original exercises, independent numerical models and editorial review. Stage-one exams/readiness must remain distinct from the new stage. Private keys must never enter frontend bundles or unsubmitted responses.

Implemented six original probability lessons with 24 teaching sections, twelve solved examples and sixty exercises (48 practice and twelve reserved). All 41 numerical/vector answers have pure independent models bound to the entire prompt; fifteen multiple-choice rationales, four proof graphs and every worked example received editorial review. The baseline five JSON banks remain unchanged. [PROBABILITY_STAGE2_REVIEW.md](PROBABILITY_STAGE2_REVIEW.md) records content checks.

Review improved the implementation in three areas: it fetches authoritative availability before requesting a lesson, preserves validated cached teaching during an outage, and keeps frozen assessment grading/history/notebook feedback accessible when a new publication is invalid. Review/study sessions now state their roadmap-wide scope explicitly. New practice, diagnostic and exam allocations enforce canonical stage identity, with unchanged stage-one defaults and private public-field projections.

Verification: 832 backend tests, Ruff check/format (100 files), mypy (54 app files); 912 frontend tests including 22 multistage scenarios, ESLint, Prettier and full TypeScript; sixteen independent mathematics mutation tests. The curriculum verifier passes 36 lessons, 360 original questions, 120 existing alternate forms, 72 reserved items, 25 proof graphs and 3,952 strictly rendered mathematics fragments. It retains the exact 179-key foundation audit and adds all 41 new keys.

Live browser verification used a disposable copy of the real database. An incomplete vector and raw expression survived reload, an eight-answer practice set graded 100% independently, focus moved to results, stage two readiness advanced to 1/6 and stage one stayed 0/6. A 390px viewport had no horizontal overflow. The production build passes and generates 550 pages; stage exam/diagnostic routes render dynamically for their query parameters. Windows required elevated symlink permission to finish standalone packaging after compilation; the successful rerun used the same source. All fourteen actual database tables matched the pre-cycle backup exactly, schema 0010, before restoring the API to the real database.

The feature source was pushed as `33daa9085120711de284d50419373d798adf61ab`. Its first CI run caught a SQLAlchemy 2.1 typing change in an existing mastery UPDATE expression; the local environment had SQLAlchemy 2.0. The expression now uses an explicit SQL true value for a passing result, retaining the existing verified-score predicate for other results. This is a cycle-21 release correction, not an additional improvement cycle. Remote evidence for the corrected source remains pending. No new cycle is complete yet.
