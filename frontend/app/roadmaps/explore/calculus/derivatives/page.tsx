import type { Metadata } from "next";
import Link from "next/link";
import { DerivativeLab } from "@/components/roadmaps/derivative-lab";
import { derivativeModeForTopic } from "@/lib/derivative-lab-types";

export const metadata: Metadata = {
  title: "Derivative and Local Models Lab — BrainHub",
  description:
    "Compare exact polynomial secants with a proved derivative, propagate forward tangents, and certify finite Taylor remainders with rational arithmetic.",
};
export default async function DerivativeLabPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  const mode = derivativeModeForTopic(query.lesson);
  return (
    <div className="min-w-0 space-y-6">
      <nav className="flex flex-wrap gap-x-6 gap-y-2" aria-label="Derivative lab navigation">
        <Link
          className="inline-flex min-h-11 items-center text-sm text-[#9eacc0] hover:text-white"
          href="/roadmaps/calculus#stage-3"
        >
          Differential calculus curriculum
        </Link>
        <Link
          className="inline-flex min-h-11 items-center text-sm text-[#9eacc0] hover:text-white"
          href="/roadmaps/explore"
        >
          All exploration labs
        </Link>
      </nav>
      <header className="panel p-6 sm:p-9">
        <p className="metric text-[#c4b5fd]">Predict, reveal, explain · Differential calculus</p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-5xl">
          Derivative and Local Models Lab
        </h1>
        <p className="mt-4 max-w-3xl leading-8 text-[#a6b7cc]">
          Compare secants with an exact local derivative, trace forward pairs through a bounded computation,
          and inspect Taylor coefficients with a proved polynomial remainder bound. Inputs are integers or
          exact fractions; these experiments do not evaluate arbitrary expressions.
        </p>
        <p className="mt-3 max-w-3xl text-sm leading-7 text-[#91a4bb]">
          Polynomial identities and derivative rules certify the conclusions. A finite table provides
          evidence, not a general limit proof. The page does not save scores or answers, record study time,
          complete lessons, unlock exams or grant mastery. Curriculum links identify topic context; open a
          topic to check its current lesson or outline.
        </p>
      </header>
      <DerivativeLab key={mode} initialMode={mode} />
    </div>
  );
}
