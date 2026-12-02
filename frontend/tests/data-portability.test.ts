import { describe, expect, it, vi } from "vitest";
import { bookmarkKey, type TopicBookmark } from "@/lib/bookmarks";
import { buildRoadmapSearchIndex } from "@/lib/roadmap-search";
import {
  ImportInputError,
  MAX_IMPORT_BYTES,
  MAX_IMPORT_RECORDS,
  MAX_IMPORT_SELECTION,
  parseBookmarkImport,
  planBookmarkImport,
  readDeviceLessonNotes,
} from "@/lib/data-portability";

const index = buildRoadmapSearchIndex();
const inputRow = (roadmap = "probability", topic = "sum-and-product-rules", bookmarked = true) => ({
  roadmap_slug: roadmap,
  topic_slug: topic,
  bookmarked,
});
const archive = (bookmarks: unknown[]) =>
  JSON.stringify({ format: "brainhub-bookmarks", version: 1, bookmarks });
const serverRow = (bookmarked: boolean, revision: number, available = true): TopicBookmark => ({
  ...inputRow(),
  bookmarked,
  revision,
  available,
  updated_at: "2026-11-13T12:00:00Z",
  study_url: available ? "/roadmaps/probability/sum-and-product-rules" : null,
});
const key = bookmarkKey("probability", "sum-and-product-rules");

describe("reviewed bookmark import parsing", () => {
  it("recognizes every one of the actual 300 current public topic identities", () => {
    const rawRows = index.map((topic) => inputRow(topic.roadmapSlug, topic.topicSlug));
    const parsed = parseBookmarkImport(archive(rawRows));
    expect(parsed.source).toBe("brainhub-bookmarks");
    expect(parsed.recordCount).toBe(300);
    expect(parsed.topics).toHaveLength(300);
    expect(new Set(parsed.topics.map((topic) => topic.key)).size).toBe(300);
    for (const topic of parsed.topics)
      expect(index.find((known) => known.key === topic.key)).toMatchObject({
        topicTitle: topic.topicTitle,
        roadmapTitle: topic.roadmapTitle,
        href: topic.href,
      });
    expect(MAX_IMPORT_SELECTION).toBe(300);
  });

  it("deduplicates composite identities while retaining matching topic slugs in different subjects", () => {
    const shared = "direct-contrapositive-and-contradiction-proofs";
    const parsed = parseBookmarkImport(
      archive([
        inputRow("real-analysis", shared),
        inputRow("discrete-math", shared),
        inputRow("real-analysis", shared),
      ]),
    );
    expect(parsed.topics.map((topic) => topic.key).sort()).toEqual([
      `discrete-math:${shared}`,
      `real-analysis:${shared}`,
    ]);
    expect(parsed.skipped.duplicates).toBe(1);
    expect(parsed.recordCount).toBe(3);
  });

  it("skips false history and unknown or retired identities without fabricating topic links", () => {
    const parsed = parseBookmarkImport(
      archive([
        inputRow(),
        inputRow("probability", "stars-and-bars", false),
        inputRow("probability", "retired-topic"),
        inputRow("old-subject", "old-topic"),
      ]),
    );
    expect(parsed.topics.map((topic) => topic.key)).toEqual([key]);
    expect(parsed.skipped.falseRows).toBe(1);
    expect(parsed.skipped.unknown).toBe(2);
    expect(parsed.topics[0]!.href).toBe("/roadmaps/probability/sum-and-product-rules");
  });

  it("accepts a full learning archive but ignores grades, time, preferences, imported revisions and navigation fields", () => {
    const parsed = parseBookmarkImport(
      JSON.stringify({
        format: "brainhub-learning-data",
        version: 1,
        exported_at: "2026-11-13T12:00:00Z",
        profile: { id: 999, name: "Other profile", created_at: "2025-01-01T00:00:00Z" },
        counts: { answers: 999 },
        data: {
          bookmarks: [
            { ...inputRow(), revision: 999999, available: false, study_url: "javascript:alert(1)" },
          ],
          progress: [{ status: "completed", quiz_score: 100 }],
          answers: [{ correct: true }],
          preferences: { goal_minutes: 120 },
          recorded_seconds: 7200,
        },
      }),
    );
    expect(parsed.source).toBe("brainhub-learning-data");
    expect(parsed.topics).toHaveLength(1);
    expect(parsed.topics[0]).toMatchObject({ key, href: "/roadmaps/probability/sum-and-product-rules" });
    expect(parsed.topics[0]).not.toHaveProperty("revision");
    expect(parsed).not.toHaveProperty("progress");
    expect(parsed).not.toHaveProperty("preferences");
    expect(parsed).not.toHaveProperty("answers");
  });

  it("treats extra executable-looking and prototype keys as inert data", () => {
    const raw =
      '{"format":"brainhub-bookmarks","version":1,"__proto__":{"portabilityPolluted":true},"source":"globalThis.portabilityPolluted = true","bookmarks":[{"roadmap_slug":"probability","topic_slug":"sum-and-product-rules","bookmarked":true}]}';
    expect(parseBookmarkImport(raw).topics).toHaveLength(1);
    expect(Object.prototype).not.toHaveProperty("portabilityPolluted");
    expect(globalThis).not.toHaveProperty("portabilityPolluted");
  });

  it.each([
    ["malformed JSON", "{"],
    ["null envelope", "null"],
    ["array envelope", "[]"],
    ["unrecognized format", JSON.stringify({ format: "other", version: 1, bookmarks: [] })],
    ["future version", JSON.stringify({ format: "brainhub-bookmarks", version: 2, bookmarks: [] })],
    ["string version", JSON.stringify({ format: "brainhub-bookmarks", version: "1", bookmarks: [] })],
    ["nonfinite version", '{"format":"brainhub-bookmarks","version":1e309,"bookmarks":[]}'],
    ["missing record list", JSON.stringify({ format: "brainhub-bookmarks", version: 1 })],
    ["non-array records", JSON.stringify({ format: "brainhub-bookmarks", version: 1, bookmarks: {} })],
    ["wrong Boolean state", archive([{ ...inputRow(), bookmarked: "true" }])],
    [
      "nonfinite state",
      '{"format":"brainhub-bookmarks","version":1,"bookmarks":[{"roadmap_slug":"probability","topic_slug":"sum-and-product-rules","bookmarked":1e309}]}',
    ],
    ["invalid path identifier", archive([inputRow("../probability")])],
    ["overlong subject", archive([inputRow("a".repeat(81))])],
    ["overlong topic", archive([inputRow("probability", "a".repeat(161))])],
    ["malformed later record", archive([inputRow(), null])],
  ])("rejects %s before exposing a partial review", (_name, raw) => {
    expect(() => parseBookmarkImport(raw)).toThrow(ImportInputError);
  });

  it("applies the size limit to UTF-8 bytes and accepts the exact byte boundary", () => {
    expect(MAX_IMPORT_BYTES).toBe(2 * 1024 * 1024);
    const prefix = '{"format":"brainhub-bookmarks","version":1,"bookmarks":[],"padding":"',
      suffix = '"}';
    const exact = prefix + "x".repeat(MAX_IMPORT_BYTES - prefix.length - suffix.length) + suffix;
    expect(new TextEncoder().encode(exact).byteLength).toBe(MAX_IMPORT_BYTES);
    expect(parseBookmarkImport(exact).topics).toEqual([]);
    const multibyte = prefix + "é".repeat(MAX_IMPORT_BYTES / 2) + suffix;
    expect(multibyte.length).toBeLessThan(MAX_IMPORT_BYTES);
    expect(new TextEncoder().encode(multibyte).byteLength).toBeGreaterThan(MAX_IMPORT_BYTES);
    expect(() => parseBookmarkImport(multibyte)).toThrow(ImportInputError);
  });

  it("limits the raw record count before deduplication or skipping unknown topics", () => {
    expect(MAX_IMPORT_RECORDS).toBe(1000);
    const rawRows = Array.from({ length: 1000 }, () => inputRow());
    expect(parseBookmarkImport(archive(rawRows))).toMatchObject({
      recordCount: 1000,
      skipped: { duplicates: 999 },
    });
    expect(() => parseBookmarkImport(archive([...rawRows, inputRow("old-subject", "old-topic")]))).toThrow(
      ImportInputError,
    );
  });
});

