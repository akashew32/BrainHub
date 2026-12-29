"use client";

import type { ReviewFilters, ReviewItem } from "@/lib/curriculum";
import { reviewFilterLabel } from "@/lib/review-selection";

export function matchesReviewFilters(item: ReviewItem, filters: ReviewFilters) {
  return (
    (filters.stage_index === undefined || item.stage_index === filters.stage_index) &&
    (filters.topic_slug === undefined || item.topic_slug === filters.topic_slug) &&
    (filters.concept === undefined || item.concept === filters.concept)
  );
}
export function ReviewScopeControls({
  items,
  filters,
  onChange,
}: {
  items: ReviewItem[];
  filters: ReviewFilters;
  onChange: (value: ReviewFilters) => void;
}) {
  const stages = new Set(
    items.flatMap((item) => (Number.isInteger(item.stage_index) ? [item.stage_index!] : [])),
  );
  if (filters.stage_index !== undefined) stages.add(filters.stage_index);
  const stageItems = items.filter(
    (item) => filters.stage_index === undefined || item.stage_index === filters.stage_index,
  );
  const topics = new Map(stageItems.map((item) => [item.topic_slug, item.lesson_title]));
  if (filters.topic_slug && !topics.has(filters.topic_slug))
    topics.set(filters.topic_slug, filters.topic_slug.replaceAll("-", " ") + " (no longer due)");
  const topicItems = stageItems.filter(
    (item) => !filters.topic_slug || item.topic_slug === filters.topic_slug,
  );
  const concepts = new Set(topicItems.map((item) => item.concept));
  if (filters.concept) concepts.add(filters.concept);
  const matches = items.filter((item) => matchesReviewFilters(item, filters));
  return (
    <fieldset className="panel space-y-4 p-5">
      <legend className="px-2 font-semibold">Choose the next retrieval set</legend>
      <div className="grid gap-4 sm:grid-cols-3">
        <label className="text-sm">
          Review stage
          <select
            className="input mt-2 block w-full"
            value={filters.stage_index ?? ""}
            onChange={(e) => onChange(e.target.value === "" ? {} : { stage_index: Number(e.target.value) })}
          >
            <option value="">All due stages</option>
            {[...stages]
              .sort((a, b) => a - b)
              .map((stage) => (
                <option key={stage} value={stage}>
                  Stage {stage + 1}
                  {items.some((item) => item.stage_index === stage) ? "" : " (no longer due)"}
                </option>
              ))}
          </select>
        </label>
        <label className="text-sm">
          Review topic
          <select
            className="input mt-2 block w-full"
            value={filters.topic_slug ?? ""}
            onChange={(e) =>
              onChange({
                ...(filters.stage_index === undefined ? {} : { stage_index: filters.stage_index }),
                ...(e.target.value ? { topic_slug: e.target.value } : {}),
              })
            }
          >
            <option value="">All due topics</option>
            {[...topics]
              .sort((a, b) => a[1].localeCompare(b[1]))
              .map(([slug, title]) => (
                <option key={slug} value={slug}>
                  {title}
                </option>
              ))}
          </select>
        </label>
        <label className="text-sm">
          Review concept
          <select
            className="input mt-2 block w-full"
            value={filters.concept ?? ""}
            onChange={(e) => {
              const { concept: _concept, ...scope } = filters;
              void _concept;
              onChange({ ...scope, ...(e.target.value ? { concept: e.target.value } : {}) });
            }}
          >
            <option value="">All due concepts</option>
            {[...concepts].sort().map((concept) => (
              <option key={concept} value={concept}>
                {concept}
                {topicItems.some((item) => item.concept === concept) ? "" : " (no longer due)"}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="text-sm leading-7" role="status">
        Next selection: {reviewFilterLabel(filters)}. {matches.length} due questions match this view. A fresh
        set uses up to eight compatible, previously attempted practice skills.
      </p>
      <p className="text-xs leading-6 text-[#91a4bb]">
        These controls prepare your next set. They do not replace an active assignment, change its saved
        answers, hide completed feedback, or award full-lesson mastery. Use the assessment start button
        explicitly. Reserved, unseen and not-yet-due questions are excluded from focused sets.
      </p>
    </fieldset>
  );
}
