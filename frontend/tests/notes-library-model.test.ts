import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_NOTE_FILTERS,
  filterNoteRows,
  noteComparison,
  noteCopyText,
  noteEditorHref,
  noteLibraryRows,
  noteTextCanDownloadExactly,
  parseNoteFilters,
  recoveryJson,
  reviewFreshness,
  reviewNote,
} from "@/lib/notes-library";
import { profileLessonNotes, validProfileNotes } from "@/lib/profile-lesson-notes";
import { readDeviceLessonNotes } from "@/lib/data-portability";
import { buildRoadmapSearchIndex } from "@/lib/roadmap-search";
import {
  archivedNote,
  discreteNote,
  exactNote,
  loadedSources,
  noteResponse,
  probabilityNote,
  profileList,
  profileNote,
} from "./notes-library-fixtures";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("read-only canonical note joins and filters", () => {
  it("keeps shared topic slugs separate by subject and canonical stage", () => {
    const sources = loadedSources(),
      rows = noteLibraryRows(sources);
    expect(rows).toHaveLength(3);
    expect(rows.find((row) => row.key === probabilityNote)?.topic?.stageIndex).toBe(0);
    expect(rows.find((row) => row.key === discreteNote)?.topic?.stageIndex).toBe(2);
    expect(
      filterNoteRows(rows, { ...DEFAULT_NOTE_FILTERS, q: "stars bars", stage: "1" }, sources).map(
        (row) => row.key,
      ),
    ).toEqual([probabilityNote]);
    expect(
      filterNoteRows(rows, { ...DEFAULT_NOTE_FILTERS, q: "stars bars", stage: "3" }, sources).map(
        (row) => row.key,
      ),
    ).toEqual([discreteNote]);
  });
  it("preserves exact raw text, archived identities and empty saved copies without invented URLs", () => {
    const sources = loadedSources();
    sources.browser.value!.lesson_notes.push({
      roadmap_slug: "calculus",
      topic_slug: "retired-empty",
      text: "",
    });
    const rows = noteLibraryRows(sources),
      archive = rows.find((row) => row.key === archivedNote)!;
    expect(archive.topic).toBeNull();
    expect(rows.find((row) => row.key === probabilityNote)?.browser?.text).toBe(exactNote);
    expect(rows.find((row) => row.key === "calculus:retired-empty")?.browser).toEqual({ text: "" });
    expect(filterNoteRows(rows, { ...DEFAULT_NOTE_FILTERS, stage: "archived" }, sources)).toHaveLength(2);
    expect(
      filterNoteRows(
        rows,
        { ...DEFAULT_NOTE_FILTERS, q: "archived profile", source: "profile" },
        sources,
      ).map((row) => row.key),
    ).toEqual([archivedNote]);
  });
  it("searches Unicode normalized metadata and text without normalizing stored strings", () => {
    const sources = loadedSources(),
      before = structuredClone(sources),
      rows = noteLibraryRows(sources);
    expect(
      filterNoteRows(
        rows,
        { ...DEFAULT_NOTE_FILTERS, q: "  LÁBELED—ALLOCATIONS ", subject: "discrete-math" },
        sources,
      ).map((row) => row.key),
    ).toEqual([discreteNote]);
    expect(
      filterNoteRows(rows, { ...DEFAULT_NOTE_FILTERS, q: "Σ Keep" }, sources).map((row) => row.key),
    ).toEqual([probabilityNote]);
    expect(sources).toEqual(before);
  });
  it("distinguishes matching text, one absent copy and unknown reads", () => {
    const sources = loadedSources();
    expect(noteComparison(reviewNote(probabilityNote, sources))).toBe("matching");
    expect(noteComparison(reviewNote(discreteNote, sources))).toBe("different");
    sources.profile.value!.items = [];
    expect(noteComparison(reviewNote(probabilityNote, sources))).toBe("different");
    sources.profile.phase = "error";
    expect(noteComparison(reviewNote(probabilityNote, sources))).toBe("unknown");
    expect(
      filterNoteRows(noteLibraryRows(sources), { ...DEFAULT_NOTE_FILTERS, comparison: "matching" }, sources),
    ).toEqual([]);
    expect(
      filterNoteRows(noteLibraryRows(sources), { ...DEFAULT_NOTE_FILTERS, comparison: "unknown" }, sources),
    ).toHaveLength(3);
  });
  it("retains previous read text with explicitly unknown state after independent failures", () => {
    const sources = loadedSources();
    sources.browser.phase = "error";
    sources.profile.phase = "loading";
    const review = reviewNote(probabilityNote, sources);
    expect(review.browser).toEqual({ state: "unknown", last_read: { text: exactNote } });
    expect(review.profile).toEqual({ state: "unknown", last_read: { text: exactNote, revision: 3 } });
    expect(noteCopyText(review.browser)).toBe(exactNote);
    expect(review.owner).toEqual(sources.profile.value!.profile);
    expect(noteLibraryRows(sources)).toHaveLength(3);
  });
  it("tracks owner, revision, presence and raw text drift without mutating a reviewed snapshot", () => {
    const sources = loadedSources(),
      review = reviewNote(probabilityNote, sources),
      before = structuredClone(review);
    expect(reviewFreshness(review, sources)).toEqual({ browser: "same", profile: "same" });
    sources.profile.value!.items[0].revision++;
    expect(reviewFreshness(review, sources).profile).toBe("changed");
    sources.profile.value!.items[0].revision--;
    sources.profile.value!.profile.id++;
    expect(reviewFreshness(review, sources).profile).toBe("changed");
    sources.browser.value!.lesson_notes[0].text += " ";
    expect(reviewFreshness(review, sources).browser).toBe("changed");
    sources.profile.phase = "error";
    expect(reviewFreshness(review, sources).profile).toBe("unknown");
    expect(review).toEqual(before);
  });
  it("treats disappearance differently from a saved empty string and handles no copies honestly", () => {
    const sources = loadedSources(),
      review = reviewNote(probabilityNote, sources);
    sources.browser.value!.lesson_notes = [];
    sources.profile.value!.items = [];
    expect(reviewFreshness(review, sources)).toEqual({ browser: "changed", profile: "changed" });
    expect(noteComparison(reviewNote(probabilityNote, sources))).toBe("absent");
    sources.profile.value!.items = [profileNote(probabilityNote, "")];
    expect(noteComparison(reviewNote(probabilityNote, sources))).toBe("different");
  });
  it("parses only bounded single filter parameters and generates editor links from canonical identity", () => {
    expect(
      parseNoteFilters({
        q: ["private"],
        subject: "../probability",
        stage: "0",
        source: "constructor",
        comparison: "__proto__",
      }),
    ).toEqual(DEFAULT_NOTE_FILTERS);
    expect(
      parseNoteFilters({
        q: "x".repeat(201),
        subject: "retired-subject",
        stage: "archived",
        source: "both",
        comparison: "unknown",
      }),
    ).toMatchObject({
      q: "x".repeat(200),
      subject: "retired-subject",
      stage: "archived",
      source: "both",
      comparison: "unknown",
    });
    const topic = buildRoadmapSearchIndex().find((row) => row.key === discreteNote)!;
    expect(noteEditorHref(topic)).toBe("/roadmaps/notes?edit=discrete-math%3Astars-and-bars");
  });
  it("reads only the existing browser namespace and never attributes it to a profile", () => {
    const values = new Map([
      ["brainhub:lesson-notes:v1:retired-subject:old-topic", exactNote],
      ["brainhub:roadmap-progress:v1", "not a note"],
      ["brainhub:lesson-notes:v1:probability:topic:extra", "not a note"],
    ]);
    const storage = {
      length: values.size,
      key: (i: number) => [...values.keys()][i],
      getItem: (key: string) => values.get(key) ?? null,
    };
    expect(readDeviceLessonNotes(storage)).toEqual({
      status: "included",
      lesson_notes: [{ roadmap_slug: "retired-subject", topic_slug: "old-topic", text: exactNote }],
    });
  });
});

