import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { auditReleasedStage } from "../released_stages.mjs";

const topicSlugs = [
  "spaces",
  "axioms",
  "events",
  "conditioning",
  "odds",
  "independence",
];
function fixture() {
  const stage = {
    version: 1,
    roadmap_slug: "probability",
    stage_index: 1,
    sources: [
      { title: "Primary reference", url: "https://example.edu/probability" },
    ],
    lessons: topicSlugs.map((topic, topicIndex) => ({
      topic_slug: topic,
      title: topic,
      summary: "A concrete topic summary.",
      objectives: [
        "Define the experiment",
        "Calculate its probabilities",
        "Explain assumptions",
      ],
      sections: ["Definition", "Construction", "Pitfalls"].map((heading) => ({
        heading,
        body: "A substantive explanation with conditions, a concrete construction, and a carefully specified interpretation. ".repeat(
          2,
        ),
      })),
      worked_examples: [1, 2].map((index) => ({
        prompt: `Example ${index}`,
        steps: [
          "Specify the domain",
          "Perform the exact calculation",
          "Interpret the result",
        ],
        result: "An exact answer with its interpretation.",
      })),
      questions: Array.from({ length: 10 }, (_, index) => ({
        id: `${topic}-${String(index + 1).padStart(2, "0")}`,
        kind: "number",
        prompt: `Synthetic domain ${topicIndex}, exercise ${index}: calculate one more than ${index}.`,
        answer: index + 1,
        solution:
          "Add one to the specified integer and retain its exact value.",
        hints: ["Identify the integer", "Add exactly one"],
        concept: topic,
        difficulty: index < 3 ? "foundation" : "core",
        exam: index >= 8,
      })),
    })),
  };
  const numericModels = stage.lessons.flatMap((lesson) =>
    lesson.questions.map((question) => ({
      id: question.id,
      prompt: question.prompt,
      expected: question.answer,
    })),
  );
  return { stage, numericModels };
}
function audit({ stage, numericModels }, changes = {}) {
  const errors = [];
  const counts = auditReleasedStage(stage, {
    subject: "probability",
    stageIndex: 1,
    topicSlugs,
    baseline: { lessons: [] },
    numericModels,
    assert: (condition, message) => {
      if (!condition) errors.push(message);
    },
    ...changes,
  });
  return { errors, counts };
}

test("a full stage retains exact six-lesson, sixty-question and twelve-reserved counts", () => {
  assert.deepEqual(audit(fixture()), {
    errors: [],
    counts: { lessons: 6, questions: 60, numeric: 60, reserved: 12 },
  });
});

test("corrupting each independently bound numerical key is rejected", () => {
  for (let index = 0; index < 60; index++) {
    const input = fixture();
    input.stage.lessons[Math.floor(index / 10)].questions[index % 10].answer +=
      1;
    const { errors } = audit(input);
    assert.equal(errors.length, 1);
    assert.match(errors[0], /independent expected result/);
  }
});

test("complete prompt bindings require review even when a key still happens to match", () => {
  const input = fixture();
  input.stage.lessons[0].questions[0].prompt += " A changed assumption.";
  assert.match(
    audit(input).errors.join("\n"),
    /complete prompt binding changed/,
  );
});

test("missing, duplicate and obsolete numerical models cannot silently reduce coverage", () => {
  const missing = fixture();
  missing.numericModels.pop();
  assert.match(
    audit(missing).errors.join("\n"),
    /missing independent numerical model/,
  );
  const duplicate = fixture();
  duplicate.numericModels.push(duplicate.numericModels[0]);
  assert.match(audit(duplicate).errors.join("\n"), /duplicate numerical model/);
  const obsolete = fixture();
  obsolete.numericModels.push({
    id: "retired",
    prompt: "Old question",
    expected: 1,
  });
  assert.match(
    audit(obsolete).errors.join("\n"),
    /no longer targets a released numerical question/,
  );
});

