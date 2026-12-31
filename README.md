# BrainHub

BrainHub is a dark-mode-first training platform for quantitative trading interviews and programming fluency. It turns mental math, estimation, probability, reaction speed, market intuition, and core language knowledge into short, repeatable practice sessions with useful feedback rather than novelty scores.

> Screenshot placeholder: run the app and capture the responsive training floor at `http://localhost:3000`.

## What is included

- **Pattern Recognition** — original geometric cards, guaranteed playable boards, all-same/all-different validation, streak scoring, and property-level explanations after mistakes.
- **Market Making** — seeded hidden fair values, informed/noisy counterparties, two-sided quotes, inventory and cash accounting, mark-to-market PnL, adverse selection, spread and calibration analysis.
- **Mental Math** — keyboard-first generated arithmetic, fractions/percentages, powers and trading PnL with difficulty-aware ranges.
- **Reaction** — simple, choice, and go/no-go modes using `performance.now()`, randomized waits, false-start penalties, median/best/consistency statistics.
- **Fermi Estimation** — 40 curated questions with defensible ranges and decompositions, scored by logarithmic error rather than false precision.
- **Liar's Dice** — one human and three strong computer opponents, five dice each, wild ones, legal bid ordering, elimination, probability-driven challenges, strategic raises, and post-round analysis.
- **Bayesian Updating** — prior, sensitivity, and specificity drills covering positive and negative evidence without base-rate neglect.
- **Expected Value** — probability-weighted trading outcomes, asymmetric payoffs, and execution-cost-adjusted edge calculations.
- **Order Book** — top-of-book midpoint/spread questions plus multi-level market-order VWAP and price-impact practice.
- **Options Payoff** — call and put intrinsic value, premiums, long/short direction, and full contract multipliers.
- **Portfolio Risk** — two-asset volatility calculations that make the contribution of weights, covariance, and correlation explicit.

The separate **Programming Trivia** desk at `/programming` includes 1,200 questions—200 each for Java, Python, C++, important Python libraries, computer architecture, and SQL. Rounds deliberately sample distinct concepts to keep repeat sessions varied. Python questions cover the language, standard and general-purpose libraries, containers, iteration, strings, and built-ins without machine-learning libraries.

The **Coding Challenges** lab at `/challenges` contains 170 free LeetCode-indexed algorithm problems—35 easy, 70 medium, and 65 hard—plus 30 original low-level design exercises. None of the algorithm selections are in the current NeetCode 150. Every challenge has original BrainHub guidance, starter code for Python, Java, and C++, three visible examples, and 20 deterministic test cases, for 4,000 verified cases in total. Run checks three cases quickly; Submit checks all 20. The editor inserts four spaces when Tab is pressed and highlights language-specific keywords, strings, numbers, and comments.

The **Learning Roadmaps** area at `/roadmaps` maps 300 topics across Probability, Linear Algebra, Calculus, Real Analysis, and Discrete Math. The authored release covers the first two six-topic stages of every subject plus complete third stages on discrete random variables, vector spaces, differential calculus, sequences/series and enumerative combinatorics: **90 lessons, 180 concrete solved examples, and 900 original mathematical questions**. Formula rendering includes accessible MathML. Each lesson has an eight-question practice set; two additional questions per lesson are reserved for a balanced twelve-question stage exam. Answers are graded on the API, which accepts decimals, fractions, vectors, matrices, multiple choice, and ordered proof steps without evaluating executable expressions. A 75% practice score completes a lesson. Individual responses and recent correctness feed the mistake review page. The remaining 210 topics are clearly marked curriculum outlines, rather than presented as completed teaching material.

The learning system now includes 240 alternate practice forms (120 foundation forms and 120 stage-two forms, with 24 later-stage forms per subject), recorded hints and independent mastery, stage readiness, diagnostics, spaced review, a mistake notebook, study planning and fourteen exploration labs.

The Discrete Distributions Lab at `/roadmaps/explore/probability/distributions` adds exact PMFs, CDFs, quantiles, transformations, independent sums, binomial laws and PGF/tail-sum moments. The Conditioning Lab at `/roadmaps/explore/probability/conditioning` adds exact weighted events, Bayes reversal and independence alongside the original Counting Lab.

