export type CollectionOwner = { source: string; id: number; created_at: string; name: string };
export function collectionApiSource() {
  const configured = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000/api";
  const source = new URL(
    configured,
    typeof window === "undefined" ? "http://localhost" : window.location.origin,
  );
  if (
    !/^https?:$/.test(source.protocol) ||
    source.username ||
    source.password ||
    source.search ||
    source.hash
  )
    throw new Error("The API location cannot identify a collection profile.");
  return source.href.replace(/\/$/, "");
}
const record = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);
function profileInstant(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const match = /^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)(?:\.(\d{1,6}))?Z$/.exec(value);
  if (!match || !Number.isFinite(Date.parse(value))) return false;
  return new Date(value).toISOString() === `${match[1]}.${(match[2] ?? "").padEnd(3, "0").slice(0, 3)}Z`;
}
export function validCollectionOwner(value: unknown): value is CollectionOwner {
  if (
    !record(value) ||
    typeof value.source !== "string" ||
    value.source.length > 2048 ||
    !Number.isSafeInteger(value.id) ||
    (value.id as number) < 1 ||
    typeof value.name !== "string" ||
    value.name.length > 120 ||
    !profileInstant(value.created_at)
  )
    return false;
  try {
    const url = new URL(value.source);
    return (
      /^https?:$/.test(url.protocol) &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash &&
      url.href.replace(/\/$/, "") === value.source
    );
  } catch {
    return false;
  }
}
export function collectionOwnerKey(owner: CollectionOwner) {
  if (!validCollectionOwner(owner)) throw new Error("A confirmed profile is required for collections.");
  return `${encodeURIComponent(owner.source)}:${owner.id}:${encodeURIComponent(owner.created_at)}`;
}
export function sameCollectionOwner(a: CollectionOwner, b: CollectionOwner) {
  return collectionOwnerKey(a) === collectionOwnerKey(b);
}
export async function fetchCollectionProfile(): Promise<CollectionOwner> {
  const source = collectionApiSource(),
    response = await fetch(`${source}/roadmaps/profile`, {
      cache: "no-store",
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(12_000),
    });
  if (!response.ok)
    throw new Error("The current profile could not be confirmed. Saved collections remain read-only.");
  const payload: unknown = await response.json();
  if (!record(payload) || payload.version !== 1 || !record(payload.profile))
    throw new Error("The profile response is invalid. Your editor has been kept.");
  const owner = {
    source,
    id: payload.profile.id,
    name: payload.profile.name,
    created_at: payload.profile.created_at,
  };
  if (!validCollectionOwner(owner))
    throw new Error("The profile response is invalid. Your editor has been kept.");
  return owner;
}
