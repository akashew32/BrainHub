"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { useClientReady } from "@/lib/use-client-ready";
import type { StudyPlan } from "@/lib/curriculum";
import { learningRoadmaps, roadmapMap } from "@/lib/roadmaps";
import { AssessmentPanel, type AssessmentPhase } from "@/components/roadmaps/assessment-panel";
import { StudyPreferencesEditor } from "@/components/roadmaps/study-preferences-editor";
import { DailyStudyGoalCard, recordedDuration } from "@/components/roadmaps/daily-study-goal";
import { StudyStageGuidance } from "@/components/roadmaps/study-stage-guidance";
import { validStudyGuidance } from "@/lib/study-guidance";

import { useCurriculumIndex } from "@/lib/use-curriculum-index";
import { StudyFocusLabel } from "@/components/roadmaps/study-focus-label";
import {
  EMPTY_STUDY_LOCATION,
  STUDY_CHOICE_KEY,
  canonicalStudyTopics,
  focusAvailabilityError,
  isStudySubject,
  parseStudyLocation,
  readStudyChoice,
  studyHref,
  studyOptionsError,
  studyTopicKey,
  validStudyPreview,
  type StudyChoice as Choice,
  type StudyLocation,
  type StudyOptions as Options,
} from "@/lib/study-focus";

function readChoice(): Choice | null {
  try {
    return readStudyChoice(localStorage.getItem(STUDY_CHOICE_KEY));
  } catch {
    return null;
  }
}

export function StudyPlanner({
  initialLocation = EMPTY_STUDY_LOCATION,
}: {
  initialLocation?: StudyLocation;
}) {
  const ready = useClientReady();
  return ready ? (
    <StudyPlannerWorkspace initialLocation={initialLocation} />
  ) : (
    <p className="panel p-6" role="status">
      Loading your study planner…
    </p>
  );
}

