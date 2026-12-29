import { describe, expect, it } from "vitest";
import { collectionOwnerKey, sameCollectionOwner, validCollectionOwner } from "@/lib/collection-profile";
import {
  COLLECTION_TOPICS,
  COLLECTION_LIMITS,
  changeCollectionBook,
  collectionFromEditor,
  collectionSnapshot,
  collectionStorageKey,
  emptyCollectionBook,
  exportCollectionArchive,
  moveCollectionTopic,
  parseCollectionArchive,
  parseCollectionBook,
  planCollectionCopies,
  confirmedCollectionBookmarks,
  collectionBytes,
} from "@/lib/topic-collections";

export const owner = {
  source: "http://localhost:8000/api",
  id: 1,
  name: "Learner",
  created_at: "2026-09-12T03:04:05.123456Z",
};
export const now = "2026-09-12T06:00:00.000Z";
export const uid = (n: number) => `00000000-0000-4000-8000-${n.toString(16).padStart(12, "0")}`;
export const item = (n = 1, name = "Probability connections") =>
  collectionFromEditor(
    {
      id: uid(n),
      name,
      intention: "Connect ideas, then explain them.",
      topics: COLLECTION_TOPICS.slice(0, 2).map((t) => t.key),
      created_at: now,
    },
    now,
  );
const saved = () =>
  changeCollectionBook(emptyCollectionBook(owner), { kind: "create", collection: item() }, uid(99));
const raw = (value: unknown) => JSON.stringify(value);

