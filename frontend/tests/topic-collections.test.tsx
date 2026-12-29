import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TopicCollections, type CollectionServices } from "@/components/roadmaps/topic-collections";
import { api } from "@/lib/api";
import type { CollectionOwner } from "@/lib/collection-profile";
import {
  COLLECTION_TOPICS,
  changeCollectionBook,
  collectionFromEditor,
  collectionSnapshot,
  collectionStorageKey,
  emptyCollectionBook,
  exportCollectionArchive,
  parseCollectionBook,
  type CollectionBook,
} from "@/lib/topic-collections";
import { curriculumIndexFixture } from "./fixtures/curriculum";

const owner: CollectionOwner = {
  source: "http://localhost:8000/api",
  id: 1,
  name: "Learner",
  created_at: "2026-09-12T03:04:05.123456Z",
};
const uid = (n: number) => `00000000-0000-4000-8000-${n.toString(16).padStart(12, "0")}`;
const now = "2026-09-12T06:00:00.000Z";
const collection = (n = 1, name = "Connections") =>
  collectionFromEditor(
    {
      id: uid(n),
      name,
      intention: "Learn how these ideas connect.",
      topics: COLLECTION_TOPICS.slice(0, 2).map((t) => t.key),
      created_at: now,
    },
    now,
  );
