import type { StudyFocus, StudyPlan } from "@/lib/curriculum";
import { buildRoadmapSearchIndex } from "@/lib/roadmap-search";
import { learningRoadmaps } from "@/lib/roadmaps";
const SUBJECTS = new Set(learningRoadmaps.map((roadmap) => roadmap.slug));
export const isStudySubject = (value: unknown): value is string =>
  typeof value === "string" && SUBJECTS.has(value);

export type StudyOptions = { subject: string; budget: string; topics: string[] };
export type StudyLocation = { options: StudyOptions; error: string | null };
export type StudyChoice = {
  version: 1;
  id: string;
  roadmapSlug: string;
  budgetMinutes: number;
  topics?: string[];
};
export const EMPTY_STUDY_LOCATION: StudyLocation = {
  options: { subject: "", budget: "", topics: [] },
  error: null,
};
export const STUDY_CHOICE_KEY = "brainhub:study-choice:v1:local-quant";
export const STUDY_TOPICS = buildRoadmapSearchIndex();
const TOPICS = new Map(STUDY_TOPICS.map((topic) => [topic.key, topic]));
const slug = (value: unknown, limit = 160): value is string =>
  typeof value === "string" && value.length <= limit && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
const record = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const exactKeys = (value: Record<string, unknown>, keys: string[]) =>
  Object.keys(value).length === keys.length &&
  keys.every((key) => Object.prototype.hasOwnProperty.call(value, key));