function StudyPlannerWorkspace({ initialLocation }: { initialLocation: StudyLocation }) {
  const search = useSearchParams();
  const [backLocation, setBackLocation] = useState<StudyLocation | null>(null);
  const incoming = search
    ? parseStudyLocation(new URLSearchParams(search.toString()))
    : (backLocation ?? initialLocation);
  const incomingKey = JSON.stringify(incoming);
  const observedLocation = useRef(incomingKey);
  const [navigationKey, setNavigationKey] = useState(incomingKey);
  const previewGeneration = useRef(0);
  const confirmedGeneration = useRef<number | null>(null);
  const [options, setOptions] = useState<Options>(() => incoming.options);
  const [applied, setApplied] = useState<Options>(() => incoming.options);
  const [locationError, setLocationError] = useState<string | null>(() => incoming.error);
  const availability = useCurriculumIndex();
  const [plan, setPlan] = useState<StudyPlan | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const [choice, setChoice] = useState<Choice | null>(readChoice);
  const [phase, setPhase] = useState<AssessmentPhase>("recovering");
  const [storageFailed, setStorageFailed] = useState(false);
  const currentChoice = useRef<Choice | null>(choice);
  const queryKey = JSON.stringify(applied);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const scopeError = locationError ?? focusAvailabilityError(applied, availability.authoredKeys);
  const topicOptions =
    availability.index?.roadmaps
      .filter((stage) => stage.slug === options.subject)
      .sort((a, b) => a.stage_index - b.stage_index)
      .flatMap((stage) => stage.lessons.map((lesson) => ({ ...lesson, stageIndex: stage.stage_index }))) ??
    [];
  useEffect(() => {
    const back = () => {
      const location = parseStudyLocation(new URLSearchParams(window.location.search));
      previewGeneration.current += 1;
      confirmedGeneration.current = null;
      setBackLocation(location);
      setNavigationKey(JSON.stringify(location));
      setOptions(location.options);
      setApplied(location.options);
      setLocationError(location.error);
      setLoadedKey(null);
      setLoading(true);
    };
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, []);
  useEffect(() => {
    if (observedLocation.current === incomingKey) return;
    observedLocation.current = incomingKey;
    previewGeneration.current += 1;
    confirmedGeneration.current = null;
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      const next = JSON.parse(incomingKey) as StudyLocation;
      setNavigationKey(incomingKey);
      setOptions(next.options);
      setApplied(next.options);
      setLocationError(next.error);
      setLoadedKey(null);
      setLoading(true);
      setRevision((value) => value + 1);
    });
    return () => {
      active = false;
    };
  }, [incomingKey]);
  const refresh = useCallback(() => {
    previewGeneration.current += 1;
    confirmedGeneration.current = null;
    setLoading(true);
    setRevision((value) => value + 1);
  }, []);
  useEffect(() => {
    let active = true;
    const generation = previewGeneration.current;
    if (scopeError) {
      queueMicrotask(() => {
        if (active) {
          setError(scopeError);
          setLoading(false);
        }
      });
      return () => {
        active = false;
      };
    }
    api
      .studyPlan({
        roadmap_slug: applied.subject || undefined,
        budget_minutes: applied.budget ? Number(applied.budget) : undefined,
        topics: applied.topics.length ? applied.topics : undefined,
      })
      .then((response) => {
        if (!validStudyPreview(response, applied))
          throw new Error(
            "The preview did not confirm the exact chosen subject, topics and budget. No broader scope was substituted.",
          );
        if (active && generation === previewGeneration.current) {
          confirmedGeneration.current = generation;
          setPlan(response);
          setLoadedKey(queryKey);
          setError(null);
        }
      })
      .catch((problem: unknown) => {
        if (active && generation === previewGeneration.current)
          setError(problem instanceof Error ? problem.message : "Unable to load your study plan.");
      })
      .finally(() => {
        if (active && generation === previewGeneration.current) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [applied, queryKey, revision, scopeError]);
  const completed = useCallback(() => {
    setPhase("completed");
    const active = currentChoice.current;
    try {
      if (active && readChoice()?.id === active.id) localStorage.removeItem(STUDY_CHOICE_KEY);
    } catch {
      /* Keep the current session visible if removal fails. */
    }
    refresh();
  }, [refresh]);
  const phaseChanged = useCallback((next: AssessmentPhase) => setPhase(next), []);
  const optionsChanged =
    options.subject !== applied.subject ||
    options.budget !== applied.budget ||
    studyTopicKey(options.topics) !== studyTopicKey(applied.topics) ||
    Boolean(locationError);
  const visiblePlan = loadedKey === queryKey && navigationKey === incomingKey && !scopeError ? plan : null;
  const recommendation = !loading && !error && !optionsChanged ? visiblePlan?.recommendation : null;
  const canChoose = !choice || phase === "idle" || phase === "closed" || phase === "completed";
  const guidanceSubject =
    visiblePlan?.recommendation?.roadmap_slug ||
    applied.subject ||
    visiblePlan?.preferences.preferred_roadmap_slug;
  const subjectGuidance = visiblePlan?.subjects.find((subject) => subject.slug === guidanceSubject)?.guidance;
  function choose() {
    if (
      !recommendation ||
      !canChoose ||
      !isStudySubject(recommendation.roadmap_slug) ||
      confirmedGeneration.current !== previewGeneration.current
    )
      return;
    const next: Choice = {
      version: 1,
      id: crypto.randomUUID(),
      roadmapSlug: recommendation.roadmap_slug,
      budgetMinutes: recommendation.budget_minutes,
      ...(recommendation.focus
        ? {
            topics: canonicalStudyTopics(
              recommendation.roadmap_slug,
              recommendation.focus.topics.map((topic) => topic.topic_slug),
            ),
          }
        : {}),
    };
    currentChoice.current = next;
    setChoice(next);
    setPhase("recovering");
    try {
      localStorage.setItem(STUDY_CHOICE_KEY, JSON.stringify(next));
      setStorageFailed(false);
    } catch {
      setStorageFailed(true);
    }
  }
  return (
    <div className="space-y-7">
      <DailyStudyGoalCard
        goal={error ? null : (visiblePlan?.daily_goal ?? null)}
        loading={loading}
        error={error}
        onRetry={refresh}
      />
      <StudyPreferencesEditor onSaved={refresh} onServerPreferences={refresh} />
      <section className="panel p-5 sm:p-7" aria-labelledby="study-preview-heading" aria-busy={loading}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <h2 className="text-2xl font-semibold" id="study-preview-heading">
            Plan a study set
          </h2>
          <button className="btn" type="button" disabled={loading} onClick={refresh}>
            Refresh study preview
          </button>
        </div>
        <p className="mt-3 text-sm leading-7 text-[#9baec6]">
          Choose a short session budget. Selection prioritizes due recall across stages, then new practice
          toward the earliest authored stages where full lesson practice is still needed. Estimates help bound
          a set; actual solving time varies. Study sets do not complete lessons or unlock exams.
        </p>
        <div className="mt-5 flex flex-wrap items-end gap-4">
          <label className="text-sm">
            Study set subject
            <select
              className="input mt-2 block"
              value={options.subject}
              onChange={(event) => setOptions((previous) => ({ ...previous, subject: event.target.value }))}
            >
              <option value="">Use saved subject preference</option>
              {options.subject && !isStudySubject(options.subject) ? (
                <option value={options.subject}>Unknown subject: {options.subject}</option>
              ) : null}
              {learningRoadmaps.map((roadmap) => (
                <option key={roadmap.slug} value={roadmap.slug}>
                  {roadmap.title}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            Study set budget
            <select
              className="input mt-2 block"
              value={options.budget}
              onChange={(event) => setOptions((previous) => ({ ...previous, budget: event.target.value }))}
            >
              <option value="">Use saved session budget</option>
              {options.budget && ![5, 10, 15, 20, 30, 45, 60].includes(Number(options.budget)) ? (
                <option value={options.budget}>{options.budget} minutes (from link)</option>
              ) : null}
              {[5, 10, 15, 20, 30, 45, 60].map((minutes) => (
                <option key={minutes} value={String(minutes)}>
                  {minutes} minutes
                </option>
              ))}
            </select>
          </label>
          <button
            className="btn min-h-11"
            type="button"
            onClick={() => {
              const problem = studyOptionsError(options);
              if (problem) {
                setError(problem);
                return;
              }
              const next = { ...options, topics: canonicalStudyTopics(options.subject, options.topics) };
              const href = studyHref(
                next.subject,
                next.topics,
                next.budget ? Number(next.budget) : undefined,
              );
              const location = { options: next, error: null };
              previewGeneration.current += 1;
              confirmedGeneration.current = null;
              setBackLocation(location);
              setNavigationKey(JSON.stringify(location));
              window.history.pushState(null, "", href);
              setLocationError(null);
              setLoading(true);
              setApplied(next);
              setRevision((value) => value + 1);
            }}
          >
            Update preview
          </button>
        </div>
        <fieldset
          className="mt-5 min-w-0 rounded-xl border border-[#33465f] p-4"
          aria-describedby="study-topic-help"
        >
          <legend className="px-1 font-semibold">Preview topic focus</legend>
          <p id="study-topic-help" className="text-sm leading-7 text-[#9db3cc]">
            Optionally choose up to six released lessons from one subject. A focus restricts selection; a
            short budget may not fit every chosen topic. Your current set is separate from this preview.
          </p>
          {!options.subject ? (
            <p className="mt-2 text-sm text-[#a9bdd5]">
              Choose an explicit subject to select topics. No topics selected means roadmap-wide study.
            </p>
          ) : null}
          {options.subject && availability.authoredKeys === null ? (
            <div className="mt-3 text-sm leading-7 text-[#dfc59b]" role="status">
              <p>
                {availability.loading
                  ? "Confirming authored topic availability…"
                  : "Authored topic availability is unknown. Outlines are not treated as released lessons."}
              </p>
              {availability.error ? (
                <button className="btn min-h-11 mt-2" type="button" onClick={availability.refresh}>
                  Retry authored topics
                </button>
              ) : null}
            </div>
          ) : null}
          {topicOptions.length ? (
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {topicOptions.map((topic) => (
                <label
                  className="flex min-h-11 items-start gap-3 rounded-lg border border-[#293b52] p-3 text-sm leading-6"
                  key={options.subject + ":" + topic.topic_slug}
                >
                  <input
                    className="mt-1 h-5 w-5 shrink-0"
                    type="checkbox"
                    checked={options.topics.includes(topic.topic_slug)}
                    disabled={!options.topics.includes(topic.topic_slug) && options.topics.length >= 6}
                    onChange={(event) => {
                      const checked = event.target.checked;
                      setOptions((previous) => ({
                        ...previous,
                        topics: checked
                          ? [...previous.topics, topic.topic_slug]
                          : previous.topics.filter((slug) => slug !== topic.topic_slug),
                      }));
                    }}
                  />
                  <span>
                    Stage {topic.stageIndex + 1} · {topic.title}
                  </span>
                </label>
              ))}
            </div>
          ) : null}
          {options.topics.length ? (
            <div className="mt-3 text-sm leading-7 text-[#b6c8dd]">
              <p>
                {options.topics.length} selected topic{options.topics.length === 1 ? "" : "s"}:
              </p>
              <ul className="mt-2 space-y-2">
                {options.topics.map((slug, index) => (
                  <li key={slug + ":" + index} className="flex min-w-0 flex-wrap items-center gap-2">
                    <span className="break-words [overflow-wrap:anywhere]">
                      {topicOptions.find((topic) => topic.topic_slug === slug)?.title ?? slug}
                    </span>
                    <button
                      type="button"
                      className="btn min-h-11"
                      onClick={() =>
                        setOptions((previous) => ({
                          ...previous,
                          topics: previous.topics.filter((topic) => topic !== slug),
                        }))
                      }
                    >
                      Remove {slug}
                    </button>
                  </li>
                ))}
              </ul>
              <button
                className="btn min-h-11 mt-2"
                type="button"
                onClick={() => setOptions((previous) => ({ ...previous, topics: [] }))}
              >
                Choose roadmap-wide preview
              </button>
            </div>
          ) : (
            <p className="mt-2 text-sm text-[#a9bdd5]">Preview scope: roadmap-wide.</p>
          )}
        </fieldset>
        {optionsChanged ? (
          <p className="mt-3 text-sm leading-7 text-[#d2bc96]">
            Update the preview to apply these options. Your current study set stays open.
          </p>
        ) : null}
        {loading ? (
          <p className="mt-4 text-sm text-[#91a4bb]" role="status">
            Loading your study preview…
          </p>
        ) : null}
        {error ? (
          <div className="mt-4 text-sm leading-7 text-[#e3be9d]" role="alert">
            <p>Study preview unavailable. {error} Your current session remains available below.</p>
            <button className="btn mt-3" type="button" disabled={loading} onClick={refresh}>
              Retry study preview
            </button>
          </div>
        ) : null}
        {visiblePlan && !error ? (
          <>
            <p className="mt-4 text-sm text-[#91a4bb]">
              Saved default: {visiblePlan.preferences.session_minutes} minutes per set · daily goal{" "}
              {visiblePlan.preferences.goal_minutes} minutes
            </p>
            {visiblePlan.recommendation ? (
              <div className="mt-4 rounded-xl border border-[#35425a] p-5">
                <h3 className="text-xl font-semibold">
                  {roadmapMap[visiblePlan.recommendation.roadmap_slug]?.title ??
                    visiblePlan.recommendation.roadmap_slug}{" "}
                  study set
                </h3>
                <p className="mt-3 text-sm leading-7 text-[#b4c5da]">
                  {visiblePlan.recommendation.question_count} questions · estimated{" "}
                  {recordedDuration(visiblePlan.recommendation.estimated_seconds)} within a{" "}
                  {visiblePlan.recommendation.budget_minutes}-minute budget
                </p>
                <p className="mt-2 text-sm text-[#91a4bb]">
                  {visiblePlan.recommendation.reason_counts.due} due ·{" "}
                  {visiblePlan.recommendation.reason_counts.weak} weak-concept ·{" "}
                  {visiblePlan.recommendation.reason_counts.next} next or unseen
                </p>
                <p className="mt-3 text-sm leading-7 text-[#a6b6cb]">{visiblePlan.recommendation.reason}</p>
                <StudyFocusLabel focus={visiblePlan.recommendation.focus} heading="Preview focus" />
                <button
                  className="btn btn-primary mt-4"
                  type="button"
                  disabled={!recommendation || !canChoose}
                  onClick={choose}
                >
                  {choice ? "Use preview for the next set" : "Open recommended study set"}
                </button>
              </div>
            ) : (
              <p className="mt-4 text-sm leading-7 text-[#91a4bb]">
                {visiblePlan.empty_reason ??
                  "No study set is available for these options. Choose another subject or visit a lesson practice set."}
              </p>
            )}
            {guidanceSubject ? (
              <StudyStageGuidance
                subject={guidanceSubject}
                guidance={subjectGuidance}
                loading={loading}
                onRetry={refresh}
              />
            ) : null}
            <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
              {visiblePlan.subjects.map((subject) => (
                <div
                  className="rounded-xl border border-[#263449] p-3 text-xs leading-6 text-[#91a4bb]"
                  key={subject.slug}
                >
                  <p className="font-semibold text-[#b5c7db]">
                    {roadmapMap[subject.slug]?.title ?? subject.slug}
                  </p>
                  <p>
                    {subject.due} due · {subject.weak} weak · {subject.unseen} available skills
                  </p>
                  <p className="mt-1">
                    {validStudyGuidance(subject.guidance, subject.slug)
                      ? subject.guidance.focus_stage_index === null
                        ? "All authored stages have verified lesson practice."
                        : `Roadmap practice focus: Stage ${subject.guidance.focus_stage_index + 1}.`
                      : "Stage guidance unconfirmed."}
                  </p>
                </div>
              ))}
            </div>
          </>
        ) : null}
        {choice && !canChoose ? (
          <p className="mt-4 text-sm leading-7 text-[#d2bc96]">
            Finish the active study set before applying another preview. Its questions, budget, and saved
            answers stay unchanged.
          </p>
        ) : null}
      </section>
      {storageFailed ? (
        <p className="rounded-xl border border-[#705933] p-4 text-sm leading-7 text-[#e3be9d]">
          Device storage is unavailable. Keep this page open to continue the current study scope; saved
          sessions can also be reopened from your history.
        </p>
      ) : null}
      {choice ? (
        <section aria-label="Current study workspace" className="space-y-4">
          <p className="text-sm text-[#a6b6cb]">
            Current set: {roadmapMap[choice.roadmapSlug]?.title} · {choice.budgetMinutes}-minute estimated
            budget
          </p>
          {choice.topics?.length ? (
            <p className="break-words text-sm leading-7 text-[#adc4dd] [overflow-wrap:anywhere]">
              Current chosen topics: {choice.topics.join(", ")}. These stay fixed while preview options
              change.
            </p>
          ) : null}
          <AssessmentPanel
            key={choice.id}
            roadmapSlug={choice.roadmapSlug}
            mode="study"
            budgetMinutes={choice.budgetMinutes}
            studyTopics={choice.topics}
            onCompleted={completed}
            onSessionPhaseChange={phaseChanged}
          />
        </section>
      ) : null}
      <Link className="inline-block text-sm font-semibold text-[#8dc8ff]" href="/roadmaps/sessions">
        Reopen another saved assessment →
      </Link>
    </div>
  );
}
