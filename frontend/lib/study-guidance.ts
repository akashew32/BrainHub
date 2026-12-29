import type { StudyGuidance } from "@/lib/curriculum";
import { stageHref } from "@/lib/curriculum-stages";
import { roadmapMap } from "@/lib/roadmaps";
import { slugifyTopic } from "@/lib/roadmap-utils";

const record = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const text = (value: unknown): value is string => typeof value === "string" && value.trim().length > 0;
export function validStudyGuidance(value: unknown, subject: string): value is StudyGuidance {
  const roadmap = roadmapMap[subject];
  if (
    !roadmap ||
    !record(value) ||
    value.version !== 1 ||
    value.basis !== "owned_current_full_practice" ||
    value.pass_score !== 75 ||
    !text(value.notice) ||
    !Array.isArray(value.stages) ||
    !value.stages.length ||
    !record(value.stages[0]) ||
    value.stages[0].stage_index !== 0
  )
    return false;
  let previous = -1;
  let expectedFocus: number | null = null;
  for (const stage of value.stages) {
    if (!record(stage) || !Number.isInteger(stage.stage_index) || (stage.stage_index as number) <= previous)
      return false;
    const index = stage.stage_index as number;
    const expectedTopics = roadmap.stages[index]?.topics.map(slugifyTopic);
    if (
      !expectedTopics ||
      !Number.isInteger(stage.ready_lessons) ||
      (stage.ready_lessons as number) < 0 ||
      (stage.ready_lessons as number) > expectedTopics.length ||
      stage.required_lessons !== expectedTopics.length ||
      stage.stage_url !== `/roadmaps/${subject}#stage-${index + 1}` ||
      stage.readiness_url !== stageHref(subject, "exam", index) ||
      !Array.isArray(stage.lessons) ||
      stage.lessons.length !== expectedTopics.length - (stage.ready_lessons as number)
    )
      return false;
    const seen = new Set<string>();
    for (const lesson of stage.lessons) {
      if (
        !record(lesson) ||
        !text(lesson.topic_slug) ||
        !expectedTopics.includes(lesson.topic_slug) ||
        seen.has(lesson.topic_slug) ||
        !text(lesson.title) ||
        !text(lesson.reason) ||
        !["practice_needed", "independent_needed", "untracked", "outdated"].includes(
          lesson.status as string,
        ) ||
        lesson.study_url !== `/roadmaps/${subject}/${lesson.topic_slug}` ||
        !(
          lesson.best_independent_score === null ||
          (typeof lesson.best_independent_score === "number" &&
            Number.isFinite(lesson.best_independent_score) &&
            lesson.best_independent_score >= 0 &&
            lesson.best_independent_score < 75)
        )
      )
        return false;
      seen.add(lesson.topic_slug);
    }
    if (expectedFocus === null && stage.lessons.length) expectedFocus = index;
    previous = index;
  }
  return value.focus_stage_index === expectedFocus;
}
