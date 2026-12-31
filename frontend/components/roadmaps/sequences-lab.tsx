"use client";

import { useId, useRef, useState } from "react";
import { MathText } from "@/components/roadmaps/math-text";
import {
  periodicSequence,
  sequenceCertificates,
  sequencePrediction,
  seriesExperiment,
  SequenceLabError,
  type CertificateResult,
  type PeriodicResult,
  type SeriesResult,
  type SequenceValue,
} from "@/lib/sequences-lab";
import {
  CERTIFICATE_PRESETS,
  PERIODIC_PRESETS,
  DEFAULT_SERIES,
  type CertificateInput,
  type PeriodicInput,
  type SeriesInput,
  type SequenceLabMode,
} from "@/lib/sequences-lab-types";

const FIELD = "input mt-2 min-h-11 w-full min-w-0 text-base";
const modes = [
  { id: "certificates", label: "Limit and Cauchy certificates" },
  { id: "branches", label: "Periodic branches and tail bounds" },
  { id: "series", label: "Series and summability" },
] as const;
type Problem = { message: string; field?: string };
function V({ value }: { value: SequenceValue }) {
  return <code className="break-words font-mono [overflow-wrap:anywhere]">{value.exact}</code>;
}
function initialPeriodic(index = 0): PeriodicInput {
  const p = PERIODIC_PRESETS[index];
  return {
    bases: Array.from({ length: 4 }, (_, i) => p.bases[i] ?? "0"),
    coefficient: p.coefficient,
    prefix: p.prefix,
    tail: p.tail,
    branch: p.branch,
    selected: p.selected,
  };
}
function PrefixPlot({
  points,
  title,
}: {
  points: Array<{ index: string; value: SequenceValue }>;
  title: string;
}) {
  const id = useId(),
    values = points.map((point) => point.value.approximate),
    minimum = Math.min(...values),
    maximum = Math.max(...values),
    padding = maximum === minimum ? 1 : (maximum - minimum) / 10,
    low = minimum - padding,
    high = maximum + padding;
  const x = (index: number) => 40 + (points.length === 1 ? 210 : (420 * index) / (points.length - 1)),
    y = (value: number) => 180 - (150 * (value - low)) / (high - low);
  return (
    <figure className="min-w-0 space-y-3">
      <svg
        className="h-auto w-full max-w-3xl rounded-xl border border-[#334962] bg-[#0a1422]"
        viewBox="0 0 500 220"
        role="img"
        aria-labelledby={`${id}-title`}
        aria-describedby={`${id}-description`}
      >
        <title id={`${id}-title`}>{title}</title>
        <desc id={`${id}-description`}>
          A finite set of approximate dots. The exact values are in the accompanying table. These dots do not
          prove a limit or an infinite-tail claim.
        </desc>
        <path d="M35 20 V185 H470" fill="none" stroke="#8397ad" />
        {points.map((point, index) => (
          <circle key={point.index} cx={x(index)} cy={y(point.value.approximate)} r="4" fill="#8ccfff">
            <title>
              Index {point.index}: {point.value.exact}
            </title>
          </circle>
        ))}
        <text x="40" y="205" fill="#a7b9ce" fontSize="12">
          index {points[0].index}
        </text>
        {points.length > 1 ? (
          <text x="460" y="205" textAnchor="end" fill="#a7b9ce" fontSize="12">
            index {points.at(-1)!.index}
          </text>
        ) : null}
      </svg>
      <figcaption className="text-xs leading-6 text-[#91a4bb]">
        Only the displayed finite prefix is sampled. Coordinates on the drawing are approximate; exact
        rational values and separately proved family conclusions appear below.
      </figcaption>
    </figure>
  );
}

