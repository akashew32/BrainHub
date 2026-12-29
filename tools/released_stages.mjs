/** Additional authored stages keep their own exact structural and arithmetic audit. */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const teachingFields = [
  "topic_slug",
  "title",
  "summary",
  "objectives",
  "sections",
  "worked_examples",
  "questions",
];
const text = (value) => typeof value === "string" && value.trim().length > 0;
const record = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const slugify = (value) =>
  value
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
const sameKeys = (value, keys) =>
  record(value) &&
  Object.keys(value).sort().join(",") === [...keys].sort().join(",");

function matches(actual, expected) {
  if (Array.isArray(expected))
    return (
      Array.isArray(actual) &&
      actual.length === expected.length &&
      actual.every((entry, i) => matches(entry, expected[i]))
    );
  return (
    typeof actual === "number" &&
    typeof expected === "number" &&
    Number.isFinite(actual) &&
    Number.isFinite(expected) &&
    (Number.isSafeInteger(expected)
      ? actual === expected
      : Math.abs(actual - expected) <= 1e-12 * Math.max(1, Math.abs(expected)))
  );
}

/** Check one stage using independently computed expected values, never the app grader. */
export function auditReleasedStage(
  stage,
  {
    subject,
    stageIndex,
    topicSlugs,
    baseline,
    numericModels,
    assert,
    checkQuestion = () => {},
    renderMath = () => {},
    seenIds = new Set(),
    seenPrompts = new Set(),
  },
) {
  const prefix = `${subject}:stage-${stageIndex + 1}`;
  const result = { lessons: 0, questions: 0, numeric: 0, reserved: 0 };
  assert(
    sameKeys(stage, [
      "version",
      "roadmap_slug",
      "stage_index",
      "sources",
      "lessons",
    ]),
    `${prefix}: invalid stage envelope`,
  );
  if (!record(stage)) return result;
  assert(
    stage.version === 1 &&
      stage.roadmap_slug === subject &&
      stage.stage_index === stageIndex &&
      Number.isInteger(stageIndex) &&
      stageIndex >= 1 &&
      stageIndex <= 9,
    `${prefix}: stage identity mismatch`,
  );
  assert(
    Array.isArray(topicSlugs) && topicSlugs.length === 6,
    `${prefix}: exactly six canonical topics required`,
  );
  assert(
    Array.isArray(stage.sources) &&
      stage.sources.length > 0 &&
      stage.sources.every(
        (source) =>
          record(source) &&
          text(source.title) &&
          typeof source.url === "string" &&
          /^https:\/\//.test(source.url),
      ),
    `${prefix}: primary-source provenance required`,
  );
  assert(
    Array.isArray(stage.lessons) && stage.lessons.length === 6,
    `${prefix}: exactly six complete lessons required`,
  );
  if (!Array.isArray(stage.lessons)) return result;
  for (const lesson of baseline?.lessons ?? [])
    for (const question of lesson.questions ?? []) {
      seenIds.add(question.id);
      seenPrompts.add(question.prompt);
    }
  const models = new Map();
  assert(
    Array.isArray(numericModels),
    `${prefix}: independent numerical models required`,
  );
  for (const model of Array.isArray(numericModels) ? numericModels : []) {
    assert(
      record(model) &&
        text(model.id) &&
        text(model.prompt) &&
        !models.has(model.id),
      `${prefix}: invalid or duplicate numerical model`,
    );
    if (record(model) && text(model.id)) models.set(model.id, model);
  }
  const numericIds = new Set();
  const topics = new Set();
  stage.lessons.forEach((lesson, index) => {
    const location = `${prefix}/${lesson?.topic_slug ?? index}`;
    assert(
      sameKeys(lesson, teachingFields),
      `${location}: teaching fields must be explicit`,
    );
    if (!record(lesson)) return;
    assert(
      lesson.topic_slug === topicSlugs?.[index] &&
        !topics.has(lesson.topic_slug),
      `${location}: canonical topic order/identity mismatch`,
    );
    topics.add(lesson.topic_slug);
    assert(
      text(lesson.title) &&
        slugify(lesson.title) === lesson.topic_slug &&
        text(lesson.summary),
      `${location}: title and summary required`,
    );
    assert(
      Array.isArray(lesson.objectives) &&
        lesson.objectives.length >= 3 &&
        lesson.objectives.every(text),
      `${location}: three specific learning objectives required`,
    );
    assert(
      Array.isArray(lesson.sections) &&
        lesson.sections.length >= 3 &&
        lesson.sections.every(
          (section) =>
            record(section) &&
            text(section.heading) &&
            text(section.body) &&
            section.body.length > 100,
        ),
      `${location}: three substantive teaching sections required`,
    );
    assert(
      Array.isArray(lesson.worked_examples) &&
        lesson.worked_examples.length >= 2 &&
        lesson.worked_examples.every(
          (example) =>
            record(example) &&
            text(example.prompt) &&
            text(example.result) &&
            Array.isArray(example.steps) &&
            example.steps.length >= 3 &&
            example.steps.every(text),
        ),
      `${location}: two solved examples with at least three worked steps required`,
    );
    assert(
      Array.isArray(lesson.questions) && lesson.questions.length === 10,
      `${location}: ten original questions required`,
    );
    if (!Array.isArray(lesson.questions)) return;
    assert(
      lesson.questions.filter((question) => question?.exam === true).length ===
        2 &&
        lesson.questions.filter((question) => question?.exam === false)
          .length === 8,
      `${location}: eight practice and two reserved questions required`,
    );
    for (const difficulty of ["foundation", "core"])
      assert(
        lesson.questions.some(
          (question) =>
            question?.exam === false && question.difficulty === difficulty,
        ),
        `${location}: diagnostic requires ${difficulty} practice material`,
      );
    lesson.questions.forEach((question, questionIndex) => {
      assert(record(question), `${location}: question must be an object`);
      if (!record(question)) return;
      assert(
        text(question.solution) && question.solution.length > 35,
        `${question.id}: substantive worked feedback required`,
      );
      checkQuestion(
        question,
        lesson,
        subject,
        questionIndex,
        seenIds,
        seenPrompts,
      );
      if (["number", "vector", "matrix"].includes(question.kind)) {
        numericIds.add(question.id);
        const model = models.get(question.id);
        assert(
          Boolean(model),
          `${question.id}: missing independent numerical model`,
        );
        if (model) {
          assert(
            model.prompt === question.prompt,
            `${question.id}: complete prompt binding changed; review its model`,
          );
          assert(
            matches(question.answer, model.expected),
            `${question.id}: independent expected result differs from the stored key`,
          );
        }
      }
    });
    renderMath(lesson, location);
    result.lessons++;
    result.questions += lesson.questions.length;
    result.reserved += lesson.questions.filter(
      (question) => question?.exam === true,
    ).length;
  });
  for (const id of models.keys())
    assert(
      numericIds.has(id),
      `${id}: numerical model no longer targets a released numerical question`,
    );
  result.numeric = numericIds.size;
  return result;
}

