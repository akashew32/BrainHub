import Link from "next/link";
import { DistributionsLab } from "@/components/roadmaps/distributions-lab";
import { distributionPresetForTopic } from "@/lib/distributions-lab-types";

export const metadata = {
  title: "Discrete Distributions Lab — BrainHub",
  description:
    "Explore exact finite PMFs, inclusive CDFs, quantiles, transformed values, independent sums, binomial laws and generating-function moments.",
};
export default async function DistributionsLabPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  const preset = distributionPresetForTopic(query.lesson);
  return (
    <div className="min-w-0 space-y-6">
      <Link
        className="inline-flex min-h-11 items-center text-sm text-[#9eacc0] hover:text-white"
        href="/roadmaps/probability#stage-3"
      >
        Discrete random variables
      </Link>
      <header className="panel p-6 sm:p-9">
        <p className="metric text-[#8ac3ff]">Predict, transform, compare · Exact finite laws</p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-5xl">Discrete Distributions Lab</h1>
        <p className="mt-4 max-w-3xl leading-8 text-[#a6b7cc]">
          Build a random variable from weighted records, inspect its inclusive CDF and lower quantiles, then
          compare nonlinear transformations and independent draws. Construct a binomial law one independent
          trial at a time.
        </p>
        <p className="mt-3 max-w-3xl text-sm leading-7 text-[#91a4bb]">
          Rational calculations concern the complete finite models stated here. Infinite waiting-time and
          Poisson laws are not approximated by a silently truncated table. Predictions and reveals stay in
          this visit and earn no learning credit.
        </p>
      </header>
      <DistributionsLab key={preset} initialPreset={preset} />
    </div>
  );
}
