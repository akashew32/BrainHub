import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DataControls } from "@/components/roadmaps/data-controls";
import { BookmarkProvider, useBookmarks } from "@/components/roadmaps/bookmark-provider";
import type { TopicBookmark } from "@/lib/bookmarks";
import type { LearningDataExport } from "@/lib/portability";

const first = "probability:sum-and-product-rules",
  second = "probability:stars-and-bars";
const row = (key: string, bookmarked = false, revision = 1): TopicBookmark => {
  const [roadmap_slug, topic_slug] = key.split(":");
  return {
    roadmap_slug: roadmap_slug!,
    topic_slug: topic_slug!,
    bookmarked,
    revision,
    available: true,
    updated_at: "2026-11-13T12:00:00Z",
    study_url: `/roadmaps/${roadmap_slug}/${topic_slug}`,
  };
};
const raw = (keys = [first]) =>
  JSON.stringify({
    format: "brainhub-bookmarks",
    version: 1,
    bookmarks: keys.map((key) => ({ ...row(key), bookmarked: true, revision: 9999 })),
  });
const archive: LearningDataExport = {
  format: "brainhub-learning-data",
  version: 1,
  exported_at: "2026-11-13T12:00:00Z",
  profile: { id: 1, name: "Local profile", created_at: "2026-01-01T00:00:00Z" },
  counts: {
    assessments: 0,
    answers: 0,
    progress: 0,
    reflections: 0,
    bookmarks: 0,
    saved_bookmarks: 0,
    game_attempts: 0,
    game_sessions: 0,
    game_stats: 0,
  },
  data: {
    bookmarks: [],
    preferences: null,
    assessments: [],
    answers: [],
    progress: [],
    reflections: [],
    game_attempts: [],
    game_sessions: [],
    game_stats: [],
  },
};
function response(payload: unknown, status = 200, mime = "application/json"): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (name: string) => (name.toLowerCase() === "content-type" ? mime : null) },
    json: async () => payload,
    text: async () => (typeof payload === "string" ? payload : JSON.stringify(payload)),
  } as Response;
}
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((yes) => {
    resolve = yes;
  });
  return { promise, resolve };
}
function Probe() {
  const state = useBookmarks();
  return (
    <>
      <output aria-label="Bookmark readiness">{state?.ready ? "ready" : "loading"}</output>
      <output aria-label="Confirmed bookmark keys">
        {JSON.stringify(
          state?.items
            .filter((item) => item.bookmarked)
            .map((item) => `${item.roadmap_slug}:${item.topic_slug}`)
            .sort() ?? [],
        )}
      </output>
      <output aria-label="Pending bookmark changes">
        {JSON.stringify([...(state?.pending.values() ?? [])].map((intent) => intent.state))}
      </output>
    </>
  );
}
const mount = () =>
  render(
    <BookmarkProvider>
      <DataControls />
      <Probe />
    </BookmarkProvider>,
  );
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
function paste(value: string) {
  fireEvent.change(screen.getByRole("textbox", { name: "Paste bookmark JSON" }), { target: { value } });
}
async function preview(value = raw()) {
  await waitFor(() => expect(screen.getByLabelText("Bookmark readiness")).toHaveTextContent("ready"));
  paste(value);
  click("Parse and preview");
  return screen.findByRole("table", { name: "Bookmark import preview" });
}
async function review() {
  click("Review selected bookmarks");
  await waitFor(() => expect(screen.getByRole("button", { name: "Apply reviewed bookmarks" })).toBeEnabled());
}
type NetworkOptions = {
  get?: () => Response | Promise<Response>;
  put?: (key: string, body: { bookmarked: boolean; revision: number }) => Response | Promise<Response>;
  json?: () => Response | Promise<Response>;
  csv?: () => Response | Promise<Response>;
};
function network(initial: TopicBookmark[] = [], options: NetworkOptions = {}) {
  const store = new Map(initial.map((item) => [`${item.roadmap_slug}:${item.topic_slug}`, item])),
    puts: Array<{ key: string; body: { bookmarked: boolean; revision: number } }> = [];
  const fetchMock = vi.fn(async (input: unknown, init?: RequestInit) => {
    const url = String(input);
    if (url.endsWith("/roadmaps/bookmarks"))
      return options.get
        ? options.get()
        : response({ items: [...store.values()].map((item) => ({ ...item })) });
    if (url.endsWith("/roadmaps/data/export")) return options.json ? options.json() : response(archive);
    if (url.endsWith("/roadmaps/data/answers.csv"))
      return options.csv ? options.csv() : response("question_id,answer_json\r\nq1,1\r\n", 200, "text/csv");
    if (init?.method === "PUT" && url.includes("/roadmaps/bookmarks/")) {
      const [roadmap, topic] = url.split("/").slice(-2).map(decodeURIComponent),
        key = `${roadmap}:${topic}`,
        body = JSON.parse(String(init.body));
      puts.push({ key, body });
      if (options.put) return options.put(key, body);
      const current = store.get(key);
      if ((current?.revision ?? 0) !== body.revision) return response({ detail: "Changed" }, 409);
      const saved = row(key, body.bookmarked, body.revision + 1);
      store.set(key, saved);
      return response(saved);
    }
    throw new Error("Unexpected request " + url);
  });
  vi.stubGlobal("fetch", fetchMock);
  return { store, puts, fetchMock };
}
let blobs: Blob[],
  downloads: Array<{ href: string; filename: string }>,
  create: ReturnType<typeof vi.fn>,
  revoke: ReturnType<typeof vi.fn>;