describe("bookmark import plans use current acknowledged state", () => {
  it("starts with no selected writes and uses current tombstone revision rather than the imported revision", () => {
    const preview = parseBookmarkImport(archive([{ ...inputRow(), revision: 9000 }]));
    const bookmarks = new Map([[key, serverRow(false, 7)]]);
    const initial = planBookmarkImport(preview, { bookmarks, ready: true });
    expect(initial.selectedCount).toBe(0);
    expect(initial.rows[0]).toMatchObject({ key, status: "ready", revision: 7, selected: false });
    const selected = planBookmarkImport(preview, { bookmarks, ready: true, selectedKeys: new Set([key]) });
    expect(selected.rows[0]).toMatchObject({ revision: 7, selected: true });
    expect(selected.selectedCount).toBe(1);
  });

  it("does not count existing saves, pending changes, retired rows or unconfirmed states as new additions", () => {
    const preview = parseBookmarkImport(archive([inputRow()])),
      selectedKeys = new Set([key]);
    expect(
      planBookmarkImport(preview, {
        bookmarks: new Map([[key, serverRow(true, 4)]]),
        ready: true,
        selectedKeys,
      }),
    ).toMatchObject({
      rows: [{ status: "already-saved" }],
      newCount: 0,
      alreadySavedCount: 1,
      blockedCount: 0,
    });
    expect(
      planBookmarkImport(preview, {
        bookmarks: new Map([[key, serverRow(false, 2)]]),
        ready: true,
        selectedKeys,
        pendingKeys: new Set([key]),
      }),
    ).toMatchObject({ rows: [{ status: "pending" }], newCount: 0, blockedCount: 1 });
    expect(
      planBookmarkImport(preview, {
        bookmarks: new Map([[key, serverRow(false, 5, false)]]),
        ready: true,
        selectedKeys,
      }),
    ).toMatchObject({ rows: [{ status: "retired" }], newCount: 0, blockedCount: 1 });
    expect(planBookmarkImport(preview, { bookmarks: new Map(), ready: false, selectedKeys })).toMatchObject({
      rows: [{ status: "unavailable" }],
      newCount: 0,
      blockedCount: 1,
    });
  });

  it("changes a review snapshot when the acknowledged revision or saved state changes", () => {
    const preview = parseBookmarkImport(archive([inputRow()])),
      selectedKeys = new Set([key]);
    const first = planBookmarkImport(preview, {
      bookmarks: new Map([[key, serverRow(false, 2)]]),
      ready: true,
      selectedKeys,
    });
    const revised = planBookmarkImport(preview, {
      bookmarks: new Map([[key, serverRow(false, 3)]]),
      ready: true,
      selectedKeys,
    });
    const saved = planBookmarkImport(preview, {
      bookmarks: new Map([[key, serverRow(true, 3)]]),
      ready: true,
      selectedKeys,
    });
    expect(first.snapshot).not.toBe(revised.snapshot);
    expect(revised.snapshot).not.toBe(saved.snapshot);
    const absent = planBookmarkImport(preview, { bookmarks: new Map(), ready: true, selectedKeys });
    expect(absent.rows[0]).toMatchObject({ revision: 0, status: "ready", selected: true });
  });
});