describe("notes-only exact recovery data", () => {
  it("round-trips spaces, CRLF, tabs, emoji, NUL and lone surrogate code units in JSON", () => {
    const review = reviewNote(probabilityNote, loadedSources()),
      draft = exactNote + "\u0000\uD800";
    const parsed = JSON.parse(recoveryJson(review, draft, "2026-11-15T12:00:00Z"));
    expect(parsed.reviewed_browser.text).toBe(exactNote);
    expect(parsed.reviewed_profile.copy.text).toBe(exactNote);
    expect(parsed.recovery_draft).toEqual({ text: draft, saved_to_browser: false, saved_to_profile: false });
    expect(parsed.browser_scope).toMatch(/not attributed to a profile/);
    for (const field of ["grades", "progress", "mastery", "answers"])
      expect(parsed).not.toHaveProperty(field);
  });
  it.each(["", exactNote, "\u0000", "🧠"])("permits lossless UTF-8 TXT for %j", (text) =>
    expect(noteTextCanDownloadExactly(text)).toBe(true),
  );
  it.each(["\uD800", "\uDC00", "a\uDFFFb"])(
    "requires JSON instead of silent Blob sanitization for %j",
    (text) => expect(noteTextCanDownloadExactly(text)).toBe(false),
  );
});

describe("existing owned profile list protocol", () => {
  it("represents an uninitialized owner explicitly instead of validating it as a successful empty profile", async () => {
    const value = { version: 1, profile_state: "uninitialized", profile: null, items: [] };
    expect(validProfileNotes(value)).toBe(true);
    expect(validProfileNotes({ ...value, profile: profileList().profile })).toBe(false);
    expect(validProfileNotes({ ...value, items: [profileNote()] })).toBe(false);
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValue(noteResponse({ ...value, grades: [100] }));
    vi.stubGlobal("fetch", fetch);
    expect(await profileLessonNotes.list()).toEqual(value);
  });
  it("does not accept an older default response as proof that a passive read was honored", () => {
    const value: Record<string, unknown> = { ...profileList() };
    delete value.profile_state;
    expect(validProfileNotes(value)).toBe(false);
  });
  it("validates empty and archived lists while preserving exact note text", () => {
    expect(validProfileNotes(profileList([]))).toBe(true);
    expect(validProfileNotes(profileList([profileNote(archivedNote)]))).toBe(true);
    expect(validProfileNotes(profileList())).toBe(true);
  });
  it.each(["duplicate", "owner", "identity", "absent", "revision", "unicode", "length", "envelope"])(
    "rejects malformed %s instead of treating it as empty",
    (kind) => {
      const value = profileList();
      if (kind === "duplicate") value.items.push({ ...value.items[0] });
      if (kind === "owner") value.profile.id = 0;
      if (kind === "identity") value.items[0].topic_slug = "other";
      if (kind === "absent") value.items[0].exists = false;
      if (kind === "revision") value.items[0].revision = 0;
      if (kind === "unicode") value.items[0].text = "\uD800";
      if (kind === "length") value.items[0].text = "x".repeat(4001);
      if (kind === "envelope") value.version = 2 as 1;
      expect(validProfileNotes(value)).toBe(false);
    },
  );
  it("uses the existing no-store GET and projects notes without arbitrary grade fields", async () => {
    const value = { ...profileList(), grades: [100], items: [{ ...profileNote(), mastery: 100 }] };
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(noteResponse(value));
    vi.stubGlobal("fetch", fetch);
    const result = await profileLessonNotes.list();
    expect(result).toEqual(profileList());
    expect(fetch).toHaveBeenCalledWith(
      expect.stringMatching(/\/roadmaps\/profile-notes\?existing_only=true$/),
      expect.objectContaining({ method: "GET", cache: "no-store", signal: expect.any(AbortSignal) }),
    );
    expect(fetch.mock.calls[0][1]).not.toHaveProperty("body");
  });
  it.each(["network", "json", "http", "invalid"])(
    "reports %s failure as unknown and performs no save",
    async (kind) => {
      const fetch = vi.fn(async () => {
        if (kind === "network") throw new Error("offline");
        if (kind === "json")
          return {
            ...noteResponse(null),
            json: async () => {
              throw new Error("truncated");
            },
          };
        return noteResponse(
          kind === "invalid" ? { version: 1, items: [] } : { detail: "offline" },
          kind === "http" ? 503 : 200,
        );
      });
      vi.stubGlobal("fetch", fetch);
      await expect(profileLessonNotes.list()).rejects.toThrow(/unknown/);
      expect(fetch).toHaveBeenCalledTimes(1);
    },
  );
});
