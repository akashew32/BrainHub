"use client";

import { useId, useRef, useState } from "react";
import { MathText } from "@/components/roadmaps/math-text";

export type WorkedExampleData = { prompt: string; steps: string[]; result: string };

/** Public teaching examples only. Assessment hints and grading remain separate. */
export function WorkedExample({ example, index }: { example: WorkedExampleData; index: number }) {
  return <ExampleDisclosure key={JSON.stringify(example)} example={example} index={index} />;
}

function ExampleDisclosure({ example, index }: { example: WorkedExampleData; index: number }) {
  const id = useId();
  const primary = useRef<HTMLButtonElement>(null);
  const [count, setCount] = useState(0);
  const [resultShown, setResultShown] = useState(false);
  const complete = resultShown;
  function reset() {
    setCount(0);
    setResultShown(false);
    primary.current?.focus();
  }
  function advance() {
    if (resultShown) {
      reset();
    } else if (count < example.steps.length) setCount(count + 1);
    else setResultShown(true);
  }
  return (
    <section aria-labelledby={`${id}-title`} className="min-w-0">
      <h3 id={`${id}-title`} className="font-semibold">
        Example {index + 1}
      </h3>
      <div className="mt-3 rounded-xl bg-[#0b1420] p-4 leading-8">
        <MathText>{example.prompt}</MathText>
      </div>
      <p className="mt-3 text-sm leading-7 text-[#a6b7cc]">
        Try the problem before revealing the reasoning. Open one step at a time or read the full worked
        solution.
      </p>
      <div className="mt-4 flex flex-wrap gap-3">
        <button
          ref={primary}
          type="button"
          className="btn min-h-11"
          aria-controls={`${id}-solution`}
          onClick={advance}
        >
          {complete
            ? "Hide solution and try again"
            : count < example.steps.length
              ? count === 0
                ? "Reveal first step"
                : "Reveal next step"
              : "Reveal result"}
        </button>
        <button
          type="button"
          className="btn min-h-11"
          disabled={complete}
          aria-controls={`${id}-solution`}
          onClick={() => {
            setCount(example.steps.length);
            setResultShown(true);
            primary.current?.focus();
          }}
        >
          Show full worked solution
        </button>
        {count > 0 && !complete ? (
          <button type="button" className="btn min-h-11" aria-controls={`${id}-solution`} onClick={reset}>
            Hide revealed steps
          </button>
        ) : null}
      </div>
      <p
        className="mt-3 text-xs leading-6 text-[#91a4bb]"
        role="status"
        aria-live="polite"
        aria-atomic="true"
      >
        Example {index + 1}: {count} of {example.steps.length} reasoning steps revealed.{" "}
        {complete ? "Result revealed." : "Result hidden."}
      </p>
      <div id={`${id}-solution`} className="min-w-0">
        {count > 0 ? (
          <ol
            className="mt-4 list-decimal space-y-3 pl-6 leading-8 text-[#aebfd3]"
            aria-label={`Revealed reasoning for example ${index + 1}`}
          >
            {example.steps.slice(0, count).map((step, i) => (
              <li key={i}>
                <MathText>{step}</MathText>
              </li>
            ))}
          </ol>
        ) : null}
        {resultShown ? (
          <div
            className="mt-4 rounded-xl border border-[#285541] bg-[#102019] p-4 leading-8 text-[#b7e2cd]"
            aria-label={`Worked result for example ${index + 1}`}
            role="group"
          >
            <MathText>{example.result}</MathText>
          </div>
        ) : null}
      </div>
    </section>
  );
}
