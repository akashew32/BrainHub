/** Read-only note discovery and explicit recovery snapshots. No persistence. */
import type { DeviceLessonNotes } from "@/lib/data-portability";
import { buildRoadmapSearchIndex, type TopicSearchItem } from "@/lib/roadmap-search";
import {
  sameNoteProfile,
  type NoteProfile,
  type ProfileLessonNote,
  type ProfileNotesResponse,
} from "@/lib/profile-lesson-notes";

export type NoteSource<T> = {
  phase: "loading" | "ready" | "error" | "uninitialized";
  value: T | null;
  error: string | null;
};
export type NoteSources = {
  browser: NoteSource<DeviceLessonNotes>;
  profile: NoteSource<ProfileNotesResponse>;
};
export type NoteLibraryRow = {
  key: string;
  roadmapSlug: string;
  topicSlug: string;
  topic: TopicSearchItem | null;
  browser: { text: string } | null;
  profile: ProfileLessonNote | null;
};
export type NoteCopy =
  | { state: "unknown"; last_read?: { text: string; revision?: number } }
  | { state: "absent" }
  | { state: "present"; text: string; revision?: number };
export type NoteReview = { key: string; browser: NoteCopy; profile: NoteCopy; owner: NoteProfile | null };
export type NoteFilters = {
  q: string;
  subject: string;
  stage: string;
  source: "all" | "browser" | "profile" | "both";
  comparison: "all" | "matching" | "different" | "unknown";
};
export const DEFAULT_NOTE_FILTERS: NoteFilters = {
  q: "",
  subject: "all",
  stage: "all",
  source: "all",
  comparison: "all",
};
const normalized = (text: string) =>
  text
    .normalize("NFKD")
    .replace(/\p{Mark}+/gu, "")
    .toLocaleLowerCase("en-US")
    .replace(/[^\p{Letter}\p{Number}]+/gu, " ")
    .trim();
