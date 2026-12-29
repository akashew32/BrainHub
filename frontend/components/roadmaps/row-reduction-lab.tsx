"use client";

import { useId, useState } from "react";
import {
  analyzeSystem,
  SYSTEM_PRESETS,
  transformSystem,
  normalizeRationalEntry,
  type Reduction,
  type RowOperation,
} from "@/lib/row-reduction-lab";

const clone = (rows: readonly (readonly string[])[]) => rows.map((row) => [...row]);
const vector = (values: string[]) => `[${values.join(", ")}]`;
function operationText(op: RowOperation) {
  if (op.type === "swap") return `Exchange rows ${op.a + 1} and ${op.b + 1}`;
  if (op.type === "scale") return `Multiply all of row ${op.row + 1} by ${op.factor}`;
  return `Add ${op.factor} times row ${op.source + 1} to row ${op.target + 1}`;
}

export function RowReductionLab({ initialPreset = 0 }: { initialPreset?: number }) {
  const selectedPreset =
    Number.isInteger(initialPreset) && initialPreset >= 0 && initialPreset < SYSTEM_PRESETS.length
      ? initialPreset
      : 0;
  const id = useId();
  const [raw, setRaw] = useState<string[][]>(() => clone(SYSTEM_PRESETS[selectedPreset].rows));
  const [result, setResult] = useState<Reduction | null>(null);
  const [preset, setPreset] = useState(String(selectedPreset));
  const [step, setStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [prediction, setPrediction] = useState("");
  const [reflection, setReflection] = useState("");
  const [opType, setOpType] = useState<RowOperation["type"]>("add");
  const [source, setSource] = useState(0);
  const [target, setTarget] = useState(1);
  const [factor, setFactor] = useState("-2");
  const [history, setHistory] = useState<Array<{ raw: string[][]; label: string }>>([]);
  const [notice, setNotice] = useState("");
  const variables = raw[0].length - 1;
  function invalidate() {
    setPrediction("");
    setResult(null);
    setStep(0);
    setError(null);
    setNotice("");
  }
  function resize(rows: number, columns: number) {
    setPreset("");
    setRaw((previous) =>
      Array.from({ length: rows }, (_, r) =>
        Array.from({ length: columns + 1 }, (_, c) =>
          c === columns
            ? (previous[r]?.at(-1) ?? "0")
            : previous[r] && c < previous[r].length - 1
              ? previous[r][c]
              : "0",
        ),
      ),
    );
    setSource(0);
    setTarget(Math.min(1, rows - 1));
    setHistory([]);
    invalidate();
  }
  function reveal() {
    try {
      setResult(analyzeSystem(raw));
      setStep(0);
      setError(null);
      setNotice("");
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Check the matrix entries.");
    }
  }
  function apply() {
    const op: RowOperation =
      opType === "swap"
        ? { type: "swap", a: source, b: target }
        : opType === "scale"
          ? { type: "scale", row: target, factor }
          : { type: "add", target, source, factor };
    try {
      const next = transformSystem(raw, op);
      setHistory((previous) => [...previous.slice(-39), { raw: clone(raw), label: operationText(op) }]);
      setRaw(next);
      setPreset("");
      invalidate();
      setNotice(operationText(op) + ". The right-hand side changed with its row.");
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Check the selected operation.");
    }
  }
  const shown = result && step > 0 ? result.steps[step - 1].matrix : raw;
  function invalidEntry(value: string) {
    if (!error) return false;
    try {
      normalizeRationalEntry(value);
      return false;
    } catch {
      return true;
    }
  }
  const invalidFactor =
    invalidEntry(factor) ||
    Boolean(
      error &&
      opType === "scale" &&
      (() => {
        try {
          return normalizeRationalEntry(factor) === "0";
        } catch {
          return true;
        }
      })(),
    );
  return (
    <section className="panel min-w-0 space-y-6 p-5 sm:p-7" aria-labelledby={`${id}-heading`}>
      <div>
        <p className="metric text-[#63e6be]">Predict, reduce, explain</p>
        <h2 className="mt-2 text-2xl font-semibold" id={`${id}-heading`}>
          Follow every augmented row
        </h2>
        <p className="mt-3 text-sm leading-7 text-[#a6b7cc]">
          Choose or edit a real linear system. Entries use integers or fractions, such as -2 or 3/4. Every row
          includes its right-hand side. Results and row operations use exact fractions.
        </p>
      </div>
      <label className="block text-sm">
        Example system
        <select
          className="input mt-2 block w-full"
          value={preset}
          onChange={(event) => {
            setPreset(event.target.value);
            if (event.target.value === "") return;
            const preset = SYSTEM_PRESETS[Number(event.target.value)];
            if (preset) {
              setRaw(clone(preset.rows));
              setSource(0);
              setTarget(Math.min(1, preset.rows.length - 1));
              setHistory([]);
              invalidate();
            }
          }}
        >
          <option value="">Custom system</option>
          {SYSTEM_PRESETS.map((preset, i) => (
            <option value={i} key={preset.name}>
              {preset.name}
            </option>
          ))}
        </select>
      </label>
      <div className="flex flex-wrap gap-4">
        <label className="text-sm">
          Equations
          <select
            className="input mt-2 block"
            value={raw.length}
            onChange={(event) => resize(Number(event.target.value), variables)}
          >
            {[1, 2, 3, 4].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Variables
          <select
            className="input mt-2 block"
            value={variables}
            onChange={(event) => resize(raw.length, Number(event.target.value))}
          >
            {[1, 2, 3, 4].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div
        className="overflow-x-auto rounded-xl border border-[#293548]"
        tabIndex={0}
        role="region"
        aria-label="Editable augmented matrix"
      >
        <table className="w-full text-sm">
          <caption className="p-3 text-left text-[#a6b7cc]">Coefficient entries | right-hand side</caption>
          <thead>
            <tr>
              <th scope="col" className="p-2">
                Row
              </th>
              {Array.from({ length: variables }, (_, i) => (
                <th scope="col" key={i} className="p-2">
                  x{i + 1}
                </th>
              ))}
              <th scope="col" className="border-l border-[#536378] p-2">
                RHS
              </th>
            </tr>
          </thead>
          <tbody>
            {raw.map((row, r) => (
              <tr key={r}>
                <th scope="row" className="p-2">
                  {r + 1}
                </th>
                {row.map((entry, c) => (
                  <td key={c} className={`p-1 ${c === variables ? "border-l border-[#536378]" : ""}`}>
                    <input
                      className="input min-h-11 w-20"
                      value={entry}
                      maxLength={160}
                      aria-label={`Row ${r + 1}, ${c === variables ? "right-hand side" : `x${c + 1}`}`}
                      aria-invalid={invalidEntry(entry) || undefined}
                      aria-describedby={invalidEntry(entry) ? `${id}-error` : undefined}
                      onChange={(event) => {
                        const next = clone(raw);
                        next[r][c] = event.target.value;
                        setRaw(next);
                        setPreset("");
                        setHistory([]);
                        invalidate();
                      }}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <fieldset className="rounded-xl border border-[#293548] p-4">
        <legend className="px-2 font-semibold">Try a reversible row operation</legend>
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-sm">
            Operation
            <select
              className="input mt-2 block"
              value={opType}
              onChange={(event) => setOpType(event.target.value as RowOperation["type"])}
            >
              <option value="add">Add a multiple of another row</option>
              <option value="swap">Exchange rows</option>
              <option value="scale">Multiply a row</option>
            </select>
          </label>
          {opType !== "scale" ? (
            <label className="text-sm">
              Source row
              <select
                className="input mt-2 block"
                value={source}
                onChange={(event) => setSource(Number(event.target.value))}
              >
                {raw.map((_, i) => (
                  <option key={i} value={i}>
                    Row {i + 1}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <label className="text-sm">
            Target row
            <select
              className="input mt-2 block"
              value={target}
              onChange={(event) => setTarget(Number(event.target.value))}
            >
              {raw.map((_, i) => (
                <option key={i} value={i}>
                  Row {i + 1}
                </option>
              ))}
            </select>
          </label>
          {opType !== "swap" ? (
            <label className="text-sm">
              Row multiplier
              <input
                className="input mt-2 block w-28"
                value={factor}
                maxLength={160}
                aria-invalid={invalidFactor || undefined}
                aria-describedby={invalidFactor ? `${id}-error` : undefined}
                onChange={(event) => setFactor(event.target.value)}
              />
            </label>
          ) : null}
          <button type="button" className="btn min-h-11" onClick={apply}>
            Apply row operation
          </button>
          <button
            type="button"
            className="btn min-h-11"
            disabled={!history.length}
            onClick={() => {
              const previous = history.at(-1);
              if (previous) {
                setRaw(previous.raw);
                setPreset("");
                setHistory((items) => items.slice(0, -1));
                invalidate();
                setNotice(`Undid: ${previous.label}`);
              }
            }}
          >
            Undo row operation
          </button>
        </div>
        <p className="mt-3 text-xs leading-6 text-[#91a4bb]">
          Keep variable columns in their original order. Up to forty recent manual operations can be undone.
          Editing an entry or changing dimensions starts a new experiment.
        </p>
      </fieldset>
      <label className="block text-sm">
        Predict the solution set (optional)
        <select
          className="input mt-2 block w-full"
          value={prediction}
          onChange={(event) => setPrediction(event.target.value)}
        >
          <option value="">Make a prediction before revealing</option>
          <option value="unique">One solution</option>
          <option value="infinite">Infinitely many solutions</option>
          <option value="inconsistent">No solution</option>
        </select>
      </label>
      <button type="button" className="btn btn-primary min-h-11" onClick={reveal}>
        Reveal row reduction
      </button>
      {error ? (
        <p
          role="alert"
          id={`${id}-error`}
          className="rounded-xl border border-[#765c39] p-4 text-sm text-[#edc59a]"
        >
          {error} Your entries are preserved.
        </p>
      ) : null}
      {notice ? (
        <p role="status" className="text-sm text-[#a6b7cc]">
          {notice}
        </p>
      ) : null}
      {result ? (
        <div
          className="min-w-0 space-y-4 rounded-xl border border-[#34594f] bg-[#0c1715] p-4"
          aria-labelledby={`${id}-results`}
        >
          <h3 className="text-xl font-semibold" id={`${id}-results`}>
            Exact reduction and solution set
          </h3>
          <p role="status">
            {result.classification === "unique"
              ? "One solution"
              : result.classification === "infinite"
                ? "Infinitely many solutions"
                : "No solution"}
            .
            {prediction
              ? ` Your prediction ${prediction === result.classification ? "agrees" : "differs"}; use the pivot rows to explain why.`
              : ""}
          </p>
          <p className="text-sm leading-7">
            Coefficient rank: {result.rankA}. Augmented rank: {result.rankAugmented}.{" "}
            {result.classification === "inconsistent"
              ? "The right-hand side adds a pivot, so a zero coefficient row contradicts its nonzero right-hand side."
              : `The ranks agree. There ${result.freeColumns.length === 1 ? "is 1 free variable" : `are ${result.freeColumns.length} free variables`}.`}
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <button
              className="btn min-h-11"
              type="button"
              disabled={step === 0}
              onClick={() => setStep((i) => i - 1)}
            >
              Previous reduction step
            </button>
            <button
              className="btn min-h-11"
              type="button"
              disabled={step === result.steps.length}
              onClick={() => setStep((i) => i + 1)}
            >
              Next reduction step
            </button>
            <span className="text-sm">
              Step {step} of {result.steps.length}
            </span>
          </div>
          <p className="text-sm" aria-live="polite">
            {step === 0 ? "Original augmented matrix" : operationText(result.steps[step - 1].operation)}
          </p>
          <div
            className="overflow-x-auto"
            role="region"
            tabIndex={0}
            aria-label="Exact matrix at the selected reduction step"
          >
            <table className="w-full font-mono text-sm">
              <caption className="sr-only">Augmented matrix, step {step}</caption>
              <thead>
                <tr>
                  <th scope="col" className="p-2">
                    Row
                  </th>
                  {Array.from({ length: variables }, (_, i) => (
                    <th scope="col" className="p-2" key={i}>
                      x{i + 1}
                    </th>
                  ))}
                  <th scope="col" className="border-l border-[#536378] p-2">
                    RHS
                  </th>
                </tr>
              </thead>
              <tbody>
                {shown.map((row, r) => (
                  <tr key={r}>
                    <th className="p-2" scope="row">
                      {r + 1}
                    </th>
                    {row.map((entry, c) => (
                      <td
                        key={c}
                        className={`p-3 text-center ${c === variables ? "border-l border-[#536378]" : ""}`}
                      >
                        {entry}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-sm leading-7">
            Pivot variable columns:{" "}
            {result.pivotColumns.length ? result.pivotColumns.map((c) => `x${c}`).join(", ") : "none"}. Free
            variable columns:{" "}
            {result.freeColumns.length ? result.freeColumns.map((c) => `x${c}`).join(", ") : "none"}.
          </p>
          {result.particular ? (
            <p className="text-sm leading-7">
              A particular solution with every free coordinate zero is {vector(result.particular)}.
              {result.classification === "unique"
                ? " This is the unique solution."
                : " Every solution is this vector plus a real linear combination of the homogeneous directions below."}
            </p>
          ) : (
            <p className="text-sm leading-7">
              There is no particular solution to this right-hand side. The associated homogeneous system Ax =
              0 still has its own solution directions.
            </p>
          )}
          {result.nullDirections.length ? (
            <ol className="list-decimal space-y-2 pl-5 font-mono text-sm">
              {result.nullDirections.map((direction, i) => (
                <li key={i}>
                  {vector(direction)} · free column x{result.freeColumns[i]}
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-sm leading-7">The homogeneous system has only the zero vector.</p>
          )}
          <p className="text-sm leading-7 text-[#a6b7cc]">
            Each direction sets its named free coordinate to one and the other free coordinates to zero. This
            fixes a convenient basis; other equivalent bases can describe the same nullspace. Row reduction
            preserves the solution set because each complete augmented-row operation has an inverse.
          </p>
        </div>
      ) : null}
      <label className="block text-sm">
        Explain the pivotal step in your own words
        <textarea
          className="input mt-2 min-h-28 w-full"
          value={reflection}
          maxLength={2000}
          onChange={(event) => setReflection(event.target.value)}
        />
        <span className="mt-2 block text-xs text-[#91a4bb]">
          Reflection stays on this page during the visit. It does not grade or save learning credit.
        </span>
      </label>
    </section>
  );
}
