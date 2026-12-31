import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { editorialModels } from "../stages/real-analysis-stage-3.mjs";

const stage = JSON.parse(
  readFileSync(
    new URL(
      "../../backend/app/roadmaps/stages/real-analysis-stage-3.json",
      import.meta.url,
    ),
    "utf8",
  ),
);
const theories = (source) =>
  source.lessons
    .flatMap((l) => l.questions)
    .filter((q) => ["choice", "proof"].includes(q.kind));
function reviewed(source) {
  const questions = theories(source);
  assert.equal(questions.length, 36);
  assert.equal(editorialModels.length, 36);
  assert.equal(new Set(editorialModels.map((m) => m.id)).size, 36);
  for (const q of questions) {
    const model = editorialModels.find((m) => m.id === q.id);
    assert.ok(model, q.id);
    assert.equal(q.prompt, model.prompt, q.id);
    assert.equal(q.kind, model.kind, q.id);
    assert.deepEqual(q.answer, model.expected, q.id);
    assert.deepEqual(q.choices, model.choices, q.id);
    assert.equal(q.solution, model.solution, q.id);
    if (q.kind === "proof") {
      assert.deepEqual(q.proof_dependencies, model.dependencies, q.id);
      assert.deepEqual(q.proof_rationales, model.rationales, q.id);
    }
  }
}
function diverse(source) {
  const questions = theories(source),
    positions = questions
      .filter((q) => q.kind === "choice")
      .map((q) => q.choices.indexOf(q.answer));
  for (const p of [0, 1, 2, 3])
    assert.equal(positions.filter((x) => x === p).length, 6);
  for (let period = 1; period <= 8; period++)
    assert.ok(positions.some((p, i) => p !== positions[i % period]));
  assert.equal(
    new Set(
      questions
        .filter((q) => q.kind === "proof")
        .map((q) => JSON.stringify(q.answer)),
    ).size,
    12,
  );
}
test("all thirty-six nonnumerical questions retain their human-reviewed full bindings", () => {
  reviewed(stage);
  diverse(stage);
});
test("changing any choice key to another displayed option is rejected", () => {
  for (const original of theories(stage).filter((q) => q.kind === "choice")) {
    const copy = structuredClone(stage),
      q = theories(copy).find((q) => q.id === original.id);
    q.answer = q.choices.find((x) => x !== q.answer);
    assert.throws(() => reviewed(copy), original.id);
  }
});
test("changed prompts, distractors and explanations require editorial reconciliation", () => {
  for (const original of theories(stage))
    for (const field of ["prompt", "choices", "solution"]) {
      const copy = structuredClone(stage),
        q = theories(copy).find((q) => q.id === original.id);
      if (field === "choices") q.choices[0] += " Changed hypothesis.";
      else q[field] += " Changed hypothesis.";
      assert.throws(() => reviewed(copy), `${original.id}:${field}`);
    }
});
test("changed proof prerequisites, reference orders and rationales are rejected", () => {
  for (const original of theories(stage).filter((q) => q.kind === "proof"))
    for (const field of ["answer", "proof_dependencies", "proof_rationales"]) {
      const copy = structuredClone(stage),
        q = theories(copy).find((q) => q.id === original.id);
      if (field === "answer") q.answer.reverse();
      else if (field === "proof_dependencies") q.proof_dependencies.pop();
      else q.proof_rationales[String(q.answer[0])] += " Unreviewed change.";
      assert.throws(() => reviewed(copy), `${original.id}:${field}`);
    }
});
test("balanced but predictable choice cycles and repeated proof displays fail independently of bindings", () => {
  const cyclic = structuredClone(stage);
  let i = 0;
  for (const q of theories(cyclic).filter((q) => q.kind === "choice")) {
    const wrong = q.choices.filter((x) => x !== q.answer);
    wrong.splice(i++ % 4, 0, q.answer);
    q.choices = wrong;
  }
  assert.throws(() => diverse(cyclic));
  const repeated = structuredClone(stage);
  for (const q of theories(repeated).filter((q) => q.kind === "proof"))
    q.answer = [3, 4, 1, 2];
  assert.throws(() => diverse(repeated));
});
