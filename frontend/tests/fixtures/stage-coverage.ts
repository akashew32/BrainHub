import type { StageCoverage } from "@/lib/stage-coverage";
import { learningRoadmaps } from "@/lib/roadmaps";
import { slugifyTopic } from "@/lib/roadmap-utils";
import { stageHref } from "@/lib/curriculum-stages";

export function coverageFixture(): StageCoverage {
  const generated_at = "2027-01-10T12:00:00Z";
  return {
    version: 1,
    basis: "owned_current_full_practice",
    generated_at,
    pass_score: 75,
    profile_state: "available",
    notice: "Current owned full practice only. Every lesson remains browsable.",
    roadmaps: learningRoadmaps.map((roadmap) => ({
      slug: roadmap.slug,
      stages: roadmap.stages.map((stage, index) => {
        const authored = index < 3,
          ready = index === 0 ? 6 : index === 1 ? 5 : 0;
        return {
          stage_index: index,
          topic_slugs: stage.topics.map(slugifyTopic),
          availability: authored ? "authored" : "outline",
          stage_url: `/roadmaps/${roadmap.slug}#stage-${index + 1}`,
          exam_url: authored ? stageHref(roadmap.slug, "exam", index) : null,
          readiness_state: authored ? "available" : "not_applicable",
          readiness: authored
            ? {
                roadmap_slug: roadmap.slug,
                stage_index: index,
                generated_at,
                eligible: ready === 6,
                ready_lessons: ready,
                required_lessons: 6,
                pass_score: 75,
                lessons: stage.topics.map((title, i) => ({
                  topic_slug: slugifyTopic(title),
                  title,
                  practice_count: 8,
                  exam_count: 2,
                  best_score: i < ready ? 100 : null,
                  best_independent_score: i < ready ? 100 : null,
                  completed_attempts: i < ready ? 1 : 0,
                  untracked_attempts: 0,
                  outdated_attempts: 0,
                  status: i < ready ? "ready" : "practice_needed",
                  reason:
                    i < ready
                      ? "Current independent full practice qualifies."
                      : "Complete the full current practice set.",
                  study_url: `/roadmaps/${roadmap.slug}/${slugifyTopic(title)}`,
                  last_attempt_at: i < ready ? generated_at : null,
                })),
                blueprint: {
                  total_questions: 12,
                  kinds: { number: 8, choice: 4 },
                  difficulties: { foundation: 4, core: 8 },
                  hints_allowed: false,
                },
              }
            : null,
          error: null,
        };
      }),
    })),
  };
}