const integer = (value: unknown, low: number, high: number): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= low && value <= high;
function wellFormed(value: string) {
  return Array.from(value).every(
    (character) =>
      character.length > 1 || character.charCodeAt(0) < 0xd800 || character.charCodeAt(0) > 0xdfff,
  );
}
export function validStudyTopics(value: unknown): value is string[] {
  return (
    Array.isArray(value) &&
    value.length >= 1 &&
    value.length <= 6 &&
    value.every((topic) => slug(topic)) &&
    new Set(value).size === value.length
  );
}
export function studyTopicKey(topics?: readonly string[] | null): string {
  return JSON.stringify([...(topics ?? [])].sort());
}
export function canonicalStudyTopics(subject: string, topics: readonly string[]): string[] {
  const selected = new Set(topics);
  return STUDY_TOPICS.filter((topic) => topic.roadmapSlug === subject && selected.has(topic.topicSlug)).map(
    (topic) => topic.topicSlug,
  );
}
export function studyOptionsError(options: StudyOptions): string | null {
  if (options.subject && !isStudySubject(options.subject))
    return "The study subject in this link is unknown. Choose an exact roadmap.";
  if (options.budget && !/^(?:[5-9]|[1-5][0-9]|60)$/.test(options.budget))
    return "Choose an integer study budget from 5 to 60 minutes.";
  if (options.topics.length) {
    if (!options.subject) return "A topic focus requires an explicit study subject.";
    if (!validStudyTopics(options.topics))
      return "Choose one to six distinct exact topic slugs; duplicate or malformed focus is not applied.";
    if (options.topics.some((topic) => !TOPICS.has(options.subject + ":" + topic)))
      return "A selected topic is unknown in this subject. No broader study scope has been substituted.";
  }
  return null;
}
export function parseStudyLocation(
  source: URLSearchParams | Record<string, string | string[] | undefined>,
): StudyLocation {
  const params =
    source instanceof URLSearchParams
      ? source
      : (() => {
          const next = new URLSearchParams();
          for (const [key, value] of Object.entries(source))
            for (const item of Array.isArray(value) ? value : value === undefined ? [] : [value])
              next.append(key, item);
          return next;
        })();
  const options: StudyOptions = {
    subject: params.get("subject") ?? "",
    budget: params.get("minutes") ?? "",
    topics: params.getAll("topic"),
  };
  const error = [...params.keys()].some((key) => !["subject", "minutes", "topic"].includes(key))
    ? "This study link contains an unsupported scope parameter. Review its subject, topics and minutes explicitly."
    : params.getAll("subject").length > 1 || params.getAll("minutes").length > 1
      ? "A study link must contain only one subject and one optional budget."
      : (params.has("subject") && !options.subject) || (params.has("minutes") && !options.budget)
        ? "An empty subject or budget parameter is invalid; remove it or choose a value."
        : studyOptionsError(options);
  return {
    options: error ? options : { ...options, topics: canonicalStudyTopics(options.subject, options.topics) },
    error,
  };
}
export function studyHref(subject: string, topics: readonly string[] = [], minutes?: number): string {
  const options = { subject, topics: [...topics], budget: minutes === undefined ? "" : String(minutes) };
  const error = studyOptionsError(options);
  if (error) throw new Error(error);
  const params = new URLSearchParams();
  if (subject) params.set("subject", subject);
  for (const topic of canonicalStudyTopics(subject, topics)) params.append("topic", topic);
  if (minutes !== undefined) params.set("minutes", String(minutes));
  return "/roadmaps/study" + (params.size ? "?" + params : "");
}
export function focusAvailabilityError(
  options: StudyOptions,
  authoredKeys: Set<string> | null,
): string | null {
  const structure = studyOptionsError(options);
  if (structure || !options.topics.length) return structure;
  if (authoredKeys === null)
    return "Selected topic availability is unconfirmed. Retry the authored index; no roadmap-wide preview has been substituted.";
  return options.topics.some((topic) => !authoredKeys.has(options.subject + ":" + topic))
    ? "A selected topic currently has only an outline. Choose released authored topics explicitly; nothing was removed from your focus."
    : null;
}
/** Frozen metadata is validated without current publication or canonical registry membership. */
export function validStudyFocus(value: unknown, subject?: string): value is StudyFocus {
  return (
    record(value) &&
    exactKeys(value, ["version", "roadmap_slug", "topics"]) &&
    value.version === 1 &&
    isStudySubject(value.roadmap_slug) &&
    (subject === undefined || value.roadmap_slug === subject) &&
    Array.isArray(value.topics) &&
    value.topics.length >= 1 &&
    value.topics.length <= 6 &&
    value.topics.every(
      (topic) =>
        record(topic) &&
        exactKeys(topic, ["topic_slug", "title", "stage_index"]) &&
        slug(topic.topic_slug) &&
        typeof topic.title === "string" &&
        topic.title.trim().length > 0 &&
        topic.title.length <= 240 &&
        !/[\x00-\x1f]/.test(topic.title) &&
        wellFormed(topic.title) &&
        integer(topic.stage_index, 0, 9),
    ) &&
    new Set(value.topics.map((topic) => topic.topic_slug)).size === value.topics.length
  );
}
export function studyFocusTopics(focus: StudyFocus | null | undefined): string[] {
  return focus?.topics.map((topic) => topic.topic_slug) ?? [];
}
export function studyFocusMetadataKey(focus?: StudyFocus | null): string {
  return focus
    ? JSON.stringify([
        focus.roadmap_slug,
        focus.topics.map((topic) => [topic.topic_slug, topic.title, topic.stage_index]),
      ])
    : "null";
}
export function validOptionalStudyFocus(value: unknown, subject?: string): boolean {
  return value === undefined || value === null || validStudyFocus(value, subject);
}
export function readStudyChoice(raw: string | null): StudyChoice | null {
  try {
    const value: unknown = raw === null ? null : JSON.parse(raw);
    if (
      !record(value) ||
      value.version !== 1 ||
      typeof value.id !== "string" ||
      !value.id ||
      value.id.length > 200 ||
      typeof value.roadmapSlug !== "string" ||
      !isStudySubject(value.roadmapSlug) ||
      !integer(value.budgetMinutes, 5, 60) ||
      (value.topics !== undefined && !validStudyTopics(value.topics))
    )
      return null;
    return {
      version: 1,
      id: value.id,
      roadmapSlug: value.roadmapSlug,
      budgetMinutes: value.budgetMinutes,
      ...(value.topics === undefined ? {} : { topics: [...value.topics] }),
    };
  } catch {
    return null;
  }
}
export function studyFocusMatches(value: StudyFocus | undefined | null, topics?: readonly string[]): boolean {
  return studyTopicKey(studyFocusTopics(value)) === studyTopicKey(topics);
}
export function studyFocusCovers(focus: unknown, topics: unknown[], subject?: string): boolean {
  if (focus === undefined || focus === null) return true;
  if (!validStudyFocus(focus, subject)) return false;
  const selected = new Set(studyFocusTopics(focus));
  return topics.every((topic) => typeof topic === "string" && selected.has(topic));
}
export function validStudyPreview(value: unknown, options: StudyOptions): value is StudyPlan {
  if (
    !record(value) ||
    !record(value.preferences) ||
    !record(value.daily_goal) ||
    !Array.isArray(value.subjects) ||
    !validOptionalStudyFocus(value.focus, options.subject || undefined) ||
    !studyFocusMatches(value.focus as StudyFocus | null | undefined, options.topics) ||
    (value.empty_reason !== undefined &&
      value.empty_reason !== null &&
      typeof value.empty_reason !== "string")
  )
    return false;
  const preferences = value.preferences;
  const goal = value.daily_goal;
  if (
    typeof value.generated_at !== "string" ||
    !Number.isFinite(Date.parse(value.generated_at)) ||
    !integer(preferences.goal_minutes, 5, 120) ||
    !integer(preferences.session_minutes, 5, 60) ||
    !integer(preferences.revision, 0, 2147483647) ||
    (preferences.preferred_roadmap_slug !== null && !isStudySubject(preferences.preferred_roadmap_slug)) ||
    (preferences.updated_at !== null &&
      (typeof preferences.updated_at !== "string" || !Number.isFinite(Date.parse(preferences.updated_at)))) ||
    typeof goal.date !== "string" ||
    !/^\d{4}-\d\d-\d\d$/.test(goal.date) ||
    goal.timezone !== "UTC" ||
    !integer(goal.goal_seconds, 300, 7200) ||
    goal.goal_seconds !== preferences.goal_minutes * 60 ||
    !integer(goal.recorded_seconds, 0, 86400) ||
    ![goal.recorded_sessions, goal.unknown_duration_sessions, goal.partial_duration_sessions].every((count) =>
      integer(count, 0, Number.MAX_SAFE_INTEGER),
    ) ||
    typeof goal.goal_met !== "boolean"
  )
    return false;
  const reasonCounts = (counts: unknown, total: number) =>
    record(counts) &&
    [counts.due, counts.weak, counts.next].every((n) => integer(n, 0, 20)) &&
    Number(counts.due) + Number(counts.weak) + Number(counts.next) === total;
  if (
    !value.subjects.every(
      (subject) =>
        record(subject) &&
        typeof subject.slug === "string" &&
        isStudySubject(subject.slug) &&
        [subject.due, subject.weak, subject.unseen].every((n) => integer(n, 0, 10000)),
    )
  )
    return false;
  if (options.topics.length && (value.subjects.length !== 1 || value.subjects[0].slug !== options.subject))
    return false;
  const recommendation = value.recommendation;
  if (recommendation === null)
    return (
      !options.topics.length || (typeof value.empty_reason === "string" && Boolean(value.empty_reason.trim()))
    );
  return (
    record(recommendation) &&
    typeof recommendation.roadmap_slug === "string" &&
    isStudySubject(recommendation.roadmap_slug) &&
    (!options.subject || recommendation.roadmap_slug === options.subject) &&
    validOptionalStudyFocus(recommendation.focus, recommendation.roadmap_slug) &&
    studyFocusMatches(recommendation.focus as StudyFocus | null | undefined, options.topics) &&
    studyFocusMetadataKey(recommendation.focus as StudyFocus | null | undefined) ===
      studyFocusMetadataKey(value.focus as StudyFocus | null | undefined) &&
    integer(recommendation.budget_minutes, 5, 60) &&
    (!options.budget || recommendation.budget_minutes === Number(options.budget)) &&
    integer(recommendation.question_count, 1, 20) &&
    integer(recommendation.estimated_seconds, 1, recommendation.budget_minutes * 60) &&
    reasonCounts(recommendation.reason_counts, recommendation.question_count) &&
    typeof recommendation.reason === "string"
  );
}
