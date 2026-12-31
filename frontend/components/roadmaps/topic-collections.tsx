"use client";

import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { useClientReady } from "@/lib/use-client-ready";
import { useCurriculumIndex } from "@/lib/use-curriculum-index";
import { CollectionStudyLinks } from "@/components/roadmaps/collection-study-links";
import {
  collectionOwnerKey,
  fetchCollectionProfile,
  sameCollectionOwner,
  type CollectionOwner,
} from "@/lib/collection-profile";
import {
  browserCollectionLock,
  commitCollectionBook,
  readCollectionBook,
  type CollectionLock,
  type CollectionStorage,
} from "@/lib/collection-storage";
import {
  COLLECTION_LIMITS,
  COLLECTION_TOPICS,
  COLLECTION_TOPIC_MAP,
  CollectionConflict,
  collectionFromEditor,
  collectionIntentionError,
  collectionNameError,
  collectionSnapshot,
  collectionStorageKey,
  confirmedCollectionBookmarks,
  emptyCollectionBook,
  exportCollectionArchive,
  moveCollectionTopic,
  parseCollectionArchive,
  planCollectionCopies,
  type CollectionArchive,
  type CollectionBook,
  type CollectionOperation,
  type TopicCollection,
} from "@/lib/topic-collections";

export type CollectionServices = {
  profile: () => Promise<CollectionOwner>;
  bookmarks: () => Promise<unknown>;
  storage: () => CollectionStorage;
  lock: CollectionLock;
  coordinated: () => boolean;
};
const SERVICES: CollectionServices = {
  profile: fetchCollectionProfile,
  bookmarks: () => api.topicBookmarks(),
  storage: () => window.localStorage,
  lock: browserCollectionLock,
  coordinated: () => Boolean(navigator.locks?.request),
};
type Editor = {
  owner: CollectionOwner;
  mode: "create" | "replace";
  id: string;
  created_at: string;
  name: string;
  intention: string;
  topics: string[];
  base: string;
  clean: string;
  version: number;
};
type ImportPreview = { archive: CollectionArchive; ownerKey: string; sourceVersion: number };
type ImportReview = {
  ownerKey: string;
  sourceVersion: number;
  selection: string;
  expected: string;
  copies: TopicCollection[];
};
const INPUT =
  "min-h-11 w-full min-w-0 rounded-lg border border-[#3b526d] bg-[#091421] px-3 py-2 text-base text-white outline-offset-4 focus:outline-2 focus:outline-[#8ccfff]";
const fields = (value: Pick<TopicCollection, "name" | "intention" | "topics">) =>
  JSON.stringify([value.name, value.intention, value.topics]);
const message = (error: unknown) => {
  if (typeof DOMException !== "undefined" && error instanceof DOMException) {
    return error.name === "QuotaExceededError"
      ? "Browser collection storage is full. Export your unsaved editor, then remove an unneeded saved collection or shorten its intention before retrying. Your raw editor is intact."
      : error.message || "Browser storage is unavailable. Your editor has been kept.";
  }
  return error instanceof Error
    ? error.message
    : "The operation could not be confirmed. Your editor has been kept.";
};
function download(name: string, raw: string) {
  const url = URL.createObjectURL(new Blob([raw], { type: "application/json;charset=utf-8" })),
    anchor = document.createElement("a");
  try {
    anchor.href = url;
    anchor.download = name;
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
        : reject(new Error("The file is not readable text."));
    reader.onerror = () => reject(new Error("The file could not be read. Your existing input is intact."));
    reader.readAsText(file);
  });
}

export function TopicCollections({ services = SERVICES }: { services?: CollectionServices }) {
  const ready = useClientReady();
  return ready ? (
    <CollectionWorkspace services={services} />
  ) : (
    <p className="panel p-6" role="status">
      Loading device collections…
    </p>
  );
}

