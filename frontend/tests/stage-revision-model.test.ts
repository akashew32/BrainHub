import { describe, expect, it } from "vitest";
import {
  blankRevisionPlan,
  blankRevisionTopic,
  parseRevisionLocation,
  revisionHref,
  revisionKey,
  revisionStudyError,
} from "@/lib/stage-revision";
import { learningRoadmaps } from "@/lib/roadmaps";
import { slugifyTopic } from "@/lib/roadmap-utils";
import { coverageFixture } from "@/tests/fixtures/stage-coverage";
import { parseStudyLocation, studyHref, studyTopicKey } from "@/lib/study-focus";

describe("strict canonical revision scope", () => {
  it("uses a clearly identified default only when the scope is absent", () => {
    expect(parseRevisionLocation({})).toMatchObject({
      subject: "probability",
      stageIndex: 0,
      defaulted: true,
      error: null,
    });
    expect(parseRevisionLocation({ subject: "calculus" })).toMatchObject({
      subject: "calculus",
      stageIndex: 0,
      defaulted: true,
    });
  });
  it("round-trips all fifty exact subject/stage identities", () => {
    for (const r of learningRoadmaps)
      for (let i = 0; i < r.stages.length; i++) {
        const url = revisionHref(r.slug, i);
        expect(revisionKey(r.slug, i)).toBe(url);
        expect(parseRevisionLocation(new URLSearchParams(url.split("?")[1]))).toEqual({
          subject: r.slug,
          stageIndex: i,
          error: null,
          defaulted: false,
        });
      }
  });
  it.each([
    null,
    [],
    "calculus",
    { stage: "3" },
    { subject: "" },
    { subject: "constructor", stage: "1" },
    { subject: "__proto__", stage: "1" },
    { subject: "Calculus", stage: "1" },
    { subject: ["calculus"], stage: "1" },
    { subject: "calculus", stage: ["3"] },
    { subject: "calculus", stage: "0" },
    { subject: "calculus", stage: "11" },
    { subject: "calculus", stage: "03" },
    { subject: "calculus", stage: "3.0" },
    { subject: "calculus", stage: 3 },
    { subject: "calculus", stage: " 3" },
    { subject: "calculus", stage: "3", topic: "other" },
    new URLSearchParams("subject=calculus&stage=3&stage=3"),
  ])("does not silently substitute scope for malformed input %#", (source) => {
    expect(parseRevisionLocation(source)).toMatchObject({
      subject: null,
      stageIndex: null,
      defaulted: false,
    });
    expect(parseRevisionLocation(source).error).toBeTruthy();
  });
  it.each([-1, 10, 1.5, NaN, true])("rejects noncanonical output stage %#", (index) => {
    expect(() => revisionHref("calculus", index as number)).toThrow();
  });
  it("creates independent bounded empty plans and topic drafts without persistence", () => {
    const a = blankRevisionPlan(),
      b = blankRevisionPlan();
    a.selected.push("scratch");
    a.topics.x = blankRevisionTopic();
    a.topics.x.scratch = "1/(";
    expect(b).toEqual({ selected: [], minutes: "10", reflection: "", filter: "all", topics: {} });
    expect(blankRevisionTopic()).toEqual({ read: false, attempted: false, scratch: "" });
  });
});
describe("explicit focused study eligibility is publication-only, never checklist credit", () => {
  const data = coverageFixture(),
    stage = data.roadmaps.find((r) => r.slug === "calculus")!.stages[2]!;
  const selected = stage.topic_slugs;
  it("allows one through six authored topics with exact budgets using the real56 helper", () => {
    for (let count = 1; count <= 6; count++)
      for (const minutes of [5, 10, 60]) {
        const plan = { ...blankRevisionPlan(), selected: selected.slice(0, count), minutes: String(minutes) };
        expect(revisionStudyError(plan, stage, "calculus", 2)).toBeNull();
        const href = studyHref("calculus", [...plan.selected].reverse(), minutes),
          parsed = parseStudyLocation(new URLSearchParams(href.split("?")[1]));
        expect(parsed.error).toBeNull();
        expect(studyTopicKey(parsed.options.topics)).toBe(studyTopicKey(plan.selected));
        expect(parsed.options.budget).toBe(String(minutes));
      }
  });
  it.each(["", "1/", "05", " 5", "5 ", "4", "61", "10.0", "+5"])(
    "preserves but does not apply malformed raw minutes %s",
    (minutes) => {
      const plan = { ...blankRevisionPlan(), selected: [selected[0]!], minutes };
      expect(revisionStudyError(plan, stage, "calculus", 2)).toMatch(/integer study budget/);
      expect(plan.minutes).toBe(minutes);
    },
  );
  it("never broadens empty, duplicate, cross-stage or oversized topic intent", () => {
    for (const intent of [[], [selected[0]!, selected[0]!], ["not-a-topic"], Array(7).fill(selected[0])]) {
      const plan = { ...blankRevisionPlan(), selected: intent };
      expect(revisionStudyError(plan, stage, "calculus", 2)).toMatch(/Select one to six/);
      expect(plan.selected).toEqual(intent);
    }
  });
  it("blocks study on unknown/outline publication but retains prior selected intent", () => {
    const plan = { ...blankRevisionPlan(), selected: [selected[0]!] };
    expect(revisionStudyError(plan, undefined, "calculus", 2)).toMatch(/unknown/);
    expect(
      revisionStudyError(plan, data.roadmaps.find((r) => r.slug === "calculus")!.stages[3], "calculus", 3),
    ).toMatch(/outline/);
    expect(plan.selected).toEqual([selected[0]]);
  });
  it("rejects authored coverage from a different stage or canonical topic set", () => {
    const plan = { ...blankRevisionPlan(), selected: [selected[0]!] };
    for (const wrong of [
      { ...stage, stage_index: 1 },
      { ...stage, topic_slugs: [...stage.topic_slugs].reverse() },
      { ...stage, topic_slugs: stage.topic_slugs.slice(1) },
    ]) {
      expect(revisionStudyError(plan, wrong, "calculus", 2)).toMatch(/does not match/);
      expect(plan.selected).toEqual([selected[0]]);
    }
  });
  it("does not require exam readiness or reinterpret personal checklist state as qualification", () => {
    const plan = {
      ...blankRevisionPlan(),
      selected: [selected[0]!],
      topics: { [selected[0]!]: { read: true, attempted: true, scratch: "unfinished" } },
    };
    expect(stage.readiness?.eligible).toBe(false);
    expect(revisionStudyError(plan, stage, "calculus", 2)).toBeNull();
    expect(stage.readiness?.ready_lessons).toBe(0);
    expect(selected).toEqual(
      learningRoadmaps.find((r) => r.slug === "calculus")!.stages[2]!.topics.map(slugifyTopic),
    );
  });
});
