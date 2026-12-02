"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { api } from "@/lib/api";
import type { BookmarkExport } from "@/lib/portability";
import {
  MAX_IMPORT_BYTES,
  parseBookmarkImport,
  planBookmarkImport,
  readDeviceLessonNotes,
  type BookmarkImportPreview,
  type ImportTopic,
} from "@/lib/data-portability";
import { BookmarkButton } from "@/components/roadmaps/bookmark-button";
import { useBookmarks } from "@/components/roadmaps/bookmark-provider";

type Phase = "idle" | "previewing" | "reviewing" | "checking" | "applying";
type Workspace = {
  id: number;
  sourceVersion: number;
  preview: BookmarkImportPreview;
  selected: Set<string>;
  fresh: boolean;
  review: { snapshot: string; newCount: number; alreadySavedCount: number } | null;
};
type Outcome = "waiting" | "saved" | "already-saved" | "needs-review" | "not-applied";
type Batch = { id: number; topics: ImportTopic[]; outcomes: Record<string, Outcome>; complete: boolean };
type ExportKind = "json" | "csv" | "bookmarks";
const failureText = (error: unknown) =>
  error instanceof Error ? error.message : "The request failed. Please retry.";
const statusText = {
  ready: "Ready to add",
  "already-saved": "Already bookmarked",
  pending: "Resolve the pending change first",
  retired: "Retired topic; cannot import",
  unavailable: "Saved state is unknown",
};

function download(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob),
    anchor = document.createElement("a");
  try {
    anchor.href = url;
    anchor.download = filename;
    anchor.hidden = true;
    document.body.appendChild(anchor);
    anchor.click();
  } finally {
    anchor.remove();
    URL.revokeObjectURL(url);
  }
}
function readFile(file: File): Promise<string> {
  if (typeof file.text === "function") return file.text();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      typeof reader.result === "string"
        ? resolve(reader.result)
        : reject(new Error("The file could not be read as text."));
    reader.onerror = () =>
      reject(new Error("The file could not be read. Your previous input has been kept."));
    reader.readAsText(file);
  });
}