The Subspace and Basis Lab at `/roadmaps/explore/linear-algebra/subspaces` adds original-generator bases, coefficient relations, exact membership/separation witnesses, intersections and direct-sum decompositions. The Linear Systems Lab at `/roadmaps/explore/linear-algebra/systems` adds reversible exact row operations, rank classification and complete affine solution families.

The Derivative and Local Models Lab at `/roadmaps/explore/calculus/derivatives` adds exact polynomial secants, seeded forward propagation and finite Taylor remainder certificates. The Limits and Continuity Lab at `/roadmaps/explore/calculus/limits` separates exact root brackets, one-sided behavior, point assignments and epsilon–delta certificates.

The Sequence and Series Lab at `/roadmaps/explore/real-analysis/sequences` adds exact limit/Cauchy thresholds, infinite periodic-tail bounds, series remainder certificates and separate Cesaro averaging. The Completeness Lab at `/roadmaps/explore/real-analysis` adds exact rational density witnesses, nested-family counterexamples and sharp sequence bounds.

The Constrained Counting Lab at `/roadmaps/explore/discrete-math/counting` adds bounded allocation DP/inclusion–exclusion, marked-subset double counting and sharp capacity witnesses. The Finite Relations Lab at `/roadmaps/explore/discrete-math` adds exact property witnesses, equivalence classes, Hasse covers, reachability closures and finite-map fibers.

Topic-focused study accepts one to six authored lessons, filters due/weak/unseen practice before selection and preserves frozen scope during recovery; exhausted selections never silently broaden.

The Stage Revision Workspace at `/roadmaps/revise` combines authoritative readiness with visit-only topic selection, checklists, scratch drafts and exact focused-study links, without granting learning credit. The Mathematics Reference at `/roadmaps/reference` contains forty definitions with notation, hypotheses, examples and canonical lesson links, searchable across all five subjects. Stage Coverage at `/roadmaps/coverage` separates authored availability from current independent full-practice readiness across all fifty stages, preserving unknown evidence and outline labels.

The Topic Library at `/roadmaps/library` searches all 300 topics with URL filters and server-confirmed bookmarks. Personal Topic Collections at `/roadmaps/collections` organize ordered study topics and intentions in this browser, with profile-scoped storage, conflict review and explicit JSON backup/import copies.

The Personal Notes Library at `/roadmaps/notes` searches separate browser/profile copies, pins exact comparisons and retains visit-only recovery drafts with explicit TXT/JSON downloads and guarded editor links. Learning Data Controls at `/roadmaps/data` downloads owned history as JSON, graded answers as CSV, or bookmarks as compact JSON. Import applies only explicitly reviewed bookmark additions using current server revisions; uploaded grades and time never establish learning credit. Full JSON downloads include readable personal lesson notes from the current browser, while notes offer truthful save status, reviewed replacement and text-download recovery when storage fails.

The Exploration Directory at `/roadmaps/explore` searches all fourteen lab pages and their connected curriculum topics with native URL filters. All 180 public worked examples offer a prompt-first view, individual reasoning steps, an explicit result, full-solution access and a retry reset. These teaching controls make no learning-credit writes. Optional durable lesson notes use explicit profile review, save and copy actions alongside existing browser notes, with ownership/revision checks and exact text preservation. Full learning-data JSON includes both the owned profile notes and readable notes from the current browser.

