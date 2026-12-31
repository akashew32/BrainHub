import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { auditReleasedStage } from "../released_stages.mjs";
import {
  numericModels,
  editorialModels,
  reference,
} from "../stages/linear-algebra-stage-3.mjs";

const load = (path) =>
  JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const stage = load(
  "../../backend/app/roadmaps/stages/linear-algebra-stage-3.json",
);
const baseline = load(
  "../../backend/app/roadmaps/curriculum/linear-algebra.json",
);
const topics = load("../../backend/app/roadmaps/catalog.json").roadmaps[
  "linear-algebra"
].slice(12, 18);
function inspect(value, models = numericModels) {
  const errors = [];
  const counts = auditReleasedStage(value, {
    subject: "linear-algebra",
    stageIndex: 2,
    topicSlugs: topics,
    baseline,
    numericModels: models,
    assert: (condition, message) => {
      if (!condition) errors.push(message);
    },
  });
  return { errors, counts };
}
function nonnumericalReview(value) {
  const actual = new Map(
    value.lessons
      .flatMap((lesson) => lesson.questions)
      .filter((question) => ["choice", "proof"].includes(question.kind))
      .map((question) => [question.id, question]),
  );
  assert.equal(actual.size, editorialModels.length);
  const seen = new Set();
  for (const model of editorialModels) {
    assert.ok(!seen.has(model.id), model.id);
    seen.add(model.id);
    const question = actual.get(model.id);
    assert.ok(question, model.id);
    assert.equal(question.prompt, model.prompt, model.id);
    assert.deepEqual(question.choices, model.choices, model.id);
    assert.deepEqual(question.answer, model.expected, model.id);
    if (question.kind === "proof") {
      assert.deepEqual(
        question.proof_dependencies,
        model.dependencies,
        model.id,
      );
      assert.deepEqual(question.proof_rationales, model.rationales, model.id);
    } else assert.equal(question.solution, model.rationale, model.id);
  }
}
const questions = (value) =>
  value.lessons.flatMap((lesson) => lesson.questions);
function numericLeaves(value, path = []) {
  return Array.isArray(value)
    ? value.flatMap((entry, i) => numericLeaves(entry, [...path, i]))
    : [path];
}
function changeLeaf(value, path) {
  if (!path.length) return value + 1;
  const copy = structuredClone(value);
  let parent = copy;
  for (const index of path.slice(0, -1)) parent = parent[index];
  parent[path.at(-1)] += 1;
  return copy;
}

