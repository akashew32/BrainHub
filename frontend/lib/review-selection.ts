import type { ReviewFilters, ReviewSelection } from "@/lib/curriculum";
import { readStartIntent, UUID_PATTERN, type StartIntent } from "@/lib/assessment-recovery";

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
export function validReviewFilters(value: unknown): value is ReviewFilters {
  return (
    record(value) &&
    Object.keys(value).every((key) => ["stage_index", "topic_slug", "concept"].includes(key)) &&
    (value.stage_index === undefined ||
      (Number.isInteger(value.stage_index) &&
        (value.stage_index as number) >= 0 &&
        (value.stage_index as number) <= 9)) &&
    ["topic_slug", "concept"].every(
      (key) =>
        value[key] === undefined ||
        (typeof value[key] === "string" &&
          (value[key] as string).length > 0 &&
          (value[key] as string).length <= (key === "concept" ? 200 : 160)),
    )
  );
}
export function reviewFilterKey(filters: ReviewFilters = {}) {
  return JSON.stringify([filters.stage_index ?? null, filters.topic_slug ?? null, filters.concept ?? null]);
}
export function reviewFilterLabel(filters: ReviewFilters = {}) {
  return [
    filters.stage_index === undefined ? "Across authored stages" : `Stage ${filters.stage_index + 1}`,
    filters.topic_slug?.replaceAll("-", " "),
    filters.concept,
  ]
    .filter(Boolean)
    .join(" · ");
}
export function validReviewSelection(value: unknown, count?: number): value is ReviewSelection {
  return (
    record(value) &&
    Object.keys(value).every((key) =>
      ["version", "filters", "label", "question_count", "notice"].includes(key),
    ) &&
    value.version === 1 &&
    validReviewFilters(value.filters) &&
    typeof value.label === "string" &&
    value.label.length > 0 &&
    value.label.length <= 600 &&
    typeof value.notice === "string" &&
    value.notice.length > 0 &&
    value.notice.length <= 600 &&
    Number.isInteger(value.question_count) &&
    (value.question_count as number) >= 1 &&
    (value.question_count as number) <= 8 &&
    (count === undefined || count === 0 || value.question_count === count)
  );
}
/** One pending start per workspace, with its exact scope frozen inside the token. */
export function readReviewStartIntent(key: string, baseScope: string): StartIntent | null {
  const legacy = readStartIntent(key, baseScope);
  if (legacy && legacy.review_filters === undefined) return legacy;
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? "null");
    return record(value) &&
      value.version === 1 &&
      typeof value.request_id === "string" &&
      UUID_PATTERN.test(value.request_id) &&
      validReviewFilters(value.review_filters) &&
      Object.keys(value.review_filters).length > 0 &&
      value.scope === baseScope + ":review-" + reviewFilterKey(value.review_filters)
      ? (value as StartIntent)
      : null;
  } catch {
    return null;
  }
}
