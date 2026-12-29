"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { Check, CircleDot, Flag, Info, PlayCircle } from "lucide-react";
import { useRoadmapProgress } from "@/components/roadmaps/roadmap-progress-provider";
import { isCompleted, isStageUnlocked, progressKey } from "@/lib/roadmap-progress";
import type { LearningRoadmap } from "@/lib/roadmaps";
import { slugifyTopic } from "@/lib/roadmap-utils";
import { useCurriculumIndex } from "@/lib/use-curriculum-index";
import { stageHref } from "@/lib/curriculum-stages";

export function RoadmapStageList({ roadmap }: { roadmap: LearningRoadmap }) {
  const { progress } = useRoadmapProgress();
  const availability = useCurriculumIndex();
  const [selectedStage, setSelectedStage] = useState("0");
  const selectId = useId();

  return (
    <div className="space-y-5">
      <nav className="panel flex flex-wrap items-end gap-3 p-5" aria-label="Jump to a curriculum stage">
        <label htmlFor={selectId} className="min-w-0 flex-1 text-sm text-[#bac7d9]">
          Jump to stage
          <select
            id={selectId}
            className="input mt-2 block min-h-11 w-full"
            value={selectedStage}
            onChange={(event) => setSelectedStage(event.target.value)}
          >
            {roadmap.stages.map((stage, index) => (
              <option key={stage.title} value={index}>
                Stage {index + 1}: {stage.title}
              </option>
            ))}
          </select>
        </label>
        <a className="btn inline-flex min-h-11 items-center" href={`#stage-${Number(selectedStage) + 1}`}>
          Go to selected stage
        </a>
      </nav>
      <ol className="space-y-5">
        {roadmap.stages.map((stage, stageIndex) => {
          const released = availability.index?.roadmaps.find(
            (entry) => entry.slug === roadmap.slug && entry.stage_index === stageIndex,
          );
          const previousStageComplete = isStageUnlocked(roadmap, stageIndex, progress);
          const completeCount = stage.topics.filter((topic) =>
            isCompleted(progress.get(progressKey(roadmap.slug, slugifyTopic(topic)))),
          ).length;
          const percent = Math.round((completeCount / stage.topics.length) * 100);
          return (
            <li
              className="panel scroll-mt-24 overflow-hidden"
              id={`stage-${stageIndex + 1}`}
              key={stage.title}
            >
              <div className="grid md:grid-cols-[92px_minmax(0,1fr)]">
                <div className="border-b border-[#202937] p-5 md:border-r md:border-b-0">
                  <p className="font-mono text-2xl font-semibold" style={{ color: roadmap.accent }}>
                    {String(stageIndex + 1).padStart(2, "0")}
                  </p>
                  <p className="metric mt-2">Stage</p>
                </div>
                <article className="p-5 sm:p-6" aria-label={`Stage ${stageIndex + 1}: ${stage.title}`}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="metric" style={{ color: roadmap.accent }}>
                        {stage.level}
                      </p>
                      <h3 className="mt-1 text-xl font-semibold sm:text-2xl">{stage.title}</h3>
                    </div>
                    <span className="rounded-full border border-[#2e3a4d] bg-[#111823] px-3 py-1 text-xs text-[#91a0b3]">
                      {released
                        ? `${completeCount}/${stage.topics.length} complete · Authored`
                        : availability.authoredKeys === null
                          ? "Availability unconfirmed"
                          : "Curriculum outline"}
                    </span>
                  </div>
                  <p className="mt-3 leading-7 text-[#9ca8b8]">{stage.description}</p>

                  {released ? (
                    <p className="mt-3 text-sm leading-7 text-[#aabbd1]">
                      {released.lessons.length} authored lessons in this stage ·{" "}
                      {released.lessons.reduce((total, lesson) => total + lesson.question_count, 0)} original
                      questions. Practice evidence belongs to this stage.
                    </p>
                  ) : availability.authoredKeys !== null ? (
                    <p className="mt-3 text-sm leading-7 text-[#aabbd1]">
                      These topics are study outlines. Worked lessons and graded assessments have not been
                      released for this stage.
                    </p>
                  ) : null}
                  {released ? (
                    <div
                      className="mt-4 h-1.5 overflow-hidden rounded-full bg-[#1d2735]"
                      role="progressbar"
                      aria-label={`Stage ${stageIndex + 1} lesson completion`}
                      aria-valuemin={0}
                      aria-valuemax={stage.topics.length}
                      aria-valuenow={completeCount}
                    >
                      <div
                        className="h-full rounded-full transition-[width] duration-500"
                        style={{ backgroundColor: roadmap.accent, width: `${percent}%` }}
                      />
                    </div>
                  ) : null}

                  <ul className="mt-5 grid gap-2 sm:grid-cols-2">
                    {stage.topics.map((topic) => {
                      const topicSlug = slugifyTopic(topic);
                      const item = progress.get(progressKey(roadmap.slug, topicSlug));
                      const complete = Boolean(released) && isCompleted(item);
                      const content = (
                        <>
                          {complete ? (
                            <Check
                              aria-hidden="true"
                              className="mt-0.5 shrink-0"
                              size={15}
                              style={{ color: roadmap.accent }}
                            />
                          ) : released && item ? (
                            <PlayCircle
                              aria-hidden="true"
                              className="mt-0.5 shrink-0 text-[#facc15]"
                              size={15}
                            />
                          ) : (
                            <CircleDot
                              className="mt-0.5 shrink-0"
                              aria-hidden="true"
                              size={14}
                              style={{ color: released ? roadmap.accent : "#718096" }}
                            />
                          )}
                          <span>
                            {topic}
                            {released && item?.quiz_attempts ? (
                              <span className="mt-0.5 block text-xs leading-6 text-[#91a4bb]">
                                Practice best: {item.quiz_score}% ·{" "}
                                {item.independent_score === null || item.independent_score === undefined
                                  ? "Independent score untracked"
                                  : `Independent best: ${item.independent_score}%`}
                              </span>
                            ) : null}
                          </span>
                        </>
                      );
                      return (
                        <li key={topic}>
                          <Link
                            className="flex min-h-14 gap-3 rounded-lg border border-[#202937] bg-[#090d13] px-3 py-2.5 text-sm text-[#bec7d2] transition hover:border-[#40516a] hover:bg-[#101722] hover:text-white"
                            href={`/roadmaps/${roadmap.slug}/${topicSlug}`}
                          >
                            {content}
                          </Link>
                        </li>
                      );
                    })}
                  </ul>

                  {!previousStageComplete ? (
                    <p className="mt-4 flex items-start gap-2 text-sm leading-7 text-[#a6b6cb]">
                      <Info aria-hidden="true" size={16} className="mt-1 shrink-0" />
                      <span>
                        Suggested preparation:{" "}
                        <a
                          className="text-[#a8cffa] underline underline-offset-4"
                          href={`#stage-${stageIndex}`}
                        >
                          stage {stageIndex}: {roadmap.stages[stageIndex - 1]!.title}
                        </a>
                        . You can browse released lessons in any order.
                      </span>
                    </p>
                  ) : null}

                  <div className="mt-5 flex gap-3 rounded-xl border border-[#293548] bg-[#101722] p-4">
                    <Flag
                      aria-hidden="true"
                      className="mt-0.5 shrink-0"
                      size={17}
                      style={{ color: roadmap.accent }}
                    />
                    <div>
                      <p className="metric">Readiness checkpoint</p>
                      <p className="mt-1 text-sm leading-6 text-[#aeb8c6]">{stage.checkpoint}</p>
                    </div>
                  </div>
                  {released ? (
                    <>
                      <div className="mt-4 flex flex-wrap gap-3">
                        <Link
                          className="btn inline-flex min-h-11 items-center"
                          href={stageHref(roadmap.slug, "diagnostic", stageIndex)}
                        >
                          Stage {stageIndex + 1} diagnostic
                        </Link>
                        <Link
                          className="btn inline-flex min-h-11 items-center"
                          href={stageHref(roadmap.slug, "exam", stageIndex)}
                        >
                          Stage {stageIndex + 1} exam · {stage.topics.length * 2} questions
                        </Link>
                      </div>
                      <p className="mt-3 text-xs leading-6 text-[#91a4bb]">
                        The diagnostic is a limited sample. Starting the reserved exam still requires the
                        server to verify this stage&apos;s full independent lesson practice; browsing lessons
                        does not unlock it.
                      </p>
                    </>
                  ) : null}
                </article>
              </div>
            </li>
          );
        })}
        {availability.error ? (
          <li className="panel p-5 text-sm leading-7 text-[#e3be9d]" role="alert">
            <p>Authored lesson availability could not be confirmed. {availability.error}</p>
            <button type="button" className="btn mt-3 min-h-11" onClick={availability.refresh}>
              Retry curriculum availability
            </button>
          </li>
        ) : null}
      </ol>
    </div>
  );
}
