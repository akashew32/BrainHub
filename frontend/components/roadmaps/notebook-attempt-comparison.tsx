"use client";

import { useId, useState } from "react";
import { MathText } from "@/components/roadmaps/math-text";
import type { NotebookAttempt, ProofDetails } from "@/lib/curriculum";
import {
  attemptComparisonScope,
  compareLoadedAttempts,
  displaySavedAnswer,
  formatAttemptDate,
  loadedComparisonAttempts,
  savedAssistance,
} from "@/lib/notebook-attempt-comparison";

type ComparisonProps = {
  roadmapSlug: string;
  questionId: string;
  attempts: readonly NotebookAttempt[];
  hasOlder?: boolean;
  historyAnchorId?: string;
};

function SavedAnswer({ value, label }: { value: unknown; label: string }) {
  const saved = displaySavedAnswer(value);
  return (
    <div className="mt-5 min-w-0">
      <h5 className="text-sm font-semibold text-[#d1e0ef]">{label}</h5>
      <p className="mt-1 text-xs leading-6 text-[#9fb5cc]">{saved.description}</p>
      <pre className="mt-2 min-h-11 max-h-64 overflow-auto whitespace-pre-wrap break-all rounded-lg border border-[#2e4056] bg-[#08111d] p-3 text-sm leading-7 text-[#d6e6f6]">
        <code>{saved.text}</code>
      </pre>
    </div>
  );
}

