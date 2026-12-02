import { buildRoadmapSearchIndex, type TopicSearchItem } from "@/lib/roadmap-search";
import type { TopicBookmark } from "@/lib/bookmarks";
import type { LearningDataExport } from "@/lib/portability";

export const MAX_IMPORT_BYTES = 2 * 1024 * 1024;
export const MAX_IMPORT_RECORDS = 1_000;
export const MAX_IMPORT_SELECTION = 300;
export class ImportInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ImportInputError";
  }
}
export type DeviceLessonNotes = NonNullable<LearningDataExport["device_data"]>;
/** Only values in this dedicated notes namespace are read; progress and other browser caches are excluded. */
export function readDeviceLessonNotes(
  storage: Pick<Storage, "length" | "key" | "getItem"> | null,
): DeviceLessonNotes {
  if (!storage) return { status: "unavailable", lesson_notes: [] };
  try {
    const keys = new Set<string>(),
      count = storage.length;
    for (let index = 0; index < count; index += 1) {
      const key = storage.key(index);
      if (key && /^brainhub:lesson-notes:v1:[a-z0-9][a-z0-9-]{0,79}:[a-z0-9][a-z0-9-]{0,159}$/.test(key))
        keys.add(key);
    }
    const lesson_notes: DeviceLessonNotes["lesson_notes"] = [];
    for (const key of [...keys].sort()) {
      const text = storage.getItem(key);
      if (text === null) continue;
      if (typeof text !== "string") throw new Error("Invalid lesson notes value.");
      const [roadmap_slug, topic_slug] = key.slice("brainhub:lesson-notes:v1:".length).split(":");
      lesson_notes.push({ roadmap_slug: roadmap_slug!, topic_slug: topic_slug!, text });
    }
    return { status: "included", lesson_notes };
  } catch {
    return { status: "unavailable", lesson_notes: [] };
  }
}
export type ImportTopic = Pick<
  TopicSearchItem,
  "key" | "roadmapSlug" | "topicSlug" | "topicTitle" | "roadmapTitle" | "href"
>;
export type BookmarkImportPreview = {
  source: "brainhub-bookmarks" | "brainhub-learning-data";
  recordCount: number;
  topics: ImportTopic[];
  skipped: { duplicates: number; falseRows: number; unknown: number };
};
export type ImportRowStatus = "ready" | "already-saved" | "pending" | "retired" | "unavailable";
export type BookmarkImportPlan = {
  rows: Array<ImportTopic & { status: ImportRowStatus; revision: number; selected: boolean }>;
  snapshot: string;
  selectedCount: number;
  newCount: number;
  alreadySavedCount: number;
  blockedCount: number;
};
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const validDate = (value: unknown) =>
  typeof value === "string" && /^\d{4}-\d{2}-\d{2}T.+Z$/.test(value) && Number.isFinite(Date.parse(value));

/** Extracts only explicit true bookmarks. Other exported data and imported revisions are never applied. */
export function parseBookmarkImport(
  raw: string,
  index: readonly TopicSearchItem[] = buildRoadmapSearchIndex(),
): BookmarkImportPreview {
  if (new TextEncoder().encode(raw).byteLength > MAX_IMPORT_BYTES)
    throw new ImportInputError("The import is larger than 2 MiB. Use a bookmarks-only export instead.");
  let payload: unknown;
  try {
    payload = JSON.parse(raw.replace(/^\uFEFF/, ""));
  } catch {
    throw new ImportInputError("Enter a valid JSON export. No bookmarks have been changed.");
  }
  if (
    !isRecord(payload) ||
    payload.version !== 1 ||
    (payload.format !== "brainhub-bookmarks" && payload.format !== "brainhub-learning-data")
  )
    throw new ImportInputError("Use a version 1 BrainHub learning-data or bookmarks export.");
  if (
    (payload.format === "brainhub-learning-data" || payload.exported_at !== undefined) &&
    !validDate(payload.exported_at)
  )
    throw new ImportInputError("The export timestamp must be a valid UTC date ending in Z.");
  const records =
    payload.format === "brainhub-bookmarks"
      ? payload.bookmarks
      : isRecord(payload.data)
        ? payload.data.bookmarks
        : undefined;
  if (!Array.isArray(records)) throw new ImportInputError("The export must contain a bookmarks array.");
  if (records.length > MAX_IMPORT_RECORDS)
    throw new ImportInputError(
      "Import at most 1,000 bookmark records at a time, including historical and duplicate rows.",
    );
  const current = new Map(index.map((topic) => [topic.key, topic])),
    seen = new Set<string>(),
    topics: ImportTopic[] = [],
    skipped = { duplicates: 0, falseRows: 0, unknown: 0 };
  records.forEach((row, position) => {
    if (
      !isRecord(row) ||
      typeof row.roadmap_slug !== "string" ||
      row.roadmap_slug.length > 80 ||
      !/^[a-z0-9][a-z0-9-]*$/.test(row.roadmap_slug) ||
      typeof row.topic_slug !== "string" ||
      row.topic_slug.length > 160 ||
      !/^[a-z0-9][a-z0-9-]*$/.test(row.topic_slug) ||
      typeof row.bookmarked !== "boolean"
    )
      throw new ImportInputError(
        `Bookmark record ${position + 1} is malformed. No bookmarks have been changed.`,
      );
    if (!row.bookmarked) {
      skipped.falseRows += 1;
      return;
    }
    const key = `${row.roadmap_slug}:${row.topic_slug}`;
    if (seen.has(key)) {
      skipped.duplicates += 1;
      return;
    }
    seen.add(key);
    const topic = current.get(key);
    if (!topic) {
      skipped.unknown += 1;
      return;
    }
    topics.push({
      key,
      roadmapSlug: topic.roadmapSlug,
      topicSlug: topic.topicSlug,
      topicTitle: topic.topicTitle,
      roadmapTitle: topic.roadmapTitle,
      href: topic.href,
    });
  });
  return { source: payload.format, recordCount: records.length, topics, skipped };
}

export function planBookmarkImport(
  preview: BookmarkImportPreview,
  {
    bookmarks,
    ready,
    pendingKeys = new Set<string>(),
    selectedKeys = new Set<string>(),
  }: {
    bookmarks: ReadonlyMap<string, TopicBookmark>;
    ready: boolean;
    pendingKeys?: ReadonlySet<string>;
    selectedKeys?: ReadonlySet<string>;
  },
): BookmarkImportPlan {
  if (selectedKeys.size > MAX_IMPORT_SELECTION)
    throw new ImportInputError("Select at most 300 current topics for one reviewed import.");
  const rows = preview.topics.map((topic) => {
    const current = bookmarks.get(topic.key);
    const status: ImportRowStatus = !ready
      ? "unavailable"
      : pendingKeys.has(topic.key)
        ? "pending"
        : current?.available === false
          ? "retired"
          : current?.bookmarked
            ? "already-saved"
            : "ready";
    return { ...topic, status, revision: current?.revision ?? 0, selected: selectedKeys.has(topic.key) };
  });
  const selected = rows.filter((row) => row.selected);
  return {
    rows,
    snapshot: JSON.stringify(selected.map((row) => [row.key, row.revision, row.status])),
    selectedCount: selected.length,
    newCount: selected.filter((row) => row.status === "ready").length,
    alreadySavedCount: selected.filter((row) => row.status === "already-saved").length,
    blockedCount: selected.filter((row) => row.status !== "ready" && row.status !== "already-saved").length,
  };
}