describe("device lesson notes are exported from their own namespace only", () => {
  it("preserves exact Unicode, whitespace, empty notes and retired canonical identities without reading sensitive caches", () => {
    const values = new Map([
      ["brainhub:lesson-notes:v1:probability:sum-and-product-rules", "  A note\nwith Σ and 🧠  "],
      ["brainhub:lesson-notes:v1:retired-subject:retired-topic", "Historical device note"],
      ["brainhub:lesson-notes:v1:calculus:function-composition-and-inverses", ""],
      ["brainhub:lesson-notes:v1:../probability:bad", "Not a canonical identity"],
      ["brainhub:lesson-notes:v1:probability:topic:extra", "Wrong namespace"],
      ["brainhub:assessment-draft:v2:private", "PRIVATE ASSESSMENT CACHE"],
      ["brainhub:roadmap-progress:v3", "PRIVATE PROGRESS CACHE"],
      ["unrelated-token", "PRIVATE TOKEN"],
    ]);
    const keys = [...values.keys()],
      getItem = vi.fn((key: string) => values.get(key) ?? null),
      setItem = vi.fn(),
      removeItem = vi.fn();
    const storage = {
      length: keys.length,
      key: (index: number) => keys[index] ?? null,
      getItem,
      setItem,
      removeItem,
    };
    const result = readDeviceLessonNotes(storage);
    expect(result).toMatchObject({ status: "included" });
    expect(result.lesson_notes).toHaveLength(3);
    expect(result.lesson_notes).toEqual(
      expect.arrayContaining([
        {
          roadmap_slug: "probability",
          topic_slug: "sum-and-product-rules",
          text: "  A note\nwith Σ and 🧠  ",
        },
        { roadmap_slug: "retired-subject", topic_slug: "retired-topic", text: "Historical device note" },
        { roadmap_slug: "calculus", topic_slug: "function-composition-and-inverses", text: "" },
      ]),
    );
    expect(getItem.mock.calls.map(([key]) => key).sort()).toEqual(keys.slice(0, 3).sort());
    expect(setItem).not.toHaveBeenCalled();
    expect(removeItem).not.toHaveBeenCalled();
    expect(JSON.stringify(result)).not.toContain("PRIVATE");
    expect(result.lesson_notes.every((note) => !Object.hasOwn(note, "href"))).toBe(true);
  });

  it("reports unavailable device notes explicitly when storage is missing or throws without leaking a partial export", () => {
    expect(readDeviceLessonNotes(null)).toEqual({ status: "unavailable", lesson_notes: [] });
    const lengthFailure = { key: () => null, getItem: () => null } as unknown as Storage;
    Object.defineProperty(lengthFailure, "length", {
      get: () => {
        throw new Error("Storage blocked");
      },
    });
    expect(readDeviceLessonNotes(lengthFailure)).toEqual({ status: "unavailable", lesson_notes: [] });
    let reads = 0;
    const result = readDeviceLessonNotes({
      length: 2,
      key: (index) => `brainhub:lesson-notes:v1:probability:topic-${index}`,
      getItem: () => {
        if (++reads === 2) throw new Error("Storage revoked");
        return "First note";
      },
    });
    expect(result).toEqual({ status: "unavailable", lesson_notes: [] });
  });
});
