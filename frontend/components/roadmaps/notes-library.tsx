"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { readDeviceLessonNotes } from "@/lib/data-portability";
import { profileLessonNotes } from "@/lib/profile-lesson-notes";
import { buildRoadmapSearchIndex } from "@/lib/roadmap-search";
import { useCurriculumIndex } from "@/lib/use-curriculum-index";
import { learningRoadmaps } from "@/lib/roadmaps";
import {
  DEFAULT_NOTE_FILTERS,
  downloadNoteRecovery,
  filterNoteRows,
  noteComparison,
  noteCopyText,
  noteEditorHref,
  noteLibraryRows,
  reviewFreshness,
  reviewNote,
  type NoteCopy,
  type NoteFilters,
  type NoteLibraryRow,
  type NoteReview,
  type NoteSources,
} from "@/lib/notes-library";

const index = buildRoadmapSearchIndex(),
  pageSize = 20;
type Workspace = { review: NoteReview; draft: string; message: string; failed: boolean };
const comparisonText = {
  matching: "The two texts in this reviewed snapshot match.",
  different: "The reviewed copies differ, or only one saved copy was found at that review.",
  unknown: "This review includes an unconfirmed source.",
  absent: "Neither copy was found in the reads attached to this review.",
};
const control = "input mt-2 min-h-11 w-full min-w-0 text-base";
function CopyText({ copy, name }: { copy: NoteCopy; name: string }) {
  const text = noteCopyText(copy);
  return (
    <div className="min-w-0 space-y-2">
      <p className="text-sm leading-7 text-[#b4c5db]">
        {copy.state === "present"
          ? `Saved copy at this review${copy.revision !== undefined ? ` · revision ${copy.revision}` : ""}.`
          : copy.state === "absent"
            ? "No saved copy was found in this successful read."
            : text === undefined
              ? "Saved state is unknown; this is not proof that no note exists."
              : "Current saved state is unknown. The previous successfully read text is retained below."}
      </p>
      {text !== undefined ? (
        <pre
          aria-label={name}
          tabIndex={0}
          className="max-h-72 min-w-0 overflow-y-auto whitespace-pre-wrap rounded-lg bg-[#101927] p-4 text-sm leading-7 [overflow-wrap:anywhere]"
        >
          {text || "(Empty saved copy)"}
        </pre>
      ) : null}
    </div>
  );
}