test("the explicit third stage contains six canonical lessons, sixty originals and complete independent numerical coverage", () => {
  const result = inspect(stage);
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.counts, {
    lessons: 6,
    questions: 60,
    numeric: 36,
    reserved: 12,
  });
  assert.equal(numericModels.length, 36);
  assert.equal(
    editorialModels.filter((model) => typeof model.expected === "string")
      .length,
    18,
  );
  assert.equal(
    editorialModels.filter((model) => Array.isArray(model.expected)).length,
    6,
  );
  nonnumericalReview(stage);
  const manifest = load("../fixtures/released_stages.json");
  assert.equal(
    manifest.stages.filter(
      (entry) =>
        entry.roadmap_slug === "linear-algebra" && entry.stage_index === 2,
    ).length,
    1,
  );
});
test("each numerical coordinate is independently checked, including normalized bases and reserved answers", () => {
  for (const model of numericModels) {
    for (const path of numericLeaves(model.expected)) {
      const copy = structuredClone(stage);
      const question = questions(copy).find((item) => item.id === model.id);
      question.answer = changeLeaf(question.answer, path);
      assert.match(
        inspect(copy).errors.join("\n"),
        /independent expected result/,
        `${model.id}:${path}`,
      );
    }
  }
});
test("every full numerical prompt binding detects changed hypotheses even if the stored answer is untouched", () => {
  for (const model of numericModels) {
    const copy = structuredClone(stage);
    questions(copy).find((item) => item.id === model.id).prompt +=
      " A changed domain condition.";
    assert.match(
      inspect(copy).errors.join("\n"),
      /complete prompt binding changed/,
      model.id,
    );
  }
});
test("missing, extra or duplicate models cannot reduce the thirty-six-question numerical coverage", () => {
  assert.match(
    inspect(stage, numericModels.slice(1)).errors.join("\n"),
    /missing independent numerical model/,
  );
  assert.match(
    inspect(stage, [...numericModels, numericModels[0]]).errors.join("\n"),
    /duplicate numerical model/,
  );
  assert.match(
    inspect(stage, [
      ...numericModels,
      {
        id: "not-an-authored-question",
        prompt: "No such question",
        expected: 0,
      },
    ]).errors.join("\n"),
    /no longer targets/,
  );
});
test("editorial bindings reject drift in each reviewed choice, proof, distractor and rationale", () => {
  for (const model of editorialModels) {
    for (const field of ["prompt", "choices", "answer"]) {
      const copy = structuredClone(stage),
        question = questions(copy).find((item) => item.id === model.id);
      if (field === "prompt") question.prompt += " Changed.";
      if (field === "choices") question.choices[0] += " Changed.";
      if (field === "answer")
        question.answer =
          question.kind === "choice"
            ? question.choices.find((choice) => choice !== question.answer)
            : [...question.answer].reverse();
      assert.throws(
        () => nonnumericalReview(copy),
        undefined,
        `${model.id}:${field}`,
      );
    }
    const copy = structuredClone(stage),
      question = questions(copy).find((item) => item.id === model.id);
    if (question.kind === "choice")
      question.solution += " An unreviewed rationale.";
    else question.proof_rationales["1"] += " An unreviewed rationale.";
    assert.throws(() => nonnumericalReview(copy), undefined, model.id);
  }
});
test("all four choice positions are used and no displayed proof is already in a valid ascending order", () => {
  const positions = [0, 0, 0, 0];
  const positionOrder = [];
  const proofOrders = new Set();
  for (const question of questions(stage)) {
    if (question.kind === "choice") {
      positions[question.choices.indexOf(question.answer)]++;
      positionOrder.push(question.choices.indexOf(question.answer));
    }
    if (question.kind === "proof") {
      proofOrders.add(question.answer.join(","));
      assert.notDeepEqual(
        question.answer,
        [...question.answer].sort((a, b) => a - b),
      );
      assert.ok(
        question.proof_dependencies.some(([before, after]) => before > after),
        question.id,
      );
    }
  }
  assert.ok(
    positions.every((count) => count >= 4 && count <= 5),
    positions.join(","),
  );
  assert.ok(
    positionOrder.some(
      (position, i) => i >= 4 && position !== positionOrder[i - 4],
    ),
  );
  assert.equal(
    proofOrders.size,
    6,
    "Each proof has its own displayed reference order",
  );
});
test("shape changes, booleans and nonfinite keys cannot pass numerical comparison", () => {
  for (const model of numericModels) {
    for (const answer of [true, NaN, Infinity, "0"]) {
      const copy = structuredClone(stage);
      questions(copy).find((question) => question.id === model.id).answer =
        answer;
      assert.match(
        inspect(copy).errors.join("\n"),
        /independent expected result/,
        model.id,
      );
    }
  }
});
test("reference bases and normalized null vectors reconstruct their original defining conditions", () => {
  const A = [
    [1, 2, 3],
    [2, 4, 6],
  ];
  assert.deepEqual(reference.originalPivotColumns(A), [[1, 2]]);
  const direction = reference.normalizedKernel(
    [
      [1, 0, 2],
      [0, 1, -3],
    ],
    2,
    1,
  );
  assert.deepEqual(
    reference.matrixProduct(
      [
        [1, 0, 2],
        [0, 1, -3],
      ],
      direction.map((value) => [value]),
    ),
    [[0], [0]],
  );
  assert.deepEqual(
    reference.nonzeroReducedRows([
      [1, 2, -1],
      [2, 4, -2],
      [0, 1, 3],
    ]),
    [
      [1, 0, -7],
      [0, 1, 3],
    ],
  );
  assert.deepEqual(
    reference.solveUnique(
      [
        [1, 1],
        [1, -1],
      ],
      [4, 5],
    ),
    [9 / 2, -1 / 2],
  );
  assert.deepEqual(
    reference.greedyIndices([
      [1, 1, 0],
      [2, 2, 0],
      [0, 1, 1],
      [1, 0, 1],
    ]),
    [1, 3, 4],
  );
});
test("the numerical reference module never imports the application bank or its grader", () => {
  const source = readFileSync(
    new URL("../stages/linear-algebra-stage-3.mjs", import.meta.url),
    "utf8",
  );
  assert.doesNotMatch(
    source,
    /readFile|import\s|from\s+["']|require\s*\(|app\/services|roadmaps\/stages|stage-3\.json/,
  );
});
