import type { Metadata } from "next";
import Link from "next/link";
import { rowReductionPresetForTopic } from "@/lib/row-reduction-lab";
import { RowReductionLab } from "@/components/roadmaps/row-reduction-lab";

export const metadata: Metadata = {
  title: "Linear Systems Lab — BrainHub",
  description:
    "Explore exact row operations, reduced echelon form, rank, free variables and complete affine solution families.",
};
export default async function LinearSystemsLabPage({
  searchParams,
}: {
  searchParams: Promise<{ lesson?: string | string[] }>;
}) {
  const preset = rowReductionPresetForTopic((await searchParams).lesson);
  return (
    <div className="space-y-6">
      <Link
        className="inline-flex min-h-11 items-center text-sm text-[#9eacc0] hover:text-white"
        href="/roadmaps/linear-algebra#stage-2"
      >
        ← Linear Algebra curriculum
      </Link>
      <header className="panel p-6 sm:p-9">
        <p className="metric text-[#63e6be]">Exact arithmetic · Complete solution families</p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-5xl">Linear Systems Lab</h1>
        <p className="mt-4 max-w-3xl leading-8 text-[#a6b7cc]">
          Predict whether a system has one solution, infinitely many, or none. Try your own reversible row
          operations, undo them, or follow an exact Gauss–Jordan reduction one step at a time. Connect the
          pivots to a particular solution and every homogeneous direction.
        </p>
        <p className="mt-3 max-w-3xl text-sm leading-7 text-[#91a4bb]">
          This exploration keeps your experiments during this visit. It does not record study time, complete
          lessons, or unlock exams. Use the linked lessons for graded practice.
        </p>
        <Link
          className="btn mt-4 inline-flex min-h-11 items-center"
          href="/roadmaps/linear-algebra/gaussian-and-gauss-jordan-elimination"
        >
          Study elimination and solution sets →
        </Link>
      </header>
      <RowReductionLab key={preset} initialPreset={preset} />
    </div>
  );
}