let createDescriptor: PropertyDescriptor | undefined, revokeDescriptor: PropertyDescriptor | undefined;
beforeEach(() => {
  localStorage.clear();
  blobs = [];
  downloads = [];
  createDescriptor = Object.getOwnPropertyDescriptor(URL, "createObjectURL");
  revokeDescriptor = Object.getOwnPropertyDescriptor(URL, "revokeObjectURL");
  create = vi.fn((blob: Blob) => {
    blobs.push(blob);
    return `blob:brainhub-export-${blobs.length}`;
  });
  revoke = vi.fn();
  Object.defineProperty(URL, "createObjectURL", { configurable: true, value: create });
  Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: revoke });
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
    downloads.push({ href: this.href, filename: this.download });
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  if (createDescriptor) Object.defineProperty(URL, "createObjectURL", createDescriptor);
  else delete (URL as unknown as { createObjectURL?: unknown }).createObjectURL;
  if (revokeDescriptor) Object.defineProperty(URL, "revokeObjectURL", revokeDescriptor);
  else delete (URL as unknown as { revokeObjectURL?: unknown }).revokeObjectURL;
});
function blobText(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(blob);
  });
}

describe("reviewed bookmark-only data controls", () => {
  it("does not write during parsing, selection or review and applies only explicitly selected additions using current revisions", async () => {
    const noteKey = "brainhub:lesson-notes:v1:probability:sum-and-product-rules";
    localStorage.setItem(noteKey, "Keep this existing device note");
    const write = vi.spyOn(Storage.prototype, "setItem");
    const state = network([row(first, false, 7)]);
    mount();
    const source = JSON.stringify({
      ...archive,
      device_data: {
        status: "included",
        lesson_notes: [
          {
            roadmap_slug: "probability",
            topic_slug: "sum-and-product-rules",
            text: "Imported note must not overwrite",
          },
        ],
      },
      data: {
        ...archive.data,
        bookmarks: [{ ...row(first, true, 9999) }, { ...row(second, true, 9999) }],
        progress: [{ status: "completed", quiz_score: 100 }],
        preferences: { goal_minutes: 120 },
      },
    });
    const table = await preview(source);
    expect(
      within(table).getByRole("checkbox", { name: "Select Sum and product rules — Probability" }),
    ).not.toBeChecked();
    expect(state.puts).toEqual([]);
    fireEvent.click(
      within(table).getByRole("checkbox", { name: "Select Sum and product rules — Probability" }),
    );
    await review();
    expect(state.puts).toEqual([]);
    click("Apply reviewed bookmarks");
    await waitFor(() => expect(state.puts).toHaveLength(1));
    expect(state.puts[0]).toEqual({ key: first, body: { bookmarked: true, revision: 7 } });
    await waitFor(() => expect(screen.getByLabelText("Confirmed bookmark keys")).toHaveTextContent(first));
    expect(screen.getByLabelText("Confirmed bookmark keys")).not.toHaveTextContent(second);
    expect(state.fetchMock.mock.calls.every((call) => String(call[0]).includes("/roadmaps/bookmarks"))).toBe(
      true,
    );
    expect(localStorage.getItem(noteKey)).toBe("Keep this existing device note");
    expect(write).not.toHaveBeenCalled();
  });

  it("refuses the entire reviewed batch if a fresh pre-apply snapshot has changed", async () => {
    const state = network([row(first, false, 2)]);
    mount();
    await preview();
    click("Select all known topics");
    await review();
    state.store.set(first, row(first, false, 3));
    click("Apply reviewed bookmarks");
    expect(
      await screen.findByText(
        "Your saved topics changed. No bookmarks were applied. Review the selection again.",
      ),
    ).toBeVisible();
    expect(state.puts).toEqual([]);
    expect(screen.getByRole("button", { name: "Apply reviewed bookmarks" })).toBeDisabled();
    await review();
    click("Apply reviewed bookmarks");
    await waitFor(() => expect(state.puts).toHaveLength(1));
    expect(state.puts[0]!.body).toEqual({ bookmarked: true, revision: 3 });
  });

  it("keeps imported raw JSON intact after an error and performs no partial write", async () => {
    const state = network();
    mount();
    paste("{ malformed JSON");
    click("Parse and preview");
    await waitFor(() => expect(screen.getByRole("alert")).toBeVisible());
    expect(screen.getByRole("textbox", { name: "Paste bookmark JSON" })).toHaveValue("{ malformed JSON");
    expect(screen.queryByRole("table", { name: "Bookmark import preview" })).not.toBeInTheDocument();
    expect(state.puts).toEqual([]);
  });

  it("does not confirm an imported addition until its PUT acknowledgment arrives", async () => {
    const pending = deferred<Response>(),
      state = network([], { put: () => pending.promise });
    mount();
    await preview();
    click("Select all known topics");
    await review();
    click("Apply reviewed bookmarks");
    await waitFor(() => expect(state.puts).toHaveLength(1));
    expect(screen.getByLabelText("Confirmed bookmark keys")).toHaveTextContent("[]");
    expect(screen.getByLabelText("Pending bookmark changes")).toHaveTextContent("saving");
    await act(async () => pending.resolve(response(row(first, true, 1))));
    await waitFor(() => expect(screen.getByLabelText("Confirmed bookmark keys")).toHaveTextContent(first));
  });

  it("preserves successful additions and conflicting intent in a partial batch without automatic retries", async () => {
    let conflict = true;
    const state: ReturnType<typeof network> = network([], {
      put: (key, body) => {
        if (key === second && conflict) {
          state.store.set(second, row(second, false, 4));
          return response({ detail: "Changed elsewhere" }, 409);
        }
        const saved = row(key, true, body.revision + 1);
        state.store.set(key, saved);
        return response(saved);
      },
    });
    mount();
    await preview(raw([first, second]));
    click("Select all known topics");
    await review();
    click("Apply reviewed bookmarks");
    await waitFor(() => expect(screen.getByRole("table", { name: "Bookmark import results" })).toBeVisible());
    await waitFor(() =>
      expect(screen.getByLabelText("Pending bookmark changes")).toHaveTextContent("conflict"),
    );
    expect(screen.getByLabelText("Confirmed bookmark keys")).toHaveTextContent(first);
    expect(screen.getByLabelText("Confirmed bookmark keys")).not.toHaveTextContent(second);
    expect(state.puts).toHaveLength(2);
    const results = screen.getByRole("table", { name: "Bookmark import results" });
    expect(within(results).getByRole("button", { name: /^Retry my change: Stars and bars/ })).toBeVisible();
    expect(
      within(results).getByRole("button", { name: /^Use current server state: Stars and bars/ }),
    ).toBeVisible();
    conflict = false;
    fireEvent.click(within(results).getByRole("button", { name: /^Retry my change: Stars and bars/ }));
    await waitFor(() => expect(screen.getByLabelText("Confirmed bookmark keys")).toHaveTextContent(second));
    expect(state.puts).toHaveLength(3);
    expect(state.puts[2]).toEqual({ key: second, body: { bookmarked: true, revision: 4 } });
    expect(screen.getByLabelText("Confirmed bookmark keys")).toHaveTextContent(first);
    expect(within(results).getByText("Confirmed bookmarked after review")).toBeVisible();
  });

  it("reads unusual filenames as inert file labels and refuses oversized files before reading them", async () => {
    network();
    mount();
    const content = raw(),
      filename = "../../<img src=x onerror=alert(1)>🧠.json";
    const file = new File([content], filename, { type: "application/json" });
    Object.defineProperty(file, "text", { value: async () => content });
    fireEvent.change(screen.getByLabelText("Choose bookmark export"), { target: { files: [file] } });
    await waitFor(() =>
      expect(screen.getByRole("textbox", { name: "Paste bookmark JSON" })).toHaveValue(content),
    );
    expect(document.querySelector("img[src=x]")).not.toBeInTheDocument();
    const huge = new File(["x".repeat(2 * 1024 * 1024 + 1)], "too-large.json"),
      read = vi.fn();
    Object.defineProperty(huge, "text", { value: read });
    fireEvent.change(screen.getByLabelText("Choose bookmark export"), { target: { files: [huge] } });
    await waitFor(() => expect(screen.getByRole("alert")).toBeVisible());
    expect(read).not.toHaveBeenCalled();
    expect(screen.getByRole("textbox", { name: "Paste bookmark JSON" })).toHaveValue(content);
  });
});