export function parseNoteFilters(params: Record<string, string | string[] | undefined>): NoteFilters {
  const text = (key: string) => (typeof params[key] === "string" ? (params[key] as string) : "");
  const subject = text("subject"),
    stage = text("stage"),
    source = text("source"),
    comparison = text("comparison");
  return {
    q: text("q").slice(0, 200),
    subject: subject === "all" || /^[a-z0-9][a-z0-9-]{0,79}$/.test(subject) ? subject : "all",
    stage: /^(?:[1-9]|10|archived)$/.test(stage) ? stage : "all",
    source: source === "browser" || source === "profile" || source === "both" ? source : "all",
    comparison:
      comparison === "matching" || comparison === "different" || comparison === "unknown"
        ? comparison
        : "all",
  };
}
export function noteLibraryRows(
  sources: NoteSources,
  index: readonly TopicSearchItem[] = buildRoadmapSearchIndex(),
): NoteLibraryRow[] {
  const topics = new Map(index.map((topic) => [topic.key, topic]));
  const rows = new Map<string, NoteLibraryRow>();
  function row(roadmapSlug: string, topicSlug: string) {
    const key = `${roadmapSlug}:${topicSlug}`;
    if (!rows.has(key))
      rows.set(key, {
        key,
        roadmapSlug,
        topicSlug,
        topic: topics.get(key) ?? null,
        browser: null,
        profile: null,
      });
    return rows.get(key)!;
  }
  // On a failed refresh a previous read stays visible, explicitly unconfirmed.
  for (const note of sources.browser.value?.lesson_notes ?? [])
    row(note.roadmap_slug, note.topic_slug).browser = { text: note.text };
  for (const note of sources.profile.value?.items ?? [])
    row(note.roadmap_slug, note.topic_slug).profile = note;
  return [...rows.values()].sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
}
export function reviewNote(key: string, sources: NoteSources): NoteReview {
  const browser = sources.browser.value?.lesson_notes.find(
    (note) => `${note.roadmap_slug}:${note.topic_slug}` === key,
  );
  const profile = sources.profile.value?.items.find((note) => note.lesson_id === key);
  return {
    key,
    browser:
      sources.browser.phase !== "ready"
        ? { state: "unknown", ...(browser ? { last_read: { text: browser.text } } : {}) }
        : browser
          ? { state: "present", text: browser.text }
          : { state: "absent" },
    profile:
      sources.profile.phase !== "ready"
        ? {
            state: "unknown",
            ...(profile ? { last_read: { text: profile.text, revision: profile.revision } } : {}),
          }
        : profile
          ? { state: "present", text: profile.text, revision: profile.revision }
          : { state: "absent" },
    owner: sources.profile.value ? { ...sources.profile.value.profile } : null,
  };
}
function sameCopy(a: NoteCopy, b: NoteCopy): boolean {
  return (
    a.state !== "unknown" &&
    a.state === b.state &&
    (a.state !== "present" || (b.state === "present" && a.text === b.text && a.revision === b.revision))
  );
}
export function reviewFreshness(
  review: NoteReview,
  sources: NoteSources,
): { browser: "same" | "changed" | "unknown"; profile: "same" | "changed" | "unknown" } {
  const latest = reviewNote(review.key, sources);
  const browser =
    latest.browser.state === "unknown"
      ? "unknown"
      : sameCopy(review.browser, latest.browser)
        ? "same"
        : "changed";
  const profile =
    latest.profile.state === "unknown"
      ? "unknown"
      : sameCopy(review.profile, latest.profile) &&
          review.owner !== null &&
          latest.owner !== null &&
          sameNoteProfile(review.owner, latest.owner)
        ? "same"
        : "changed";
  return { browser, profile };
}
export function noteCopyText(copy: NoteCopy): string | undefined {
  return copy.state === "present" ? copy.text : copy.state === "unknown" ? copy.last_read?.text : undefined;
}
export function noteComparison(review: NoteReview): "matching" | "different" | "unknown" | "absent" {
  if (review.browser.state === "unknown" || review.profile.state === "unknown") return "unknown";
  if (review.browser.state === "absent" && review.profile.state === "absent") return "absent";
  return review.browser.state === "present" &&
    review.profile.state === "present" &&
    review.browser.text === review.profile.text
    ? "matching"
    : "different";
}
export function filterNoteRows(
  rows: readonly NoteLibraryRow[],
  filters: NoteFilters,
  sources: NoteSources,
): NoteLibraryRow[] {
  const terms = normalized(filters.q).split(" ").filter(Boolean);
  return rows.filter((row) => {
    if (filters.subject !== "all" && row.roadmapSlug !== filters.subject) return false;
    if (
      filters.stage === "archived"
        ? row.topic !== null
        : filters.stage !== "all" && row.topic?.stageIndex !== Number(filters.stage) - 1
    )
      return false;
    if ((filters.source === "browser" || filters.source === "both") && row.browser === null) return false;
    if ((filters.source === "profile" || filters.source === "both") && row.profile === null) return false;
    if (filters.comparison !== "all" && noteComparison(reviewNote(row.key, sources)) !== filters.comparison)
      return false;
    const haystack = normalized(
      [
        row.key,
        row.topic?.topicTitle,
        row.topic?.roadmapTitle,
        row.topic?.stageTitle,
        row.browser?.text,
        row.profile?.text,
      ]
        .filter((x) => x !== undefined)
        .join(" "),
    );
    return terms.every((term) => haystack.includes(term));
  });
}
export function noteEditorHref(topic: TopicSearchItem): string {
  return `/roadmaps/notes?edit=${encodeURIComponent(topic.key)}`;
}
export function recoveryJson(review: NoteReview, draft: string, exportedAt: string): string {
  return (
    JSON.stringify(
      {
        format: "brainhub-note-recovery",
        version: 1,
        exported_at: exportedAt,
        lesson_id: review.key,
        browser_scope: "This browser/origin; not attributed to a profile",
        reviewed_browser: review.browser,
        reviewed_profile: { owner: review.owner, copy: review.profile },
        recovery_draft: { text: draft, saved_to_browser: false, saved_to_profile: false },
      },
      null,
      2,
    ) + "\n"
  );
}
/** Blob UTF-8 conversion sanitizes lone surrogates; JSON escapes and preserves them. */
export function noteTextCanDownloadExactly(text: string): boolean {
  return !/[\uD800-\uDFFF]/u.test(text);
}
export function downloadNoteRecovery(review: NoteReview, draft: string, format: "txt" | "json"): void {
  if (format === "txt" && !noteTextCanDownloadExactly(draft))
    throw new Error(
      "This text contains an unpaired Unicode code unit. Download recovery JSON to preserve it exactly.",
    );
  const raw = format === "txt" ? draft : recoveryJson(review, draft, new Date().toISOString());
  let url: string | undefined;
  const anchor = document.createElement("a");
  try {
    url = URL.createObjectURL(
      new Blob([raw], {
        type: format === "txt" ? "text/plain;charset=utf-8" : "application/json;charset=utf-8",
        endings: "transparent",
      }),
    );
    anchor.href = url;
    anchor.download = `brainhub-note-recovery-${review.key.replace(/[^a-z0-9-]/g, "-").slice(0, 120)}.${format}`;
    anchor.hidden = true;
    document.body.appendChild(anchor);
    anchor.click();
  } finally {
    anchor.remove();
    if (url) URL.revokeObjectURL(url);
  }
}
