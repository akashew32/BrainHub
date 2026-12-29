import Link from "next/link";
import { AnalysisLab } from "@/components/roadmaps/analysis-lab";
import { analysisModeForTopic } from "@/lib/analysis-lab";

export const metadata = {
  title: "Completeness Lab — BrainHub",
  description:
    "Construct rational density witnesses, compare finite and infinite nested intersections, and derive sharp bounds and exact epsilon thresholds for known analytic families.",
};
export default async function AnalysisLabPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams,
    mode = analysisModeForTopic(query.lesson);
  return (
    <div className="min-w-0 space-y-6">
      <Link
        className="inline-flex min-h-11 items-center text-sm text-[#9eacc0] hover:text-white"
        href="/roadmaps/real-analysis#stage-2"
      >
        The real number system
      </Link>
      <header className="panel p-6 sm:p-9">
        <p className="metric text-[#8ac3ff]">Construct, bound, explain · Exact rational models</p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-5xl">Completeness Lab</h1>
        <p className="mt-4 max-w-3xl leading-8 text-[#a6b7cc]">
          Build rational witnesses, inspect nested intervals and distinguish sampled extrema from sharp
          bounds. Each experiment separates its finite output from an argument about every index or real
          candidate in a specified family.
        </p>
        <p className="mt-3 max-w-3xl text-sm leading-7 text-[#91a4bb]">
          This local exploration does not save a score, record time, complete lessons or unlock exams. Exact
          fractions determine comparisons. Rounded previews and bounded drawings cannot establish an arbitrary
          infinite theorem.
        </p>
      </header>
      <AnalysisLab key={mode} initialMode={mode} />
    </div>
  );
}
