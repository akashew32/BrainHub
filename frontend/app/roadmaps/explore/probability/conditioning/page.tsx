import { ProbabilityLab } from "@/components/roadmaps/probability-lab";
import Link from "next/link";
import { probabilityPresetForTopic } from "@/lib/probability-lab";

export const metadata = {
  title: "Conditioning Lab — BrainHub",
  description:
    "Build a weighted finite probability space and inspect exact events, conditional probabilities, Bayes' rule and independence.",
};

export default async function ConditioningLabPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  const preset = probabilityPresetForTopic(query.lesson);
  return (
    <div className="min-w-0 space-y-6">
      <Link
        className="inline-flex min-h-11 items-center text-sm text-[#9eacc0] hover:text-white"
        href="/roadmaps/probability#stage-2"
      >
        Probability spaces and conditioning
      </Link>
      <header className="panel p-6 sm:p-9">
        <p className="metric text-[#8ac3ff]">Predict, normalize, explain · Exact finite probabilities</p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-5xl">Conditioning Lab</h1>
        <p className="mt-4 max-w-3xl leading-8 text-[#a6b7cc]">
          Choose weighted outcomes and event memberships, then inspect which outcomes survive new information.
          Compare conditional probabilities in both directions and test independence using exact fractions.
        </p>
        <p className="mt-3 max-w-3xl text-sm leading-7 text-[#91a4bb]">
          This finite experiment illustrates the authored conditioning lessons. It does not save a score,
          record study time, complete lessons, or unlock exams. Its results concern this specified finite
          sample space; broader measure-theoretic conclusions require their own assumptions.
        </p>
      </header>
      <ProbabilityLab key={preset} initialPresetId={preset} />
    </div>
  );
}
