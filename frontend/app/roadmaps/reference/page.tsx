import Link from "next/link";
import { MathText } from "@/components/roadmaps/math-text";
import { filteredReferences, REFERENCE_QUERY_LIMIT, REFERENCE_URL } from "@/lib/math-reference";
import { learningRoadmaps } from "@/lib/roadmaps";
export const metadata = {
  title: "Mathematics Reference — BrainHub",
  description:
    "Forty concise mathematical definitions with notation, conditions, small examples and canonical curriculum links across all five roadmaps.",
};
export default async function ReferencePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { entries, q, subject, notices } = filteredReferences(await searchParams);
  return (
    <div className="min-w-0 space-y-7">
      <nav
        aria-label="Mathematics reference navigation"
        className="flex flex-wrap gap-5 text-sm text-[#a8cffa]"
      >
        <Link href="/roadmaps" className="inline-flex min-h-11 items-center">
          ← All roadmaps
        </Link>
        <Link href="/roadmaps/explore" className="inline-flex min-h-11 items-center">
          Explore the mathematics
        </Link>
      </nav>
      <header className="panel p-6 sm:p-9">
        <p className="metric text-[#8ccfff]">A definition, its conditions, a concrete example</p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-5xl">Mathematics Reference</h1>
        <p className="mt-4 max-w-3xl leading-8 text-[#b1c1d5]">
          Look up the notation behind a lesson or an experiment. Each entry pairs a precise meaning with the
          assumptions that make it useful, then links back to its curriculum context.
        </p>
        <p className="mt-3 max-w-3xl text-sm leading-7 text-[#91a4bb]">
          These forty reference notes support study; reading them records no answer, time, mastery or exam
          eligibility. Topic links identify curriculum context, and do not promise a currently authored
          lesson. Small examples illustrate the stated definition rather than replace its conditions.
        </p>
      </header>
      <section className="panel p-5 sm:p-7" aria-labelledby="reference-search">
        <h2 id="reference-search" className="text-xl font-semibold">
          Find a definition
        </h2>
        <form
          action={`${REFERENCE_URL}#reference-results`}
          method="get"
          className="mt-4 grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-end"
        >
          <label className="min-w-0 text-sm">
            Keyword or notation name
            <input
              type="search"
              name="q"
              defaultValue={q}
              maxLength={REFERENCE_QUERY_LIMIT}
              aria-describedby="reference-query-help"
              className="input mt-2 min-h-11 w-full min-w-0 text-base"
            />
          </label>
          <label className="text-sm">
            Subject
            <select name="subject" defaultValue={subject} className="input mt-2 min-h-11 w-full text-base">
              <option value="all">All five subjects</option>
              {learningRoadmaps.map((item) => (
                <option key={item.slug} value={item.slug}>
                  {item.title}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" className="btn btn-primary min-h-11">
            Search reference
          </button>
        </form>
        <p id="reference-query-help" className="mt-3 text-xs leading-6 text-[#91a4bb]">
          Search words such as quantile, kernel, epsilon delta, supremum or cover. All words must match an
          entry or its related topic. Filters stay in the URL; no account or saved preference is changed.
        </p>
        {notices.length ? (
          <div
            role="status"
            className="mt-4 rounded-xl border border-[#77603d] p-3 text-sm leading-7 text-[#e2cba5]"
          >
            {notices.map((item) => (
              <p key={item}>{item}</p>
            ))}
          </div>
        ) : null}
      </section>
      <section
        id="reference-results"
        tabIndex={-1}
        aria-labelledby="reference-results-title"
        className="min-w-0 space-y-5 scroll-mt-24"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="reference-results-title" className="text-2xl font-semibold">
            {entries.length} {entries.length === 1 ? "definition" : "definitions"}
          </h2>
          <Link
            href={REFERENCE_URL}
            className="inline-flex min-h-11 items-center text-sm text-[#9ccfff] underline underline-offset-4"
          >
            Browse every definition
          </Link>
        </div>
        {!entries.length ? (
          <div className="panel p-6">
            <h3 className="text-xl font-semibold">No definitions match these filters.</h3>
            <p className="mt-3 text-sm leading-7 text-[#a6b7cc]">
              Try a shorter keyword, a notation name or another subject.
            </p>
          </div>
        ) : (
          <div className="grid min-w-0 gap-5 xl:grid-cols-2">
            {entries.map((entry) => (
              <article
                id={entry.id}
                key={entry.id}
                aria-labelledby={`${entry.id}-title`}
                className="panel min-w-0 space-y-4 p-5 sm:p-7 scroll-mt-24"
              >
                <p className="metric text-[#8ccfff]">{entry.context.roadmapTitle}</p>
                <h3 id={`${entry.id}-title`} className="text-xl font-semibold">
                  {entry.title}
                </h3>
                <div
                  role="region"
                  aria-label={`${entry.title}: notation, horizontally scrollable`}
                  tabIndex={0}
                  className="max-w-full overflow-x-auto rounded-lg border border-[#2e425a] bg-[#0b1420] p-4 focus:outline-2 focus:outline-[#8ccfff]"
                >
                  <MathText>{entry.notation}</MathText>
                </div>
                <p className="text-sm leading-7 text-[#bbcbdd]">{entry.meaning}</p>
                <details className="min-w-0 rounded-xl border border-[#30445c] p-3">
                  <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-[#b5d9fb]">
                    Conditions and small example
                  </summary>
                  <div className="mt-3 min-w-0 space-y-4 text-sm leading-7">
                    <div
                      role="region"
                      aria-label={`${entry.title}: conditions, horizontally scrollable`}
                      tabIndex={0}
                      className="max-w-full overflow-x-auto rounded-lg focus:outline-2 focus:outline-[#8ccfff]"
                    >
                      <h4 className="font-semibold text-[#d6c9b3]">Conditions to check</h4>
                      <MathText>{entry.conditions}</MathText>
                    </div>
                    <div
                      role="region"
                      aria-label={`${entry.title}: example, horizontally scrollable`}
                      tabIndex={0}
                      className="max-w-full overflow-x-auto rounded-lg focus:outline-2 focus:outline-[#8ccfff]"
                    >
                      <h4 className="font-semibold text-[#b8dfce]">Small example</h4>
                      <MathText>{entry.example}</MathText>
                    </div>
                  </div>
                </details>
                <p className="text-xs leading-6 text-[#91a4bb]">
                  Curriculum context · Stage {entry.context.stageIndex + 1} · {entry.context.stageTitle}
                </p>
                <Link
                  href={entry.context.href}
                  className="inline-flex min-h-11 max-w-full items-center break-words text-sm text-[#9ccfff] underline underline-offset-4 [overflow-wrap:anywhere]"
                >
                  {entry.context.topicTitle} →
                </Link>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
