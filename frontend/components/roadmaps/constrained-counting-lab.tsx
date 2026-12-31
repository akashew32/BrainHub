"use client";

import { useId, useRef, useState, type ReactNode } from "react";
import { MathText } from "@/components/roadmaps/math-text";
import {
  analyzeBoundedCompositions,
  analyzeCapacityThreshold,
  analyzeMarkedIncidences,
  compareCountPrediction,
  ConstrainedCountingError,
  COUNT_WITNESS_LIMIT,
  type CapacityResult,
  type CompositionResult,
  type CountPrediction,
  type ConstrainedCountingResult,
  type IncidenceResult,
} from "@/lib/constrained-counting-lab";
import {
  constrainedCountingDefaults,
  CONSTRAINED_COUNTING_MODES,
  COUNT_ENTRY_LENGTH,
  COUNT_MAX_BOXES,
  COUNT_MODE_INFO,
  COUNT_PREDICTION_LENGTH,
  type ConstrainedCountingMode,
} from "@/lib/constrained-counting-lab-types";

const controlClass = "input mt-2 min-h-11 w-full min-w-0 text-base";
const countClass = "font-mono [overflow-wrap:anywhere]";
function Vector({ values }: { values: readonly number[] }) {
  return <code className={countClass}>[{values.join(", ")}]</code>;
}
function ExactTable({
  name,
  caption,
  columns,
  rows,
}: {
  name: string;
  caption: string;
  columns: string[];
  rows: ReactNode[][];
}) {
  return (
    <div
      className="min-w-0 overflow-x-auto rounded-xl border border-[#3e4658] p-3"
      role="region"
      aria-label={name}
      tabIndex={0}
    >
      <table className="w-full min-w-[30rem] border-separate border-spacing-2 text-left text-sm leading-7">
        <caption className="mb-2 text-left text-sm leading-7 text-[#b7c9df]">{caption}</caption>
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column} scope="col" className="px-2 font-semibold">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {row.map((cell, j) =>
                j === 0 ? (
                  <th
                    key={j}
                    scope="row"
                    className="max-w-xs rounded bg-[#101c2b] p-2 font-normal [overflow-wrap:anywhere]"
                  >
                    {cell}
                  </th>
                ) : (
                  <td key={j} className="max-w-xs rounded bg-[#101c2b] p-2 [overflow-wrap:anywhere]">
                    {cell}
                  </td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
function SampleNotice({ complete, shown }: { complete: boolean; shown: number }) {
  return (
    <p className="text-sm leading-7 text-[#a8b9cf]">
      {complete
        ? `All ${shown} objects are listed.`
        : `Showing the first ${shown} objects only, with a limit of ${COUNT_WITNESS_LIMIT}.`}{" "}
      The exact total comes from the counting methods; a partial list alone is not a completeness proof.
    </p>
  );
}

function CompositionEvidence({ value }: { value: CompositionResult }) {
  return (
    <div className="min-w-0 space-y-5">
      <p>
        Exact feasible allocation count: <code className={countClass}>{value.count}</code>.
      </p>
      <p className="text-sm leading-7 text-[#a8b9cf]">
        Positions are labeled and the units are identical. Each vector has sum {value.total}; individual
        bounds belong to its coordinates. This does not count placements of separately labeled units.
      </p>
      {value.emptyRange !== null ? (
        <p className="rounded-lg border border-[#745e39] p-3 leading-7">
          Position {value.emptyRange} has its lower bound greater than its upper bound, so that coordinate has
          no allowed integer value and the allocation set is empty. The shifted-capacity DP and
          inclusion–exclusion formula are not applied to a negative capacity.
        </p>
      ) : (
        <>
          <p>
            Subtract the lower bounds <Vector values={value.bounds.map((bound) => bound.lower)} />. Their sum
            is {value.lowerSum}, leaving translated total <strong>{value.translatedTotal}</strong> and
            nonnegative capacities <Vector values={value.bounds.map((bound) => bound.upper - bound.lower)} />.
          </p>
          <p className="text-sm leading-7 text-[#a8b9cf]">
            {value.translatedTotal < 0
              ? "The translated total is negative, so no nonnegative vector can reach it; every inclusion–exclusion residual is also negative."
              : "The dynamic program counts bounded prefixes at each subtotal, while inclusion–exclusion counts unrestricted shifted vectors and corrects every simultaneous capacity violation."}
          </p>
          <p>
            <strong>Dynamic program:</strong> <code className={countClass}>{value.dpCount}</code>.{" "}
            <strong>Inclusion–exclusion:</strong> <code className={countClass}>{value.inclusionCount}</code>.
            The exact results agree.
          </p>
          <div className="rounded-lg bg-[#101c2b] p-4 leading-8 text-[#b8cbe1]">
            <MathText>{String.raw`For translated coordinates, $D_i(s)=\sum_{v=0}^{\min(c_i,s)}D_{i-1}(s-v)$, starting with $D_0(0)=1$ and zero at other subtotals. A selected violation at position i forces $c_i+1$ units before the remaining unrestricted vector is counted.`}</MathText>
          </div>
          {value.prefixCounts.length ? (
            <details className="rounded-xl border border-[#3e4658] p-4">
              <summary className="min-h-11 cursor-pointer font-semibold">
                Inspect dynamic-program prefix counts
              </summary>
              <div className="mt-3">
                <ExactTable
                  name="Dynamic program prefix counts, horizontally scrollable"
                  caption={`Ways that only the first i translated coordinates sum to the fixed subtotal ${value.translatedTotal}; only the final row uses every position.`}
                  columns={["Positions used i", "Ways at the fixed subtotal"]}
                  rows={value.prefixCounts.map((count, i) => [
                    i,
                    <code key={i} className={countClass}>
                      {count}
                    </code>,
                  ])}
                />
              </div>
            </details>
          ) : null}
          <details className="rounded-xl border border-[#3e4658] p-4">
            <summary className="min-h-11 cursor-pointer font-semibold">
              Inspect every inclusion–exclusion intersection
            </summary>
            <div className="mt-3 space-y-3">
              <p className="text-sm leading-7 text-[#a8b9cf]">
                For a chosen set of violations, remove each position&apos;s first forbidden amount. A negative
                residual contributes zero. The empty selection is the unrestricted count.
              </p>
              <ExactTable
                name="Inclusion–exclusion intersections, horizontally scrollable"
                caption="Every selected violation set is included, even when its intersection is empty."
                columns={["Violating positions", "Forced excess", "Residual", "Sign", "Intersection count"]}
                rows={value.terms.map((term, i) => [
                  term.boxes.length ? term.boxes.join(", ") : "None",
                  term.shift,
                  term.remaining,
                  term.sign,
                  <code key={i} className={countClass}>
                    {term.count}
                  </code>,
                ])}
              />
            </div>
          </details>
        </>
      )}
      <h4 className="text-lg font-semibold">Allocation witnesses</h4>
      <SampleNotice complete={value.sampleComplete} shown={value.witnesses.length} />
      {value.witnesses.length ? (
        <ol className="grid gap-2 sm:grid-cols-2" aria-label="Feasible allocation witnesses">
          {value.witnesses.map((witness, i) => (
            <li key={i} className="rounded-lg bg-[#101c2b] p-3">
              <Vector values={witness} />
            </li>
          ))}
        </ol>
      ) : (
        <p>No feasible allocation vector exists.</p>
      )}
    </div>
  );
}

function IncidenceEvidence({ value }: { value: IncidenceResult }) {
  return (
    <div className="min-w-0 space-y-5">
      <p>
        Exact marked-subset incidence count: <code className={countClass}>{value.count}</code>.
      </p>
      <p className="leading-8">
        The universe {value.universe === 0 ? "is empty" : `has labels 1 through ${value.universe}`}, and the
        marked set {value.marked === 0 ? "is empty" : `has labels 1 through ${value.marked}`}. An object is a
        pair (S, x), where S has {value.subsetSize} labels and x is a marked label inside S. A subset
        containing j marked labels contributes j distinct pairs.
      </p>
      <p>
        <strong>Choose the marked label first:</strong>{" "}
        <code className={countClass}>{value.markFirstCount}</code>.{" "}
        <strong>Group by marked labels in the subset:</strong>{" "}
        <code className={countClass}>{value.subsetFirstCount}</code>. The exact results agree.
      </p>
      {value.subsetSize === 0 || value.subsetSize > value.universe ? (
        <p className="text-sm leading-7 text-[#a8b9cf]">
          {value.subsetSize === 0
            ? "The empty subset contains no possible distinguished member, so there are no incidences. This boundary is handled without evaluating a negative-index binomial."
            : "The requested subset size exceeds the universe, so there are no such subsets and no incidences."}
        </p>
      ) : (
        <div className="rounded-lg bg-[#101c2b] p-4 leading-8 text-[#b8cbe1]">
          <MathText>{String.raw`Choose the marked label in m ways and its remaining companions in $\binom{n-1}{k-1}$ ways. Alternatively choose j marked and k-j unmarked labels, then one of those j marked members: $m\binom{n-1}{k-1}=\sum_j j\binom mj\binom{n-m}{k-j}$. These count the same labeled pairs, not two different object sets.`}</MathText>
        </div>
      )}
      <ExactTable
        name="Subset membership groups, horizontally scrollable"
        caption="Each row groups subsets by the number j of marked labels they contain; multiply by j to count their distinct distinguished members."
        columns={["Marked labels j", "Subsets in this group", "Marked pairs from the group"]}
        rows={value.rows.map((row) => [
          row.markedInside,
          <code key="subsets" className={countClass}>
            {row.subsets}
          </code>,
          <code key="incidences" className={countClass}>
            {row.incidences}
          </code>,
        ])}
      />
      <h4 className="text-lg font-semibold">Actual incidence witnesses</h4>
      <SampleNotice complete={value.sampleComplete} shown={value.witnesses.length} />
      {value.witnesses.length ? (
        <ol className="space-y-3" aria-label="Marked-subset witnesses">
          {value.witnesses.map((witness, i) => (
            <li key={i} className="rounded-lg bg-[#101c2b] p-3 leading-7">
              S = <Vector values={witness.subset} />; distinguished marked label x ={" "}
              <strong>{witness.markedLabel}</strong>. This subset has {witness.markedInside} marked labels, so
              this pair belongs to row j = {witness.markedInside} above.
            </li>
          ))}
        </ol>
      ) : (
        <p>No marked-subset pair exists for these parameters.</p>
      )}
    </div>
  );
}

function CapacityEvidence({ value }: { value: CapacityResult }) {
  return (
    <div className="space-y-5">
      <p>
        Least object count forcing a capacity violation: <code className={countClass}>{value.count}</code>.
      </p>
      <p className="leading-8">
        Category capacities are <Vector values={value.capacities} />, with total {value.capacitySum}. An
        arbitrary placement avoiding every violation has at most that many objects. Therefore {value.count}{" "}
        objects force some category to exceed its own capacity, for every placement.
      </p>
      <section className="space-y-3 rounded-xl border border-[#456149] p-4" aria-label="Sharpness witness">
        <h4 className="font-semibold">An attaining counterexample just below the threshold</h4>
        <p>
          Place exactly <Vector values={value.justBelow} /> objects in the categories. This uses{" "}
          {value.capacitySum} objects and exceeds no capacity.
        </p>
        <p className="text-sm leading-7 text-[#a8b9cf]">
          Together the universal bound and this allowed smaller placement prove the threshold is least. The
          assumption is that all category placements are allowed; additional placement restrictions can change
          a least threshold.
        </p>
      </section>
      <h4 className="text-lg font-semibold">Inspect the chosen total N = {value.objects}</h4>
      <p>
        {value.forced
          ? "A capacity violation is unavoidable at this total."
          : "A placement avoiding every capacity violation exists at this total."}
      </p>
      <p>
        Capacity-respecting load vectors at this N, counted by exact DP:{" "}
        <code className={countClass}>{value.avoidingLoadCount}</code>.
      </p>
      <p className="text-sm leading-7 text-[#a8b9cf]">
        The DP counts integer load vectors, not assignments of separately labeled objects. The pigeonhole
        guarantee applies to every placement regardless of object labels.
      </p>
      {value.inspectedAvoiding ? (
        <p>
          One avoiding load vector: <Vector values={value.inspectedAvoiding} />. Each coordinate stays at or
          below its capacity.
        </p>
      ) : null}
      {value.inspectedViolation ? (
        <p>
          One example at this forced total is <Vector values={value.inspectedViolation} />. This example
          exhibits a violation; unavoidability follows from the total-capacity argument above, rather than
          from this single example.
        </p>
      ) : null}
    </div>
  );
}

function fieldLabel(field?: string) {
  const lower = /^composition-(lower|upper)-(\d)$/.exec(field ?? "");
  if (lower) return `Position ${Number(lower[2]) + 1} ${lower[1]} bound`;
  const capacity = /^capacity-(\d)$/.exec(field ?? "");
  if (capacity) return `Category ${Number(capacity[1]) + 1} capacity`;
  return (
    (
      {
        "composition-total": "Allocation total",
        "composition-boxes": "Number of labeled positions",
        "incidence-universe": "Universe size n",
        "incidence-size": "Subset size k",
        "incidence-marked": "Marked labels m",
        "capacity-objects": "Inspected total N",
        "capacity-boxes": "Number of labeled categories",
        prediction: "Prediction",
      } as Record<string, string>
    )[field ?? ""] ?? "Experiment"
  );
}

export function ConstrainedCountingLab({
  initialMode = "compositions",
}: {
  initialMode?: ConstrainedCountingMode;
}) {
  const selected = CONSTRAINED_COUNTING_MODES.includes(initialMode) ? initialMode : "compositions";
  const defaults = constrainedCountingDefaults(),
    id = useId();
  const [mode, setMode] = useState<ConstrainedCountingMode>(selected);
  const [composition, setComposition] = useState(() => defaults.compositions);
  const [incidence, setIncidence] = useState(() => defaults.incidences);
  const [capacity, setCapacity] = useState(() => defaults.pigeonhole);
  const [predictions, setPredictions] = useState<Record<ConstrainedCountingMode, string>>({
    compositions: "",
    incidences: "",
    pigeonhole: "",
  });
  const prediction = predictions[mode];
  function setPrediction(raw: string) {
    setPredictions((previous) => ({ ...previous, [mode]: raw }));
  }
  const [reflection, setReflection] = useState("");
  const [revealed, setRevealed] = useState<{
    analysis: ConstrainedCountingResult;
    prediction: CountPrediction;
  } | null>(null);
  const [error, setError] = useState<{ message: string; field?: string } | null>(null);
  const fields = useRef<Record<string, HTMLInputElement | HTMLSelectElement | null>>({});
  const revealButton = useRef<HTMLButtonElement>(null);
  function invalidate() {
    setRevealed(null);
    setError(null);
  }
  function change(action: () => void) {
    action();
    invalidate();
  }
  function reset() {
    const fresh = constrainedCountingDefaults();
    if (mode === "compositions") setComposition(fresh.compositions);
    else if (mode === "incidences") setIncidence(fresh.incidences);
    else setCapacity(fresh.pigeonhole);
    setPrediction("");
    invalidate();
  }
  function reveal() {
    try {
      const analysis =
        mode === "compositions"
          ? analyzeBoundedCompositions({
              total: composition.total,
              bounds: Array.from({ length: composition.boxes }, (_, i) => ({
                lower: composition.lower[i],
                upper: composition.upper[i],
              })),
            })
          : mode === "incidences"
            ? analyzeMarkedIncidences(incidence)
            : analyzeCapacityThreshold({
                objects: capacity.objects,
                capacities: capacity.capacities.slice(0, capacity.boxes),
              });
      setRevealed({ analysis, prediction: compareCountPrediction(prediction, analysis.count) });
      setError(null);
    } catch (cause) {
      const problem =
        cause instanceof ConstrainedCountingError
          ? { message: cause.message, field: cause.field }
          : {
              message:
                "This exact experiment could not be counted. Try a smaller value or reset the example; your text is unchanged.",
            };
      setError(problem);
      setRevealed(null);
      if ("field" in problem && problem.field) fields.current[problem.field]?.focus();
    }
  }
  function input(field: string, label: string, value: string, update: (value: string) => void) {
    return (
      <label className="block min-w-0 text-sm leading-6 text-[#bbcee2]" htmlFor={`${id}-${field}`}>
        {label}
        <input
          id={`${id}-${field}`}
          ref={(element) => {
            fields.current[field] = element;
          }}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          spellCheck={false}
          maxLength={COUNT_ENTRY_LENGTH}
          className={`${controlClass} font-mono`}
          value={value}
          onChange={(event) => change(() => update(event.target.value))}
          aria-invalid={error?.field === field || undefined}
          aria-describedby={error?.field === field ? `${id}-error` : `${id}-entry-help`}
        />
      </label>
    );
  }
  function countSelect(field: string, label: string, value: number, update: (value: number) => void) {
    return (
      <label className="block text-sm leading-6 text-[#bbcee2]" htmlFor={`${id}-${field}`}>
        {label}
        <select
          id={`${id}-${field}`}
          ref={(element) => {
            fields.current[field] = element;
          }}
          className={controlClass}
          value={value}
          onChange={(event) => change(() => update(Number(event.target.value)))}
          aria-invalid={error?.field === field || undefined}
          aria-describedby={error?.field === field ? `${id}-error` : `${id}-entry-help`}
        >
          {Array.from({ length: COUNT_MAX_BOXES }, (_, i) => i + 1).map((size) => (
            <option key={size} value={size}>
              {size}
            </option>
          ))}
        </select>
      </label>
    );
  }
  return (
    <div className="min-w-0 space-y-6">
      <section className="panel min-w-0 space-y-6 p-5 sm:p-7" aria-labelledby={`${id}-editor-title`}>
        <h2 id={`${id}-editor-title`} className="text-2xl font-semibold">
          Build a finite counting experiment
        </h2>
        <label className="block text-sm leading-6 text-[#bbcee2]" htmlFor={`${id}-mode`}>
          Counting experiment
          <select
            id={`${id}-mode`}
            value={mode}
            className={controlClass}
            onChange={(event) =>
              change(() =>
                setMode(
                  CONSTRAINED_COUNTING_MODES.find((value) => value === event.target.value) ?? "compositions",
                ),
              )
            }
          >
            {CONSTRAINED_COUNTING_MODES.map((value) => (
              <option key={value} value={value}>
                {COUNT_MODE_INFO[value].title}
              </option>
            ))}
          </select>
        </label>
        <p id={`${id}-entry-help`} className="text-sm leading-7 text-[#a8b9cf]">
          Use complete nonnegative integers in the stated ranges, with at most three digits per entry.
          Fractions, decimals and expressions are not used. Raw fields stay as typed, including hidden fields
          when you resize or switch experiments. Prediction drafts stay with their experiment; editing or
          switching hides the previous analysis and comparison.
        </p>
        <h3 className="text-xl font-semibold">{COUNT_MODE_INFO[mode].title}</h3>
        {mode === "compositions" ? (
          <>
            <p className="text-sm leading-7 text-[#a8b9cf]">
              Allocate identical units to labeled positions, with an individual lower and upper integer bound.
              A lower bound greater than its upper bound describes an empty feasible set.
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              {input("composition-total", "Units to allocate (0–120)", composition.total, (total) =>
                setComposition((previous) => ({ ...previous, total })),
              )}
              {countSelect("composition-boxes", "Labeled allocation positions", composition.boxes, (boxes) =>
                setComposition((previous) => ({ ...previous, boxes })),
              )}
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {Array.from({ length: composition.boxes }, (_, i) => (
                <fieldset key={i} className="min-w-0 space-y-3 rounded-xl border border-[#3e4658] p-4">
                  <legend className="px-1 font-semibold">Position {i + 1}</legend>
                  {input(
                    `composition-lower-${i}`,
                    `Position ${i + 1} lower bound (0–120)`,
                    composition.lower[i],
                    (value) =>
                      setComposition((previous) => ({
                        ...previous,
                        lower: previous.lower.map((entry, j) => (j === i ? value : entry)),
                      })),
                  )}
                  {input(
                    `composition-upper-${i}`,
                    `Position ${i + 1} upper bound (0–120)`,
                    composition.upper[i],
                    (value) =>
                      setComposition((previous) => ({
                        ...previous,
                        upper: previous.upper.map((entry, j) => (j === i ? value : entry)),
                      })),
                  )}
                </fieldset>
              ))}
            </div>
          </>
        ) : mode === "incidences" ? (
          <>
            <p className="text-sm leading-7 text-[#a8b9cf]">
              Labels are 1 through n; the marked labels are 1 through m. Count pairs (S, x), with S a
              k-element subset and x a marked member of S. The marked count cannot exceed n.
            </p>
            <div className="grid gap-4 sm:grid-cols-3">
              {input("incidence-universe", "Universe size n (0–60)", incidence.universe, (universe) =>
                setIncidence((previous) => ({ ...previous, universe })),
              )}
              {input("incidence-size", "Subset size k (0–60)", incidence.subsetSize, (subsetSize) =>
                setIncidence((previous) => ({ ...previous, subsetSize })),
              )}
              {input("incidence-marked", "Marked labels m (0–n)", incidence.marked, (marked) =>
                setIncidence((previous) => ({ ...previous, marked })),
              )}
            </div>
          </>
        ) : (
          <>
            <p className="text-sm leading-7 text-[#a8b9cf]">
              All placements into these labeled categories are allowed. A violation means a category holds
              more than its own stated capacity. Predict the least forcing total, then inspect a chosen total
              N.
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              {input("capacity-objects", "Inspect total N (0–800)", capacity.objects, (objects) =>
                setCapacity((previous) => ({ ...previous, objects })),
              )}
              {countSelect("capacity-boxes", "Labeled capacity categories", capacity.boxes, (boxes) =>
                setCapacity((previous) => ({ ...previous, boxes })),
              )}
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              {Array.from({ length: capacity.boxes }, (_, i) => (
                <div key={i}>
                  {input(
                    `capacity-${i}`,
                    `Category ${i + 1} capacity (0–120)`,
                    capacity.capacities[i],
                    (value) =>
                      setCapacity((previous) => ({
                        ...previous,
                        capacities: previous.capacities.map((entry, j) => (j === i ? value : entry)),
                      })),
                  )}
                </div>
              ))}
            </div>
          </>
        )}
        <label className="block text-sm leading-6 text-[#bbcee2]" htmlFor={`${id}-prediction`}>
          {COUNT_MODE_INFO[mode].prediction}
          <input
            id={`${id}-prediction`}
            ref={(element) => {
              fields.current.prediction = element;
            }}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            maxLength={COUNT_PREDICTION_LENGTH}
            className={`${controlClass} font-mono`}
            value={prediction}
            disabled={revealed !== null}
            onChange={(event) => {
              setPrediction(event.target.value);
              setError((previous) => (previous?.field === "prediction" ? null : previous));
            }}
            aria-invalid={error?.field === "prediction" || undefined}
            aria-describedby={error?.field === "prediction" ? `${id}-error` : `${id}-prediction-help`}
          />
        </label>
        <p id={`${id}-prediction-help`} className="text-xs leading-6 text-[#91a4bb]">
          Enter a nonnegative whole count with at most 24 digits, or leave blank. Predict before revealing;
          comparing a prediction records no score or learning credit.
        </p>
        <div className="flex flex-wrap gap-3">
          <button ref={revealButton} type="button" className="btn btn-primary min-h-11" onClick={reveal}>
            Reveal exact count and witnesses
          </button>
          <button
            type="button"
            className="btn min-h-11"
            disabled={!revealed}
            onClick={() => {
              setRevealed(null);
              setError(null);
              revealButton.current?.focus();
            }}
          >
            Hide counting analysis
          </button>
          <button type="button" className="btn min-h-11" onClick={reset}>
            Reset current experiment
          </button>
        </div>
        <p className="text-xs leading-6 text-[#91a4bb]">
          Reset reloads this experiment&apos;s default inputs and clears its prediction. Other
          experiments&apos; raw fields and your reflection remain during this visit. Closing or reloading can
          discard the lab&apos;s entries; no saved lesson notes are changed.
        </p>
        {error ? (
          <p
            id={`${id}-error`}
            role="alert"
            className="rounded-lg border border-[#795046] p-3 text-sm leading-7 text-[#f2c4b6]"
          >
            {fieldLabel(error.field)}: {error.message}
          </p>
        ) : null}
      </section>
      {revealed ? (
        <section className="panel min-w-0 space-y-6 p-5 sm:p-7" aria-labelledby={`${id}-analysis-title`}>
          <h2 id={`${id}-analysis-title`} className="text-2xl font-semibold">
            Exact counting analysis
          </h2>
          <div
            role="status"
            aria-live="polite"
            className="rounded-lg bg-[#17251d] p-4 text-sm leading-7 text-[#bee0c9]"
          >
            <p>
              {COUNT_MODE_INFO[revealed.analysis.mode].title}:{" "}
              <code className={countClass}>{revealed.analysis.count}</code>.
            </p>
            {revealed.prediction.kind === "compared" ? (
              <p>
                Your prediction {revealed.prediction.raw}{" "}
                {revealed.prediction.agrees
                  ? "agrees with the exact result."
                  : "differs from the exact result; inspect the witnesses and decompositions below."}
              </p>
            ) : (
              <p>No prediction was entered; the exact model is shown without a score.</p>
            )}
          </div>
          {revealed.analysis.mode === "compositions" ? (
            <CompositionEvidence value={revealed.analysis} />
          ) : revealed.analysis.mode === "incidences" ? (
            <IncidenceEvidence value={revealed.analysis} />
          ) : (
            <CapacityEvidence value={revealed.analysis} />
          )}
        </section>
      ) : null}
      <section className="panel space-y-3 p-5 sm:p-7" aria-labelledby={`${id}-reflection-title`}>
        <h2 id={`${id}-reflection-title`} className="text-xl font-semibold">
          Explain the count
        </h2>
        <p className="text-sm leading-7 text-[#a8b9cf]">{COUNT_MODE_INFO[mode].reflection}</p>
        <label htmlFor={`${id}-reflection`} className="block text-sm leading-7 text-[#bbcee2]">
          Your counting explanation
        </label>
        <textarea
          id={`${id}-reflection`}
          maxLength={2000}
          className="input min-h-32 w-full resize-y leading-7"
          value={reflection}
          onChange={(event) => setReflection(event.target.value)}
        />
        <p className="text-xs leading-6 text-[#91a4bb]">
          This reflection stays only during this visit, including while switching or resetting experiments. It
          is neither a graded proof nor a saved note.
        </p>
      </section>
    </div>
  );
}
