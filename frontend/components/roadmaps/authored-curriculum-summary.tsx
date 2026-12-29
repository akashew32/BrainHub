"use client";

import { useCurriculumIndex } from "@/lib/use-curriculum-index";
import { roadmapCounts } from "@/lib/roadmaps";

export function AuthoredCurriculumSummary() {
  const availability = useCurriculumIndex();
  if (!availability.index || !availability.authoredKeys)
    return (
      <div className="mt-4 text-sm leading-7 text-[#a6b6cb]" role={availability.error ? "alert" : "status"}>
        <p>
          {availability.error
            ? "Authored lesson counts are unconfirmed. Topics remain available to explore."
            : "Confirming authored lesson availability…"}
        </p>
        {availability.error ? (
          <button type="button" className="btn mt-3 min-h-11" onClick={availability.refresh}>
            Retry lesson availability
          </button>
        ) : null}
      </div>
    );
  const lessons = availability.authoredKeys.size;
  const questions = availability.index.roadmaps
    .flatMap((stage) => stage.lessons)
    .reduce((total, lesson) => total + lesson.question_count, 0);
  return (
    <p className="mt-4 text-sm leading-7 text-[#a6b6cb]">
      {lessons} authored lessons across {availability.index.roadmaps.length} released stages include worked
      examples and {questions} original questions. The remaining {roadmapCounts.topics - lessons} topics are
      curriculum outlines.
    </p>
  );
}
