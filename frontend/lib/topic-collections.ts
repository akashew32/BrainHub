import { buildRoadmapSearchIndex } from "@/lib/roadmap-search";
import {
  collectionOwnerKey,
  sameCollectionOwner,
  validCollectionOwner,
  type CollectionOwner,
} from "@/lib/collection-profile";

export const COLLECTION_LIMITS = {
  collections: 20,
  topics: 30,
  name: 80,
  intention: 1000,
  bytes: 256_000,
  revision: 2_147_483_647,
} as const;
export const COLLECTION_TOPICS = buildRoadmapSearchIndex();
export const COLLECTION_TOPIC_MAP = new Map(COLLECTION_TOPICS.map((topic) => [topic.key, topic]));
export type TopicCollection = {
  id: string;
  name: string;
  intention: string;
  topics: string[];
  created_at: string;
  updated_at: string;
};
export type CollectionBook = {
  format: "brainhub-topic-collections-store";
  version: 1;
  owner: CollectionOwner;
  revision: number;
  write_id: string | null;
  collections: TopicCollection[];
};
export type CollectionArchive = {
  format: "brainhub-topic-collections";
  version: 1;
  owner: CollectionOwner;
  exported_at: string;
  collections: TopicCollection[];
};
export type CollectionOperation =
  | { kind: "create" | "replace"; collection: TopicCollection }
  | { kind: "delete"; id: string }
  | { kind: "append"; collections: TopicCollection[] };
export class CollectionConflict extends Error {
  constructor(
    message = "Saved collections changed in another tab. Your editor is intact; review the current saved version before saving.",
  ) {
    super(message);
    this.name = "CollectionConflict";
  }
}
const record = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const keys = (value: Record<string, unknown>, expected: string[]) =>
  Object.keys(value).sort().join("|") === [...expected].sort().join("|");
const uuid = (value: unknown): value is string =>
  typeof value === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(value);
const instant = (value: unknown): value is string =>
  typeof value === "string" &&
  /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value) &&
  Number.isFinite(Date.parse(value)) &&
  new Date(value).toISOString() === value;