export function SequencesLab({ initialMode = "certificates" }: { initialMode?: SequenceLabMode }) {
  const id = useId(),
    validMode = modes.some((item) => item.id === initialMode) ? initialMode : "certificates";
  const [mode, setMode] = useState<SequenceLabMode>(validMode),
    [cert, setCert] = useState<CertificateInput>(() => ({ ...CERTIFICATE_PRESETS[0] })),
    [certPreset, setCertPreset] = useState("0");
  const [periodic, setPeriodic] = useState<PeriodicInput>(() => initialPeriodic()),
    [period, setPeriod] = useState<number>(3),
    [periodPreset, setPeriodPreset] = useState("0");
  const [series, setSeries] = useState<SeriesInput>(() => ({ ...DEFAULT_SERIES }));
  const [certResult, setCertResult] = useState<CertificateResult | null>(null),
    [periodResult, setPeriodResult] = useState<PeriodicResult | null>(null),
    [seriesResult, setSeriesResult] = useState<SeriesResult | null>(null);
  const [certError, setCertError] = useState<Problem | null>(null),
    [periodError, setPeriodError] = useState<Problem | null>(null),
    [seriesError, setSeriesError] = useState<Problem | null>(null);
  const [limitPrediction, setLimitPrediction] = useState(""),
    [cauchyPrediction, setCauchyPrediction] = useState(""),
    [convergencePrediction, setConvergencePrediction] = useState(""),
    [limsupPrediction, setLimsupPrediction] = useState(""),
    [limsupMatch, setLimsupMatch] = useState<boolean | null>(null),
    [seriesPrediction, setSeriesPrediction] = useState(""),
    [reflection, setReflection] = useState("");
  const fields = useRef<Record<string, HTMLInputElement | null>>({}),
    reveal = useRef<HTMLButtonElement>(null);
  function clearCertificates() {
    setCertResult(null);
    setCertError(null);
    setLimitPrediction("");
    setCauchyPrediction("");
  }
  function clearPeriodic() {
    setPeriodResult(null);
    setPeriodError(null);
    setConvergencePrediction("");
    setLimsupPrediction("");
    setLimsupMatch(null);
  }
  function clearSeries() {
    setSeriesResult(null);
    setSeriesError(null);
    setSeriesPrediction("");
  }
  function editCert(field: keyof CertificateInput, value: string) {
    setCert((previous) => ({ ...previous, [field]: value }));
    setCertPreset("");
    clearCertificates();
  }
  function editPeriodic(field: Exclude<keyof PeriodicInput, "bases">, value: string) {
    setPeriodic((previous) => ({ ...previous, [field]: value }));
    setPeriodPreset("");
    clearPeriodic();
  }
  function editSeries(field: keyof SeriesInput, value: string) {
    setSeries((previous) => ({ ...previous, [field]: value }));
    clearSeries();
  }
  const error = mode === "certificates" ? certError : mode === "branches" ? periodError : seriesError;
  const activeResult =
    mode === "certificates" ? certResult : mode === "branches" ? periodResult : seriesResult;
  function field(
    key: string,
    label: string,
    value: string,
    onChange: (value: string) => void,
    integer = false,
  ) {
    const invalid = error?.field === key;
    return (
      <label className="block min-w-0 text-sm leading-6" htmlFor={`${id}-${mode}-${key}`} key={key}>
        {label}
        <input
          ref={(element) => {
            fields.current[`${mode}-${key}`] = element;
          }}
          id={`${id}-${mode}-${key}`}
          className={FIELD}
          value={value}
          type="text"
          inputMode="text"
          spellCheck={false}
          autoComplete="off"
          maxLength={integer ? 13 : 24}
          disabled={key === "prediction" && Boolean(activeResult)}
          onChange={(event) => onChange(event.target.value)}
          aria-invalid={invalid || undefined}
          aria-describedby={`${id}-grammar${invalid ? ` ${id}-error` : ""}`}
        />
      </label>
    );
  }
  function predict(
    key: string,
    label: string,
    value: string,
    onChange: (value: string) => void,
    options: readonly (readonly [string, string])[],
  ) {
    return (
      <label className="block text-sm leading-7" htmlFor={`${id}-${key}`}>
        {label}
        <select
          id={`${id}-${key}`}
          className={FIELD}
          value={value}
          disabled={Boolean(activeResult)}
          onChange={(event) => onChange(event.target.value)}
        >
          <option value="">Choose before revealing</option>
          {options.map(([value, title]) => (
            <option key={value} value={value}>
              {title}
            </option>
          ))}
        </select>
      </label>
    );
  }
  function run() {
    try {
      if (mode === "certificates") {
        setCertResult(sequenceCertificates(cert));
        setCertError(null);
      } else if (mode === "branches") {
        const value = periodicSequence({ ...periodic, bases: periodic.bases.slice(0, period) });
        setLimsupMatch(
          limsupPrediction.trim() ? sequencePrediction(limsupPrediction).exact === value.limsup.exact : null,
        );
        setPeriodResult(value);
        setPeriodError(null);
      } else {
        setSeriesResult(seriesExperiment(series));
        setSeriesError(null);
      }
    } catch (cause) {
      const problem =
        cause instanceof SequenceLabError
          ? { message: cause.message, field: cause.field }
          : {
              message:
                "This bounded exact family could not be analysed. Use smaller values or reset this experiment.",
            };
      if (mode === "certificates") {
        setCertResult(null);
        setCertError(problem);
      } else if (mode === "branches") {
        setPeriodResult(null);
        setPeriodError(problem);
      } else {
        setSeriesResult(null);
        setSeriesError(problem);
      }
      if ("field" in problem && problem.field) fields.current[`${mode}-${problem.field}`]?.focus();
    }
  }
  function hide() {
    if (mode === "certificates") clearCertificates();
    else if (mode === "branches") clearPeriodic();
    else clearSeries();
    reveal.current?.focus();
  }
  function reset() {
    if (mode === "certificates") {
      const selected = certPreset === "" ? 0 : Number(certPreset);
      setCert({ ...CERTIFICATE_PRESETS[selected] });
      setCertPreset(String(selected));
      clearCertificates();
    } else if (mode === "branches") {
      const selected = periodPreset === "" ? 0 : Number(periodPreset);
      setPeriodic(initialPeriodic(selected));
      setPeriod(PERIODIC_PRESETS[selected].bases.length);
      setPeriodPreset(String(selected));
      clearPeriodic();
    } else {
      setSeries({ ...DEFAULT_SERIES, family: series.family });
      clearSeries();
    }
  }
  return (
    <div className="min-w-0 space-y-6">
      <nav aria-label="Choose a sequence experiment" className="flex flex-wrap gap-3">
        {modes.map((item) => (
          <button
            type="button"
            key={item.id}
            className={`btn min-h-11 ${mode === item.id ? "btn-primary" : ""}`}
            aria-pressed={mode === item.id}
            aria-controls={`${id}-experiment`}
            onClick={() => setMode(item.id)}
          >
            {item.label}
          </button>
        ))}
      </nav>
      <section
        className="panel min-w-0 space-y-5 p-5 sm:p-7"
        id={`${id}-experiment`}
        aria-labelledby={`${id}-editor-title`}
      >
        <h2 className="text-2xl font-semibold" id={`${id}-editor-title`}>
          {modes.find((item) => item.id === mode)!.label}
        </h2>
        <p id={`${id}-grammar`} className="text-sm leading-7 text-[#a6b7cc]">
          Use complete integers or fractions with at most six digits per integer and parameter magnitude at
          most 10,000. Indices use positive whole numbers within the displayed limits. Raw partial and hidden
          inputs stay during this visit. Exact arithmetic is bounded to 1,024-bit reduced fractions; finite
          loops are limited. Edits hide that experiment’s earlier result and predictions.
        </p>
        {mode === "certificates" ? (
          <>
            <p className="leading-8">
              <MathText>
                {
                  "The exact family is $a_n=L+c/(dn+b)$ for positive integers $n$, with $d>0$ and $d+b>0$. Both certificates use every $n\\ge N$; the Cauchy condition compares every finite pair $m,n\\ge N$."
                }
              </MathText>
            </p>
            <label className="block text-sm" htmlFor={`${id}-cert-preset`}>
              Certificate example
              <select
                id={`${id}-cert-preset`}
                className={FIELD}
                value={certPreset}
                onChange={(event) => {
                  if (event.target.value === "") setCertPreset("");
                  else {
                    const selected = Number(event.target.value);
                    setCert({ ...CERTIFICATE_PRESETS[selected] });
                    setCertPreset(String(selected));
                    clearCertificates();
                  }
                }}
              >
                <option value="">Custom</option>
                {CERTIFICATE_PRESETS.map((item, index) => (
                  <option key={item.name} value={index}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
            <div className="grid gap-4 sm:grid-cols-3">
              {field("center", "Limit center L", cert.center, (v) => editCert("center", v))}
              {field("coefficient", "Reciprocal coefficient c", cert.coefficient, (v) =>
                editCert("coefficient", v),
              )}
              {field("scale", "Positive denominator scale d", cert.scale, (v) => editCert("scale", v))}
              {field("offset", "Denominator offset b", cert.offset, (v) => editCert("offset", v))}
              {field("epsilon", "Positive error budget epsilon", cert.epsilon, (v) => editCert("epsilon", v))}
              {field(
                "index",
                "Proposed tail index N (1–1000000000000)",
                cert.index,
                (v) => editCert("index", v),
                true,
              )}
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {predict(
                "predict-limit",
                "Predict the strict limit certificate (optional)",
                limitPrediction,
                setLimitPrediction,
                [
                  ["yes", "Valid at this N"],
                  ["no", "Fails at this N"],
                ],
              )}
              {predict(
                "predict-cauchy",
                "Predict the Cauchy certificate (optional)",
                cauchyPrediction,
                setCauchyPrediction,
                [
                  ["yes", "Valid at this N"],
                  ["no", "Fails at this N"],
                ],
              )}
            </div>
          </>
        ) : mode === "branches" ? (
          <>
            <p className="leading-8">
              <MathText>
                {
                  "The sequence is $a_n=b_r+c/n$, where $r=1+((n-1)\\bmod p)$ and the $p$ base values repeat forever. Each residue branch has increasing indices $n_j=r+p(j-1)$."
                }
              </MathText>
            </p>
            <label className="block text-sm" htmlFor={`${id}-period-preset`}>
              Periodic example
              <select
                id={`${id}-period-preset`}
                className={FIELD}
                value={periodPreset}
                onChange={(event) => {
                  if (event.target.value === "") setPeriodPreset("");
                  else {
                    const selected = Number(event.target.value);
                    setPeriodic(initialPeriodic(selected));
                    setPeriod(PERIODIC_PRESETS[selected].bases.length);
                    setPeriodPreset(String(selected));
                    clearPeriodic();
                  }
                }}
              >
                <option value="">Custom</option>
                {PERIODIC_PRESETS.map((item, index) => (
                  <option key={item.name} value={index}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm" htmlFor={`${id}-period`}>
              Period p (1–4)
              <select
                id={`${id}-period`}
                className={FIELD}
                value={period}
                onChange={(event) => {
                  setPeriod(Number(event.target.value));
                  setPeriodPreset("");
                  clearPeriodic();
                }}
              >
                {[1, 2, 3, 4].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
            <p className="text-xs leading-6 text-[#91a4bb]">
              Changing the period retains hidden base entries. Only the visible p bases are used; the selected
              branch must remain between 1 and p.
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              {Array.from({ length: period }, (_, i) =>
                field(`base-${i}`, `Base value b${i + 1}`, periodic.bases[i], (value) => {
                  setPeriodic((previous) => ({
                    ...previous,
                    bases: previous.bases.map((entry, j) => (i === j ? value : entry)),
                  }));
                  setPeriodPreset("");
                  clearPeriodic();
                }),
              )}
              {field("coefficient", "Vanishing-error coefficient c", periodic.coefficient, (v) =>
                editPeriodic("coefficient", v),
              )}
              {field(
                "prefix",
                "Observed prefix length (1–48)",
                periodic.prefix,
                (v) => editPeriodic("prefix", v),
                true,
              )}
              {field(
                "tail",
                "Infinite-tail start N (1–1000000000000)",
                periodic.tail,
                (v) => editPeriodic("tail", v),
                true,
              )}
              {field(
                "branch",
                `Selected residue r (1–${period})`,
                periodic.branch,
                (v) => editPeriodic("branch", v),
                true,
              )}
              {field(
                "selected",
                "Selected subsequence index j (1–1000000000000)",
                periodic.selected,
                (v) => editPeriodic("selected", v),
                true,
              )}
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {predict(
                "predict-convergence",
                "Predict ordinary sequence convergence (optional)",
                convergencePrediction,
                setConvergencePrediction,
                [
                  ["yes", "Converges to a real number"],
                  ["no", "Does not converge"],
                ],
              )}
              {field("prediction", "Predict limsup (optional rational)", limsupPrediction, (value) => {
                setLimsupPrediction(value);
                setPeriodResult(null);
                setLimsupMatch(null);
                setPeriodError(null);
              })}
            </div>
          </>
        ) : (
          <>
            <label className="block text-sm" htmlFor={`${id}-series-family`}>
              Series family
              <select
                id={`${id}-series-family`}
                className={FIELD}
                value={series.family}
                onChange={(event) => editSeries("family", event.target.value)}
              >
                <option value="geometric">Geometric: c r^(n−1), n ≥ 1</option>
                <option value="telescoping">Telescoping: c/(n(n+1)), n starts at s</option>
                <option value="alternating">Alternating harmonic: c(−1)^(n−1)/n</option>
                <option value="grandi">Grandi family: c, −c, c, −c, …</option>
              </select>
            </label>
            <p className="text-sm leading-7 text-[#a6b7cc]">
              The selected theorem, rather than a drawn prefix, supplies the infinite conclusion. Parameters
              belonging to hidden families are retained and are not parsed. At most the first 32 partial sums
              are drawn.
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              {field("coefficient", "Series coefficient c", series.coefficient, (v) =>
                editSeries("coefficient", v),
              )}
              {field(
                "terms",
                `Number of terms N (1–${series.family === "geometric" ? 32 : series.family === "alternating" ? 256 : 1000000})`,
                series.terms,
                (v) => editSeries("terms", v),
                true,
              )}
              {series.family === "geometric"
                ? field("ratio", "Geometric ratio r (|r| < 1)", series.ratio, (v) => editSeries("ratio", v))
                : null}
              {series.family === "telescoping"
                ? field(
                    "start",
                    "First original index s (1–1000000)",
                    series.start,
                    (v) => editSeries("start", v),
                    true,
                  )
                : null}
              {series.family !== "grandi"
                ? field("epsilon", "Positive remainder budget epsilon", series.epsilon, (v) =>
                    editSeries("epsilon", v),
                  )
                : null}
            </div>
            {predict(
              "predict-series",
              "Predict ordinary series classification (optional)",
              seriesPrediction,
              setSeriesPrediction,
              [
                ["absolute", "Absolutely convergent"],
                ["conditional", "Conditionally convergent"],
                ["divergent", "Ordinarily divergent"],
              ],
            )}
          </>
        )}
        <div className="flex flex-wrap gap-3">
          <button ref={reveal} type="button" className="btn btn-primary min-h-11" onClick={run}>
            Reveal proved family analysis
          </button>
          <button type="button" className="btn min-h-11" disabled={!activeResult} onClick={hide}>
            Hide family analysis
          </button>
          <button type="button" className="btn min-h-11" onClick={reset}>
            Reset this experiment
          </button>
        </div>
        <p className="text-xs leading-6 text-[#91a4bb]">
          Reset reloads the selected example, or the first example for Custom. Series reset keeps the chosen
          family and restores its inputs. The reflection below is retained. Closing or reloading discards
          visit-local inputs and reflection; no learning records are written.
        </p>
        {error ? (
          <p
            id={`${id}-error`}
            role="alert"
            className="rounded-lg border border-[#795046] p-3 text-sm leading-7 text-[#f2c4b6]"
          >
            {error.message}
          </p>
        ) : null}
      </section>
      {mode === "certificates" && certResult ? (
        <section className="panel min-w-0 space-y-5 p-5 sm:p-7" aria-labelledby={`${id}-certificate-result`}>
          <h2 id={`${id}-certificate-result`} className="text-2xl font-semibold">
            Proved limit and Cauchy certificates
          </h2>
          <p role="status" className="text-sm leading-7 text-[#b8d9c9]">
            {limitPrediction
              ? (limitPrediction === "yes") === certResult.limitCertificate.valid
                ? "Your limit prediction agrees. "
                : "Your limit prediction differs. "
              : ""}
            {cauchyPrediction
              ? (cauchyPrediction === "yes") === certResult.cauchyCertificate.valid
                ? "Your Cauchy prediction agrees."
                : "Your Cauchy prediction differs."
              : ""}
          </p>
          <p>
            At N = {certResult.index}, the term is <V value={certResult.term} /> and its distance from L ={" "}
            <V value={certResult.limit} /> is <V value={certResult.error} />. The error budget is{" "}
            <V value={certResult.epsilon} />.
          </p>
          <div className="space-y-3 rounded-xl border border-[#354962] p-4">
            <h3 className="text-lg font-semibold">Strict one-index limit condition</h3>
            <p>
              {certResult.limitCertificate.valid
                ? "Certified for every n ≥ N."
                : "The term at n = N fails the strict error budget."}{" "}
              Least positive successful N: <strong>{certResult.limitCertificate.minimum}</strong>.
            </p>
            <p className="text-sm leading-7 text-[#a6b7cc]">
              The denominator is positive and increasing, so |c|/(dN+b) is the attained largest error on this
              tail. Its comparison with epsilon must be strict.
            </p>
          </div>
          <div className="space-y-3 rounded-xl border border-[#354962] p-4">
            <h3 className="text-lg font-semibold">Two-index Cauchy condition</h3>
            <p>
              {certResult.cauchyCertificate.valid
                ? "Certified for every finite pair m, n ≥ N."
                : "A finite pair violates this Cauchy error budget."}{" "}
              Least positive successful N: <strong>{certResult.cauchyCertificate.minimum}</strong>.
            </p>
            {certResult.cauchyCertificate.supremumAttained ? (
              <p className="text-sm leading-7 text-[#a6b7cc]">
                This is a constant sequence. Every pair has distance zero, so the zero supremum is attained.
              </p>
            ) : (
              <p className="text-sm leading-7 text-[#a6b7cc]">
                The pairwise-distance supremum is <V value={certResult.cauchyCertificate.supremum} />,
                approached with one index fixed at N and the other tending to infinity. No finite pair attains
                it. Equality of that supremum to epsilon therefore still gives a strict bound for every actual
                pair.
              </p>
            )}
            {certResult.cauchyCertificate.witness ? (
              <p>
                Finite counterexample: indices {certResult.cauchyCertificate.witness.first} and{" "}
                {certResult.cauchyCertificate.witness.second} have distance{" "}
                <V value={certResult.cauchyCertificate.witness.distance} /> &gt;{" "}
                <V value={certResult.epsilon} />.
              </p>
            ) : null}
          </div>
          <p className="text-sm leading-7 text-[#a6b7cc]">
            The family is {certResult.monotonicity} and converges to L. These least-index and all-later
            conclusions follow from its exact reciprocal formula and denominator monotonicity, independently
            of any sampled prefix. They are specific to this family.
          </p>
          {BigInt(certResult.limitCertificate.minimum) > 1_000_000_000_000n ||
          BigInt(certResult.cauchyCertificate.minimum) > 1_000_000_000_000n ? (
            <p className="text-sm leading-7 text-[#a6b7cc]">
              An analytic minimum exceeds the proposed-index input limit. The exact formula still determines
              it; use a larger error budget or simpler parameters to inspect a smaller successful index.
            </p>
          ) : null}
        </section>
      ) : null}
      {mode === "branches" && periodResult ? (
        <section className="panel min-w-0 space-y-6 p-5 sm:p-7" aria-labelledby={`${id}-period-result`}>
          <h2 id={`${id}-period-result`} className="text-2xl font-semibold">
            Proved branches and observed prefix
          </h2>
          <p role="status" className="text-sm leading-7 text-[#b8d9c9]">
            {convergencePrediction
              ? (convergencePrediction === "yes") === periodResult.converges
                ? "Your convergence prediction agrees. "
                : "Your convergence prediction differs. "
              : ""}
            {limsupMatch !== null
              ? limsupMatch
                ? "Your limsup prediction agrees."
                : "Your limsup prediction differs."
              : ""}
          </p>
          <div className="space-y-3">
            <h3 className="text-xl font-semibold">Infinite-family conclusions</h3>
            <p>
              limsup = <V value={periodResult.limsup} />; liminf = <V value={periodResult.liminf} />.{" "}
              {periodResult.converges
                ? "All branches share one base value, so the full sequence converges."
                : "Distinct recurring branch limits prevent convergence of the full sequence."}
            </p>
            <p>
              Complete set of subsequential limits:{" "}
              {periodResult.clusterValues.map((value) => (
                <span key={value.exact} className="mr-3">
                  <V value={value} />
                </span>
              ))}
              .
            </p>
            <p className="text-sm leading-7 text-[#a6b7cc]">
              Each residue occurs infinitely often and c/n tends to zero. Every branch therefore approaches
              its own base. Any convergent subsequence has a further branch of one fixed residue, so its limit
              must be one of these base values. This proves the complete list; the finite dots do not.
            </p>
          </div>
          <div className="space-y-3">
            <h3 className="text-xl font-semibold">
              Actual infinite tail starting at N = {periodResult.tail}
            </h3>
            <p>
              Supremum: <V value={periodResult.tailSupremum.value} /> —{" "}
              {periodResult.tailSupremum.attained
                ? `attained at n=${periodResult.tailSupremum.index}`
                : "not attained by any tail term"}
              .
            </p>
            <p>
              Infimum: <V value={periodResult.tailInfimum.value} /> —{" "}
              {periodResult.tailInfimum.attained
                ? `attained at n=${periodResult.tailInfimum.index}`
                : "not attained by any tail term"}
              .
            </p>
            <p className="text-sm leading-7 text-[#a6b7cc]">
              Within each residue, the reciprocal error moves monotonically toward zero. The first eligible
              index determines that branch’s attained side; its base determines the limiting side. Taking
              extrema across every residue gives these exact infinite-tail bounds.
            </p>
            <ul className="space-y-2 text-sm">
              {periodResult.branches.map((branch) => (
                <li key={branch.residue}>
                  Residue {branch.residue}: first tail index {branch.firstTailIndex}, value{" "}
                  <V value={branch.firstTailValue} />, branch limit <V value={branch.limit} />.
                </li>
              ))}
            </ul>
          </div>
          <div className="space-y-3">
            <h3 className="text-xl font-semibold">Selected genuine subsequence</h3>
            <p>
              Branch r={periodResult.selected.branch}, selected index j={periodResult.selected.selectedIndex},
              original index n={periodResult.selected.originalIndex}. Its term is{" "}
              <V value={periodResult.selected.value} /> and its branch limit is{" "}
              <V value={periodResult.selected.limit} />.
            </p>
          </div>
          <div className="space-y-3">
            <h3 className="text-xl font-semibold">Finite observed prefix only</h3>
            <p>
              Observed minimum <V value={periodResult.observedMinimum} />; observed maximum{" "}
              <V value={periodResult.observedMaximum} />. These are extrema of the displayed prefix, not
              infinite-tail bounds.
            </p>
            <PrefixPlot title="Finite sequence sample" points={periodResult.prefix} />
            <details>
              <summary className="min-h-11 cursor-pointer text-sm text-[#9bcfff] underline">
                Inspect exact sampled terms
              </summary>
              <ul className="mt-3 space-y-2 text-sm">
                {periodResult.prefix.map((point) => (
                  <li key={point.index}>
                    n={point.index}: <V value={point.value} />
                  </li>
                ))}
              </ul>
            </details>
          </div>
        </section>
      ) : null}
      {mode === "series" && seriesResult ? (
        <section className="panel min-w-0 space-y-6 p-5 sm:p-7" aria-labelledby={`${id}-series-result`}>
          <h2 id={`${id}-series-result`} className="text-2xl font-semibold">
            Partial sums and proved series conclusions
          </h2>
          <p role="status" className="text-sm leading-7 text-[#b8d9c9]">
            {seriesPrediction
              ? seriesPrediction === seriesResult.ordinary.classification
                ? "Your ordinary-classification prediction agrees."
                : "Your ordinary-classification prediction differs."
              : ""}
          </p>
          <p>
            After {seriesResult.terms} terms, starting at original index {seriesResult.firstIndex}, the exact
            partial sum is <V value={seriesResult.partialSum} />.
          </p>
          <div className="space-y-3">
            <h3 className="text-xl font-semibold">Ordinary convergence</h3>
            <p>
              Classification: <strong>{seriesResult.ordinary.classification}</strong>.{" "}
              {seriesResult.ordinary.sum ? (
                <>
                  The ordinary sum is <V value={seriesResult.ordinary.sum} />.
                </>
              ) : seriesResult.ordinary.classification !== "divergent" ? (
                "Convergence is proved; the certified interval below locates the sum."
              ) : (
                "There is no ordinary sum."
              )}
            </p>
            <p className="text-sm leading-7 text-[#a6b7cc]">{seriesResult.ordinary.reason}</p>
          </div>
          {seriesResult.certificate ? (
            <div className="space-y-3 rounded-xl border border-[#354962] p-4">
              <h3 className="text-xl font-semibold">
                {seriesResult.certificate.kind === "exact-error"
                  ? "Exact remainder certificate"
                  : "Sufficient next-term bound"}
              </h3>
              <p>
                {seriesResult.certificate.kind === "exact-error"
                  ? "Exact absolute error"
                  : "Reported absolute-error bound"}
                : <V value={seriesResult.certificate.bound} />; requested epsilon:{" "}
                <V value={seriesResult.certificate.epsilon} />.
              </p>
              <p>
                {seriesResult.certificate.valid
                  ? "The reported error or bound is strictly below epsilon, so the requested error is certified."
                  : seriesResult.certificate.kind === "exact-error"
                    ? "The exact error does not meet this strict budget."
                    : "This bound is not strictly below epsilon. It does not certify the budget here; the actual error may already be smaller."}
              </p>
              {seriesResult.certificate.signedRemainder ? (
                <p>
                  Signed remainder (ordinary sum − partial sum):{" "}
                  <V value={seriesResult.certificate.signedRemainder} />.
                </p>
              ) : null}
              {seriesResult.certificate.minimum ? (
                <p>
                  {seriesResult.certificate.kind === "exact-error"
                    ? "Least positive term count for this exact error"
                    : "Least positive term count making this stated bound strictly small"}
                  : <strong>{seriesResult.certificate.minimum}</strong>.
                </p>
              ) : (
                <p>
                  No exact remainder certificate occurs among term counts 1 through{" "}
                  {seriesResult.certificate.searchLimit}. The proved decreasing error magnitudes show the
                  first successful count is greater than this search limit.
                </p>
              )}
              {seriesResult.certificate.minimum &&
              BigInt(seriesResult.certificate.minimum) >
                (seriesResult.family === "alternating"
                  ? 256n
                  : seriesResult.family === "telescoping"
                    ? 1_000_000n
                    : 32n) ? (
                <p className="text-sm leading-7 text-[#a6b7cc]">
                  This analytic minimum exceeds the panel’s finite term-count limit. The theorem determines
                  the minimum while the finite partial-sum display stays bounded. A larger error budget
                  permits a smaller count.
                </p>
              ) : null}
              {seriesResult.certificate.kind === "sufficient-bound" ? (
                <p className="text-sm leading-7 text-[#a6b7cc]">
                  The displayed minimum belongs to the stated bound, rather than the unknown exact error. A
                  failed sufficient certificate does not disprove convergence or establish an actual large
                  error.
                </p>
              ) : null}
              {seriesResult.certificate.interval ? (
                <p>
                  Certified interval for the ordinary sum: [
                  <V value={seriesResult.certificate.interval.lower} />,{" "}
                  <V value={seriesResult.certificate.interval.upper} />
                  ].
                </p>
              ) : null}
            </div>
          ) : null}
          {seriesResult.cesaro ? (
            <div className="space-y-3 rounded-xl border border-[#354962] p-4">
              <h3 className="text-xl font-semibold">Cesaro averaging is a separate conclusion</h3>
              <p>
                Mean of the first {seriesResult.terms} partial sums:{" "}
                <V value={seriesResult.cesaro.finiteMean} />. Proved limiting Cesaro value:{" "}
                <V value={seriesResult.cesaro.limit} />. Exact error of this finite average:{" "}
                <V value={seriesResult.cesaro.error} />.
              </p>
              <p className="text-sm leading-7 text-[#a6b7cc]">
                Even and odd averaging formulas both approach c/2. For nonzero c, this assigned averaging
                value does not make the alternating ordinary partial sums converge. Grouping consecutive pairs
                merely selects their even-index subsequence. When c=0, both ordinary and averaged sums are
                zero.
              </p>
            </div>
          ) : null}
          <div className="space-y-3">
            <h3 className="text-xl font-semibold">Finite partial-sum sample</h3>
            <p className="text-sm leading-7 text-[#a6b7cc]">
              The drawing shows only the first {seriesResult.prefix.length} partial sums. The exact N-term
              value and infinite claims above come from the stated finite arithmetic and theorem, not
              extrapolation from these dots.
            </p>
            <PrefixPlot
              title="Finite partial-sum sample"
              points={seriesResult.prefix.map((point) => ({ index: point.index, value: point.partial }))}
            />
            <details>
              <summary className="min-h-11 cursor-pointer text-sm text-[#9bcfff] underline">
                Inspect exact sampled terms and partial sums
              </summary>
              <ul className="mt-3 space-y-2 text-sm">
                {seriesResult.prefix.map((point) => (
                  <li key={point.index}>
                    Original index {point.index}: term <V value={point.term} />, partial sum{" "}
                    <V value={point.partial} />.
                  </li>
                ))}
              </ul>
            </details>
          </div>
        </section>
      ) : null}
      <section className="panel space-y-3 p-5 sm:p-7" aria-labelledby={`${id}-reflection-title`}>
        <h2 className="text-xl font-semibold" id={`${id}-reflection-title`}>
          Explain the infinite step
        </h2>
        <label className="block text-sm leading-7 text-[#a6b7cc]" htmlFor={`${id}-reflection`}>
          Which hypothesis or all-later argument supports your conclusion?
        </label>
        <textarea
          id={`${id}-reflection`}
          className="input min-h-32 w-full resize-y leading-7"
          maxLength={2000}
          value={reflection}
          onChange={(event) => setReflection(event.target.value)}
        />
        <p className="text-xs leading-6 text-[#91a4bb]">
          This reflection is retained across experiment changes and resets during the visit. It is not saved
          as a lesson note or graded proof.
        </p>
      </section>
    </div>
  );
}
