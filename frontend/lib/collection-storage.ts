import {
  collectionOwnerKey,
  fetchCollectionProfile,
  sameCollectionOwner,
  type CollectionOwner,
} from "@/lib/collection-profile";
import {
  changeCollectionBook,
  collectionSnapshot,
  collectionStorageKey,
  CollectionConflict,
  parseCollectionBook,
  type CollectionBook,
  type CollectionOperation,
} from "@/lib/topic-collections";

export type CollectionStorage = Pick<Storage, "getItem" | "setItem">;
export type CollectionLock = <T>(key: string, action: () => Promise<T>) => Promise<T>;
export const browserCollectionLock: CollectionLock = async (key, action) => {
  if (typeof navigator === "undefined" || !navigator.locks?.request)
    throw new Error(
      "Browser storage write coordination is unavailable. Saved collections are read-only; your editor is preserved.",
    );
  return navigator.locks.request(key, { mode: "exclusive", signal: AbortSignal.timeout(12_000) }, action);
};
export function readCollectionBook(storage: Pick<Storage, "getItem">, owner: CollectionOwner) {
  return parseCollectionBook(storage.getItem(collectionStorageKey(owner)), owner);
}
export async function commitCollectionBook({
  owner,
  expectedSnapshot,
  operation,
  storage,
  lock = browserCollectionLock,
  verifyOwner = fetchCollectionProfile,
  isCurrent = () => true,
  writeId = () => crypto.randomUUID(),
}: {
  owner: CollectionOwner;
  expectedSnapshot: string;
  operation: CollectionOperation;
  storage: CollectionStorage;
  lock?: CollectionLock;
  verifyOwner?: () => Promise<CollectionOwner>;
  isCurrent?: () => boolean;
  writeId?: () => string;
}): Promise<CollectionBook> {
  return lock(`brainhub:topic-collections:${collectionOwnerKey(owner)}`, async () => {
    const confirmed = await verifyOwner();
    if (!sameCollectionOwner(owner, confirmed) || !isCurrent())
      throw new Error(
        "The profile or current availability changed. Your editor and import preview have been kept; refresh before saving.",
      );
    const current = readCollectionBook(storage, owner);
    if (collectionSnapshot(current) !== expectedSnapshot) throw new CollectionConflict();
    const next = changeCollectionBook({ ...current, owner: confirmed }, operation, writeId());
    const serialized = collectionSnapshot(next);
    storage.setItem(collectionStorageKey(owner), serialized);
    if (storage.getItem(collectionStorageKey(owner)) !== serialized)
      throw new CollectionConflict(
        "The save acknowledgement could not be confirmed. Reload saved collections before retrying; your editor is intact.",
      );
    return next;
  });
}