const nameKey = (value: string) => value.normalize("NFKC").trim().toLocaleLowerCase("en-US");
export const collectionBytes = (value: string) => new TextEncoder().encode(value).byteLength;
export function collectionNameError(name: string) {
  return !name.trim()
    ? "Give this collection a name."
    : name.trim().length > COLLECTION_LIMITS.name
      ? `Use at most ${COLLECTION_LIMITS.name} characters for the name.`
      : /[\u0000-\u001f\u007f]/.test(name)
        ? "Use a single line for the collection name."
        : null;
}
export function collectionIntentionError(value: string) {
  return value.length > COLLECTION_LIMITS.intention
    ? `Use at most ${COLLECTION_LIMITS.intention} characters for your intention.`
    : /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value)
      ? "The intention contains unsupported control characters."
      : null;
}
function validCollection(value: unknown): value is TopicCollection {
  return (
    record(value) &&
    keys(value, ["id", "name", "intention", "topics", "created_at", "updated_at"]) &&
    uuid(value.id) &&
    typeof value.name === "string" &&
    value.name === value.name.trim() &&
    !collectionNameError(value.name) &&
    typeof value.intention === "string" &&
    !collectionIntentionError(value.intention) &&
    Array.isArray(value.topics) &&
    value.topics.length <= COLLECTION_LIMITS.topics &&
    value.topics.every((key) => typeof key === "string" && COLLECTION_TOPIC_MAP.has(key)) &&
    new Set(value.topics).size === value.topics.length &&
    instant(value.created_at) &&
    instant(value.updated_at) &&
    value.updated_at >= value.created_at
  );
}
function validCollections(value: unknown): value is TopicCollection[] {
  return (
    Array.isArray(value) &&
    value.length <= COLLECTION_LIMITS.collections &&
    value.every(validCollection) &&
    new Set(value.map((item) => item.id)).size === value.length &&
    new Set(value.map((item) => nameKey(item.name))).size === value.length
  );
}
function validOwner(value: unknown): value is CollectionOwner {
  return record(value) && keys(value, ["source", "id", "name", "created_at"]) && validCollectionOwner(value);
}
function boundedRaw(raw: string) {
  if (typeof raw !== "string" || collectionBytes(raw) > COLLECTION_LIMITS.bytes)
    throw new Error(
      `Collection data must be no larger than ${COLLECTION_LIMITS.bytes.toLocaleString("en-US")} UTF-8 bytes.`,
    );
}
export function collectionStorageKey(owner: CollectionOwner) {
  return `brainhub:topic-collections:v1:${collectionOwnerKey(owner)}`;
}
export function emptyCollectionBook(owner: CollectionOwner): CollectionBook {
  if (!validCollectionOwner(owner))
    throw new Error("Confirm the current profile before opening collections.");
  return {
    format: "brainhub-topic-collections-store",
    version: 1,
    owner: { ...owner },
    revision: 0,
    write_id: null,
    collections: [],
  };
}
export function parseCollectionBook(raw: string | null, owner: CollectionOwner): CollectionBook {
  if (raw === null) return emptyCollectionBook(owner);
  boundedRaw(raw);
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    throw new Error("Saved collection data is unreadable. It has not been changed.");
  }
  if (
    !record(value) ||
    !keys(value, ["format", "version", "owner", "revision", "write_id", "collections"]) ||
    value.format !== "brainhub-topic-collections-store" ||
    value.version !== 1 ||
    !validOwner(value.owner) ||
    !sameCollectionOwner(value.owner, owner) ||
    !Number.isSafeInteger(value.revision) ||
    (value.revision as number) < 0 ||
    (value.revision as number) > COLLECTION_LIMITS.revision ||
    !validCollections(value.collections) ||
    !(
      (value.revision === 0 && value.write_id === null && value.collections.length === 0) ||
      ((value.revision as number) > 0 && uuid(value.write_id))
    )
  )
    throw new Error(
      "Saved collection data does not match this profile or the supported schema. It has not been changed.",
    );
  return value as CollectionBook;
}
export function collectionSnapshot(book: CollectionBook) {
  // Fixed field order also detects equal-revision forks without trusting JSON property order.
  return JSON.stringify({
    format: book.format,
    version: book.version,
    owner: {
      source: book.owner.source,
      id: book.owner.id,
      name: book.owner.name,
      created_at: book.owner.created_at,
    },
    revision: book.revision,
    write_id: book.write_id,
    collections: book.collections.map((item) => ({
      id: item.id,
      name: item.name,
      intention: item.intention,
      topics: [...item.topics],
      created_at: item.created_at,
      updated_at: item.updated_at,
    })),
  });
}
export function collectionFromEditor(
  editor: { id: string; name: string; intention: string; topics: string[]; created_at: string },
  now: string,
): TopicCollection {
  const collection = {
    id: editor.id,
    name: editor.name.trim(),
    intention: editor.intention,
    topics: [...editor.topics],
    created_at: editor.created_at,
    updated_at: now < editor.created_at ? editor.created_at : now,
  };
  if (!validCollection(collection))
    throw new Error(
      collectionNameError(editor.name) ??
        collectionIntentionError(editor.intention) ??
        "Use distinct current topics and valid collection metadata.",
    );
  return collection;
}
export function changeCollectionBook(
  book: CollectionBook,
  operation: CollectionOperation,
  writeId: string,
): CollectionBook {
  parseCollectionBook(collectionSnapshot(book), book.owner);
  if (!uuid(writeId)) throw new Error("The collection write identifier is invalid.");
  if (book.revision >= COLLECTION_LIMITS.revision)
    throw new Error(
      "This collection revision has reached its supported limit. Export your collections before continuing.",
    );
  let collections = book.collections.map((item) => ({ ...item, topics: [...item.topics] }));
  if (operation.kind === "delete") {
    if (!collections.some((item) => item.id === operation.id))
      throw new CollectionConflict("That saved collection was already removed. Your editor has been kept.");
    collections = collections.filter((item) => item.id !== operation.id);
  } else if (operation.kind === "append") collections.push(...operation.collections);
  else if (operation.kind === "create") {
    if (collections.some((item) => item.id === operation.collection.id))
      throw new CollectionConflict("This collection identifier is already saved. Create a new copy instead.");
    collections.push(operation.collection);
  } else {
    if (!collections.some((item) => item.id === operation.collection.id))
      throw new CollectionConflict(
        "This saved collection was removed elsewhere. Save your editor as a new copy to keep it.",
      );
    collections = collections.map((item) =>
      item.id === operation.collection.id ? operation.collection : item,
    );
  }
  if (!validCollections(collections))
    throw new Error(
      "Use unique collection names, at most 20 collections and at most 30 distinct current topics in each collection.",
    );
  const next = {
    ...book,
    owner: { ...book.owner },
    revision: book.revision + 1,
    write_id: writeId,
    collections: collections.map((item) => ({ ...item, topics: [...item.topics] })),
  };
  if (collectionBytes(collectionSnapshot(next)) > COLLECTION_LIMITS.bytes)
    throw new Error(
      "The bounded collection storage limit would be exceeded. Export or shorten some intentions first.",
    );
  return next;
}
export function moveCollectionTopic(topics: readonly string[], key: string, position: number): string[] {
  if (!topics.includes(key) || !Number.isInteger(position) || position < 0 || position >= topics.length)
    throw new Error("Choose a valid topic position.");
  const next = topics.filter((item) => item !== key);
  next.splice(position, 0, key);
  return next;
}
export function exportCollectionArchive(book: CollectionBook, now: string): CollectionArchive {
  parseCollectionBook(collectionSnapshot(book), book.owner);
  if (!instant(now)) throw new Error("The export timestamp is invalid.");
  return {
    format: "brainhub-topic-collections",
    version: 1,
    owner: { ...book.owner },
    exported_at: now,
    collections: book.collections.map((item) => ({ ...item, topics: [...item.topics] })),
  };
}
export function parseCollectionArchive(raw: string, owner: CollectionOwner): CollectionArchive {
  boundedRaw(raw);
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    throw new Error("Paste a valid collection export JSON file. Nothing has been imported.");
  }
  if (
    !record(value) ||
    !keys(value, ["format", "version", "owner", "exported_at", "collections"]) ||
    value.format !== "brainhub-topic-collections" ||
    value.version !== 1 ||
    !validOwner(value.owner) ||
    !instant(value.exported_at) ||
    !validCollections(value.collections)
  )
    throw new Error(
      "The collection archive schema is invalid. Only canonical topic collections are supported; no learning records are imported.",
    );
  if (!sameCollectionOwner(value.owner, owner))
    throw new Error(
      "This archive belongs to another profile or API location. It will not be mixed into the current profile.",
    );
  return value as CollectionArchive;
}
export function planCollectionCopies(
  book: CollectionBook,
  archive: CollectionArchive,
  selectedIds: ReadonlySet<string>,
  ids: () => string,
  now: string,
): TopicCollection[] {
  if (!sameCollectionOwner(book.owner, archive.owner))
    throw new Error("Confirm the archive's matching profile before importing copies.");
  if (!selectedIds.size || [...selectedIds].some((id) => !archive.collections.some((item) => item.id === id)))
    throw new Error("Select at least one collection from this preview.");
  const names = new Set(book.collections.map((item) => nameKey(item.name))),
    copies: TopicCollection[] = [];
  for (const item of archive.collections)
    if (selectedIds.has(item.id)) {
      let name = item.name,
        suffix = 1;
      while (names.has(nameKey(name))) {
        const ending = ` (import ${suffix++})`;
        name = item.name.slice(0, COLLECTION_LIMITS.name - ending.length).trimEnd() + ending;
      }
      names.add(nameKey(name));
      copies.push({ ...item, id: ids(), name, topics: [...item.topics], created_at: now, updated_at: now });
    }
  changeCollectionBook(book, { kind: "append", collections: copies }, ids());
  return copies;
}
export function confirmedCollectionBookmarks(payload: unknown): { topics: string[]; excluded: number } {
  if (!record(payload) || !Array.isArray(payload.items) || payload.items.length > 1000)
    throw new Error("The confirmed bookmarks response is invalid.");
  const seen = new Set<string>(),
    topics: string[] = [];
  let excluded = 0;
  for (const row of payload.items) {
    if (
      !record(row) ||
      typeof row.roadmap_slug !== "string" ||
      typeof row.topic_slug !== "string" ||
      typeof row.bookmarked !== "boolean" ||
      !Number.isSafeInteger(row.revision) ||
      (row.revision as number) < 1 ||
      typeof row.available !== "boolean"
    )
      throw new Error("The confirmed bookmarks response is invalid.");
    const key = `${row.roadmap_slug}:${row.topic_slug}`;
    if (seen.has(key)) throw new Error("The confirmed bookmarks response contains duplicate topics.");
    seen.add(key);
    if (row.bookmarked) {
      if (
        row.available &&
        COLLECTION_TOPIC_MAP.has(key) &&
        row.study_url === COLLECTION_TOPIC_MAP.get(key)!.href
      )
        topics.push(key);
      else excluded += 1;
    }
  }
  return { topics, excluded };
}
