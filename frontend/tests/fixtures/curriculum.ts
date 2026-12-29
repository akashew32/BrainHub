import type { CurriculumIndex } from "@/lib/bookmarks";
import { learningRoadmaps, roadmapMap } from "@/lib/roadmaps";
import { slugifyTopic } from "@/lib/roadmap-utils";

export function curriculumIndexFixture(
  additional: Array<{ slug: string; stageIndex: number }> = [],
): CurriculumIndex {
  const stages = [
    ...learningRoadmaps.map((roadmap) => ({ slug: roadmap.slug, stageIndex: 0 })),
    ...additional,
  ];
  return {
    version: 1,
    pass_score: 75,
    roadmaps: stages.map(({ slug, stageIndex }) => ({
      slug,
      stage_index: stageIndex,
      lessons: roadmapMap[slug]!.stages[stageIndex]!.topics.map((title) => ({
        title,
        topic_slug: slugifyTopic(title),
        question_count: 10,
      })),
    })),
  };
}
