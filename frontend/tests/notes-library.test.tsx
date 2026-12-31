import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { StrictMode } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NotesLibrary } from "@/components/roadmaps/notes-library";
import { parseNoteFilters } from "@/lib/notes-library";
import { buildRoadmapSearchIndex } from "@/lib/roadmap-search";
import {
  archivedNote,
  deferredNote,
  discreteNote,
  exactNote,
  loadedSources,
  noteCurriculum,
  noteKey,
  noteOwner,
  noteResponse,
  probabilityNote,
  profileList,
  profileNote,
} from "./notes-library-fixtures";

function network(read: () => Promise<Response> = async () => noteResponse(loadedSources().profile.value)) {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const fetch = vi.fn(async (input: unknown, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, init });
    if (url.endsWith("/roadmaps/curriculum")) return noteResponse(noteCurriculum);
    if (url.endsWith("/roadmaps/profile-notes?existing_only=true")) return read();
    throw new Error("Unexpected library request: " + url);
  });
  vi.stubGlobal("fetch", fetch);
  return { calls, fetch };
}
function seed() {
  for (const note of loadedSources().browser.value!.lesson_notes)
    localStorage.setItem(noteKey(`${note.roadmap_slug}:${note.topic_slug}`), note.text);
}
async function mount(params: Record<string, string> = {}) {
  const view = render(<NotesLibrary initialFilters={parseNoteFilters(params)} />);
  await waitFor(() => expect(screen.getByRole("button", { name: "Refresh profile notes" })).toBeEnabled());
  return view;
}
const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const search = (value: string) =>
  fireEvent.change(screen.getByRole("searchbox", { name: "Search note text, topic or subject" }), {
    target: { value },
  });
const choose = (label: string, value: string) =>
  fireEvent.change(screen.getByRole("combobox", { name: label }), { target: { value } });
const draft = () => screen.getByRole("textbox", { name: "Visit-only recovery draft" });
const editDraft = (value: string) => fireEvent.change(draft(), { target: { value } });
function card(id: string) {
  const topic = buildRoadmapSearchIndex().find((row) => row.key === id);
  const [subject, slug] = id.split(":");
  return screen.getByRole("article", {
    name: `${topic?.topicTitle ?? slug} — ${topic?.roadmapTitle ?? subject}`,
  });
}
function open(id = probabilityNote) {
  const row = card(id);
  fireEvent.click(within(row).getByRole("button", { name: /^(Review copies|Reopen note)/ }));
}
function downloads() {
  const blobs: Blob[] = [],
    anchors: Array<{ href: string; filename: string }> = [];
  const create = vi.fn((blob: Blob) => {
    blobs.push(blob);
    return "blob:notes-recovery";
  });
  const revoke = vi.fn();
  vi.stubGlobal(
    "URL",
    class extends URL {
      static createObjectURL = create;
      static revokeObjectURL = revoke;
    },
  );
  const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    anchors.push({ href: this.href, filename: this.download });
  });
  return { blobs, anchors, create, revoke, click };
}
const blobText = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsText(blob);
  });
