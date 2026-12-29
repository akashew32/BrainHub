import type { Metadata } from "next";
import Link from "next/link";
import { LimitsLab } from "@/components/roadmaps/limits-lab";
import { limitsModeForTopic, nearbyFamilyForTopic } from "@/lib/limits-lab";

export const metadata: Metadata = {
  title: "Limits and Continuity Lab — BrainHub",
  description:
    "Predict exact bisection brackets, compare one-sided limits with point values, and inspect epsilon–delta certificates for fixed function families.",
};
export default async function LimitsLabPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  const mode = limitsModeForTopic(query.lesson),
    family = nearbyFamilyForTopic(query.lesson);
  return (
    <div className="min-w-0 space-y-6">
      <Link
        className="inline-flex min-h-11 items-center text-sm text-[#9eacc0] hover:text-white"
        href="/roadmaps/calculus#stage-2"
      >
        Limits and continuity curriculum
      </Link>
      <header className="panel p-6 sm:p-9">
        <p className="metric text-[#c4b5fd]">Predict, reveal, explain · Limits and continuity</p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-5xl">Limits and Continuity Lab</h1>
        <p className="mt-4 max-w-3xl leading-8 text-[#a6b7cc]">
          Inspect exact root brackets, separate a function&apos;s nearby behavior from its assigned point
          value, and test a radius against a requested output tolerance. Every experiment uses a small,
          defined family connected to the authored second calculus stage.
        </p>
        <p className="mt-3 max-w-3xl text-sm leading-7 text-[#91a4bb]">
          Exact identities, interval signs, and bounds certify the stated conclusions. Finite probe tables and
          sampled plots provide evidence; they do not prove a general limit. This page does not save scores,
          record study time, complete lessons, or unlock exams.
        </p>
      </header>
      <LimitsLab key={`${mode}-${family}`} initialMode={mode} initialNearbyFamily={family} />
    </div>
  );
}
