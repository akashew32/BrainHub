"use client";

import Link from "next/link";
import { useId, useState } from "react";
import {
  ANALYSIS_MODES,
  DENSITY_PRESETS,
  MAX_ANALYSIS_PREFIX,
  MAX_DENSITY_GRID,
  NESTED_FAMILIES,
  analysisIntegerError,
  analysisNumberError,
  defaultAnalysisDraft,
  evaluateAnalysis,
  parseAnalysisPrediction,
  type AnalysisDraft,
  type AnalysisMode,
  type AnalysisResult,
  type DensityData,
  type ExactInterval,
  type ExactReal,
  type NestedData,
  type NestedFamily,
  type SequenceBoundsData,
} from "@/lib/analysis-lab";

const INPUT =
  "min-h-11 w-full min-w-0 rounded-lg border border-[#3b526d] bg-[#091421] px-3 py-2 text-base text-white outline-offset-4 focus:outline-2 focus:outline-[#8ccfff]";
const TITLES: Record<AnalysisMode, string> = {
  density: "Rational density grid",
  nested: "Nested intervals",
  bounds: "Supremum, infimum and ε witnesses",
};
const FAMILY_LABELS: Record<NestedFamily, string> = {
  "closed-shrinking": "Closed, shrinking to one point",
  "closed-nonshrinking": "Closed, retaining an interval",
  "open-empty": "Open, with empty infinite intersection",
  "unbounded-empty": "Closed but unbounded, with empty intersection",
};
export function intervalText(interval: ExactInterval) {
  return `${interval.lowerClosed ? "[" : "("}${interval.lower.exact}, ${interval.upper?.exact ?? "+∞"}${interval.upperClosed ? "]" : ")"}`;
}
function Value({ value }: { value: ExactReal }) {
  return (
    <span className="break-words [overflow-wrap:anywhere]">
      <strong>{value.exact}</strong>
      <span className="ml-2 text-xs text-[#94aac4]">≈ {Number(value.approximate.toPrecision(7))}</span>
    </span>
  );
}
function Field({
  label,
  value,
  onChange,
  error,
  help,
}: {
  label: string;
  value: string;
  onChange: (next: string) => void;
  error: string | null;
  help: string;
}) {
  const id = useId();
  return (
    <div className="min-w-0">
      <label className="text-sm text-[#c7d8ec]" htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        className={`${INPUT} mt-2`}
        value={value}
        type="text"
        inputMode="text"
        maxLength={32}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={Boolean(error)}
        aria-describedby={`${id}-help${error ? ` ${id}-error` : ""}`}
        autoComplete="off"
        spellCheck={false}
      />
      <p id={`${id}-help`} className="mt-1 text-xs leading-6 text-[#99b0ca]">
        {help}
      </p>
      {error ? (
        <p id={`${id}-error`} className="mt-1 text-xs leading-6 text-[#ffc3ae]">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function DensityResult({ data }: { data: DensityData }) {
  const id = useId();
  return (
    <div className="min-w-0 space-y-5">
      <h3 className="text-xl font-semibold">Constructing the first grid point above a</h3>
      <p className="break-words text-sm leading-8 text-[#b8cce3] [overflow-wrap:anywhere]">
        With N = {data.n}, floor(Na) = {data.floorNa}, so m = floor(Na)+1 = {data.m} and q = m/N ={" "}
        <strong>{data.candidate.exact}</strong>. Floor is rounding downward, including for negative numbers.
        Therefore a &lt; q ≤ a+1/N.
      </p>
      <figure className="rounded-xl border border-[#314a66] p-5" aria-labelledby={`${id}-line`}>
        <figcaption id={`${id}-line`} className="text-sm leading-7">
          Open target interval: ({data.a.exact}, {data.b.exact}). Endpoints are excluded.
        </figcaption>
        <div
          className="relative mx-2 mt-6 h-8"
          role="img"
          aria-label={`Open interval from ${data.a.exact} to ${data.b.exact}; candidate ${data.candidate.exact} is ${data.interior ? "inside" : "not inside"}`}
        >
          <div className="absolute inset-x-0 top-3 h-1 bg-[#6a9dce]" />
          <div className="absolute top-1 left-0 h-5 w-5 -translate-x-1/2 rounded-full border-2 border-[#a3d5ff] bg-[#101722]" />
          <div className="absolute top-1 right-0 h-5 w-5 translate-x-1/2 rounded-full border-2 border-[#a3d5ff] bg-[#101722]" />
          {data.candidatePosition !== null ? (
            <div
              className="absolute top-0 h-7 w-2 -translate-x-1/2 rounded bg-[#f8d18e]"
              style={{ left: `${data.candidatePosition * 100}%` }}
            />
          ) : null}
        </div>
        <p className="mt-3 text-sm leading-7 text-[#c5d7eb]">
          {data.interior
            ? `The candidate ${data.candidate.exact} is an actual interior rational witness.`
            : `The candidate ${data.candidate.exact} is at or beyond b, so this N has no interior grid point.`}
        </p>
      </figure>
      <section
        className="rounded-xl border border-[#314a66] p-4"
        aria-label="Certification and actual witness"
      >
        <h4 className="font-semibold">Sufficient test versus actual result</h4>
        <p className="mt-3 break-words text-sm leading-7 text-[#b6cbe2] [overflow-wrap:anywhere]">
          Mesh 1/N = {data.mesh.exact}; interval width b−a = {data.width.exact}. The strict test 1/N &lt; b−a
          is <strong>{data.certified ? "satisfied" : "not satisfied"}</strong>.
        </p>
        <p className="mt-3 text-sm leading-7 text-[#b6cbe2]">
          {data.certified
            ? "This strict inequality guarantees q ≤ a+1/N < b, so the construction is certified."
            : data.interior
              ? "Failure of this sufficient test is not failure of the construction: direct exact comparison still puts q inside this interval."
              : "This grid does fail: the smallest grid point above a is not below b. This does not disprove density; a finer denominator supplies a witness."}
        </p>
        <p className="mt-3 break-words text-sm leading-7 text-[#acc1da] [overflow-wrap:anywhere]">
          The smallest positive integer satisfying the strict sufficient test is N ={" "}
          <strong>{data.sufficientN}</strong>, because N must be greater than 1/(b−a).{" "}
          {BigInt(data.sufficientN) > BigInt(MAX_DENSITY_GRID)
            ? "This exceeds the editable grid cap. The cap bounds this display, not the rational-density theorem."
            : "You can enter that denominator to check the guarantee."}
        </p>
      </section>
      <div className="text-sm leading-7 text-[#b6cbe2]">
        <p>
          Interior points on this selected grid: <strong>{data.gridCount}</strong>.
        </p>
        {data.gridPoints.length ? (
          <>
            <p className="mt-2">
              {data.completeListing
                ? "Complete list:"
                : "First 12 points only; this is a deterministic prefix, not a sample:"}
            </p>
            <ol className="mt-2 grid list-inside list-decimal gap-2 sm:grid-cols-3">
              {data.gridPoints.map((point) => (
                <li key={point.exact} className="[overflow-wrap:anywhere]">
                  {point.exact}
                </li>
              ))}
            </ol>
          </>
        ) : null}
      </div>
      <p className="text-sm leading-7 text-[#acc1da]">
        The general density argument chooses an integer N with N(b−a) &gt; 1 by the Archimedean property, then
        uses m = floor(Na)+1. Finite grid output illustrates that construction; it does not establish an
        arbitrary infinite theorem by sampling. This experiment constructs rational witnesses and makes no
        claim to represent arbitrary irrational numbers.
      </p>
    </div>
  );
}

export function NestedResult({ data }: { data: NestedData }) {
  const id = useId();
  return (
    <div className="min-w-0 space-y-5">
      <section aria-labelledby={`${id}-finite`}>
        <h3 id={`${id}-finite`} className="text-xl font-semibold">
          First {data.prefix} intervals: finite calculation
        </h3>
        <p className="mt-3 break-words text-sm leading-7 text-[#b6cbe2] [overflow-wrap:anywhere]">
          The intersection of this finite prefix is <strong>{intervalText(data.finiteIntersection)}</strong>.
          One witness for this prefix is <strong>{data.prefixWitness.exact}</strong>. A prefix witness may
          depend on M and need not belong to every interval of the infinite family.
        </p>
        <figure className="mt-4 min-w-0 rounded-xl border border-[#314a66] p-4">
          <figcaption className="text-sm leading-7 text-[#b6cbe2] [overflow-wrap:anywhere]">
            Displayed window: {data.plot.left.exact} to {data.plot.right.exact}.{" "}
            {data.plot.clipped
              ? "Every ray continues right to +∞; the window is clipped."
              : "Endpoint circles below distinguish open and closed intervals."}
          </figcaption>
          <div className="mt-4 space-y-2">
            {data.bars.map((bar, index) => (
              <div className="flex min-w-0 items-center gap-3" key={index}>
                <span className="w-7 shrink-0 text-xs text-[#9fb6d0]">{index + 1}</span>
                <div
                  className="relative h-6 min-w-0 flex-1"
                  role="img"
                  aria-label={`n=${index + 1}: ${intervalText(data.intervals[index]!)}`}
                >
                  <div
                    className="absolute top-2 h-1 bg-[#8ac3ff]"
                    style={{
                      left: `${bar.left * 100}%`,
                      width: `${(bar.right - bar.left) * 100}%`,
                    }}
                  />
                  <span
                    className={`absolute top-0 h-5 w-5 -translate-x-1/2 rounded-full border-2 border-[#a3d5ff] ${data.intervals[index]!.lowerClosed ? "bg-[#8ac3ff]" : "bg-[#101722]"}`}
                    style={{ left: `${bar.left * 100}%` }}
                  />
                  {bar.extendsRight ? (
                    <span
                      className="absolute top-0 right-0 -translate-y-1 text-xl text-[#a3d5ff]"
                      aria-hidden="true"
                    >
                      →
                    </span>
                  ) : (
                    <span
                      className={`absolute top-0 h-5 w-5 -translate-x-1/2 rounded-full border-2 border-[#a3d5ff] ${data.intervals[index]!.upperClosed ? "bg-[#8ac3ff]" : "bg-[#101722]"}`}
                      style={{ left: `${bar.right * 100}%` }}
                    />
                  )}
                </div>
              </div>
            ))}
          </div>
        </figure>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm leading-7">
            <caption className="sr-only">Exact finite interval prefix</caption>
            <thead>
              <tr>
                <th scope="col" className="pr-4">
                  n
                </th>
                <th scope="col">Interval Iₙ</th>
              </tr>
            </thead>
            <tbody>
              {data.intervals.map((interval, index) => (
                <tr key={index}>
                  <th scope="row" className="pr-4 font-normal">
                    {index + 1}
                  </th>
                  <td className="[overflow-wrap:anywhere]">{intervalText(interval)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section
        aria-labelledby={`${id}-infinite`}
        className="min-w-0 rounded-xl border border-[#6b5a32] bg-[#201b10] p-4 sm:p-5"
      >
        <h3 id={`${id}-infinite`} className="text-xl font-semibold">
          All n ≥ 1: analytic result
        </h3>
        <p className="mt-3 break-words leading-8 text-[#f0d69e] [overflow-wrap:anywhere]">
          {data.infiniteKind === "point"
            ? `The infinite intersection is the single point {${data.c.exact}}.`
            : data.infiniteKind === "interval"
              ? `The infinite intersection is ${intervalText(data.infiniteIntersection!)}.`
              : "The infinite intersection is empty."}
        </p>
        <p className="mt-3 text-sm leading-7 text-[#e3cfae]">{data.theorem}</p>
        <ol className="mt-4 list-decimal space-y-3 pl-5 text-sm leading-7 text-[#e3d4bd]">
          {data.proof.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
        <p className="mt-4 text-xs leading-6 text-[#d3bd96]">
          This conclusion comes from the stated formula and argument for the entire known family. Increasing M
          only changes the finite display; it does not convert sampled evidence into an infinite proof.
        </p>
      </section>
    </div>
  );
}

export function BoundsResult({ data }: { data: SequenceBoundsData }) {
  const id = useId(),
    constant = data.d.numerator === "0";
  const points = data.terms
    .map(
      (term, index) =>
        `${25 + (data.prefix === 1 ? 0 : (index / (data.prefix - 1)) * 450)},${200 - term.unitPosition * 170}`,
    )
    .join(" ");
  const bandHeight = data.epsilonBand * 170,
    bandTop = data.direction === "above" ? 200 - bandHeight : 30;
  return (
    <div className="min-w-0 space-y-5">
      <h3 className="text-xl font-semibold">Finite extrema and bounds of the whole set</h3>
      <p className="break-words text-sm leading-7 text-[#b6cbe2] [overflow-wrap:anywhere]">
        S = {`{${data.c.exact} ${data.direction === "above" ? "+" : "−"} (${data.d.exact})/n : n ≥ 1}`}. We
        plot only the first {data.prefix} terms. The actual bounds below follow from the formula for every
        positive integer n.
      </p>
      <dl className="grid min-w-0 gap-3 sm:grid-cols-2">
        {(
          [
            ["Finite-prefix minimum", data.finiteMinimum],
            ["Finite-prefix maximum", data.finiteMaximum],
            ["Actual infimum", data.infimum.value],
            ["Actual supremum", data.supremum.value],
          ] satisfies Array<[string, ExactReal]>
        ).map(([label, value]) => (
          <div className="min-w-0 rounded-lg bg-[#0b1727] p-4" key={label}>
            <dt className="text-sm text-[#acc1da]">{label}</dt>
            <dd className="mt-2">
              <Value value={value} />
            </dd>
          </div>
        ))}
      </dl>
      <p className="text-sm leading-7 text-[#b6cbe2]">
        {constant
          ? "The spread is zero: every term equals c, so both bounds are attained at every index."
          : `The ${data.direction === "above" ? "supremum" : "infimum"} is attained at n = 1. The ${data.direction === "above" ? "infimum" : "supremum"} is c and is not attained: d/n is strictly positive at every finite n.`}
      </p>
      <p className="text-sm leading-7 text-[#acc1da]">
        Since n ≥ 1 gives 0 ≤ d/n ≤ d, every term lies between c and the first term. The exact ε construction
        below proves sharpness at c. These explicit families illustrate bounds; they do not prove the
        completeness axiom for an arbitrary bounded subset of the reals.
      </p>
      <figure className="min-w-0 rounded-xl border border-[#314a66] p-4">
        <figcaption className="text-sm leading-7 text-[#b6cbe2]">
          First {data.prefix} terms only. The shaded band marks distance less than ε toward c, clipped to the
          plotted value range; its boundary itself is excluded.{" "}
          {data.epsilonBandClipped
            ? "The true ε boundary is outside this plotted range."
            : "The dashed ε boundary is excluded from the strict inequality."}
        </figcaption>
        <svg
          className="mt-3 h-auto w-full"
          viewBox="0 0 500 225"
          role="img"
          aria-label={`First ${data.prefix} terms of the ${constant ? "constant" : data.direction === "above" ? "decreasing" : "increasing"} family; finite samples do not prove the infinite bounds`}
        >
          <rect
            x="25"
            y={constant ? 30 : bandTop}
            width="450"
            height={constant ? 170 : bandHeight}
            fill="#173b37"
          />
          <line x1="25" y1="200" x2="475" y2="200" stroke="#566e89" />
          <line x1="25" y1="30" x2="25" y2="200" stroke="#566e89" />
          {!data.epsilonBandClipped ? (
            <line
              x1="25"
              x2="475"
              y1={data.direction === "above" ? bandTop : 30 + bandHeight}
              y2={data.direction === "above" ? bandTop : 30 + bandHeight}
              stroke="#72d4b9"
              strokeDasharray="5 4"
              data-epsilon-boundary="true"
            />
          ) : null}
          <polyline points={points} fill="none" stroke="#8ac3ff" strokeWidth="2" />
          {data.terms.map((term, index) => (
            <circle
              key={term.n}
              cx={25 + (data.prefix === 1 ? 0 : (index / (data.prefix - 1)) * 450)}
              cy={200 - term.unitPosition * 170}
              r="4"
              fill="#f1d297"
            />
          ))}
        </svg>
      </figure>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm leading-7">
          <caption className="sr-only">Exact finite sequence prefix</caption>
          <thead>
            <tr>
              <th scope="col" className="pr-4">
                n
              </th>
              <th scope="col">aₙ</th>
            </tr>
          </thead>
          <tbody>
            {data.terms.map((term) => (
              <tr key={term.n}>
                <th scope="row" className="pr-4 font-normal">
                  {term.n}
                </th>
                <td className="[overflow-wrap:anywhere]">{term.value.exact}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <section
        aria-labelledby={`${id}-epsilon`}
        className="min-w-0 rounded-xl border border-[#314a66] p-4 sm:p-5"
      >
        <h4 id={`${id}-epsilon`} className="text-lg font-semibold">
          A witness and a threshold for all later terms
        </h4>
        <p className="mt-3 break-words text-sm leading-8 text-[#b6cbe2] [overflow-wrap:anywhere]">
          For ε = {data.epsilon.exact}, |aₙ−c| = d/n. Strict error &lt; ε requires n &gt; d/ε. The smallest
          positive threshold is N = floor(d/ε)+1 = <strong>{data.threshold}</strong>.
        </p>
        <p className="mt-3 break-words text-sm leading-8 text-[#b6cbe2] [overflow-wrap:anywhere]">
          At that index, a_N = <strong>{data.witness.exact}</strong> and |a_N−c| ={" "}
          <strong>{data.witnessDistance.exact}</strong> &lt; {data.epsilon.exact}. For every n ≥ N, d/n ≤ d/N
          &lt; ε, so the same strict estimate holds for all later terms.
        </p>
        {data.precedingDistance ? (
          <p className="mt-3 break-words text-sm leading-7 text-[#acc1da] [overflow-wrap:anywhere]">
            At N−1, the distance is {data.precedingDistance.exact} ≥ ε. This checks minimality, including when
            d/ε is an integer and equality would fail the strict test.
          </p>
        ) : (
          <p className="mt-3 text-sm leading-7 text-[#acc1da]">
            N = 1 already works, so there is no earlier positive index to check.
          </p>
        )}
        <p className="mt-3 text-sm leading-7 text-[#acc1da]">
          {constant
            ? "Every term is exactly c, so any positive ε works from index 1."
            : `The term a_N is within ε of the unattained ${data.direction === "above" ? "infimum" : "supremum"}. For every ε > 0 the same construction supplies such a term, so no tighter bound works. Thus c is the sharp bound, not merely a plausible value suggested by the first M terms.`}
        </p>
      </section>
    </div>
  );
}

export function AnalysisLab({ initialMode = "density" }: { initialMode?: AnalysisMode }) {
  const [mode, setMode] = useState<AnalysisMode>(initialMode),
    [drafts, setDrafts] = useState<Record<AnalysisMode, AnalysisDraft>>(() => ({
      density: defaultAnalysisDraft(),
      nested: defaultAnalysisDraft(),
      bounds: defaultAnalysisDraft(),
    }));
  const [predictions, setPredictions] = useState<Record<AnalysisMode, string>>({
      density: "",
      nested: "",
      bounds: "",
    }),
    [notes, setNotes] = useState<Record<AnalysisMode, string>>({
      density: "",
      nested: "",
      bounds: "",
    });
  const [revealed, setRevealed] = useState<AnalysisResult | null>(null),
    [feedback, setFeedback] = useState<string | null>(null),
    [announcement, setAnnouncement] = useState("");
  const id = useId(),
    draft = drafts[mode],
    prediction = predictions[mode],
    result = evaluateAnalysis(mode, draft);
  let predictionError: string | null = null,
    predictionExact: string | null = null;
  if (mode !== "nested" && prediction.trim())
    try {
      predictionExact = parseAnalysisPrediction(prediction).exact;
    } catch (problem) {
      predictionError = problem instanceof Error ? problem.message : "Use a complete rational value.";
    }
  const invalid = !result.ok || Boolean(predictionError);
  function invalidate() {
    setRevealed(null);
    setFeedback(null);
    setAnnouncement("");
  }
  function change(update: Partial<AnalysisDraft>) {
    setDrafts((current) => ({
      ...current,
      [mode]: { ...current[mode], ...update },
    }));
    invalidate();
  }
  function reveal() {
    if (!result.ok || invalid) return;
    const expected =
      typeof result.value.answer === "string" ? result.value.answer : result.value.answer.exact;
    const supplied = mode === "nested" ? prediction || null : predictionExact;
    const comparison =
      supplied === null
        ? null
        : supplied === expected
          ? "Your prediction matches the exact model result."
          : "Your prediction differs from the model result. Compare the construction and its assumptions.";
    setRevealed(result.value);
    setFeedback(comparison);
    setAnnouncement(
      `${TITLES[mode]} result: ${expected}. ${comparison ?? "The finite calculation and analytic explanation are available."}`,
    );
  }
  const numberHelp =
    "Signed decimal (up to six decimal places) or integer fraction; magnitude at most 10,000. Fraction parts: up to nine digits.";
  const integerHelp = `Whole number, 1 to ${MAX_ANALYSIS_PREFIX}. Only this finite prefix is displayed.`;
  return (
    <div className="min-w-0 space-y-6">
      <section className="panel min-w-0 p-5 sm:p-8" aria-labelledby={`${id}-controls`}>
        <h2 id={`${id}-controls`} className="text-2xl font-semibold">
          Choose an analysis experiment
        </h2>
        <p className="mt-3 text-sm leading-7 text-[#acc1d9]">
          Define a bounded exact-rational model, optionally predict, then reveal its calculation and
          reasoning. Inputs and notes stay in this open page. This exploration does not save a score, record
          study time or change mastery.
        </p>
        <label htmlFor={`${id}-mode`} className="mt-5 block text-sm">
          Experiment
        </label>
        <select
          id={`${id}-mode`}
          className={`${INPUT} mt-2`}
          value={mode}
          onChange={(event) => {
            if (ANALYSIS_MODES.includes(event.target.value as AnalysisMode)) {
              setMode(event.target.value as AnalysisMode);
              invalidate();
            }
          }}
        >
          {ANALYSIS_MODES.map((value) => (
            <option key={value} value={value}>
              {TITLES[value]}
            </option>
          ))}
        </select>
        {mode === "density" ? (
          <>
            <label htmlFor={`${id}-density-preset`} className="mt-5 block text-sm">
              Density preset
            </label>
            <select
              id={`${id}-density-preset`}
              className={`${INPUT} mt-2`}
              value={
                DENSITY_PRESETS.find(
                  (item) => item.a === draft.a && item.b === draft.b && item.grid === draft.grid,
                )?.id ?? "custom"
              }
              onChange={(event) => {
                const chosen = DENSITY_PRESETS.find((item) => item.id === event.target.value);
                if (chosen) change({ a: chosen.a, b: chosen.b, grid: chosen.grid });
              }}
            >
              <option value="custom" disabled>
                Custom endpoints and denominator
              </option>
              {DENSITY_PRESETS.map((value) => (
                <option key={value.id} value={value.id}>
                  {value.label}
                </option>
              ))}
            </select>
            <div className="mt-5 grid gap-5 sm:grid-cols-3">
              <Field
                label="Left endpoint a"
                value={draft.a}
                onChange={(a) => change({ a })}
                error={analysisNumberError(draft.a)}
                help={numberHelp}
              />
              <Field
                label="Right endpoint b"
                value={draft.b}
                onChange={(b) => change({ b })}
                error={analysisNumberError(draft.b)}
                help={numberHelp}
              />
              <Field
                label="Grid denominator N"
                value={draft.grid}
                onChange={(grid) => change({ grid })}
                error={analysisIntegerError(draft.grid, MAX_DENSITY_GRID, "Grid denominator N")}
                help={`Whole number, 1 to ${MAX_DENSITY_GRID}. The model lists at most 12 grid points.`}
              />
            </div>
          </>
        ) : (
          <>
            {mode === "nested" ? (
              <>
                <label htmlFor={`${id}-family`} className="mt-5 block text-sm">
                  Interval family
                </label>
                <select
                  id={`${id}-family`}
                  className={`${INPUT} mt-2`}
                  value={draft.family}
                  onChange={(event) => {
                    if (NESTED_FAMILIES.includes(event.target.value as NestedFamily))
                      change({ family: event.target.value as NestedFamily });
                  }}
                >
                  {NESTED_FAMILIES.map((family) => (
                    <option key={family} value={family}>
                      {FAMILY_LABELS[family]}
                    </option>
                  ))}
                </select>
                <p className="mt-3 text-sm leading-7 text-[#b6cbe2]">
                  {draft.family === "closed-shrinking"
                    ? "Iₙ = [c−r/n, c+r/n]"
                    : draft.family === "closed-nonshrinking"
                      ? "Iₙ = [c−r−r/n, c+r+r/n]"
                      : draft.family === "open-empty"
                        ? "Iₙ = (c, c+r/n)"
                        : "Iₙ = [c+nr, +∞)"}
                  , for every integer n ≥ 1.
                </p>
              </>
            ) : (
              <>
                <label htmlFor={`${id}-direction`} className="mt-5 block text-sm">
                  Sequence family
                </label>
                <select
                  id={`${id}-direction`}
                  className={`${INPUT} mt-2`}
                  value={draft.direction}
                  onChange={(event) =>
                    change({
                      direction: event.target.value === "above" ? "above" : "below",
                    })
                  }
                >
                  <option value="below">aₙ = c − d/n (approaching from below)</option>
                  <option value="above">aₙ = c + d/n (approaching from above)</option>
                </select>
              </>
            )}
            <div className="mt-5 grid gap-5 sm:grid-cols-3">
              <Field
                label="Center c"
                value={draft.center}
                onChange={(center) => change({ center })}
                error={analysisNumberError(draft.center)}
                help={numberHelp}
              />
              <Field
                label={mode === "nested" ? "Positive interval scale r" : "Nonnegative sequence spread d"}
                value={draft.scale}
                onChange={(scale) => change({ scale })}
                error={analysisNumberError(draft.scale, true, mode === "bounds")}
                help={`${numberHelp} ${mode === "nested" ? "Require r > 0." : "Zero gives a constant family."}`}
              />
              <Field
                label="Finite prefix M"
                value={draft.prefix}
                onChange={(prefix) => change({ prefix })}
                error={analysisIntegerError(draft.prefix, MAX_ANALYSIS_PREFIX, "Finite prefix M")}
                help={integerHelp}
              />
              {mode === "bounds" ? (
                <Field
                  label="Positive epsilon ε"
                  value={draft.epsilon}
                  onChange={(epsilon) => change({ epsilon })}
                  error={analysisNumberError(draft.epsilon, true)}
                  help={`${numberHelp} Require ε > 0; the error inequality is strict.`}
                />
              ) : null}
            </div>
          </>
        )}
        <div className="mt-6 rounded-xl border border-[#314a66] bg-[#0b1727] p-4 sm:p-5">
          {mode === "bounds" ? (
            <>
              <label htmlFor={`${id}-bound-target`} className="block text-sm">
                Prediction target
              </label>
              <select
                id={`${id}-bound-target`}
                className={`${INPUT} mt-2`}
                value={draft.boundTarget}
                onChange={(event) =>
                  change({
                    boundTarget: event.target.value === "infimum" ? "infimum" : "supremum",
                  })
                }
              >
                <option value="supremum">Actual supremum of the infinite set</option>
                <option value="infimum">Actual infimum of the infinite set</option>
              </select>
            </>
          ) : null}
          <label htmlFor={`${id}-prediction`} className="mt-3 block font-medium">
            {mode === "density"
              ? "Predict q = (floor(Na)+1)/N"
              : mode === "nested"
                ? "Predict the infinite intersection"
                : "Your bound prediction"}{" "}
            <span className="font-normal text-[#9fb5cf]">(optional)</span>
          </label>
          <p id={`${id}-prediction-help`} className="mt-2 text-sm leading-7 text-[#acc1da]">
            {mode === "density"
              ? "Predict the first grid point strictly above a. It may fail to lie below b; certification and actual membership are checked separately."
              : mode === "nested"
                ? "Predict the full infinite family, not just the intersection of the first M intervals."
                : "Predict the selected true bound of the entire set, rather than its finite-prefix extremum."}{" "}
            {mode !== "nested"
              ? "Use an exact fraction or decimal, or leave blank to explore without a prediction."
              : "Leave the selection blank to explore without a prediction."}
          </p>
          {mode === "nested" ? (
            <select
              id={`${id}-prediction`}
              className={`${INPUT} mt-3`}
              value={prediction}
              onChange={(event) => {
                setPredictions((current) => ({
                  ...current,
                  [mode]: event.target.value,
                }));
                invalidate();
              }}
              aria-describedby={`${id}-prediction-help`}
            >
              <option value="">No prediction</option>
              <option value="point">A single point</option>
              <option value="interval">A nontrivial interval</option>
              <option value="empty">Empty</option>
            </select>
          ) : (
            <input
              id={`${id}-prediction`}
              className={`${INPUT} mt-3`}
              type="text"
              value={prediction}
              maxLength={32}
              onChange={(event) => {
                setPredictions((current) => ({
                  ...current,
                  [mode]: event.target.value,
                }));
                invalidate();
              }}
              aria-invalid={Boolean(predictionError)}
              aria-describedby={`${id}-prediction-help${predictionError ? ` ${id}-prediction-error` : ""}`}
              autoComplete="off"
              spellCheck={false}
            />
          )}
          {predictionError ? (
            <p id={`${id}-prediction-error`} className="mt-2 text-sm text-[#ffc3ae]">
              {predictionError}
            </p>
          ) : null}
        </div>
        {!result.ok ? (
          <p className="mt-4 text-sm leading-7 text-[#ffc3ae]" role="alert">
            {result.error} Partial input is retained for editing.
          </p>
        ) : null}
        <div className="mt-5 flex flex-wrap gap-3">
          <button type="button" className="btn btn-primary min-h-11" onClick={reveal} disabled={invalid}>
            Reveal analysis
          </button>
          <button
            type="button"
            className="btn min-h-11"
            onClick={() => {
              setDrafts((current) => ({
                ...current,
                [mode]: defaultAnalysisDraft(),
              }));
              setPredictions((current) => ({ ...current, [mode]: "" }));
              invalidate();
            }}
          >
            Reset experiment
          </button>
          <Link
            className="btn inline-flex min-h-11 items-center"
            href={`/roadmaps/real-analysis/${mode === "density" ? "density-of-rationals-and-irrationals" : mode === "nested" ? "nested-intervals" : "completeness-axiom"}`}
          >
            {mode === "bounds"
              ? "Read the completeness lesson"
              : mode === "nested"
                ? "Read the nested intervals lesson"
                : "Read the density lesson"}
          </Link>
        </div>
      </section>
      <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {announcement}
      </p>
      {revealed ? (
        <section className="panel min-w-0 p-5 sm:p-8" aria-labelledby={`${id}-result`}>
          <h2 id={`${id}-result`} className="mb-4 text-2xl font-semibold">
            Analysis experiment result
          </h2>
          {feedback ? <p className="mb-5 text-sm leading-7 text-[#c6d9ef]">{feedback}</p> : null}
          {revealed.mode === "density" ? (
            <DensityResult data={revealed.data} />
          ) : revealed.mode === "nested" ? (
            <NestedResult data={revealed.data} />
          ) : (
            <BoundsResult data={revealed.data} />
          )}
          <div className="mt-6">
            <label htmlFor={`${id}-reflection`} className="block font-medium">
              Explain the infinite claim
            </label>
            <p id={`${id}-reflection-help`} className="mt-2 text-sm leading-7 text-[#acc1da]">
              Which part is a finite calculation, and which argument controls every relevant index or real
              candidate? State the strict inequality and hypotheses you used. Notes stay during this visit
              only and are not graded.
            </p>
            <textarea
              id={`${id}-reflection`}
              className={`${INPUT} mt-3`}
              rows={4}
              maxLength={4000}
              value={notes[mode]}
              onChange={(event) =>
                setNotes((current) => ({
                  ...current,
                  [mode]: event.target.value,
                }))
              }
              aria-describedby={`${id}-reflection-help`}
            />
          </div>
        </section>
      ) : (
        <p className="panel p-5 text-sm leading-7 text-[#9fb6d0]">
          Reveal to compare exact finite calculations with an explicit argument for the whole known family.
          Rounded previews and drawings are not proofs.
        </p>
      )}
    </div>
  );
}
