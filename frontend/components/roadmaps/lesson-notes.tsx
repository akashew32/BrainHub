"use client";

import { useEffect, useId, useRef, useState, type MouseEvent } from "react";
import { NotebookPen } from "lucide-react";
import Link from "next/link";
import { ProfileLessonNotes } from "@/components/roadmaps/profile-lesson-notes";

const MAX_NOTES_LENGTH = 4_000;

export function LessonNotes({ lessonId, accent }: { lessonId: string; accent: string }) {
  return <NotesEditor key={lessonId} lessonId={lessonId} accent={accent} />;
}

type NotesStatus = "loading" | "empty" | "saved" | "unreadable" | "unsaved" | "conflict";
const statusText: Record<NotesStatus, string> = {
  loading: "Loading personal notes from this browser…",
  empty: "Start typing to save notes locally on this device.",
  saved: "Saved locally on this device.",
  unreadable:
    "Device storage could not be read. Your text stays in this page. Retry storage or download your notes before leaving.",
  unsaved: "Your latest edits have not been saved. Retry storage or download your notes before leaving.",
  conflict: "Another saved version needs review. Your text remains in the editor.",
};

function NotesEditor({ lessonId, accent }: { lessonId: string; accent: string }) {
  const uid = useId();
  const [notes, setNotes] = useState("");
  const [status, setStatus] = useState<NotesStatus>("loading");
  const [conflict, setConflict] = useState<{ value: string | null } | null>(null);
  const [downloadMessage, setDownloadMessage] = useState("");
  const [downloadError, setDownloadError] = useState(false);
  // undefined means that an existing note has not been read successfully.
  const baseline = useRef<string | null | undefined>(undefined);
  const currentText = useRef("");
  const edited = useRef(false);
  const editor = useRef<HTMLTextAreaElement>(null);
  const storageKey = `brainhub:lesson-notes:v1:${lessonId}`;

  useEffect(() => {
    let active = true;
    // Keep the server preview and initial client render identical. Defer the
    // browser-storage read, and abandon it if navigation replaces this editor.
    queueMicrotask(() => {
      if (!active) return;
      try {
        const stored = localStorage.getItem(storageKey);
        baseline.current = stored;
        currentText.current = stored ?? "";
        setNotes(stored ?? "");
        setStatus(stored === null ? "empty" : "saved");
      } catch {
        setStatus("unreadable");
      }
      window.addEventListener("storage", changedElsewhere);
    });

    function changedElsewhere(event: StorageEvent) {
      if (event.key !== storageKey && event.key !== null) return;
      try {
        const stored = localStorage.getItem(storageKey);
        if (stored === baseline.current) return;
        if (stored === currentText.current) {
          baseline.current = stored;
          setConflict(null);
          setStatus("saved");
        } else {
          setConflict({ value: stored });
          setStatus("conflict");
        }
      } catch {
        setStatus("unreadable");
      }
    }
    return () => {
      active = false;
      window.removeEventListener("storage", changedElsewhere);
    };
  }, [storageKey]);

  function save(value: string, expected = baseline.current) {
    let stored: string | null;
    try {
      stored = localStorage.getItem(storageKey);
    } catch {
      setStatus("unreadable");
      return false;
    }
    // A failed initial read or a different tab's edit requires review before replacement.
    if (stored !== expected && stored !== value && !(expected === undefined && stored === null)) {
      setConflict({ value: stored });
      setStatus("conflict");
      return false;
    }
    try {
      if (stored !== value) localStorage.setItem(storageKey, value);
      baseline.current = value;
      edited.current = false;
      setConflict(null);
      setStatus("saved");
      return true;
    } catch {
      setStatus("unsaved");
      return false;
    }
  }

  function updateNotes(value: string) {
    currentText.current = value;
    edited.current = true;
    setNotes(value);
    setDownloadMessage("");
    if (baseline.current === undefined) {
      // Keep writing available without replacing a note that storage hid from us.
      setStatus(conflict ? "conflict" : "unreadable");
      return;
    }
    if (conflict) return;
    save(value);
  }

  function retryStorage() {
    if (baseline.current === undefined && !edited.current) {
      try {
        const stored = localStorage.getItem(storageKey);
        baseline.current = stored;
        currentText.current = stored ?? "";
        setNotes(stored ?? "");
        setConflict(null);
        setStatus(stored === null ? "empty" : "saved");
        return true;
      } catch {
        setStatus("unreadable");
        return false;
      }
    } else return save(currentText.current);
  }

  function useSaved() {
    try {
      const stored = localStorage.getItem(storageKey);
      baseline.current = stored;
      currentText.current = stored ?? "";
      edited.current = false;
      setNotes(stored ?? "");
      setConflict(null);
      setStatus(stored === null ? "empty" : "saved");
      setDownloadMessage("");
      return true;
    } catch {
      setStatus("unreadable");
      return false;
    }
  }

  function recoverFocus(event: MouseEvent<HTMLButtonElement>, recover: () => boolean) {
    const wasFocused = document.activeElement === event.currentTarget;
    if (recover() && wasFocused) editor.current?.focus();
  }

  function downloadNotes() {
    let url: string | undefined;
    const anchor = document.createElement("a");
    try {
      url = URL.createObjectURL(new Blob([currentText.current], { type: "text/plain;charset=utf-8" }));
      anchor.href = url;
      anchor.download = `brainhub-notes-${lessonId.replace(/[^a-zA-Z0-9-]/g, "-").slice(0, 120)}.txt`;
      anchor.hidden = true;
      document.body.appendChild(anchor);
      anchor.click();
      setDownloadError(false);
      setDownloadMessage("Notes download prepared. Keep the file before leaving this page.");
    } catch {
      setDownloadError(true);
      setDownloadMessage("Download failed. Select the text in the notes editor and copy it before leaving.");
    } finally {
      anchor.remove();
      if (url) URL.revokeObjectURL(url);
    }
  }

  return (
    <section className="panel p-6 sm:p-8" aria-labelledby={`${uid}-title`}>
      <p className="metric flex items-center gap-2" style={{ color: accent }}>
        <NotebookPen size={14} aria-hidden="true" /> Personal notes
      </p>
      <div className="mt-2">
        <h2 className="text-2xl font-semibold" id={`${uid}-title`}>
          Explain it in your own words
        </h2>
      </div>
      <p id={`${uid}-scope`} className="mt-3 text-sm leading-7 text-[#a4b8d1]">
        These personal notes belong to this browser. Your learning-data JSON download includes readable notes
        from this device.
      </p>
      <Link
        className="mt-2 inline-flex min-h-11 items-center text-sm text-[#9ecbfa] underline underline-offset-4"
        href={`/roadmaps/notes?q=${encodeURIComponent(lessonId)}`}
        target="_blank"
        rel="noopener noreferrer"
      >
        Search personal notes (opens in a new tab)
      </Link>
      <label className="mt-5 block text-sm text-[#c2d3e7]" htmlFor={`${uid}-editor`}>
        Personal lesson notes
      </label>
      <textarea
        ref={editor}
        id={`${uid}-editor`}
        aria-describedby={`${uid}-scope ${uid}-status ${uid}-count`}
        className="input mt-2 min-h-40 resize-y leading-7"
        disabled={status === "loading"}
        maxLength={MAX_NOTES_LENGTH}
        onChange={(event) => updateNotes(event.target.value)}
        placeholder="Write the definition, the step you found hardest, and one example you can reproduce without notes."
        value={notes}
      />
      <p id={`${uid}-count`} className="mt-2 text-right text-xs text-[#a4b8d1]">
        {notes.length}/{MAX_NOTES_LENGTH}
      </p>
      <p
        id={`${uid}-status`}
        className="mt-3 text-sm leading-7 text-[#b7cce3]"
        role="status"
        aria-atomic="true"
      >
        {statusText[status]}
      </p>
      {notes.length > MAX_NOTES_LENGTH ? (
        <p className="mt-2 text-sm leading-7 text-[#edc49c]">
          This existing note exceeds the editor limit. Its full text is preserved for download. Shorten it to{" "}
          {MAX_NOTES_LENGTH} characters before adding more text.
        </p>
      ) : null}
      <div className="mt-4 flex flex-wrap gap-3">
        {status === "unreadable" || status === "unsaved" ? (
          <button
            type="button"
            className="btn min-h-11"
            onClick={(event) => recoverFocus(event, retryStorage)}
          >
            Retry device storage
          </button>
        ) : null}
        <button
          type="button"
          className="btn min-h-11"
          disabled={status === "loading"}
          onClick={downloadNotes}
        >
          Download notes
        </button>
      </div>
      {downloadMessage ? (
        <p className="mt-3 text-sm leading-7 text-[#b7cce3]" role={downloadError ? "alert" : "status"}>
          {downloadMessage}
        </p>
      ) : null}
      <ProfileLessonNotes
        lessonId={lessonId}
        browserText={notes}
        browserReady={status !== "loading"}
        getBrowserText={() => currentText.current}
        onCopy={updateNotes}
      />
      {conflict ? (
        <section className="mt-5 rounded-xl border border-[#705933] p-4" aria-labelledby={`${uid}-conflict`}>
          <h3 id={`${uid}-conflict`} className="text-lg font-semibold">
            Review the saved note
          </h3>
          <p className="mt-2 text-sm leading-7 text-[#d5c2ab]">
            Your draft remains above. The saved version is:
          </p>
          <p className="mt-3 whitespace-pre-wrap break-words rounded-lg bg-[#141b26] p-3 text-sm text-[#c8d8ea]">
            {conflict.value === null
              ? "(No note is currently saved)"
              : conflict.value || "(Empty saved note)"}
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <button
              type="button"
              className="btn min-h-11"
              onClick={(event) => recoverFocus(event, () => save(currentText.current, conflict.value))}
            >
              Replace reviewed version with my text
            </button>
            <button type="button" className="btn min-h-11" onClick={(event) => recoverFocus(event, useSaved)}>
              Use saved note
            </button>
          </div>
        </section>
      ) : null}
    </section>
  );
}
