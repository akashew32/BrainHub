"use client";

import { useId, useState } from "react";
import {
  analyzeFunction,
  analyzeRelation,
  closureAdditions,
  complementRelation,
  emptyRelation,
  inverseRelation,
  relationClosure,
  relationExperimentForTopic,
  resizeRelation,
  type ClosureMode,
  type FunctionAnalysis,
  type Relation,
  type RelationAnalysis,
  type RelationProperty,
} from "@/lib/relations-lab";

const propertyNames: RelationProperty[] = ["reflexive", "symmetric", "antisymmetric", "transitive"];
const capital = (value: string) => value[0].toUpperCase() + value.slice(1);
const setText = (values: readonly number[]) => `{${values.join(", ")}}`;
const pairText = ([a, b]: readonly number[]) => `(${a}, ${b})`;
const fromPairs = (n: number, pairs: readonly (readonly number[])[]) => {
  const matrix = emptyRelation(n);
  pairs.forEach(([a, b]) => {
    matrix[a - 1][b - 1] = true;
  });
  return matrix;
};
export const RELATION_PRESETS = [
  {
    name: "A chain before closure",
    matrix: fromPairs(4, [
      [1, 2],
      [2, 3],
      [3, 4],
    ]),
  },
  {
    name: "Two equivalence classes",
    matrix: fromPairs(4, [
      [1, 1],
      [1, 3],
      [3, 1],
      [3, 3],
      [2, 2],
      [2, 4],
      [4, 2],
      [4, 4],
    ]),
  },
  {
    name: "A diamond partial order",
    matrix: fromPairs(4, [
      [1, 1],
      [2, 2],
      [3, 3],
      [4, 4],
      [1, 2],
      [1, 3],
      [1, 4],
      [2, 4],
      [3, 4],
    ]),
  },
  {
    name: "A two-cycle and an isolated point",
    matrix: fromPairs(3, [
      [1, 2],
      [2, 1],
    ]),
  },
  {
    name: "Equality on four elements",
    matrix: fromPairs(4, [
      [1, 1],
      [2, 2],
      [3, 3],
      [4, 4],
    ]),
  },
  {
    name: "A cyclic bijection",
    matrix: fromPairs(4, [
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 1],
    ]),
  },
] as const;
type Predictions = Record<RelationProperty, string>;
const noPredictions = (): Predictions => ({
  reflexive: "",
  symmetric: "",
  antisymmetric: "",
  transitive: "",
});
function explain(property: RelationProperty, analysis: RelationAnalysis): string {
  const result = analysis.properties[property],
    [a, b, c] = result.witness ?? [];
  if (result.holds) {
    return {
      reflexive: "Every diagonal pair (a, a) is included.",
      symmetric: "Every included (a, b) has its reverse (b, a).",
      antisymmetric: "No two distinct elements relate in both directions; diagonal pairs are allowed.",
      transitive: "Every two-edge chain a R b and b R c has the required pair a R c.",
    }[property];
  }
  return {
    reflexive: `The diagonal pair (${a}, ${a}) is missing.`,
    symmetric: `(${a}, ${b}) is included, but (${b}, ${a}) is missing.`,
    antisymmetric: `Distinct elements ${a} and ${b} relate both ways: (${a}, ${b}) and (${b}, ${a}).`,
    transitive: `(${a}, ${b}) and (${b}, ${c}) are included, but (${a}, ${c}) is missing.`,
  }[property];
}

