import type { Metadata } from "next";
import Link from "next/link";
import { RelationsLab } from "@/components/roadmaps/relations-lab";

export const metadata: Metadata = {
  title: "Finite Relations Lab — BrainHub",
  description:
    "Explore finite sets, relation properties, equivalence classes, partial orders, reachability closures and function fibers with exact witnesses.",
};
export default async function DiscreteMathLabPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  return (
    <div className="space-y-6">
      <Link
        className="inline-flex min-h-11 items-center text-sm text-[#9eacc0] hover:text-white"
        href="/roadmaps/discrete-math"
      >
        ← Discrete Math curriculum
      </Link>
      <header className="panel p-6 sm:p-9">
        <p className="metric text-[#63e6be]">Finite sets · Relations · Maps</p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-5xl">Finite Relations Lab</h1>
        <p className="mt-4 max-w-3xl leading-8 text-[#a6b7cc]">
          Build a relation, predict its properties, then inspect exact counterexamples, equivalence classes
          and Hasse cover pairs. Compare positive-length reachability with reflexive-transitive closure, and
          explore how finite-map fibers determine injectivity and surjectivity.
        </p>
        <p className="mt-3 max-w-3xl text-sm leading-7 text-[#91a4bb]">
          This learning tool keeps experiments during your visit. It does not record study time, complete
          lessons, save answers or unlock exams. The separate logic lab remains available for propositions and
          truth tables.
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <Link
            className="btn inline-flex min-h-11 items-center"
            href="/roadmaps/discrete-math/equivalence-relations-and-partitions"
          >
            Study equivalence relations →
          </Link>
          <Link className="btn inline-flex min-h-11 items-center" href="/roadmaps/explore/logic">
            Open the logic lab →
          </Link>
        </div>
      </header>
      <RelationsLab
        key={typeof query.lesson === "string" ? query.lesson : "default"}
        initialTopic={query.lesson}
      />
    </div>
  );
}
