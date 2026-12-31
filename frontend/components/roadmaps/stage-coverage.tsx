"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { learningRoadmaps } from "@/lib/roadmaps";
import { slugifyTopic } from "@/lib/roadmap-utils";
import { confirmedCoverage, type CoverageStage, type StageCoverage } from "@/lib/stage-coverage";
import { revisionHref } from "@/lib/stage-revision";

const STATUS = {
  ready: "Independent practice qualifies",
  practice_needed: "Full practice needed",
  independent_needed: "More independent answers needed",
  untracked: "Assistance record needs renewal",
  outdated: "Fresh current practice needed",
};
export function StageCoverageView() {
  const [data, setData] = useState<StageCoverage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [subject, setSubject] = useState("all");
  const [publication, setPublication] = useState("all");
  const mounted = useRef(false),
    generation = useRef(0),
    controller = useRef<AbortController | null>(null);
  const load = useCallback(() => {
    const request = ++generation.current;
    controller.current?.abort();
    const current = new AbortController();
    controller.current = current;
    setData(null);
    setError(null);
    setLoading(true);
    void api
      .stageCoverage(current.signal)
      .then(confirmedCoverage)
      .then((next) => {
        if (mounted.current && generation.current === request) setData(next);
      })
      .catch((problem: unknown) => {
        if (mounted.current && generation.current === request)
          setError(
            problem instanceof Error ? problem.message : "Coverage could not be loaded. Refresh to retry.",
          );
      })
      .finally(() => {
        if (mounted.current && generation.current === request) setLoading(false);
      });
  }, []);
  useEffect(() => {
    mounted.current = true;
    const initial = ++generation.current;
    queueMicrotask(() => {
      if (mounted.current && generation.current === initial) load();
    });
    return () => {
      mounted.current = false;
      generation.current += 1;
      controller.current?.abort();
    };
  }, [load]);
  const count = data?.roadmaps.reduce(
    (total, item) => total + item.stages.filter((stage) => stage.availability === "authored").length,
    0,
  );
  return (
    <div className="space-y-6">
      <section className="panel p-5 sm:p-7" aria-labelledby="coverage-snapshot">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 id="coverage-snapshot" className="text-xl font-semibold">
              Publication and independent readiness
            </h2>
            <p className="mt-3 max-w-3xl text-sm leading-7 text-[#a7b7cb]">
              Publication tells you what is taught. Readiness checks your saved current full lesson practice,
              with at least 75% independently correct answers in each of a stage’s six lessons. Short study,
              review, diagnostic scores and progress caches do not qualify a stage.
            </p>
          </div>
          <button className="btn min-h-11" type="button" onClick={load}>
            {error ? "Retry stage coverage" : "Refresh stage coverage"}
          </button>
        </div>
        {loading ? (
          <p role="status" className="mt-4 text-sm text-[#9dbbd9]">
            Loading publication and current readiness… Readiness is unknown until confirmed.
          </p>
        ) : error ? (
          <p role="alert" className="mt-4 text-sm leading-7 text-[#e8be9c]">
            Coverage unavailable. {error} Authored availability and readiness are unknown; planned topics
            remain browsable below.
          </p>
        ) : data ? (
          <>
            <p role="status" className="mt-4 text-sm text-[#a3d9c4]">
              {count} authored stages confirmed across five subjects. Snapshot:{" "}
              <time dateTime={data.generated_at}>
                {data.generated_at.replace("T", " ").replace("Z", " UTC")}
              </time>
              .
            </p>
            <p className="mt-2 text-sm leading-7 text-[#a7b7cb]">{data.notice}</p>
            {data.profile_state === "uninitialized" ? (
              <p className="mt-3 text-sm leading-7 text-[#e0c49a]">
                No established local learning profile was found. Owned readiness is unknown, rather than zero.
                Open a lesson and start practice, then refresh here. Viewing this page does not create or
                modify a profile.
              </p>
            ) : null}
          </>
        ) : null}
      </section>
      <div className="flex flex-wrap gap-5">
        <label className="text-sm text-[#adbed4]">
          Subject
          <select
            className="input mt-2 block min-h-11 max-w-full"
            value={subject}
            onChange={(event) => setSubject(event.target.value)}
          >
            <option value="all">All five subjects</option>
            {learningRoadmaps.map((item) => (
              <option key={item.slug} value={item.slug}>
                {item.title}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm text-[#adbed4]">
          Publication filter
          <select
            className="input mt-2 block min-h-11 max-w-full"
            value={publication}
            onChange={(event) => setPublication(event.target.value)}
          >
            <option value="all">All stages</option>
            <option value="authored">Authored stages</option>
            <option value="outline">Outline stages</option>
          </select>
        </label>
      </div>
      <p className="text-sm leading-7 text-[#99abc1]">
        Use earlier full-practice gaps to guide preparation for later stages. These are recommendations, not
        browsing locks. Exam pages recheck eligibility when an exam starts.
      </p>
      {learningRoadmaps
        .filter((item) => subject === "all" || item.slug === subject)
        .map((roadmap) => {
          const confirmed = data?.roadmaps.find((item) => item.slug === roadmap.slug);
          const visible = roadmap.stages
            .map((stage, index) => ({ stage, index, coverage: confirmed?.stages[index] }))
            .filter(
              ({ coverage }) => publication === "all" || !data || coverage?.availability === publication,
            );
          return (
            <section key={roadmap.slug} aria-labelledby={`coverage-${roadmap.slug}`} className="space-y-4">
              <h2 className="text-2xl font-semibold" id={`coverage-${roadmap.slug}`}>
                {roadmap.title}
              </h2>
              {visible.length ? (
                <div className="grid gap-4 lg:grid-cols-2">
                  {visible.map(({ stage, index, coverage }) => (
                    <article
                      className="panel min-w-0 p-5"
                      key={index}
                      aria-labelledby={`coverage-${roadmap.slug}-${index}`}
                    >
                      <p className="metric text-[#91adcd]">
                        Stage {index + 1} · {stage.level}
                      </p>
                      <h3 className="mt-2 text-lg font-semibold" id={`coverage-${roadmap.slug}-${index}`}>
                        {stage.title}
                      </h3>
                      <p className="mt-2 text-sm leading-7 text-[#a0b1c8]">{stage.description}</p>
                      <p className="mt-3 text-sm font-semibold text-[#b9d4ed]">
                        {coverage
                          ? coverage.availability === "authored"
                            ? "Authored lessons available"
                            : "Outline — teaching content not released"
                          : "Publication unknown"}
                      </p>
                      {coverage ? (
                        <Readiness stage={coverage} />
                      ) : (
                        <p className="mt-2 text-sm text-[#b5a590]">Independent readiness unknown.</p>
                      )}
                      <details className="mt-4 border-t border-[#26384e] pt-3">
                        <summary className="min-h-11 cursor-pointer text-sm font-semibold text-[#b5cae2]">
                          Browse all six topics{coverage?.availability === "authored" ? " and readiness" : ""}
                        </summary>
                        <ul className="mt-3 space-y-4">
                          {stage.topics.map((title) => {
                            const topic = slugifyTopic(title),
                              evidence = coverage?.readiness?.lessons.find(
                                (item) => item.topic_slug === topic,
                              );
                            return (
                              <li key={topic} className="min-w-0 text-sm">
                                <Link
                                  className="inline-flex min-h-11 max-w-full items-center break-words text-[#8ec5fa] underline underline-offset-4"
                                  href={`/roadmaps/${roadmap.slug}/${topic}`}
                                >
                                  {title}
                                </Link>
                                {evidence ? (
                                  <>
                                    <p className="text-[#c1d0e1]">{STATUS[evidence.status]}</p>
                                    <p className="mt-1 leading-6 text-[#9eafc4]">{evidence.reason}</p>
                                    <p className="mt-1 text-xs leading-6 text-[#a9b9cd]">
                                      Best verified independent full-practice score:{" "}
                                      {evidence.best_independent_score === null
                                        ? "not established"
                                        : `${evidence.best_independent_score}%`}
                                      . Overall:{" "}
                                      {evidence.best_score === null
                                        ? "not established"
                                        : `${evidence.best_score}%`}
                                      .
                                    </p>
                                  </>
                                ) : null}
                              </li>
                            );
                          })}
                        </ul>
                      </details>
                      <div className="mt-4 flex flex-wrap gap-4 text-sm">
                        <Link
                          className="inline-flex min-h-11 items-center text-[#91c8fc] underline underline-offset-4"
                          href={revisionHref(roadmap.slug, index)}
                          target="_blank"
                          rel="noopener noreferrer"
                          prefetch={false}
                        >
                          Revise Stage {index + 1} in a new tab
                        </Link>
                        <Link
                          className="inline-flex min-h-11 items-center text-[#91c8fc] underline underline-offset-4"
                          href={`/roadmaps/${roadmap.slug}#stage-${index + 1}`}
                        >
                          Stage {index + 1} overview
                        </Link>
                        {coverage?.availability === "authored" ? (
                          <Link
                            className="inline-flex min-h-11 items-center text-[#91c8fc] underline underline-offset-4"
                            href={coverage.exam_url!}
                          >
                            Stage {index + 1} readiness and exam
                          </Link>
                        ) : null}
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-[#a1b3c8]">No stages match this publication filter.</p>
              )}
            </section>
          );
        })}
    </div>
  );
}
function Readiness({ stage }: { stage: CoverageStage }) {
  if (stage.availability === "outline")
    return (
      <p className="mt-2 text-sm leading-7 text-[#a7b4c7]">
        Topics and preparation outline only. No authored practice or exam is released for this stage.
      </p>
    );
  if (stage.readiness_state !== "available" || !stage.readiness)
    return (
      <p className="mt-2 text-sm leading-7 text-[#e0c49a]">
        Independent readiness unknown.{" "}
        {stage.error ?? "An established local profile is needed before owned evidence can be checked."}
      </p>
    );
  return (
    <>
      <p className="mt-2 text-sm leading-7 text-[#b6d9cb]">
        {stage.readiness.ready_lessons}/{stage.readiness.required_lessons} lessons qualify independently.{" "}
        {stage.readiness.eligible
          ? "Eligible for this stage’s reserved-question exam at this snapshot."
          : "Full independent practice still needed before this stage’s exam."}
      </p>
      <p className="mt-1 text-xs leading-6 text-[#9aafc6]">
        An earlier stage’s pass does not qualify this stage. Assisted and outdated records remain visible in
        each lesson’s explanation.
      </p>
    </>
  );
}