describe("owned data downloads", () => {
  it("handles an export failure without creating a download, then retries JSON and revokes its object URL", async () => {
    const note = "  Device-only note\nΣ and 🧠  ";
    localStorage.setItem("brainhub:lesson-notes:v1:probability:sum-and-product-rules", note);
    localStorage.setItem("brainhub:assessment-draft:v2:private", "SECRET RAW ANSWER CACHE");
    let requests = 0;
    network([], {
      json: () =>
        response(++requests === 1 ? { detail: "Export unavailable" } : archive, requests === 1 ? 503 : 200),
    });
    mount();
    click("Download learning JSON");
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Export unavailable"));
    expect(create).not.toHaveBeenCalled();
    expect(downloads).toEqual([]);
    click("Download learning JSON");
    await waitFor(() => expect(downloads).toHaveLength(1));
    const payload = JSON.parse(await blobText(blobs[0]!));
    expect(payload).toMatchObject(archive);
    expect(payload.device_data).toEqual({
      status: "included",
      lesson_notes: [{ roadmap_slug: "probability", topic_slug: "sum-and-product-rules", text: note }],
    });
    expect(JSON.stringify(payload)).not.toContain("SECRET RAW ANSWER CACHE");
    expect(downloads[0]!.filename).toMatch(/\.json$/);
    await waitFor(() => expect(revoke).toHaveBeenCalledWith(downloads[0]!.href));
  });

  it("marks blocked device storage unavailable while preserving the server archive and showing a warning", async () => {
    localStorage.setItem("brainhub:lesson-notes:v1:probability:sum-and-product-rules", "Device note");
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new DOMException("Storage blocked", "SecurityError");
    });
    network();
    mount();
    click("Download learning JSON");
    await waitFor(() => expect(downloads).toHaveLength(1));
    const payload = JSON.parse(await blobText(blobs[0]!));
    expect(payload).toMatchObject(archive);
    expect(payload.device_data).toEqual({ status: "unavailable", lesson_notes: [] });
    expect(
      screen.getByText(
        "Device lesson notes could not be read. The download contains server records, but device notes are marked unavailable.",
      ),
    ).toBeVisible();
  });

  it("does not inspect device storage for CSV or compact bookmark-only downloads", async () => {
    localStorage.setItem(
      "brainhub:lesson-notes:v1:probability:sum-and-product-rules",
      "Keep private unless full JSON requested",
    );
    const reads = [vi.spyOn(Storage.prototype, "key"), vi.spyOn(Storage.prototype, "getItem")];
    network();
    mount();
    click("Download answer CSV");
    await waitFor(() => expect(downloads).toHaveLength(1));
    click("Download bookmarks JSON");
    await waitFor(() => expect(downloads).toHaveLength(2));
    reads.forEach((read) => expect(read).not.toHaveBeenCalled());
  });

  it("checks CSV content type, preserves server literal-safe contents and revokes its download URL", async () => {
    const csv = "question_id,answer_json\r\nq1,'=SUM(1+1)\r\n",
      pending = deferred<Response>();
    let attempts = 0;
    network([], {
      csv: () => (++attempts === 1 ? pending.promise : response(csv, 200, "text/csv; charset=utf-8")),
    });
    mount();
    const button = screen.getByRole("button", { name: "Download answer CSV" });
    fireEvent.click(button);
    expect(button).toBeDisabled();
    await act(async () => pending.resolve(response("<html>not CSV</html>", 200, "text/html")));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(/not a CSV file/i));
    expect(create).not.toHaveBeenCalled();
    click("Download answer CSV");
    await waitFor(() => expect(downloads).toHaveLength(1));
    expect(await blobText(blobs[0]!)).toBe(csv);
    expect(downloads[0]!.filename).toMatch(/\.csv$/);
    await waitFor(() => expect(revoke).toHaveBeenCalledWith(downloads[0]!.href));
  });

  it("uses a fresh bookmark snapshot for the small bookmark-only export", async () => {
    const state = network();
    mount();
    await waitFor(() => expect(screen.getByLabelText("Bookmark readiness")).toHaveTextContent("ready"));
    state.store.set(first, row(first, true, 3));
    click("Download bookmarks JSON");
    await waitFor(() => expect(downloads).toHaveLength(1));
    const saved = JSON.parse(await blobText(blobs[0]!));
    expect(saved).toMatchObject({
      format: "brainhub-bookmarks",
      version: 1,
      bookmarks: [row(first, true, 3)],
    });
    expect(
      state.fetchMock.mock.calls.filter((call) => String(call[0]).endsWith("/roadmaps/bookmarks")).length,
    ).toBeGreaterThanOrEqual(2);
    expect(state.fetchMock.mock.calls.some((call) => String(call[0]).includes("/data/export"))).toBe(false);
  });

  it("hydrates the initial controls after parsing server HTML without mismatches", async () => {
    network();
    const element = (
        <BookmarkProvider>
          <DataControls />
        </BookmarkProvider>
      ),
      container = document.createElement("div"),
      errors: unknown[] = [];
    const messages = vi.spyOn(console, "error").mockImplementation(() => {});
    container.innerHTML = renderToString(element);
    document.body.appendChild(container);
    let root: ReturnType<typeof hydrateRoot> | undefined;
    try {
      await act(async () => {
        root = hydrateRoot(container, element, {
          onRecoverableError: (error) => {
            errors.push(error);
          },
        });
      });
      expect(within(container).getByRole("textbox", { name: "Paste bookmark JSON" })).toHaveValue("");
      expect(within(container).getByRole("button", { name: "Parse and preview" })).toBeVisible();
      expect(errors).toEqual([]);
      expect(messages).not.toHaveBeenCalled();
    } finally {
      await act(async () => {
        root?.unmount();
      });
      container.remove();
    }
  });
});
