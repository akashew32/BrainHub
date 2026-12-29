"use client";

import Link from "next/link";
import { validStudyGuidance } from "@/lib/study-guidance";
import { roadmapMap } from "@/lib/roadmaps";
import { slugifyTopic } from "@/lib/roadmap-utils";

const STATUS = {
  practice_needed: "Full practice needed",
  independent_needed: "Independent practice needed",
  untracked: "Past assistance evidence is untracked",
  outdated: "Current content needs verification",
};
export function StudyStageGuidance({
  subject,
  guidance,
  loading,
  onRetry,
}: {
  subject: string;
  guidance: unknown;
  loading: boolean;
  onRetry: () => void;
}) {
  const roadmap = roadmapMap[subject];
  if (!validStudyGuidance(guidance, subject))
    return (
      <section className="mt-5 rounded-xl border border-[#35425a] p-4" aria-label="Roadmap practice guidance">
        <h3 className="font-semibold">Stage guidance is unconfirmed</h3>
        <p className="mt-2 text-sm leading-7 text-[#a9bbd1]">
          {loading
            ? "Loading verified stage guidance…"
            : "This preview does not include verified stage guidance. Existing study work and lesson browsing remain available."}
        </p>
        <button type="button" className="btn mt-3 min-h-11" disabled={loading} onClick={onRetry}>
          Refresh stage guidance
        </button>
      </section>
    );
  const focus = guidance.stages.find((stage) => stage.stage_index === guidance.focus_stage_index);
  return (
    <section
      className="mt-5 rounded-xl border border-[#35425a] p-4 sm:p-5"
      aria-label="Roadmap practice guidance"
      aria-busy={loading}
    >
      <h3 className="text-xl font-semibold">
        {focus
          ? `Practice guidance: Stage ${focus.stage_index + 1}`
          : "All authored stages have verified lesson practice"}
      </h3>
      {loading ? (
        <p role="status" className="mt-2 text-sm text-[#91a4bb]">
          Refreshing stage guidance; the previous verified preview is shown.
        </p>
      ) : null}
      <p className="mt-3 text-sm leading-7 text-[#b4c7df]">
        {focus
          ? `${roadmap?.stages[focus.stage_index]?.title ?? "This stage"} is the earliest authored stage where complete independent lesson practice is still needed. Due recall from any stage comes first; new practice then follows these earlier gaps when suitable unattempted forms are available.`
          : "Each authored lesson has a current complete practice set with at least 75% independently correct answers. Due recall can still be recommended."}
      </p>
      <p className="mt-2 text-xs leading-6 text-[#91a4bb]">{guidance.notice}</p>
      {focus ? (
        <>
          <p className="mt-4 text-sm text-[#b9cee7]">
            {focus.ready_lessons}/{focus.required_lessons} lessons ready independently in Stage{" "}
            {focus.stage_index + 1}
          </p>
          <ul className="mt-4 space-y-4" aria-label="Lessons needing full practice">
            {focus.lessons.map((lesson) => (
              <li key={lesson.topic_slug} className="rounded-lg bg-[#0b1727] p-3">
                <Link
                  className="inline-flex min-h-11 items-center font-semibold text-[#9bcfff] underline underline-offset-4"
                  href={lesson.study_url}
                >
                  {lesson.title}
                </Link>
                <p className="text-xs text-[#d9c18e]">{STATUS[lesson.status]}</p>
                <p className="mt-2 text-sm leading-7 text-[#a9bdd5]">{lesson.reason}</p>
                {lesson.best_independent_score !== null ? (
                  <p className="mt-1 text-xs text-[#91a4bb]">
                    Best verified independent score on full lesson practice: {lesson.best_independent_score}%.
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
          <div className="mt-4 flex flex-wrap gap-4 text-sm">
            <Link className="inline-flex min-h-11 items-center text-[#9bcfff]" href={focus.stage_url}>
              Stage {focus.stage_index + 1} curriculum overview
            </Link>
            <Link className="inline-flex min-h-11 items-center text-[#9bcfff]" href={focus.readiness_url}>
              Check Stage {focus.stage_index + 1} readiness
            </Link>
          </div>
        </>
      ) : null}
      <details className="mt-5 border-t border-[#2c3d55] pt-4">
        <summary className="min-h-11 cursor-pointer text-sm font-semibold text-[#bcd2eb]">
          All authored stage summaries and browsing links
        </summary>
        <ul className="mt-3 space-y-3">
          {guidance.stages.map((stage) => {
            const first = roadmap?.stages[stage.stage_index]?.topics[0];
            return (
              <li key={stage.stage_index} className="text-sm leading-7 text-[#a9bdd5]">
                <p>
                  Stage {stage.stage_index + 1}: {stage.ready_lessons}/{stage.required_lessons} lessons ready
                  independently
                </p>
                <div className="flex flex-wrap gap-4">
                  <Link className="inline-flex min-h-11 items-center text-[#9bcfff]" href={stage.stage_url}>
                    Stage {stage.stage_index + 1} overview
                  </Link>
                  {first ? (
                    <Link
                      className="inline-flex min-h-11 items-center text-[#9bcfff]"
                      href={`/roadmaps/${subject}/${slugifyTopic(first)}`}
                    >
                      Browse Stage {stage.stage_index + 1} lessons
                    </Link>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      </details>
    </section>
  );
}