/** The explicit release list must match the actual private stage directory exactly. */
export async function auditReleasedStages({
  root,
  banks,
  catalog,
  knownQuestions = new Map(),
  assert,
  checkQuestion,
  renderMath,
}) {
  const manifestPath = join(root, "tools", "fixtures", "released_stages.json");
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  assert(
    sameKeys(manifest, ["version", "stages"]) &&
      manifest.version === 1 &&
      Array.isArray(manifest.stages),
    "Invalid additional-stage release manifest",
  );
  if (!Array.isArray(manifest.stages))
    return { stages: 0, lessons: 0, numeric: 0 };
  const directory = join(root, "backend", "app", "roadmaps", "stages");
  const laterForms = join(
    root,
    "backend",
    "app",
    "roadmaps",
    "variants",
    "stages",
  );
  assert(
    !existsSync(laterForms) ||
      readdirSync(laterForms).filter((name) => name.endsWith(".json"))
        .length === 0,
    "Later-stage alternate forms require a dedicated independent form audit before publication",
  );
  const actualFiles = existsSync(directory)
    ? readdirSync(directory)
        .filter((name) => name.endsWith(".json"))
        .sort()
    : [];
  const expectedFiles = [];
  const entries = new Set();
  const seen = new Map();
  let stages = 0,
    lessons = 0,
    numeric = 0;
  for (const entry of manifest.stages) {
    const valid =
      sameKeys(entry, ["roadmap_slug", "stage_index"]) &&
      banks.has(entry.roadmap_slug) &&
      Number.isInteger(entry.stage_index) &&
      entry.stage_index >= 1 &&
      entry.stage_index <= 9;
    assert(valid, "Invalid additional-stage release entry");
    if (!valid) continue;
    const subject = entry.roadmap_slug,
      stageIndex = entry.stage_index;
    const key = `${subject}:${stageIndex}`,
      name = `${subject}-stage-${stageIndex + 1}.json`;
    assert(!entries.has(key), `${key}: duplicate release entry`);
    entries.add(key);
    expectedFiles.push(name);
    if (!seen.has(subject)) {
      const existing = [...knownQuestions.entries()]
        .filter(([key]) => key.startsWith(subject + ":"))
        .map(([, question]) => question);
      seen.set(subject, {
        ids: new Set(existing.map((question) => question.id)),
        prompts: new Set(existing.map((question) => question.prompt)),
      });
    }
    try {
      const stage = JSON.parse(readFileSync(join(directory, name), "utf8"));
      const modelPath = join(
        root,
        "tools",
        "stages",
        `${subject}-stage-${stageIndex + 1}.mjs`,
      );
      const { numericModels } = await import(pathToFileURL(modelPath).href);
      const result = auditReleasedStage(stage, {
        subject,
        stageIndex,
        topicSlugs: catalog[subject]?.slice(
          stageIndex * 6,
          (stageIndex + 1) * 6,
        ),
        baseline: banks.get(subject),
        numericModels,
        assert,
        checkQuestion,
        renderMath,
        seenIds: seen.get(subject).ids,
        seenPrompts: seen.get(subject).prompts,
      });
      stages++;
      lessons += result.lessons;
      numeric += result.numeric;
    } catch (error) {
      assert(
        false,
        `${key}: released content/model unavailable: ${error.message}`,
      );
    }
  }
  assert(
    actualFiles.join(",") === expectedFiles.sort().join(","),
    "Private stage files and the explicit release manifest differ",
  );
  return { stages, lessons, numeric };
}
