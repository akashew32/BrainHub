import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchCollectionProfile, type CollectionOwner } from "@/lib/collection-profile";
import {
  browserCollectionLock,
  commitCollectionBook,
  readCollectionBook,
  type CollectionLock,
} from "@/lib/collection-storage";
import {
  changeCollectionBook,
  collectionFromEditor,
  collectionSnapshot,
  collectionStorageKey,
  emptyCollectionBook,
  COLLECTION_TOPICS,
  CollectionConflict,
} from "@/lib/topic-collections";

const owner: CollectionOwner = {
  source: "http://localhost:8000/api",
  id: 1,
  name: "Learner",
  created_at: "2026-09-12T03:04:05.123456Z",
};
const uid = (n: number) => `00000000-0000-4000-8000-${n.toString(16).padStart(12, "0")}`;
const item = (n: number) =>
  collectionFromEditor(
    {
      id: uid(n),
      name: `List ${n}`,
      intention: "Keep independently checked practice separate.",
      topics: [COLLECTION_TOPICS[0].key],
      created_at: "2026-09-12T06:00:00.000Z",
    },
    "2026-09-12T06:00:00.000Z",
  );
function harness() {
  const map = new Map<string, string>();
  const storage = {
    getItem: vi.fn((key: string) => map.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => {
      map.set(key, value);
    }),
  };
  let tail = Promise.resolve();
  const lock: CollectionLock = <T>(_key: string, action: () => Promise<T>) => {
    const running = tail.then(action);
    tail = running.then(
      () => undefined,
      () => undefined,
    );
    return running;
  };
  const base = emptyCollectionBook(owner);
  const save = (n: number, options: Partial<Parameters<typeof commitCollectionBook>[0]> = {}) =>
    commitCollectionBook({
      owner,
      expectedSnapshot: collectionSnapshot(base),
      operation: { kind: "create", collection: item(n) },
      storage,
      lock,
      verifyOwner: async () => owner,
      writeId: () => uid(n + 100),
      ...options,
    });
  return { map, storage, lock, base, save };
}
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
describe("coordinated profile-bound collection storage", () => {
  it("serializes simultaneous tabs and rejects the stale second writer without a lost update", async () => {
    const h = harness(),
      results = await Promise.allSettled([h.save(1), h.save(2)]);
    expect(results[0].status).toBe("fulfilled");
    expect(results[1].status).toBe("rejected");
    if (results[1].status === "rejected") expect(results[1].reason).toBeInstanceOf(CollectionConflict);
    expect(readCollectionBook(h.storage, owner).collections.map((c) => c.name)).toEqual(["List 1"]);
    expect(h.storage.setItem).toHaveBeenCalledTimes(1);
  });
  it("rejects an equal-revision fork with different data or write ID", async () => {
    const h = harness(),
      saved = await h.save(1),
      fork = { ...saved, collections: [{ ...saved.collections[0], intention: "Changed in another tab" }] };
    h.map.set(collectionStorageKey(owner), collectionSnapshot(fork));
    await expect(h.save(2, { expectedSnapshot: collectionSnapshot(saved) })).rejects.toBeInstanceOf(
      CollectionConflict,
    );
    expect(h.storage.setItem).toHaveBeenCalledTimes(1);
  });
  it.each([
    { ...owner, id: 2 },
    { ...owner, created_at: "2026-09-12T03:04:05.123457Z" },
    { ...owner, source: "https://another.example/api" },
  ])("refuses writes after a confirmed profile identity change %#", async (current) => {
    const h = harness();
    await expect(h.save(1, { verifyOwner: async () => current })).rejects.toThrow(/profile/);
    expect(h.storage.setItem).not.toHaveBeenCalled();
    expect(h.map.size).toBe(0);
  });
  it("checks current availability after the asynchronous profile check", async () => {
    const h = harness();
    let current = true;
    await expect(
      h.save(1, {
        verifyOwner: async () => {
          current = false;
          return owner;
        },
        isCurrent: () => current,
      }),
    ).rejects.toThrow(/availability/);
    expect(h.storage.setItem).not.toHaveBeenCalled();
  });
  it("preserves existing data on storage read failure and refuses unknown schemas without resetting them", async () => {
    const h = harness();
    h.storage.getItem.mockImplementationOnce(() => {
      throw new Error("Storage blocked");
    });
    await expect(h.save(1)).rejects.toThrow("Storage blocked");
    expect(h.storage.setItem).not.toHaveBeenCalled();
    const raw = '{"version":900,"do_not_delete":"owned"}';
    h.map.set(collectionStorageKey(owner), raw);
    await expect(h.save(1)).rejects.toThrow(/schema/);
    expect(h.map.get(collectionStorageKey(owner))).toBe(raw);
  });
  it("does not claim a save on quota failure", async () => {
    const h = harness(),
      original = changeCollectionBook(h.base, { kind: "create", collection: item(1) }, uid(100));
    h.map.set(collectionStorageKey(owner), collectionSnapshot(original));
    h.storage.setItem.mockImplementation(() => {
      throw new DOMException("Quota exceeded", "QuotaExceededError");
    });
    await expect(h.save(2, { expectedSnapshot: collectionSnapshot(original) })).rejects.toThrow(/Quota/);
    expect(readCollectionBook(h.storage, owner)).toEqual(original);
  });
  it("does not claim acknowledgement if another value or a storage error is returned after writing", async () => {
    const h = harness();
    h.storage.getItem.mockReturnValueOnce(null).mockReturnValueOnce("unexpected value");
    await expect(h.save(1)).rejects.toThrow(/acknowledgement/);
    const other = harness();
    other.storage.getItem.mockReturnValueOnce(null).mockImplementationOnce(() => {
      throw new Error("Read denied");
    });
    await expect(other.save(1)).rejects.toThrow(/Read denied/);
  });
  it("requires browser coordination and does not fall back to an unsafe concurrent write", async () => {
    const action = vi.fn(async () => true);
    vi.stubGlobal("navigator", {});
    await expect(browserCollectionLock("test", action)).rejects.toThrow(/coordination/);
    expect(action).not.toHaveBeenCalled();
  });
  it("holds the Web Lock around the full asynchronous action with a bounded wait", async () => {
    const request = vi.fn(async (_key, _options, action) => action());
    vi.stubGlobal("navigator", { locks: { request } });
    expect(await browserCollectionLock("identity", async () => 42)).toBe(42);
    expect(request.mock.calls[0][0]).toBe("identity");
    expect(request.mock.calls[0][1]).toMatchObject({ mode: "exclusive" });
    expect(request.mock.calls[0][1].signal).toBeInstanceOf(AbortSignal);
  });
  it("reads missing data without any write and accepts renamed owner after a fresh confirmation", async () => {
    const h = harness();
    expect(readCollectionBook(h.storage, owner).revision).toBe(0);
    expect(h.storage.setItem).not.toHaveBeenCalled();
    const saved = await h.save(1, { verifyOwner: async () => ({ ...owner, name: "Renamed" }) });
    expect(saved.owner.name).toBe("Renamed");
  });
  it("uses no-store profile reads and never trusts a response-provided API namespace", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          version: 1,
          profile: { ...owner, source: "https://attacker.example/api", private_field: "discard" },
        }),
        { status: 200 },
      ),
    );
    vi.stubGlobal("fetch", fetcher);
    const confirmed = await fetchCollectionProfile();
    expect(confirmed.source).toBe("http://localhost:8000/api");
    expect(Object.keys(confirmed).sort()).toEqual(["created_at", "id", "name", "source"]);
    expect(fetcher.mock.calls[0][1]).toMatchObject({ cache: "no-store" });
  });
  it.each([
    { version: 2, profile: owner },
    { version: 1, profile: { ...owner, id: -1 } },
    { version: 1, profile: { ...owner, created_at: "2026-02-30T00:00:00Z" } },
  ])("fails closed for malformed profile responses %#", async (payload) => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: true, json: async () => payload })),
    );
    await expect(fetchCollectionProfile()).rejects.toThrow(/invalid/);
  });
});