describe("canonical topic collection model", () => {
  it("has the actual 300 unique canonical topics and generated safe lesson/outline links", () => {
    expect(COLLECTION_TOPICS).toHaveLength(300);
    expect(new Set(COLLECTION_TOPICS.map((t) => t.key)).size).toBe(300);
    for (const topic of COLLECTION_TOPICS) {
      expect(topic.href).toBe(`/roadmaps/${topic.roadmapSlug}/${topic.topicSlug}`);
      expect(topic.stageIndex).toBeGreaterThanOrEqual(0);
    }
  });
  it("keeps source, ID and full microsecond creation identity separate while allowing renames", () => {
    expect(sameCollectionOwner(owner, { ...owner, name: "Renamed" })).toBe(true);
    for (const other of [
      { ...owner, id: 2 },
      { ...owner, source: "https://other.example/api" },
      { ...owner, created_at: "2026-09-12T03:04:05.123457Z" },
    ])
      expect(collectionStorageKey(other)).not.toBe(collectionStorageKey(owner));
    expect(collectionOwnerKey(owner)).toContain("123456");
  });
  it.each([
    { ...owner, id: 0 },
    { ...owner, id: 1.1 },
    { ...owner, source: "javascript:alert(1)" },
    { ...owner, source: "https://user:secret@example.com/api" },
    { ...owner, source: "https://example.com/api?x=1" },
    { ...owner, created_at: "2026-02-30T03:04:05Z" },
    { ...owner, created_at: "2026-09-12T03:04:05+00:00" },
  ])("rejects invalid ownership metadata %#", (value) => expect(validCollectionOwner(value)).toBe(false));
  it("does not reset missing storage by writing or mutate caller-owned data", () => {
    const empty = emptyCollectionBook(owner);
    Object.freeze(empty.collections);
    Object.freeze(empty.owner);
    Object.freeze(empty);
    const topic = item();
    Object.freeze(topic.topics);
    Object.freeze(topic);
    const next = changeCollectionBook(empty, { kind: "create", collection: topic }, uid(3));
    expect(empty.revision).toBe(0);
    expect(empty.collections).toEqual([]);
    expect(next.collections).toEqual([topic]);
    expect(next.revision).toBe(1);
    expect(parseCollectionBook(null, owner)).toEqual(empty);
  });
  it.each([
    (b: ReturnType<typeof saved>) => ({ ...b, version: 2 }),
    (b: ReturnType<typeof saved>) => ({ ...b, mastery: 100 }),
    (b: ReturnType<typeof saved>) => ({ ...b, revision: -1 }),
    (b: ReturnType<typeof saved>) => ({ ...b, revision: 0 }),
    (b: ReturnType<typeof saved>) => ({ ...b, write_id: "not-a-uuid" }),
    (b: ReturnType<typeof saved>) => ({ ...b, owner: { ...owner, id: 2 } }),
    (b: ReturnType<typeof saved>) => ({
      ...b,
      collections: [{ ...b.collections[0], href: "javascript:bad" }],
    }),
    (b: ReturnType<typeof saved>) => ({
      ...b,
      collections: [{ ...b.collections[0], topics: ["probability:unknown-topic"] }],
    }),
    (b: ReturnType<typeof saved>) => ({
      ...b,
      collections: [{ ...b.collections[0], topics: [COLLECTION_TOPICS[0].key, COLLECTION_TOPICS[0].key] }],
    }),
    (b: ReturnType<typeof saved>) => ({ ...b, collections: [{ ...b.collections[0], name: " " }] }),
    (b: ReturnType<typeof saved>) => ({
      ...b,
      collections: [{ ...b.collections[0], created_at: "2026-02-30T00:00:00.000Z" }],
    }),
    (b: ReturnType<typeof saved>) => ({
      ...b,
      collections: [{ ...b.collections[0], updated_at: "2026-01-01T00:00:00.000Z" }],
    }),
    (b: ReturnType<typeof saved>) => ({ ...b, collections: [b.collections[0], b.collections[0]] }),
    (b: ReturnType<typeof saved>) => ({
      ...b,
      collections: [b.collections[0], item(2, "Ｐｒｏｂａｂｉｌｉｔｙ connections")],
    }),
  ])("rejects unsupported, foreign or malformed saved data without repair %#", (mutate) => {
    expect(() => parseCollectionBook(raw(mutate(saved())), owner)).toThrow();
  });
  it("bounds collections, topics, names, intentions, revision and UTF-8 bytes independently", () => {
    const book = saved();
    expect(() => collectionFromEditor({ ...item(), name: "a".repeat(81) }, now)).toThrow(/80/);
    expect(() => collectionFromEditor({ ...item(), intention: "a".repeat(1001) }, now)).toThrow(/1000/);
    expect(() => collectionFromEditor({ ...item(), name: "hello\nthere" }, now)).toThrow(/single line/);
    expect(() => collectionFromEditor({ ...item(), intention: "bad\u0000" }, now)).toThrow(/control/);
    expect(() =>
      collectionFromEditor({ ...item(), topics: COLLECTION_TOPICS.slice(0, 31).map((t) => t.key) }, now),
    ).toThrow();
    expect(() =>
      changeCollectionBook(
        book,
        { kind: "append", collections: Array.from({ length: 20 }, (_, n) => item(n + 10, `List ${n}`)) },
        uid(200),
      ),
    ).toThrow(/20/);
    expect(() =>
      changeCollectionBook(
        { ...book, revision: COLLECTION_LIMITS.revision },
        { kind: "delete", id: item().id },
        uid(200),
      ),
    ).toThrow(/revision/);
    expect(collectionBytes("π")).toBe(2);
    expect(() => parseCollectionBook("π".repeat(COLLECTION_LIMITS.bytes / 2 + 1), owner)).toThrow(/UTF-8/);
  });
  it("distinguishes equal-revision forks but normalizes JSON object key order", () => {
    const book = saved(),
      other = { ...book, collections: [{ ...item(), intention: "Another edit" }] };
    expect(collectionSnapshot(other)).not.toBe(collectionSnapshot(book));
    const reordered = {
      collections: book.collections,
      write_id: book.write_id,
      revision: book.revision,
      owner: book.owner,
      version: book.version,
      format: book.format,
    };
    expect(collectionSnapshot(parseCollectionBook(raw(reordered), owner))).toBe(collectionSnapshot(book));
  });
  it("replaces only existing IDs and never silently resurrects removed lists or overwrites a create", () => {
    const book = saved();
    expect(
      changeCollectionBook(
        book,
        { kind: "replace", collection: { ...item(), intention: "New intention" } },
        uid(4),
      ).collections[0].intention,
    ).toBe("New intention");
    expect(() => changeCollectionBook(book, { kind: "create", collection: item() }, uid(4))).toThrow(
      /already saved/,
    );
    const deleted = changeCollectionBook(book, { kind: "delete", id: uid(1) }, uid(4));
    expect(deleted.collections).toEqual([]);
    expect(() => changeCollectionBook(deleted, { kind: "replace", collection: item() }, uid(5))).toThrow(
      /removed/,
    );
    expect(() => changeCollectionBook(deleted, { kind: "delete", id: uid(1) }, uid(5))).toThrow(/removed/);
  });
  it("moves by exact keyboard-friendly positions without changing the source order", () => {
    const topics = COLLECTION_TOPICS.slice(0, 3).map((t) => t.key),
      original = [...topics];
    expect(moveCollectionTopic(topics, topics[2], 0)).toEqual([topics[2], topics[0], topics[1]]);
    expect(moveCollectionTopic(topics, topics[0], 2)).toEqual([topics[1], topics[2], topics[0]]);
    expect(topics).toEqual(original);
    for (const position of [-1, 3, 0.5])
      expect(() => moveCollectionTopic(topics, topics[0], position)).toThrow();
  });
  it("exports only planning metadata, round trips, then imports selected new copies in archive order", () => {
    const book = saved(),
      archive = exportCollectionArchive(book, now);
    let n = 10;
    archive.collections.push(item(2, "Other connections"));
    expect(parseCollectionArchive(raw(archive), owner)).toEqual(archive);
    const copies = planCollectionCopies(book, archive, new Set([uid(2), uid(1)]), () => uid(n++), now);
    expect(copies.map((t) => t.name)).toEqual(["Probability connections (import 1)", "Other connections"]);
    expect(copies.map((t) => t.id)).toEqual([uid(10), uid(11)]);
    expect(copies[0].topics).toEqual(book.collections[0].topics);
    expect(book.collections).toHaveLength(1);
    expect(raw(archive)).not.toMatch(/score|answer|mastery|progress|assessment/i);
    expect(() => planCollectionCopies(book, archive, new Set(), () => uid(n++), now)).toThrow(/Select/);
    expect(() => parseCollectionArchive(raw({ ...archive, owner: { ...owner, id: 2 } }), owner)).toThrow(
      /another profile/,
    );
    expect(() => parseCollectionArchive(raw({ ...archive, scores: [] }), owner)).toThrow(/schema/);
  });
  it("clamps an earlier device clock to the collection creation time", () =>
    expect(collectionFromEditor(item(), "2020-01-01T00:00:00.000Z").updated_at).toBe(now));
  it("accepts only confirmed available canonical bookmark URLs and rejects duplicate response rows", () => {
    const t = COLLECTION_TOPICS[0],
      row = {
        roadmap_slug: t.roadmapSlug,
        topic_slug: t.topicSlug,
        bookmarked: true,
        revision: 1,
        available: true,
        study_url: t.href,
      };
    expect(confirmedCollectionBookmarks({ items: [row] })).toEqual({ topics: [t.key], excluded: 0 });
    expect(confirmedCollectionBookmarks({ items: [{ ...row, study_url: "https://evil.example" }] })).toEqual({
      topics: [],
      excluded: 1,
    });
    expect(() => confirmedCollectionBookmarks({ items: [row, row] })).toThrow(/duplicate/);
    expect(() => confirmedCollectionBookmarks({ items: [{ ...row, revision: 0 }] })).toThrow(/invalid/);
  });
});
