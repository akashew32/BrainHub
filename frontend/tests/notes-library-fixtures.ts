import type { CurriculumIndex } from "@/lib/bookmarks";
import type { ProfileLessonNote, ProfileNotesResponse } from "@/lib/profile-lesson-notes";
import type { NoteSources } from "@/lib/notes-library";
import { learningRoadmaps } from "@/lib/roadmaps";
import { slugifyTopic } from "@/lib/roadmap-utils";

export const probabilityNote = "probability:stars-and-bars";
export const discreteNote = "discrete-math:stars-and-bars";
export const archivedNote = "retired-subject:retired-topic";
export const noteKey = (id = probabilityNote) => `brainhub:lesson-notes:v1:${id}`;
export const noteOwner = { id: 7, name: "Disposable profile A", created_at: "2026-11-14T09:00:00.000000Z" };
export const exactNote = "  λ and Σ\r\n\tKeep 🧠 and $x$ literal.  ";
export function profileNote(id = probabilityNote, text = exactNote, revision = 3): ProfileLessonNote {
  const [roadmap_slug, topic_slug] = id.split(":");
  return {
    lesson_id: id,
    roadmap_slug,
    topic_slug,
    text,
    revision,
    exists: true,
    created_at: "2026-11-14T10:00:00.000000Z",
    updated_at: "2026-11-14T10:00:00.000000Z",
  };
}
export function profileList(items = [profileNote()]): ProfileNotesResponse {
  return { version: 1, profile_state: "available", profile: { ...noteOwner }, items };
}
export function loadedSources(): NoteSources {
  return {
    browser: {
      phase: "ready",
      error: null,
      value: {
        status: "included",
        lesson_notes: [
          { roadmap_slug: "probability", topic_slug: "stars-and-bars", text: exactNote },
          {
            roadmap_slug: "discrete-math",
            topic_slug: "stars-and-bars",
            text: "Discrete labeled allocations",
          },
          { roadmap_slug: "retired-subject", topic_slug: "retired-topic", text: "Archived browser note" },
        ],
      },
    },
    profile: {
      phase: "ready",
      error: null,
      value: profileList([
        profileNote(),
        profileNote(discreteNote, "Different profile copy"),
        profileNote(archivedNote, "Archived profile note"),
      ]),
    },
  };
}
export const noteCurriculum: CurriculumIndex = {
  version: 1,
  pass_score: 75,
  roadmaps: learningRoadmaps.flatMap((roadmap) =>
    roadmap.stages.slice(0, 3).map((stage, stage_index) => ({
      slug: roadmap.slug,
      stage_index,
      lessons: stage.topics.map((title) => ({ title, topic_slug: slugifyTopic(title), question_count: 10 })),
    })),
  ),
};
export function noteResponse(payload: unknown, status = 200): Response {
  return { ok: status >= 200 && status < 300, status, json: async () => payload } as Response;
}
export function deferredNote<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}