test("wrong stage identity and canonical topic order fail rather than teaching another stage", () => {
  const input = fixture();
  input.stage.stage_index = 0;
  assert.match(audit(input).errors.join("\n"), /stage identity mismatch/);
  const swapped = fixture();
  [swapped.stage.lessons[0], swapped.stage.lessons[1]] = [
    swapped.stage.lessons[1],
    swapped.stage.lessons[0],
  ];
  assert.match(audit(swapped).errors.join("\n"), /canonical topic order/);
});

test("unreviewed teaching fields, partial lessons and empty provenance are rejected", () => {
  const input = fixture();
  input.stage.lessons[0].teacher_only_answer_notes = "Private material";
  assert.match(
    audit(input).errors.join("\n"),
    /teaching fields must be explicit/,
  );
  const partial = fixture();
  partial.stage.lessons.pop();
  assert.match(audit(partial).errors.join("\n"), /six complete lessons/);
  const sources = fixture();
  sources.stage.sources = [];
  assert.match(audit(sources).errors.join("\n"), /provenance/);
});

test("practice/exam balance and diagnostic difficulty coverage are enforced per lesson", () => {
  const input = fixture();
  input.stage.lessons[0].questions[0].exam = true;
  assert.match(
    audit(input).errors.join("\n"),
    /eight practice and two reserved/,
  );
  const difficulty = fixture();
  difficulty.stage.lessons[0].questions.forEach((question) => {
    question.difficulty = "core";
  });
  assert.match(
    audit(difficulty).errors.join("\n"),
    /foundation practice material/,
  );
});

test("nonfinite, boolean and shape-mismatched answer values cannot pass independent checks", () => {
  for (const value of [NaN, Infinity, true, [1], [[1]], "1"]) {
    const input = fixture();
    input.stage.lessons[0].questions[0].answer = value;
    assert.match(audit(input).errors.join("\n"), /independent expected result/);
  }
});

test("every published later-stage numerical key has an independent bound model and detects corruption", async () => {
  const load = (path) =>
    JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
  const manifest = load("../fixtures/released_stages.json");
  const catalog = load("../../backend/app/roadmaps/catalog.json").roadmaps;
  assert.ok(
    manifest.stages.some(
      (entry) =>
        entry.roadmap_slug === "probability" && entry.stage_index === 1,
    ),
  );
  const wrong = (value) =>
    Array.isArray(value) ? [wrong(value[0]), ...value.slice(1)] : value + 1;
  for (const entry of manifest.stages) {
    const subject = entry.roadmap_slug,
      stageIndex = entry.stage_index;
    const name = `${subject}-stage-${stageIndex + 1}`;
    const stage = load(`../../backend/app/roadmaps/stages/${name}.json`);
    const { numericModels } = await import(
      new URL(`../stages/${name}.mjs`, import.meta.url)
    );
    const inspect = (value) => {
      const errors = [];
      const counts = auditReleasedStage(value, {
        subject,
        stageIndex,
        topicSlugs: catalog[subject].slice(
          stageIndex * 6,
          (stageIndex + 1) * 6,
        ),
        baseline: load(`../../backend/app/roadmaps/curriculum/${subject}.json`),
        numericModels,
        assert: (condition, message) => {
          if (!condition) errors.push(message);
        },
      });
      return { counts, errors };
    };
    const clean = inspect(stage);
    assert.deepEqual(clean.errors, [], name);
    assert.equal(clean.counts.lessons, 6);
    assert.equal(clean.counts.questions, 60);
    assert.equal(clean.counts.numeric, numericModels.length);
    for (const model of numericModels) {
      const changed = structuredClone(stage);
      changed.lessons
        .flatMap((lesson) => lesson.questions)
        .find((question) => question.id === model.id).answer = wrong(
        model.expected,
      );
      const result = inspect(changed);
      assert.equal(result.errors.length, 1, model.id);
      assert.match(result.errors[0], /independent expected result/);
    }
  }
});
