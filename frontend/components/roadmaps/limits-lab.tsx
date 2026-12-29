"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { MathText } from "@/components/roadmaps/math-text";
import { FunctionPlot } from "@/components/roadmaps/function-plot";
import {
  BISECTION_PRESETS,
  LIMIT_MODES,
  LIMIT_MODE_TITLES,
  NEARBY_CLASS_LABELS,
  NEARBY_FAMILIES,
  bisect,
  epsilonCertificate,
  integerInput,
  nearbyLimits,
  rationalPrediction,
  type CertificateFamily,
  type BisectionResult,
  type LimitsMode,
  type NearbyFamily,
  type NearbyResult,
} from "@/lib/limits-lab";

const inputClass =
  "mt-2 min-h-11 w-full rounded-lg border border-[#3b526d] bg-[#091421] px-3 py-2 text-base text-white outline-offset-4 focus:outline-2 focus:outline-[#a7dcff]";
const labelClass = "block min-w-0 text-sm text-[#c7d8ec]";
type Predictions = Record<LimitsMode, string>;
function BisectionInterval({ result }: { result: BisectionResult }) {
  const uid = useId();
  const x = (value: number) =>
    40 + (560 * (value - result.initialLeft)) / (result.initialRight - result.initialLeft);
  const midpoint = (result.leftNumber + result.rightNumber) / 2;
  return (
    <figure className="mt-5 rounded-lg border border-[#334c68] p-4">
      <svg
        role="img"
        aria-labelledby={`${uid}-title`}
        aria-describedby={`${uid}-description`}
        viewBox="0 0 640 140"
        className="h-auto w-full"
      >
        <title id={`${uid}-title`}>Retained bracket diagram</title>
        <desc id={`${uid}-description`}>
          The baseline is the original interval. The mint segment shows the retained interval; the pink point
          is its midpoint estimate, not a separate proof of a root. Exact endpoints, width, and error bound
          are listed in the result.
        </desc>
        <line x1="40" y1="55" x2="600" y2="55" stroke="#7893ae" strokeWidth="3" />
        <line
          data-bracket-segment="true"
          x1={x(result.leftNumber)}
          y1="55"
          x2={x(result.rightNumber)}
          y2="55"
          stroke="#8de0c4"
          strokeWidth="8"
        />
        {[result.leftNumber, result.rightNumber].map((value, index) => (
          <line key={index} x1={x(value)} y1="40" x2={x(value)} y2="70" stroke="#8de0c4" strokeWidth="3" />
        ))}
        <circle cx={x(midpoint)} cy="55" r="6" fill="#ffbbdb" />
        <text x="40" y="95" textAnchor="start" fill="#bfd2e7" fontSize="17">
          {result.initialLeft}
        </text>
        <text x="600" y="95" textAnchor="end" fill="#bfd2e7" fontSize="17">
          {result.initialRight}
        </text>
      </svg>
      <figcaption className="text-sm leading-7 text-[#adc4db]">
        Original interval in grey; retained interval in mint; midpoint estimate in pink. Diagram positions are
        approximate display coordinates. Exact fractions and the sign invariant establish the guarantee,
        including a collapsed interval when a root is found.
      </figcaption>
    </figure>
  );
}
function Field({
  label,
  value,
  onChange,
  valid,
  help,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  valid: boolean;
  help: string;
}) {
  const id = useId();
  return (
    <div className="min-w-0">
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      <input
        id={id}
        value={value}
        type="text"
        inputMode="text"
        maxLength={24}
        autoComplete="off"
        spellCheck={false}
        className={inputClass}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={!valid}
        aria-describedby={`${id}-help`}
      />
      <p
        id={`${id}-help`}
        className={`mt-1 text-xs leading-6 ${valid ? "text-[#98aec7]" : "text-[#ffc5ae]"}`}
      >
        {help}
      </p>
    </div>
  );
}
function NearbyPlot({ result }: { result: NearbyResult }) {
  const markers: Array<{ label: string; at: [number, number]; open: boolean }> = [];
  if (result.limit !== null)
    markers.push({
      label: `Punctured branch height ${result.limit}`,
      at: [result.center, result.limit],
      open: true,
    });
  if (result.family === "jump")
    for (const height of [-1, 2])
      markers.push({
        label: `Excluded branch endpoint ${height}`,
        at: [result.center, height],
        open: true,
      });
  // Draw the included assignment last if it coincides with an excluded branch endpoint.
  markers.push({
    label: `Assigned point f(${result.center})=${result.pointValue}`,
    at: [result.center, result.pointValue],
    open: false,
  });
  return (
    <FunctionPlot
      data={{
        bounds: {
          xMin: result.center - 2,
          xMax: result.center + 2,
          yMin: -7,
          yMax: 7,
        },
        curves: result.branches.map((branch) => ({
          ...branch,
          role: "function" as const,
          style: "line" as const,
        })),
        markers,
        xLabel: "x",
        yLabel: "f(x)",
        equalScale: false,
        clipped: result.branches.some((branch) => branch.points.some(([, y]) => Math.abs(y) > 7)),
        caption:
          "Finite sampled illustration only, clipped to the labelled window. Separate branches are never joined across the approached input. The exact identity or bound in the explanation certifies the limit; a plot does not.",
      }}
    />
  );
}
export function LimitsLab({
  initialMode = "one-sided",
  initialNearbyFamily = "removable",
}: {
  initialMode?: LimitsMode;
  initialNearbyFamily?: NearbyFamily;
}) {
  const [mode, setMode] = useState<LimitsMode>(initialMode);
  const [bisectionDraft, setBisectionDraft] = useState({
    preset: "cube-two",
    steps: "3",
  });
  const [nearbyDraft, setNearbyDraft] = useState({
    family: initialNearbyFamily,
    center: "1",
    value: "5",
  });
  const [epsilonDraft, setEpsilonDraft] = useState({
    family: "linear" as CertificateFamily,
    slope: "3",
    center: "2",
    intercept: "-1",
    epsilon: "3/50",
    delta: "1/50",
  });
  const [predictions, setPredictions] = useState<Predictions>({
    bisection: "",
    "one-sided": "",
    "epsilon-delta": "",
  });
  const [notes, setNotes] = useState<Predictions>({
    bisection: "",
    "one-sided": "",
    "epsilon-delta": "",
  });
  const [revealed, setRevealed] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const uid = useId(),
    predictionId = useId(),
    noteId = useId();
  const steps = integerInput(bisectionDraft.steps, 0, 12),
    a = integerInput(nearbyDraft.center, -2, 2),
    point = integerInput(nearbyDraft.value, -6, 6);
  const slope = epsilonDraft.family === "quadratic" ? 0 : integerInput(epsilonDraft.slope, -5, 5);
  const intercept = epsilonDraft.family === "quadratic" ? 0 : integerInput(epsilonDraft.intercept, -5, 5);
  const center = integerInput(epsilonDraft.center, -3, 3);
  const bisection = steps === null ? null : bisect(bisectionDraft.preset, steps);
  const nearby = a === null || point === null ? null : nearbyLimits(nearbyDraft.family, a, point);
  const certificate =
    slope === null || intercept === null || center === null
      ? null
      : epsilonCertificate(
          epsilonDraft.family,
          slope,
          center,
          intercept,
          epsilonDraft.epsilon,
          epsilonDraft.delta,
        );
  const result = mode === "bisection" ? bisection : mode === "one-sided" ? nearby : certificate;
  const prediction = predictions[mode];
  const comparison =
    mode === "bisection" && bisection
      ? rationalPrediction(prediction, bisection.width)
      : !prediction
        ? "blank"
        : mode === "one-sided" && nearby
          ? prediction === nearby.classification
            ? "match"
            : "different"
          : certificate
            ? prediction === String(certificate.certified)
              ? "match"
              : "different"
            : "blank";
  const valid = result !== null && comparison !== "invalid";
  const invalidate = () => {
    setRevealed(false);
    setAnnouncement("");
  };
  const changeBisection = (key: "preset" | "steps", value: string) => {
    setBisectionDraft((current) => ({ ...current, [key]: value }));
    invalidate();
  };
  const changeNearby = (key: "center" | "value", value: string) => {
    setNearbyDraft((current) => ({ ...current, [key]: value }));
    invalidate();
  };
  const changeEpsilon = (key: "slope" | "center" | "intercept" | "epsilon" | "delta", value: string) => {
    setEpsilonDraft((current) => ({ ...current, [key]: value }));
    invalidate();
  };
  const feedback =
    comparison === "match"
      ? "Your prediction matches the exact model."
      : comparison === "different"
        ? "Your prediction differs. Compare the certificate and explain which assumption or bound matters."
        : null;
  const reveal = () => {
    if (!valid) return;
    setRevealed(true);
    const summary =
      mode === "bisection" && bisection
        ? `Final bracket [${bisection.left}, ${bisection.right}], width ${bisection.width}, midpoint error at most ${bisection.errorBound}.`
        : mode === "one-sided" && nearby
          ? NEARBY_CLASS_LABELS[nearby.classification]
          : certificate?.certified
            ? "The selected bound certifies this radius."
            : "The selected bound does not certify this radius.";
    setAnnouncement(`${summary} ${feedback ?? "Read the explanation and record your reasoning."}`);
  };
  const reset = () => {
    if (mode === "bisection") setBisectionDraft({ preset: "cube-two", steps: "3" });
    if (mode === "one-sided") setNearbyDraft({ family: "removable", center: "1", value: "5" });
    if (mode === "epsilon-delta")
      setEpsilonDraft({
        family: "linear",
        slope: "3",
        center: "2",
        intercept: "-1",
        epsilon: "3/50",
        delta: "1/50",
      });
    setPredictions((current) => ({ ...current, [mode]: "" }));
    setNotes((current) => ({ ...current, [mode]: "" }));
    invalidate();
  };
  const lesson =
    mode === "bisection"
      ? "intermediate-and-extreme-value-theorems"
      : mode === "epsilon-delta"
        ? "epsilon-delta-intuition"
        : nearbyDraft.family === "squeeze"
          ? "limit-laws-and-squeeze-theorem"
          : nearbyDraft.family === "infinite"
            ? "one-sided-and-infinite-limits"
            : "continuity-and-discontinuities";
  return (
    <div className="min-w-0 space-y-6">
      <section className="panel min-w-0 p-5 sm:p-8" aria-labelledby={`${uid}-controls`}>
        <h2 id={`${uid}-controls`} className="text-2xl font-semibold">
          Choose a limits experiment
        </h2>
        <p className="mt-3 text-sm leading-7 text-[#abc0d8]">
          Predict an outcome, reveal its exact certificate, then explain the difference between nearby
          behavior and evidence from finitely many samples. Work stays in this page; no score, progress, study
          time, or answers are saved.
        </p>
        <label className={`${labelClass} mt-5`}>
          Experiment
          <select
            value={mode}
            className={inputClass}
            onChange={(event) => {
              const next = event.target.value as LimitsMode;
              if (LIMIT_MODES.includes(next)) {
                setMode(next);
                invalidate();
              }
            }}
          >
            {LIMIT_MODES.map((item) => (
              <option key={item} value={item}>
                {LIMIT_MODE_TITLES[item]}
              </option>
            ))}
          </select>
        </label>
        <fieldset className="mt-6 min-w-0 rounded-xl border border-[#334c68] p-4 sm:p-5">
          <legend className="px-2 text-lg font-semibold">1. Set the conditions</legend>
          {mode === "bisection" ? (
            <div className="grid gap-5 sm:grid-cols-2">
              <label className={labelClass}>
                Polynomial preset
                <select
                  className={inputClass}
                  value={bisectionDraft.preset}
                  onChange={(event) => changeBisection("preset", event.target.value)}
                >
                  {BISECTION_PRESETS.map((preset) => (
                    <option key={preset.id} value={preset.id}>
                      {preset.label}
                    </option>
                  ))}
                </select>
              </label>
              <Field
                label="Requested halvings"
                value={bisectionDraft.steps}
                onChange={(value) => changeBisection("steps", value)}
                valid={steps !== null}
                help="Whole number 0 to 12. An exact endpoint or midpoint root stops the calculation early."
              />
              <p className="text-sm leading-7 text-[#abc0d8] sm:col-span-2">
                Each preset is continuous on its stated interval. Predict the final retained width, accounting
                for exact-root termination. A midpoint estimate has an error bound of half the width, not the
                width itself.
              </p>
            </div>
          ) : mode === "one-sided" ? (
            <div className="grid gap-5 sm:grid-cols-2">
              <label className={labelClass}>
                Nearby function family
                <select
                  className={inputClass}
                  value={nearbyDraft.family}
                  onChange={(event) => {
                    const family = event.target.value as NearbyFamily;
                    if (NEARBY_FAMILIES.some((item) => item.id === family)) {
                      setNearbyDraft((current) => ({ ...current, family }));
                      invalidate();
                    }
                  }}
                >
                  {NEARBY_FAMILIES.map((family) => (
                    <option key={family.id} value={family.id}>
                      {family.label}
                    </option>
                  ))}
                </select>
              </label>
              <Field
                label="Approached input a"
                value={nearbyDraft.center}
                onChange={(value) => changeNearby("center", value)}
                valid={a !== null}
                help="Whole number −2 to 2. Both punctured sides are defined."
              />
              <Field
                label="Assigned point value f(a)"
                value={nearbyDraft.value}
                onChange={(value) => changeNearby("value", value)}
                valid={point !== null}
                help="Whole number −6 to 6. Changing this value leaves all other inputs unchanged."
              />
              {nearby ? (
                <MathText className="block max-w-full overflow-x-auto text-sm leading-8 sm:col-span-2">
                  {nearby.formula}
                </MathText>
              ) : null}
            </div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              <label className={labelClass}>
                Certificate family
                <select
                  className={inputClass}
                  value={epsilonDraft.family}
                  onChange={(event) => {
                    const family = event.target.value;
                    if (family === "linear" || family === "quadratic") {
                      setEpsilonDraft((current) => ({ ...current, family }));
                      invalidate();
                    }
                  }}
                >
                  <option value="linear">Exact linear error bound</option>
                  <option value="quadratic">A sufficient quadratic bound</option>
                </select>
              </label>
              <Field
                label="Limit input a"
                value={epsilonDraft.center}
                onChange={(value) => changeEpsilon("center", value)}
                valid={center !== null}
                help="Whole number −3 to 3."
              />
              {epsilonDraft.family === "linear" ? (
                <>
                  <Field
                    label="Slope m"
                    value={epsilonDraft.slope}
                    onChange={(value) => changeEpsilon("slope", value)}
                    valid={slope !== null}
                    help="Whole number −5 to 5, including the constant-function case 0."
                  />
                  <Field
                    label="Intercept b"
                    value={epsilonDraft.intercept}
                    onChange={(value) => changeEpsilon("intercept", value)}
                    valid={intercept !== null}
                    help="Whole number −5 to 5."
                  />
                </>
              ) : null}
              <Field
                label="Output tolerance epsilon"
                value={epsilonDraft.epsilon}
                onChange={(value) => changeEpsilon("epsilon", value)}
                valid={
                  epsilonCertificate(
                    epsilonDraft.family,
                    slope ?? 0,
                    center ?? 0,
                    intercept ?? 0,
                    epsilonDraft.epsilon,
                    "1",
                  ) !== null
                }
                help="A positive integer or p/q, at most 2. Numerator and positive denominator at most 1000."
              />
              <Field
                label="Proposed radius delta"
                value={epsilonDraft.delta}
                onChange={(value) => changeEpsilon("delta", value)}
                valid={
                  epsilonCertificate(
                    epsilonDraft.family,
                    slope ?? 0,
                    center ?? 0,
                    intercept ?? 0,
                    "1",
                    epsilonDraft.delta,
                  ) !== null
                }
                help="A positive integer or p/q, at most 2. The input condition is strictly inside this radius."
              />
              {certificate ? (
                <MathText className="block max-w-full overflow-x-auto text-sm leading-8 sm:col-span-2 lg:col-span-3">
                  {certificate.formula}
                </MathText>
              ) : null}
              <p className="text-sm leading-7 text-[#abc0d8] sm:col-span-2 lg:col-span-3">
                For every permitted real input, require 0 &lt; |x−a| &lt; δ and |f(x)−L| &lt; ε. Linear mode
                tests the exact radius criterion. Quadratic mode checks a sufficient bound with cap δ≤1;
                failure to certify can leave the actual radius valid.
              </p>
            </div>
          )}
        </fieldset>
        <fieldset className="mt-6 rounded-xl border border-[#334c68] p-4 sm:p-5">
          <legend className="px-2 text-lg font-semibold">2. Predict before revealing</legend>
          {mode === "bisection" ? (
            <Field
              label="Predict the final width (optional)"
              value={prediction}
              valid={comparison !== "invalid"}
              onChange={(value) => {
                setPredictions((current) => ({ ...current, [mode]: value }));
                invalidate();
              }}
              help="An exact integer or p/q; numerator magnitude and positive denominator at most 65536. Leave blank to explore. Decimal approximations and executable expressions are not accepted."
            />
          ) : (
            <label htmlFor={predictionId} className={labelClass}>
              {mode === "one-sided"
                ? "Predict the point's classification (optional)"
                : "Predict whether this bound certifies the radius (optional)"}
              <select
                id={predictionId}
                className={inputClass}
                value={prediction}
                onChange={(event) => {
                  setPredictions((current) => ({
                    ...current,
                    [mode]: event.target.value,
                  }));
                  invalidate();
                }}
              >
                <option value="">Explore without a prediction</option>
                {mode === "one-sided" ? (
                  Object.entries(NEARBY_CLASS_LABELS).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))
                ) : (
                  <>
                    <option value="true">The bound certifies this radius</option>
                    <option value="false">The bound does not certify this radius</option>
                  </>
                )}
              </select>
            </label>
          )}
        </fieldset>
        {!valid ? (
          <p className="mt-4 text-sm leading-7 text-[#ffc5ae]" role="alert">
            Correct the highlighted input before revealing. Your raw input remains available for editing.
          </p>
        ) : null}
        <div className="mt-5 flex flex-wrap gap-3">
          <button type="button" className="btn btn-primary min-h-11" disabled={!valid} onClick={reveal}>
            Reveal certificate
          </button>
          <button type="button" className="btn min-h-11" onClick={reset}>
            Reset experiment
          </button>
          <Link className="btn inline-flex min-h-11 items-center" href={`/roadmaps/calculus/${lesson}`}>
            Read the lesson
          </Link>
        </div>
      </section>
      <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {announcement}
      </p>
      {revealed && result ? (
        <section className="panel min-w-0 p-5 sm:p-8" aria-labelledby={`${uid}-result`}>
          <h2 id={`${uid}-result`} className="text-2xl font-semibold">
            3. Inspect the certificate
          </h2>
          {feedback ? <p className="mt-4 text-sm leading-7 text-[#d0e6f9]">{feedback}</p> : null}
          {mode === "bisection" && bisection ? (
            <>
              <dl className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  ["Final bracket", `[${bisection.left}, ${bisection.right}]`],
                  ["Final width", bisection.width],
                  ["Midpoint estimate", bisection.estimate],
                  ["Midpoint error bound", `at most ${bisection.errorBound}`],
                ].map(([label, value]) => (
                  <div key={label} className="min-w-0 rounded-lg bg-[#102035] p-4">
                    <dt className="text-xs leading-6 text-[#a6bdd8]">{label}</dt>
                    <dd className="mt-1 break-words text-lg text-[#ffe0aa]">{value}</dd>
                  </div>
                ))}
              </dl>
              <BisectionInterval result={bisection} />
              <p className="mt-4 text-sm leading-7 text-[#bcd3e9]">
                {bisection.iterations} midpoint {bisection.iterations === 1 ? "evaluation" : "evaluations"}{" "}
                performed; {bisection.requested} requested.{" "}
                {bisection.termination === "budget"
                  ? "The halving budget ended with a sign-changing bracket."
                  : "An exact root ended the calculation early."}
              </p>
              <div className="mt-5 overflow-x-auto">
                <table className="w-full min-w-[38rem] text-left text-sm">
                  <caption className="pb-3 text-left leading-7 text-[#bad0e7]">
                    Exact bisection history. Each row gives the bracket retained after its midpoint was
                    evaluated.
                  </caption>
                  <thead>
                    <tr>
                      {[
                        "Step",
                        "Tested midpoint",
                        "Polynomial value",
                        "Retained left",
                        "Retained right",
                        "Retained width",
                      ].map((label) => (
                        <th key={label} scope="col" className="border-b border-[#334c68] px-3 py-3">
                          {label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {bisection.rows.map((row) => (
                      <tr key={row.step}>
                        {[row.step, row.midpoint, row.value, row.left, row.right, row.width].map(
                          (entry, index) => (
                            <td key={index} className="border-b border-[#263d56] px-3 py-3">
                              {entry}
                            </td>
                          ),
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {!bisection.rows.length ? (
                <p className="mt-3 text-sm leading-7 text-[#bad0e7]">
                  No midpoint was evaluated. This can mean zero requested halvings or an endpoint root already
                  found exactly.
                </p>
              ) : null}
            </>
          ) : mode === "one-sided" && nearby ? (
            <>
              <h3 className="mt-5 text-xl text-[#ffe0aa]">{NEARBY_CLASS_LABELS[nearby.classification]}</h3>
              <dl className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  ["Left limit", nearby.left],
                  ["Right limit", nearby.right],
                  ["Two-sided behavior", nearby.twoSided],
                  ["Assigned point value", String(nearby.pointValue)],
                ].map(([label, value]) => (
                  <div key={label} className="rounded-lg bg-[#102035] p-4">
                    <dt className="text-xs leading-6 text-[#a6bdd8]">{label}</dt>
                    <dd className="mt-1 break-words text-lg text-[#ffe0aa]">{value}</dd>
                  </div>
                ))}
              </dl>
              <div className="mt-5">
                <NearbyPlot result={nearby} />
              </div>
              <div className="mt-5 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <caption className="pb-3 text-left leading-7 text-[#bad0e7]">
                    Finite nearby probes: evidence only. Fractions are exact; oscillatory sine outputs are
                    labelled rounded.
                  </caption>
                  <thead>
                    <tr>
                      {["Side", "Input", "Output"].map((label) => (
                        <th key={label} scope="col" className="border-b border-[#334c68] px-3 py-3">
                          {label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {nearby.probes.map((probe) => (
                      <tr key={probe.input}>
                        <td className="px-3 py-2">{probe.side}</td>
                        <td className="px-3 py-2">{probe.input}</td>
                        <td className="px-3 py-2">{probe.output}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : certificate ? (
            <>
              <h3 className="mt-5 text-xl text-[#ffe0aa]">
                {certificate.certified
                  ? "The bound certifies this radius"
                  : "The bound does not certify this radius"}
              </h3>
              <dl className="mt-4 grid gap-4 sm:grid-cols-3">
                {[
                  ["Epsilon", certificate.epsilon],
                  ["Delta", certificate.delta],
                  ["Boundary error / bound", certificate.bound],
                ].map(([label, value]) => (
                  <div key={label} className="rounded-lg bg-[#102035] p-4">
                    <dt className="text-xs leading-6 text-[#a6bdd8]">{label}</dt>
                    <dd className="mt-1 text-lg text-[#ffe0aa]">{value}</dd>
                  </div>
                ))}
              </dl>
              {certificate.boundary === "equality" ? (
                <p className="mt-4 text-sm leading-7 text-[#bfe5d6]">
                  Boundary equality is allowed: the input radius is open, so boundary inputs are excluded.
                </p>
              ) : null}
              {certificate.witness ? (
                <p className="mt-4 rounded-lg border border-[#8b5548] p-4 text-sm leading-7 text-[#ffccbb]">
                  Exact violating input: x={certificate.witness.input}. Its distance{" "}
                  {certificate.witness.distance} is strictly below delta {certificate.delta}, but its output
                  error equals epsilon {certificate.witness.error} and fails the strict requirement.
                </p>
              ) : null}
            </>
          ) : null}
          <h3 className="mt-6 text-lg font-semibold">Why the conclusion follows</h3>
          <ol className="mt-3 list-decimal space-y-3 pl-6 text-sm leading-8 text-[#bbd0e6]">
            {result.explanation.map((line, index) => (
              <li key={index}>{line}</li>
            ))}
          </ol>
          <label htmlFor={noteId} className={`${labelClass} mt-6`}>
            4. Explain your reasoning
          </label>
          <textarea
            id={noteId}
            aria-describedby={`${noteId}-help`}
            className={`${inputClass} min-h-28`}
            value={notes[mode]}
            maxLength={3000}
            onChange={(event) =>
              setNotes((current) => ({
                ...current,
                [mode]: event.target.value,
              }))
            }
          />
          <p id={`${noteId}-help`} className="mt-2 text-xs leading-6 text-[#9db4cc]">
            Name the identity, sign invariant, or bound that covers every allowed input. These notes remain
            only in this open page and are not graded or saved.
          </p>
        </section>
      ) : null}
    </div>
  );
}