function HasseDiagram({ hasse, id }: { hasse: NonNullable<RelationAnalysis["hasse"]>; id: string }) {
  const positions = new Map<number, [number, number]>();
  hasse.levels.forEach((level, index) =>
    level.forEach((element, column) =>
      positions.set(element, [
        (600 * (column + 1)) / (level.length + 1),
        260 - index * (220 / Math.max(1, hasse.levels.length - 1)),
      ]),
    ),
  );
  return (
    <figure className="space-y-3">
      <svg
        viewBox="0 0 600 300"
        className="max-h-80 w-full rounded-xl bg-[#101c2c]"
        role="img"
        aria-labelledby={`${id}-title`}
        aria-describedby={`${id}-description`}
      >
        <title id={`${id}-title`}>Hasse diagram</title>
        <desc id={`${id}-description`}>
          Lower elements are below upper elements. Lines show cover pairs only; loops and transitively implied
          edges are omitted. The same information is listed below.
        </desc>
        {hasse.edges.map(([a, b]) => {
          const [x1, y1] = positions.get(a)!,
            [x2, y2] = positions.get(b)!;
          return <line key={`${a}-${b}`} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#8da5c2" strokeWidth={3} />;
        })}
        {[...positions].map(([element, [x, y]]) => (
          <g key={element}>
            <circle cx={x} cy={y} r={19} fill="#143c34" stroke="#63e6be" strokeWidth={2} />
            <text x={x} y={y + 6} textAnchor="middle" fill="white" fontSize={18}>
              {element}
            </text>
          </g>
        ))}
      </svg>
      <figcaption className="text-sm leading-7">
        Cover pairs (lower, upper): {hasse.edges.length ? hasse.edges.map(pairText).join(", ") : "none"}.
        Layers, from bottom to top: {hasse.levels.map(setText).join(" → ")}.
      </figcaption>
    </figure>
  );
}

function FunctionFacts({ result }: { result: FunctionAnalysis }) {
  return (
    <div className="space-y-3 text-sm leading-7">
      <p>
        Injective: {result.injective ? "yes" : "no"}. Surjective onto the selected codomain:{" "}
        {result.surjective ? "yes" : "no"}. Bijective: {result.bijective ? "yes" : "no"}.
      </p>
      {result.collision ? (
        <p>
          Collision: inputs {result.collision[0]} and {result.collision[1]} both map to {result.collision[2]},
          so injectivity fails.
        </p>
      ) : (
        <p>No output has two distinct inputs.</p>
      )}
      {result.missingValue !== null ? (
        <p>Missing codomain value: {result.missingValue} has no preimage, so surjectivity fails.</p>
      ) : (
        <p>Every codomain value has a preimage.</p>
      )}
      <ul className="space-y-1" aria-label="Function fibers">
        {result.fibers.map((fiber) => (
          <li key={fiber.value}>
            Fiber over {fiber.value}: {setText(fiber.inputs)}
          </li>
        ))}
      </ul>
    </div>
  );
}