const existing = () =>
  changeCollectionBook(emptyCollectionBook(owner), { kind: "create", collection: collection() }, uid(99));
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}
function harness(book?: CollectionBook) {
  const map = new Map<string, string>();
  if (book) map.set(collectionStorageKey(book.owner), collectionSnapshot(book));
  const storage = {
    getItem: vi.fn((key: string) => map.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => {
      map.set(key, value);
    }),
  };
  const profile = vi.fn(async () => ({ ...owner }));
  const services: CollectionServices = {
    profile,
    bookmarks: vi.fn(async () => ({ items: [] })),
    storage: () => storage,
    lock: async (_key, action) => action(),
    coordinated: () => true,
  };
  return {
    map,
    storage,
    profile,
    services,
    saved: () => parseCollectionBook(map.get(collectionStorageKey(owner)) ?? null, owner),
  };
}
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
async function ready() {
  await waitFor(() => expect(screen.getByRole("button", { name: "New collection" })).toBeEnabled());
}
function name(value: string) {
  fireEvent.change(screen.getByLabelText("Collection name"), { target: { value } });
}
function intention(value: string) {
  fireEvent.change(screen.getByLabelText("Your intention for this collection"), { target: { value } });
}
function add(key: string) {
  fireEvent.change(screen.getByLabelText("Topic to add"), { target: { value: key } });
  click("Add selected topic");
}
function refresh() {
  click("Refresh profile, availability and saved collections");
}
function storageEvent() {
  act(() => window.dispatchEvent(new StorageEvent("storage", { key: collectionStorageKey(owner) })));
}
beforeEach(() => {
  vi.spyOn(api, "curriculumIndex").mockResolvedValue(curriculumIndexFixture());
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Unexpected network write")));
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("personal device topic collections", () => {
  it("creates, orders with native keyboard controls, removes and persists canonical topics only", async () => {
    const h = harness(),
      view = render(<TopicCollections services={h.services} />);
    await ready();
    click("New collection");
    name("My probability plan");
    intention("Explain the first principles before an advanced outline.");
    const first = COLLECTION_TOPICS[0],
      outline = COLLECTION_TOPICS.find((t) => t.stageIndex === 2)!;
    add(first.key);
    add(outline.key);
    const position = screen.getByRole("combobox", { name: `Position for ${outline.topicTitle}` });
    position.focus();
    fireEvent.change(position, { target: { value: "0" } });
    expect(position).toHaveFocus();
    const list = screen.getByRole("list", { name: "Collection topic order" });
    expect(within(list).getAllByRole("link")[0]).toHaveAttribute("href", outline.href);
    expect(within(list).getByText("Curriculum outline")).toBeVisible();
    expect(within(list).getByText("Authored lesson")).toBeVisible();
    click(`Remove ${first.topicTitle} from editor`);
    click("Save collection on this device");
    await waitFor(() => expect(h.saved().collections).toHaveLength(1));
    expect(h.saved().collections[0].topics).toEqual([outline.key]);
    expect(fetch).not.toHaveBeenCalled();
    view.unmount();
    render(<TopicCollections services={h.services} />);
    await ready();
    expect(screen.getByRole("heading", { name: "My probability plan" })).toBeVisible();
  });
  it("keeps a dirty editor while refreshing saved lists and explicitly discards before opening another", async () => {
    const h = harness(existing());
    render(<TopicCollections services={h.services} />);
    await ready();
    click("Edit Connections");
    name("Raw unsaved name");
    intention("Raw unsaved intention");
    refresh();
    await ready();
    expect(screen.getByLabelText("Collection name")).toHaveValue("Raw unsaved name");
    click("New collection");
    expect(screen.getByLabelText("Your intention for this collection")).toHaveValue("Raw unsaved intention");
    expect(screen.getByRole("button", { name: "Keep editing" })).toBeVisible();
    expect(h.storage.setItem).not.toHaveBeenCalled();
  });
  it("retains raw editor and saved list through availability failure, labels unknown accurately, and retries", async () => {
    const h = harness(existing());
    render(<TopicCollections services={h.services} />);
    await ready();
    click("Edit Connections");
    name("Keep this draft");
    vi.mocked(api.curriculumIndex).mockRejectedValueOnce(new Error("Index offline"));
    refresh();
    await screen.findByText(/Lesson availability is unconfirmed/);
    expect(screen.getByRole("button", { name: "Edit Connections" })).toBeDisabled();
    expect(screen.getByLabelText("Collection name")).toHaveValue("Keep this draft");
    expect(screen.getAllByText("Availability unconfirmed").length).toBeGreaterThan(0);
    expect(screen.queryByText("Curriculum outline")).not.toBeInTheDocument();
    refresh();
    await ready();
    expect(screen.getByLabelText("Collection name")).toHaveValue("Keep this draft");
  });
  it("retains raw editor through profile outage and rechecks before a later save", async () => {
    const h = harness(existing());
    render(<TopicCollections services={h.services} />);
    await ready();
    click("Edit Connections");
    name("Draft while offline");
    h.profile.mockRejectedValueOnce(new Error("Profile offline"));
    refresh();
    await screen.findByText(/Profile offline/);
    expect(screen.getByRole("heading", { name: "Connections" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Save collection on this device" })).toBeDisabled();
    expect(screen.getByLabelText("Collection name")).toHaveValue("Draft while offline");
    refresh();
    await ready();
    click("Save collection on this device");
    await waitFor(() => expect(h.saved().collections[0].name).toBe("Draft while offline"));
  });
  it("does not reset corrupt storage or make it editable; a failed storage refresh preserves the last known list", async () => {
    const h = harness(existing());
    render(<TopicCollections services={h.services} />);
    await ready();
    click("Edit Connections");
    name("Raw draft");
    h.storage.getItem.mockImplementationOnce(() => {
      throw new Error("Storage blocked");
    });
    refresh();
    await screen.findByText(/Storage blocked/);
    expect(screen.getByRole("heading", { name: "Connections" })).toBeVisible();
    expect(screen.getByLabelText("Collection name")).toHaveValue("Raw draft");
    expect(h.storage.setItem).not.toHaveBeenCalled();
    h.map.set(collectionStorageKey(owner), '{"unsupported":true}');
    refresh();
    await screen.findByText(/supported schema/);
    expect(h.map.get(collectionStorageKey(owner))).toBe('{"unsupported":true}');
  });
  it("keeps saved lists read-only if browser write coordination is unavailable", async () => {
    const h = harness(existing());
    h.services.coordinated = () => false;
    render(<TopicCollections services={h.services} />);
    await screen.findByRole("heading", { name: "Connections" });
    expect(screen.getByRole("button", { name: "New collection" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Export shown saved collections" })).toBeEnabled();
    expect(h.storage.setItem).not.toHaveBeenCalled();
  });
  it("detects a competing tab, retains raw input, and requires explicit review before replacing", async () => {
    const h = harness(existing());
    render(<TopicCollections services={h.services} />);
    await ready();
    click("Edit Connections");
    name("My raw edits");
    const other = changeCollectionBook(
      h.saved(),
      {
        kind: "replace",
        collection: { ...collection(), name: "Other tab name", intention: "Other tab intention" },
      },
      uid(100),
    );
    h.map.set(collectionStorageKey(owner), collectionSnapshot(other));
    click("Save collection on this device");
    await screen.findByRole("region", { name: "Review collection conflict" });
    await ready();
    expect(screen.getByLabelText("Collection name")).toHaveValue("My raw edits");
    expect(h.saved().collections[0].name).toBe("Other tab name");
    expect(h.storage.setItem).not.toHaveBeenCalled();
    click("Review current saved state");
    expect(screen.getByText("Current saved name: Other tab name")).toBeVisible();
    click("Save my edits using this reviewed version");
    await waitFor(() => expect(h.saved().collections[0].name).toBe("My raw edits"));
    expect(h.saved().revision).toBe(3);
  });
  it("invalidates an already reviewed overwrite when another tab changes the saved state again", async () => {
    const h = harness(existing());
    render(<TopicCollections services={h.services} />);
    await ready();
    click("Edit Connections");
    name("My edits");
    const second = changeCollectionBook(
      h.saved(),
      { kind: "replace", collection: { ...collection(), name: "Second" } },
      uid(100),
    );
    h.map.set(collectionStorageKey(owner), collectionSnapshot(second));
    click("Save collection on this device");
    await screen.findByRole("region", { name: "Review collection conflict" });
    await ready();
    click("Review current saved state");
    const third = changeCollectionBook(
      second,
      { kind: "replace", collection: { ...collection(), name: "Third" } },
      uid(101),
    );
    h.map.set(collectionStorageKey(owner), collectionSnapshot(third));
    storageEvent();
    await ready();
    expect(screen.getByRole("button", { name: "Save my edits using this reviewed version" })).toBeDisabled();
    expect(screen.getByLabelText("Collection name")).toHaveValue("My edits");
    expect(h.saved().collections[0].name).toBe("Third");
  });
  it("offers an explicitly reviewed new copy when the edited list was removed elsewhere", async () => {
    const h = harness(existing());
    render(<TopicCollections services={h.services} />);
    await ready();
    click("Edit Connections");
    name("Recover my editor");
    h.map.set(
      collectionStorageKey(owner),
      collectionSnapshot(changeCollectionBook(h.saved(), { kind: "delete", id: uid(1) }, uid(100))),
    );
    click("Save collection on this device");
    await screen.findByRole("region", { name: "Review collection conflict" });
    await ready();
    click("Review current saved state");
    click("Save my editor as a new collection copy");
    await waitFor(() => expect(h.saved().collections).toHaveLength(1));
    expect(h.saved().collections[0].id).not.toBe(uid(1));
    expect(h.saved().collections[0].name).toBe("Recover my editor");
  });
  it("preserves typing made while a save is awaiting its fresh profile check", async () => {
    const h = harness(existing());
    render(<TopicCollections services={h.services} />);
    await ready();
    click("Edit Connections");
    name("Version captured for save");
    const pending = deferred<CollectionOwner>();
    h.profile.mockReturnValueOnce(pending.promise);
    click("Save collection on this device");
    intention("Typed while save pending");
    await act(async () => pending.resolve(owner));
    await waitFor(() => expect(h.saved().collections[0].name).toBe("Version captured for save"));
    expect(h.saved().collections[0].intention).toBe("Learn how these ideas connect.");
    expect(screen.getByLabelText("Your intention for this collection")).toHaveValue(
      "Typed while save pending",
    );
    expect(screen.getByRole("button", { name: "Save collection on this device" })).toBeEnabled();
  });
  it("does not move an old editor into a new canonical profile after refresh or before-save change", async () => {
    const h = harness(existing());
    render(<TopicCollections services={h.services} />);
    await ready();
    click("Edit Connections");
    name("Old profile draft");
    const other = { ...owner, id: 2, name: "Other learner" };
    h.profile.mockResolvedValue(other);
    click("Save collection on this device");
    await screen.findByText(/This editor belongs to the previous confirmed profile/);
    expect(screen.getByLabelText("Collection name")).toHaveValue("Old profile draft");
    expect(screen.getByRole("button", { name: "Save collection on this device" })).toBeDisabled();
    expect(h.map.has(collectionStorageKey(other))).toBe(false);
    expect(h.saved().collections[0].name).toBe("Connections");
    expect(h.storage.setItem).not.toHaveBeenCalled();
  });
  it("imports only explicitly selected and reviewed new copies, preserving the unsaved editor", async () => {
    const h = harness(existing());
    render(<TopicCollections services={h.services} />);
    await ready();
    click("Edit Connections");
    intention("Keep my raw intention");
    const archive = exportCollectionArchive(existing(), now),
      raw = JSON.stringify(archive);
    fireEvent.change(screen.getByLabelText("Collection export JSON"), { target: { value: raw } });
    click("Preview collection import");
    expect(h.storage.setItem).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Review selected collection copies" })).toBeDisabled();
    fireEvent.click(screen.getByRole("checkbox", { name: "Import a new copy of Connections (2 topics)" }));
    click("Review selected collection copies");
    expect(screen.getByText("Connections (import 1)")).toBeVisible();
    expect(h.storage.setItem).not.toHaveBeenCalled();
    refresh();
    await ready();
    expect(screen.getByLabelText("Collection export JSON")).toHaveValue(raw);
    expect(screen.getByLabelText("Your intention for this collection")).toHaveValue("Keep my raw intention");
    click("Import these new collection copies");
    await waitFor(() => expect(h.saved().collections).toHaveLength(2));
    expect(h.saved().collections[0]).toEqual(collection());
    expect(h.saved().collections[1].name).toBe("Connections (import 1)");
    expect(h.saved().collections[1].id).not.toBe(uid(1));
    expect(screen.getByLabelText("Your intention for this collection")).toHaveValue("Keep my raw intention");
    click("Save collection on this device");
    await waitFor(() => expect(h.saved().collections[0].intention).toBe("Keep my raw intention"));
  });
  it("preserves old import preview while changed raw input requires a fresh review and foreign imports never write", async () => {
    const h = harness();
    render(<TopicCollections services={h.services} />);
    await ready();
    const raw = JSON.stringify(exportCollectionArchive(existing(), now));
    fireEvent.change(screen.getByLabelText("Collection export JSON"), { target: { value: raw } });
    click("Preview collection import");
    fireEvent.click(screen.getByRole("checkbox", { name: "Import a new copy of Connections (2 topics)" }));
    click("Review selected collection copies");
    fireEvent.change(screen.getByLabelText("Collection export JSON"), { target: { value: raw + " " } });
    expect(screen.getByText("Archive preview: 1 collections")).toBeVisible();
    expect(
      screen.queryByRole("button", { name: "Import these new collection copies" }),
    ).not.toBeInTheDocument();
    const foreign = { ...exportCollectionArchive(existing(), now), owner: { ...owner, id: 2 } };
    fireEvent.change(screen.getByLabelText("Collection export JSON"), {
      target: { value: JSON.stringify(foreign) },
    });
    click("Preview collection import");
    await screen.findByText(/This archive belongs to another profile/);
    expect(h.storage.setItem).not.toHaveBeenCalled();
  });
  it("does not replace pasted raw input with a stale asynchronous file read", async () => {
    const h = harness();
    render(<TopicCollections services={h.services} />);
    await ready();
    const pending = deferred<string>(),
      file = new File(["old"], "collections.json", { type: "application/json" });
    Object.defineProperty(file, "text", { value: () => pending.promise });
    fireEvent.change(screen.getByLabelText("Collection JSON file"), { target: { files: [file] } });
    fireEvent.change(screen.getByLabelText("Collection export JSON"), {
      target: { value: "new manual input" },
    });
    await act(async () => pending.resolve("old file content"));
    expect(screen.getByLabelText("Collection export JSON")).toHaveValue("new manual input");
    expect(h.storage.setItem).not.toHaveBeenCalled();
  });
  it("loads optional owned bookmarks read-only, then adds only explicitly selected topics to the editor", async () => {
    const h = harness(),
      t = COLLECTION_TOPICS[0];
    vi.mocked(h.services.bookmarks).mockResolvedValue({
      items: [
        {
          roadmap_slug: t.roadmapSlug,
          topic_slug: t.topicSlug,
          bookmarked: true,
          revision: 2,
          available: true,
          study_url: t.href,
        },
      ],
    });
    render(<TopicCollections services={h.services} />);
    await ready();
    click("New collection");
    name("Bookmark plan");
    fireEvent.click(screen.getByText("Add from confirmed owned bookmarks"));
    click("Load confirmed bookmarks");
    const checkbox = await screen.findByRole("checkbox", { name: new RegExp(t.topicTitle) });
    expect(screen.getByRole("list", { name: "Collection topic order" }).children).toHaveLength(0);
    fireEvent.click(checkbox);
    click("Add selected bookmarked topics to editor");
    expect(
      within(screen.getByRole("list", { name: "Collection topic order" })).getByRole("link"),
    ).toHaveAttribute("href", t.href);
    expect(h.storage.setItem).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });
  it("rejects bookmark results when profile changes during loading without discarding editor input", async () => {
    const h = harness();
    render(<TopicCollections services={h.services} />);
    await ready();
    click("New collection");
    name("Keep this editor");
    fireEvent.click(screen.getByText("Add from confirmed owned bookmarks"));
    h.profile.mockResolvedValueOnce(owner).mockResolvedValueOnce({ ...owner, id: 2 });
    click("Load confirmed bookmarks");
    await screen.findByText(/The profile changed during bookmark loading/);
    expect(screen.getByLabelText("Collection name")).toHaveValue("Keep this editor");
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    expect(h.storage.setItem).not.toHaveBeenCalled();
  });
  it("requires confirmation before deleting and keeps the raw open editor after deletion", async () => {
    const h = harness(existing());
    render(<TopicCollections services={h.services} />);
    await ready();
    click("Edit Connections");
    intention("Keep this raw note");
    click("Review deletion of Connections");
    expect(h.storage.setItem).not.toHaveBeenCalled();
    click("Delete this saved collection");
    await waitFor(() => expect(h.saved().collections).toHaveLength(0));
    expect(screen.getByLabelText("Your intention for this collection")).toHaveValue("Keep this raw note");
    expect(fetch).not.toHaveBeenCalled();
  });
  it("keeps raw editor and the last acknowledged list when a save exceeds browser quota", async () => {
    const h = harness(existing());
    render(<TopicCollections services={h.services} />);
    await ready();
    click("Edit Connections");
    name("Do not lose my raw work");
    h.storage.setItem.mockImplementationOnce(() => {
      throw new DOMException("Device quota reached", "QuotaExceededError");
    });
    click("Save collection on this device");
    await screen.findByText(/Browser collection storage is full/);
    await ready();
    expect(screen.getByLabelText("Collection name")).toHaveValue("Do not lose my raw work");
    expect(h.saved().collections[0].name).toBe("Connections");
    expect(screen.getByRole("button", { name: "Save collection on this device" })).toBeEnabled();
  });
  it("refreshes an external storage clear, ignores unrelated keys and preserves the raw editor", async () => {
    const h = harness(existing());
    render(<TopicCollections services={h.services} />);
    await ready();
    click("Edit Connections");
    name("Keep work after storage clear");
    const reads = h.profile.mock.calls.length;
    act(() => window.dispatchEvent(new StorageEvent("storage", { key: "another-app-or-profile" })));
    expect(h.profile).toHaveBeenCalledTimes(reads);
    h.map.clear();
    act(() => window.dispatchEvent(new StorageEvent("storage", { key: null })));
    await ready();
    expect(screen.queryByRole("heading", { name: "Connections" })).not.toBeInTheDocument();
    expect(screen.getByLabelText("Collection name")).toHaveValue("Keep work after storage clear");
    expect(h.storage.setItem).not.toHaveBeenCalled();
    click("Save collection on this device");
    await screen.findByRole("region", { name: "Review collection conflict" });
    expect(h.storage.setItem).not.toHaveBeenCalled();
  });
  it("ignores an older profile response after a later refresh has confirmed another owner", async () => {
    const h = harness(existing());
    render(<TopicCollections services={h.services} />);
    await ready();
    click("Edit Connections");
    name("Raw old-owner editor");
    const older = deferred<CollectionOwner>(),
      newer = deferred<CollectionOwner>(),
      other = { ...owner, id: 2, name: "New owner" };
    h.profile.mockReturnValueOnce(older.promise).mockReturnValueOnce(newer.promise);
    storageEvent();
    storageEvent();
    await act(async () => newer.resolve(other));
    await screen.findByText(/Confirmed profile: New owner/);
    await act(async () => older.resolve(owner));
    expect(screen.getByText(/Confirmed profile: New owner/)).toBeVisible();
    expect(screen.getByLabelText("Collection name")).toHaveValue("Raw old-owner editor");
    expect(screen.getByRole("button", { name: "Save collection on this device" })).toBeDisabled();
    expect(h.storage.setItem).not.toHaveBeenCalled();
  });
  it("exports a preserved valid raw editor while profile is unavailable, releases the download URL and never writes learning records", async () => {
    const h = harness(existing());
    render(<TopicCollections services={h.services} />);
    await ready();
    click("Edit Connections");
    name("Offline draft to back up");
    h.profile.mockRejectedValueOnce(new Error("Profile offline"));
    refresh();
    await screen.findByText(/Profile offline/);
    const create = vi.fn(() => "blob:collection-test"),
      revoke = vi.fn();
    vi.stubGlobal(
      "URL",
      Object.assign(class extends URL {}, { createObjectURL: create, revokeObjectURL: revoke }),
    );
    const clickAnchor = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    click("Export unsaved collection");
    expect(create).toHaveBeenCalledTimes(1);
    expect(clickAnchor).toHaveBeenCalledTimes(1);
    expect(revoke).toHaveBeenCalledWith("blob:collection-test");
    expect(document.querySelector("a[download]")).toBeNull();
    expect(h.storage.setItem).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });
  it("shows input validation with an associated message while preserving the raw intention", async () => {
    const h = harness();
    render(<TopicCollections services={h.services} />);
    await ready();
    click("New collection");
    name("Valid name");
    intention("Unsupported\u0000intention");
    const input = screen.getByLabelText("Your intention for this collection");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAccessibleDescription(/unsupported control characters/);
    expect(input).toHaveValue("Unsupported\u0000intention");
    expect(screen.getByRole("button", { name: "Save collection on this device" })).toBeDisabled();
  });
  it("hydrates actual server markup without reading storage during SSR or losing profile-bound saved lists", async () => {
    const h = harness(existing()),
      html = renderToString(<TopicCollections services={h.services} />);
    expect(html).toContain("Loading device collections");
    expect(h.storage.getItem).not.toHaveBeenCalled();
    const container = document.createElement("div");
    container.innerHTML = html;
    document.body.appendChild(container);
    const errors = vi.fn();
    let root!: Root;
    await act(async () => {
      root = hydrateRoot(container, <TopicCollections services={h.services} />, {
        onRecoverableError: errors,
      });
    });
    await ready();
    expect(screen.getByRole("heading", { name: "Connections" })).toBeVisible();
    expect(errors).not.toHaveBeenCalled();
    await act(async () => root.unmount());
    container.remove();
  });
  it("hydrates safely with unavailable storage and never claims the profile has an empty collection list", async () => {
    const h = harness();
    h.services.storage = () => {
      throw new Error("Browser storage unavailable");
    };
    const html = renderToString(<TopicCollections services={h.services} />),
      container = document.createElement("div");
    container.innerHTML = html;
    document.body.appendChild(container);
    const errors = vi.fn();
    let root!: Root;
    await act(async () => {
      root = hydrateRoot(container, <TopicCollections services={h.services} />, {
        onRecoverableError: errors,
      });
    });
    await screen.findByText(/Browser storage unavailable/);
    expect(errors).not.toHaveBeenCalled();
    expect(screen.queryByText(/No collections are saved/)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "New collection" })).toBeDisabled();
    await act(async () => root.unmount());
    container.remove();
  });
});
