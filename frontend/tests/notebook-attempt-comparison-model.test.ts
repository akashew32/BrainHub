import { describe, expect, it } from "vitest";
import {
  attemptComparisonScope,
  compareLoadedAttempts,
  displaySavedAnswer,
  formatAttemptDate,
  loadedComparisonAttempts,
  savedAssistance,
} from "@/lib/notebook-attempt-comparison";
import { comparisonAttempt, comparisonProof } from "./fixtures/notebook-attempts";

function freeze<T>(value: T): T {
  if (value && typeof value === "object") {
    Object.freeze(value);
    for (const item of Object.values(value)) freeze(item);
  }
  return value;
}
describe("descriptive comparison of loaded frozen attempts", () => {
  it("keeps question identity scoped by both subject and question, without delimiter collisions", () => {
    expect(attemptComparisonScope("probability", "same-id")).not.toBe(
      attemptComparisonScope("calculus", "same-id"),
    );
    expect(attemptComparisonScope("a:b", "c")).not.toBe(attemptComparisonScope("a", "b:c"));
  });
  it("requires two distinct actually loaded IDs and never invents or automatically selects an attempt", () => {
    const pool = [comparisonAttempt(), comparisonAttempt({ attempt_id: 10 })];
    expect(compareLoadedAttempts(pool, "", "")).toEqual({ state: "choose" });
    expect(compareLoadedAttempts(pool, "20", "")).toEqual({ state: "choose" });
    expect(compareLoadedAttempts(pool, "20", "20")).toEqual({ state: "same" });
    expect(compareLoadedAttempts(pool, "20", "999")).toEqual({ state: "unavailable" });
    expect(compareLoadedAttempts(pool, "020", "10")).toEqual({ state: "unavailable" });
    const result = compareLoadedAttempts(pool, "10", "20");
    expect(result.state).toBe("ready");
    if (result.state === "ready") {
      expect(result.first).toBe(pool[1]);
      expect(result.second).toBe(pool[0]);
    }
  });
  it("rejects ambiguous or invalid attempt identifiers and preserves loaded order without mutating snapshots", () => {
    const values = freeze([
      comparisonAttempt({ attempt_id: 30 }),
      comparisonAttempt({ attempt_id: 10 }),
      comparisonAttempt({ attempt_id: 10 }),
      comparisonAttempt({ attempt_id: 0 }),
      comparisonAttempt({ attempt_id: 1.5 }),
      comparisonAttempt({ attempt_id: NaN }),
      comparisonAttempt({ attempt_id: Number.MAX_SAFE_INTEGER + 1 }),
      comparisonAttempt({ attempt_id: 5 }),
    ]);
    expect(loadedComparisonAttempts(values).map((value) => value.attempt_id)).toEqual([30, 5]);
    expect(compareLoadedAttempts(values, "30", "10")).toEqual({ state: "unavailable" });
    expect(values).toHaveLength(8);
  });
  it("flags literal prompt and expected-answer changes without treating arithmetic equivalence as grading", () => {
    const first = comparisonAttempt(),
      second = comparisonAttempt({
        attempt_id: 10,
        prompt: "Solve $2c=1$. ",
        expected_answer: 0.5,
        solution: "A different saved explanation.",
      });
    expect(compareLoadedAttempts([first, second], "20", "10")).toMatchObject({
      state: "ready",
      promptChanged: true,
      expectedAnswer: "different",
      solutionChanged: true,
    });
    expect(
      compareLoadedAttempts([first, { ...second, prompt: first.prompt, expected_answer: "0.5" }], "20", "10"),
    ).toMatchObject({ promptChanged: false, expectedAnswer: "different" });
  });
  it("retains saved concept changes and requires a recorded zero hint count before describing both snapshots as independent", () => {
    expect(
      compareLoadedAttempts(
        [
          comparisonAttempt(),
          comparisonAttempt({ attempt_id: 10, concept: "Another saved concept", hints_used: null }),
        ],
        "20",
        "10",
      ),
    ).toMatchObject({ conceptChanged: true, bothIndependent: false });
    expect(
      compareLoadedAttempts(
        [comparisonAttempt(), comparisonAttempt({ attempt_id: 10, hints_used: 1 })],
        "20",
        "10",
      ),
    ).toMatchObject({ bothIndependent: false });
  });
  it("compares JSON values structurally while retaining type, array order, null and exact string whitespace", () => {
    const compare = (a: unknown, b: unknown) =>
      compareLoadedAttempts(
        [
          comparisonAttempt({ expected_answer: a }),
          comparisonAttempt({ attempt_id: 10, expected_answer: b }),
        ],
        "20",
        "10",
      );
    expect(compare({ x: [1, 2], y: null }, { y: null, x: [1, 2] })).toMatchObject({ expectedAnswer: "same" });
    expect(compare([1, 2], [2, 1])).toMatchObject({ expectedAnswer: "different" });
    expect(compare(" 1/2", "1/2")).toMatchObject({ expectedAnswer: "different" });
    expect(compare("1", 1)).toMatchObject({ expectedAnswer: "different" });
    expect(compare(null, null)).toMatchObject({ expectedAnswer: "same" });
    expect(compare(null, false)).toMatchObject({ expectedAnswer: "different" });
    expect(compare(undefined, undefined)).toMatchObject({ expectedAnswer: "unavailable" });
    expect(compare(NaN, null)).toMatchObject({ expectedAnswer: "unavailable" });
  });
  it("does not mutate frozen answers or public proof feedback, and detects changed proof text", () => {
    const proof = comparisonProof();
    const values = freeze([
      comparisonAttempt({ expected_answer: [1, 2], proof_details: proof }),
      comparisonAttempt({
        attempt_id: 10,
        expected_answer: [1, 2],
        proof_details: { ...comparisonProof(), explanation: "Another saved proof explanation." },
      }),
    ]);
    const before = JSON.stringify(values);
    expect(compareLoadedAttempts(values, "20", "10")).toMatchObject({
      proofFeedbackChanged: true,
      expectedAnswer: "same",
    });
    expect(JSON.stringify(values)).toBe(before);
  });
  it.each(["independent", "assisted", "untracked"] as const)(
    "retains %s assistance metadata without generating a progress or improvement metric",
    (assistance) => {
      const result = compareLoadedAttempts(
        [
          comparisonAttempt({
            assistance,
            hints_used: assistance === "assisted" ? 2 : assistance === "untracked" ? null : 0,
          }),
          comparisonAttempt({ attempt_id: 10, correct: true }),
        ],
        "20",
        "10",
      );
      expect(result).toMatchObject({ state: "ready", bothIndependent: assistance === "independent" });
      expect(result).not.toHaveProperty("improvement");
      expect(result).not.toHaveProperty("mastery");
      expect(result).not.toHaveProperty("scoreDelta");
    },
  );
});

