import type { Metadata } from "next";
import Link from "next/link";
import {
  EXPLORATION_DIRECTORY_URL,
  EXPLORATION_QUERY_LIMIT,
  explorationDirectory,
  explorationFilterHref,
  explorationSubjects,
  filterExplorations,
  parseExplorationFilters,
} from "@/lib/exploration-directory";

export const metadata: Metadata = {
  title: "Mathematics Exploration Labs — BrainHub",
  description:
    "Find local mathematics labs by subject or connected curriculum topic. Predict, experiment and explain without changing learning credit or mastery.",
};
const FIELD =
  "mt-2 min-h-11 w-full min-w-0 rounded-lg border border-[#3b526d] bg-[#091421] px-3 py-2 text-base text-white outline-offset-4 focus:outline-2 focus:outline-[#8ccfff]";
export default async function ExplorationDirectoryPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const filters = parseExplorationFilters(await searchParams),
    entries = explorationDirectory(),
    results = filterExplorations(entries, filters),
    uniqueLabs = new Set(entries.map((entry) => entry.baseHref)).size,
    visibleLabs = new Set(results.map((entry) => entry.baseHref)).size,
    subjectTitle =
      explorationSubjects.find((subject) => subject.slug === filters.subject)?.title ?? "All subjects",
    active = filters.q !== "" || filters.subject !== "all";
  return (
    <div className="min-w-0 space-y-6">
      <nav aria-label="Exploration directory navigation" className="flex flex-wrap gap-x-6 gap-y-2">
        <Link
          className="inline-flex min-h-11 items-center text-sm text-[#9eacc0] hover:text-white"
          href="/roadmaps"
        >
          All roadmaps
        </Link>
        <Link
          className="inline-flex min-h-11 items-center text-sm text-[#9eacc0] hover:text-white"
          href="/roadmaps/library"
        >
          Topic library
        </Link>
      </nav>
      <header className="panel p-6 sm:p-9">
        <p className="metric text-[#8ac3ff]">Predict · Explore · Explain</p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-5xl">
          Mathematics exploration labs
        </h1>
        <p className="mt-4 max-w-3xl leading-8 text-[#a6b7cc]">
          Find {uniqueLabs} interactive lab pages connected to {explorationSubjects.length} mathematics
          curricula. Search a lab, a connected topic title or its stage context, then make a prediction and
          inspect an explanation from its model.
        </p>
        <p className="mt-3 max-w-3xl text-sm leading-7 text-[#91a4bb]">
          Experiments run locally in your browser. They do not save answers or scores, record study time,
          complete lessons, unlock exams or grant mastery. Curriculum connections identify where an idea fits;
          they do not promise that teaching content is authored. Open a topic to check its current lesson or
          outline.
        </p>
      </header>
      <section className="panel p-5 sm:p-7" aria-labelledby="exploration-filter-title">
        <h2 id="exploration-filter-title" className="text-xl font-semibold">
          Find an exploration
        </h2>
        <form
          key={explorationFilterHref(filters)}
          method="get"
          action={EXPLORATION_DIRECTORY_URL}
          role="search"
          aria-label="Filter exploration labs"
          className="mt-4 space-y-4"
        >
          <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
            <div className="min-w-0">
              <label htmlFor="exploration-query" className="text-sm font-medium">
                Keywords or connected topic
              </label>
              <input
                id="exploration-query"
                type="search"
                name="q"
                defaultValue={filters.q}
                maxLength={EXPLORATION_QUERY_LIMIT}
                className={FIELD}
                aria-describedby="exploration-query-help"
                placeholder="Try conditional probability or row reduction"
              />
              <p id="exploration-query-help" className="mt-2 text-xs leading-6 text-[#91a4bb]">
                Search words in lab labels, subject names, connected topic titles and stage titles. All
                entered words must match; use at most {EXPLORATION_QUERY_LIMIT} characters.
              </p>
            </div>
            <div className="min-w-0">
              <label htmlFor="exploration-subject" className="text-sm font-medium">
                Subject
              </label>
              <select
                id="exploration-subject"
                name="subject"
                defaultValue={filters.subject}
                className={FIELD}
              >
                <option value="all">All subjects</option>
                {explorationSubjects.map((subject) => (
                  <option key={subject.slug} value={subject.slug}>
                    {subject.title}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" className="btn btn-primary min-h-11">
              Apply filters
            </button>
            <a href={EXPLORATION_DIRECTORY_URL} className="btn inline-flex min-h-11 items-center">
              Clear all filters
            </a>
            <a
              href="#exploration-results"
              className="inline-flex min-h-11 items-center text-sm text-[#9bcfff] underline underline-offset-4"
            >
              Skip to lab results
            </a>
          </div>
        </form>
        {filters.notices.length ? (
          <div
            role="status"
            className="mt-4 rounded-lg border border-[#6c5b39] p-3 text-sm leading-7 text-[#e2cba5]"
          >
            <p className="font-medium">Some URL filters were ignored.</p>
            <ul className="list-inside list-disc">
              {filters.notices.map((notice) => (
                <li key={notice}>{notice}</li>
              ))}
            </ul>
          </div>
        ) : null}
        {active ? (
          <div className="mt-4 flex flex-wrap gap-3 text-sm" aria-label="Active exploration filters">
            {filters.subject !== "all" ? (
              <Link
                className="inline-flex min-h-11 max-w-full items-center break-words rounded-lg border border-[#3b526d] px-3 text-[#b6d6f6]"
                href={explorationFilterHref({ ...filters, subject: "all" })}
              >
                Remove subject: {subjectTitle}
              </Link>
            ) : null}
            {filters.q ? (
              <Link
                className="inline-flex min-h-11 max-w-full items-center break-words rounded-lg border border-[#3b526d] px-3 text-[#b6d6f6] [overflow-wrap:anywhere]"
                href={explorationFilterHref({ ...filters, q: "" })}
              >
                Remove keywords: {filters.q}
              </Link>
            ) : null}
          </div>
        ) : null}
      </section>
      <section aria-labelledby="exploration-results" className="min-w-0 space-y-5">
        <div>
          <h2 id="exploration-results" tabIndex={-1} className="text-2xl font-semibold outline-offset-4">
            Lab results
          </h2>
          <p className="mt-2 text-sm leading-7 text-[#a6b7cc]">
            Showing {results.length} of {entries.length} curriculum connections · {visibleLabs} distinct lab{" "}
            {visibleLabs === 1 ? "page" : "pages"} · {subjectTitle}
          </p>
          <p className="mt-1 text-xs leading-6 text-[#91a4bb]">
            A shared lab can appear under more than one subject. Stage numbers below describe curriculum
            context, not completion or readiness.
          </p>
        </div>
        {results.length ? (
          <ul className="grid min-w-0 gap-5 xl:grid-cols-2" aria-label="Exploration lab results">
            {results.map((entry) => {
              const stages = [
                ...new Map(
                  entry.topics.map((topic) => [
                    topic.stageIndex,
                    { index: topic.stageIndex, title: topic.stageTitle, level: topic.level },
                  ]),
                ).values(),
              ];
              return (
                <li key={entry.key} className="panel min-w-0 p-5 sm:p-7">
                  <article
                    aria-labelledby={`lab-${entry.roadmapSlug}-${entry.baseHref.split("/").slice(3).join("-")}`}
                  >
                    <p className="metric text-[#8ac3ff]">{entry.roadmapTitle}</p>
                    <h3
                      id={`lab-${entry.roadmapSlug}-${entry.baseHref.split("/").slice(3).join("-")}`}
                      className="mt-3 break-words text-xl font-semibold [overflow-wrap:anywhere]"
                    >
                      {entry.label}
                    </h3>
                    <Link
                      href={entry.href}
                      className="btn btn-primary mt-4 inline-flex min-h-11 items-center"
                      aria-label={`Open local lab: ${entry.label} — ${entry.roadmapTitle}`}
                    >
                      Open local lab
                    </Link>
                    <div className="mt-5 border-t border-[#283c54] pt-4">
                      <p className="text-sm font-semibold text-[#c8d9ec]">Curriculum context</p>
                      <ul className="mt-2 space-y-1">
                        {stages.map((stage) => (
                          <li key={stage.index}>
                            <Link
                              className="inline-flex min-h-11 items-center break-words text-sm leading-7 text-[#9bcfff] underline underline-offset-4"
                              href={`${entry.roadmapHref}#stage-${stage.index + 1}`}
                            >
                              Stage {stage.index + 1}: {stage.title} · {stage.level}
                            </Link>
                          </li>
                        ))}
                      </ul>
                      <h4 className="mt-4 text-sm font-semibold text-[#c8d9ec]">
                        Connected curriculum topics
                      </h4>
                      <ul
                        className="mt-2 space-y-1"
                        aria-label={`Connected topics: ${entry.label} — ${entry.roadmapTitle}`}
                      >
                        {entry.topics.map((topic) => (
                          <li key={topic.key}>
                            <Link
                              href={topic.href}
                              className="inline-flex min-h-11 max-w-full items-center break-words text-sm leading-7 text-[#a9c8e9] underline underline-offset-4 [overflow-wrap:anywhere]"
                            >
                              {topic.topicTitle}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </article>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="panel p-6 sm:p-8">
            <h3 className="text-xl font-semibold">No labs match these filters.</h3>
            <p className="mt-3 text-sm leading-7 text-[#a6b7cc]">
              Try fewer words from a connected topic title, switch subject or clear all filters. Filtering
              does not change your learning data.
            </p>
            <Link href={EXPLORATION_DIRECTORY_URL} className="btn mt-4 inline-flex min-h-11 items-center">
              Browse every exploration
            </Link>
          </div>
        )}
      </section>
    </div>
  );
}
