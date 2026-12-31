import type { Metadata } from "next";
import Link from "next/link";
import { StageRevisionWorkspace } from "@/components/roadmaps/stage-revision-workspace";
import { parseRevisionLocation } from "@/lib/stage-revision";
import { Suspense } from "react";

export const metadata: Metadata = {
  title: "Stage Revision Workspace — BrainHub",
  description:
    "Prepare a visit-local mathematics revision plan using authoritative stage readiness, topic checklists and explicit focused-study links.",
};
export default async function RevisionPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const location = parseRevisionLocation(await searchParams);
  return (
    <div className="min-w-0 space-y-7">
      <nav aria-label="Revision navigation" className="flex flex-wrap gap-5 text-sm text-[#a3bfdc]">
        <Link className="inline-flex min-h-11 items-center" href="/roadmaps">
          All roadmaps
        </Link>
        <Link className="inline-flex min-h-11 items-center" href="/roadmaps/coverage">
          Stage coverage
        </Link>
        <Link className="inline-flex min-h-11 items-center" href="/roadmaps/learning">
          Learning dashboard
        </Link>
      </nav>
      <header className="max-w-3xl">
        <p className="metric text-[#63e6be]">Prepare · Retrieve · Reflect</p>
        <h1 className="mt-3 text-4xl font-semibold tracking-[-.04em] sm:text-6xl">
          Stage Revision Workspace
        </h1>
        <p className="mt-4 leading-7 text-[#a3b5cc]">
          Bring six related topics into one place. Use current independent full-practice evidence to choose
          your next step, while keeping a separate personal plan for this visit.
        </p>
      </header>
      <Suspense
        fallback={
          <p className="panel p-5" role="status">
            Opening your revision-stage workspace…
          </p>
        }
      >
        <StageRevisionWorkspace location={location} />
      </Suspense>
    </div>
  );
}
