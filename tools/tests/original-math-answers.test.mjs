/** Mutation checks for the independent release audit, without an app or database. */
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import { verifyOriginalNumericAnswers } from "../original_math_answers.mjs";

const source = new URL(
  "../../backend/app/roadmaps/curriculum/",
  import.meta.url,
);
const banks = new Map(
  readdirSync(source)
    .filter((name) => name.endsWith(".json"))
    .map((name) => [
      name.slice(0, -5),
      JSON.parse(readFileSync(new URL(name, source), "utf8")),
    ]),
);
function audit(input) {
  const errors = [];
  const result = verifyOriginalNumericAnswers(input, (condition, message) => {
    if (!condition) errors.push(message);
  });
  return { ...result, errors };
}
function question(input, subject, id) {
  return input
    .get(subject)
    .lessons.flatMap((lesson) => lesson.questions)
    .find((row) => row.id === id);
}
function wrongFirstCoordinate(value) {
  return Array.isArray(value)
    ? [wrongFirstCoordinate(value[0]), ...value.slice(1)]
    : value + 1;
}

test("every original numeric question is independently checked, including reserved exam items", () => {
  const result = audit(banks);
  assert.deepEqual(result.errors, []);
  assert.equal(result.count, 179);
  assert.deepEqual(result.bySubject, {
    probability: 52,
    "linear-algebra": 40,
    calculus: 40,
    "real-analysis": 23,
    "discrete-math": 24,
  });
});

test("each scalar, vector and matrix key fails when one answer coordinate is corrupted", () => {
  for (const [subject, bank] of banks) {
    for (const row of bank.lessons.flatMap((lesson) => lesson.questions)) {
      if (!["number", "vector", "matrix"].includes(row.kind)) continue;
      const changed = structuredClone(banks);
      question(changed, subject, row.id).answer = wrongFirstCoordinate(
        row.answer,
      );
      const result = audit(changed);
      assert.equal(result.errors.length, 1, `${subject}:${row.id}`);
      assert.match(result.errors[0], /independently computed/);
      assert.ok(result.errors[0].startsWith(`${subject}:${row.id}:`));
    }
  }
});

test("a question edit requires reviewing its complete bound prompt", () => {
  const changed = structuredClone(banks);
  question(changed, "probability", "sum-and-product-rules-01").prompt +=
    " Jackets may repeat.";
  assert.deepEqual(audit(changed).errors, [
    "probability:sum-and-product-rules-01: prompt changed; independently review its arithmetic fixture and exact prompt binding",
  ]);
});

test("new numeric questions cannot silently escape the independent audit", () => {
  const changed = structuredClone(banks);
  changed.get("probability").lessons[0].questions.push({
    id: "new-numeric-question",
    kind: "number",
    prompt: "What is one plus one?",
    answer: 2,
  });
  assert.deepEqual(audit(changed).errors, [
    "probability:new-numeric-question: original numeric question lacks an independent arithmetic fixture",
  ]);
});

test("removed or retyped fixture targets require explicit editorial reconciliation", () => {
  const changed = structuredClone(banks);
  question(changed, "linear-algebra", "matrix-arithmetic-03").kind = "choice";
  assert.deepEqual(audit(changed).errors, [
    "linear-algebra:matrix-arithmetic-03: independent fixture no longer targets an original numeric question",
  ]);
});

test("nonfinite, boolean and malformed matrix answers cannot match their model", () => {
  for (const invalid of [
    Infinity,
    NaN,
    true,
    [[2, 5], [6]],
    [
      [2, 5],
      [6, 9, 0],
    ],
  ]) {
    const changed = structuredClone(banks);
    question(changed, "linear-algebra", "matrix-arithmetic-03").answer =
      invalid;
    const result = audit(changed);
    assert.equal(result.errors.length, 1);
    assert.match(result.errors[0], /independently computed/);
  }
});

test("arithmetic checking remains stricter than the learner-facing input tolerance", () => {
  const changed = structuredClone(banks);
  question(changed, "probability", "sum-and-product-rules-08").answer += 1e-7;
  assert.equal(audit(changed).errors.length, 1);
});