export function DataControls() {
  const bookmarks = useBookmarks(),
    uid = useId();
  const [raw, setRaw] = useState(""),
    [sourceVersion, setSourceVersion] = useState(0),
    [fileName, setFileName] = useState<string | null>(null),
    [fileLoading, setFileLoading] = useState(false);
  const [sourceError, setSourceError] = useState<string | null>(null),
    [importError, setImportError] = useState<string | null>(null),
    [message, setMessage] = useState("");
  const [workspace, setWorkspace] = useState<Workspace | null>(null),
    [phase, setPhase] = useState<Phase>("idle"),
    [batch, setBatch] = useState<Batch | null>(null);
  const [exportStates, setExportStates] = useState<
    Record<ExportKind, { busy: boolean; error: string | null; complete: boolean; warning?: string | null }>
  >({
    json: { busy: false, error: null, complete: false },
    csv: { busy: false, error: null, complete: false },
    bookmarks: { busy: false, error: null, complete: false },
  });
  const mounted = useRef(true),
    inputVersion = useRef(0),
    previewId = useRef(0),
    fileReadId = useRef(0),
    operation = useRef<Phase>("idle"),
    exportsPending = useRef(new Set<ExportKind>());
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      fileReadId.current += 1;
    };
  }, []);
  const begin = (next: Phase) => {
    if (operation.current !== "idle") return false;
    operation.current = next;
    setPhase(next);
    return true;
  };
  const finish = () => {
    operation.current = "idle";
    if (mounted.current) setPhase("idle");
  };
  const inputLocked = phase === "checking" || phase === "applying";
  const inputChanged = workspace !== null && workspace.sourceVersion !== sourceVersion;
  const plan = useMemo(
    () =>
      workspace
        ? planBookmarkImport(workspace.preview, {
            bookmarks: bookmarks?.rows ?? new Map(),
            ready: Boolean(bookmarks?.ready && workspace.fresh),
            pendingKeys: new Set(bookmarks?.pending.keys() ?? []),
            selectedKeys: workspace.selected,
          })
        : null,
    [workspace, bookmarks?.rows, bookmarks?.ready, bookmarks?.pending],
  );
  const reviewChanged = Boolean(workspace?.review && plan && workspace.review.snapshot !== plan.snapshot);
  const canReview = Boolean(
    workspace &&
    plan &&
    plan.selectedCount &&
    !plan.blockedCount &&
    workspace.fresh &&
    bookmarks?.ready &&
    !bookmarks.loading &&
    !inputChanged &&
    !sourceError &&
    phase === "idle",
  );
  const canApply = Boolean(canReview && workspace?.review && !reviewChanged && plan && plan.newCount > 0);

  async function exportData(kind: ExportKind) {
    if (exportsPending.current.has(kind)) return;
    exportsPending.current.add(kind);
    setExportStates((current) => ({ ...current, [kind]: { busy: true, error: null, complete: false } }));
    let warning: string | null = null;
    try {
      if (kind === "json") {
        const data = await api.exportLearningData();
        if (
          !data ||
          data.format !== "brainhub-learning-data" ||
          data.version !== 1 ||
          !data.data ||
          !Array.isArray(data.data.bookmarks)
        )
          throw new Error("The learning export response is invalid. No download was created.");
        if (!mounted.current) return;
        const device_data = (() => {
          try {
            return readDeviceLessonNotes(window.localStorage);
          } catch {
            return readDeviceLessonNotes(null);
          }
        })();
        if (device_data.status === "unavailable")
          warning =
            "Device lesson notes could not be read. The download contains server records, but device notes are marked unavailable.";
        download(
          "brainhub-learning-data.json",
          new Blob([JSON.stringify({ ...data, device_data }, null, 2)], {
            type: "application/json;charset=utf-8",
          }),
        );
      } else if (kind === "csv") {
        const csv = await api.exportAnswerCsv();
        if (typeof csv !== "string")
          throw new Error("The answer export response is invalid. No download was created.");
        if (!mounted.current) return;
        download("brainhub-graded-answers.csv", new Blob([csv], { type: "text/csv;charset=utf-8" }));
      } else {
        if (!bookmarks) throw new Error("Load bookmarks in this view before exporting them.");
        const snapshot = await bookmarks.refresh();
        if (!snapshot.ok)
          throw new Error("Fresh bookmarks could not be loaded. No download was created; retry the export.");
        if (!mounted.current) return;
        const data: BookmarkExport = {
          format: "brainhub-bookmarks",
          version: 1,
          exported_at: new Date().toISOString(),
          bookmarks: [...snapshot.rows.values()],
        };
        download(
          "brainhub-bookmarks.json",
          new Blob([JSON.stringify(data, null, 2)], { type: "application/json;charset=utf-8" }),
        );
      }
      if (mounted.current)
        setExportStates((current) => ({
          ...current,
          [kind]: { busy: false, error: null, complete: true, warning },
        }));
    } catch (error) {
      if (mounted.current)
        setExportStates((current) => ({
          ...current,
          [kind]: { busy: false, error: failureText(error), complete: false },
        }));
    } finally {
      exportsPending.current.delete(kind);
    }
  }
  function changeRaw(value: string) {
    if (operation.current === "checking" || operation.current === "applying") return;
    inputVersion.current += 1;
    setSourceVersion(inputVersion.current);
    fileReadId.current += 1;
    setFileLoading(false);
    setFileName(null);
    setImportError(null);
    setMessage("");
    if (new TextEncoder().encode(value).byteLength > MAX_IMPORT_BYTES) {
      setSourceError(
        "Input exceeds 2 MiB. Your previous text has been kept; use a smaller bookmarks-only export.",
      );
      return;
    }
    setRaw(value);
    setSourceError(null);
  }
  async function chooseFile(file: File | undefined) {
    if (!file || operation.current === "checking" || operation.current === "applying") return;
    const read = ++fileReadId.current;
    inputVersion.current += 1;
    setSourceVersion(inputVersion.current);
    setImportError(null);
    setMessage("");
    setSourceError(null);
    setFileName(file.name);
    if (file.size > MAX_IMPORT_BYTES) {
      setFileLoading(false);
      setSourceError(
        "The file exceeds 2 MiB. Your previous text has been kept; use a bookmarks-only export.",
      );
      return;
    }
    setFileLoading(true);
    try {
      const text = await readFile(file);
      if (!mounted.current || read !== fileReadId.current) return;
      if (new TextEncoder().encode(text).byteLength > MAX_IMPORT_BYTES)
        throw new Error("The decoded file exceeds 2 MiB. Your previous text has been kept.");
      setRaw(text);
    } catch (error) {
      if (mounted.current && read === fileReadId.current) setSourceError(failureText(error));
    } finally {
      if (mounted.current && read === fileReadId.current) setFileLoading(false);
    }
  }
  async function previewImport() {
    if (sourceError || fileLoading || !begin("previewing")) return;
    setImportError(null);
    setMessage("");
    try {
      const preview = parseBookmarkImport(raw),
        id = ++previewId.current,
        version = inputVersion.current;
      const next: Workspace = {
        id,
        sourceVersion: version,
        preview,
        selected: new Set(),
        fresh: false,
        review: null,
      };
      setWorkspace(next);
      if (!bookmarks) {
        setImportError("Bookmarks are unavailable in this view. The preview has not changed any saved data.");
        return;
      }
      const snapshot = await bookmarks.refresh();
      if (!mounted.current || previewId.current !== id || inputVersion.current !== version) return;
      setWorkspace((current) => (current?.id === id ? { ...current, fresh: snapshot.ok } : current));
      if (!snapshot.ok)
        setImportError(
          "Saved topics could not be refreshed. Retry the import preview before selecting changes.",
        );
    } catch (error) {
      if (mounted.current) setImportError(failureText(error));
    } finally {
      finish();
    }
  }
  async function refreshPreview() {
    if (!workspace || !bookmarks || inputChanged || !begin("previewing")) return;
    const id = workspace.id,
      version = inputVersion.current;
    setImportError(null);
    setMessage("");
    try {
      const snapshot = await bookmarks.refresh();
      if (!mounted.current || previewId.current !== id || inputVersion.current !== version) return;
      setWorkspace((current) =>
        current?.id === id ? { ...current, fresh: snapshot.ok, review: null } : current,
      );
      if (!snapshot.ok) setImportError("Saved topics could not be refreshed. No bookmarks were applied.");
    } finally {
      finish();
    }
  }
  async function reviewSelection() {
    if (!canReview || !workspace || !bookmarks || !begin("reviewing")) return;
    const captured = workspace,
      version = inputVersion.current;
    setImportError(null);
    setMessage("");
    try {
      const snapshot = await bookmarks.refresh();
      if (!mounted.current || previewId.current !== captured.id || inputVersion.current !== version) return;
      if (!snapshot.ok) {
        setImportError("Saved topics could not be refreshed. Review again after the connection is restored.");
        setWorkspace((current) =>
          current?.id === captured.id ? { ...current, fresh: false, review: null } : current,
        );
        return;
      }
      const fresh = planBookmarkImport(captured.preview, {
        bookmarks: snapshot.rows,
        ready: true,
        pendingKeys: new Set(snapshot.pending.keys()),
        selectedKeys: captured.selected,
      });
      if (fresh.blockedCount) {
        setMessage(
          "Resolve the pending or retired selections, then review again. No bookmarks were applied.",
        );
        setWorkspace((current) =>
          current?.id === captured.id ? { ...current, fresh: true, review: null } : current,
        );
        return;
      }
      setWorkspace((current) =>
        current?.id === captured.id
          ? {
              ...current,
              fresh: true,
              review: {
                snapshot: fresh.snapshot,
                newCount: fresh.newCount,
                alreadySavedCount: fresh.alreadySavedCount,
              },
            }
          : current,
      );
      setMessage(
        `Selection reviewed: ${fresh.newCount} new bookmark(s), ${fresh.alreadySavedCount} already bookmarked. Apply reviewed bookmarks to confirm the additions.`,
      );
    } finally {
      finish();
    }
  }
  async function applyReviewed() {
    if (!canApply || !workspace?.review || !bookmarks || !begin("checking")) return;
    const captured = workspace,
      review = workspace.review,
      version = inputVersion.current;
    setImportError(null);
    setMessage("");
    try {
      const snapshot = await bookmarks.refresh();
      if (!mounted.current || previewId.current !== captured.id || inputVersion.current !== version) return;
      if (!snapshot.ok) {
        setImportError(
          "Saved topics could not be checked. No bookmarks were applied. Refresh and review again.",
        );
        setWorkspace((current) =>
          current?.id === captured.id ? { ...current, fresh: false, review: null } : current,
        );
        return;
      }
      const fresh = planBookmarkImport(captured.preview, {
        bookmarks: snapshot.rows,
        ready: true,
        pendingKeys: new Set(snapshot.pending.keys()),
        selectedKeys: captured.selected,
      });
      if (fresh.snapshot !== review.snapshot || fresh.blockedCount) {
        setWorkspace((current) =>
          current?.id === captured.id ? { ...current, fresh: true, review: null } : current,
        );
        setMessage("Your saved topics changed. No bookmarks were applied. Review the selection again.");
        return;
      }
      const selected = fresh.rows.filter((row) => row.selected),
        outcomes: Record<string, Outcome> = Object.fromEntries(
          selected.map((row) => [row.key, row.status === "already-saved" ? "already-saved" : "waiting"]),
        );
      setBatch({ id: captured.id, topics: selected, outcomes: { ...outcomes }, complete: false });
      operation.current = "applying";
      setPhase("applying");
      for (const row of selected) {
        if (!mounted.current) return;
        if (row.status === "already-saved") continue;
        const result = await bookmarks.setBookmark(row.roadmapSlug, row.topicSlug, true);
        if (!mounted.current) return;
        outcomes[row.key] =
          result.status === "saved"
            ? "saved"
            : result.status === "unchanged" && result.row?.bookmarked
              ? "already-saved"
              : result.status === "pending"
                ? "needs-review"
                : "not-applied";
        setBatch((current) =>
          current?.id === captured.id ? { ...current, outcomes: { ...outcomes } } : current,
        );
      }
      const values = Object.values(outcomes),
        saved = values.filter((value) => value === "saved").length,
        existing = values.filter((value) => value === "already-saved").length,
        failed = values.length - saved - existing;
      setBatch((current) => (current?.id === captured.id ? { ...current, complete: true } : current));
      setWorkspace((current) => (current?.id === captured.id ? { ...current, review: null } : current));
      setMessage(
        `Import batch finished: ${saved} saved, ${existing} already bookmarked, ${failed} requiring review.`,
      );
    } catch (error) {
      if (mounted.current) setImportError(failureText(error));
    } finally {
      finish();
    }
  }
  return (
    <div className="space-y-6">
      <section className="panel p-5 sm:p-8" aria-labelledby={`${uid}-exports`}>
        <h2 id={`${uid}-exports`} className="text-2xl font-semibold">
          Download your learning data
        </h2>
        <p className="mt-3 text-sm leading-8 text-[#a8bfd8]">
          The learning JSON includes your owned assessment history, answers, progress, reflections,
          preferences, bookmarks and game records. The CSV contains graded mathematical answer history. A
          compact bookmarks export is useful when your full history is larger than the import limit. The
          learning JSON also includes personal lesson notes saved in this browser when its notes storage is
          readable.
        </p>
        <div className="mt-6 grid gap-4 lg:grid-cols-3">
          {(["json", "csv", "bookmarks"] as const).map((kind) => {
            const state = exportStates[kind],
              label =
                kind === "json"
                  ? "Download learning JSON"
                  : kind === "csv"
                    ? "Download answer CSV"
                    : "Download bookmarks JSON";
            return (
              <div key={kind} className="min-w-0 rounded-xl border border-[#30465f] bg-[#0b1727] p-4">
                <button
                  type="button"
                  className="btn min-h-11"
                  disabled={state.busy || (kind === "bookmarks" && !bookmarks)}
                  onClick={() => {
                    void exportData(kind);
                  }}
                >
                  {state.busy ? `Preparing ${kind === "csv" ? "CSV" : "JSON"}…` : label}
                </button>
                {state.error ? (
                  <p role="alert" className="mt-3 text-xs leading-7 text-[#e4bda1]">
                    {state.error} Use the download button to retry.
                  </p>
                ) : state.complete ? (
                  <p role="status" className="mt-3 text-xs leading-7 text-[#b8dbc9]">
                    {state.warning
                      ? "Server archive prepared; device lesson notes are unavailable."
                      : "Download prepared successfully."}
                  </p>
                ) : (
                  <p className="mt-3 text-xs leading-7 text-[#98b0cb]">
                    {kind === "bookmarks"
                      ? "Refreshes confirmed bookmark states before creating a versioned JSON file."
                      : kind === "csv"
                        ? "A table of graded answers, not an executable notebook or an import format."
                        : "A versioned archive of the records owned by your BrainHub profile."}
                  </p>
                )}
                {state.warning ? (
                  <p role="alert" className="mt-3 text-xs leading-7 text-[#e4bda1]">
                    {state.warning}
                  </p>
                ) : null}
              </div>
            );
          })}
        </div>
      </section>
      <section className="panel p-5 sm:p-8" aria-labelledby={`${uid}-import`}>
        <h2 id={`${uid}-import`} className="text-2xl font-semibold">
          Import reviewed bookmarks
        </h2>
        <p className="mt-3 text-sm leading-8 text-[#a8bfd8]">
          Only explicit saved bookmarks for current topics can be added. Grades, answers, progress,
          reflections, preferences and recorded time in a file are ignored. Existing bookmarks are not
          removed. Parsing and reviewing do not save anything.
        </p>
        <p className="mt-2 text-xs leading-7 text-[#99b1cc]">
          Accepts version 1 BrainHub learning-data or bookmarks JSON, up to 2 MiB of UTF-8 text and 1,000
          bookmark records. Select at most 300 current topics. This preview and its raw input stay in this
          page only.
        </p>
        <div className="mt-5">
          <label htmlFor={`${uid}-file`} className="block text-sm text-[#c7d8ec]">
            Choose bookmark export
          </label>
          <input
            id={`${uid}-file`}
            aria-label="Choose bookmark export"
            type="file"
            accept=".json,application/json"
            disabled={inputLocked}
            onChange={(event) => {
              void chooseFile(event.target.files?.[0]);
            }}
            className="mt-2 block min-h-11 w-full rounded-lg border border-[#3b526d] bg-[#091421] p-2 text-sm text-white file:mr-3 file:min-h-11 file:rounded-md file:border-0 file:bg-[#243d54] file:px-4 file:text-white"
          />
          {fileName ? (
            <p className="mt-2 break-words text-xs text-[#a0b8d2]">Selected file: {fileName}</p>
          ) : null}
          {fileLoading ? (
            <p role="status" className="mt-2 text-xs text-[#a0b8d2]">
              Reading the file…
            </p>
          ) : null}
        </div>
        <label htmlFor={`${uid}-raw`} className="mt-5 block text-sm text-[#c7d8ec]">
          Paste bookmark JSON
        </label>
        <textarea
          id={`${uid}-raw`}
          aria-label="Paste bookmark JSON"
          rows={8}
          spellCheck={false}
          value={raw}
          disabled={inputLocked}
          onChange={(event) => changeRaw(event.target.value)}
          className="mt-2 w-full rounded-lg border border-[#3b526d] bg-[#091421] p-3 font-mono text-sm leading-7 text-white"
        />
        <div className="mt-4 flex flex-wrap gap-3">
          <button
            type="button"
            className="btn btn-primary min-h-11"
            disabled={phase !== "idle" || fileLoading || Boolean(sourceError)}
            onClick={() => {
              void previewImport();
            }}
          >
            Parse and preview
          </button>
          {workspace ? (
            <button
              type="button"
              className="btn min-h-11"
              disabled={phase !== "idle" || inputChanged}
              onClick={() => {
                void refreshPreview();
              }}
            >
              Refresh import preview
            </button>
          ) : null}
        </div>
        {sourceError ? (
          <p role="alert" className="mt-3 text-sm leading-7 text-[#e4bda1]">
            {sourceError}
          </p>
        ) : null}
        {importError ? (
          <p role="alert" className="mt-3 text-sm leading-7 text-[#e4bda1]">
            {importError}
          </p>
        ) : null}
        {phase !== "idle" ? (
          <p role="status" className="mt-3 text-sm leading-7 text-[#b8d4e5]">
            {phase === "previewing"
              ? "Refreshing saved states for the preview…"
              : phase === "reviewing"
                ? "Reviewing your selection against fresh saved states…"
                : phase === "checking"
                  ? "Checking that the reviewed saved states have not changed…"
                  : "Applying selected bookmarks one at a time. Confirmed results remain visible."}
          </p>
        ) : null}
        {message ? (
          <p role="status" aria-live="polite" className="mt-3 text-sm leading-7 text-[#c1d8d4]">
            {message}
          </p>
        ) : null}
        {workspace && plan ? (
          <div className="mt-6 space-y-4 border-t border-[#2a415b] pt-6">
            <h3 className="text-lg font-semibold">Review the import preview</h3>
            <p className="text-sm leading-8 text-[#adc4dd]">
              {workspace.preview.recordCount} record(s) inspected; {workspace.preview.topics.length} current
              topic(s). Skipped: {workspace.preview.skipped.duplicates} duplicate true entries,{" "}
              {workspace.preview.skipped.falseRows} historical false entries,{" "}
              {workspace.preview.skipped.unknown} unknown or retired topic keys.
            </p>
            {inputChanged ? (
              <p role="alert" className="text-sm leading-7 text-[#e4bda1]">
                Input changed. Parse and preview again before reviewing or applying this selection.
              </p>
            ) : !workspace.fresh ? (
              <p className="text-sm leading-7 text-[#e4bda1]">
                Refresh the import preview to confirm your current bookmark states before selecting changes.
              </p>
            ) : null}
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                className="btn min-h-11 text-sm"
                disabled={phase !== "idle" || inputChanged || !workspace.fresh}
                onClick={() => {
                  setMessage("");
                  setWorkspace((current) =>
                    current
                      ? {
                          ...current,
                          selected: new Set(
                            plan.rows
                              .filter((row) => row.status === "ready" || row.status === "already-saved")
                              .map((row) => row.key),
                          ),
                          review: null,
                        }
                      : current,
                  );
                }}
              >
                Select all known topics
              </button>
              <button
                type="button"
                className="btn min-h-11 text-sm"
                disabled={phase !== "idle"}
                onClick={() => {
                  setMessage("");
                  setWorkspace((current) =>
                    current ? { ...current, selected: new Set(), review: null } : current,
                  );
                }}
              >
                Clear selection
              </button>
            </div>
            <div
              role="region"
              aria-label="Scrollable bookmark import preview"
              tabIndex={0}
              className="max-h-[32rem] overflow-auto rounded-xl border border-[#30475f] outline-offset-4 focus-visible:outline-2 focus-visible:outline-[#8ccfff]"
            >
              <table className="w-full text-left text-sm">
                <caption className="p-3 text-left font-medium">Bookmark import preview</caption>
                <thead className="bg-[#122338] text-xs text-[#b4c8de]">
                  <tr>
                    <th scope="col" className="p-3">
                      Select
                    </th>
                    <th scope="col" className="p-3">
                      Topic
                    </th>
                    <th scope="col" className="p-3">
                      Current state
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {plan.rows.map((row) => (
                    <tr key={row.key} className="border-t border-[#2b415b]">
                      <td className="p-3">
                        <label className="inline-flex min-h-11 min-w-11 items-center justify-center">
                          <input
                            type="checkbox"
                            aria-label={`Select ${row.topicTitle} — ${row.roadmapTitle}`}
                            checked={row.selected}
                            disabled={
                              phase !== "idle" ||
                              inputChanged ||
                              row.status === "pending" ||
                              row.status === "retired" ||
                              row.status === "unavailable"
                            }
                            onChange={(event) => {
                              const checked = event.target.checked;
                              setMessage("");
                              setWorkspace((current) => {
                                if (!current) return current;
                                const selected = new Set(current.selected);
                                if (checked) selected.add(row.key);
                                else selected.delete(row.key);
                                return { ...current, selected, review: null };
                              });
                            }}
                            className="h-5 w-5 accent-[#74cbd1]"
                          />
                        </label>
                      </td>
                      <th scope="row" className="min-w-44 p-3 font-normal">
                        <span className="block text-[#d0e0f1]">{row.topicTitle}</span>
                        <span className="mt-1 block text-xs text-[#97b0cb]">{row.roadmapTitle}</span>
                      </th>
                      <td className="min-w-44 p-3 text-xs leading-7 text-[#b2c8df]">
                        {statusText[row.status]}
                        {row.status === "pending" ? (
                          <BookmarkButton
                            roadmapSlug={row.roadmapSlug}
                            topicSlug={row.topicSlug}
                            title={`${row.topicTitle} — ${row.roadmapTitle}`}
                          />
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!plan.rows.length ? (
                <p className="p-4 text-sm leading-8 text-[#adc4dd]">
                  There are no current true bookmarks to import from this file. No saved data has changed.
                </p>
              ) : null}
            </div>
            <p className="text-sm leading-7 text-[#b2cbe2]">
              {plan.selectedCount} selected · {plan.newCount} new · {plan.alreadySavedCount} already
              bookmarked · {plan.blockedCount} blocked.
            </p>
            {reviewChanged && phase === "idle" ? (
              <p role="status" className="text-sm leading-7 text-[#e3bf9e]">
                The saved states changed after review. Review selected bookmarks again before applying.
              </p>
            ) : null}
            {workspace.review && !reviewChanged ? (
              <p className="text-sm leading-7 text-[#b5dac9]">
                Reviewed additions: {workspace.review.newCount}. Existing bookmarks kept:{" "}
                {workspace.review.alreadySavedCount}.
              </p>
            ) : null}
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                className="btn min-h-11"
                disabled={!canReview}
                onClick={() => {
                  void reviewSelection();
                }}
              >
                Review selected bookmarks
              </button>
              <button
                type="button"
                className="btn btn-primary min-h-11"
                disabled={!canApply}
                onClick={() => {
                  void applyReviewed();
                }}
              >
                Apply reviewed bookmarks
              </button>
            </div>
            {plan.selectedCount > 0 && plan.newCount === 0 && plan.blockedCount === 0 ? (
              <p className="text-xs leading-7 text-[#a8c9bc]">
                All selected topics are already bookmarked. There are no additions to apply.
              </p>
            ) : null}
          </div>
        ) : null}
      </section>
      {batch ? (
        <section className="panel p-5 sm:p-8" aria-labelledby={`${uid}-batch`}>
          <h2 id={`${uid}-batch`} className="text-xl font-semibold">
            Import results
          </h2>
          <p className="mt-3 text-sm leading-8 text-[#a8bfd8]">
            {batch.complete
              ? "This batch has finished. Each confirmed addition is retained even when another row needs review."
              : "Confirmed additions are retained as the batch runs."}{" "}
            Failed rows are not retried automatically. Use their explicit pending-change controls, or review a
            new selection.
          </p>
          <div
            role="region"
            aria-label="Scrollable bookmark import results"
            tabIndex={0}
            className="mt-4 overflow-auto rounded-xl border border-[#30475f] outline-offset-4 focus-visible:outline-2 focus-visible:outline-[#8ccfff]"
          >
            <table className="w-full text-left text-sm">
              <caption className="p-3 text-left font-medium">Bookmark import results</caption>
              <thead className="bg-[#122338] text-xs text-[#b4c8de]">
                <tr>
                  <th scope="col" className="p-3">
                    Topic
                  </th>
                  <th scope="col" className="p-3">
                    Outcome
                  </th>
                </tr>
              </thead>
              <tbody>
                {batch.topics.map((topic) => {
                  const outcome = batch.outcomes[topic.key],
                    pending = bookmarks?.pending.get(topic.key),
                    confirmed = bookmarks?.rows.get(topic.key)?.bookmarked === true;
                  const label =
                    outcome === "saved"
                      ? "Saved in this batch"
                      : outcome === "already-saved"
                        ? "Already bookmarked"
                        : outcome === "waiting"
                          ? "Waiting"
                          : outcome === "needs-review" && confirmed && !pending
                            ? "Confirmed bookmarked after review"
                            : outcome === "needs-review"
                              ? "Needs review"
                              : "Not applied";
                  return (
                    <tr key={topic.key} className="border-t border-[#2b415b]">
                      <th scope="row" className="min-w-44 p-3 font-normal">
                        {topic.topicTitle}
                        <span className="mt-1 block text-xs text-[#97b0cb]">{topic.roadmapTitle}</span>
                      </th>
                      <td className="min-w-44 p-3 text-xs leading-7 text-[#b2c8df]">
                        {label}
                        {pending ? (
                          <BookmarkButton
                            roadmapSlug={topic.roadmapSlug}
                            topicSlug={topic.topicSlug}
                            title={`${topic.topicTitle} — ${topic.roadmapTitle}`}
                          />
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </div>
  );
}