function SavedProof({ proof, attemptId }: { proof: ProofDetails; attemptId: number }) {
  return (
    <details className="mt-5 rounded-lg border border-[#34485f] p-4">
      <summary className="min-h-11 cursor-pointer text-sm font-semibold leading-7">
        Saved proof feedback for attempt #{attemptId}
      </summary>
      <p className="mt-3 text-sm leading-7 text-[#b6c9de]">
        Recorded correct prefix: {proof.correct_prefix_length} of {proof.total_steps} steps. First divergence:{" "}
        {proof.first_divergence === null ? "none recorded" : `position ${proof.first_divergence}`}.
      </p>
      {(
        [
          ["Your saved step order", proof.submitted_steps],
          ["One saved valid continuation", proof.expected_steps],
        ] as const
      ).map(([label, steps]) => (
        <section className="mt-4 min-w-0" key={label}>
          <h6 className="text-sm font-semibold">{label}</h6>
          <ol className="mt-2 list-decimal space-y-3 pl-5 text-sm leading-7 text-[#bcd0e5]">
            {steps.map((step, index) => (
              <li key={`${index}-${step.step}`}>
                <p>
                  Step {step.step}: <MathText>{step.text}</MathText>
                </p>
                {step.justification ? (
                  <p className="mt-1">
                    <MathText>{step.justification}</MathText>
                  </p>
                ) : null}
              </li>
            ))}
          </ol>
        </section>
      ))}
      {proof.violated_dependencies?.length ? (
        <div className="mt-4 text-sm leading-7 text-[#bcd0e5]">
          <p className="font-semibold">Saved prerequisite feedback</p>
          <ul className="mt-2 list-disc pl-5">
            {proof.violated_dependencies.map((edge, index) => (
              <li key={index}>
                Step {edge.step} required step {edge.requires} first.
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <p className="mt-4 whitespace-pre-wrap text-sm leading-8 text-[#bdcadd]">
        <MathText>{proof.explanation}</MathText>
      </p>
    </details>
  );
}

function ComparisonSnapshot({ attempt, position }: { attempt: NotebookAttempt; position: "A" | "B" }) {
  return (
    <article
      className="min-w-0 rounded-xl border border-[#34485f] bg-[#0b1523] p-4 sm:p-5"
      aria-label={`Snapshot ${position}, attempt ${attempt.attempt_id}`}
    >
      <h4 className="text-xl font-semibold">
        Snapshot {position} · Attempt #{attempt.attempt_id}
      </h4>
      <dl className="mt-4 space-y-2 text-sm leading-7">
        <div>
          <dt className="inline text-[#96aec9]">Saved date: </dt>
          <dd className="inline">
            <time dateTime={attempt.created_at} title={`Saved timestamp: ${attempt.created_at}`}>
              {formatAttemptDate(attempt.created_at)}
            </time>
          </dd>
        </div>
        <div>
          <dt className="inline text-[#96aec9]">Saved concept: </dt>
          <dd className="inline">{attempt.concept}</dd>
        </div>
        <div>
          <dt className="inline text-[#96aec9]">Saved outcome: </dt>
          <dd className="inline">{attempt.correct ? "Correct" : "Incorrect"}</dd>
        </div>
        <div>
          <dt className="inline text-[#96aec9]">Mode: </dt>
          <dd className="inline">{attempt.mode}</dd>
        </div>
        <div>
          <dt className="inline text-[#96aec9]">Assistance: </dt>
          <dd className="inline">{savedAssistance(attempt)}</dd>
        </div>
      </dl>
      <h5 className="mt-5 text-sm font-semibold text-[#d1e0ef]">Frozen prompt</h5>
      <p className="mt-2 max-w-full overflow-x-auto whitespace-pre-wrap leading-8 text-[#c2d5ea]">
        <MathText>{attempt.prompt}</MathText>
      </p>
      <SavedAnswer label="Your raw answer" value={attempt.submitted_answer} />
      <SavedAnswer label="Expected answer saved in this attempt" value={attempt.expected_answer} />
      <h5 className="mt-5 text-sm font-semibold text-[#d1e0ef]">Saved explanation</h5>
      <p className="mt-2 max-w-full overflow-x-auto whitespace-pre-wrap leading-8 text-[#bdcadd]">
        <MathText>{attempt.solution}</MathText>
      </p>
      {attempt.proof_details ? (
        <SavedProof proof={attempt.proof_details} attemptId={attempt.attempt_id} />
      ) : null}
    </article>
  );
}

export function NotebookAttemptComparison(props: ComparisonProps) {
  return <ComparisonPicker key={attemptComparisonScope(props.roadmapSlug, props.questionId)} {...props} />;
}

function ComparisonPicker({ attempts, hasOlder = false, historyAnchorId }: ComparisonProps) {
  const uid = useId();
  const [firstId, setFirstId] = useState("");
  const [secondId, setSecondId] = useState("");
  const loaded = loadedComparisonAttempts(attempts);
  const comparison = compareLoadedAttempts(attempts, firstId, secondId);
  const ready = comparison.state === "ready";
  const selectedMissing = (id: string) =>
    Boolean(id) && !loaded.some((attempt) => String(attempt.attempt_id) === id);
  const announcement = ready
    ? `Comparing saved attempts ${comparison.first.attempt_id} and ${comparison.second.attempt_id}. ${comparison.promptChanged ? "Their saved prompts differ." : "Their saved prompts match."} ${comparison.expectedAnswer === "different" ? "Their saved expected answers differ." : comparison.expectedAnswer === "unavailable" ? "A saved expected answer is unavailable." : "Their saved expected answers match."}`
    : comparison.state === "unavailable"
      ? "A selected snapshot is no longer available in the loaded history. Choose a loaded snapshot; no replacement was selected automatically."
      : comparison.state === "same"
        ? "Choose two different saved attempts."
        : "Choose two loaded attempts to compare.";
  return (
    <section
      className="min-w-0 rounded-xl border border-[#354a63] p-4 sm:p-6"
      aria-labelledby={`${uid}-heading`}
    >
      <h3 className="text-xl font-semibold" id={`${uid}-heading`}>
        Compare your completed attempts
      </h3>
      <p id={`${uid}-help`} className="mt-3 text-sm leading-7 text-[#a8bdd5]">
        Choose two loaded attempts for this question. Each column keeps its own frozen prompt, raw answer and
        saved feedback. Columns follow your selections, with dates in UTC; they are not automatically sorted
        or replaced when older history loads.
      </p>
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        {(
          [
            ["A", firstId, secondId, setFirstId],
            ["B", secondId, firstId, setSecondId],
          ] as const
        ).map(([position, value, other, setValue]) => (
          <label key={position} className="min-w-0 text-sm text-[#c0d3e8]">
            Snapshot {position}
            <select
              className="input mt-2 block min-h-11 w-full"
              value={value}
              aria-describedby={`${uid}-help`}
              onChange={(event) => {
                const next = event.target.value;
                if (next === "" || loaded.some((attempt) => String(attempt.attempt_id) === next))
                  setValue(next);
              }}
            >
              <option value="">Choose a saved attempt</option>
              {selectedMissing(value) ? (
                <option value={value} disabled>
                  Selected attempt #{value} is not loaded
                </option>
              ) : null}
              {loaded.map((attempt) => (
                <option
                  key={attempt.attempt_id}
                  value={attempt.attempt_id}
                  disabled={String(attempt.attempt_id) === other}
                >
                  #{attempt.attempt_id} · {formatAttemptDate(attempt.created_at)} ·{" "}
                  {attempt.correct ? "Correct" : "Incorrect"} · {attempt.assistance}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap gap-3">
        <button
          type="button"
          className="btn min-h-11"
          disabled={!ready}
          onClick={() => {
            setFirstId(secondId);
            setSecondId(firstId);
          }}
        >
          Swap snapshots
        </button>
        <button
          type="button"
          className="btn min-h-11"
          disabled={!firstId && !secondId}
          onClick={() => {
            setFirstId("");
            setSecondId("");
          }}
        >
          Clear comparison
        </button>
        {hasOlder && historyAnchorId ? (
          <a className="btn inline-flex min-h-11 items-center" href={`#${historyAnchorId}`}>
            Find older attempts below
          </a>
        ) : null}
      </div>
      {loaded.length < 2 ? (
        <p className="mt-4 text-sm leading-7 text-[#aec2d9]">
          {loaded.length} distinct {loaded.length === 1 ? "snapshot is" : "snapshots are"} loaded. Two saved
          attempts are required.
          {hasOlder
            ? " Load older attempts from the history below to make more snapshots available."
            : " No additional loaded attempt is assumed."}
        </p>
      ) : null}
      {loaded.length !== attempts.length ? (
        <p className="mt-4 text-sm leading-7 text-[#f2c5ac]">
          Some snapshots cannot be selected uniquely. Their individual feedback remains in the history.
        </p>
      ) : null}
      <p
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className="mt-4 text-sm leading-7 text-[#bdd2e9]"
      >
        {announcement}
      </p>
      {ready ? (
        <>
          <div className="mt-5 rounded-lg border border-[#38516d] bg-[#101e30] p-4 text-sm leading-7 text-[#c1d5ea]">
            <ul className="list-disc space-y-2 pl-5">
              <li>
                {comparison.promptChanged
                  ? "Saved prompts differ. Wording, formatting or conditions may have changed; read each snapshot separately."
                  : "Saved prompts match exactly."}
              </li>
              <li>
                {comparison.expectedAnswer === "different"
                  ? "Saved expected answers differ in value or representation. Mathematical equivalence is not inferred."
                  : comparison.expectedAnswer === "unavailable"
                    ? "A saved expected answer is unavailable, so no answer-key match is inferred."
                    : "Saved expected answer values match. Object key order is ignored; text and numeric answers remain distinct saved types."}
              </li>
              {comparison.solutionChanged ? <li>The saved feedback explanations differ.</li> : null}
              {comparison.conceptChanged ? <li>The saved concept labels differ.</li> : null}
              {comparison.proofFeedbackChanged ? (
                <li>The saved proof feedback differs; inspect each recorded order and justification.</li>
              ) : null}
            </ul>
            <p className="mt-3">
              {comparison.bothIndependent
                ? "Both attempts record independent work. Different outcomes alone do not establish mastery or improvement."
                : "Hint-assisted or untracked work is not treated as evidence of improvement over independent work. No improvement is inferred from these outcomes."}{" "}
              This comparison does not regrade answers, save changes, award credit or alter exam readiness.
            </p>
          </div>
          <div className="mt-5 grid items-start gap-4 lg:grid-cols-2">
            <ComparisonSnapshot attempt={comparison.first} position="A" />
            <ComparisonSnapshot attempt={comparison.second} position="B" />
          </div>
          <p className="mt-4 text-xs leading-7 text-[#96aec9]">
            These are the selected completed attempts&apos; saved snapshots, including feedback for withdrawn
            questions. Current lesson practice, when available, opens current material separately.
          </p>
        </>
      ) : null}
    </section>
  );
}