beforeEach(() => {
  localStorage.clear();
  window.history.replaceState({}, "", "/roadmaps/notes");
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("separate read-only browser and owned profile note discovery", () => {
  it("keeps an uninitialized profile unknown without inventing a zero-note owned profile", async () => {
    seed();
    const { calls } = network(async () =>
      noteResponse({ version: 1, profile_state: "uninitialized", profile: null, items: [] }),
    );
    const set = vi.spyOn(Storage.prototype, "setItem");
    await mount();
    expect(screen.getByText(/No established local profile was found/)).toBeVisible();
    expect(screen.queryByText(/0 profile note copies found/)).not.toBeInTheDocument();
    expect(card(probabilityNote)).toBeVisible();
    open();
    expect(screen.getByText(/Saved state is unknown; this is not proof/)).toBeVisible();
    expect(
      calls
        .filter(({ url }) => url.includes("profile-notes"))
        .every(({ url }) => url.endsWith("?existing_only=true")),
    ).toBe(true);
    expect(set).not.toHaveBeenCalled();
  });
  it("retains prior owner snapshots and a recovery draft if the profile mapping later becomes unavailable", async () => {
    seed();
    let initialized = true;
    network(async () =>
      noteResponse(
        initialized
          ? profileList()
          : { version: 1, profile_state: "uninitialized", profile: null, items: [] },
      ),
    );
    await mount();
    open();
    editDraft("Keep previous owner draft");
    initialized = false;
    click("Refresh profile notes");
    await screen.findByText(/No established local profile was found/);
    expect(draft()).toHaveValue("Keep previous owner draft");
    expect(screen.getByLabelText("Reviewed profile note text").textContent).toBe(exactNote);
    expect(screen.getByText(/Profile snapshot: current state unknown/)).toBeVisible();
    click("Review latest loaded copies; keep my draft");
    expect(screen.getByText(/previous successfully read text is retained/)).toBeVisible();
    expect(draft()).toHaveValue("Keep previous owner draft");
  });
  it("renders a deterministic server preview without browser reads or requests", () => {
    seed();
    const { fetch } = network(),
      get = vi.spyOn(Storage.prototype, "getItem"),
      set = vi.spyOn(Storage.prototype, "setItem");
    const html = renderToString(<NotesLibrary />);
    expect(html).toContain("Browser notes have not been read yet");
    expect(html).not.toContain(exactNote);
    expect(fetch).not.toHaveBeenCalled();
    expect(get).not.toHaveBeenCalled();
    expect(set).not.toHaveBeenCalled();
  });
  it("loads both sources independently, shows exact identities and makes only GET requests", async () => {
    seed();
    localStorage.setItem("brainhub:roadmap-progress:v1", "other data");
    const { calls } = network(),
      set = vi.spyOn(Storage.prototype, "setItem"),
      get = vi.spyOn(Storage.prototype, "getItem"),
      remove = vi.spyOn(Storage.prototype, "removeItem"),
      cookie = vi.spyOn(document, "cookie", "set");
    await mount();
    expect(screen.getAllByRole("article")).toHaveLength(3);
    expect(card(probabilityNote)).toHaveTextContent("Stage 1");
    expect(card(discreteNote)).toHaveTextContent("Stage 3");
    expect(screen.getByText(/not attributed to the current profile/)).toBeVisible();
    expect(calls.every(({ init }) => !init?.method || init.method === "GET")).toBe(true);
    expect(calls.every(({ init }) => init?.body === undefined)).toBe(true);
    expect(get.mock.calls.every(([key]) => String(key).startsWith("brainhub:lesson-notes:v1:"))).toBe(true);
    expect(set).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
    expect(cookie).not.toHaveBeenCalled();
  });
  it("filters text, subject, stage, source and comparison without leaking private search into the URL", async () => {
    seed();
    network();
    await mount();
    const url = vi.spyOn(window.history, "replaceState");
    search("labeled allocations");
    expect(screen.getAllByRole("article")).toHaveLength(1);
    expect(card(discreteNote)).toBeVisible();
    search("stars bars");
    choose("Stage", "1");
    expect(screen.getAllByRole("article")).toHaveLength(1);
    expect(card(probabilityNote)).toBeVisible();
    choose("Stage", "all");
    choose("Subject", "discrete-math");
    expect(card(discreteNote)).toBeVisible();
    choose("Read comparison", "matching");
    expect(screen.queryAllByRole("article")).toHaveLength(0);
    click("Clear note filters");
    choose("Note source", "both");
    expect(screen.getAllByRole("article")).toHaveLength(3);
    expect(url).not.toHaveBeenCalled();
  });
  it("preserves a pinned comparison and draft through filtering, reset, closing and other reviews", async () => {
    seed();
    network();
    await mount();
    open();
    expect(screen.getByRole("heading", { name: /^Review:/ })).toHaveFocus();
    editDraft("  My unfinished recovery (\nDo not trim  ");
    search("no matching topic");
    expect(screen.queryAllByRole("article")).toHaveLength(0);
    expect(draft()).toHaveValue("  My unfinished recovery (\nDo not trim  ");
    click("Clear note filters");
    open(discreteNote);
    editDraft("Other draft");
    open();
    expect(draft()).toHaveValue("  My unfinished recovery (\nDo not trim  ");
    click("Close review; keep draft in this visit");
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    open();
    expect(draft()).toHaveValue("  My unfinished recovery (\nDo not trim  ");
  });
  it("keeps whitespace and separate copy snapshots until an explicit draft replacement", async () => {
    seed();
    network();
    await mount();
    open();
    expect(screen.getByLabelText("Reviewed browser note text").textContent).toBe(exactNote);
    expect(screen.getByLabelText("Reviewed profile note text").textContent).toBe(exactNote);
    editDraft("my own text");
    click("Replace recovery draft with reviewed profile text");
    expect(draft()).toHaveValue(exactNote.replace(/\r\n/g, "\n"));
    expect(localStorage.getItem(noteKey())).toBe(exactNote);
  });
  it("refreshes profile revisions and owners without replacing a reviewed snapshot or typed draft", async () => {
    seed();
    let list = loadedSources().profile.value!;
    network(async () => noteResponse(list));
    await mount();
    open();
    editDraft("Unsaved recovery draft");
    list = {
      ...profileList([profileNote(probabilityNote, "New owner text", 4)]),
      profile: { ...noteOwner, id: 8, name: "Disposable profile B" },
    };
    click("Refresh profile notes");
    await screen.findByText("Disposable profile B");
    expect(draft()).toHaveValue("Unsaved recovery draft");
    expect(screen.getByLabelText("Reviewed profile note text").textContent).toBe(exactNote);
    expect(screen.getByText(/owner, revision, presence or text changed since this review/)).toBeVisible();
    click("Review latest loaded copies; keep my draft");
    expect(screen.getByLabelText("Reviewed profile note text")).toHaveTextContent("New owner text");
    expect(draft()).toHaveValue("Unsaved recovery draft");
  });
  it("detects a same-text profile revision conflict and never calls a save", async () => {
    seed();
    let list = profileList();
    const { calls } = network(async () => noteResponse(list));
    await mount();
    open();
    list = profileList([profileNote(probabilityNote, exactNote, 4)]);
    click("Refresh profile notes");
    await waitFor(() =>
      expect(screen.getByText(/owner, revision, presence or text changed since this review/)).toBeVisible(),
    );
    expect(screen.getByText(/two texts in this reviewed snapshot match/)).toBeVisible();
    expect(calls.every(({ init }) => !init?.method || init.method === "GET")).toBe(true);
  });
  it("reacts to browser storage changes without overwriting an open review or recovery draft", async () => {
    seed();
    network();
    await mount();
    open();
    editDraft("Keep local draft");
    localStorage.setItem(noteKey(), "Other tab text");
    const set = vi.spyOn(Storage.prototype, "setItem");
    fireEvent(window, new StorageEvent("storage", { key: noteKey() }));
    expect(screen.getByText(/Browser snapshot: changed since this review/)).toBeVisible();
    expect(screen.getByLabelText("Reviewed browser note text").textContent).toBe(exactNote);
    expect(draft()).toHaveValue("Keep local draft");
    click("Review latest loaded copies; keep my draft");
    expect(screen.getByLabelText("Reviewed browser note text")).toHaveTextContent("Other tab text");
    expect(draft()).toHaveValue("Keep local draft");
    expect(set).not.toHaveBeenCalled();
  });
  it("ignores unrelated storage events and handles clear events without discarding drafts", async () => {
    seed();
    network();
    await mount();
    open();
    editDraft("Retained across clear");
    const get = vi.spyOn(Storage.prototype, "getItem");
    fireEvent(window, new StorageEvent("storage", { key: "other-app-key" }));
    expect(get).not.toHaveBeenCalled();
    localStorage.clear();
    fireEvent(window, new StorageEvent("storage", { key: null }));
    expect(draft()).toHaveValue("Retained across clear");
    expect(screen.getByText(/Browser snapshot: changed since this review/)).toBeVisible();
  });
  it("treats profile failure as unknown while browser notes stay searchable and retryable", async () => {
    seed();
    let fail = true;
    network(async () => {
      if (fail) throw new Error("offline");
      return noteResponse(profileList());
    });
    await mount();
    expect(screen.getByText("Profile source unavailable · saved state unknown.")).toBeVisible();
    expect(card(probabilityNote)).toBeVisible();
    open();
    expect(screen.getByText(/Saved state is unknown; this is not proof/)).toBeVisible();
    editDraft("Retain through retry");
    fail = false;
    click("Refresh profile notes");
    await screen.findByText(/1 profile note copies found/);
    expect(draft()).toHaveValue("Retain through retry");
    expect(screen.queryByLabelText("Reviewed profile note text")).not.toBeInTheDocument();
    click("Review latest loaded copies; keep my draft");
    expect(screen.getByLabelText("Reviewed profile note text").textContent).toBe(exactNote);
  });
  it("treats browser failure independently from the profile and recovers only after an explicit read", async () => {
    seed();
    const failure = vi.spyOn(Storage.prototype, "key").mockImplementation(() => {
      throw new Error("blocked");
    });
    network();
    await mount();
    expect(screen.getByText("Browser source unavailable · saved state unknown.")).toBeVisible();
    expect(screen.getByText(/3 profile note copies found/)).toBeVisible();
    open();
    expect(screen.queryByLabelText("Reviewed browser note text")).not.toBeInTheDocument();
    editDraft("Profile recovery");
    failure.mockRestore();
    click("Refresh browser notes");
    expect(draft()).toHaveValue("Profile recovery");
    click("Review latest loaded copies; keep my draft");
    expect(screen.getByLabelText("Reviewed browser note text").textContent).toBe(exactNote);
  });
  it("retains earlier profile text after malformed refresh instead of presenting an empty collection", async () => {
    seed();
    let invalid = false;
    network(async () => noteResponse(invalid ? { version: 1, items: [] } : loadedSources().profile.value));
    await mount();
    invalid = true;
    click("Refresh profile notes");
    await screen.findByText("Profile source unavailable · saved state unknown.");
    expect(screen.getAllByRole("article")).toHaveLength(3);
    open();
    expect(screen.getByText(/previous successfully read text is retained/)).toBeVisible();
    expect(screen.getByLabelText("Reviewed profile note text").textContent).toBe(exactNote);
  });
  it("keeps saved empty strings distinct from missing notes", async () => {
    localStorage.setItem(noteKey(), "");
    network(async () => noteResponse(profileList([])));
    await mount();
    expect(screen.getAllByRole("article")).toHaveLength(1);
    expect(screen.getByText("(Empty saved note)")).toBeVisible();
    open();
    expect(screen.getByText("(Empty saved copy)")).toBeVisible();
    expect(screen.getByText(/No saved copy was found in this successful read/)).toBeVisible();
  });
  it("keeps archived notes readable and downloadable without fabricating an editor or lesson link", async () => {
    seed();
    network();
    await mount();
    choose("Stage", "archived");
    open(archivedNote);
    expect(screen.getByText(/outside the current topic catalog/)).toBeVisible();
    expect(
      screen.queryByRole("link", { name: "Open protected note editor in a new tab" }),
    ).not.toBeInTheDocument();
    const result = downloads();
    click("Download recovery JSON");
    expect(result.anchors[0].filename).toMatch(/retired-subject-retired-topic\.json$/);
    const data = JSON.parse(await blobText(result.blobs[0]));
    expect(data.lesson_id).toBe(archivedNote);
    expect(data.reviewed_browser.text).toBe("Archived browser note");
  });
  it("prepares exact TXT and notes-only JSON with transparent line endings and honest status", async () => {
    seed();
    network();
    await mount();
    open();
    const result = downloads(),
      set = vi.spyOn(Storage.prototype, "setItem");
    click("Download draft TXT");
    expect(await blobText(result.blobs[0])).toBe(exactNote);
    expect(result.blobs[0].type).toBe("text/plain;charset=utf-8");
    click("Download recovery JSON");
    const data = JSON.parse(await blobText(result.blobs[1]));
    expect(data.recovery_draft.text).toBe(exactNote);
    expect(data.reviewed_browser.text).toBe(exactNote);
    expect(data.reviewed_profile.copy.revision).toBe(3);
    expect(result.revoke).toHaveBeenCalledTimes(2);
    expect(document.querySelector("a[download]")).toBeNull();
    expect(set).not.toHaveBeenCalled();
    expect(screen.getByText(/Confirm the file in your browser/)).toBeVisible();
    editDraft("changed after download");
    expect(screen.queryByText(/JSON recovery download prepared/)).not.toBeInTheDocument();
  });
  it("recovers malformed Unicode through JSON while refusing a silently sanitized TXT", async () => {
    localStorage.setItem(noteKey(), "raw\uD800tail");
    network(async () => noteResponse(profileList([])));
    await mount();
    open();
    const result = downloads();
    click("Download draft TXT");
    expect(result.create).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent("Download recovery JSON to preserve it exactly");
    click("Download recovery JSON");
    expect(JSON.parse(await blobText(result.blobs[0])).recovery_draft.text).toBe("raw\uD800tail");
  });
  it("retains the draft and cleans up object URLs when download creation fails", async () => {
    seed();
    network();
    await mount();
    open();
    editDraft("still here");
    const result = downloads();
    result.click.mockImplementation(() => {
      throw new Error("download blocked");
    });
    click("Download draft TXT");
    expect(screen.getByRole("alert")).toHaveTextContent("Your draft remains here");
    expect(draft()).toHaveValue("still here");
    expect(result.revoke).toHaveBeenCalledWith("blob:notes-recovery");
    expect(document.querySelector("a[download]")).toBeNull();
  });
  it("shows literal markup as text without executing or importing it", async () => {
    const text = '<img src=x onerror="alert(1)"> {"grades":[100]}';
    localStorage.setItem(noteKey(), text);
    network(async () => noteResponse(profileList([])));
    await mount();
    open();
    expect(screen.getByLabelText("Reviewed browser note text").textContent).toBe(text);
    expect(document.querySelector("img[onerror]")).toBeNull();
    expect(draft()).toHaveValue(text);
  });
  it("paginates bounded result cards while retaining drafts outside the current page", async () => {
    network(async () =>
      noteResponse(
        profileList(
          Array.from({ length: 25 }, (_, i) =>
            profileNote(`retired-subject:topic-${String(i).padStart(2, "0")}`, `note ${i}`),
          ),
        ),
      ),
    );
    await mount();
    expect(screen.getAllByRole("article")).toHaveLength(20);
    click("Next notes page");
    expect(screen.getAllByRole("article")).toHaveLength(5);
    open("retired-subject:topic-24");
    editDraft("Last page draft");
    click("Previous notes page");
    expect(draft()).toHaveValue("Last page draft");
  });
  it("uses unique labels, described drafts, explicit button types and new-tab protected entry points", async () => {
    seed();
    network();
    const view = await mount();
    open();
    const ids = [...view.container.querySelectorAll("[id]")].map((node) => node.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const label of view.container.querySelectorAll<HTMLLabelElement>("label[for]"))
      expect(document.getElementById(label.htmlFor)).not.toBeNull();
    for (const node of view.container.querySelectorAll("[aria-describedby]"))
      for (const id of node.getAttribute("aria-describedby")!.split(" "))
        expect(document.getElementById(id)).not.toBeNull();
    for (const button of screen.getAllByRole("button")) {
      expect(button).toHaveAttribute("type", "button");
      expect(button.className).toContain("min-h-11");
    }
    expect(screen.getByRole("link", { name: "Open protected note editor in a new tab" })).toHaveAttribute(
      "href",
      "/roadmaps/notes?edit=probability%3Astars-and-bars",
    );
    expect(screen.getByRole("link", { name: "Open protected note editor in a new tab" })).toHaveAttribute(
      "target",
      "_blank",
    );
  });
  it("prevents repeated clicks from duplicating a pending profile refresh", async () => {
    seed();
    const pending = deferredNote<Response>();
    let call = 0;
    const { calls } = network(async () => (++call === 1 ? noteResponse(profileList()) : pending.promise));
    await mount();
    click("Refresh profile notes");
    click("Refresh profile notes");
    expect(calls.filter(({ url }) => url.endsWith("/profile-notes?existing_only=true"))).toHaveLength(2);
    expect(screen.getByRole("button", { name: "Refresh profile notes" })).toBeDisabled();
    await act(async () => pending.resolve(noteResponse(profileList())));
    expect(screen.getByRole("button", { name: "Refresh profile notes" })).toBeEnabled();
  });
  it("does not apply a late response from an unmounted library to a new profile view", async () => {
    const pending = deferredNote<Response>();
    let call = 0;
    network(async () =>
      ++call === 1
        ? pending.promise
        : noteResponse({ ...profileList(), profile: { ...noteOwner, id: 8, name: "New view owner" } }),
    );
    const old = render(<NotesLibrary />);
    await waitFor(() => expect(call).toBe(1));
    old.unmount();
    await mount();
    await screen.findByText("New view owner");
    await act(async () => pending.resolve(noteResponse(profileList())));
    expect(screen.getByText("New view owner")).toBeVisible();
    expect(screen.queryByText("Disposable profile A")).not.toBeInTheDocument();
  });
  it("survives Strict Mode effect replay without duplicating the owned profile list request", async () => {
    seed();
    const { calls } = network();
    render(
      <StrictMode>
        <NotesLibrary />
      </StrictMode>,
    );
    await waitFor(() => expect(screen.getAllByRole("article")).toHaveLength(3));
    expect(calls.filter(({ url }) => url.endsWith("/profile-notes?existing_only=true"))).toHaveLength(1);
  });
  it("hydrates parsed server HTML and runs real read, review, filter and recovery handlers", async () => {
    seed();
    network();
    const result = downloads(),
      errors: unknown[] = [],
      consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    const container = document.createElement("div");
    container.innerHTML = renderToString(<NotesLibrary />);
    document.body.appendChild(container);
    let root: ReturnType<typeof hydrateRoot> | undefined;
    try {
      await act(async () => {
        root = hydrateRoot(container, <NotesLibrary />, {
          onRecoverableError: (error) => errors.push(error),
        });
      });
      await waitFor(() => expect(within(container).getAllByRole("article")).toHaveLength(3));
      fireEvent.click(
        within(container).getAllByRole("button", { name: "Review copies and recover text" })[0],
      );
      fireEvent.change(within(container).getByRole("textbox", { name: "Visit-only recovery draft" }), {
        target: { value: "Hydrated draft" },
      });
      fireEvent.change(within(container).getByRole("searchbox"), { target: { value: "nothing matches" } });
      expect(within(container).getByRole("textbox", { name: "Visit-only recovery draft" })).toHaveValue(
        "Hydrated draft",
      );
      fireEvent.click(within(container).getByRole("button", { name: "Download recovery JSON" }));
      expect(JSON.parse(await blobText(result.blobs[0])).recovery_draft.text).toBe("Hydrated draft");
      expect(errors).toEqual([]);
      expect(consoleError).not.toHaveBeenCalled();
    } finally {
      await act(async () => root?.unmount());
      container.remove();
    }
  });
});