function CollectionWorkspace({ services }: { services: CollectionServices }) {
  const availability = useCurriculumIndex();
  const [owner, setOwner] = useState<CollectionOwner | null>(null),
    [book, setBook] = useState<CollectionBook | null>(null),
    [profileLoading, setProfileLoading] = useState(true),
    [profileError, setProfileError] = useState<string | null>(null),
    [storageError, setStorageError] = useState<string | null>(null);
  const [editor, setEditor] = useState<Editor | null>(null),
    [pendingOpen, setPendingOpen] = useState<string | null>(null),
    [conflict, setConflict] = useState(false),
    [reviewBook, setReviewBook] = useState<CollectionBook | null>(null),
    [deleteId, setDeleteId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState<string | null>(null),
    [announcement, setAnnouncement] = useState("");
  const [query, setQuery] = useState(""),
    [selectedTopic, setSelectedTopic] = useState("");
  const [bookmarkTopics, setBookmarkTopics] = useState<string[]>([]),
    [bookmarkOwner, setBookmarkOwner] = useState<string | null>(null),
    [bookmarkLoading, setBookmarkLoading] = useState(false),
    [bookmarkError, setBookmarkError] = useState<string | null>(null),
    [bookmarkSelected, setBookmarkSelected] = useState<Set<string>>(() => new Set()),
    [bookmarkExcluded, setBookmarkExcluded] = useState(0);
  const [raw, setRaw] = useState(""),
    [sourceVersion, setSourceVersion] = useState(0),
    [fileLoading, setFileLoading] = useState(false),
    [importError, setImportError] = useState<string | null>(null),
    [preview, setPreview] = useState<ImportPreview | null>(null),
    [selectedImports, setSelectedImports] = useState<Set<string>>(() => new Set()),
    [importReview, setImportReview] = useState<ImportReview | null>(null);
  const mounted = useRef(true),
    generation = useRef(0),
    fileGeneration = useRef(0),
    bookmarkGeneration = useRef(0),
    busyRef = useRef(false),
    confirmedRef = useRef(false),
    storageErrorRef = useRef<string | null>(null),
    ownerRef = useRef<CollectionOwner | null>(null),
    bookRef = useRef<CollectionBook | null>(null),
    availabilityRef = useRef(availability);
  useLayoutEffect(() => {
    availabilityRef.current = availability;
  }, [availability]);
  const publishBook = useCallback((next: CollectionBook) => {
    bookRef.current = next;
    setBook(next);
  }, []);
  const refresh = useCallback(async () => {
    const request = ++generation.current;
    confirmedRef.current = false;
    setProfileLoading(true);
    try {
      const current = await services.profile();
      if (!mounted.current || request !== generation.current) return;
      const changed = ownerRef.current && !sameCollectionOwner(ownerRef.current, current);
      ownerRef.current = current;
      setOwner(current);
      setProfileError(null);
      if (changed) {
        bookRef.current = null;
        setBook(null);
        bookmarkGeneration.current += 1;
        setBookmarkLoading(false);
        setBookmarkOwner(null);
        setBookmarkError("The profile changed. Load this profile's confirmed bookmarks before using them.");
      }
      try {
        const next = readCollectionBook(services.storage(), current);
        publishBook(next);
        storageErrorRef.current = null;
        setStorageError(null);
        confirmedRef.current = true;
      } catch (failure) {
        storageErrorRef.current = message(failure);
        setStorageError(message(failure));
      }
    } catch (failure) {
      if (mounted.current && request === generation.current) setProfileError(message(failure));
    } finally {
      if (mounted.current && request === generation.current) setProfileLoading(false);
    }
  }, [services, publishBook]);
  useEffect(() => {
    mounted.current = true;
    queueMicrotask(() => {
      if (mounted.current) void refresh();
    });
    return () => {
      mounted.current = false;
      confirmedRef.current = false;
      generation.current += 1;
      fileGeneration.current += 1;
      bookmarkGeneration.current += 1;
    };
  }, [refresh]);
  useEffect(() => {
    const changed = (event: StorageEvent) => {
      if (ownerRef.current && (event.key === null || event.key === collectionStorageKey(ownerRef.current)))
        void refresh();
    };
    window.addEventListener("storage", changed);
    return () => window.removeEventListener("storage", changed);
  }, [refresh]);
  function writeReady(expected: CollectionOwner) {
    const current = availabilityRef.current;
    return (
      mounted.current &&
      confirmedRef.current &&
      !storageErrorRef.current &&
      ownerRef.current &&
      sameCollectionOwner(ownerRef.current, expected) &&
      current.authoredKeys !== null &&
      !current.loading &&
      !current.error &&
      services.coordinated()
    );
  }
  const available = Boolean(
    owner &&
    book &&
    !profileLoading &&
    !profileError &&
    !storageError &&
    !availability.loading &&
    !availability.error &&
    availability.authoredKeys &&
    services.coordinated(),
  );
  const editorMatches = Boolean(editor && owner && sameCollectionOwner(editor.owner, owner));
  const dirty = Boolean(
    editor &&
    (editor.mode === "create"
      ? editor.name || editor.intention || editor.topics.length
      : fields(editor) !== editor.clean),
  );
  const editorError = editor
    ? (collectionNameError(editor.name) ?? collectionIntentionError(editor.intention))
    : null;
  const label = (key: string) =>
    availability.loading || availability.error || availability.authoredKeys === null
      ? "Availability unconfirmed"
      : availability.authoredKeys.has(key)
        ? "Authored lesson"
        : "Curriculum outline";
  const topicLine = (key: string) => {
    const topic = COLLECTION_TOPIC_MAP.get(key)!;
    return `${topic.roadmapTitle} · Stage ${topic.stageIndex + 1} · ${topic.topicTitle}`;
  };
  function patchEditor(update: Partial<Pick<Editor, "name" | "intention" | "topics">>) {
    setEditor((current) => (current ? { ...current, ...update, version: current.version + 1 } : current));
    setReviewBook(null);
    setError(null);
  }
  function openEditor(id: string) {
    const currentOwner = ownerRef.current,
      currentBook = bookRef.current;
    if (!currentOwner || !currentBook || !writeReady(currentOwner)) return;
    const saved = id === "new" ? null : currentBook.collections.find((item) => item.id === id);
    if (id !== "new" && !saved) return;
    const value = saved ?? {
      id: crypto.randomUUID(),
      name: "",
      intention: "",
      topics: [],
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    setEditor({
      owner: currentOwner,
      mode: saved ? "replace" : "create",
      ...value,
      topics: [...value.topics],
      base: collectionSnapshot(currentBook),
      clean: fields(value),
      version: 0,
    });
    setPendingOpen(null);
    setConflict(false);
    setReviewBook(null);
    setError(null);
    setQuery("");
    setSelectedTopic("");
  }
  function requestEditor(id: string) {
    if (dirty) {
      setPendingOpen(id);
      return;
    }
    openEditor(id);
  }
  async function perform(
    operation: CollectionOperation,
    expected: string,
    expectedOwner: CollectionOwner,
    onSaved?: (next: CollectionBook) => void,
  ) {
    if (busyRef.current || !writeReady(expectedOwner)) {
      setError(
        "Saving needs confirmed profile, availability and coordinated browser storage. Your editor is intact.",
      );
      return;
    }
    busyRef.current = true;
    setBusy(true);
    setError(null);
    try {
      const next = await commitCollectionBook({
        owner: expectedOwner,
        expectedSnapshot: expected,
        operation,
        storage: services.storage(),
        lock: services.lock,
        verifyOwner: services.profile,
        isCurrent: () => Boolean(writeReady(expectedOwner)),
      });
      if (!mounted.current) return;
      ownerRef.current = next.owner;
      setOwner(next.owner);
      publishBook(next);
      setConflict(false);
      setReviewBook(null);
      setAnnouncement("Device collections saved. No learning credit or mastery changed.");
      setEditor((current) => {
        if (!current || !sameCollectionOwner(current.owner, next.owner) || current.base !== expected)
          return current;
        const touches =
          operation.kind === "create" || operation.kind === "replace"
            ? operation.collection.id === current.id
            : operation.kind === "delete"
              ? operation.id === current.id
              : false;
        return touches ? current : { ...current, base: collectionSnapshot(next) };
      });
      onSaved?.(next);
    } catch (failure) {
      if (mounted.current) {
        setError(message(failure));
        if (failure instanceof CollectionConflict) setConflict(true);
        void refresh();
      }
    } finally {
      busyRef.current = false;
      if (mounted.current) setBusy(false);
    }
  }
  function saveEditor(base = editor?.base, asCopy = false) {
    if (!editor || !base || editorError) return;
    const captured = editor,
      id = asCopy ? crypto.randomUUID() : editor.id,
      now = new Date().toISOString();
    try {
      const collection = collectionFromEditor(
        { ...editor, id, created_at: asCopy ? now : editor.created_at },
        now,
      );
      void perform({ kind: asCopy ? "create" : editor.mode, collection }, base, editor.owner, (next) =>
        setEditor((current) => {
          if (!current || current.id !== captured.id) return current;
          if (current.version === captured.version)
            return {
              ...current,
              ...collection,
              mode: "replace",
              base: collectionSnapshot(next),
              clean: fields(collection),
            };
          return {
            ...current,
            id: collection.id,
            created_at: collection.created_at,
            mode: "replace",
            base: collectionSnapshot(next),
            clean: fields(collection),
          };
        }),
      );
    } catch (failure) {
      setError(message(failure));
    }
  }
  function addTopic(key: string) {
    if (
      !editor ||
      !COLLECTION_TOPIC_MAP.has(key) ||
      editor.topics.includes(key) ||
      editor.topics.length >= COLLECTION_LIMITS.topics
    )
      return;
    patchEditor({ topics: [...editor.topics, key] });
    setSelectedTopic("");
    setAnnouncement(`Added ${COLLECTION_TOPIC_MAP.get(key)!.topicTitle} to the unsaved editor.`);
  }
  function moveTopic(key: string, position: number) {
    if (!editor) return;
    patchEditor({ topics: moveCollectionTopic(editor.topics, key, position) });
    setAnnouncement(`${COLLECTION_TOPIC_MAP.get(key)!.topicTitle} moved to position ${position + 1}.`);
  }
  async function loadBookmarks() {
    const captured = ownerRef.current;
    if (!captured || !available) return;
    const request = ++bookmarkGeneration.current;
    setBookmarkLoading(true);
    setBookmarkError(null);
    setBookmarkOwner(null);
    try {
      const before = await services.profile();
      if (!sameCollectionOwner(before, captured))
        throw new Error("The profile changed before bookmark loading. Refresh collections.");
      const payload = await services.bookmarks();
      const after = await services.profile();
      if (
        !sameCollectionOwner(before, after) ||
        !ownerRef.current ||
        !sameCollectionOwner(after, ownerRef.current)
      )
        throw new Error("The profile changed during bookmark loading. No topics were added.");
      const confirmed = confirmedCollectionBookmarks(payload);
      if (mounted.current && request === bookmarkGeneration.current) {
        setBookmarkTopics(confirmed.topics);
        setBookmarkOwner(collectionOwnerKey(after));
        setBookmarkExcluded(confirmed.excluded);
        setBookmarkSelected(new Set());
      }
    } catch (failure) {
      if (mounted.current && request === bookmarkGeneration.current) {
        setBookmarkError(message(failure));
        void refresh();
      }
    } finally {
      if (mounted.current && request === bookmarkGeneration.current) setBookmarkLoading(false);
    }
  }
  function updateRaw(value: string) {
    fileGeneration.current += 1;
    setFileLoading(false);
    setRaw(value);
    setSourceVersion((version) => version + 1);
    setImportError(null);
    setImportReview(null);
  }
  async function chooseFile(file: File | undefined) {
    if (!file) return;
    const request = ++fileGeneration.current;
    setFileLoading(true);
    setImportReview(null);
    try {
      if (file.size > COLLECTION_LIMITS.bytes)
        throw new Error("That file exceeds the bounded collection import size.");
      const text = await readFile(file);
      if (mounted.current && request === fileGeneration.current) {
        setRaw(text);
        setSourceVersion((version) => version + 1);
        setImportError(null);
      }
    } catch (failure) {
      if (mounted.current && request === fileGeneration.current) setImportError(message(failure));
    } finally {
      if (mounted.current && request === fileGeneration.current) setFileLoading(false);
    }
  }
  function previewImport() {
    if (!owner || !available || fileLoading) return;
    try {
      const archive = parseCollectionArchive(raw, owner);
      setPreview({ archive, ownerKey: collectionOwnerKey(owner), sourceVersion });
      setSelectedImports(new Set());
      setImportReview(null);
      setImportError(null);
    } catch (failure) {
      setImportError(message(failure));
    }
  }
  function reviewImport() {
    if (
      !owner ||
      !book ||
      !preview ||
      !available ||
      preview.sourceVersion !== sourceVersion ||
      preview.ownerKey !== collectionOwnerKey(owner)
    )
      return;
    try {
      const copies = planCollectionCopies(
        book,
        preview.archive,
        selectedImports,
        () => crypto.randomUUID(),
        new Date().toISOString(),
      );
      setImportReview({
        ownerKey: collectionOwnerKey(owner),
        sourceVersion,
        selection: [...selectedImports].sort().join("|"),
        expected: collectionSnapshot(book),
        copies,
      });
      setImportError(null);
    } catch (failure) {
      setImportError(message(failure));
    }
  }
  const reviewCurrent = Boolean(
    owner &&
    book &&
    importReview &&
    importReview.ownerKey === collectionOwnerKey(owner) &&
    importReview.sourceVersion === sourceVersion &&
    importReview.selection === [...selectedImports].sort().join("|") &&
    importReview.expected === collectionSnapshot(book),
  );
  const matchesBookmarks = Boolean(
    editor && bookmarkOwner === collectionOwnerKey(editor.owner) && editorMatches && !bookmarkError,
  );
  const filtered = COLLECTION_TOPICS.filter(
    (topic) =>
      !query.trim() ||
      `${topic.roadmapTitle} ${topic.topicTitle} ${topic.stageTitle}`
        .toLocaleLowerCase("en-US")
        .includes(query.trim().toLocaleLowerCase("en-US")),
  );
  return (
    <div className="space-y-6">
      <section className="panel p-5 sm:p-7" aria-label="Collection profile and storage">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-semibold">Collections on this device</h2>
          <button
            className="btn min-h-11"
            type="button"
            disabled={profileLoading || busy}
            onClick={() => {
              availability.refresh();
              void refresh();
            }}
          >
            Refresh profile, availability and saved collections
          </button>
        </div>
        <p className="mt-3 text-sm leading-7 text-[#acc1d9]">
          These named topic lists and intentions stay in this browser for the confirmed profile. They do not
          sync to the server, record study time, complete lessons or grant mastery. Export a backup before
          clearing browser data.
        </p>
        {owner ? (
          <p className="mt-3 break-words text-sm text-[#c5d8ed]">
            {profileLoading || profileError ? "Last confirmed profile" : "Confirmed profile"}:{" "}
            {owner.name || "Local learner"} · #{owner.id} · {new URL(owner.source).host}
          </p>
        ) : null}
        {profileLoading ? (
          <p className="mt-3 text-sm text-[#91a4bb]" role="status">
            Confirming profile and saved device collections…
          </p>
        ) : null}
        {profileError || storageError ? (
          <p role="alert" className="mt-3 text-sm leading-7 text-[#e3be9d]">
            {profileError ?? storageError} Saved lists are read-only; your unsaved editor and import preview
            are preserved. Any list shown is the last acknowledged snapshot, not a successful refresh.
          </p>
        ) : null}
        {availability.error ? (
          <p role="alert" className="mt-3 text-sm leading-7 text-[#e3be9d]">
            Lesson availability is unconfirmed. {availability.error} Saved lists are read-only until a refresh
            succeeds.
          </p>
        ) : availability.loading ? (
          <p role="status" className="mt-3 text-sm text-[#91a4bb]">
            Confirming authored lessons versus curriculum outlines…
          </p>
        ) : null}
        {!services.coordinated() ? (
          <p role="alert" className="mt-3 text-sm leading-7 text-[#e3be9d]">
            Browser storage write coordination is unavailable. Saved collections are read-only; valid unsaved
            collections can still be exported.
          </p>
        ) : null}
        {error ? (
          <p role="alert" className="mt-3 text-sm leading-7 text-[#ffc3ae]">
            {error}
          </p>
        ) : null}
        <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">
          {announcement}
        </p>
      </section>
      <section className="panel p-5 sm:p-7" aria-labelledby="collection-list-title">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="collection-list-title" className="text-2xl font-semibold">
            Saved collections{book ? ` (${book.collections.length}/${COLLECTION_LIMITS.collections})` : ""}
          </h2>
          <button
            type="button"
            className="btn btn-primary min-h-11"
            disabled={!available || busy || (book?.collections.length ?? 20) >= 20}
            onClick={() => requestEditor("new")}
          >
            New collection
          </button>
          <button
            type="button"
            className="btn min-h-11"
            disabled={!book}
            onClick={() => {
              try {
                if (book)
                  download(
                    "brainhub-topic-collections.json",
                    JSON.stringify(exportCollectionArchive(book, new Date().toISOString()), null, 2),
                  );
              } catch (failure) {
                setError(message(failure));
              }
            }}
          >
            Export shown saved collections
          </button>
        </div>
        {book ? (
          book.collections.length ? (
            <ul className="mt-5 space-y-4">
              {book.collections.map((item) => (
                <li key={item.id} className="min-w-0 rounded-xl border border-[#2b3d55] p-4">
                  <h3 className="break-words text-lg font-semibold [overflow-wrap:anywhere]">{item.name}</h3>
                  <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-7 text-[#a9bfd8] [overflow-wrap:anywhere]">
                    {item.intention || "No learner intention added yet."}
                  </p>
                  <p className="mt-2 text-xs text-[#91a4bb]">
                    {item.topics.length} ordered topics · device only
                  </p>
                  <ol className="mt-3 list-inside list-decimal space-y-2">
                    {item.topics.map((key) => (
                      <li key={key} className="min-w-0 text-sm leading-7">
                        <Link
                          href={COLLECTION_TOPIC_MAP.get(key)!.href}
                          className="text-[#9bcfff] underline underline-offset-4"
                        >
                          {topicLine(key)}
                        </Link>
                        <span className="ml-2 text-xs text-[#9aacc2]">{label(key)}</span>
                      </li>
                    ))}
                  </ol>
                  <CollectionStudyLinks topics={item.topics} authoredKeys={availability.authoredKeys} />
                  <div className="mt-4 flex flex-wrap gap-3">
                    <button
                      className="btn min-h-11"
                      type="button"
                      disabled={!available || busy}
                      onClick={() => requestEditor(item.id)}
                    >
                      Edit {item.name}
                    </button>
                    <button
                      className="btn min-h-11"
                      type="button"
                      disabled={!available || busy}
                      onClick={() => setDeleteId(item.id)}
                    >
                      Review deletion of {item.name}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 text-sm text-[#a9bfd8]">
              No collections are saved for this confirmed profile on this device.
            </p>
          )
        ) : (
          <p className="mt-4 text-sm text-[#a9bfd8]">
            Saved collections have not been confirmed. An unavailable store is not treated as empty.
          </p>
        )}
      </section>
      {pendingOpen ? (
        <section className="panel p-5" aria-label="Unsaved collection editor">
          <h2 className="text-lg font-semibold">Your editor has unsaved changes</h2>
          <p className="mt-2 text-sm leading-7 text-[#a9bfd8]">
            Keep working, export the current editor, or explicitly discard it before opening another
            collection.
          </p>
          <div className="mt-3 flex flex-wrap gap-3">
            <button className="btn min-h-11" type="button" onClick={() => setPendingOpen(null)}>
              Keep editing
            </button>
            <button
              className="btn min-h-11"
              type="button"
              disabled={!available || busy}
              onClick={() => openEditor(pendingOpen)}
            >
              Discard edits and open selected collection
            </button>
          </div>
        </section>
      ) : null}
      {deleteId && book?.collections.some((item) => item.id === deleteId) ? (
        <section className="panel p-5" aria-label="Review collection deletion">
          <h2 className="text-lg font-semibold">
            Delete {book.collections.find((item) => item.id === deleteId)!.name} from this device?
          </h2>
          <p className="mt-2 text-sm leading-7 text-[#a9bfd8]">
            This removes the saved list and intention, not topics or learning records. Any open unsaved editor
            stays available. Export a backup first if needed.
          </p>
          <div className="mt-3 flex flex-wrap gap-3">
            <button
              className="btn min-h-11"
              type="button"
              disabled={!available || busy || !owner}
              onClick={() => {
                if (owner && book)
                  void perform({ kind: "delete", id: deleteId }, collectionSnapshot(book), owner, () =>
                    setDeleteId(null),
                  );
              }}
            >
              Delete this saved collection
            </button>
            <button className="btn min-h-11" type="button" onClick={() => setDeleteId(null)}>
              Cancel deletion
            </button>
          </div>
        </section>
      ) : null}
      {editor ? (
        <section className="panel min-w-0 p-5 sm:p-7" aria-labelledby="collection-editor-title">
          <h2 id="collection-editor-title" className="text-2xl font-semibold">
            Collection editor
          </h2>
          <p className="mt-2 text-sm leading-7 text-[#a9bfd8]">
            Unsaved editor for {editor.owner.name} · {dirty ? "unsaved changes" : "saved version"}. Refreshing
            lists or previewing an import does not replace this editor.
          </p>
          {!editorMatches ? (
            <p role="alert" className="mt-3 text-sm leading-7 text-[#ffc3ae]">
              This editor belongs to the previous confirmed profile. It is preserved here and cannot be saved
              into the current profile. Export it or explicitly discard it before opening a current-profile
              collection.
            </p>
          ) : null}
          <label className="mt-5 block text-sm" htmlFor="collection-name">
            Collection name
          </label>
          <input
            id="collection-name"
            className={`${INPUT} mt-2`}
            value={editor.name}
            maxLength={COLLECTION_LIMITS.name}
            onChange={(event) => patchEditor({ name: event.target.value })}
            aria-invalid={Boolean(collectionNameError(editor.name))}
            aria-describedby={collectionNameError(editor.name) ? "collection-name-error" : undefined}
          />
          {collectionNameError(editor.name) ? (
            <p id="collection-name-error" className="mt-2 text-xs text-[#ffc3ae]">
              {collectionNameError(editor.name)}
            </p>
          ) : null}
          <label className="mt-5 block text-sm" htmlFor="collection-intention">
            Your intention for this collection
          </label>
          <textarea
            id="collection-intention"
            className={`${INPUT} mt-2`}
            rows={3}
            value={editor.intention}
            maxLength={COLLECTION_LIMITS.intention}
            onChange={(event) => patchEditor({ intention: event.target.value })}
            aria-invalid={Boolean(collectionIntentionError(editor.intention))}
            aria-describedby={
              collectionIntentionError(editor.intention)
                ? "collection-intention-help collection-intention-error"
                : "collection-intention-help"
            }
          />
          <p id="collection-intention-help" className="mt-1 text-xs leading-6 text-[#91a4bb]">
            For example: connect conditional probability to linear models before studying stochastic
            processes. This is your plan, not assessed learning evidence.
          </p>
          {collectionIntentionError(editor.intention) ? (
            <p id="collection-intention-error" className="mt-2 text-xs text-[#ffc3ae]">
              {collectionIntentionError(editor.intention)}
            </p>
          ) : null}
          <div className="mt-5 grid gap-3 sm:grid-cols-[1fr_auto]">
            <label className="text-sm">
              Find canonical topics
              <input
                className={`${INPUT} mt-2`}
                value={query}
                maxLength={200}
                onChange={(event) => setQuery(event.target.value)}
              />
            </label>
            <p className="self-end pb-2 text-sm text-[#91a4bb]">
              {filtered.length} of {COLLECTION_TOPICS.length} topics
            </p>
          </div>
          <label className="mt-3 block text-sm" htmlFor="collection-topic">
            Topic to add
          </label>
          <select
            id="collection-topic"
            className={`${INPUT} mt-2`}
            value={selectedTopic}
            onChange={(event) => setSelectedTopic(event.target.value)}
          >
            <option value="">Choose a topic</option>
            {filtered.map((topic) => (
              <option value={topic.key} key={topic.key} disabled={editor.topics.includes(topic.key)}>
                {topicLine(topic.key)} · {label(topic.key)}
              </option>
            ))}
          </select>
          <button
            className="btn mt-3 min-h-11"
            type="button"
            disabled={!available || !editorMatches || !selectedTopic || editor.topics.length >= 30 || busy}
            onClick={() => addTopic(selectedTopic)}
          >
            Add selected topic
          </button>
          <h3 className="mt-6 text-lg font-semibold">Ordered topics ({editor.topics.length}/30)</h3>
          <ol className="mt-3 space-y-3" aria-label="Collection topic order">
            {editor.topics.map((key, index) => (
              <li key={key} className="min-w-0 rounded-lg border border-[#2b3d55] p-3">
                <Link
                  className="text-sm leading-7 text-[#9bcfff] underline underline-offset-4"
                  href={COLLECTION_TOPIC_MAP.get(key)!.href}
                >
                  {index + 1}. {topicLine(key)}
                </Link>
                <p className="mt-1 text-xs text-[#91a4bb]">{label(key)}</p>
                <div className="mt-2 flex flex-wrap items-center gap-3">
                  <button
                    className="btn min-h-11"
                    type="button"
                    disabled={!available || !editorMatches || index === 0 || busy}
                    aria-label={`Move ${COLLECTION_TOPIC_MAP.get(key)!.topicTitle} earlier`}
                    onClick={() => moveTopic(key, index - 1)}
                  >
                    Move earlier
                  </button>
                  <button
                    className="btn min-h-11"
                    type="button"
                    disabled={!available || !editorMatches || index === editor.topics.length - 1 || busy}
                    aria-label={`Move ${COLLECTION_TOPIC_MAP.get(key)!.topicTitle} later`}
                    onClick={() => moveTopic(key, index + 1)}
                  >
                    Move later
                  </button>
                  <label className="text-xs">
                    Position
                    <select
                      className="input ml-2 min-h-11"
                      aria-label={`Position for ${COLLECTION_TOPIC_MAP.get(key)!.topicTitle}`}
                      value={index}
                      disabled={!available || !editorMatches || busy}
                      onChange={(event) => moveTopic(key, Number(event.target.value))}
                    >
                      {editor.topics.map((_, position) => (
                        <option value={position} key={position}>
                          {position + 1}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    className="btn min-h-11"
                    type="button"
                    disabled={!available || !editorMatches || busy}
                    aria-label={`Remove ${COLLECTION_TOPIC_MAP.get(key)!.topicTitle} from editor`}
                    onClick={() => patchEditor({ topics: editor.topics.filter((item) => item !== key) })}
                  >
                    Remove topic
                  </button>
                </div>
              </li>
            ))}
          </ol>
          <details className="mt-5 rounded-lg border border-[#2b3d55] p-4">
            <summary className="min-h-11 cursor-pointer font-medium">
              Add from confirmed owned bookmarks
            </summary>
            <p className="mt-2 text-sm leading-7 text-[#a9bfd8]">
              Optional read-only bookmark loading checks the profile before and after the request. Adding here
              does not change server bookmarks.
            </p>
            <button
              className="btn mt-3 min-h-11"
              type="button"
              disabled={!available || !editorMatches || bookmarkLoading || busy}
              onClick={() => void loadBookmarks()}
            >
              {bookmarkLoading ? "Confirming bookmarks…" : "Load confirmed bookmarks"}
            </button>
            {bookmarkError ? (
              <p role="alert" className="mt-2 text-sm text-[#ffc3ae]">
                {bookmarkError}
              </p>
            ) : null}
            {bookmarkTopics.length ? (
              <>
                <p className="mt-3 text-xs text-[#91a4bb]">
                  {matchesBookmarks
                    ? "Confirmed for this editor profile."
                    : "Previous bookmark list is read-only until this profile is confirmed again."}{" "}
                  {bookmarkExcluded} unsupported or unavailable saved topics excluded.
                </p>
                <ul className="mt-3 space-y-2">
                  {bookmarkTopics.map((key) => (
                    <li key={key}>
                      <label className="inline-flex min-h-11 items-center gap-3 text-sm">
                        <input
                          type="checkbox"
                          className="h-5 w-5 shrink-0"
                          checked={bookmarkSelected.has(key)}
                          disabled={!matchesBookmarks || !available || editor.topics.includes(key)}
                          onChange={(event) =>
                            setBookmarkSelected((current) => {
                              const next = new Set(current);
                              if (event.target.checked) next.add(key);
                              else next.delete(key);
                              return next;
                            })
                          }
                        />
                        {topicLine(key)}
                      </label>
                    </li>
                  ))}
                </ul>
                <button
                  className="btn mt-3 min-h-11"
                  type="button"
                  disabled={
                    !matchesBookmarks ||
                    !available ||
                    busy ||
                    !bookmarkSelected.size ||
                    editor.topics.length +
                      [...bookmarkSelected].filter((key) => !editor.topics.includes(key)).length >
                      30
                  }
                  onClick={() => {
                    patchEditor({
                      topics: [
                        ...editor.topics,
                        ...bookmarkTopics.filter(
                          (key) => bookmarkSelected.has(key) && !editor.topics.includes(key),
                        ),
                      ],
                    });
                    setBookmarkSelected(new Set());
                  }}
                >
                  Add selected bookmarked topics to editor
                </button>
              </>
            ) : bookmarkOwner ? (
              <p className="mt-3 text-sm text-[#91a4bb]">
                No supported bookmarked topics were returned for this profile.
              </p>
            ) : null}
          </details>
          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="button"
              className="btn btn-primary min-h-11"
              disabled={!available || !editorMatches || busy || Boolean(editorError) || !dirty || conflict}
              onClick={() => saveEditor()}
            >
              {busy ? "Confirming and saving…" : "Save collection on this device"}
            </button>
            <button
              type="button"
              className="btn min-h-11"
              disabled={Boolean(editorError)}
              onClick={() => {
                try {
                  const collection = collectionFromEditor(editor, new Date().toISOString()),
                    draftBook = changeForExport(editor.owner, collection);
                  download(
                    "brainhub-unsaved-topic-collection.json",
                    JSON.stringify(exportCollectionArchive(draftBook, new Date().toISOString()), null, 2),
                  );
                } catch (failure) {
                  setError(message(failure));
                }
              }}
            >
              Export unsaved collection
            </button>
          </div>
          {conflict ? (
            <section
              className="mt-5 rounded-xl border border-[#75603b] p-4"
              aria-label="Review collection conflict"
            >
              <h3 className="font-semibold">Review before replacing a saved version</h3>
              <p className="mt-2 text-sm leading-7 text-[#e2cba6]">
                Your raw editor is intact. Refreshing does not authorize an overwrite. Review the current
                saved state, then explicitly choose your edits or its saved version.
              </p>
              <button
                className="btn mt-3 min-h-11"
                type="button"
                disabled={!available || !editorMatches || busy}
                onClick={() => setReviewBook(book)}
              >
                Review current saved state
              </button>
              {reviewBook ? (
                <>
                  <p className="mt-3 text-sm leading-7 text-[#b8cce3]">
                    Current saved name:{" "}
                    {reviewBook.collections.find((item) => item.id === editor.id)?.name ??
                      "This collection was removed."}
                  </p>
                  <p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-[#a9bfd8]">
                    {reviewBook.collections.find((item) => item.id === editor.id)?.intention}
                  </p>
                  <ol className="mt-2 list-inside list-decimal text-sm leading-7">
                    {reviewBook.collections
                      .find((item) => item.id === editor.id)
                      ?.topics.map((key) => (
                        <li key={key}>{topicLine(key)}</li>
                      ))}
                  </ol>
                  <div className="mt-3 flex flex-wrap gap-3">
                    <button
                      className="btn min-h-11"
                      type="button"
                      disabled={
                        !available ||
                        busy ||
                        Boolean(editorError) ||
                        !editorMatches ||
                        collectionSnapshot(reviewBook) !== (book ? collectionSnapshot(book) : "")
                      }
                      onClick={() =>
                        saveEditor(
                          collectionSnapshot(reviewBook),
                          !reviewBook.collections.some((item) => item.id === editor.id),
                        )
                      }
                    >
                      {reviewBook.collections.some((item) => item.id === editor.id)
                        ? "Save my edits using this reviewed version"
                        : "Save my editor as a new collection copy"}
                    </button>
                    {reviewBook.collections.some((item) => item.id === editor.id) ? (
                      <button
                        className="btn min-h-11"
                        type="button"
                        disabled={!available || busy}
                        onClick={() => openEditor(editor.id)}
                      >
                        Discard my edits and use the saved version
                      </button>
                    ) : null}
                  </div>
                </>
              ) : null}
            </section>
          ) : null}
        </section>
      ) : null}
      <section className="panel min-w-0 p-5 sm:p-7" aria-labelledby="collection-import-title">
        <h2 id="collection-import-title" className="text-2xl font-semibold">
          Review a collection import
        </h2>
        <p className="mt-3 text-sm leading-7 text-[#a9bfd8]">
          Use an export for this same confirmed profile and API location. Select collections, review the new
          copies, then import explicitly. Existing collections are never replaced; no scores, notes, bookmarks
          or learning records are imported.
        </p>
        <label className="mt-4 block text-sm" htmlFor="collection-file">
          Collection JSON file
        </label>
        <input
          id="collection-file"
          className="mt-2 block min-h-11 max-w-full text-sm"
          type="file"
          accept=".json,application/json"
          onChange={(event) => void chooseFile(event.target.files?.[0])}
        />
        <label className="mt-4 block text-sm" htmlFor="collection-import-raw">
          Collection export JSON
        </label>
        <textarea
          id="collection-import-raw"
          className={`${INPUT} mt-2 font-mono text-sm`}
          rows={6}
          maxLength={COLLECTION_LIMITS.bytes}
          value={raw}
          onChange={(event) => updateRaw(event.target.value)}
        />
        {fileLoading ? (
          <p role="status" className="mt-2 text-sm text-[#91a4bb]">
            Reading the selected local file…
          </p>
        ) : null}
        <button
          className="btn mt-3 min-h-11"
          type="button"
          disabled={!available || busy || fileLoading || !raw.trim()}
          onClick={previewImport}
        >
          Preview collection import
        </button>
        {importError ? (
          <p role="alert" className="mt-3 text-sm text-[#ffc3ae]">
            {importError}
          </p>
        ) : null}
        {preview ? (
          <div className="mt-4 rounded-xl border border-[#2b3d55] p-4">
            <h3 className="font-semibold">
              Archive preview: {preview.archive.collections.length} collections
            </h3>
            {preview.sourceVersion !== sourceVersion ||
            !owner ||
            preview.ownerKey !== collectionOwnerKey(owner) ? (
              <p className="mt-2 text-sm text-[#e3be9d]">
                The input or profile changed. Preview again before importing; this previous review is
                preserved.
              </p>
            ) : null}
            <ul className="mt-3 space-y-3">
              {preview.archive.collections.map((item) => (
                <li key={item.id}>
                  <label className="inline-flex min-h-11 items-center gap-3 text-sm">
                    <input
                      type="checkbox"
                      className="h-5 w-5 shrink-0"
                      checked={selectedImports.has(item.id)}
                      disabled={
                        !available ||
                        busy ||
                        preview.sourceVersion !== sourceVersion ||
                        !owner ||
                        preview.ownerKey !== collectionOwnerKey(owner)
                      }
                      onChange={(event) => {
                        setSelectedImports((current) => {
                          const next = new Set(current);
                          if (event.target.checked) next.add(item.id);
                          else next.delete(item.id);
                          return next;
                        });
                        setImportReview(null);
                      }}
                    />
                    Import a new copy of {item.name} ({item.topics.length} topics)
                  </label>
                  <p className="whitespace-pre-wrap text-sm leading-7 text-[#a9bfd8]">{item.intention}</p>
                </li>
              ))}
            </ul>
            <button
              className="btn mt-3 min-h-11"
              type="button"
              disabled={
                !available ||
                busy ||
                fileLoading ||
                !selectedImports.size ||
                preview.sourceVersion !== sourceVersion ||
                !owner ||
                preview.ownerKey !== collectionOwnerKey(owner)
              }
              onClick={reviewImport}
            >
              Review selected collection copies
            </button>
          </div>
        ) : null}
        {importReview ? (
          <div className="mt-4 rounded-xl border border-[#6c5b39] p-4">
            <h3 className="font-semibold">Copies ready for your approval</h3>
            <ul className="mt-3 space-y-3">
              {importReview.copies.map((item) => (
                <li key={item.id}>
                  <p className="font-medium">{item.name}</p>
                  <p className="whitespace-pre-wrap text-sm leading-7 text-[#a9bfd8]">{item.intention}</p>
                  <ol className="mt-2 list-inside list-decimal text-sm leading-7">
                    {item.topics.map((key) => (
                      <li key={key}>{topicLine(key)}</li>
                    ))}
                  </ol>
                </li>
              ))}
            </ul>
            {!reviewCurrent ? (
              <p className="mt-3 text-sm text-[#e3be9d]">
                Saved data, profile, input or selection changed. Review selected copies again before applying.
              </p>
            ) : null}
            <button
              className="btn btn-primary mt-3 min-h-11"
              type="button"
              disabled={!available || busy || fileLoading || !reviewCurrent || !owner}
              onClick={() => {
                if (owner && importReview)
                  void perform(
                    { kind: "append", collections: importReview.copies },
                    importReview.expected,
                    owner,
                    () => {
                      setImportReview(null);
                      setAnnouncement(
                        "Selected new collection copies imported on this device. Existing collections and your editor were preserved.",
                      );
                    },
                  );
              }}
            >
              Import these new collection copies
            </button>
          </div>
        ) : null}
      </section>
    </div>
  );
}

function changeForExport(owner: CollectionOwner, collection: TopicCollection): CollectionBook {
  return {
    ...emptyCollectionBook(owner),
    revision: 1,
    write_id: crypto.randomUUID(),
    collections: [collection],
  };
}
