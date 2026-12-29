"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { api } from "@/lib/api";
import type { AuthoredLesson as Lesson } from "@/lib/curriculum";
import { explorationForLesson } from "@/lib/roadmap-explorations";
import { AssessmentPanel } from "@/components/roadmaps/assessment-panel";
import { LessonNotes } from "@/components/roadmaps/lesson-notes";
import { MathText } from "@/components/roadmaps/math-text";
import { useRoadmapProgress } from "@/components/roadmaps/roadmap-progress-provider";
import { isCompleted, progressKey } from "@/lib/roadmap-progress";
import { readLessonCache, saveLessonCache, validAuthoredLesson } from "@/lib/lesson-cache";
import { useCurriculumIndex } from "@/lib/use-curriculum-index";
import { stageHref } from "@/lib/curriculum-stages";
import { roadmapMap } from "@/lib/roadmaps";

export function AuthoredLesson({
  roadmapSlug,
  topicSlug,
  accent,
  stageIndex = 0,
  outline,
}: {
  roadmapSlug: string;
  topicSlug: string;
  accent: string;
  stageIndex?: number;
  outline?: ReactNode;
}) {
  const [loadedLesson, setLesson] = useState<Lesson | null>(null);
  const lesson = validAuthoredLesson(loadedLesson, roadmapSlug, topicSlug, stageIndex) ? loadedLesson : null;
  const availability = useCurriculumIndex(outline !== undefined);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [offlineCopy, setOfflineCopy] = useState(false);
  const { progress } = useRoadmapProgress();
  const item = progress.get(progressKey(roadmapSlug, topicSlug));
  const usesAvailability = outline !== undefined;
  useEffect(() => {
    let active = true;
    if (usesAvailability && availability.authoredKeys === null) {
      queueMicrotask(() => {
        if (!active) return;
        const saved = readLessonCache(roadmapSlug, topicSlug, stageIndex);
        if (saved) {
          setLesson(saved);
          setOfflineCopy(true);
          setError(null);
        } else if (availability.error) setError(availability.error);
      });
      return () => {
        active = false;
      };
    }
    if (usesAvailability && !availability.authoredKeys?.has(`${roadmapSlug}:${topicSlug}`)) return;
    api
      .authoredLesson(roadmapSlug, topicSlug)
      .then((response) => {
        if (!validAuthoredLesson(response, roadmapSlug, topicSlug, stageIndex))
          throw new Error("The authored lesson could not be confirmed for this topic and stage.");
        if (active) {
          setLesson(response);
          setError(null);
          setOfflineCopy(false);
          saveLessonCache(response);
        }
      })
      .catch((problem: unknown) => {
        if (active) {
          const saved = readLessonCache(roadmapSlug, topicSlug, stageIndex);
          if (saved) {
            setLesson(saved);
            setOfflineCopy(true);
            setError(null);
          } else setError(problem instanceof Error ? problem.message : "Unable to load this lesson.");
        }
      });
    return () => {
      active = false;
    };
  }, [
    roadmapSlug,
    topicSlug,
    stageIndex,
    retry,
    usesAvailability,
    availability.authoredKeys,
    availability.error,
  ]);
  const confirmedOutline =
    outline !== undefined &&
    availability.authoredKeys !== null &&
    !availability.authoredKeys.has(`${roadmapSlug}:${topicSlug}`);
  if (confirmedOutline) return outline;
  if (error)
    return (
      <section className="panel p-8" role="alert">
        <h1 className="text-2xl font-semibold">
          {outline && availability.error ? "Lesson availability is unconfirmed" : "Lesson unavailable"}
        </h1>
        <p className="mt-3 leading-7 text-[#a6b6c9]">{error}</p>
        <button
          className="btn mt-5"
          onClick={() => {
            setError(null);
            setRetry((current) => current + 1);
            if (outline !== undefined) availability.refresh();
          }}
          type="button"
        >
          Retry loading
        </button>
      </section>
    );
  if (!lesson)
    return (
      <div className="panel min-h-64 p-8 text-[#92a5bd]" role="status">
        {usesAvailability && availability.authoredKeys === null
          ? "Confirming authored lesson availability…"
          : "Loading the lesson and worked examples…"}
      </div>
    );
  const explorationUrl = explorationForLesson(roadmapSlug, lesson.topic_slug);
  return (
    <article className="space-y-6">
      {offlineCopy ? (
        <aside
          className="rounded-xl border border-[#6b5a32] bg-[#201b10] p-4 text-sm leading-7 text-[#e3cfa4]"
          role="status"
        >
          Showing the lesson saved on this device. You can continue an existing draft; grading and new
          sessions need a connection.{" "}
          <button
            className="ml-2 underline underline-offset-4"
            type="button"
            onClick={() => {
              setRetry((current) => current + 1);
              if (usesAvailability) availability.refresh();
            }}
          >
            Retry connection
          </button>
        </aside>
      ) : null}
      <header className="panel p-6 sm:p-9">
        <p className="metric" style={{ color: accent }}>
          Stage {stageIndex + 1} · {roadmapMap[roadmapSlug]?.stages[stageIndex]?.level ?? "Mathematics"} ·
          Authored lesson · {lesson.question_count} core questions
          {lesson.alternate_form_count ? ` + ${lesson.alternate_form_count} alternate forms` : ""}
        </p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-5xl">{lesson.title}</h1>
        <p className="mt-4 max-w-3xl leading-8 text-[#a6b7cc]">
          <MathText>{lesson.summary}</MathText>
        </p>
        <p className="mt-4 text-sm text-[#63e6be]">
          {isCompleted(item)
            ? `Completed · Best practice ${item?.quiz_score}%`
            : "Read, work through examples, then solve the practice set."}
        </p>
        <p className="mt-2 text-sm text-[#9bb6d0]">
          {typeof item?.independent_score === "number"
            ? "Best independent practice: " + item.independent_score + "%"
            : "Independent practice: not measured yet"}
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <a className="btn btn-primary" href="#practice">
            Practice questions
          </a>
          <Link className="btn" href={stageHref(roadmapSlug, "exam", stageIndex)}>
            Check exam readiness
          </Link>
          <Link className="btn" href={stageHref(roadmapSlug, "diagnostic", stageIndex)}>
            {stageIndex === 0 ? "Foundation diagnostic" : `Stage ${stageIndex + 1} diagnostic`}
          </Link>
          <Link className="btn" href="/roadmaps/review">
            Review mistakes
          </Link>
          {explorationUrl ? (
            <Link className="btn" href={explorationUrl}>
              Open this experiment
            </Link>
          ) : null}
        </div>
        <p className="mt-4 text-xs leading-6 text-[#91a4bb]">
          A new stage exam requires at least 75% independent practice in all six lessons. Correct answers
          completed without hints count toward that score.
        </p>
        {lesson.alternate_form_count ? (
          <p className="mt-2 text-xs leading-6 text-[#91a4bb]">
            Each practice set covers {lesson.practice_count} distinct skills. Repeat practice varies the
            exercise when another form is available; earlier valid passes remain evidence. Alternate forms
            revisit these skills and do not add new topics.
          </p>
        ) : null}
      </header>
      <section className="panel p-6 sm:p-8" aria-labelledby="learning-outcomes">
        <h2 className="text-2xl font-semibold" id="learning-outcomes">
          Learning outcomes
        </h2>
        <ul className="mt-4 list-disc space-y-3 pl-5 leading-8 text-[#b4c3d5]">
          {lesson.objectives.map((objective) => (
            <li key={objective}>
              <MathText>{objective}</MathText>
            </li>
          ))}
        </ul>
      </section>
      {lesson.sections.map((section) => (
        <section className="panel p-6 sm:p-8" key={section.heading}>
          <h2 className="text-2xl font-semibold">{section.heading}</h2>
          <p className="mt-4 leading-8 text-[#b4c3d5]">
            <MathText>{section.body}</MathText>
          </p>
        </section>
      ))}
      <section className="panel p-6 sm:p-8" aria-labelledby="worked-examples">
        <p className="metric" style={{ color: accent }}>
          Follow each calculation
        </p>
        <h2 className="mt-2 text-2xl font-semibold" id="worked-examples">
          Worked examples
        </h2>
        <div className="mt-6 space-y-8">
          {lesson.worked_examples.map((example, index) => (
            <section key={example.prompt}>
              <h3 className="font-semibold">Example {index + 1}</h3>
              <p className="mt-3 rounded-xl bg-[#0b1420] p-4 leading-8">
                <MathText>{example.prompt}</MathText>
              </p>
              <ol className="mt-4 list-decimal space-y-3 pl-6 leading-8 text-[#aebfd3]">
                {example.steps.map((step) => (
                  <li key={step}>
                    <MathText>{step}</MathText>
                  </li>
                ))}
              </ol>
              <p className="mt-4 rounded-xl border border-[#285541] bg-[#102019] p-4 leading-8 text-[#b7e2cd]">
                <MathText>{example.result}</MathText>
              </p>
            </section>
          ))}
        </div>
      </section>
      <LessonNotes lessonId={`${roadmapSlug}:${topicSlug}`} accent={accent} />
      <AssessmentPanel roadmapSlug={roadmapSlug} topicSlug={topicSlug} stageIndex={stageIndex} />
      <section className="panel p-6 text-sm leading-7 text-[#91a5bf]">
        <h2 className="font-semibold text-[#cad6e6]">Further study</h2>
        <p className="mt-2">
          These references informed the scope. BrainHub explanations and exercises are original.
        </p>
        <ul className="mt-2 list-disc pl-5">
          {lesson.sources.map((source) => (
            <li key={source.url}>
              <a
                className="text-[#8dc8ff] underline decoration-[#416486] underline-offset-4"
                href={source.url}
                target="_blank"
                rel="noreferrer"
              >
                {source.title}
              </a>
            </li>
          ))}
        </ul>
      </section>
    </article>
  );
}