Challenge code is executed by the public [Judge0 CE](https://ce.judge0.com/) sandbox, so source code entered in the lab is sent to that third-party service. Do not paste secrets or proprietary code into the editor.

## Architecture

```text
frontend/                 Next.js App Router, React, strict TypeScript, Tailwind
  app/                    Pages, layouts, global styling
  components/games/       Isolated playable game modules and shared shell
    quant-drill.tsx       Shared lifecycle, scoring, explanations, and persistence for calculation drills
  components/challenges/  Searchable catalog and three-language coding workbench
  components/roadmaps/    Lesson workspace, mastery gates, review, and resilient progress sync
  lib/games.ts            Central frontend game registry
  tests/                  Vitest game-utility tests
backend/                  FastAPI, Pydantic, SQLAlchemy, Alembic
  app/api/                REST session, action, completion, stats APIs
  app/challenges/         Challenge catalog and Judge0 execution harnesses
  app/roadmaps/           Canonical topic allowlist used by progress APIs
  app/games/              Shared engine protocol and isolated game engines
    market_order_flow.py  Counterparty policy kept separate from simulation
    market_scoring.py     Risk-adjusted market score and analysis metrics
  app/db/                 Models, sessions, catalog/demo seeding
  app/services/           Attempt and aggregate-statistics services
  tests/                  pytest engine and API tests
```

The browser handles latency-sensitive drills whose answers contain no privileged state. Market Making and Liar's Dice are authoritative on the backend: fair values and opponent dice are filtered from public session state. Engines accept explicit seeds for reproducible tests and bug reports.

Attempts persist score, difficulty, duration, win/loss, timestamp, and flexible game-specific metrics. `UserGameStats` maintains personal bests, rolling averages, attempt counts, and training time. `RoadmapTopicProgress` persists lesson state, best quiz score, attempts, study time, and completion timestamps; a versioned browser cache queues updates while the API is unavailable and reconciles them when connectivity returns. The initial identity is a durable local guest designed to be replaceable by Clerk or Auth.js without changing game or lesson records.

## Quick start with Docker

Requirements: Docker with Compose.

```bash
cp .env.example .env
docker compose up --build
```

Open `http://localhost:3000`. The API and interactive OpenAPI docs are at `http://localhost:8000` and `http://localhost:8000/docs`.

The Compose stack contains only PostgreSQL, FastAPI, and Next.js—there is no Redis because the initial architecture does not need it.

## Native development

Requirements: Python 3.12+, Node.js 22+, pnpm, and PostgreSQL 17+.

```bash
# Terminal 1: database
docker compose up -d db

# Terminal 2: backend
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate
source .venv/bin/activate
pip install -e '.[dev]'
alembic upgrade head
python -m app.db.seed --demo   # optional representative history
uvicorn app.main:app --reload

# Terminal 3: frontend
cd frontend
pnpm install
pnpm dev
```

Copy `.env.example` to `.env`. `DATABASE_URL` selects PostgreSQL, `CORS_ORIGINS` controls browser origins, `DEMO_USER_NAME` names the local profile, and `NEXT_PUBLIC_API_URL` points the browser to FastAPI. The backend defaults to SQLite only as a frictionless fallback; production/local Compose uses PostgreSQL.

## APIs

- `GET /api/games`
- `POST /api/games/{slug}/sessions`
- `POST /api/games/{slug}/sessions/{id}/actions`
- `POST /api/games/{slug}/sessions/{id}/complete`
- `GET /api/attempts/recent`
- `GET /api/stats`
- `GET /api/stats/{slug}`
- `POST /api/challenges/{slug}/run`
- `GET /api/roadmaps/progress`
- `PATCH /api/roadmaps/{roadmap_slug}/topics/{topic_slug}`
- `GET /api/roadmaps/curriculum`
- `GET /api/roadmaps/{roadmap_slug}/lessons/{topic_slug}`
- `GET /api/roadmaps/{roadmap_slug}/exam-readiness`
- `GET /api/roadmaps/assessment-sessions`
- `GET /api/roadmaps/study-preferences`
- `PUT /api/roadmaps/study-preferences`
- `GET /api/roadmaps/study-plan`
- `POST /api/roadmaps/{roadmap_slug}/assessments`
- `POST /api/roadmaps/assessments/{session_id}/submit`
- `GET /api/roadmaps/assessments/{session_id}`
- `PUT /api/roadmaps/assessments/{session_id}/draft`
- `POST /api/roadmaps/assessments/{session_id}/questions/{question_id}/hints`
- `GET /api/roadmaps/mistakes`
- `GET /api/roadmaps/review-plan`
- `GET /api/roadmaps/learning-stats`
- `GET /api/roadmaps/notebook`
- `GET /api/roadmaps/notebook/{roadmap_slug}/{question_id}`
- `PUT /api/roadmaps/notebook/{roadmap_slug}/{question_id}/note`
- `GET /api/roadmaps/concept-performance`
- `GET /api/roadmaps/bookmarks`
- `PUT /api/roadmaps/bookmarks/{roadmap_slug}/{topic_slug}`
- `GET /api/roadmaps/profile`
- `GET /api/roadmaps/profile-notes`
- `GET /api/roadmaps/profile-notes/{roadmap_slug}/{topic_slug}`
- `PUT /api/roadmaps/profile-notes/{roadmap_slug}/{topic_slug}`
- `GET /api/roadmaps/data/export`
- `GET /api/roadmaps/data/answers.csv`

Authored lesson answer keys live only in `backend/app/roadmaps/curriculum/` and `backend/app/roadmaps/stages/`. Public lesson/session responses exclude correct answers and worked assessment solutions until submission. Proof tasks use structured step construction and counterexample selection; unrestricted prose proofs are not claimed to be automatically graded. Both lesson and exam questions are original BrainHub material. The first twenty-cycle improvement ledger is in `docs/ROADMAP_DELIVERY.md`; the additional twenty cycles are tracked in `docs/ROADMAP_DELIVERY_21_40.md`.

The next improvement round is tracked in `docs/ROADMAP_DELIVERY_41_60.md`, including per-cycle implementation, review, verification and remote evidence.

Released stages use canonical topic identities throughout teaching, practice, readiness, diagnostics and saved assignments. Exam and diagnostic links accept a human-numbered `?stage=2`; omitting it preserves stage one. Completing later-stage practice cannot unlock an earlier stage's exam. Released lessons remain browsable before earlier stages are complete, with preparation guidance; saved session history can filter actual stage-bound assignments without confusing roadmap-wide review or study. Personal review and short study sessions intentionally cover all authored stages in one subject and are labeled accordingly. Invalid new publication data prevents fresh assignments while frozen answers, grading and historical feedback remain recoverable.

In-progress assessments support partial answer drafts. Browser recovery is scoped to the subject, lesson, and assessment mode; server drafts use increasing revisions so late network responses cannot overwrite newer work. Draft saves do not create graded attempts or lesson completion. New sessions freeze their assigned questions, choice order, hints, and private grading definitions, preserving an assessment through curriculum updates. The optional UUID `request_id` on a start request recovers the same session on retry (HTTP 200; a fresh allocation returns 201). Reusing it for another assessment scope returns 409. Submitted results remain recoverable, including archived legacy questions, while expired frozen sessions retain read-only questions and answers. Server responses include the session state and remaining time; the browser uses a monotonic countdown after confirmation and does not restart a cached deadline after a reload.

Practice and review reveal hints one at a time through the API and record assistance independently of answer drafts. Results distinguish the total practice score from the independent score: correct answers with no revealed hints divided by the full question count. Both use the 75% passing threshold. Older attempts remain explicitly untracked and never become evidence of independent performance. Exams and diagnostics have no hints. Repeated hint requests are idempotent; a shared revision guard prevents a hint/submission race from creating a false independent score.

Fresh stage exams require at least 75% independently correct answers in each of the six current lesson practice sets. Readiness is recomputed from completed, owned sets and their saved answers rather than client progress or summary flags. One qualifying set is required per lesson; answers from separate failed sets cannot be combined. Frozen evidence must match the current mathematics, including answers, hints, precision, and proof dependencies; editorial solution changes preserve it. Compatible legacy work is checked against its saved feedback. The exam page shows the same prerequisite evidence enforced by the API and an answer-free coverage blueprint. Earlier results and existing exam sessions remain accessible while new starts follow the current prerequisites.

The daily review plan derives from graded answer history. Mistakes, assisted answers, and older untracked answers are due immediately. Independent correct recall starts at one day and advances through 3, 7, 14, 30, 60, and 90 days when completed on time. Early correct practice preserves the current interval and due date. The review page, review sessions, and due-concept statistics use the same scheduler. Sets contain at most eight due questions per subject; activity totals use UTC days. Viewing lessons, opening sessions, and saving drafts do not advance review schedules.

The mistake notebook retains previous errors and assisted or untracked answers after correction. Historical feedback comes from the learner's own completed assessment snapshots, including archived questions; current answer keys are never substituted. Reflection notes are profile-owned, bounded to 4,000 characters, and protected by revision comparisons. A conflict preserves the local draft until the learner chooses how to resolve it. Notebook pagination is bound to a fixed history snapshot and filters. Concept performance separates independent, assisted, and untracked accuracy and includes 14 UTC days of activity; empty groups have no accuracy value.

The learning dashboard at `/roadmaps/learning` brings due review, saved active sessions, independent performance, and stage-aware next steps across all five subjects together. Concepts below 75% independent accuracy are distinguished from concepts with no independent evidence. Each data source has its own loading, failure, and retry state. The history page at `/roadmaps/sessions` filters profile-owned assessments by subject, mode, and current lifecycle state, with bounded pagination ordered by start time. Opening `/roadmaps/sessions/{id}` retrieves that exact saved attempt without allocating another one. Newer local text merges only for the selected session, preserving unrelated drafts. Archived results and closed answers remain readable; recovery does not depend on fresh-exam eligibility. History returns summaries without questions, answers, hints, or private snapshots, and both history and recovery responses disable caching.

Each subject offers a foundation diagnostic at `/roadmaps/{subject}/diagnostic`. Its twelve questions include one foundation and one core practice question from each of the six authored lessons; reserved exam questions are excluded. Diagnostics provide no hints and return six topic samples with study guidance after grading. The `diagnostic` mode reuses frozen assignments, retry IDs, drafts, expiry, and saved-session history. Its `score` and compatibility `passed` field describe the sample only: `progress` remains null, and diagnostics cannot complete lessons or unlock exams. Graded answers still feed question-level review, the mistake notebook, and concept performance. Saved feedback remains immutable while recovery removes study links whose original mathematics has since changed or been archived.

The personal study planner at `/roadmaps/study` supports daily goals of 5–120 minutes, session budgets of 5–60 minutes, and an optional preferred subject. Preferences use revision comparisons and explicit conflict resolution that preserves unsaved edits. Previews select practice questions from current, compatible due recall, weak lessons, and unseen foundation material; reserved exam items are excluded. A short `study` set stays within one subject and freezes its budget, selection reasons, and estimates when started. Hints are tracked, while full lesson practice remains required for mastery and exam eligibility. Preview or preference changes keep the active assignment and its answers mounted.

Optional version-1 `time_recording` data supplies explicit UTC visible-page intervals on drafts and submission. The browser uses a server-anchored monotonic clock, pauses for hidden/unloaded pages, and starts a new segment after confirmed recovery without counting the intervening gap. The API clips records to the assessment lifetime and two-hour cap, merges overlapping intervals, and finalizes time once alongside grading. Daily UTC goals union intervals across completed sessions, so overlapping tabs cannot multiply credit. Missing legacy recordings remain unknown. If the 256-interval limit is reached, only real retained intervals count and the record is marked partial. This is recorded visible time, not a claim about attention or verified focus; page visits and drafts do not earn goal credit.

All 89 structured proof problems have private prerequisite graphs and per-step justifications. The proof composer supports selecting, removing, and reordering numbered steps with native keyboard-accessible buttons, while preserving partial work and existing raw-order drafts. A complete proof earns credit whenever its order satisfies every logical prerequisite. After submission, feedback identifies violated dependencies and displays one valid proof; it does not award partial mastery or claim that a reference sequence is the only possible mathematical argument.

Mathematical input supports `+ - * /`, right-associative `^`/`**`, parentheses, `sqrt(...)`, `pi`/`π`, and `e`. Vectors may use `1/2, sqrt(2)` or bracketed/quoted entries; matrices may use `1,2;3,4` or nested rows. Live previews interpret notation and never determine correctness. They warn when floating-point precision cannot represent an expression reliably; the original answer is preserved for server evaluation. Integer-valued questions require exact integer or rational outcomes: `sqrt(4)` works, while an approximate irrational path such as `sqrt(2)^2` requests an exact form such as `2`. Scalar length, tokens, nesting, operation count, exponent size, numeric magnitude, and exact-rational work are bounded. `fixtures/math-input.json` defines the shared preview/server conformance corpus, including deliberate preview-precision limitations.

Successfully loaded authored lessons are cached on the device. If the API later becomes unavailable, the saved explanation and existing draft remain accessible; creating sessions and grading still require a connection.

## Quality commands

```bash
cd backend
ruff check .
ruff format --check .
mypy app
pytest

cd ../frontend
pnpm lint
pnpm format:check
pnpm typecheck
pnpm test
pnpm build

# From repository root
docker compose config --quiet
python tools/generate_challenges.py
python tools/generate_extended_trivia.py
python tools/generate_roadmap_topic_catalog.py
python tools/verify_challenge_sources.py
python tools/verify_challenge_runner.py
node tools/verify_math_curriculum.mjs
node --test tools/tests/original-math-answers.test.mjs
node --test tools/tests/released-stages.test.mjs
```

GitHub Actions runs lint, formatting, type checks, backend/frontend tests, migrations, catalog drift and mathematics verification on pushes and pull requests. A guarded disposable database matrix exercises actual PostgreSQL 16 and 17 ownership races and read-only exports. Production frontend container builds and page/static-asset smoke checks verify standalone packaging. The challenge/trivia generation and execution commands above are additional maintenance checks.

The mathematics verifier independently recomputes all 179 foundation numeric/vector/matrix answers and all 171 new second-stage numerical answers, with exact prompt bindings and mutation tests. Proofs, choice reasoning and exposition require editorial review; their delivery evidence is recorded in the delivery ledgers and the subject-specific stage-two review documents. Public questions use explicit allowed-field projections for both fresh and historical assignments. Completed feedback remains available after grading.

## Liar's Dice rules and AI

Four players start with five private six-sided dice. A bid is a quantity and face, and raises are lexicographic: increase quantity, or keep quantity and increase face. A challenge reveals all dice. Ones count as wild for faces two through six; bids on ones count only literal ones. If the bid has enough matches the challenger loses a die, otherwise the bidder does. The loser opens the next round; the last player holding dice wins.

Bots compute the exact binomial probability that a bid is true, conditioning on their private dice and the number of unknown dice. Personality-specific challenge thresholds create conservative, balanced, and aggressive styles without replacing rational play. Legal candidate raises are scored by probability and exposure, so obvious impossible bids are avoided. Post-round analysis reports the information-set probability and whether the challenge was statistically justified.

## Adding a game

The dashboard and static routes discover games through registries rather than duplicated navigation lists.

1. Add metadata to `frontend/lib/games.ts` and `backend/app/games/registry.py`.
2. For local drills, create a focused component in `frontend/components/games/` and register it in `frontend/app/games/[slug]/page.tsx`.
3. For authoritative state, implement `GameEngine.create_session`, `apply_action`, and `public_state`, then add the engine class to `ENGINES` in `backend/app/api/routes.py`.
4. Record an attempt through the generic completion endpoint and add engine plus UI utility tests.

A minimal backend engine looks like:

```python
class CalibrationEngine(GameEngine):
    def create_session(self, difficulty):
        return {"target": self.rng.randrange(100), "score": 0}

    def apply_action(self, state, action):
        state["score"] = max(0, 100 - abs(action["guess"] - state["target"]))
        return state

    def public_state(self, state):
        return {key: value for key, value in state.items() if key != "target"}
```

No dashboard rewrite or global-navigation edit is required.

## Roadmap

- Optional account authentication and cloud profile synchronization
- Shared seeded replay links and interview playlists
- Expanded per-category rating calibration as attempt volume grows
- Multi-asset portfolio construction and path-dependent options exercises
- Accessibility testing with additional assistive-technology combinations

The current rating is intentionally transparent: an 800-point baseline plus capped contributions from average scores and training volume. It can evolve without changing persisted attempts.

Vector and matrix answers offer an optional structured grid with learner-selected dimensions. Apply preserves original scalar expressions in the raw draft; unapplied grid cells remain local, and grading still uses the explicit raw answer.
