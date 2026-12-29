"use client";

import { useEffect, useId, useRef, useState } from "react";
import {
  ProfileNoteError,
  profileLessonNotes,
  sameNoteProfile,
  splitLessonId,
  type ProfileNoteResponse,
} from "@/lib/profile-lesson-notes";

export function ProfileLessonNotes({
  lessonId,
  browserText,
  browserReady,
  getBrowserText,
  onCopy,
}: {
  lessonId: string;
  browserText: string;
  browserReady: boolean;
  getBrowserText: () => string;
  onCopy: (text: string) => void;
}) {
  const id = useId(),
    [reviewed, setReviewed] = useState<ProfileNoteResponse | null>(null),
    [busy, setBusy] = useState(false),
    [needsReview, setNeedsReview] = useState(false),
    [message, setMessage] = useState(""),
    [failed, setFailed] = useState(false);
  const active = useRef(true),
    running = useRef(false);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  function begin() {
    if (running.current || !browserReady) return false;
    running.current = true;
    setBusy(true);
    setMessage("");
    setFailed(false);
    return true;
  }
  function finish() {
    running.current = false;
    if (active.current) setBusy(false);
  }
  function problem(error: unknown) {
    if (!active.current) return;
    setFailed(true);
    setMessage(
      error instanceof Error
        ? error.message
        : "Profile notes are unavailable. Your browser editor is unchanged.",
    );
    if (error instanceof ProfileNoteError && error.status === 409) setNeedsReview(true);
  }
  async function review() {
    if (!begin()) return;
    try {
      const copy = await profileLessonNotes.read(lessonId);
      if (!active.current) return;
      const changed = reviewed && !sameNoteProfile(reviewed.profile, copy.profile);
      setReviewed(copy);
      setNeedsReview(false);
      setMessage(
        changed
          ? "A different durable local profile was loaded for review. Your browser editor was not changed."
          : "The profile copy was loaded for review. Your browser editor was not changed.",
      );
    } catch (error) {
      problem(error);
    } finally {
      finish();
    }
  }
  async function save() {
    if (!reviewed || needsReview || !begin()) return;
    const text = getBrowserText();
    try {
      if (Array.from(text).length > 4000)
        throw new ProfileNoteError(
          "Shorten the profile copy to 4000 characters; your full browser text remains available for download.",
          422,
        );
      const copy = await profileLessonNotes.save(lessonId, text, reviewed);
      if (!active.current) return;
      if (!sameNoteProfile(copy.profile, reviewed.profile) || copy.note.text !== text)
        throw new ProfileNoteError(
          "The saved profile copy did not match this request. Review the current copy before retrying.",
          409,
        );
      setReviewed(copy);
      setNeedsReview(false);
      setMessage(
        "The submitted browser text was saved to the durable local profile. Your browser editor was not changed by that save.",
      );
    } catch (error) {
      problem(error);
    } finally {
      finish();
    }
  }
  async function copyToBrowser() {
    if (!reviewed || needsReview || !begin()) return;
    const before = getBrowserText();
    try {
      const current = await profileLessonNotes.read(lessonId);
      if (!active.current) return;
      if (
        !sameNoteProfile(current.profile, reviewed.profile) ||
        current.note.revision !== reviewed.note.revision ||
        current.note.text !== reviewed.note.text
      )
        throw new ProfileNoteError(
          "The profile or its saved text changed. Review the latest copy before copying; your browser editor is unchanged.",
          409,
        );
      if (getBrowserText() !== before)
        throw new ProfileNoteError(
          "Your editor changed while the profile was checked. Your latest text is preserved; review the copy again before replacing it.",
          409,
        );
      onCopy(reviewed.note.text);
      setMessage(
        "The reviewed profile text was copied to the browser editor. Device-storage status is shown above.",
      );
    } catch (error) {
      problem(error);
    } finally {
      finish();
    }
  }
  if (!splitLessonId(lessonId)) return null;
  return (
    <section
      className="mt-6 space-y-4 rounded-xl border border-[#35435a] p-4"
      aria-labelledby={`${id}-heading`}
    >
      <h3 className="text-lg font-semibold" id={`${id}-heading`}>
        Optional durable local profile copy
      </h3>
      <p className="text-sm leading-7 text-[#a4b8d1]">
        Browser notes above and profile notes are separate copies. Nothing is uploaded or replaced
        automatically. The profile copy is saved in this BrainHub installation. It does not add study time,
        grades or mastery. Saved profile notes are included in your learning-data JSON download.
      </p>
      <button type="button" className="btn min-h-11" disabled={busy || !browserReady} onClick={review}>
        {busy ? "Working with profile…" : "Review profile note"}
      </button>
      {reviewed ? (
        <div className="space-y-3" aria-labelledby={`${id}-review`}>
          <h4 className="font-semibold" id={`${id}-review`}>
            Reviewed profile text
          </h4>
          <p className="text-xs leading-6 text-[#a4b8d1]">
            Reviewed durable local profile: {reviewed.profile.name}.{" "}
            {reviewed.note.exists
              ? `Last reviewed saved revision ${reviewed.note.revision}.`
              : "No profile note was present at that review."}
          </p>
          <pre className="whitespace-pre-wrap break-words rounded-lg bg-[#101927] p-3 text-sm">
            {reviewed.note.exists
              ? reviewed.note.text || "(Empty saved profile note)"
              : "(No saved profile text)"}
          </pre>
          <p className="text-sm leading-7 text-[#b7cce3]" role="status" aria-atomic="true">
            {needsReview
              ? "The current profile copy is unconfirmed. Review it again before comparing, saving or copying."
              : !reviewed.note.exists
                ? "No saved profile copy was present at the last review. Browser text has not been saved to that reviewed profile copy."
                : browserText === reviewed.note.text
                  ? "Browser text matches the last reviewed profile copy."
                  : "Browser text differs from the last reviewed profile copy; not saved to that reviewed profile copy."}
          </p>
          <p className="text-xs leading-6 text-[#a4b8d1]">
            Saving uses the text currently in the browser editor. Copying replaces that editor only after this
            reviewed profile version is checked again. Download your browser notes first if you want to keep
            both versions.
          </p>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              className="btn min-h-11"
              disabled={busy || needsReview || !browserReady || Array.from(browserText).length > 4000}
              onClick={save}
            >
              Save current text to profile
            </button>
            <button
              type="button"
              className="btn min-h-11"
              disabled={busy || needsReview || !browserReady || !reviewed.note.exists}
              onClick={copyToBrowser}
            >
              Copy reviewed profile text to browser editor
            </button>
          </div>
          {needsReview ? (
            <p className="text-sm leading-7 text-[#edc49c]">
              Review the latest profile copy before another save or copy. Your browser text remains available
              above.
            </p>
          ) : null}
        </div>
      ) : null}
      {message ? (
        <p className="text-sm leading-7 text-[#b7cce3]" role={failed ? "alert" : "status"} aria-atomic="true">
          {message}
        </p>
      ) : null}
    </section>
  );
}
