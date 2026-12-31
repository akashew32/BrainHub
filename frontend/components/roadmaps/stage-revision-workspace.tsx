"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent, type MouseEvent } from "react";
import { learningRoadmaps, roadmapMap } from "@/lib/roadmaps";
import { slugifyTopic } from "@/lib/roadmap-utils";
import { publicExplorations } from "@/lib/roadmap-explorations";
import { studyHref } from "@/lib/study-focus";
import { useStageCoverage } from "@/lib/use-stage-coverage";
import { useRevisionLocation } from "@/lib/use-revision-location";
import {
  blankRevisionPlan,
  blankRevisionTopic,
  parseRevisionLocation,
  revisionHref,
  revisionKey,
  revisionStudyError,
  REVISION_URL,
  REVISION_REFLECTION_LIMIT,
  REVISION_SCRATCH_LIMIT,
  type RevisionLocation,
  type RevisionPlan,
} from "@/lib/stage-revision";

const STATUS = {
  ready: "Independent full practice qualifies",
  practice_needed: "Full practice needed",
  independent_needed: "More independent answers needed",
  untracked: "Assistance record untracked",
  outdated: "Fresh current practice needed",
};
const external = { target: "_blank", rel: "noopener noreferrer", prefetch: false } as const;
export function StageRevisionWorkspace({ location: initialLocation }: { location: RevisionLocation }) {
  const location = useRevisionLocation(initialLocation);
  const router = useRouter(),
    coverage = useStageCoverage();
  const [plans, setPlans] = useState<Record<string, RevisionPlan>>({}),
    [pickerError, setPickerError] = useState<{ key: string; message: string } | null>(null);
  const [navigationNotice, setNavigationNotice] = useState<{ message: string } | null>(null);
  const subject = location.subject,
    index = location.stageIndex,
    valid = subject !== null && index !== null && !location.error;
  const roadmap = valid ? roadmapMap[subject] : undefined,
    stage = roadmap?.stages[index ?? 0];
  const key = valid ? revisionKey(subject, index) : "invalid:" + location.error;
  const plan = plans[key] ?? blankRevisionPlan();
  const currentScope = () => {
    const live = parseRevisionLocation(new URLSearchParams(window.location.search));
    if (
      window.location.pathname !== REVISION_URL ||
      live.error ||
      live.subject !== subject ||
      live.stageIndex !== index
    ) {
      setNavigationNotice({
        message:
          "The browser URL changed before this action. Its current stage is shown now; prior stage drafts were retained.",
      });
      return false;
    }
    if (navigationNotice) setNavigationNotice(null);
    return true;
  };
  const update = (change: (old: RevisionPlan) => RevisionPlan) => {
    if (currentScope())
      setPlans((previous) => ({ ...previous, [key]: change(previous[key] ?? blankRevisionPlan()) }));
  };
  const guardLink = (event: MouseEvent<HTMLAnchorElement>) => {
    if (!currentScope()) event.preventDefault();
  };
  const scopeLink = { onClick: guardLink, onAuxClick: guardLink, onContextMenu: guardLink };
  const publication = valid
    ? coverage.data?.roadmaps.find((item) => item.slug === subject)?.stages[index]
    : undefined;
  const readiness = publication?.readiness,
    authored = publication?.availability === "authored";
  const studyError = valid
    ? revisionStudyError(plan, publication, subject, index)
    : "Choose a subject and stage first.";
  const topicSlugs = stage?.topics.map(slugifyTopic) ?? [];
  const labs = valid
    ? publicExplorations().filter(
        (item) => item.roadmapSlug === subject && item.topicSlugs.some((topic) => topicSlugs.includes(topic)),
      )
    : [];
  function choose(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget),
      next = parseRevisionLocation({ subject: form.get("subject"), stage: form.get("stage") });
    if (next.error || next.subject === null || next.stageIndex === null) {
      setPickerError({ key, message: next.error ?? "Choose a subject and stage." });
      return;
    }
    setPickerError(null);
    router.push(revisionHref(next.subject, next.stageIndex), { scroll: false });
  }
  return (
    <div className="min-w-0 space-y-6">
      <p className="rounded-xl border border-[#48556b] p-4 text-sm leading-7 text-[#c7d4e4]">
        This plan exists only in this mounted visit. Changing subject, stage or filters here keeps its drafts.
        Reloading or leaving this workspace can lose them. Nothing here saves notes, answers, preferences,
        study time, mastery or an assessment choice.
      </p>
      {location.defaulted ? (
        <p className="text-sm leading-7 text-[#a3b5cc]">
          The default view opens Stage 1 of {roadmap?.title}. Choose another subject and stage below.
        </p>
      ) : null}
      {navigationNotice ? (
        <p role="status" className="panel p-4 text-sm leading-7 text-[#e4c79e]">
          {navigationNotice.message}
        </p>
      ) : null}
      <form
        key={key}
        onSubmit={choose}
        className="panel flex flex-wrap items-end gap-4 p-5"
        aria-label="Choose a revision stage"
      >
        <label className="min-w-0 text-sm">
          Revision subject
          <select
            name="subject"
            defaultValue={subject ?? ""}
            className="input mt-2 block min-h-11 max-w-full"
          >
            <option value="">Choose a subject</option>
            {learningRoadmaps.map((item) => (
              <option key={item.slug} value={item.slug}>
                {item.title}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Revision stage
          <select
            name="stage"
            defaultValue={index === null ? "" : String(index + 1)}
            className="input mt-2 block min-h-11"
          >
            <option value="">Choose a stage</option>
            {Array.from({ length: 10 }, (_, i) => (
              <option key={i} value={i + 1}>
                Stage {i + 1}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="btn btn-primary min-h-11">
          Open revision stage
        </button>
        {pickerError?.key === key ? (
          <p role="alert" className="w-full text-sm text-[#e8be9c]">
            {pickerError.message}
          </p>
        ) : null}
      </form>
      {location.error ? (
        <p role="alert" className="panel p-5 leading-7 text-[#e8be9c]">
          {location.error} No alternate stage was opened. Any stage drafts from this visit are retained.
        </p>
      ) : null}
      <section className="panel p-5" aria-label="Authoritative revision coverage">
        <button className="btn min-h-11" type="button" onClick={coverage.refresh}>
          {coverage.error ? "Retry revision coverage" : "Refresh revision coverage"}
        </button>
        {coverage.loading ? (
          <p role="status" className="mt-3 text-sm text-[#a6bed9]">
            Confirming authored availability and current independent readiness… Both are unknown until
            confirmed.
          </p>
        ) : coverage.error ? (
          <p role="alert" className="mt-3 text-sm leading-7 text-[#e8be9c]">
            {coverage.error} Publication and readiness are unknown. Your visit plan is kept; focused-study
            links wait for confirmation.
          </p>
        ) : coverage.data ? (
          <p className="mt-3 text-sm leading-7 text-[#a6bed9]">
            Authoritative full-practice snapshot:{" "}
            <time dateTime={coverage.data.generated_at}>
              {coverage.data.generated_at.replace("T", " ").replace("Z", " UTC")}
            </time>
            . Short study, personal checklists and diagnostic scores do not establish exam readiness.
          </p>
        ) : null}
      </section>
      {roadmap && stage && valid ? (
        <>
          <header className="panel p-5 sm:p-7">
            <p className="metric" style={{ color: roadmap.accent }}>
              {roadmap.title} · Stage {index + 1} · {stage.level}
            </p>
            <h2 className="mt-2 text-2xl font-semibold [overflow-wrap:anywhere]">{stage.title}</h2>
            <p className="mt-3 leading-7 text-[#a9bad0]">{stage.description}</p>
            <p className="mt-3 font-semibold text-[#bfd7ee]">
              {publication
                ? authored
                  ? "Six authored lessons available"
                  : "Outline — teaching content not released"
                : "Publication unknown"}
            </p>
            {readiness ? (
              <>
                <p className="mt-2 leading-7 text-[#badbcd]">
                  {readiness.ready_lessons}/{readiness.required_lessons} lessons qualify independently.{" "}
                  {readiness.eligible
                    ? "Eligible for this stage’s exam at the confirmed snapshot."
                    : "Full independent practice still needed for this stage’s exam."}
                </p>
                <p className="mt-2 text-sm leading-7 text-[#a1b5cb]">
                  Earlier-stage passes do not qualify this stage. Preparation order is advisory; all six
                  topics remain browsable.
                </p>
              </>
            ) : publication?.availability === "outline" ? (
              <p className="mt-2 text-sm leading-7 text-[#a1b5cb]">
                Use the topic outlines to prepare. This stage has no released practice questions or exam yet.
              </p>
            ) : (
              <p className="mt-2 text-sm leading-7 text-[#d8c39d]">
                Owned readiness unknown.{" "}
                {publication?.error ??
                  (coverage.data?.profile_state === "uninitialized"
                    ? "No established local profile was found; this is not a zero score."
                    : "A confirmed owned full-practice result is needed.")}
              </p>
            )}
          </header>
          <section className="panel p-5 sm:p-7" aria-labelledby="revision-study-heading">
            <h2 className="text-xl font-semibold" id="revision-study-heading">
              Choose a focused short study plan
            </h2>
            <p className="mt-3 text-sm leading-7 text-[#a8bad0]">
              Select one to six confirmed authored topics below. The budget may fit only some of them; the
              planner never promises every selected topic appears. This prepares a link, not a new assessment.
            </p>
            <label className="mt-4 block text-sm">
              Study minutes
              <input
                className="input mt-2 block min-h-11 w-28"
                type="text"
                inputMode="numeric"
                maxLength={2}
                value={plan.minutes}
                onChange={(event) => update((old) => ({ ...old, minutes: event.target.value }))}
                aria-describedby="revision-study-status"
                aria-invalid={!/^(?:[5-9]|[1-5][0-9]|60)$/.test(plan.minutes)}
              />
            </label>
            <p id="revision-study-status" className="mt-3 text-sm leading-7 text-[#c5ba9f]">
              {studyError ??
                `${plan.selected.length} released topics selected. Your existing assessment choice stays unchanged until you explicitly act in the planner.`}
            </p>
            {!studyError ? (
              <Link
                {...external}
                {...scopeLink}
                className="btn btn-primary mt-4 inline-flex min-h-11 items-center"
                href={studyHref(subject, plan.selected, Number(plan.minutes))}
              >
                Review focused study in a new tab
              </Link>
            ) : null}
          </section>
          <section aria-labelledby="revision-topics-heading" className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <h2 id="revision-topics-heading" className="text-2xl font-semibold">
                Six canonical topics
              </h2>
              <label className="text-sm">
                Topic view
                <select
                  className="input mt-2 block min-h-11"
                  value={plan.filter}
                  onChange={(event) =>
                    update((old) => ({ ...old, filter: event.target.value as RevisionPlan["filter"] }))
                  }
                >
                  <option value="all">All six topics</option>
                  <option value="selected">Selected topics</option>
                  <option value="needs_practice">Needs full practice</option>
                </select>
              </label>
            </div>
            <p className="text-sm leading-7 text-[#a4b8ce]">
              These checklists and scratch drafts are personal, unverified planning aids. They never change
              the readiness shown above.
              {plan.filter === "needs_practice" && !readiness
                ? " Readiness is unconfirmed, so all six topics stay visible."
                : ""}
            </p>
            <div className="grid gap-4 lg:grid-cols-2">
              {stage.topics
                .filter((title) => {
                  const slug = slugifyTopic(title);
                  return (
                    plan.filter === "all" ||
                    (plan.filter === "selected"
                      ? plan.selected.includes(slug)
                      : !readiness ||
                        readiness.lessons.find((item) => item.topic_slug === slug)?.status !== "ready")
                  );
                })
                .map((title) => {
                  const slug = slugifyTopic(title),
                    draft = plan.topics[slug] ?? blankRevisionTopic(),
                    evidence = readiness?.lessons.find((item) => item.topic_slug === slug),
                    selected = plan.selected.includes(slug);
                  const change = (value: Partial<typeof draft>) =>
                    update((old) => ({
                      ...old,
                      topics: {
                        ...old.topics,
                        [slug]: { ...(old.topics[slug] ?? blankRevisionTopic()), ...value },
                      },
                    }));
                  return (
                    <article className="panel min-w-0 p-5" key={slug} aria-labelledby={`revision-${slug}`}>
                      <h3 id={`revision-${slug}`} className="text-lg font-semibold [overflow-wrap:anywhere]">
                        {title}
                      </h3>
                      <label className="mt-3 flex min-h-11 items-center gap-3 text-sm">
                        <input
                          type="checkbox"
                          checked={selected}
                          disabled={!authored && !selected}
                          onChange={(event) => {
                            const checked = event.target.checked;
                            update((old) => ({
                              ...old,
                              selected: checked
                                ? old.selected.includes(slug)
                                  ? old.selected
                                  : [...old.selected, slug]
                                : old.selected.filter((item) => item !== slug),
                            }));
                          }}
                        />
                        Include {title} in focused study
                      </label>
                      {selected && !authored ? (
                        <p className="mt-1 text-xs leading-6 text-[#e4c59a]">
                          Selection retained; current authored availability is not confirmed.
                        </p>
                      ) : null}
                      {evidence ? (
                        <>
                          <p className="mt-3 text-sm text-[#b9d2e8]">{STATUS[evidence.status]}</p>
                          <p className="mt-2 text-sm leading-7 text-[#9eb2c9]">{evidence.reason}</p>
                          <p className="mt-1 text-xs leading-6 text-[#9eb2c9]">
                            Independent full-practice best:{" "}
                            {evidence.best_independent_score === null
                              ? "not established"
                              : `${evidence.best_independent_score}%`}
                            . Overall:{" "}
                            {evidence.best_score === null ? "not established" : `${evidence.best_score}%`}.
                          </p>
                        </>
                      ) : (
                        <p className="mt-3 text-sm text-[#a1b3c7]">
                          {publication?.availability === "outline"
                            ? "Outline topic; no authored practice released."
                            : "Independent practice evidence unknown."}
                        </p>
                      )}
                      <fieldset className="mt-4 border-t border-[#2b3e55] pt-3">
                        <legend className="text-xs text-[#a5b9d0]">
                          Personal visit checklist for {title}
                        </legend>
                        <label className="flex min-h-11 items-center gap-3 text-sm">
                          <input
                            type="checkbox"
                            checked={draft.read}
                            onChange={(event) => change({ read: event.target.checked })}
                          />
                          I reviewed this topic’s explanation
                        </label>
                        <label className="flex min-h-11 items-center gap-3 text-sm">
                          <input
                            type="checkbox"
                            checked={draft.attempted}
                            onChange={(event) => change({ attempted: event.target.checked })}
                          />
                          I attempted a retrieval or worked example
                        </label>
                      </fieldset>
                      <label className="mt-3 block text-sm">
                        Scratch draft for {title}
                        <textarea
                          className="input mt-2 min-h-28 w-full resize-y text-base"
                          maxLength={REVISION_SCRATCH_LIMIT}
                          value={draft.scratch}
                          onChange={(event) => change({ scratch: event.target.value })}
                          placeholder="Your own unfinished reasoning; not graded or saved."
                        />
                      </label>
                      <Link
                        {...external}
                        {...scopeLink}
                        className="mt-3 inline-flex min-h-11 items-center text-sm text-[#8fc9ff] underline underline-offset-4"
                        href={`/roadmaps/${subject}/${slug}`}
                        aria-label={`${authored ? "Open lesson and full practice" : "Browse topic context"} for ${title} in a new tab`}
                      >
                        {authored ? "Open lesson and full practice" : "Browse topic context"} in a new tab
                      </Link>
                    </article>
                  );
                })}
            </div>
            {plan.filter === "selected" && !plan.selected.length ? (
              <p role="status" className="panel p-5 text-sm text-[#a8bdd4]">
                No topics selected. Switch to all six topics to choose your study focus.
              </p>
            ) : plan.filter === "needs_practice" && readiness?.eligible ? (
              <p role="status" className="panel p-5 text-sm text-[#a8bdd4]">
                All six lessons meet current independent practice readiness. You can still browse and revise
                any topic.
              </p>
            ) : null}
          </section>
          <section className="panel p-5 sm:p-7">
            <h2 className="text-xl font-semibold">Stage reflection for this visit</h2>
            <label className="mt-4 block text-sm">
              Remaining gaps and next step
              <textarea
                className="input mt-2 min-h-32 w-full resize-y text-base"
                maxLength={REVISION_REFLECTION_LIMIT}
                value={plan.reflection}
                onChange={(event) => update((old) => ({ ...old, reflection: event.target.value }))}
              />
            </label>
            <button
              type="button"
              className="btn mt-4 min-h-11"
              onClick={() => {
                if (currentScope()) setPlans((old) => ({ ...old, [key]: blankRevisionPlan() }));
              }}
            >
              Reset this stage’s visit plan
            </button>
            <p className="mt-2 text-xs leading-6 text-[#91a7c1]">
              Reset clears only this stage’s visit-local choices, checks and text. It does not change saved
              learning data.
            </p>
          </section>
          <nav className="panel p-5" aria-label="Stage revision resources">
            <h2 className="text-xl font-semibold">Continue without losing this visit plan</h2>
            <p className="mt-3 text-sm leading-7 text-[#9fb4cd]">
              Resources open in new tabs. Saved assessments are opened explicitly from your existing history;
              this page does not select or load one for you.
            </p>
            <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-sm">
              <Link
                {...external}
                {...scopeLink}
                className="inline-flex min-h-11 items-center text-[#8fc9ff] underline"
                href={`/roadmaps/${subject}#stage-${index + 1}`}
              >
                Stage overview
              </Link>
              {publication?.exam_url ? (
                <Link
                  {...external}
                  {...scopeLink}
                  className="inline-flex min-h-11 items-center text-[#8fc9ff] underline"
                  href={publication.exam_url}
                >
                  Stage {index + 1} readiness and exam
                </Link>
              ) : null}
              <Link
                {...external}
                {...scopeLink}
                className="inline-flex min-h-11 items-center text-[#8fc9ff] underline"
                href={`/roadmaps/reference?${new URLSearchParams({ subject })}`}
              >
                Subject mathematics reference
              </Link>
              <Link
                {...external}
                {...scopeLink}
                className="inline-flex min-h-11 items-center text-[#8fc9ff] underline"
                href={`/roadmaps/notes?${new URLSearchParams({ subject, stage: String(index + 1) })}`}
              >
                Stage notes library
              </Link>
              <Link
                {...external}
                {...scopeLink}
                className="inline-flex min-h-11 items-center text-[#8fc9ff] underline"
                href="/roadmaps/sessions"
              >
                Choose a saved assessment
              </Link>
            </div>
            <ul className="mt-3 space-y-1">
              {labs.map((lab) => (
                <li key={lab.baseHref}>
                  <Link
                    {...external}
                    {...scopeLink}
                    className="inline-flex min-h-11 items-center text-sm text-[#8fc9ff] underline"
                    href={lab.href}
                  >
                    {lab.label}
                  </Link>
                </li>
              ))}
            </ul>
            {!labs.length ? (
              <p className="mt-3 text-sm text-[#9fb4cd]">
                No exact public lab is connected to this stage’s six topics.
              </p>
            ) : null}
          </nav>
        </>
      ) : null}
    </div>
  );
}
