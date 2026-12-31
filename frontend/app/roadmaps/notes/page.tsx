import type { Metadata } from "next";
import Link from "next/link";
import { NotesLibrary } from "@/components/roadmaps/notes-library";
import { LessonNotes } from "@/components/roadmaps/lesson-notes";
import { parseNoteFilters } from "@/lib/notes-library";
import { buildRoadmapSearchIndex } from "@/lib/roadmap-search";

export const metadata: Metadata = {
  title: "Personal Notes Library — BrainHub",
  description:
    "Search your separate browser and local-profile lesson notes, compare reviewed copies and prepare exact note-recovery downloads.",
};
export default async function NotesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const editor =
    typeof params.edit === "string"
      ? buildRoadmapSearchIndex().find((topic) => topic.key === params.edit)
      : undefined;
  return (
    <div className="min-w-0 space-y-6">
      <nav
        aria-label="Personal notes navigation"
        className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-[#9eacc0]"
      >
        <Link
          className="inline-flex min-h-11 items-center"
          href="/roadmaps/learning"
          target="_blank"
          rel="noopener noreferrer"
        >
          Learning dashboard (new tab)
        </Link>
        <Link
          className="inline-flex min-h-11 items-center"
          href="/roadmaps"
          target="_blank"
          rel="noopener noreferrer"
        >
          All roadmaps (new tab)
        </Link>
        <Link
          className="inline-flex min-h-11 items-center"
          href="/roadmaps/data"
          target="_blank"
          rel="noopener noreferrer"
        >
          Learning data controls (new tab)
        </Link>
        {editor ? (
          <Link
            className="inline-flex min-h-11 items-center"
            href="/roadmaps/notes"
            target="_blank"
            rel="noopener noreferrer"
          >
            Notes library (new tab)
          </Link>
        ) : null}
      </nav>
      {editor ? (
        <>
          <header className="panel p-6 sm:p-9">
            <p className="metric" style={{ color: editor.accent }}>
              {editor.roadmapTitle} · Stage {editor.stageIndex + 1} · Personal notes
            </p>
            <h1 className="mt-3 text-3xl font-semibold [overflow-wrap:anywhere]">
              {editor.topicTitle}: note editor
            </h1>
            <p className="mt-4 max-w-3xl leading-8 text-[#a6b7cc]">
              This editor is available independently of authored teaching or grading. Typing attempts to save
              the browser copy using the existing conflict checks. A profile copy requires its own explicit
              review and save. The library&apos;s recovery draft is not transferred here automatically;
              download or manually copy the intended text first.
            </p>
            <a
              className="btn mt-4 inline-flex min-h-11 items-center"
              href={editor.href}
              target="_blank"
              rel="noopener noreferrer"
            >
              Open lesson context in a new tab
            </a>
          </header>
          <LessonNotes key={editor.key} lessonId={editor.key} accent={editor.accent} />
        </>
      ) : (
        <>
          <header className="panel p-6 sm:p-9">
            <p className="metric text-[#8dc8ff]">Find · Compare · Recover your own words</p>
            <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-5xl">Personal Notes Library</h1>
            <p className="mt-4 max-w-3xl leading-8 text-[#a6b7cc]">
              Search lesson notes across subjects and stages. Browser notes and durable local-profile notes
              remain separate. Review exact copies, prepare a visit-only recovery draft, and download readable
              text or recovery JSON before deciding what to save in a protected note editor.
            </p>
            <p className="mt-3 max-w-3xl text-sm leading-7 text-[#91a4bb]">
              This library does not save, upload, merge, replace or delete note text. Searches and downloads
              do not record mastery, grades or study time. Recovery JSON contains notes only and is not
              applied as learning history.
            </p>
          </header>
          {params.edit !== undefined ? (
            <p role="alert" className="panel p-5 leading-7 text-[#edc49c]">
              That note-editor identity is not a single canonical subject and topic. No editor was opened.
              Existing and archived notes remain searchable and recoverable below.
            </p>
          ) : null}
          <NotesLibrary initialFilters={parseNoteFilters(params)} />
        </>
      )}
    </div>
  );
}
