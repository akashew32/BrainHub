"use client";

import { useId, useRef, useState } from "react";
import {
  analyzeSubspaces,
  SubspaceLabError,
  SUBSPACE_ENTRY_LENGTH,
  type Membership,
  type SubspaceAnalysis,
} from "@/lib/subspace-lab";
import { SUBSPACE_PRESETS, subspacePreset } from "@/lib/subspace-lab-types";

const vector = (values: readonly string[]) => `[${values.join(", ")}]`;
const entryClass = "input min-h-11 w-full min-w-0 font-mono text-base";
const padded = (columns: readonly (readonly string[])[]) =>
  Array.from({ length: 4 }, (_, j) => Array.from({ length: 4 }, (_, i) => columns[j]?.[i] ?? "0"));
function fieldName(field?: string) {
  const generator = /^(A|B)-(\d)-(\d)$/.exec(field ?? "");
  if (generator)
    return `Generator ${generator[1]}${Number(generator[2]) + 1}, coordinate ${Number(generator[3]) + 1}`;
  const target = /^target-(\d)$/.exec(field ?? "");
  return target ? `Target coordinate ${Number(target[1]) + 1}` : "Experiment";
}
function VectorText({ values }: { values: readonly string[] }) {
  return <code className="break-words font-mono [overflow-wrap:anywhere]">{vector(values)}</code>;
}
function BasisList({ basis }: { basis: readonly (readonly string[])[] }) {
  return basis.length ? (
    <ul className="space-y-2">
      {basis.map((column, index) => (
        <li key={index}>
          <VectorText values={column} />
        </li>
      ))}
    </ul>
  ) : (
    <p>Empty basis for the zero subspace.</p>
  );
}
function MembershipEvidence({ value, count }: { value: Membership; count: number }) {
  return value.inSpan ? (
    <div className="space-y-3">
      <p>The target belongs to this span.</p>
      <p>
        Coefficients in the original generator order: <VectorText values={value.coefficients} />
        {count === 0 ? " (empty coefficient list)." : "."}
      </p>
      <p className="text-sm leading-7 text-[#a6b7cc]">
        This witness sets every free coefficient to zero. Every other representation is obtained by adding a
        coefficient relation. An empty sum represents only the zero vector.
      </p>
    </div>
  ) : (
    <div className="space-y-3">
      <p>The target is outside this span.</p>
      <p>
        A separating linear functional y: <VectorText values={value.separation.functional} />.
      </p>
      <p className="text-sm leading-7 text-[#a6b7cc]">
        For every generator, y · generator = 0, while y · target = 1. A linear combination of those generators
        cannot have this target value. The displayed functional is normalized by its value on the target.
      </p>
    </div>
  );
}

