"use client";

import { useId, useState } from "react";
import Link from "next/link";
import {
  MAX_PROBABILITY_ATOMS,
  PROBABILITY_PRESETS,
  evaluateFiniteProbability,
  parseAtomWeight,
  parseProbabilityPrediction,
  probabilityPreset,
  type ExactProbabilityValue,
  type FiniteProbabilityResult,
  type ProbabilityAtom,
} from "@/lib/probability-lab";

const INPUT =
  "min-h-11 w-full min-w-0 rounded-lg border border-[#3b526d] bg-[#091421] px-3 py-2 text-base text-white outline-offset-4 focus:outline-2 focus:outline-[#8ccfff]";
const COLORS = ["#76c7ff", "#b89aff", "#73dfba", "#b5c0cf"];
type Revealed = Extract<FiniteProbabilityResult, { ok: true }>;
function weightProblem(source: string) {
  try {
    parseAtomWeight(source);
    return null;
  } catch (problem) {
    return problem instanceof Error ? problem.message : "Enter a valid weight.";
  }
}
function preview(value: ExactProbabilityValue) {
  return `${Number((value.approximate * 100).toPrecision(6))}%`;
}
function ProbabilityValue({ value }: { value: ExactProbabilityValue }) {
  return (
    <span className="break-words [overflow-wrap:anywhere]">
      <strong>{value.exact}</strong>
      <span className="ml-2 text-xs text-[#9eb4cd]">≈ {preview(value)}</span>
    </span>
  );
}

