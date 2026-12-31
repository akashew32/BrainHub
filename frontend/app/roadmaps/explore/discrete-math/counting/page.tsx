import type { Metadata } from "next";
import Link from "next/link";
import { ConstrainedCountingLab } from "@/components/roadmaps/constrained-counting-lab";
import { constrainedCountingModeForTopic } from "@/lib/constrained-counting-lab-types";

export const metadata: Metadata = {
  title: "Constrained Counting Lab — BrainHub",
  description:
    "Count bounded integer allocations, marked-subset incidences and sharp pigeonhole thresholds with exact arithmetic and finite witnesses.",
};

export default async function ConstrainedCountingPage({
  searchParams,
}: {
  searchParams: Promise<{ lesson?: string | string[] }>;
}) {
  const mode = constrainedCountingModeForTopic((await searchParams).lesson);
  return (
    <div className="min-w-0 space-y-6">
      <nav aria-label="Constrained counting navigation" className="flex flex-wrap gap-x-6 gap-y-2">
        <Link
          href="/roadmaps/discrete-math#stage-3"
          className="inline-flex min-h-11 items-center text-sm text-[#9eacc0] hover:text-white"
        >
          ← Discrete Math curriculum
        </Link>
        <Link
          href="/roadmaps/explore"
          className="inline-flex min-h-11 items-center text-sm text-[#9eacc0] hover:text-white"
        >
          All exploration labs
        </Link>
      </nav>
      <header className="panel p-6 sm:p-9">
        <p className="metric text-[#f5c878]">Exact counts · Two decompositions · Attaining witnesses</p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-5xl">Constrained Counting Lab</h1>
        <p className="mt-4 max-w-3xl leading-8 text-[#a6b7cc]">
          Predict a finite count, then compare two exact ways to obtain it. Set individual allocation bounds,
          count the same marked-subset objects from two directions, or prove a sharp pigeonhole threshold with
          an explicit allocation just below it.
        </p>
        <p className="mt-3 max-w-3xl text-sm leading-7 text-[#91a4bb]">
          These public experiments run locally during this visit. They do not save answers or scores, record
          study time, complete lessons, grant mastery or unlock exams. Curriculum connections identify topic
          context; open a topic to check whether its current teaching is authored or an outline. The capacity
          experiment concerns finite allocations, rather than general Ramsey-number calculations.
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <Link
            href="/roadmaps/discrete-math/stars-and-bars"
            className="btn inline-flex min-h-11 items-center"
          >
            Study bounded allocations
          </Link>
          <Link
            href="/roadmaps/discrete-math/double-counting"
            className="btn inline-flex min-h-11 items-center"
          >
            Study double counting
          </Link>
        </div>
      </header>
      <ConstrainedCountingLab key={mode} initialMode={mode} />
    </div>
  );
}
