import { roadmapMap } from "@/lib/roadmaps";
import { slugifyTopic } from "@/lib/roadmap-utils";
import type { CoverageStage } from "@/lib/stage-coverage";

export const REVISION_URL = "/roadmaps/revise";
export type RevisionLocation = {
  subject: string | null;
  stageIndex: number | null;
  error: string | null;
  defaulted: boolean;
};
export type RevisionTopicDraft = { read: boolean; attempted: boolean; scratch: string };
export type RevisionPlan = {
  selected: string[];
  minutes: string;
  reflection: string;
  filter: "all" | "selected" | "needs_practice";
  topics: Record<string, RevisionTopicDraft>;
};
export const REVISION_REFLECTION_LIMIT = 6000;
export const REVISION_SCRATCH_LIMIT = 8000;
const known = (value: unknown): value is string =>
  typeof value === "string" && Object.hasOwn(roadmapMap, value);
export function parseRevisionLocation(source: unknown): RevisionLocation {
  const bad = (error: string): RevisionLocation => ({
    subject: null,
    stageIndex: null,
    error,
    defaulted: false,
  });
  if (source === null || typeof source !== "object" || Array.isArray(source))
    return bad("Choose one canonical subject and one stage from 1 to 10.");
  const values =
    source instanceof URLSearchParams
      ? Object.fromEntries(
          [...new Set(source.keys())].map((key) => [
            key,
            source.getAll(key).length === 1 ? source.get(key) : source.getAll(key),
          ]),
        )
      : (source as Record<string, unknown>);
  if (Object.keys(values).some((key) => !["subject", "stage"].includes(key)))
    return bad(
      "This revision link has an unsupported scope parameter. Choose its subject and stage explicitly.",
    );
  const subject = Object.hasOwn(values, "subject") ? values.subject : undefined,
    stage = Object.hasOwn(values, "stage") ? values.stage : undefined;
  if (subject === undefined && stage === undefined)
    return { subject: "probability", stageIndex: 0, error: null, defaulted: true };
  if (!known(subject))
    return bad("The revision subject must be one exact canonical subject; no other subject was substituted.");
  if (stage === undefined) return { subject, stageIndex: 0, error: null, defaulted: true };
  if (typeof stage !== "string" || !/^(?:[1-9]|10)$/.test(stage))
    return bad(
      "The revision stage must be one integer from 1 to 10; repeated or malformed values are not applied.",
    );
  return { subject, stageIndex: Number(stage) - 1, error: null, defaulted: false };
}
export function revisionHref(subject: string, stageIndex: number): string {
  if (
    !known(subject) ||
    !Number.isSafeInteger(stageIndex) ||
    stageIndex < 0 ||
    stageIndex >= roadmapMap[subject]!.stages.length
  )
    throw new Error("Choose an exact canonical revision stage.");
  return `${REVISION_URL}?${new URLSearchParams({ subject, stage: String(stageIndex + 1) })}`;
}
export function revisionKey(subject: string, stageIndex: number): string {
  return revisionHref(subject, stageIndex);
}
export function blankRevisionPlan(): RevisionPlan {
  return { selected: [], minutes: "10", reflection: "", filter: "all", topics: {} };
}
export function blankRevisionTopic(): RevisionTopicDraft {
  return { read: false, attempted: false, scratch: "" };
}
export function revisionStudyError(
  plan: RevisionPlan,
  stage: CoverageStage | undefined,
  subject: string,
  stageIndex: number,
): string | null {
  if (!known(subject) || !Number.isSafeInteger(stageIndex) || !roadmapMap[subject]!.stages[stageIndex])
    return "Choose a canonical subject and stage first.";
  const topics = roadmapMap[subject]!.stages[stageIndex]!.topics.map(slugifyTopic);
  if (!stage) return "Authored availability is unknown. Refresh coverage before planning focused study.";
  if (stage.stage_index !== stageIndex || JSON.stringify(stage.topic_slugs) !== JSON.stringify(topics))
    return "Coverage does not match this canonical stage. Refresh before planning study.";
  if (stage.availability !== "authored")
    return "This stage is an outline; its topics remain browsable but have no released study questions.";
  if (
    plan.selected.length < 1 ||
    plan.selected.length > 6 ||
    new Set(plan.selected).size !== plan.selected.length ||
    plan.selected.some((topic) => !topics.includes(topic))
  )
    return "Select one to six released topics from this stage. No broader focus is substituted.";
  if (!/^(?:[5-9]|[1-5][0-9]|60)$/.test(plan.minutes))
    return "Enter an integer study budget from 5 to 60 minutes, without spaces or leading zeroes.";
  return null;
}