export function NotesLibrary({ initialFilters = DEFAULT_NOTE_FILTERS }: { initialFilters?: NoteFilters }) {
  const id = useId(),
    availability = useCurriculumIndex();
  const [sources, setSources] = useState<NoteSources>({
    browser: { phase: "loading", value: null, error: null },
    profile: { phase: "loading", value: null, error: null },
  });
  const [filters, setFilters] = useState(initialFilters),
    [page, setPage] = useState(0);
  const [workspaces, setWorkspaces] = useState<Map<string, Workspace>>(() => new Map());
  const [selected, setSelected] = useState<string | null>(null);
  const mounted = useRef(false),
    generation = useRef(0),
    reviewHeading = useRef<HTMLHeadingElement>(null);
  const invalidateProfileRead = useCallback(() => {
    generation.current += 1;
  }, []);
  const loadBrowser = useCallback(() => {
    let read;
    try {
      read = readDeviceLessonNotes(window.localStorage);
    } catch {
      read = readDeviceLessonNotes(null);
    }
    if (!mounted.current) return;
    setSources((old) => ({
      ...old,
      browser:
        read.status === "included"
          ? { phase: "ready", value: read, error: null }
          : {
              ...old.browser,
              phase: "error",
              error:
                "Browser notes could not be read. Their current saved state is unknown; previous reads and recovery drafts are preserved.",
            },
    }));
  }, []);
  const loadProfile = useCallback(async () => {
    const request = ++generation.current;
    setSources((old) => ({ ...old, profile: { ...old.profile, phase: "loading", error: null } }));
    try {
      const value = await profileLessonNotes.list();
      if (mounted.current && generation.current === request)
        setSources((old) => ({
          ...old,
          profile:
            value.profile_state === "uninitialized"
              ? { ...old.profile, phase: "uninitialized", error: null }
              : { phase: "ready", value, error: null },
        }));
    } catch (cause) {
      if (mounted.current && generation.current === request)
        setSources((old) => ({
          ...old,
          profile: {
            ...old.profile,
            phase: "error",
            error:
              cause instanceof Error
                ? cause.message
                : "Profile notes are unavailable; their current saved state is unknown.",
          },
        }));
    }
  }, []);
  useEffect(() => {
    let active = true;
    mounted.current = true;
    queueMicrotask(() => {
      if (active) {
        loadBrowser();
        void loadProfile();
      }
    });
    function changed(event: StorageEvent) {
      if (event.key === null || event.key?.startsWith("brainhub:lesson-notes:v1:")) loadBrowser();
    }
    window.addEventListener("storage", changed);
    return () => {
      active = false;
      mounted.current = false;
      invalidateProfileRead();
      window.removeEventListener("storage", changed);
    };
  }, [loadBrowser, loadProfile, invalidateProfileRead]);
  useEffect(() => {
    if (selected) reviewHeading.current?.focus();
  }, [selected]);
  const rows = useMemo(() => noteLibraryRows(sources, index), [sources]);
  const matching = useMemo(() => filterNoteRows(rows, filters, sources), [rows, filters, sources]);
  const lastPage = Math.max(0, Math.ceil(matching.length / pageSize) - 1),
    currentPage = Math.min(page, lastPage);
  const shown = matching.slice(currentPage * pageSize, (currentPage + 1) * pageSize);
  const workspace = selected ? workspaces.get(selected) : undefined;
  const selectedTopic = selected ? index.find((topic) => topic.key === selected) : undefined;
  const freshness = workspace ? reviewFreshness(workspace.review, sources) : null;
  const subjects = [
    ...new Set([
      ...learningRoadmaps.map((roadmap) => roadmap.slug),
      ...rows.map((row) => row.roadmapSlug),
      ...(filters.subject !== "all" ? [filters.subject] : []),
    ]),
  ].sort();
  function filter(patch: Partial<NoteFilters>) {
    setFilters((old) => ({ ...old, ...patch }));
    setPage(0);
  }
  function open(row: NoteLibraryRow) {
    setWorkspaces((old) => {
      if (old.has(row.key)) return old;
      const review = reviewNote(row.key, sources);
      return new Map(old).set(row.key, {
        review,
        draft: noteCopyText(review.browser) ?? noteCopyText(review.profile) ?? "",
        message: "",
        failed: false,
      });
    });
    setSelected(row.key);
  }
  function updateWorkspace(patch: Partial<Workspace>) {
    if (!selected) return;
    setWorkspaces((old) => {
      const current = old.get(selected);
      return current ? new Map(old).set(selected, { ...current, ...patch }) : old;
    });
  }
  function download(format: "txt" | "json") {
    if (!workspace) return;
    try {
      downloadNoteRecovery(workspace.review, workspace.draft, format);
      updateWorkspace({
        message: `${format.toUpperCase()} recovery download prepared for this draft. Confirm the file in your browser. Browser and profile notes were not saved or replaced.`,
        failed: false,
      });
    } catch (cause) {
      updateWorkspace({
        message: `Download could not be prepared. Your draft remains here; select and copy it before leaving. ${cause instanceof Error ? cause.message : "Retry the intended download when ready."}`,
        failed: true,
      });
    }
  }
  const allKnown = sources.browser.phase === "ready" && sources.profile.phase === "ready";
  return (
    <div className="min-w-0 space-y-6">
      <section className="panel space-y-4 p-5 sm:p-7" aria-labelledby={`${id}-sources`}>
        <h2 id={`${id}-sources`} className="text-xl font-semibold">
          Two separate note sources
        </h2>
        <p className="text-sm leading-7 text-[#a6b7cc]">
          Browser notes belong to this browser and site origin, and are not attributed to the current profile.
          Profile notes belong to the durable local profile returned by this BrainHub installation. Matching
          text does not establish when either copy was saved.
        </p>
        <div className="grid gap-4 md:grid-cols-2">
          <section
            aria-labelledby={`${id}-browser-source`}
            className="min-w-0 rounded-xl border border-[#35435a] p-4"
          >
            <h3 id={`${id}-browser-source`} className="font-semibold">
              Browser source
            </h3>
            <p role="status" aria-atomic="true" className="mt-2 text-sm leading-7 text-[#b6c9e0]">
              {sources.browser.phase === "loading"
                ? "Browser notes have not been read yet."
                : sources.browser.phase === "error"
                  ? "Browser source unavailable · saved state unknown."
                  : `${sources.browser.value?.lesson_notes.length ?? 0} browser note copies found in the last successful read.`}
            </p>
            {sources.browser.error ? (
              <p role="alert" className="mt-2 text-sm leading-7 text-[#edc49c]">
                {sources.browser.error}
              </p>
            ) : null}
            <button type="button" className="btn mt-3 min-h-11" onClick={loadBrowser}>
              Refresh browser notes
            </button>
          </section>
          <section
            aria-labelledby={`${id}-profile-source`}
            className="min-w-0 rounded-xl border border-[#35435a] p-4"
          >
            <h3 id={`${id}-profile-source`} className="font-semibold">
              Profile source
            </h3>
            <p role="status" aria-atomic="true" className="mt-2 text-sm leading-7 text-[#b6c9e0]">
              {sources.profile.phase === "loading"
                ? "Checking the profile note list; current saved state is unconfirmed."
                : sources.profile.phase === "uninitialized"
                  ? "No established local profile was found. Saved profile-note state is unknown; viewing this library did not create a profile."
                  : sources.profile.phase === "error"
                    ? "Profile source unavailable · saved state unknown."
                    : `${sources.profile.value?.items.length ?? 0} profile note copies found in the last successful read.`}
            </p>
            {sources.profile.value ? (
              <p className="mt-2 text-sm leading-7 text-[#a6b7cc]">
                Last read profile: <strong>{sources.profile.value.profile.name}</strong>. Profile identity
                date:{" "}
                <span className="[overflow-wrap:anywhere]">{sources.profile.value.profile.created_at}</span>.
              </p>
            ) : null}
            {sources.profile.error ? (
              <p role="alert" className="mt-2 text-sm leading-7 text-[#edc49c]">
                {sources.profile.error}
              </p>
            ) : null}
            <button
              type="button"
              className="btn mt-3 min-h-11"
              disabled={sources.profile.phase === "loading"}
              onClick={() => void loadProfile()}
            >
              Refresh profile notes
            </button>
          </section>
        </div>
        <p className="text-xs leading-6 text-[#91a4bb]">
          Reads are snapshots, not live synchronization. Refresh to check later changes. Refreshing never
          replaces an open review or its draft. No note text is uploaded, merged, deleted or copied
          automatically.
        </p>
      </section>
      <section className="panel space-y-4 p-5 sm:p-7" aria-labelledby={`${id}-filters`}>
        <h2 id={`${id}-filters`} className="text-xl font-semibold">
          Find your notes
        </h2>
        <label className="block text-sm leading-7" htmlFor={`${id}-search`}>
          Search note text, topic or subject
          <input
            id={`${id}-search`}
            type="search"
            className={control}
            maxLength={200}
            value={filters.q}
            onChange={(event) => filter({ q: event.target.value })}
          />
        </label>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className="block min-w-0 text-sm leading-7" htmlFor={`${id}-subject`}>
            Subject
            <select
              id={`${id}-subject`}
              className={control}
              value={filters.subject}
              onChange={(event) => filter({ subject: event.target.value })}
            >
              <option value="all">All subjects</option>
              {subjects.map((slug) => (
                <option key={slug} value={slug}>
                  {learningRoadmaps.find((roadmap) => roadmap.slug === slug)?.title ??
                    `${slug} (outside catalog)`}
                </option>
              ))}
            </select>
          </label>
          <label className="block min-w-0 text-sm leading-7" htmlFor={`${id}-stage`}>
            Stage
            <select
              id={`${id}-stage`}
              className={control}
              value={filters.stage}
              onChange={(event) => filter({ stage: event.target.value })}
            >
              <option value="all">All stages</option>
              {Array.from({ length: 10 }, (_, i) => (
                <option key={i} value={i + 1}>
                  Stage {i + 1}
                </option>
              ))}
              <option value="archived">Outside current catalog</option>
            </select>
          </label>
          <label className="block min-w-0 text-sm leading-7" htmlFor={`${id}-source-filter`}>
            Note source
            <select
              id={`${id}-source-filter`}
              className={control}
              value={filters.source}
              onChange={(event) => filter({ source: event.target.value as NoteFilters["source"] })}
            >
              <option value="all">Either source</option>
              <option value="browser">Has browser copy</option>
              <option value="profile">Has profile copy</option>
              <option value="both">Has both copies</option>
            </select>
          </label>
          <label className="block min-w-0 text-sm leading-7" htmlFor={`${id}-comparison-filter`}>
            Read comparison
            <select
              id={`${id}-comparison-filter`}
              className={control}
              value={filters.comparison}
              onChange={(event) => filter({ comparison: event.target.value as NoteFilters["comparison"] })}
            >
              <option value="all">All comparisons</option>
              <option value="matching">Texts match</option>
              <option value="different">Texts differ / one copy</option>
              <option value="unknown">Unconfirmed sources</option>
            </select>
          </label>
        </div>
        <button
          type="button"
          className="btn min-h-11"
          onClick={() => {
            setFilters(DEFAULT_NOTE_FILTERS);
            setPage(0);
          }}
        >
          Clear note filters
        </button>
        <p className="text-xs leading-6 text-[#91a4bb]">
          Filters search loaded and retained last-read copies only. Unavailable sources can contain other
          notes. Reviews and recovery drafts remain open even when their note is filtered out.
        </p>
      </section>
      {workspace && selected ? (
        <section className="panel min-w-0 space-y-5 p-5 sm:p-7" aria-labelledby={`${id}-review-heading`}>
          <h2
            ref={reviewHeading}
            tabIndex={-1}
            id={`${id}-review-heading`}
            className="text-2xl font-semibold [overflow-wrap:anywhere]"
          >
            Review: {selectedTopic?.topicTitle ?? selected}
          </h2>
          <p className="text-sm leading-7 text-[#a6b7cc]">
            Pinned identity: <code className="[overflow-wrap:anywhere]">{selected}</code>. This review and its
            draft stay separate from search results and source refreshes.
          </p>
          {selectedTopic ? (
            <p className="text-sm leading-7 text-[#a6b7cc]">
              {selectedTopic.roadmapTitle} · Stage {selectedTopic.stageIndex + 1} · {selectedTopic.stageTitle}
              .
            </p>
          ) : (
            <p className="text-sm leading-7 text-[#edc49c]">
              This identity is outside the current topic catalog. Its exact text remains recoverable; no
              lesson or save destination is inferred.
            </p>
          )}
          <p role="status" aria-atomic="true" className="rounded-lg bg-[#182334] p-3 text-sm leading-7">
            {comparisonText[noteComparison(workspace.review)]} Browser snapshot:{" "}
            {freshness?.browser === "same"
              ? "unchanged in latest read"
              : freshness?.browser === "changed"
                ? "changed since this review"
                : "current state unknown"}
            . Profile snapshot:{" "}
            {freshness?.profile === "same"
              ? "same owner, revision and text in latest read"
              : freshness?.profile === "changed"
                ? "owner, revision, presence or text changed since this review"
                : "current state unknown"}
            . Your recovery draft has not been replaced.
          </p>
          {workspace.review.owner ? (
            <p className="text-xs leading-6 text-[#91a4bb]">
              Profile identity attached to this review: {workspace.review.owner.name}, created{" "}
              {workspace.review.owner.created_at}. An unavailable source can leave this as a previous read.
            </p>
          ) : null}
          <div className="grid min-w-0 gap-5 lg:grid-cols-2">
            <section className="min-w-0 space-y-2" aria-labelledby={`${id}-review-browser`}>
              <h3 id={`${id}-review-browser`} className="font-semibold">
                Reviewed browser copy
              </h3>
              <CopyText copy={workspace.review.browser} name="Reviewed browser note text" />
            </section>
            <section className="min-w-0 space-y-2" aria-labelledby={`${id}-review-profile`}>
              <h3 id={`${id}-review-profile`} className="font-semibold">
                Reviewed profile copy
              </h3>
              <CopyText copy={workspace.review.profile} name="Reviewed profile note text" />
            </section>
          </div>
          <button
            type="button"
            className="btn min-h-11"
            onClick={() =>
              updateWorkspace({ review: reviewNote(selected, sources), message: "", failed: false })
            }
          >
            Review latest loaded copies; keep my draft
          </button>
          <label className="block text-sm leading-7" htmlFor={`${id}-draft`}>
            Visit-only recovery draft
            <textarea
              id={`${id}-draft`}
              className="input mt-2 min-h-48 w-full min-w-0 resize-y leading-7 [overflow-wrap:anywhere]"
              value={workspace.draft}
              onChange={(event) => updateWorkspace({ draft: event.target.value, message: "", failed: false })}
              aria-describedby={`${id}-draft-help`}
            />
          </label>
          <p id={`${id}-draft-help`} className="text-sm leading-7 text-[#b6c9e0]">
            This draft is not saved to browser notes or the profile. Download or manually copy it before
            leaving this visit. Editing can change line endings as handled by your browser; unchanged source
            snapshots are preserved in recovery JSON. No grades, mastery or study time are imported.
          </p>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              className="btn min-h-11"
              disabled={noteCopyText(workspace.review.browser) === undefined}
              onClick={() =>
                updateWorkspace({
                  draft: noteCopyText(workspace.review.browser)!,
                  message: "",
                  failed: false,
                })
              }
            >
              Replace recovery draft with reviewed browser text
            </button>
            <button
              type="button"
              className="btn min-h-11"
              disabled={noteCopyText(workspace.review.profile) === undefined}
              onClick={() =>
                updateWorkspace({
                  draft: noteCopyText(workspace.review.profile)!,
                  message: "",
                  failed: false,
                })
              }
            >
              Replace recovery draft with reviewed profile text
            </button>
            <button type="button" className="btn min-h-11" onClick={() => download("txt")}>
              Download draft TXT
            </button>
            <button type="button" className="btn min-h-11" onClick={() => download("json")}>
              Download recovery JSON
            </button>
          </div>
          {workspace.message ? (
            <p role={workspace.failed ? "alert" : "status"} className="text-sm leading-7 text-[#c4d6ec]">
              {workspace.message}
            </p>
          ) : null}
          {selectedTopic ? (
            <div className="space-y-2">
              <a
                href={noteEditorHref(selectedTopic)}
                target="_blank"
                rel="noopener noreferrer"
                className="btn inline-flex min-h-11 items-center"
              >
                Open protected note editor in a new tab
              </a>
              <p className="text-xs leading-6 text-[#91a4bb]">
                The editor loads its own saved browser text. Your recovery draft is not transferred
                automatically. Review, copy or save there using the existing owner/revision and
                browser-conflict controls. Keep this tab open while comparing.
              </p>
            </div>
          ) : null}
          <button type="button" className="btn min-h-11" onClick={() => setSelected(null)}>
            Close review; keep draft in this visit
          </button>
        </section>
      ) : null}
      <section className="space-y-4" aria-labelledby={`${id}-results`}>
        <h2 id={`${id}-results`} className="text-xl font-semibold">
          Loaded note copies
        </h2>
        <p role="status" aria-atomic="true" className="text-sm leading-7 text-[#a6b7cc]">
          Showing {shown.length} of {matching.length} matching note identities ({rows.length} loaded).{" "}
          {allKnown
            ? "Both sources were read successfully."
            : "Some source states are unconfirmed; this list may be incomplete."}
        </p>
        {availability.error ? (
          <p className="text-sm leading-7 text-[#edc49c]">
            Teaching availability is unconfirmed. Notes remain available.{" "}
            <button
              type="button"
              className="min-h-11 underline underline-offset-4"
              onClick={availability.refresh}
            >
              Retry teaching availability
            </button>
          </p>
        ) : null}
        {shown.length ? (
          <div className="grid min-w-0 gap-4 md:grid-cols-2">
            {shown.map((row) => (
              <article
                key={row.key}
                aria-label={`${row.topic?.topicTitle ?? row.topicSlug} — ${row.topic?.roadmapTitle ?? row.roadmapSlug}`}
                className="panel min-w-0 p-5"
              >
                <h3 className="text-lg font-semibold [overflow-wrap:anywhere]">
                  {row.topic?.topicTitle ?? row.topicSlug}
                </h3>
                <p className="mt-2 text-sm leading-7 text-[#a6b7cc]">
                  {row.topic
                    ? `${row.topic.roadmapTitle} · Stage ${row.topic.stageIndex + 1} · ${row.topic.stageTitle}`
                    : `${row.roadmapSlug} · outside current catalog`}
                </p>
                <p className="mt-2 text-xs leading-6 text-[#91a4bb] [overflow-wrap:anywhere]">{row.key}</p>
                <p className="mt-2 text-sm leading-7 text-[#b6c9e0]">
                  {row.browser
                    ? `Browser copy${sources.browser.phase === "ready" ? " in last read" : " retained; current state unknown"}`
                    : sources.browser.phase === "ready"
                      ? "No browser copy in last read"
                      : "Browser state unknown"}
                  .{" "}
                  {row.profile
                    ? `Profile revision ${row.profile.revision}${sources.profile.phase === "ready" ? " in last read" : " retained; current state unknown"}`
                    : sources.profile.phase === "ready"
                      ? "No profile copy in last read"
                      : "Profile state unknown"}
                  .
                </p>
                {row.topic ? (
                  <p className="mt-2 text-xs leading-6 text-[#91a4bb]">
                    Teaching:{" "}
                    {availability.authoredKeys === null
                      ? "unconfirmed"
                      : availability.authoredKeys.has(row.key)
                        ? "authored lesson"
                        : "curriculum outline"}
                    .
                  </p>
                ) : null}
                <p className="mt-3 whitespace-pre-wrap text-sm leading-7 text-[#b6c9e0] [overflow-wrap:anywhere]">
                  {Array.from(row.browser?.text ?? row.profile?.text ?? "")
                    .slice(0, 140)
                    .join("") || "(Empty saved note)"}
                </p>
                <button type="button" className="btn mt-4 min-h-11" onClick={() => open(row)}>
                  {workspaces.has(row.key) ? "Reopen note review" : "Review copies and recover text"}
                </button>
              </article>
            ))}
          </div>
        ) : (
          <p className="panel p-5 leading-7 text-[#a6b7cc]">
            {rows.length === 0 && allKnown
              ? "No saved note copies were found in either successful read. Open a canonical note editor from a lesson to start writing."
              : "No notes match these filters among the loaded copies. Unavailable sources may contain additional notes."}
          </p>
        )}
        <nav aria-label="Note results pages" className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            className="btn min-h-11"
            disabled={currentPage === 0}
            onClick={() => setPage(currentPage - 1)}
          >
            Previous notes page
          </button>
          <span className="text-sm text-[#a6b7cc]">
            Page {currentPage + 1} of {lastPage + 1}
          </span>
          <button
            type="button"
            className="btn min-h-11"
            disabled={currentPage === lastPage}
            onClick={() => setPage(currentPage + 1)}
          >
            Next notes page
          </button>
        </nav>
      </section>
      <p className="text-sm leading-7 text-[#a6b7cc]">
        For a complete owned learning archive, use{" "}
        <Link
          className="underline underline-offset-4"
          href="/roadmaps/data"
          target="_blank"
          rel="noopener noreferrer"
        >
          learning data controls in a new tab
        </Link>
        . Recovery JSON here contains only the reviewed note snapshots and visit-only draft; it is not an
        automatic import file.
      </p>
    </div>
  );
}
