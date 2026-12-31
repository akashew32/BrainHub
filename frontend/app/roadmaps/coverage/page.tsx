import type { Metadata } from "next";
import Link from "next/link";
import { StageCoverageView } from "@/components/roadmaps/stage-coverage";

export const metadata: Metadata = {
  title: "Stage Coverage and Readiness — BrainHub",
  description:
    "Compare authored mathematics lessons, planned outlines and your current independent full-practice readiness across every roadmap stage.",
};
export default function CoveragePage() {
  return (
    <div>
      <nav aria-label="Coverage destinations" className="mb-7 flex flex-wrap gap-5 text-sm text-[#a8bfd9]">
        <Link className="inline-flex min-h-11 items-center" href="/roadmaps">
          All roadmaps
        </Link>
        <Link className="inline-flex min-h-11 items-center" href="/roadmaps/learning">
          Learning dashboard
        </Link>
      </nav>
      <header className="mb-8 max-w-3xl">
        <p className="metric text-[#63e6be]">Curriculum coverage</p>
        <h1 className="mt-3 text-4xl font-semibold tracking-[-.04em] sm:text-6xl">
          See what is taught.
          <br />
          Know what your practice supports.
        </h1>
        <p className="mt-4 leading-7 text-[#98a4b5]">
          All five subjects, every planned stage, and current owned practice evidence. Browse any topic while
          using stage-specific readiness to plan your next full practice set.
        </p>
      </header>
      <StageCoverageView />
    </div>
  );
}