function FiniteFunctionLab() {
  const id = useId(),
    [domain, setDomain] = useState(2),
    [codomain, setCodomain] = useState(3),
    [outputs, setOutputs] = useState([1, 1]),
    [prediction, setPrediction] = useState(""),
    [reveal, setReveal] = useState<{
      result: FunctionAnalysis;
      prediction: string;
    } | null>(null);
  function resize(nextDomain: number, nextCodomain: number) {
    setDomain(nextDomain);
    setCodomain(nextCodomain);
    setOutputs((previous) =>
      Array.from({ length: nextDomain }, (_, a) => Math.min(previous[a] ?? 1, nextCodomain)),
    );
    setPrediction("");
    setReveal(null);
  }
  return (
    <section className="panel space-y-5 p-5 sm:p-7" aria-labelledby={`${id}-heading`}>
      <h2 className="text-2xl font-semibold" id={`${id}-heading`}>
        Finite maps and their fibers
      </h2>
      <p className="text-sm leading-7 text-[#a6b7cc]">
        A function chooses exactly one output per input. Its codomain is part of the question: a value not
        used by any input makes surjectivity fail. Domain and codomain labels belong to separate sets, even
        when they share numerals.
      </p>
      <div className="flex flex-wrap gap-4">
        <label>
          Domain size
          <select
            className="input mt-2 block"
            value={domain}
            onChange={(e) => resize(Number(e.target.value), codomain)}
          >
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <label>
          Codomain size
          <select
            className="input mt-2 block"
            value={codomain}
            onChange={(e) => resize(domain, Number(e.target.value))}
          >
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
      </div>
      <fieldset className="flex flex-wrap gap-4 rounded-xl border border-[#293548] p-4">
        <legend className="px-2">Assign one output to every input</legend>
        {outputs.map((output, a) => (
          <label key={a}>
            f({a + 1})
            <select
              className="input mt-2 block"
              value={output}
              onChange={(e) => {
                const selected = Number(e.target.value);
                setOutputs((previous) => previous.map((value, i) => (i === a ? selected : value)));
                setPrediction("");
                setReveal(null);
              }}
            >
              {Array.from({ length: codomain }, (_, b) => (
                <option key={b} value={b + 1}>
                  {b + 1}
                </option>
              ))}
            </select>
          </label>
        ))}
      </fieldset>
      <label className="block text-sm">
        Predict this map (optional)
        <select
          className="input mt-2 block w-full"
          value={prediction}
          disabled={reveal !== null}
          onChange={(e) => setPrediction(e.target.value)}
        >
          <option value="">Choose before revealing</option>
          <option value="both">Injective and surjective</option>
          <option value="injective">Injective only</option>
          <option value="surjective">Surjective only</option>
          <option value="neither">Neither</option>
        </select>
      </label>
      <button
        className="btn btn-primary min-h-11"
        type="button"
        onClick={() =>
          setReveal({
            result: analyzeFunction(domain, codomain, outputs),
            prediction,
          })
        }
      >
        Reveal map and fibers
      </button>
      {reveal ? (
        <div className="space-y-3 rounded-xl border border-[#34594f] p-4" aria-labelledby={`${id}-result`}>
          <h3 className="text-lg font-semibold" id={`${id}-result`}>
            Map analysis
          </h3>
          <p role="status" className="text-sm">
            Map revealed.
            {reveal.prediction
              ? ` Your prediction ${reveal.prediction === (reveal.result.bijective ? "both" : reveal.result.injective ? "injective" : reveal.result.surjective ? "surjective" : "neither") ? "agrees" : "differs"}.`
              : ""}{" "}
            Change an assignment to start a new prediction.
          </p>
          <FunctionFacts result={reveal.result} />
        </div>
      ) : null}
      <details className="text-sm leading-7">
        <summary className="min-h-11 cursor-pointer">Why fibers explain the definitions</summary>
        <p>
          Injective means each fiber has at most one input. Surjective means every codomain fiber is nonempty.
          Bijective means each fiber has exactly one input. With more inputs than outputs a collision is
          unavoidable; with fewer inputs than outputs some fiber must be empty. Equal finite sizes make
          injectivity and surjectivity equivalent, but they are different conditions when the sizes differ.
        </p>
      </details>
    </section>
  );
}

