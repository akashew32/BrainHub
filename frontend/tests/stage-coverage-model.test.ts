import { describe, expect, it } from "vitest";
import { confirmedCoverage } from "@/lib/stage-coverage";
import { coverageFixture } from "@/tests/fixtures/stage-coverage";

describe("authoritative coverage response contract", () => {
  it("accepts all five canonical roadmaps, fifty stages and three current releases each", () => {
    const data = coverageFixture();
    expect(confirmedCoverage(data)).toBe(data);
    expect(data.roadmaps.flatMap((r) => r.stages)).toHaveLength(50);
  });
  it.each([
    (d: ReturnType<typeof coverageFixture>) => {
      d.version = 2 as 1;
    },
    (d) => {
      d.generated_at = "not a timestamp";
    },
    (d) => {
      d.roadmaps.pop();
    },
    (d) => {
      d.roadmaps[1] = d.roadmaps[0]!;
    },
    (d) => {
      d.roadmaps[0]!.stages.pop();
    },
    (d) => {
      d.roadmaps[0]!.stages[2]!.stage_index = 1;
    },
    (d) => {
      d.roadmaps[0]!.stages[2]!.topic_slugs[0] = "constructor";
    },
    (d) => {
      d.roadmaps[0]!.stages[2]!.exam_url = "https://example.com";
    },
    (d) => {
      d.roadmaps[0]!.stages[2]!.readiness!.stage_index = 1;
    },
    (d) => {
      d.roadmaps[0]!.stages[2]!.readiness!.generated_at = "2026-01-01T00:00:00Z";
    },
    (d) => {
      d.roadmaps[0]!.stages[2]!.readiness!.lessons[0]!.best_independent_score = NaN;
    },
    (d) => {
      d.roadmaps[0]!.stages[2]!.readiness!.lessons[0]!.study_url = "/wrong";
    },
    (d) => {
      d.roadmaps[0]!.stages[2]!.readiness!.lessons[0]!.completed_attempts = -1;
    },
    (d) => {
      d.roadmaps[0]!.stages[2]!.readiness_state = "unavailable";
    },
    (d) => {
      d.roadmaps[0]!.stages[3]!.readiness = d.roadmaps[0]!.stages[2]!.readiness;
    },
    (d) => {
      d.roadmaps[0]!.stages[3]!.readiness_state = "available";
    },
    (d) => {
      d.roadmaps[0]!.stages[2]!.readiness!.blueprint.hints_allowed = true as false;
    },
    (d) => {
      d.roadmaps[0]!.stages[2]!.readiness!.ready_lessons = 6;
    },
    (d) => {
      d.roadmaps[0]!.stages[2]!.readiness!.eligible = true;
    },
  ] satisfies Array<(data: ReturnType<typeof coverageFixture>) => void>)(
    "rejects malformed identity, evidence, publication and score mutation %#",
    (mutate) => {
      const data = coverageFixture();
      mutate(data);
      expect(() => confirmedCoverage(data)).toThrow(/could not be confirmed/);
    },
  );
  it("accepts a known authored stage with unavailable evidence without creating a zero", () => {
    const data = coverageFixture(),
      stage = data.roadmaps[0]!.stages[2]!;
    stage.readiness = null;
    stage.readiness_state = "unavailable";
    stage.error = "Retry current evidence.";
    expect(confirmedCoverage(data).roadmaps[0]!.stages[2]!.readiness).toBeNull();
  });
  it.each([
    (d: ReturnType<typeof coverageFixture>) => {
      Object.assign(d, { profile_state: ["available"] });
    },
    (d) => {
      Object.assign(d.roadmaps[0]!.stages[2]!, { availability: ["authored"] });
    },
    (d) => {
      Object.assign(d.roadmaps[0]!.stages[2]!.readiness!.lessons[0]!, { status: ["practice_needed"] });
    },
    (d) => {
      d.roadmaps[0]!.stages[2]!.readiness!.blueprint.kinds = {};
    },
    (d) => {
      d.roadmaps[0]!.stages[2]!.readiness!.blueprint.difficulties = {};
    },
    (d) => {
      d.roadmaps[0]!.stages[2]!.readiness!.blueprint.kinds = { number: 11 };
    },
    (d) => {
      d.roadmaps[0]!.stages[2]!.readiness!.blueprint.difficulties = { core: 11 };
    },
    (d) => {
      Object.assign(d.roadmaps[0]!.stages[2]!.readiness!.blueprint, { kinds: { unreviewed: 12 } });
    },
    (d) => {
      Object.assign(d.roadmaps[0]!.stages[2]!.readiness!.blueprint, { difficulties: { unreviewed: 12 } });
    },
  ] satisfies Array<(data: ReturnType<typeof coverageFixture>) => void>)(
    "rejects coercible enum arrays and inconsistent question counts %#",
    (mutate) => {
      const data = coverageFixture();
      mutate(data);
      expect(() => confirmedCoverage(data)).toThrow(/could not be confirmed/);
    },
  );
  it("accepts an uninitialized owner with unknown readiness while preserving publication", () => {
    const data = coverageFixture();
    data.profile_state = "uninitialized";
    for (const r of data.roadmaps)
      for (const s of r.stages)
        if (s.availability === "authored") {
          s.readiness = null;
          s.readiness_state = "profile_needed";
        }
    expect(confirmedCoverage(data).profile_state).toBe("uninitialized");
  });
});