describe("faithful saved-value and UTC display", () => {
  it("preserves raw text, including whitespace and an empty answer, rather than evaluating expressions", () => {
    expect(displaySavedAnswer(" 1/2\n")).toEqual({
      text: " 1/2\n",
      description: "Text answer · spacing preserved",
      available: true,
    });
    expect(displaySavedAnswer("")).toMatchObject({
      text: "",
      description: "Empty text answer",
      available: true,
    });
    expect(displaySavedAnswer(" \n ")).toMatchObject({
      text: " \n ",
      description: "Whitespace-only text answer · spacing preserved",
    });
    expect(displaySavedAnswer("1+1").text).toBe("1+1");
    expect(displaySavedAnswer("<img src=x onerror=alert(1)>").text).toBe("<img src=x onerror=alert(1)>");
  });
  it("keeps null distinct from a missing or unsupported value and pretty-prints saved JSON", () => {
    expect(displaySavedAnswer(null)).toEqual({
      text: "null",
      description: "Saved JSON value",
      available: true,
    });
    expect(displaySavedAnswer(undefined).available).toBe(false);
    expect(displaySavedAnswer([1, [2, 3]]).text).toBe(JSON.stringify([1, [2, 3]], null, 2));
    for (const unsupported of [NaN, Infinity, 1n, () => 1, new Date()])
      expect(displaySavedAnswer(unsupported).available).toBe(false);
    const cycle: { self?: unknown } = {};
    cycle.self = cycle;
    expect(displaySavedAnswer(cycle).available).toBe(false);
    expect(displaySavedAnswer(JSON.parse('{"__proto__":{"value":1}}')).available).toBe(true);
  });
  it("uses explicit UTC without depending on the browser timezone and handles unavailable dates", () => {
    expect(formatAttemptDate("2026-11-12T10:30:00")).toBe("2026-11-12 10:30:00 UTC");
    expect(formatAttemptDate("2026-11-12T12:30:00+02:00")).toBe("2026-11-12 10:30:00 UTC");
    expect(formatAttemptDate("2026-11-12T10:30:00.123Z")).toBe("2026-11-12 10:30:00.123 UTC");
    expect(formatAttemptDate("2026-11-12T10:30:00.123456Z")).toBe("2026-11-12 10:30:00.123456 UTC");
    expect(formatAttemptDate("2026-11-12T10:30:00.123457")).toBe("2026-11-12 10:30:00.123457 UTC");
    expect(formatAttemptDate("2026-01-01T00:30:00.000001+01:00")).toBe("2025-12-31 23:30:00.000001 UTC");
    expect(formatAttemptDate("invalid")).toBe("Saved date unavailable (UTC)");
  });
  it("does not invent a hint count and uses the recorded assistance category", () => {
    expect(savedAssistance({ assistance: "untracked", hints_used: null })).toBe(
      "Assistance untracked · Hint count untracked",
    );
    expect(savedAssistance({ assistance: "independent", hints_used: 0 })).toBe(
      "Independent work recorded · 0 hints recorded",
    );
    expect(savedAssistance({ assistance: "assisted", hints_used: 1 })).toBe(
      "Hint-assisted work recorded · 1 hint recorded",
    );
  });
});
