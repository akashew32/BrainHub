import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { auditReleasedStage } from "../released_stages.mjs";
import {
  numericModels,
  choiceReviews,
  proofReviews,
} from "../stages/calculus-stage-3.mjs";

const read = (name) =>
  JSON.parse(readFileSync(new URL(name, import.meta.url), "utf8"));
const stage = read("../../backend/app/roadmaps/stages/calculus-stage-3.json");
const baseline = read("../../backend/app/roadmaps/curriculum/calculus.json");
const catalog = read("../../backend/app/roadmaps/catalog.json").roadmaps
  .calculus;
const questions = (value) =>
  value.lessons.flatMap((lesson) => lesson.questions);
const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function inspect(value, models = numericModels) {
  const errors = [];
  const check = (condition, message) => {
    if (!condition) errors.push(message);
  };
  const counts = auditReleasedStage(value, {
    subject: "calculus",
    stageIndex: 2,
    topicSlugs: catalog.slice(12, 18),
    baseline,
    numericModels: models,
    assert: check,
  });
  for (const [kind, bindings] of [
    ["choice", choiceReviews],
    ["proof", proofReviews],
  ]) {
    const targets = questions(value).filter(
      (question) => question.kind === kind,
    );
    check(
      equal(
        targets.map(({ id }) => id),
        bindings.map(({ id }) => id),
      ),
      kind + ": editorial coverage differs",
    );
    for (const row of bindings) {
      const question = targets.find(({ id }) => id === row.id);
      check(Boolean(question), row.id + ": missing editorial question");
      if (!question) continue;
      for (const key of ["prompt", "choices"])
        check(
          equal(question[key], row[key]),
          row.id + ": reviewed " + key + " changed",
        );
      check(
        equal(question.answer, row.expected),
        row.id + ": reviewed answer changed",
      );
      if (kind === "proof") {
        check(
          equal(question.proof_dependencies, row.dependencies),
          row.id + ": reviewed dependencies changed",
        );
        check(
          equal(question.proof_rationales, row.rationales),
          row.id + ": reviewed rationales changed",
        );
      }
    }
  }
  const positions = questions(value)
    .filter(({ kind }) => kind === "choice")
    .map(({ choices, answer }) => choices.indexOf(answer));
  check(
    [0, 1, 2, 3].every(
      (position) =>
        positions.filter((value) => value === position).length >= 2 &&
        positions.filter((value) => value === position).length <= 3,
    ),
    "Choice positions must retain their independently reviewed balance.",
  );
  return { errors, counts };
}

function permutations(items) {
  if (!items.length) return [[]];
  return items.flatMap((item, index) =>
    permutations(items.filter((_, candidate) => candidate !== index)).map(
      (rest) => [item, ...rest],
    ),
  );
}
function topological(order, edges) {
  return edges.every(
    ([before, after]) => order.indexOf(before) < order.indexOf(after),
  );
}

test("the actual third calculus stage has complete numerical and editorial coverage", () => {
  const result = inspect(stage);
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.counts, {
    lessons: 6,
    questions: 60,
    numeric: 45,
    reserved: 12,
  });
  assert.equal(choiceReviews.length, 10);
  assert.equal(proofReviews.length, 5);
  assert.deepEqual(
    stage.lessons.map(({ topic_slug }) => topic_slug),
    catalog.slice(12, 18),
  );
  assert.equal(
    stage.lessons.reduce(
      (count, lesson) => count + lesson.worked_examples.length,
      0,
    ),
    12,
  );
});

test("every numerical key and every vector coordinate independently detects corruption", () => {
  for (const model of numericModels) {
    const original = questions(stage).find(({ id }) => id === model.id);
    const coordinates = Array.isArray(original.answer)
      ? original.answer.map((_, index) => index)
      : [null];
    for (const coordinate of coordinates) {
      const changed = structuredClone(stage);
      const question = questions(changed).find(({ id }) => id === model.id);
      if (coordinate === null) question.answer += 1;
      else question.answer[coordinate] += 1;
      assert.match(
        inspect(changed).errors.join("\n"),
        /independent expected result/,
        model.id + ":" + coordinate,
      );
    }
  }
});

