"use client";

import { useId, useState } from "react";
import { MathText } from "@/components/roadmaps/math-text";
import {
  FORWARD_TEMPLATES,
  POLYNOMIAL_PRESETS,
  forwardAnalysis,
  predictionState,
  scalarValid,
  secantAnalysis,
  taylorAnalysis,
  type ForwardDraft,
  type PolynomialDraft,
  type SecantResult,
  type TaylorResult,
  type ForwardResult,
} from "@/lib/derivative-lab";
import { DERIVATIVE_MODES, DERIVATIVE_MODE_TITLES, type DerivativeMode } from "@/lib/derivative-lab-types";

const fieldClass = "input mt-2 min-h-11 w-full min-w-0 text-base";
const labelClass = "block text-sm font-medium text-[#c1d3e7]";
const initialPolynomial = (): PolynomialDraft => ({ coefficients: ["0", "0", "1", "0", "0"], center: "1" });
const initialForward = (): ForwardDraft => ({
  template: "composition",
  p: "1",
  q: "1",
  r: "0",
  at: "1",
  seed: "1",
});

function Field({
  label,
  value,
  change,
  limit,
  denominator = 1000,
  sign = "any",
}: {
  label: string;
  value: string;
  change: (value: string) => void;
  limit: number;
  denominator?: number;
  sign?: "any" | "positive" | "nonzero";
}) {
  const id = useId(),
    valid = scalarValid(value, limit, denominator, sign);
  return (
    <div className="min-w-0">
      <label className={labelClass} htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        value={value}
        onChange={(event) => change(event.target.value)}
        type="text"
        inputMode="text"
        autoComplete="off"
        spellCheck={false}
        maxLength={24}
        className={fieldClass}
        aria-invalid={!valid}
        aria-describedby={id + "-help"}
      />
      <p
        id={id + "-help"}
        className={"mt-2 text-xs leading-6 " + (valid ? "text-[#91a4bb]" : "text-[#ffc5ae]")}
      >
        {sign === "positive" ? "Positive " : sign === "nonzero" ? "Nonzero " : ""}integer or p/q; magnitude at
        most {limit}, denominator 1–{denominator}. Partial input stays here.
      </p>
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-xl bg-[#0b1420] p-4">
      <dt className="text-xs leading-6 text-[#91a4bb]">{label}</dt>
      <dd className="mt-2 break-all font-mono text-lg text-[#c2e9de]">{value}</dd>
    </div>
  );
}
function Coefficients({ values, derivatives }: { values: string[]; derivatives?: string[] }) {
  return (
    <div
      role="region"
      aria-label="Centered polynomial coefficients, horizontally scrollable"
      tabIndex={0}
      className="max-w-full overflow-x-auto rounded-lg focus:outline-2 focus:outline-[#8ccfff]"
    >
      <table className="w-full min-w-[26rem] text-left text-sm">
        <caption className="py-3 text-left font-semibold text-[#cadbea]">
          Centered polynomial coefficients
        </caption>
        <thead>
          <tr className="border-b border-[#35455b]">
            <th scope="col" className="p-3">
              Power j
            </th>
            <th scope="col" className="p-3">
              Coefficient t_j
            </th>
            {derivatives ? (
              <th scope="col" className="p-3">
                Derivative f^(j)(a) = j! t_j
              </th>
            ) : null}
          </tr>
        </thead>
        <tbody>
          {values.map((value, index) => (
            <tr key={index} className="border-b border-[#283548]">
              <th scope="row" className="p-3 font-normal">
                {index}
              </th>
              <td className="max-w-64 break-all p-3 font-mono">{value}</td>
              {derivatives ? (
                <td className="max-w-64 break-all p-3 font-mono">{derivatives[index]}</td>
              ) : null}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
function SecantInspection({ value }: { value: SecantResult }) {
  return (
    <div className="space-y-5">
      <dl className="grid gap-3 sm:grid-cols-2">
        <Fact label="Function value f(a)" value={value.pointValue} />
        <Fact label="Exact derivative f'(a)" value={value.derivative} />
      </dl>
      <p className="leading-8 text-[#afc2d7]">
        <MathText>
          {
            "The exact finite expansion is $f(a+h)=\\sum_{j=0}^{4}t_jh^j$. For $h\\ne0$, the secant slope is $Q(h)=t_1+t_2h+t_3h^2+t_4h^3$. Each nonconstant term tends to zero as $h\\to0$, so $f'(a)=t_1$."
          }
        </MathText>
      </p>
      <Coefficients values={value.centeredCoefficients} />
      <div
        role="region"
        aria-label="Exact secant probes, horizontally scrollable"
        tabIndex={0}
        className="max-w-full overflow-x-auto rounded-lg focus:outline-2 focus:outline-[#8ccfff]"
      >
        <table className="w-full min-w-[30rem] text-left text-sm">
          <caption className="py-3 text-left font-semibold text-[#cadbea]">Exact secant probes</caption>
          <thead>
            <tr className="border-b border-[#35455b]">
              <th scope="col" className="p-3">
                Nonzero increment h
              </th>
              <th scope="col" className="p-3">
                Secant slope Q(h)
              </th>
              <th scope="col" className="p-3">
                Q(h) − f&apos;(a)
              </th>
            </tr>
          </thead>
          <tbody>
            {value.rows.map((row) => (
              <tr key={row.increment} className="border-b border-[#283548]">
                <th scope="row" className="break-all p-3 font-mono font-normal">
                  {row.increment}
                </th>
                <td className="max-w-64 break-all p-3 font-mono">{row.slope}</td>
                <td className="max-w-64 break-all p-3 font-mono">{row.difference}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm leading-7 text-[#d5c4a4]">
        These finitely many exact probes illustrate the approach. The polynomial identity above proves the
        limit; a finite table alone does not prove it. A zero first derivative also does not make every
        nonzero secant slope zero.
      </p>
    </div>
  );
}
function ForwardInspection({ value }: { value: ForwardResult }) {
  return (
    <div className="space-y-5">
      <dl className="grid gap-3 sm:grid-cols-3">
        <Fact label="Output value" value={value.value} />
        <Fact label="Ordinary derivative f'(a)" value={value.derivative} />
        <Fact label="Output tangent" value={value.tangent} />
      </dl>
      <p className="leading-8 text-[#afc2d7]">
        The input seed is <span className="break-all font-mono">{value.seed}</span>. The output tangent is
        that seed times the ordinary derivative. A zero seed gives zero tangent without implying a zero
        derivative. The derivative shown above is calculated independently of the chosen seed using a unit
        pass.
      </p>
      <p className="leading-8 text-[#afc2d7]">
        <MathText>
          {
            "A pair $(v,\\dot v)$ carries a value and first-order response. Products use $\\dot u v+u\\dot v$; a quotient uses $(\\dot u v-u\\dot v)/v^2$ only when $v\\ne0$. These algebraic rules use a formal $\\varepsilon^2=0$, not a small real step."
          }
        </MathText>
      </p>
      <div
        role="region"
        aria-label="Exact forward computation trace, horizontally scrollable"
        tabIndex={0}
        className="max-w-full overflow-x-auto rounded-lg focus:outline-2 focus:outline-[#8ccfff]"
      >
        <table className="w-full min-w-[34rem] text-left text-sm">
          <caption className="py-3 text-left font-semibold text-[#cadbea]">
            Exact forward computation trace
          </caption>
          <thead>
            <tr className="border-b border-[#35455b]">
              <th scope="col" className="p-3">
                Node
              </th>
              <th scope="col" className="p-3">
                Operation
              </th>
              <th scope="col" className="p-3">
                Value
              </th>
              <th scope="col" className="p-3">
                Tangent
              </th>
            </tr>
          </thead>
          <tbody>
            {value.trace.map((row, index) => (
              <tr key={index} className="border-b border-[#283548]">
                <th scope="row" className="p-3 font-normal">
                  {row.node}
                </th>
                <td className="p-3">{row.operation}</td>
                <td className="max-w-64 break-all p-3 font-mono">{row.value}</td>
                <td className="max-w-64 break-all p-3 font-mono">{row.tangent}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm leading-7 text-[#d5c4a4]">
        These fixed rational templates are differentiable at valid inputs. A quotient with a zero denominator
        is rejected even if an algebraic extension could be chosen. The lab does not infer derivatives at
        corners, evaluate arbitrary code or approximate a slope with finite differences.
      </p>
    </div>
  );
}
function TaylorInspection({ value }: { value: TaylorResult }) {
  return (
    <div className="space-y-5">
      <dl className="grid gap-3 sm:grid-cols-3">
        <Fact label="Evaluation input a + h" value={value.at} />
        <Fact label="Actual polynomial value" value={value.value} />
        <Fact label={"Taylor value T" + value.degree + "(a + h)"} value={value.approximation} />
        <Fact label="Exact residual f − T" value={value.residual} />
        <Fact label="Absolute residual" value={value.absoluteResidual} />
        <Fact label={"Uniform bound for |h| ≤ " + value.radius} value={value.uniformBound} />
      </dl>
      <p className="leading-8 text-[#afc2d7]">
        <MathText>
          {
            "The centered polynomial identity is $f(a+h)=\\sum_{j=0}^{4}t_jh^j$, with $f^{(j)}(a)=j!t_j$. The degree-$n$ Taylor polynomial keeps terms $j\\le n$. Its residual is exactly the finite tail, and for $|h|\\le R$ the triangle inequality bounds its magnitude by $\\sum_{j=n+1}^{4}|t_j|R^j$."
          }
        </MathText>
      </p>
      <Coefficients values={value.coefficients} derivatives={value.derivatives} />
      <p
        className={
          "rounded-xl border p-4 text-sm leading-7 " +
          (value.covered ? "border-[#285541] text-[#b7e2cd]" : "border-[#796040] text-[#f1d4a4]")
        }
      >
        {value.covered
          ? "The selected offset lies inside the certificate radius, so the displayed uniform bound covers this evaluation. It may exceed the exact absolute residual."
          : "The selected offset is outside the certificate radius. The exact evaluation and residual remain valid, but this uniform bound does not cover the selected point."}
      </p>
      <p className="text-sm leading-7 text-[#d5c4a4]">
        The certificate uses the complete finite polynomial tail throughout its stated radius. It is not a
        bound from sampled points, and it makes no claim about convergence of an infinite Taylor series. With
        degree four the tail is empty, so the polynomial is reproduced exactly.
      </p>
    </div>
  );
}

export function DerivativeLab({ initialMode = "secants" }: { initialMode?: DerivativeMode }) {
  const id = useId();
  const [mode, setMode] = useState<DerivativeMode>(
    DERIVATIVE_MODES.includes(initialMode) ? initialMode : "secants",
  );
  const [poly, setPoly] = useState<PolynomialDraft>(initialPolynomial);
  const [preset, setPreset] = useState("quadratic");
  const [secant, setSecant] = useState({ increment: "1/2", halvings: "3" });
  const [taylor, setTaylor] = useState({ offset: "1/2", degree: "1", radius: "1" });
  const [forward, setForward] = useState<ForwardDraft>(initialForward);
  const [prediction, setPrediction] = useState("");
  const [revealed, setRevealed] = useState(false);
  const [explanations, setExplanations] = useState<Record<DerivativeMode, string>>({
    secants: "",
    forward: "",
    taylor: "",
  });
  const secants = secantAnalysis({ ...poly, ...secant }),
    pairs = forwardAnalysis(forward),
    taylors = taylorAnalysis({ ...poly, ...taylor });
  const active = mode === "secants" ? secants : mode === "forward" ? pairs : taylors;
  const expected =
    mode === "secants" && secants.ok
      ? secants.value.derivative
      : mode === "forward" && pairs.ok
        ? pairs.value.tangent
        : mode === "taylor" && taylors.ok
          ? taylors.value.residual
          : "0";
  const predicted = predictionState(prediction, expected),
    ready = active.ok && predicted !== "invalid";
  function invalidate() {
    setRevealed(false);
    setPrediction("");
  }
  function changePolynomial(coefficients: readonly string[], center: string) {
    setPoly({ coefficients, center });
    setPreset("custom");
    invalidate();
  }
  const predictionLabel =
    mode === "secants"
      ? "Predict f'(a) (optional)"
      : mode === "forward"
        ? "Predict the output tangent (optional)"
        : "Predict the exact residual (optional)";
  const announcement =
    mode === "secants" && secants.ok
      ? "Exact derivative " + secants.value.derivative + "; " + secants.value.rows.length + " secant probes."
      : mode === "forward" && pairs.ok
        ? "Output value " +
          pairs.value.value +
          "; output tangent " +
          pairs.value.tangent +
          "; ordinary derivative " +
          pairs.value.derivative +
          "."
        : mode === "taylor" && taylors.ok
          ? "Exact residual " +
            taylors.value.residual +
            "; uniform bound " +
            taylors.value.uniformBound +
            "; " +
            (taylors.value.covered ? "selected point covered" : "selected point outside radius") +
            "."
          : "";

  return (
    <div className="min-w-0 space-y-6">
      <section className="panel min-w-0 space-y-5 p-5 sm:p-7" aria-labelledby={id + "-setup"}>
        <h2 id={id + "-setup"} className="text-2xl font-semibold">
          1. Set up the experiment
        </h2>
        <div>
          <label className={labelClass} htmlFor={id + "-mode"}>
            Experiment
          </label>
          <select
            id={id + "-mode"}
            className={fieldClass}
            value={mode}
            onChange={(event) => {
              const selected = event.target.value;
              if (DERIVATIVE_MODES.includes(selected as DerivativeMode)) {
                setMode(selected as DerivativeMode);
                invalidate();
              }
            }}
          >
            {DERIVATIVE_MODES.map((item) => (
              <option key={item} value={item}>
                {DERIVATIVE_MODE_TITLES[item]}
              </option>
            ))}
          </select>
        </div>
        {mode !== "forward" ? (
          <>
            <div>
              <label className={labelClass} htmlFor={id + "-preset"}>
                Polynomial coefficients preset
              </label>
              <select
                id={id + "-preset"}
                className={fieldClass}
                value={preset}
                onChange={(event) => {
                  const selected = POLYNOMIAL_PRESETS.find((item) => item.id === event.target.value);
                  setPreset(selected?.id ?? "custom");
                  if (selected)
                    setPoly({ coefficients: [...selected.coefficients], center: selected.center });
                  invalidate();
                }}
              >
                {POLYNOMIAL_PRESETS.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
                <option value="custom">Custom coefficients</option>
              </select>
            </div>
            <fieldset className="min-w-0">
              <legend className="mb-3 text-sm leading-7 text-[#a6b7cc]">
                <MathText>
                  {
                    "Polynomial $f(x)=c_0+c_1x+c_2x^2+c_3x^3+c_4x^4$. Coefficients are listed from the constant upward."
                  }
                </MathText>
              </legend>
              <div className="grid min-w-0 gap-4 sm:grid-cols-3">
                {poly.coefficients.map((value, index) => (
                  <Field
                    key={index}
                    label={"Coefficient c" + index}
                    value={value}
                    limit={100}
                    change={(next) =>
                      changePolynomial(
                        poly.coefficients.map((previous, j) => (j === index ? next : previous)),
                        poly.center,
                      )
                    }
                  />
                ))}
                <Field
                  label="Center a"
                  value={poly.center}
                  limit={10}
                  change={(next) => changePolynomial(poly.coefficients, next)}
                />
              </div>
            </fieldset>
            {mode === "secants" ? (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  label="Secant increment h"
                  value={secant.increment}
                  limit={2}
                  denominator={10000}
                  sign="nonzero"
                  change={(increment) => {
                    setSecant({ ...secant, increment });
                    invalidate();
                  }}
                />
                <div>
                  <label className={labelClass} htmlFor={id + "-halvings"}>
                    Additional halvings
                  </label>
                  <select
                    id={id + "-halvings"}
                    className={fieldClass}
                    value={secant.halvings}
                    onChange={(event) => {
                      setSecant({ ...secant, halvings: event.target.value });
                      invalidate();
                    }}
                  >
                    {[0, 1, 2, 3, 4, 5, 6].map((k) => (
                      <option key={k} value={String(k)}>
                        {k}
                      </option>
                    ))}
                  </select>
                  <p className="mt-2 text-xs leading-6 text-[#91a4bb]">
                    The initial nonzero increment is included; at most seven finite probes.
                  </p>
                </div>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className={labelClass} htmlFor={id + "-degree"}>
                    Taylor degree n
                  </label>
                  <select
                    id={id + "-degree"}
                    className={fieldClass}
                    value={taylor.degree}
                    onChange={(event) => {
                      setTaylor({ ...taylor, degree: event.target.value });
                      invalidate();
                    }}
                  >
                    {[0, 1, 2, 3, 4].map((k) => (
                      <option key={k} value={String(k)}>
                        {k}
                      </option>
                    ))}
                  </select>
                </div>
                <Field
                  label="Evaluation offset h"
                  value={taylor.offset}
                  limit={2}
                  denominator={10000}
                  change={(offset) => {
                    setTaylor({ ...taylor, offset });
                    invalidate();
                  }}
                />
                <Field
                  label="Certificate radius R"
                  value={taylor.radius}
                  limit={2}
                  sign="positive"
                  change={(radius) => {
                    setTaylor({ ...taylor, radius });
                    invalidate();
                  }}
                />
              </div>
            )}
          </>
        ) : (
          <>
            <div>
              <label className={labelClass} htmlFor={id + "-template"}>
                Computation template
              </label>
              <select
                id={id + "-template"}
                className={fieldClass}
                value={forward.template}
                onChange={(event) => {
                  setForward({ ...forward, template: event.target.value });
                  invalidate();
                }}
              >
                {FORWARD_TEMPLATES.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
              <p className="mt-3 leading-8 text-[#afc2d7]">
                <MathText>
                  {FORWARD_TEMPLATES.find((item) => item.id === forward.template)?.formula ??
                    "Choose a fixed template."}
                </MathText>
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              {(["p", "q", "r"] as const).map((key) => (
                <Field
                  key={key}
                  label={"Parameter " + key}
                  value={forward[key]}
                  limit={100}
                  change={(value) => {
                    setForward({ ...forward, [key]: value });
                    invalidate();
                  }}
                />
              ))}
              <Field
                label="Input a"
                value={forward.at}
                limit={10}
                change={(at) => {
                  setForward({ ...forward, at });
                  invalidate();
                }}
              />
              <Field
                label="Input seed"
                value={forward.seed}
                limit={100}
                change={(seed) => {
                  setForward({ ...forward, seed });
                  invalidate();
                }}
              />
            </div>
          </>
        )}
        {!active.ok ? (
          <p role="alert" className="rounded-xl border border-[#765341] p-4 text-sm leading-7 text-[#ffc5ae]">
            {active.error} Your raw input remains available to edit.
          </p>
        ) : null}
      </section>
      <section className="panel space-y-4 p-5 sm:p-7" aria-labelledby={id + "-prediction"}>
        <h2 id={id + "-prediction"} className="text-2xl font-semibold">
          2. Predict before revealing
        </h2>
        <label className={labelClass} htmlFor={id + "-prediction-input"}>
          {predictionLabel}
        </label>
        <input
          id={id + "-prediction-input"}
          className={fieldClass}
          value={prediction}
          onChange={(event) => {
            setPrediction(event.target.value);
            setRevealed(false);
          }}
          type="text"
          inputMode="text"
          maxLength={160}
          autoComplete="off"
          spellCheck={false}
          aria-invalid={predicted === "invalid"}
          aria-describedby={id + "-prediction-help"}
        />
        <p
          id={id + "-prediction-help"}
          className={"text-xs leading-6 " + (predicted === "invalid" ? "text-[#ffc5ae]" : "text-[#91a4bb]")}
        >
          Optional exact integer or p/q; leave blank to explore without a prediction. This local check gives
          no score.
          {predicted === "invalid"
            ? " Finish the fraction or use a smaller exact integer/fraction before revealing."
            : ""}
        </p>
        <button
          type="button"
          className="btn btn-primary min-h-11"
          disabled={!ready}
          onClick={() => setRevealed(true)}
        >
          Reveal calculation
        </button>
      </section>
      <p role="status" aria-live="polite" aria-atomic="true" className="text-sm leading-7 text-[#bed5ec]">
        {revealed && ready ? announcement : ""}
      </p>
      {revealed && ready ? (
        <section className="panel min-w-0 space-y-5 p-5 sm:p-7" aria-labelledby={id + "-inspection"}>
          <h2 id={id + "-inspection"} className="text-2xl font-semibold">
            3. Inspect the calculation
          </h2>
          <p className="text-sm leading-7 text-[#b7d9cf]">
            {predicted === "match"
              ? "Your prediction matches the exact model."
              : predicted === "different"
                ? "Your prediction differs. Compare the exact operations and explain the difference."
                : "No prediction was entered. Use the exact calculation to make a new conjecture."}
          </p>
          {mode === "secants" && secants.ok ? <SecantInspection value={secants.value} /> : null}
          {mode === "forward" && pairs.ok ? <ForwardInspection value={pairs.value} /> : null}
          {mode === "taylor" && taylors.ok ? <TaylorInspection value={taylors.value} /> : null}
        </section>
      ) : null}
      <section className="panel space-y-4 p-5 sm:p-7" aria-labelledby={id + "-explain"}>
        <h2 id={id + "-explain"} className="text-2xl font-semibold">
          4. Explain your reasoning
        </h2>
        <label className={labelClass} htmlFor={id + "-explanation"}>
          Explain this experiment in your own words
        </label>
        <textarea
          id={id + "-explanation"}
          className={fieldClass + " min-h-32"}
          maxLength={4000}
          value={explanations[mode]}
          onChange={(event) => setExplanations({ ...explanations, [mode]: event.target.value })}
          aria-describedby={id + "-scope"}
        />
        <p id={id + "-scope"} className="text-xs leading-6 text-[#91a4bb]">
          Raw setup and explanation drafts stay only in this visit; refreshing or leaving the page closes
          them. Changing inputs or experiment clears the prediction and revealed result. This page makes no
          learning, storage or network writes.
        </p>
      </section>
    </div>
  );
}
