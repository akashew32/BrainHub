import type { CurriculumIndex } from "@/lib/bookmarks";
import { buildRoadmapSearchIndex, curriculumAuthoredKeys } from "@/lib/roadmap-search";
import { roadmapMap } from "@/lib/roadmaps";

export type ReleasedStage = CurriculumIndex["roadmaps"][number];

export function stageQueryIndex(value: string | string[] | undefined): number | null {
  if (value === undefined) return 0;
  return typeof value === "string" && /^(?:[1-9]|10)$/.test(value) ? Number(value) - 1 : null;
}

export function stageHref(roadmapSlug: string, destination: "exam" | "diagnostic", stageIndex = 0) {
  return `/roadmaps/${encodeURIComponent(roadmapSlug)}/${destination}${stageIndex ? `?stage=${stageIndex + 1}` : ""}`;
}

export function confirmedCurriculum(payload: unknown): {
  index: CurriculumIndex;
  authoredKeys: Set<string>;
} {
  const authoredKeys = curriculumAuthoredKeys(payload, buildRoadmapSearchIndex());
  const index = payload as CurriculumIndex;
  for (const stage of index.roadmaps) {
    const expected = roadmapMap[stage.slug]?.stages[stage.stage_index]?.topics.length;
    if (!expected || stage.lessons.length !== expected)
      throw new Error("Authored stage availability is incomplete. Please retry the curriculum index.");
  }
  return { index, authoredKeys };
}

export function releasedStageKey(roadmapSlug: string, stageIndex: number) {
  return `${roadmapSlug}:stage:${stageIndex}`;
}

export function releasedStages(index: CurriculumIndex | null, roadmapSlug: string): ReleasedStage[] {
  return (
    index?.roadmaps
      .filter((stage) => stage.slug === roadmapSlug)
      .sort((a, b) => a.stage_index - b.stage_index) ?? []
  );
}