test("full numerical prompts bind the hypotheses even when the old key remains correct", () => {
  for (const model of numericModels) {
    const changed = structuredClone(stage);
    questions(changed).find(({ id }) => id === model.id).prompt +=
      " Editorial drift.";
    assert.match(
      inspect(changed).errors.join("\n"),
      /complete prompt binding changed/,
      model.id,
    );
  }
});

test("numerical shape, boolean and nonfinite substitutions cannot pass the independent model", () => {
  for (const answer of [true, NaN, Infinity, "2", [2], [[2]]]) {
    const changed = structuredClone(stage);
    changed.lessons[0].questions[0].answer = answer;
    assert.match(
      inspect(changed).errors.join("\n"),
      /independent expected result/,
    );
  }
  const vector = questions(stage).find(({ kind }) => kind === "vector");
  for (const answer of [4, true, [], [4], [4, true], [[4, 4]]]) {
    const changed = structuredClone(stage);
    questions(changed).find(({ id }) => id === vector.id).answer = answer;
    assert.match(
      inspect(changed).errors.join("\n"),
      /independent expected result/,
    );
  }
});

test("missing, duplicate and obsolete numerical models fail rather than reduce coverage", () => {
  for (const models of [
    numericModels.slice(1),
    [...numericModels, numericModels[0]],
    [
      ...numericModels,
      { id: "removed-question", prompt: "No longer taught", expected: 1 },
    ],
  ])
    assert.notEqual(inspect(stage, models).errors.length, 0);
});

test("every choice answer, complete option list and prompt retains its reviewed binding", () => {
  for (const review of choiceReviews) {
    for (const alternative of review.choices.filter(
      (value) => value !== review.expected,
    )) {
      const changed = structuredClone(stage);
      questions(changed).find(({ id }) => id === review.id).answer =
        alternative;
      assert.match(
        inspect(changed).errors.join("\n"),
        /reviewed answer changed/,
        review.id,
      );
    }
    for (const field of ["prompt", "choices"]) {
      const changed = structuredClone(stage);
      const question = questions(changed).find(({ id }) => id === review.id);
      if (field === "prompt") question.prompt += " Changed condition.";
      else question.choices[0] += " Changed distractor.";
      assert.match(
        inspect(changed).errors.join("\n"),
        /reviewed .* changed/,
        review.id,
      );
    }
  }
});

test("all five proof displays are scrambled, with independently reviewed graph and rationale bindings", () => {
  for (const review of proofReviews) {
    const indices = review.choices.map((_, index) => index + 1);
    const valid = permutations(indices).filter((order) =>
      topological(order, review.dependencies),
    );
    assert.ok(valid.length >= 1, review.id);
    assert.ok(
      valid.some((order) => equal(order, review.expected)),
      review.id,
    );
    assert.equal(topological(indices, review.dependencies), false, review.id);
    for (const field of ["answer", "proof_dependencies", "proof_rationales"]) {
      const changed = structuredClone(stage);
      const question = questions(changed).find(({ id }) => id === review.id);
      if (field === "answer") question.answer = indices;
      else if (field === "proof_dependencies") question.proof_dependencies = [];
      else question.proof_rationales["1"] = "Unreviewed replacement.";
      assert.match(
        inspect(changed).errors.join("\n"),
        /reviewed .* changed/,
        review.id,
      );
    }
  }
});

test("wrong stages, incomplete teaching and reordered canonical topics fail closed", () => {
  const mutations = [
    (value) => {
      value.stage_index = 1;
    },
    (value) => {
      value.lessons[0].sections = value.lessons[0].sections.slice(0, 2);
    },
    (value) => {
      value.lessons[0].worked_examples[0].steps = ["A skipped calculation."];
    },
    (value) => {
      [value.lessons[0], value.lessons[1]] = [
        value.lessons[1],
        value.lessons[0],
      ];
    },
    (value) => {
      value.lessons[0].questions.pop();
    },
  ];
  for (const mutate of mutations) {
    const changed = structuredClone(stage);
    mutate(changed);
    assert.notEqual(inspect(changed).errors.length, 0);
  }
});
