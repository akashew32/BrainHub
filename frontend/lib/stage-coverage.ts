import type { ExamReadiness } from "@/lib/curriculum";
import { learningRoadmaps } from "@/lib/roadmaps";
import { slugifyTopic } from "@/lib/roadmap-utils";
import { stageHref } from "@/lib/curriculum-stages";

export type CoverageStage = {
  stage_index: number;
  topic_slugs: string[];
  availability: "authored" | "outline";
  stage_url: string;
  exam_url: string | null;
  readiness_state: "available" | "unavailable" | "profile_needed" | "not_applicable";
  readiness: ExamReadiness | null;
  error: string | null;
};
export type StageCoverage = {
  version: 1;
  basis: "owned_current_full_practice";
  generated_at: string;
  pass_score: number;
  profile_state: "available" | "uninitialized";
  notice: string;
  roadmaps: Array<{ slug: string; stages: CoverageStage[] }>;
};
const record = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const integer = (value: unknown, max = 1_000_000_000) =>
  Number.isSafeInteger(value) && Number(value) >= 0 && Number(value) <= max;
const text = (value: unknown) => typeof value === "string" && value.length > 0 && value.length <= 4000;
const score = (value: unknown) =>
  value === null || (typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 100);
const date = (value: unknown) =>
  typeof value === "string" && value.endsWith("Z") && Number.isFinite(Date.parse(value));
const questionCounts = (value: unknown, allowed: readonly string[]) =>
  record(value) &&
  Object.keys(value).every((key) => allowed.includes(key)) &&
  Object.values(value).every((count) => integer(count, 12)) &&
  Object.values(value).reduce<number>((total, count) => total + Number(count), 0) === 12;
const fail = () => {
  throw new Error("Stage coverage could not be confirmed. Refresh to retry; readiness remains unknown.");
};

/** Validate publication identities and response shape; never calculate eligibility. */
export function confirmedCoverage(payload: unknown): StageCoverage {
  if (
    !record(payload) ||
    payload.version !== 1 ||
    payload.basis !== "owned_current_full_practice" ||
    !date(payload.generated_at) ||
    payload.pass_score !== 75 ||
    typeof payload.profile_state !== "string" ||
    !["available", "uninitialized"].includes(payload.profile_state) ||
    !text(payload.notice) ||
    !Array.isArray(payload.roadmaps) ||
    payload.roadmaps.length !== learningRoadmaps.length
  )
    return fail();
  const seen = new Set<string>();
  for (const subject of payload.roadmaps) {
    if (!record(subject) || typeof subject.slug !== "string" || seen.has(subject.slug)) return fail();
    seen.add(subject.slug);
    const canonical = learningRoadmaps.find((item) => item.slug === subject.slug);
    if (!canonical || !Array.isArray(subject.stages) || subject.stages.length !== canonical.stages.length)
      return fail();
    for (let index = 0; index < canonical.stages.length; index++) {
      const entry = subject.stages[index],
        expected = canonical.stages[index]!.topics.map(slugifyTopic);
      if (
        !record(entry) ||
        entry.stage_index !== index ||
        JSON.stringify(entry.topic_slugs) !== JSON.stringify(expected) ||
        entry.stage_url !== `/roadmaps/${canonical.slug}#stage-${index + 1}` ||
        typeof entry.availability !== "string" ||
        !["authored", "outline"].includes(entry.availability)
      )
        return fail();
      if (entry.availability === "outline") {
        if (
          index === 0 ||
          entry.exam_url !== null ||
          entry.readiness_state !== "not_applicable" ||
          entry.readiness !== null ||
          entry.error !== null
        )
          return fail();
        continue;
      }
      if (entry.exam_url !== stageHref(canonical.slug, "exam", index)) return fail();
      if (entry.readiness_state === "profile_needed") {
        if (payload.profile_state !== "uninitialized" || entry.readiness !== null || entry.error !== null)
          return fail();
        continue;
      }
      if (payload.profile_state !== "available") return fail();
      if (entry.readiness_state === "unavailable") {
        if (entry.readiness !== null || !text(entry.error)) return fail();
        continue;
      }
      const data = entry.readiness;
      if (
        entry.readiness_state !== "available" ||
        entry.error !== null ||
        !record(data) ||
        data.roadmap_slug !== canonical.slug ||
        data.stage_index !== index ||
        data.generated_at !== payload.generated_at ||
        typeof data.eligible !== "boolean" ||
        !integer(data.ready_lessons, 6) ||
        data.required_lessons !== 6 ||
        data.pass_score !== payload.pass_score ||
        !Array.isArray(data.lessons) ||
        data.lessons.length !== 6
      )
        return fail();
      for (let i = 0; i < expected.length; i++) {
        const lesson = data.lessons[i];
        if (
          !record(lesson) ||
          lesson.topic_slug !== expected[i] ||
          !text(lesson.title) ||
          lesson.study_url !== `/roadmaps/${canonical.slug}/${expected[i]}` ||
          lesson.practice_count !== 8 ||
          lesson.exam_count !== 2 ||
          typeof lesson.status !== "string" ||
          !["ready", "practice_needed", "independent_needed", "untracked", "outdated"].includes(
            lesson.status,
          ) ||
          !text(lesson.reason) ||
          !score(lesson.best_score) ||
          !score(lesson.best_independent_score) ||
          !integer(lesson.completed_attempts) ||
          !integer(lesson.untracked_attempts) ||
          !integer(lesson.outdated_attempts) ||
          !(lesson.last_attempt_at === null || date(lesson.last_attempt_at))
        )
          return fail();
      }
      // Reject internally inconsistent summaries; never invent or promote readiness.
      if (
        data.ready_lessons !== data.lessons.filter((lesson) => lesson.status === "ready").length ||
        data.eligible !== (data.ready_lessons === data.required_lessons)
      )
        return fail();
      const blueprint = data.blueprint;
      if (
        !record(blueprint) ||
        blueprint.total_questions !== 12 ||
        blueprint.hints_allowed !== false ||
        !questionCounts(blueprint.kinds, ["number", "vector", "matrix", "choice", "proof"]) ||
        !questionCounts(blueprint.difficulties, ["foundation", "core", "stretch"])
      )
        return fail();
    }
  }
  return payload as StageCoverage;
}