export function ProbabilityLab({ initialPresetId = "independent" }: { initialPresetId?: string }) {
  const [atoms, setAtoms] = useState(() => probabilityPreset(initialPresetId).atoms);
  const [presetId, setPresetId] = useState(() => probabilityPreset(initialPresetId).id);
  const [nextId, setNextId] = useState(1);
  const [prediction, setPrediction] = useState("");
  const [reflection, setReflection] = useState("");
  const [revealed, setRevealed] = useState<Revealed | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const id = useId();
  const result = evaluateFiniteProbability(atoms);
  const preset = PROBABILITY_PRESETS.find((item) => item.id === presetId);
  let predictionValue: ExactProbabilityValue | null = null;
  let predictionError: string | null = null;
  if (prediction.trim()) {
    try {
      predictionValue = parseProbabilityPrediction(prediction);
      if (result.ok && !result.aGivenB.defined)
        predictionError =
          "P(A | B) is undefined because P(B) = 0. Clear the numerical prediction to explore why.";
    } catch (problem) {
      predictionError = problem instanceof Error ? problem.message : "Use a probability between 0 and 1.";
    }
  }
  const invalid = !result.ok || Boolean(predictionError);
  function invalidate() {
    setRevealed(null);
    setFeedback(null);
    setAnnouncement("");
  }
  function editAtom(atomId: string, update: Partial<ProbabilityAtom>) {
    setAtoms((current) => current.map((atom) => (atom.id === atomId ? { ...atom, ...update } : atom)));
    setPresetId("custom");
    invalidate();
  }
  function choosePreset(value: string) {
    if (value === "custom") {
      setPresetId(value);
      invalidate();
      return;
    }
    const chosen = probabilityPreset(value);
    setAtoms(chosen.atoms);
    setPresetId(chosen.id);
    setPrediction("");
    invalidate();
  }
  function reveal() {
    if (!result.ok || invalid) return;
    const comparison =
      predictionValue && result.aGivenB.defined
        ? predictionValue.exact === result.aGivenB.value.exact
          ? "Your prediction matches the exact conditional probability."
          : "Your prediction differs from the exact conditional probability. Compare the overlap with the weight retained in B."
        : null;
    setRevealed(result);
    setFeedback(comparison);
    setAnnouncement(
      `P(A given B): ${result.aGivenB.defined ? result.aGivenB.value.exact : "undefined because P(B) is zero"}. Events are ${result.independent ? "independent" : "dependent"}. ${comparison ?? "The explanation is available."}`,
    );
  }

  return (
    <div className="min-w-0 space-y-6">
      <section className="panel min-w-0 p-5 sm:p-8" aria-labelledby={`${id}-controls`}>
        <h2 id={`${id}-controls`} className="text-2xl font-semibold">
          Build a finite probability space
        </h2>
        <p className="mt-3 text-sm leading-7 text-[#acc1d9]">
          Each outcome is a distinct atom. Assign nonnegative relative weights and choose its event
          memberships. We normalize the weights; they do not need to sum to one. This local exploration does
          not record mastery, save notes, or write assessment time.
        </p>
        <label className="mt-5 block text-sm text-[#c7d8ec]" htmlFor={`${id}-preset`}>
          Experiment preset
        </label>
        <select
          id={`${id}-preset`}
          value={presetId}
          className={`${INPUT} mt-2`}
          onChange={(event) => choosePreset(event.target.value)}
        >
          <option value="custom">Custom outcomes</option>
          {PROBABILITY_PRESETS.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
        </select>
        <p className="mt-3 text-sm leading-7 text-[#a3b9d1]">
          {preset?.description ?? "Your custom outcomes stay editable during this visit."}
        </p>
        <p className="mt-2 text-sm leading-7 text-[#c0d3e9]">
          {preset ? `${preset.aLabel}. ${preset.bLabel}.` : "A and B are the events selected below."}
        </p>
        <p id={`${id}-weights-help`} className="mt-3 text-xs leading-6 text-[#9db4cd]">
          Weights: 0 to 1,000,000, using decimals with at most six decimal places or integer fractions such as
          1/3. Fraction parts may have up to nine digits. Zero-weight outcomes are allowed; at least one
          outcome must have positive weight.
        </p>
        <div className="mt-5 space-y-3" role="group" aria-label="Weighted outcomes">
          {atoms.map((atom, index) => {
            const problem = weightProblem(atom.weight);
            const nameProblem = !atom.label.trim()
              ? "Enter a name for this outcome."
              : atoms.some((other) => other.id !== atom.id && other.label.trim() === atom.label.trim())
                ? "Choose a name that differs from the other outcomes."
                : null;
            const fieldId = `${id}-atom-${atom.id}`;
            return (
              <fieldset key={atom.id} className="min-w-0 rounded-xl border border-[#2d425b] p-4">
                <legend className="px-2 text-sm text-[#c7d8ec]">Outcome {index + 1}</legend>
                <div className="grid min-w-0 gap-4 sm:grid-cols-2">
                  <div className="min-w-0">
                    <label className="text-sm" htmlFor={`${fieldId}-label`}>
                      Outcome name
                    </label>
                    <input
                      id={`${fieldId}-label`}
                      className={`${INPUT} mt-2`}
                      value={atom.label}
                      maxLength={60}
                      aria-invalid={Boolean(nameProblem)}
                      aria-describedby={nameProblem ? `${fieldId}-name-error` : undefined}
                      onChange={(event) => editAtom(atom.id, { label: event.target.value })}
                      autoComplete="off"
                    />
                    {nameProblem ? (
                      <p id={`${fieldId}-name-error`} className="mt-2 text-xs leading-6 text-[#ffc3ae]">
                        {nameProblem}
                      </p>
                    ) : null}
                  </div>
                  <div className="min-w-0">
                    <label className="text-sm" htmlFor={`${fieldId}-weight`}>
                      Weight for {atom.label || `outcome ${index + 1}`}
                    </label>
                    <input
                      id={`${fieldId}-weight`}
                      className={`${INPUT} mt-2`}
                      type="text"
                      inputMode="text"
                      value={atom.weight}
                      maxLength={32}
                      aria-invalid={Boolean(problem)}
                      aria-describedby={`${id}-weights-help${problem ? ` ${fieldId}-error` : ""}`}
                      onChange={(event) => editAtom(atom.id, { weight: event.target.value })}
                      autoComplete="off"
                      spellCheck={false}
                    />
                    {problem ? (
                      <p id={`${fieldId}-error`} className="mt-2 text-xs leading-6 text-[#ffc3ae]">
                        {problem}
                      </p>
                    ) : null}
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2">
                  <label className="inline-flex min-h-11 items-center gap-3 text-sm">
                    <input
                      type="checkbox"
                      className="h-5 w-5 shrink-0"
                      checked={atom.inA}
                      onChange={(event) => editAtom(atom.id, { inA: event.target.checked })}
                      aria-label={`${atom.label || `Outcome ${index + 1}`} belongs to A`}
                    />
                    Belongs to A
                  </label>
                  <label className="inline-flex min-h-11 items-center gap-3 text-sm">
                    <input
                      type="checkbox"
                      className="h-5 w-5 shrink-0"
                      checked={atom.inB}
                      onChange={(event) => editAtom(atom.id, { inB: event.target.checked })}
                      aria-label={`${atom.label || `Outcome ${index + 1}`} belongs to B`}
                    />
                    Belongs to B
                  </label>
                  <button
                    type="button"
                    className="btn min-h-11 sm:ml-auto"
                    disabled={atoms.length === 1}
                    aria-label={`Remove ${atom.label || `outcome ${index + 1}`}`}
                    onClick={() => {
                      setAtoms((current) => current.filter((item) => item.id !== atom.id));
                      setPresetId("custom");
                      invalidate();
                    }}
                  >
                    Remove outcome
                  </button>
                </div>
              </fieldset>
            );
          })}
        </div>
        <button
          type="button"
          className="btn mt-4 min-h-11"
          disabled={atoms.length >= MAX_PROBABILITY_ATOMS}
          onClick={() => {
            setAtoms((current) => [
              ...current,
              {
                id: `custom-${nextId}`,
                label: `New outcome ${nextId}`,
                weight: "1",
                inA: false,
                inB: false,
              },
            ]);
            setNextId((current) => current + 1);
            setPresetId("custom");
            invalidate();
          }}
        >
          Add outcome ({atoms.length}/{MAX_PROBABILITY_ATOMS})
        </button>
        <div className="mt-6 rounded-xl border border-[#314a66] bg-[#0b1727] p-4 sm:p-5">
          <label htmlFor={`${id}-prediction`} className="block font-medium">
            Predict P(A | B) <span className="font-normal text-[#9fb5cf]">(optional)</span>
          </label>
          <p id={`${id}-prediction-help`} className="mt-2 text-sm leading-7 text-[#acc1da]">
            What fraction of B&apos;s retained weight also belongs to A? Enter an exact fraction or decimal
            between 0 and 1, or leave blank to explore without a numerical prediction.
          </p>
          <input
            id={`${id}-prediction`}
            type="text"
            className={`${INPUT} mt-3`}
            value={prediction}
            maxLength={32}
            aria-invalid={Boolean(predictionError)}
            aria-describedby={`${id}-prediction-help${predictionError ? ` ${id}-prediction-error` : ""}`}
            onChange={(event) => {
              setPrediction(event.target.value);
              invalidate();
            }}
            autoComplete="off"
            spellCheck={false}
          />
          {predictionError ? (
            <p id={`${id}-prediction-error`} className="mt-2 text-sm leading-7 text-[#ffc3ae]">
              {predictionError}
            </p>
          ) : null}
        </div>
        {!result.ok ? (
          <p className="mt-4 text-sm leading-7 text-[#ffc3ae]" role="alert">
            {result.error} Empty and partial input stays available to edit.
          </p>
        ) : null}
        <div className="mt-5 flex flex-wrap gap-3">
          <button type="button" className="btn btn-primary min-h-11" disabled={invalid} onClick={reveal}>
            Reveal probabilities
          </button>
          <button type="button" className="btn min-h-11" onClick={() => choosePreset(initialPresetId)}>
            Reset experiment
          </button>
          <Link
            className="btn inline-flex min-h-11 items-center"
            href="/roadmaps/probability/conditional-probability"
          >
            Read conditional probability
          </Link>
        </div>
      </section>
      <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {announcement}
      </p>
      {revealed ? (
        <section className="panel min-w-0 space-y-6 p-5 sm:p-8" aria-labelledby={`${id}-result`}>
          <h2 id={`${id}-result`} className="text-2xl font-semibold">
            Finite probability result
          </h2>
          <p className="text-sm leading-7 text-[#b6cbe2]">
            Total weight: <strong>{revealed.totalWeight.exact}</strong>. For any event E, P(E) is its weight
            divided by this total. The exact fractions determine all comparisons; percentages are rounded
            previews.
          </p>
          {feedback ? <p className="text-sm leading-7 text-[#c6d9ef]">{feedback}</p> : null}
          <dl className="grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {(
              [
                ["P(A)", revealed.a],
                ["P(B)", revealed.b],
                ["P(A ∩ B)", revealed.intersection],
                ["P(A ∪ B)", revealed.union],
                ["P(not A)", revealed.notA],
                ["P(not B)", revealed.notB],
              ] satisfies Array<[string, ExactProbabilityValue]>
            ).map(([label, value]) => (
              <div key={label} className="min-w-0 rounded-lg bg-[#0b1727] p-4">
                <dt className="text-sm text-[#adc5de]">{label}</dt>
                <dd className="mt-2">
                  <ProbabilityValue value={value} />
                </dd>
              </div>
            ))}
          </dl>
          <figure className="min-w-0 rounded-xl border border-[#314a66] p-4">
            <figcaption className="font-medium">Four disjoint regions partition the sample space</figcaption>
            <div
              className="mt-4 flex h-8 w-full overflow-hidden rounded-lg"
              role="img"
              aria-label={revealed.regions
                .map((region) => `${region.label}: ${region.probability.exact}`)
                .join("; ")}
            >
              {revealed.regions.map((region, index) => (
                <div
                  key={region.id}
                  style={{
                    width: `${region.probability.approximate * 100}%`,
                    backgroundColor: COLORS[index],
                  }}
                />
              ))}
            </div>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-sm leading-7">
                <caption className="sr-only">Exact probability by disjoint region</caption>
                <thead>
                  <tr>
                    <th scope="col" className="pr-4">
                      Region
                    </th>
                    <th scope="col" className="pr-4">
                      Weight
                    </th>
                    <th scope="col">Probability</th>
                  </tr>
                </thead>
                <tbody>
                  {revealed.regions.map((region, index) => (
                    <tr key={region.id}>
                      <th scope="row" className="pr-4 font-normal">
                        <span
                          aria-hidden="true"
                          className="mr-2 inline-block h-2 w-2 rounded-full"
                          style={{ backgroundColor: COLORS[index] }}
                        />
                        {region.label}
                      </th>
                      <td className="pr-4 [overflow-wrap:anywhere]">{region.weight.exact}</td>
                      <td className="[overflow-wrap:anywhere]">{region.probability.exact}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </figure>
          <section
            aria-labelledby={`${id}-conditioning`}
            className="min-w-0 rounded-xl border border-[#314a66] p-4 sm:p-5"
          >
            <h3 id={`${id}-conditioning`} className="text-xl font-semibold">
              Conditioning changes the denominator
            </h3>
            <p className="mt-3 text-sm leading-7 text-[#b6cbe2]">
              P(A | B) = P(A ∩ B) / P(B). Keep only the outcomes in B, then renormalize their weights. P(B |
              A) reverses the condition and generally has a different value.
            </p>
            <p className="mt-3 break-words leading-8 [overflow-wrap:anywhere]">
              P(A | B):{" "}
              {revealed.aGivenB.defined ? (
                <ProbabilityValue value={revealed.aGivenB.value} />
              ) : (
                <strong>Undefined</strong>
              )}
            </p>
            <p className="mt-2 break-words leading-8 [overflow-wrap:anywhere]">
              P(B | A):{" "}
              {revealed.bGivenA.defined ? (
                <ProbabilityValue value={revealed.bGivenA.value} />
              ) : (
                <strong>Undefined</strong>
              )}
            </p>
            {!revealed.aGivenB.defined ? (
              <p className="mt-3 text-sm leading-7 text-[#f3cd9c]">
                {revealed.aGivenB.reason} This is not a numerical probability of zero.
              </p>
            ) : null}
            {!revealed.bGivenA.defined ? (
              <p className="mt-3 text-sm leading-7 text-[#f3cd9c]">{revealed.bGivenA.reason}</p>
            ) : null}
            {revealed.aGivenB.defined ? (
              <ul
                className="mt-4 space-y-2 text-sm leading-7 text-[#b6cbe2]"
                aria-label="Distribution after conditioning on B"
              >
                {revealed.conditionedOnB.map((atom) => (
                  <li key={atom.id} className="[overflow-wrap:anywhere]">
                    {atom.label}: <strong>{atom.probability.exact}</strong> after conditioning
                    {atom.inA ? " · also in A" : " · outside A"}.
                  </li>
                ))}
              </ul>
            ) : null}
            {revealed.aGivenB.defined && revealed.bGivenA.defined ? (
              <p className="mt-4 break-words text-sm leading-7 text-[#acc1da] [overflow-wrap:anywhere]">
                Bayes&apos; rule uses the same overlap: P(A | B) = P(B | A) × P(A) / P(B) ={" "}
                {revealed.bGivenA.value.exact} × {revealed.a.exact} / {revealed.b.exact} ={" "}
                {revealed.aGivenB.value.exact}.
              </p>
            ) : null}
          </section>
          <section aria-labelledby={`${id}-independence`}>
            <h3 id={`${id}-independence`} className="text-xl font-semibold">
              {revealed.independent ? "A and B are independent" : "A and B are dependent"}
            </h3>
            <p className="mt-3 break-words text-sm leading-7 text-[#b6cbe2] [overflow-wrap:anywhere]">
              P(A ∩ B) = {revealed.intersection.exact}; P(A) × P(B) = {revealed.a.exact} × {revealed.b.exact}{" "}
              = {revealed.product.exact}.{" "}
              {revealed.independent ? "These exact values are equal." : "These exact values differ."}
            </p>
            <p className="mt-3 text-sm leading-7 text-[#acc1da]">
              Independence uses this product equality, including when an event has probability zero. Disjoint
              events of positive probability are dependent: their overlap is zero while the product is
              positive. This two-event experiment tests ordinary independence; it does not test conditional
              independence given a third event.
            </p>
          </section>
          <div>
            <label htmlFor={`${id}-reflection`} className="block font-medium">
              Explain the denominator change
            </label>
            <p id={`${id}-reflection-help`} className="mt-2 text-sm leading-7 text-[#acc1da]">
              Which outcomes remain after learning B? Explain why the overlap is divided by B&apos;s weight,
              and what would change if A and B were independent. Notes stay in this open page and are not
              graded.
            </p>
            <textarea
              id={`${id}-reflection`}
              className={`${INPUT} mt-3`}
              rows={4}
              value={reflection}
              maxLength={4000}
              onChange={(event) => setReflection(event.target.value)}
              aria-describedby={`${id}-reflection-help`}
            />
          </div>
        </section>
      ) : (
        <p className="panel p-5 text-sm leading-7 text-[#9fb6d0]">
          Predict first if you wish, then reveal the normalized probabilities and conditioning explanation.
          Changing an outcome clears the displayed result.
        </p>
      )}
    </div>
  );
}