export function RelationsLab({ initialTopic }: { initialTopic?: unknown } = {}) {
  const initial = relationExperimentForTopic(initialTopic);
  const id = useId(),
    [matrix, setMatrix] = useState<boolean[][]>(() =>
      RELATION_PRESETS[initial.preset].matrix.map((row) => [...row]),
    ),
    [preset, setPreset] = useState(String(initial.preset)),
    [predictions, setPredictions] = useState<Predictions>(noPredictions),
    [reveal, setReveal] = useState<{
      analysis: RelationAnalysis;
      predictions: Predictions;
    } | null>(null),
    [closureMode, setClosureMode] = useState<ClosureMode>("transitive"),
    [closureShown, setClosureShown] = useState(false),
    [reflection, setReflection] = useState("");
  const n = matrix.length,
    elements = Array.from({ length: n }, (_, a) => a + 1);
  function start(next: Relation, nextPreset = "") {
    setMatrix(next.map((row) => [...row]));
    setPreset(nextPreset);
    setPredictions(noPredictions());
    setReveal(null);
    setClosureShown(false);
  }
  const additions = closureShown ? closureAdditions(matrix, closureMode) : [];
  return (
    <div className="space-y-6">
      {initial.focus === "maps" ? <FiniteFunctionLab /> : null}
      <section className="panel min-w-0 space-y-6 p-5 sm:p-7" aria-labelledby={`${id}-heading`}>
        <div>
          <p className="metric text-[#63e6be]">Predict, inspect, explain</p>
          <h2 className="mt-2 text-2xl font-semibold" id={`${id}-heading`}>
            Build a finite relation
          </h2>
          <p className="mt-3 text-sm leading-7 text-[#a6b7cc]">
            Choose which ordered pairs belong to R. Matrix rows are first coordinates; columns are second
            coordinates. Predict properties before revealing their witnesses. All checks enumerate this finite
            universe exactly.
          </p>
        </div>
        <div className="flex flex-wrap gap-4">
          <label className="min-w-56 flex-1 text-sm">
            Relation example
            <select
              className="input mt-2 block w-full"
              value={preset}
              onChange={(e) => {
                const value = e.target.value;
                if (value === "") {
                  setPreset("");
                  return;
                }
                const next = RELATION_PRESETS[Number(value)];
                if (next) start(next.matrix, value);
              }}
            >
              <option value="">Custom relation</option>
              {RELATION_PRESETS.map((value, i) => (
                <option key={value.name} value={i}>
                  {value.name}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            Universe size
            <select
              className="input mt-2 block"
              value={n}
              onChange={(e) => start(resizeRelation(matrix, Number(e.target.value)))}
            >
              {[1, 2, 3, 4, 5, 6].map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </label>
        </div>
        <p className="text-sm leading-7">
          U = {setText(elements)}. A relation is a subset of U × U: {n * n} possible pairs and {2 ** (n * n)}{" "}
          possible relations in its power set. This lab checks one selected relation; it does not enumerate
          that power set.
        </p>
        <div
          className="overflow-x-auto rounded-xl border border-[#293548]"
          tabIndex={0}
          role="region"
          aria-label="Editable relation matrix"
        >
          <table className="w-full text-center text-sm">
            <caption className="p-3 text-left text-[#a6b7cc]">
              Toggle a pair: 1 is included, 0 is absent. Row a, column b means a R b.
            </caption>
            <thead>
              <tr>
                <th scope="col" className="p-2">
                  a \ b
                </th>
                {elements.map((a) => (
                  <th key={a} scope="col" className="p-2">
                    {a}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {matrix.map((row, a) => (
                <tr key={a}>
                  <th scope="row" className="p-2">
                    {a + 1}
                  </th>
                  {row.map((edge, b) => (
                    <td key={b} className="p-1">
                      <button
                        type="button"
                        className={`min-h-11 min-w-11 rounded-lg border ${edge ? "border-[#63e6be] bg-[#173c34] text-[#b4ffe5]" : "border-[#35435a] bg-[#101927] text-[#a6b7cc]"}`}
                        aria-label={`Pair (${a + 1}, ${b + 1})`}
                        aria-pressed={edge}
                        onClick={() => {
                          const next = matrix.map((values) => [...values]);
                          next[a][b] = !edge;
                          start(next);
                        }}
                      >
                        {edge ? "1" : "0"}
                      </button>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap gap-3">
          <button type="button" className="btn min-h-11" onClick={() => start(complementRelation(matrix))}>
            Complement in U × U
          </button>
          <button type="button" className="btn min-h-11" onClick={() => start(inverseRelation(matrix))}>
            Reverse every pair
          </button>
          <button type="button" className="btn min-h-11" onClick={() => start(emptyRelation(n))}>
            Clear all pairs
          </button>
        </div>
        <fieldset
          className="grid gap-4 rounded-xl border border-[#293548] p-4 sm:grid-cols-2"
          disabled={reveal !== null}
        >
          <legend className="px-2">Predict each property (optional)</legend>
          {propertyNames.map((property) => (
            <label className="text-sm" key={property}>
              Predict {property}
              <select
                className="input mt-2 block w-full"
                value={predictions[property]}
                onChange={(e) => {
                  const prediction = e.target.value;
                  setPredictions((previous) => ({
                    ...previous,
                    [property]: prediction,
                  }));
                }}
              >
                <option value="">Unsure</option>
                <option value="yes">Holds</option>
                <option value="no">Fails</option>
              </select>
            </label>
          ))}
        </fieldset>
        <button
          className="btn btn-primary min-h-11"
          type="button"
          onClick={() => {
            setReveal({
              analysis: analyzeRelation(matrix),
              predictions: { ...predictions },
            });
            setClosureShown(false);
          }}
        >
          Reveal properties and witnesses
        </button>
        <p className="text-xs leading-6 text-[#91a4bb]">
          Predictions lock for this reveal. Editing a pair, resizing, or replacing the relation starts a new
          experiment and clears those predictions. No score or learning credit is recorded.
        </p>
        {reveal ? (
          <div
            className="min-w-0 space-y-6 rounded-xl border border-[#34594f] p-4"
            aria-labelledby={`${id}-results`}
          >
            <h3 className="text-xl font-semibold" id={`${id}-results`}>
              Relation analysis
            </h3>
            <p role="status" className="text-sm">
              Properties revealed for the current relation. Every failure below includes a concrete
              counterexample.
            </p>
            <p className="break-words text-sm leading-7">
              R = {reveal.analysis.pairs.length ? `{${reveal.analysis.pairs.map(pairText).join(", ")}}` : "∅"}
              .
            </p>
            <ul className="space-y-3">
              {propertyNames.map((property) => (
                <li key={property} className="rounded-lg border border-[#293548] p-3">
                  <h4 className="font-semibold">
                    {capital(property)}: {reveal.analysis.properties[property].holds ? "holds" : "fails"}
                  </h4>
                  <p className="mt-1 text-sm leading-7">{explain(property, reveal.analysis)}</p>
                  {reveal.predictions[property] ? (
                    <p className="text-xs text-[#a6b7cc]">
                      Your prediction{" "}
                      {reveal.predictions[property] ===
                      (reveal.analysis.properties[property].holds ? "yes" : "no")
                        ? "agrees"
                        : "differs"}
                      .
                    </p>
                  ) : null}
                </li>
              ))}
            </ul>
            <section className="space-y-3" aria-labelledby={`${id}-classes`}>
              <h4 className="text-lg font-semibold" id={`${id}-classes`}>
                Equivalence classes
              </h4>
              {reveal.analysis.equivalenceClasses ? (
                <>
                  <p className="text-sm leading-7">
                    Reflexivity, symmetry and transitivity all hold, so these classes form a partition of U.
                    Every element appears in exactly one class.
                  </p>
                  <p className="font-mono text-sm">
                    {reveal.analysis.equivalenceClasses.map(setText).join(" | ")}
                  </p>
                </>
              ) : (
                <p className="text-sm leading-7">
                  This relation is not an equivalence relation. Classes are shown here only when reflexivity,
                  symmetry and transitivity all hold.
                </p>
              )}
            </section>
            <section className="space-y-3" aria-labelledby={`${id}-hasse`}>
              <h4 className="text-lg font-semibold" id={`${id}-hasse`}>
                Partial order and Hasse diagram
              </h4>
              {reveal.analysis.hasse ? (
                <>
                  <p className="text-sm leading-7">
                    Reflexivity, antisymmetry and transitivity all hold. Remove the diagonal loops to get a
                    strict DAG; keep only cover pairs for its unique transitive reduction. Higher placement
                    means larger in this order, not a larger numeric label.
                  </p>
                  <HasseDiagram hasse={reveal.analysis.hasse} id={`${id}-diagram`} />
                </>
              ) : (
                <p className="text-sm leading-7">
                  A Hasse diagram is shown only for a partial order. This relation fails reflexivity,
                  antisymmetry or transitivity; reducing an arbitrary cyclic relation would not define the
                  partial-order diagram taught here.
                </p>
              )}
            </section>
            <section className="space-y-3" aria-labelledby={`${id}-function`}>
              <h4 className="text-lg font-semibold" id={`${id}-function`}>
                Does R describe a function U → U?
              </h4>
              {reveal.analysis.functionView.valid ? (
                <>
                  <p className="text-sm leading-7">
                    Every row contains exactly one included pair, so each input has exactly one output.
                  </p>
                  <FunctionFacts result={reveal.analysis.functionView.analysis} />
                </>
              ) : (
                <p className="text-sm leading-7">
                  Input {reveal.analysis.functionView.input} has {reveal.analysis.functionView.outputs.length}{" "}
                  outputs {setText(reveal.analysis.functionView.outputs)}. A function requires exactly one
                  output per input, so this relation is not a function U → U.
                </p>
              )}
            </section>
            <fieldset className="space-y-4 rounded-xl border border-[#293548] p-4">
              <legend className="px-2 font-semibold">Least closures under inclusion</legend>
              <label className="block text-sm">
                Closure operation
                <select
                  className="input mt-2 block w-full"
                  value={closureMode}
                  onChange={(e) => {
                    setClosureMode(e.target.value as ClosureMode);
                    setClosureShown(false);
                  }}
                >
                  <option value="transitive">Transitive: positive-length paths</option>
                  <option value="reflexive">Reflexive: add every diagonal pair</option>
                  <option value="reflexive-transitive">Reflexive-transitive: zero-or-more edges</option>
                </select>
              </label>
              <p className="text-sm leading-7">
                Positive-length reachability does not automatically include (a,a): it requires a loop or a
                cycle returning to a. Zero-length paths include every (a,a), even at isolated elements. A
                closure adds required pairs and removes none.
              </p>
              <button type="button" className="btn min-h-11" onClick={() => setClosureShown(true)}>
                Reveal closure additions
              </button>
              {closureShown ? (
                <div className="space-y-3">
                  <p role="status" className="text-sm">
                    {additions.length} new pairs required by this closure.
                  </p>
                  {additions.length ? (
                    <ul className="space-y-2 text-sm leading-7" aria-label="Closure witnesses">
                      {additions.map((addition) => (
                        <li key={addition.pair.join("-")}>
                          {pairText(addition.pair)} —{" "}
                          {addition.reason === "zero-length"
                            ? `zero-length path at ${addition.path[0]}`
                            : `positive-length path ${addition.path.join(" → ")}`}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm">The relation already has the selected closure property.</p>
                  )}
                  <button
                    type="button"
                    className="btn min-h-11"
                    onClick={() => start(relationClosure(matrix, closureMode))}
                  >
                    Use this closure as a new experiment
                  </button>
                </div>
              ) : null}
            </fieldset>
          </div>
        ) : null}
        <details className="text-sm leading-7">
          <summary className="min-h-11 cursor-pointer">Definitions and common traps</summary>
          <ul className="list-disc space-y-2 pl-5">
            <li>Reflexive: every a has a R a. Symmetric: a R b implies b R a.</li>
            <li>
              Antisymmetric: a R b and b R a imply a=b. It allows loops and is different from not symmetric.
            </li>
            <li>Transitive: a R b and b R c imply a R c, including cases with repeated elements.</li>
            <li>
              A relation with no pairs is symmetric, antisymmetric and transitive vacuously; on this nonempty
              universe it is not reflexive.
            </li>
            <li>
              Complement and reversing pairs are set operations, not closure operations. They may remove pairs
              or change properties. A Hasse reduction removes only strict-order pairs implied by longer paths.
            </li>
          </ul>
        </details>
      </section>
      {initial.focus === "maps" ? null : <FiniteFunctionLab />}
      <section className="panel p-5 sm:p-7">
        <label className="block text-sm" htmlFor={`${id}-reflection`}>
          Explain one witness or closure step in your own words
        </label>
        <textarea
          id={`${id}-reflection`}
          className="input mt-2 min-h-28 w-full"
          maxLength={2000}
          value={reflection}
          onChange={(e) => setReflection(e.target.value)}
        />
        <p className="mt-2 text-xs leading-6 text-[#91a4bb]">
          These notes stay on this page during your visit. They are not saved, graded, or sent to a server.
        </p>
      </section>
    </div>
  );
}
