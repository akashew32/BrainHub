import type { Metadata } from "next";
import Link from "next/link";
import { SubspaceLab } from "@/components/roadmaps/subspace-lab";
import { subspacePresetForTopic } from "@/lib/subspace-lab-types";

export const metadata: Metadata = {
  title: "Subspace and Basis Lab — BrainHub",
  description:
    "Explore exact spans, original-generator bases, coefficient witnesses, separating functionals, subspace intersections and direct sums.",
};
export default async function SubspaceLabPage({
  searchParams,
}: {
  searchParams: Promise<{ lesson?: string | string[] }>;
}) {
  const preset = subspacePresetForTopic((await searchParams).lesson);
  return (
    <div className="min-w-0 space-y-6">
      <nav aria-label="Subspace lab navigation" className="flex flex-wrap gap-x-6 gap-y-2">
        <Link
          className="inline-flex min-h-11 items-center text-sm text-[#9eacc0] hover:text-white"
          href="/roadmaps/linear-algebra#stage-3"
        >
          ← Linear Algebra curriculum
        </Link>
        <Link
          className="inline-flex min-h-11 items-center text-sm text-[#9eacc0] hover:text-white"
          href="/roadmaps/explore"
        >
          All exploration labs
        </Link>
      </nav>
      <header className="panel p-6 sm:p-9">
        <p className="metric text-[#63e6be]">Exact witnesses · Original generators · Real vector spaces</p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-5xl">Subspace and Basis Lab</h1>
        <p className="mt-4 max-w-3xl leading-8 text-[#a6b7cc]">
          Predict which vectors can be generated, then inspect an exact coefficient witness or an
          independently checkable separating functional. Select an actual basis from your original vectors and
          compare two spans through their sum, intersection and direct-sum decompositions.
        </p>
        <p className="mt-3 max-w-3xl text-sm leading-7 text-[#91a4bb]">
          Experiments run locally during this visit. They do not save answers, record study time, complete
          lessons, grant mastery or unlock exams. Curriculum links identify related topics; open a topic to
          check whether its current teaching is an authored lesson or an outline.
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <Link
            className="btn inline-flex min-h-11 items-center"
            href="/roadmaps/linear-algebra/span-and-linear-independence"
          >
            Study span and independence
          </Link>
          <Link
            className="btn inline-flex min-h-11 items-center"
            href="/roadmaps/linear-algebra/direct-sums-and-quotient-spaces"
          >
            Study direct sums and quotients
          </Link>
        </div>
      </header>
      <SubspaceLab key={preset} initialPreset={preset} />
    </div>
  );
}
