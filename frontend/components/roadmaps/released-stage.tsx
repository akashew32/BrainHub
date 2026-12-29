"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { useCurriculumIndex } from "@/lib/use-curriculum-index";

export function ReleasedStage({
  roadmapSlug,
  stageIndex,
  children,
}: {
  roadmapSlug: string;
  stageIndex: number;
  children: ReactNode;
}) {
  const availability = useCurriculumIndex();
  if (availability.loading)
    return (
      <p className="panel p-6" role="status">
        Confirming authored stage availability…
      </p>
    );
  if (availability.error || !availability.index)
    return (
      <section className="panel p-6" role="alert">
        <h2 className="text-xl font-semibold">Stage availability is unconfirmed</h2>
        <p className="mt-3 leading-7 text-[#a6b6cb]">
          {availability.error ?? "Please retry when connected."}
        </p>
        <button type="button" className="btn mt-4 min-h-11" onClick={availability.refresh}>
          Retry stage availability
        </button>
      </section>
    );
  if (
    !availability.index.roadmaps.some(
      (stage) => stage.slug === roadmapSlug && stage.stage_index === stageIndex,
    )
  )
    return (
      <section className="panel p-6">
        <h2 className="text-xl font-semibold">This stage is a curriculum outline</h2>
        <p className="mt-3 leading-7 text-[#a6b6cb]">
          An authored lesson set and stage assessments have not been released here yet.
        </p>
        <Link
          className="btn mt-4 inline-flex min-h-11 items-center"
          href={`/roadmaps/${roadmapSlug}#stage-${stageIndex + 1}`}
        >
          Return to this curriculum stage
        </Link>
      </section>
    );
  return children;
}