export function SubspaceLab({ initialPreset = 0 }: { initialPreset?: number }) {
  const selected =
    Number.isInteger(initialPreset) && initialPreset >= 0 && initialPreset < SUBSPACE_PRESETS.length
      ? initialPreset
      : 0;
  const first = subspacePreset(selected),
    id = useId();
  const [dimension, setDimension] = useState(first.dimension),
    [countA, setCountA] = useState(first.generators.length),
    [countB, setCountB] = useState(first.otherGenerators.length);
  const [rawA, setRawA] = useState(() => padded(first.generators)),
    [rawB, setRawB] = useState(() => padded(first.otherGenerators)),
    [target, setTarget] = useState(() => Array.from({ length: 4 }, (_, i) => first.target[i] ?? "0"));
  const [preset, setPreset] = useState(String(selected)),
    [result, setResult] = useState<SubspaceAnalysis | null>(null),
    [step, setStep] = useState(0);
  const [error, setError] = useState<{ message: string; field?: string } | null>(null),
    [prediction, setPrediction] = useState(""),
    [directPrediction, setDirectPrediction] = useState(""),
    [reflection, setReflection] = useState("");
  const fields = useRef<Record<string, HTMLInputElement | null>>({});
  const revealButton = useRef<HTMLButtonElement>(null);
  function invalidate() {
    setResult(null);
    setStep(0);
    setError(null);
    setPrediction("");
    setDirectPrediction("");
  }
  function load(index: number) {
    const value = subspacePreset(index);
    setRawA(padded(value.generators));
    setRawB(padded(value.otherGenerators));
    setTarget(Array.from({ length: 4 }, (_, i) => value.target[i] ?? "0"));
    setDimension(value.dimension);
    setCountA(value.generators.length);
    setCountB(value.otherGenerators.length);
    setPreset(String(index));
    invalidate();
  }
  function resize(kind: "dimension" | "A" | "B", value: number) {
    if (kind === "dimension") setDimension(value);
    else if (kind === "A") setCountA(value);
    else setCountB(value);
    setPreset("");
    invalidate();
  }
  function edit(family: "A" | "B", column: number, coordinate: number, value: string) {
    const setter = family === "A" ? setRawA : setRawB;
    setter((previous) =>
      previous.map((row, j) =>
        j === column ? row.map((entry, i) => (i === coordinate ? value : entry)) : row,
      ),
    );
    setPreset("");
    invalidate();
  }
  function reveal() {
    try {
      const value = analyzeSubspaces({
        dimension,
        generators: rawA.slice(0, countA).map((column) => column.slice(0, dimension)),
        otherGenerators: rawB.slice(0, countB).map((column) => column.slice(0, dimension)),
        target: target.slice(0, dimension),
      });
      setResult(value);
      setError(null);
      setStep(0);
    } catch (cause) {
      const problem =
        cause instanceof SubspaceLabError
          ? { message: cause.message, field: cause.field }
          : { message: "This exact experiment could not be analysed. Try smaller values or a preset." };
      setError(problem);
      setResult(null);
      if ("field" in problem && problem.field) fields.current[problem.field]?.focus();
    }
  }
  function input(field: string, label: string, value: string, onChange: (value: string) => void) {
    const invalid = error?.field === field;
    return (
      <label
        key={field}
        className="block min-w-0 text-sm leading-6 text-[#b9cbe0]"
        htmlFor={`${id}-${field}`}
      >
        {label}
        <input
          ref={(element) => {
            fields.current[field] = element;
          }}
          id={`${id}-${field}`}
          className={`${entryClass} mt-1`}
          type="text"
          inputMode="text"
          autoComplete="off"
          spellCheck={false}
          maxLength={SUBSPACE_ENTRY_LENGTH}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? `${id}-error` : `${id}-input-help`}
        />
      </label>
    );
  }
  function familyEditor(family: "A" | "B", raw: string[][], count: number) {
    return (
      <section className="min-w-0 space-y-4" aria-labelledby={`${id}-${family}-title`}>
        <h3 id={`${id}-${family}-title`} className="text-lg font-semibold">
          {family === "A" ? "Generators for U" : "Generators for W"}
        </h3>
        <p className="text-sm leading-7 text-[#a6b7cc]">
          {family === "A"
            ? "U is the real span of A1, A2, … in the listed order."
            : "W is the real span of B1, B2, … in the same ambient space."}
        </p>
        {count === 0 ? (
          <p className="rounded-lg border border-[#354962] p-3 text-sm leading-7">
            No generators: the span is the zero subspace. The empty generator list is independent.
          </p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {Array.from({ length: count }, (_, column) => (
              <fieldset className="min-w-0 space-y-2 rounded-xl border border-[#354962] p-3" key={column}>
                <legend className="px-1 text-sm font-semibold">
                  Generator {family}
                  {column + 1}
                </legend>
                <div className="grid grid-cols-2 gap-3">
                  {Array.from({ length: dimension }, (_, coordinate) =>
                    input(
                      `${family}-${column}-${coordinate}`,
                      `Generator ${family}${column + 1}, coordinate ${coordinate + 1}`,
                      raw[column][coordinate],
                      (value) => edit(family, column, coordinate, value),
                    ),
                  )}
                </div>
              </fieldset>
            ))}
          </div>
        )}
      </section>
    );
  }
  const currentStep = result?.steps[step];
  return (
    <div className="min-w-0 space-y-6">
      <section className="panel min-w-0 space-y-6 p-5 sm:p-7" aria-labelledby={`${id}-editor-title`}>
        <h2 id={`${id}-editor-title`} className="text-2xl font-semibold">
          Build two generated subspaces
        </h2>
        <label className="block text-sm font-medium" htmlFor={`${id}-preset`}>
          Example subspaces
          <select
            id={`${id}-preset`}
            className="input mt-2 min-h-11 w-full"
            value={preset}
            onChange={(event) => {
              if (event.target.value === "") setPreset("");
              else load(Number(event.target.value));
            }}
          >
            <option value="">Custom</option>
            {SUBSPACE_PRESETS.map((item, index) => (
              <option key={item.name} value={index}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="block text-sm" htmlFor={`${id}-dimension`}>
            Ambient dimension
            <select
              id={`${id}-dimension`}
              className="input mt-2 min-h-11 w-full"
              value={dimension}
              onChange={(event) => resize("dimension", Number(event.target.value))}
            >
              {[1, 2, 3, 4].map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm" htmlFor={`${id}-countA`}>
            Generators in U
            <select
              id={`${id}-countA`}
              className="input mt-2 min-h-11 w-full"
              value={countA}
              onChange={(event) => resize("A", Number(event.target.value))}
            >
              {[0, 1, 2, 3, 4].map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm" htmlFor={`${id}-countB`}>
            Generators in W
            <select
              id={`${id}-countB`}
              className="input mt-2 min-h-11 w-full"
              value={countB}
              onChange={(event) => resize("B", Number(event.target.value))}
            >
              {[0, 1, 2, 3, 4].map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </label>
        </div>
        <p id={`${id}-input-help`} className="text-sm leading-7 text-[#a6b7cc]">
          Enter integers or fractions, with at most six digits in each integer part. Entries stay exactly as
          typed. Resizing retains hidden entries during this visit; only visible entries are analysed. A
          preset or Reset replaces all entries. Exact arithmetic is bounded to 256-bit reduced fractions and a
          fixed operation budget.
        </p>
        {familyEditor("A", rawA, countA)}
        {familyEditor("B", rawB, countB)}
        <fieldset className="min-w-0 rounded-xl border border-[#354962] p-4">
          <legend className="px-1 text-lg font-semibold">Target vector</legend>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {Array.from({ length: dimension }, (_, coordinate) =>
              input(
                `target-${coordinate}`,
                `Target coordinate ${coordinate + 1}`,
                target[coordinate],
                (value) => {
                  setTarget((previous) => previous.map((entry, i) => (i === coordinate ? value : entry)));
                  setPreset("");
                  invalidate();
                },
              ),
            )}
          </div>
        </fieldset>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm leading-7" htmlFor={`${id}-predict`}>
            Predict target membership in U (optional)
            <select
              id={`${id}-predict`}
              className="input mt-2 min-h-11 w-full"
              value={prediction}
              disabled={result !== null}
              onChange={(event) => setPrediction(event.target.value)}
            >
              <option value="">Choose before revealing</option>
              <option value="in">Inside U</option>
              <option value="out">Outside U</option>
            </select>
          </label>
          <label className="block text-sm leading-7" htmlFor={`${id}-predict-direct`}>
            Predict whether U + W is direct (optional)
            <select
              id={`${id}-predict-direct`}
              className="input mt-2 min-h-11 w-full"
              value={directPrediction}
              disabled={result !== null}
              onChange={(event) => setDirectPrediction(event.target.value)}
            >
              <option value="">Choose before revealing</option>
              <option value="yes">Direct: zero intersection</option>
              <option value="no">Not direct: nonzero intersection</option>
            </select>
          </label>
        </div>
        <div className="flex flex-wrap gap-3">
          <button ref={revealButton} type="button" className="btn btn-primary min-h-11" onClick={reveal}>
            Reveal exact subspace analysis
          </button>
          <button
            type="button"
            className="btn min-h-11"
            disabled={!result}
            onClick={() => {
              invalidate();
              revealButton.current?.focus();
            }}
          >
            Hide analysis
          </button>
          <button
            type="button"
            className="btn min-h-11"
            onClick={() => load(preset === "" ? 0 : Number(preset))}
          >
            Reset example
          </button>
        </div>
        <p className="text-xs leading-6 text-[#91a4bb]">
          Reset reloads the selected example; Custom resets to the first example. Reflections below are
          retained. Closing this visit discards experiment entries and reflections.
        </p>
        {error ? (
          <p
            id={`${id}-error`}
            role="alert"
            className="rounded-lg border border-[#795046] p-3 text-sm leading-7 text-[#f2c4b6]"
          >
            {fieldName(error.field)}: {error.message}
          </p>
        ) : null}
      </section>
      {result ? (
        <section className="panel min-w-0 space-y-7 p-5 sm:p-7" aria-labelledby={`${id}-result-title`}>
          <h2 id={`${id}-result-title`} className="text-2xl font-semibold">
            Exact subspace analysis
          </h2>
          <div role="status" aria-live="polite" className="space-y-2 text-sm leading-7 text-[#b8d9c9]">
            <p>
              Dimension U = {result.rank}. Target {result.membership.inSpan ? "inside" : "outside"} U.{" "}
              {result.comparison.direct ? "The sum is direct." : "The sum is not direct."}
            </p>
            {prediction ? (
              <p>
                {(prediction === "in") === result.membership.inSpan
                  ? "Your membership prediction agrees."
                  : "Your membership prediction differs; inspect the witness below."}
              </p>
            ) : null}
            {directPrediction ? (
              <p>
                {(directPrediction === "yes") === result.comparison.direct
                  ? "Your direct-sum prediction agrees."
                  : "Your direct-sum prediction differs; inspect the intersection below."}
              </p>
            ) : null}
          </div>
          <dl className="grid gap-4 text-sm leading-7 sm:grid-cols-2">
            <div>
              <dt className="font-semibold">Dimension of U</dt>
              <dd>{result.rank}</dd>
            </div>
            <div>
              <dt className="font-semibold">Independent generator list A</dt>
              <dd>{result.independent ? "Yes" : "No"}</dd>
            </div>
            <div>
              <dt className="font-semibold">U fills the ambient space</dt>
              <dd>{result.spansAmbient ? "Yes" : "No"}</dd>
            </div>
            <div>
              <dt className="font-semibold">Coefficient nullity</dt>
              <dd>
                {result.nullity}: {countA} original coefficients − {result.rank} pivots.
              </dd>
            </div>
          </dl>
          <section className="space-y-3" aria-labelledby={`${id}-basis`}>
            <h3 id={`${id}-basis`} className="text-xl font-semibold">
              Basis selected from original generators
            </h3>
            <p className="text-sm leading-7 text-[#a6b7cc]">
              Pivot indices select original columns, in their input order. Reduced matrix columns can
              represent a different ambient subspace and are not substituted for these generators.
            </p>
            {result.basis.length ? (
              <ul className="space-y-2">
                {result.basis.map((column, index) => (
                  <li key={result.basisIndices[index]}>
                    A{result.basisIndices[index]} = <VectorText values={column} />
                  </li>
                ))}
              </ul>
            ) : (
              <p>Empty basis: U is the zero subspace.</p>
            )}
          </section>
          <section className="space-y-3" aria-labelledby={`${id}-membership`}>
            <h3 id={`${id}-membership`} className="text-xl font-semibold">
              Target membership in U
            </h3>
            <MembershipEvidence value={result.membership} count={countA} />
          </section>
          <section className="space-y-3" aria-labelledby={`${id}-relations`}>
            <h3 id={`${id}-relations`} className="text-xl font-semibold">
              Relations among the original generators
            </h3>
            <p className="text-sm leading-7 text-[#a6b7cc]">
              Each displayed coefficient vector c satisfies A c = 0. One free coefficient is set to one, the
              other free coefficients to zero. Their span gives every relation; these vectors live in
              coefficient space R^{countA}, not ambient space R^{dimension}.
            </p>
            {result.relationBasis.length ? (
              <BasisList basis={result.relationBasis} />
            ) : (
              <p>
                No nontrivial relations: the generator list is independent, including when the list is empty.
              </p>
            )}
          </section>
          <details className="rounded-xl border border-[#354962] p-4">
            <summary className="min-h-11 cursor-pointer text-lg font-semibold">
              Four fundamental subspaces and quotient dimension
            </summary>
            <div className="mt-4 space-y-5 text-sm leading-7">
              <p>
                The column space is U in R^{dimension}, with dimension {result.rank}. The row space is in R^
                {countA}, also with dimension {result.rank}.
              </p>
              <div>
                <h4 className="mb-2 font-semibold">Row-space basis from nonzero reduced rows</h4>
                <BasisList basis={result.rowBasis} />
              </div>
              <p>
                The coefficient nullspace has dimension {result.nullity}; its basis is the relation list
                above.
              </p>
              <div>
                <h4 className="mb-2 font-semibold">Left-nullspace basis in R^{dimension}</h4>
                <BasisList basis={result.leftNullBasis} />
              </div>
              <p>
                The quotient R^{dimension}/U has dimension {result.quotientDimension}. Its elements are
                cosets; this dimension does not choose representative vectors.
              </p>
            </div>
          </details>
          <section className="min-w-0 space-y-4" aria-labelledby={`${id}-reduction`}>
            <h3 id={`${id}-reduction`} className="text-xl font-semibold">
              Exact reduction certificate
            </h3>
            <p className="text-sm leading-7 text-[#a6b7cc]">
              The same row operations act on every generator column and on the target. Only generator columns
              are used as pivots. A zero generator row with a nonzero final entry witnesses nonmembership.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                className="btn min-h-11"
                disabled={step === 0}
                onClick={() => setStep((value) => value - 1)}
              >
                Previous exact step
              </button>
              <button
                type="button"
                className="btn min-h-11"
                disabled={step === result.steps.length - 1}
                onClick={() => setStep((value) => value + 1)}
              >
                Next exact step
              </button>
              <span className="text-sm">
                Step {step + 1} of {result.steps.length}
              </span>
            </div>
            {currentStep ? (
              <div
                className="min-w-0 overflow-x-auto rounded-xl border border-[#354962] p-3"
                tabIndex={0}
                role="region"
                aria-label="Exact generator and target table, horizontally scrollable"
              >
                <table className="w-full border-separate border-spacing-2 text-center font-mono text-sm">
                  <caption className="mb-2 text-left font-sans text-sm leading-7">
                    {currentStep.label}
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">Row</th>
                      {Array.from({ length: countA }, (_, j) => (
                        <th key={j} scope="col">
                          A{j + 1}
                        </th>
                      ))}
                      <th scope="col">Target</th>
                    </tr>
                  </thead>
                  <tbody>
                    {currentStep.augmented.map((row, i) => (
                      <tr key={i}>
                        <th scope="row">{i + 1}</th>
                        {row.map((entry, j) => (
                          <td key={j} className="max-w-40 break-all rounded bg-[#0c1624] p-2">
                            {entry}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
          </section>
          <section className="space-y-4 border-t border-[#354962] pt-6" aria-labelledby={`${id}-sum`}>
            <h3 id={`${id}-sum`} className="text-xl font-semibold">
              Sum, intersection and directness
            </h3>
            <p>
              dim U = {result.rank}; dim W = {result.comparison.otherRank}; dim(U + W) ={" "}
              {result.comparison.sumDimension}; dim(U ∩ W) = {result.comparison.intersectionDimension}.
            </p>
            <p className="text-sm leading-7 text-[#a6b7cc]">
              Dimension check: {result.rank} + {result.comparison.otherRank} −{" "}
              {result.comparison.sumDimension} = {result.comparison.intersectionDimension}. The intersection
              is constructed from A a = B b and then stripped of zero or redundant images, not merely inferred
              from its dimension.
            </p>
            <p>
              {result.comparison.direct
                ? "The intersection is zero, so U + W is the internal direct sum U ⊕ W."
                : "The intersection is nonzero, so U + W is not a direct sum."}{" "}
              {result.comparison.sumIsAmbient
                ? "The sum fills the whole ambient space."
                : "The sum is a proper subspace of the ambient space."}
            </p>
            <h4 className="font-semibold">Sum basis from original A/B generators</h4>
            {result.comparison.sumBasis.length ? (
              <ul className="space-y-2">
                {result.comparison.sumBasis.map((item) => (
                  <li key={`${item.family}${item.index}`}>
                    {item.family}
                    {item.index} = <VectorText values={item.vector} />
                  </li>
                ))}
              </ul>
            ) : (
              <p>The sum is zero and has an empty basis.</p>
            )}
            <h4 className="font-semibold">Intersection basis with two membership witnesses</h4>
            {result.comparison.intersectionBasis.length ? (
              <ul className="space-y-4">
                {result.comparison.intersectionBasis.map((item, index) => (
                  <li className="space-y-2 rounded-lg border border-[#354962] p-3" key={index}>
                    <p>
                      Common vector: <VectorText values={item.vector} />.
                    </p>
                    <p>
                      A coefficients: <VectorText values={item.coefficientsA} />; B coefficients:{" "}
                      <VectorText values={item.coefficientsB} />.
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p>The intersection is zero and has an empty basis.</p>
            )}
            <h4 className="font-semibold">Target in the sum</h4>
            {result.comparison.decomposition ? (
              <div className="space-y-3">
                <p>
                  Target = u + w with u = <VectorText values={result.comparison.decomposition.vectorA} /> and
                  w = <VectorText values={result.comparison.decomposition.vectorB} />.
                </p>
                <p>
                  A coefficients: <VectorText values={result.comparison.decomposition.coefficientsA} />; B
                  coefficients: <VectorText values={result.comparison.decomposition.coefficientsB} />.
                </p>
                <p className="text-sm leading-7 text-[#a6b7cc]">
                  {result.comparison.decomposition.uniqueVectors
                    ? "The vector pair (u, w) is unique. Coefficient lists inside a dependent generator family can still vary; vector-pair uniqueness is a different statement."
                    : "This is one vector pair. Add an intersection vector to u and subtract it from w to obtain other pairs with the same sum."}
                </p>
              </div>
            ) : (
              <MembershipEvidence value={result.comparison.sumMembership} count={countA + countB} />
            )}
          </section>
        </section>
      ) : null}
      <section className="panel space-y-3 p-5 sm:p-7" aria-labelledby={`${id}-reflection-title`}>
        <h2 id={`${id}-reflection-title`} className="text-xl font-semibold">
          Explain the witness
        </h2>
        <label className="block text-sm leading-7 text-[#a6b7cc]" htmlFor={`${id}-reflection`}>
          What proves membership, nonmembership or directness in your example?
        </label>
        <textarea
          id={`${id}-reflection`}
          className="input min-h-32 w-full resize-y leading-7"
          maxLength={2000}
          value={reflection}
          onChange={(event) => setReflection(event.target.value)}
        />
        <p className="text-xs leading-6 text-[#91a4bb]">
          This reflection stays only during this visit and is retained while you change or reset the
          experiment. It is not a graded proof or a saved note.
        </p>
      </section>
    </div>
  );
}
