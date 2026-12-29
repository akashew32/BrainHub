/** Explicit durable-local-profile copies, separate from browser note storage. */
const base = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000/api";
export type NoteProfile = { id: number; name: string; created_at: string };
export type ProfileLessonNote = {
  lesson_id: string;
  roadmap_slug: string;
  topic_slug: string;
  text: string;
  revision: number;
  exists: boolean;
  created_at: string | null;
  updated_at: string | null;
};
export type ProfileNoteResponse = { version: 1; profile: NoteProfile; note: ProfileLessonNote };
export class ProfileNoteError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = "ProfileNoteError";
  }
}
const record = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const timestamp = (value: unknown): value is string =>
  typeof value === "string" &&
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/.test(value) &&
  Number.isFinite(Date.parse(value));
export function sameNoteProfile(a: NoteProfile, b: NoteProfile) {
  return a.id === b.id && a.created_at === b.created_at;
}
export function splitLessonId(lessonId: string): [string, string] | null {
  const parts = lessonId.split(":");
  return parts.length === 2 &&
    parts.every((part) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(part)) &&
    parts[0].length <= 80 &&
    parts[1].length <= 160
    ? [parts[0], parts[1]]
    : null;
}
export function validProfileNote(value: unknown, lessonId: string): value is ProfileNoteResponse {
  if (!record(value) || value.version !== 1 || !record(value.profile) || !record(value.note)) return false;
  const p = value.profile,
    n = value.note,
    parts = splitLessonId(lessonId);
  return (
    Boolean(parts) &&
    Number.isSafeInteger(p.id) &&
    (p.id as number) > 0 &&
    typeof p.name === "string" &&
    p.name.length <= 120 &&
    timestamp(p.created_at) &&
    n.lesson_id === lessonId &&
    n.roadmap_slug === parts![0] &&
    n.topic_slug === parts![1] &&
    typeof n.text === "string" &&
    Array.from(n.text).length <= 4000 &&
    !n.text.includes("\u0000") &&
    !/[\uD800-\uDFFF]/u.test(n.text) &&
    Number.isInteger(n.revision) &&
    (n.revision as number) >= 0 &&
    (n.revision as number) <= 2147483647 &&
    typeof n.exists === "boolean" &&
    (n.exists
      ? (n.revision as number) > 0 && timestamp(n.created_at) && timestamp(n.updated_at)
      : n.revision === 0 && n.text === "" && n.created_at === null && n.updated_at === null)
  );
}
async function request(
  lessonId: string,
  body?: { text: string; revision: number; expected_profile: { id: number; created_at: string } },
): Promise<ProfileNoteResponse> {
  const parts = splitLessonId(lessonId);
  if (!parts)
    throw new ProfileNoteError("This lesson identifier is unavailable. Your browser text is preserved.", 422);
  let response: Response;
  try {
    response = await fetch(
      `${base}/roadmaps/profile-notes/${encodeURIComponent(parts[0])}/${encodeURIComponent(parts[1])}`,
      {
        method: body ? "PUT" : "GET",
        body: body ? JSON.stringify(body) : undefined,
        cache: "no-store",
        signal: AbortSignal.timeout(12000),
        headers: { "Content-Type": "application/json", Accept: "application/json" },
      },
    );
  } catch {
    throw new ProfileNoteError(
      "Profile notes could not be reached. Your browser text remains in the editor. Retry the intended action when ready.",
      0,
    );
  }
  let value: unknown;
  try {
    value = await response.json();
  } catch {
    throw new ProfileNoteError(
      "The profile note response was interrupted or unreadable. Your browser text is preserved; retry only your intended save.",
      response.ok ? 502 : response.status,
    );
  }
  if (!response.ok)
    throw new ProfileNoteError(
      record(value) && typeof value.detail === "string"
        ? value.detail
        : "The profile note could not be read or saved. Your browser text is preserved.",
      response.status,
    );
  if (!validProfileNote(value, lessonId))
    throw new ProfileNoteError(
      "The profile note response could not be verified. Your browser text is preserved.",
      502,
    );
  return value;
}
export const profileLessonNotes = {
  read: (lessonId: string) => request(lessonId),
  save: (lessonId: string, text: string, reviewed: ProfileNoteResponse) =>
    request(lessonId, {
      text,
      revision: reviewed.note.revision,
      expected_profile: { id: reviewed.profile.id, created_at: reviewed.profile.created_at },
    }),
};
