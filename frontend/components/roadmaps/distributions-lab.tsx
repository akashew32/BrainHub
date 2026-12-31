"use client";

import { useId, useRef, useState, type ReactNode } from "react";
import {
  binomialDistribution,
  finiteDistribution,
  independentCopySum,
  parseDistributionNumber,
  parseDistributionProbability,
  parseDistributionTrials,
  parseDistributionWeight,
  transformedDistribution,
  type DistributionResult,
  type DistributionSummary,
  type DistributionTransform,
  type ExactDistributionValue,
} from "@/lib/distributions-lab";
import {
  DISTRIBUTION_MAX_ROWS,
  DISTRIBUTION_PRESETS,
  distributionPreset,
  type DistributionInput,
} from "@/lib/distributions-lab-types";

const FIELD =
  "mt-2 min-h-11 w-full min-w-0 rounded-lg border border-[#3b526d] bg-[#091421] px-3 py-2 text-base text-white outline-offset-4 focus:outline-2 focus:outline-[#8ccfff]";
type FieldKind = "value" | "weight" | "probability" | "quantile" | "trials";
function problem(source: string, kind: FieldKind = "value") {
  try {
    if (kind === "weight") parseDistributionWeight(source);
    else if (kind === "probability") parseDistributionProbability(source);
    else if (kind === "quantile") parseDistributionProbability(source, true);
    else if (kind === "trials") parseDistributionTrials(source);
    else parseDistributionNumber(source);
    return undefined;
  } catch (error) {
    return error instanceof Error ? error.message : "Finish this number or fraction.";
  }
}
function Value({ value }: { value: ExactDistributionValue }) {
  return (
    <span className="break-words [overflow-wrap:anywhere]">
      <strong>{value.exact}</strong>
      <span className="ml-2 text-xs text-[#9eb4cd]">≈ {Number(value.approximate.toPrecision(6))}</span>
    </span>
  );
}
function Field({
  id,
  label,
  value,
  onChange,
  help,
  kind = "value",
  optional = false,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  help?: string;
  kind?: FieldKind;
  optional?: boolean;
}) {
  const error = optional && !value.trim() ? undefined : problem(value, kind);
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="block text-sm font-medium">
        {label}
      </label>
      <input
        id={id}
        type="text"
        className={FIELD}
        value={value}
        maxLength={32}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={Boolean(error)}
        aria-describedby={[help, error ? `${id}-error` : undefined].filter(Boolean).join(" ") || undefined}
      />
      {error ? (
        <p id={`${id}-error`} className="mt-2 text-xs leading-6 text-[#edc49c]">
          {error}
        </p>
      ) : null}
    </div>
  );
}
function Law({
  title,
  law,
  tableOpen = false,
}: {
  title: string;
  law: DistributionSummary;
  tableOpen?: boolean;
}) {
  const id = useId();
  const table = (
    <div className="mt-4 max-w-full overflow-x-auto">
      <table className="w-full table-fixed text-left text-sm leading-7">
        <caption className="sr-only">
          {title}: exact positive-mass values, probabilities and cumulative probabilities
        </caption>
        <thead>
          <tr>
            <th scope="col" className="p-2">
              Value
            </th>
            <th scope="col" className="p-2">
              P(X=value)
            </th>
            <th scope="col" className="p-2">
              F(value)
            </th>
          </tr>
        </thead>
        <tbody>
          {law.points.map((point) => (
            <tr key={point.value.exact} className="border-t border-[#2d425a]">
              <th scope="row" className="p-2 align-top font-normal">
                <Value value={point.value} />
              </th>
              <td className="p-2 align-top">
                <Value value={point.probability} />
              </td>
              <td className="p-2 align-top">
                <Value value={point.cumulative} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
  return (
    <section
      aria-labelledby={`${id}-title`}
      className="min-w-0 space-y-4 rounded-xl border border-[#354a60] p-4 sm:p-5"
    >
      <h3 id={`${id}-title`} className="text-lg font-semibold">
        {title}
      </h3>
      <dl className="grid min-w-0 gap-4 sm:grid-cols-3">
        {[
          ["Mean E[X]", law.mean],
          ["Second moment E[X²]", law.secondMoment],
          ["Variance", law.variance],
        ].map(([label, value]) => (
          <div key={String(label)} className="min-w-0">
            <dt className="text-xs text-[#9eb4cd]">{String(label)}</dt>
            <dd className="mt-1">
              <Value value={value as ExactDistributionValue} />
            </dd>
          </div>
        ))}
      </dl>
      {tableOpen ? (
        table
      ) : (
        <details>
          <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm text-[#9bcfff] underline underline-offset-4">
            Show exact PMF and CDF
          </summary>
          {table}
        </details>
      )}
    </section>
  );
}
function Panel({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="panel min-w-0 space-y-5 p-5 sm:p-8">
      <h2 id={id} className="text-2xl font-semibold">
        {title}
      </h2>
      {children}
    </section>
  );
}
function Unavailable({ result }: { result: DistributionResult }) {
  return !result.ok ? (
    <p role="status" className="text-sm leading-7 text-[#edc49c]">
      {result.error} Your raw inputs are retained.
    </p>
  ) : null;
}

export function DistributionsLab({ initialPreset = "signed" }: { initialPreset?: string }) {
  const id = useId();
  const rowInputs = useRef(new Map<string, HTMLInputElement>());
  const initial = distributionPreset(initialPreset);
  const [rows, setRows] = useState<DistributionInput[]>(initial.rows);
  const [preset, setPreset] = useState(initial.id);
  const [nextId, setNextId] = useState(0);
  const [threshold, setThreshold] = useState("0"),
    [level, setLevel] = useState("1/2");
  const [prediction, setPrediction] = useState(""),
    [revealed, setRevealed] = useState(false),
    [feedback, setFeedback] = useState("");
  const [transform, setTransform] = useState<DistributionTransform>("square");
  const [first, setFirst] = useState("2"),
    [second, setSecond] = useState("1");
  const [transformShown, setTransformShown] = useState(false),
    [sumShown, setSumShown] = useState(false);
  const [trials, setTrials] = useState("4"),
    [success, setSuccess] = useState("1/3"),
    [z, setZ] = useState("1/2"),
    [binomialShown, setBinomialShown] = useState(false);
  const computed = finiteDistribution(rows, threshold, level);
  const mapped = transformedDistribution(rows, transform, first, second);
  const independent = independentCopySum(rows),
    doubled = transformedDistribution(rows, "affine", "2", "0");
  const binomial = binomialDistribution(trials, success, z);
  const predictionError = prediction.trim() ? problem(prediction) : undefined;
  function invalidateLaw() {
    setRevealed(false);
    setTransformShown(false);
    setSumShown(false);
    setPrediction("");
    setFeedback("");
  }
  function editRow(rowId: string, field: "value" | "weight", value: string) {
    setRows((current) => current.map((row) => (row.id === rowId ? { ...row, [field]: value } : row)));
    setPreset("custom");
    invalidateLaw();
  }
  function choosePreset(value: string) {
    const next = distributionPreset(value);
    setRows(next.rows);
    setPreset(next.id);
    invalidateLaw();
  }
  function removeRow(rowId: string) {
    const index = rows.findIndex((row) => row.id === rowId);
    if (rows.length <= 1 || index < 0) return;
    const destination = rows[index + 1] ?? rows[index - 1];
    rowInputs.current.get(destination.id)?.focus();
    setRows((current) => (current.length > 1 ? current.filter((row) => row.id !== rowId) : current));
    setPreset("custom");
    invalidateLaw();
  }
  function reveal() {
    if (!computed.ok || predictionError) return;
    setFeedback(
      prediction.trim()
        ? parseDistributionNumber(prediction).exact === computed.law.mean.exact
          ? "Your exact mean prediction agrees with this finite model."
          : "Your exact mean prediction differs. Compare each probability-weighted contribution with the displayed mean."
        : "The exact finite law is revealed. Make a prediction before the next experiment if you wish.",
    );
    setRevealed(true);
  }
  return (
    <div className="min-w-0 space-y-6">
      <p id={`${id}-scope`} className="text-sm leading-7 text-[#a6b7cc]">
        All values and weights define a stated finite experiment. Inputs and predictions stay in this visit
        and are lost on reload. Revealing a model does not save answers, scores, study time or mastery.
      </p>
      <Panel id={`${id}-finite`} title="Build a finite law">
        <p className="text-sm leading-7 text-[#a6b7cc]">
          Different input records can describe the same numerical value. Positive weights are normalized;
          equal values merge and zero-weight records contribute no positive-mass support.
        </p>
        <label className="block text-sm font-medium" htmlFor={`${id}-preset`}>
          Finite-law preset
          <select
            id={`${id}-preset`}
            className={FIELD}
            value={preset}
            onChange={(event) => choosePreset(event.target.value)}
          >
            <option value="custom" disabled>
              Custom edited law
            </option>
            {DISTRIBUTION_PRESETS.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
        <p id={`${id}-grammar`} className="text-xs leading-6 text-[#91a4bb]">
          Use decimals or fractions such as -1/2, with at most six digits per part. Values have magnitude at
          most 10,000; weights are nonnegative. A partial fraction is retained until completed. Up to{" "}
          {DISTRIBUTION_MAX_ROWS} records are allowed.
        </p>
        <div className="space-y-4">
          {rows.map((row, index) => (
            <fieldset key={row.id} className="min-w-0 rounded-lg border border-[#2d425a] p-3">
              <legend className="px-2 text-sm font-semibold">Record {index + 1}</legend>
              <div className="grid min-w-0 gap-3 sm:grid-cols-[1fr_1fr_auto]">
                {(["value", "weight"] as const).map((field) => {
                  const error = problem(row[field], field),
                    inputId = `${id}-${row.id}-${field}`;
                  return (
                    <div key={field} className="min-w-0">
                      <label htmlFor={inputId} className="text-sm">
                        {field === "value" ? "Value" : "Weight"} for record {index + 1}
                      </label>
                      <input
                        ref={
                          field === "value"
                            ? (element) => {
                                if (element) rowInputs.current.set(row.id, element);
                                else rowInputs.current.delete(row.id);
                              }
                            : undefined
                        }
                        id={inputId}
                        type="text"
                        className={FIELD}
                        maxLength={32}
                        value={row[field]}
                        onChange={(event) => editRow(row.id, field, event.target.value)}
                        aria-invalid={Boolean(error)}
                        aria-describedby={`${id}-grammar${error ? ` ${inputId}-error` : ""}`}
                      />
                      {error ? (
                        <p id={`${inputId}-error`} className="mt-2 text-xs leading-6 text-[#edc49c]">
                          {error}
                        </p>
                      ) : null}
                    </div>
                  );
                })}
                <button
                  type="button"
                  className="btn min-h-11 self-end"
                  disabled={rows.length <= 1}
                  onClick={() => removeRow(row.id)}
                  aria-label={`Remove record ${index + 1}`}
                >
                  Remove
                </button>
              </div>
            </fieldset>
          ))}
        </div>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            className="btn min-h-11"
            disabled={rows.length >= DISTRIBUTION_MAX_ROWS}
            onClick={() => {
              setRows((current) =>
                current.length < DISTRIBUTION_MAX_ROWS
                  ? [...current, { id: `new-${nextId}`, value: "0", weight: "1" }]
                  : current,
              );
              setNextId((value) => value + 1);
              setPreset("custom");
              invalidateLaw();
            }}
          >
            Add record
          </button>
          <button
            type="button"
            className="btn min-h-11"
            onClick={() => {
              choosePreset(initialPreset);
              setThreshold("0");
              setLevel("1/2");
            }}
          >
            Reset finite experiment
          </button>
        </div>
        <div className="grid min-w-0 gap-4 sm:grid-cols-2">
          <Field
            id={`${id}-threshold`}
            label="CDF threshold t (X ≤ t)"
            value={threshold}
            onChange={(value) => {
              setThreshold(value);
              setRevealed(false);
              setFeedback("");
            }}
            help={`${id}-grammar`}
          />
          <Field
            id={`${id}-quantile`}
            label="Lower-quantile level u (0 < u ≤ 1)"
            kind="quantile"
            value={level}
            onChange={(value) => {
              setLevel(value);
              setRevealed(false);
              setFeedback("");
            }}
            help={`${id}-grammar`}
          />
        </div>
        <Field
          id={`${id}-prediction`}
          label="Predict the exact mean (optional)"
          optional
          value={prediction}
          onChange={(value) => {
            setPrediction(value);
            setFeedback("");
          }}
          help={`${id}-prediction-help`}
        />
        <p id={`${id}-prediction-help`} className="text-xs leading-6 text-[#91a4bb]">
          Use an exact fraction or terminating decimal. This prediction is an experiment, with no grading
          credit.
        </p>
        <Unavailable result={computed} />
        <button
          type="button"
          className="btn btn-primary min-h-11"
          disabled={!computed.ok || Boolean(predictionError)}
          onClick={reveal}
        >
          Reveal PMF, CDF and moments
        </button>
        <p role="status" aria-atomic="true" className="text-sm leading-7 text-[#b7d4ef]">
          {feedback}
        </p>
        {revealed && computed.ok ? (
          <div className="space-y-4">
            <Law title="The finite random variable X" law={computed.law} tableOpen />
            <p className="break-words text-sm leading-7 [overflow-wrap:anywhere]">
              P(X ≤ {computed.law.threshold.exact}) = <strong>{computed.law.atOrBelow.exact}</strong>. The
              lower quantile at u={computed.law.quantileLevel.exact} is{" "}
              <strong>{computed.law.lowerQuantile.exact}</strong>: the first value where the inclusive CDF
              reaches u.
            </p>
            {computed.law.pgf.available ? (
              <p className="break-words text-sm leading-7 [overflow-wrap:anywhere]">
                This count law has G(1/2) = <strong>{computed.law.pgf.value.exact}</strong> and second
                factorial moment E[X(X−1)] = <strong>{computed.law.pgf.factorialSecond.exact}</strong>. The
                ordinary second moment additionally includes E[X]. For this complete finite nonnegative
                integer support, the positive-level tail sum Σ P(X ≥ k) equals{" "}
                <strong>{computed.law.pgf.tailSum.exact}</strong>, agreeing with E[X].
              </p>
            ) : (
              <p className="text-sm leading-7 text-[#a6b7cc]">{computed.law.pgf.reason}</p>
            )}
          </div>
        ) : null}
      </Panel>
      <Panel id={`${id}-transform`} title="Transform values before averaging">
        <p className="text-sm leading-7 text-[#a6b7cc]">
          Predict which values will merge under the selected rule. The same probability mass follows each
          input value; only after the transformation do equal outputs combine.
        </p>
        <label className="block text-sm font-medium" htmlFor={`${id}-rule`}>
          Transformation rule
          <select
            id={`${id}-rule`}
            className={FIELD}
            value={transform}
            onChange={(event) => {
              setTransform(event.target.value as DistributionTransform);
              setTransformShown(false);
            }}
          >
            <option value="square">Y = X²</option>
            <option value="affine">Y = aX + b</option>
            <option value="cap">Y = min(X, c)</option>
          </select>
        </label>
        {transform !== "square" ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              id={`${id}-first`}
              label={transform === "affine" ? "Scale a" : "Cap c"}
              value={first}
              onChange={(value) => {
                setFirst(value);
                setTransformShown(false);
              }}
            />
            {transform === "affine" ? (
              <Field
                id={`${id}-second`}
                label="Shift b"
                value={second}
                onChange={(value) => {
                  setSecond(value);
                  setTransformShown(false);
                }}
              />
            ) : null}
          </div>
        ) : null}
        <Unavailable result={mapped} />
        <button
          type="button"
          className="btn min-h-11"
          disabled={!mapped.ok}
          onClick={() => setTransformShown(true)}
        >
          Reveal transformed law
        </button>
        {transformShown && mapped.ok ? (
          <div className="space-y-4">
            <Law title="The transformed random variable Y" law={mapped.law} />
            <p className="text-sm leading-7 text-[#a6b7cc]">
              Compare E[Y] with the selected transformation of E[X]. Equality for an affine rule does not
              establish equality for nonlinear transformations such as squaring or capping.
            </p>
          </div>
        ) : null}
      </Panel>
      <Panel id={`${id}-sum`} title="Independent copies or one repeated realization">
        <p className="text-sm leading-7 text-[#a6b7cc]">
          Predict the spread of X+X′ when X′ is an independent copy, then compare it with 2X using the same
          realized value twice. Their means agree; the joint assumptions determine their variances.
        </p>
        <Unavailable result={independent} />
        <button
          type="button"
          className="btn min-h-11"
          disabled={!independent.ok || !doubled.ok}
          onClick={() => setSumShown(true)}
        >
          Compare the two sum laws
        </button>
        {sumShown && independent.ok && doubled.ok ? (
          <div className="space-y-4">
            <Law title="Two independent draws: X + X′" law={independent.law} />
            <Law title="Twice one realized draw: 2X" law={doubled.law} />
            <p className="text-sm leading-7 text-[#a6b7cc]">
              Independent pairs use product probabilities for every ordered pair of outcomes. Repeating the
              same realization gives identical terms; for nonconstant X their correlation is one. A constant X
              has zero variance in both experiments.
            </p>
          </div>
        ) : null}
      </Panel>
      <Panel id={`${id}-binomial`} title="Build an exact binomial law">
        <p className="text-sm leading-7 text-[#a6b7cc]">
          This model uses a fixed number of independent trials with the same success probability. Zero trials
          and success probabilities zero or one are valid. It is an exact finite law; an infinite waiting-time
          or Poisson law needs its own model.
        </p>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field
            id={`${id}-trials`}
            label="Number of trials n (0–12)"
            kind="trials"
            value={trials}
            onChange={(value) => {
              setTrials(value);
              setBinomialShown(false);
            }}
          />
          <Field
            id={`${id}-success`}
            label="Success probability p"
            kind="probability"
            value={success}
            onChange={(value) => {
              setSuccess(value);
              setBinomialShown(false);
            }}
          />
          <Field
            id={`${id}-z`}
            label="PGF input z (0–1)"
            kind="probability"
            value={z}
            onChange={(value) => {
              setZ(value);
              setBinomialShown(false);
            }}
          />
        </div>
        <Unavailable result={binomial} />
        <button
          type="button"
          className="btn min-h-11"
          disabled={!binomial.ok}
          onClick={() => setBinomialShown(true)}
        >
          Reveal binomial law and PGF
        </button>
        {binomialShown && binomial.ok ? (
          <div className="space-y-4">
            <Law title="The independent-trial success count" law={binomial.law} />
            {binomial.law.pgf.available ? (
              <p className="break-words text-sm leading-7 [overflow-wrap:anywhere]">
                G({binomial.law.pgf.at.exact}) = <strong>{binomial.law.pgf.value.exact}</strong>. E[N(N−1)] ={" "}
                <strong>{binomial.law.pgf.factorialSecond.exact}</strong>; add E[N] to obtain E[N²]. The table
                is built by combining one independent Bernoulli trial at a time. Its complete positive-level
                tail sum equals <strong>{binomial.law.pgf.tailSum.exact}</strong>, also E[N].
              </p>
            ) : null}
          </div>
        ) : null}
      </Panel>
    </div>
  );
}
