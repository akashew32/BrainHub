import type { Metadata } from "next";
import Link from "next/link";
import { SequencesLab } from "@/components/roadmaps/sequences-lab";
import { sequenceModeForTopic } from "@/lib/sequences-lab-types";
export const metadata: Metadata = {
  title: "Sequence and Series Lab — BrainHub",
  description:
    "Explore exact epsilon and Cauchy certificates, recurring subsequence branches, infinite-tail extrema, remainder bounds and separate Cesaro values.",
};
export default async function SequencesLabPage({
  searchParams,
}: {
  searchParams: Promise<{ lesson?: string | string[] }>;
}) {
  const mode = sequenceModeForTopic((await searchParams).lesson);
  return (
    <div className="min-w-0 space-y-6">
      <nav className="flex flex-wrap gap-x-6 gap-y-2" aria-label="Sequence lab navigation">
        <Link
          className="inline-flex min-h-11 items-center text-sm text-[#9eacc0] hover:text-white"
          href="/roadmaps/real-analysis#stage-3"
        >
          ← Real Analysis curriculum
        </Link>
        <Link
          className="inline-flex min-h-11 items-center text-sm text-[#9eacc0] hover:text-white"
          href="/roadmaps/explore"
        >
          All exploration labs
        </Link>
      </nav>
      <header className="panel p-6 sm:p-9">
        <p className="metric text-[#8ac3ff]">
          Prove a tail · Inspect a finite sample · Explain the difference
        </p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-5xl">Sequence and Series Lab</h1>
        <p className="mt-4 max-w-3xl leading-8 text-[#a6b7cc]">
          Work with stated rational families whose infinite behavior has a mathematical justification. Compare
          strict limit and Cauchy boundaries, recurring branches and true tail bounds, then inspect exact
          partial sums and honest remainder certificates.
        </p>
        <p className="mt-3 max-w-3xl text-sm leading-7 text-[#91a4bb]">
          Finite samples and plots are observations. Infinite conclusions use the displayed family assumptions
          and proofs. The lab makes no API, storage, score, study-time or mastery writes. Topic links describe
          curriculum context; open a topic to confirm its current authored lesson or outline.
        </p>
      </header>
      <SequencesLab key={mode} initialMode={mode} />
    </div>
  );
}
