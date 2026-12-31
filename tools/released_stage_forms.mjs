/** Exact, explicitly manifested later-stage forms; independent from foundation audits. */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { createHash } from "node:crypto";

const record = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const text = (value) =>
  typeof value === "string" &&
  value.trim().length > 0 &&
  !/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(value);
const sameKeys = (value, keys) =>
  record(value) &&
  Object.keys(value).sort().join(",") === [...keys].sort().join(",");
const finite = (value) => typeof value === "number" && Number.isFinite(value);
const required = [
  "id",
  "family_id",
  "kind",
  "prompt",
  "answer",
  "hints",
  "solution",
  "concept",
  "difficulty",
  "exam",
];
const allowed = new Set([...required, "choices", "tolerance"]);
function numericShape(value, kind) {
  if (kind === "number") return finite(value);
  if (kind === "vector")
    return (
      Array.isArray(value) &&
      value.length >= 1 &&
      value.length <= 64 &&
      value.every(finite)
    );
  return (
    kind === "matrix" &&
    Array.isArray(value) &&
    value.length >= 1 &&
    value.length <= 8 &&
    value.every(
      (row) =>
        Array.isArray(row) &&
        row.length >= 1 &&
        row.length <= 8 &&
        row.length === value[0].length &&
        row.every(finite),
    )
  );
}
function matches(actual, expected) {
  if (Array.isArray(expected))
    return (
      Array.isArray(actual) &&
      actual.length === expected.length &&
      actual.every((value, i) => matches(value, expected[i]))
    );
  return (
    finite(actual) &&
    finite(expected) &&
    (Number.isSafeInteger(expected)
      ? actual === expected
      : Math.abs(actual - expected) <= 1e-12 * Math.max(1, Math.abs(expected)))
  );
}

/** Pure audit entry point, also used by dedicated mutation tests. */
export function auditStageForms(
  bank,
  {
    stage,
    release,
    numericModels,
    choiceModels,
    assert,
    renderMath = () => {},
    seenIds,
    seenPrompts,
  },
) {
  const prefix = `${release.roadmap_slug}:stage-${release.stage_index + 1}:forms`;
  const result = { forms: 0, numeric: 0, choices: 0 };
  assert(
    stage.roadmap_slug === release.roadmap_slug &&
      stage.stage_index === release.stage_index,
    `${prefix}: original stage and form release identity differ`,
  );
  const originals = stage.lessons.flatMap((lesson) =>
    lesson.questions.map((question) => ({
      ...question,
      topic_slug: lesson.topic_slug,
    })),
  );
  const parents = new Map(originals.map((question) => [question.id, question]));
  const ids = new Set(seenIds ?? originals.map((question) => question.id));
  const prompts = new Set(
    seenPrompts ?? originals.map((question) => question.prompt),
  );
  assert(
    sameKeys(bank, ["version", "roadmap_slug", "forms"]) &&
      bank.version === 1 &&
      bank.roadmap_slug === release.roadmap_slug &&
      Array.isArray(bank.forms),
    `${prefix}: invalid form envelope`,
  );
  if (!record(bank) || !Array.isArray(bank.forms)) return result;
  assert(
    bank.forms.length === 24 && bank.forms.length === release.form_count,
    `${prefix}: exactly 24 manifested forms required`,
  );
  assert(
    Array.isArray(release.families) &&
      release.families.length === 24 &&
      new Set(release.families).size === 24 &&
      release.families.every(text),
    `${prefix}: exact unique family manifest required`,
  );
  const models = new Map(),
    editorial = new Map();
  for (const [name, values, target] of [
    ["numerical", numericModels, models],
    ["choice", choiceModels, editorial],
  ]) {
    assert(
      Array.isArray(values),
      `${prefix}: independent ${name} models required`,
    );
    for (const model of Array.isArray(values) ? values : []) {
      assert(
        record(model) &&
          text(model.id) &&
          text(model.prompt) &&
          !target.has(model.id),
        `${prefix}: invalid or duplicate ${name} model`,
      );
      if (record(model) && text(model.id)) target.set(model.id, model);
    }
  }
  const families = new Set(),
    numericIds = new Set(),
    choiceIds = new Set(),
    choicePositions = [],
    perTopic = new Map();
  for (const form of bank.forms) {
    assert(
      record(form) &&
        required.every((key) => key in form) &&
        Object.keys(form).every((key) => allowed.has(key)),
      `${prefix}: unsupported or missing private form fields`,
    );
    if (!record(form)) continue;
    const parent = parents.get(form.family_id);
    assert(
      parent && parent.exam === false && parent.kind !== "proof",
      `${form.id}: parent must be a non-proof original practice question; reserved parents are forbidden`,
    );
    assert(
      !families.has(form.family_id) &&
        Array.isArray(release.families) &&
        release.families.includes(form.family_id),
      `${form.id}: duplicate or mismatched manifested family`,
    );
    families.add(form.family_id);
    assert(
      text(form.id) &&
        form.id === form.family_id + "--alt-01" &&
        form.id.length <= 220 &&
        !ids.has(form.id),
      `${form.id}: alternate identity or collision`,
    );
    ids.add(form.id);
    assert(
      text(form.prompt) &&
        !prompts.has(form.prompt) &&
        form.prompt.trim() !== parent?.prompt.trim(),
      `${form.id}: duplicate or missing alternate prompt`,
    );
    prompts.add(form.prompt);
    assert(
      form.exam === false &&
        parent &&
        ["kind", "concept", "difficulty"].every(
          (key) => form[key] === parent[key],
        ),
      `${form.id}: family metadata must preserve kind, skill and difficulty and exclude reserved material`,
    );
    assert(
      text(form.solution) &&
        form.solution.length > 60 &&
        Array.isArray(form.hints) &&
        form.hints.length >= 2 &&
        form.hints.length <= 8 &&
        form.hints.every(text),
      `${form.id}: substantive feedback and two hints required`,
    );
    const tolerance = form.tolerance ?? 1e-6;
    assert(
      finite(tolerance) && tolerance > 0 && tolerance <= 0.001,
      `${form.id}: invalid grading tolerance`,
    );
    if (parent)
      perTopic.set(
        parent.topic_slug,
        (perTopic.get(parent.topic_slug) ?? 0) + 1,
      );
    if (["number", "vector", "matrix"].includes(form.kind)) {
      numericIds.add(form.id);
      const model = models.get(form.id);
      assert(Boolean(model), `${form.id}: missing independent numerical model`);
      assert(
        !("choices" in form) && numericShape(form.answer, form.kind),
        `${form.id}: numerical answer has invalid kind or shape`,
      );
      if (model) {
        assert(
          model.prompt === form.prompt,
          `${form.id}: complete numerical prompt binding changed`,
        );
        assert(
          numericShape(model.expected, form.kind) &&
            matches(form.answer, model.expected),
          `${form.id}: independent numerical expected result differs from the key or shape`,
        );
      }
    } else if (form.kind === "choice") {
      choiceIds.add(form.id);
      if (Array.isArray(form.choices))
        choicePositions.push(
          form.choices.length === 4 ? form.choices.indexOf(form.answer) : -1,
        );
      const model = editorial.get(form.id);
      assert(Boolean(model), `${form.id}: missing independent choice review`);
      assert(
        Array.isArray(form.choices) &&
          form.choices.length >= 2 &&
          form.choices.length <= 8 &&
          form.choices.every(text) &&
          new Set(form.choices).size === form.choices.length &&
          text(form.answer) &&
          form.choices.includes(form.answer),
        `${form.id}: invalid unique choice list or answer`,
      );
      if (model) {
        assert(
          model.prompt === form.prompt &&
            JSON.stringify(model.choices) === JSON.stringify(form.choices),
          `${form.id}: complete choice prompt or option binding changed`,
        );
        assert(
          model.expected === form.answer &&
            text(model.rationale) &&
            model.rationale.length > 50,
          `${form.id}: independently reviewed choice answer or rationale differs`,
        );
      }
    } else
      assert(
        false,
        `${form.id}: later forms support only numerical or reviewed choice kinds`,
      );
    renderMath(form, `${prefix}/${form.id}`);
    result.forms++;
  }
  assert(
    Array.isArray(release.families) &&
      families.size === release.families.length &&
      release.families.every((family) => families.has(family)),
    `${prefix}: missing or extra manifested families`,
  );
  assert(
    stage.lessons.length === 6 &&
      perTopic.size === 6 &&
      stage.lessons.every((lesson) => perTopic.get(lesson.topic_slug) === 4),
    `${prefix}: exactly four distinct families per lesson required`,
  );
  for (const [name, modelMap, targets] of [
    ["numerical", models, numericIds],
    ["choice", editorial, choiceIds],
  ])
    for (const id of modelMap.keys())
      assert(
        targets.has(id),
        `${id}: extra ${name} model targets no released form`,
      );
  assert(
    numericIds.size === release.numeric_count &&
      choiceIds.size === release.choice_count &&
      numericIds.size + choiceIds.size === 24,
    `${prefix}: exact numeric/choice release counts differ`,
  );
  result.numeric = numericIds.size;
  assert(
    choicePositions.length === release.choice_count &&
      choicePositions.every(
        (position) =>
          Number.isInteger(position) && position >= 0 && position < 4,
      ) &&
      [0, 1, 2, 3].every((position) => {
        const count = choicePositions.filter(
          (value) => value === position,
        ).length;
        return count >= 1 && count <= Math.ceil(release.choice_count / 4);
      }),
    `${prefix}: four-option correct positions must be varied and balanced`,
  );
  result.choices = choiceIds.size;
  return result;
}

// Deliberate reviewed releases only. A manifest cannot authorize another subject,
// stage, family selection, numeric balance or model path by editing itself.
const AUDITED_FORM_RELEASES = Object.freeze(
  [
    {
      roadmap_slug: "probability",
      stage_index: 1,
      form_count: 24,
      numeric_count: 17,
      choice_count: 7,
      families: [
        "sample-spaces-and-sigma-algebra-intuition-01",
        "sample-spaces-and-sigma-algebra-intuition-03",
        "sample-spaces-and-sigma-algebra-intuition-04",
        "sample-spaces-and-sigma-algebra-intuition-07",
        "kolmogorov-axioms-01",
        "kolmogorov-axioms-04",
        "kolmogorov-axioms-05",
        "kolmogorov-axioms-07",
        "event-algebra-and-continuity-02",
        "event-algebra-and-continuity-03",
        "event-algebra-and-continuity-04",
        "event-algebra-and-continuity-06",
        "conditional-probability-03",
        "conditional-probability-04",
        "conditional-probability-05",
        "conditional-probability-07",
        "bayes-theorem-and-odds-02",
        "bayes-theorem-and-odds-03",
        "bayes-theorem-and-odds-06",
        "bayes-theorem-and-odds-07",
        "independence-and-conditional-independence-03",
        "independence-and-conditional-independence-06",
        "independence-and-conditional-independence-07",
        "independence-and-conditional-independence-08",
      ],
      bank_file: "probability-stage-2.json",
      model_file: "probability-stage-2-forms.mjs",
    },
    {
      roadmap_slug: "linear-algebra",
      stage_index: 1,
      form_count: 24,
      numeric_count: 16,
      choice_count: 8,
      families: [
        "gaussian-and-gauss-jordan-elimination-01",
        "gaussian-and-gauss-jordan-elimination-02",
        "gaussian-and-gauss-jordan-elimination-04",
        "gaussian-and-gauss-jordan-elimination-05",
        "row-echelon-and-reduced-row-echelon-form-01",
        "row-echelon-and-reduced-row-echelon-form-03",
        "row-echelon-and-reduced-row-echelon-form-05",
        "row-echelon-and-reduced-row-echelon-form-07",
        "pivot-and-free-variables-01",
        "pivot-and-free-variables-02",
        "pivot-and-free-variables-04",
        "pivot-and-free-variables-05",
        "homogeneous-and-nonhomogeneous-systems-01",
        "homogeneous-and-nonhomogeneous-systems-03",
        "homogeneous-and-nonhomogeneous-systems-04",
        "homogeneous-and-nonhomogeneous-systems-06",
        "rank-and-consistency-01",
        "rank-and-consistency-02",
        "rank-and-consistency-03",
        "rank-and-consistency-06",
        "lu-factorization-01",
        "lu-factorization-02",
        "lu-factorization-05",
        "lu-factorization-06",
      ],
      bank_file: "linear-algebra-stage-2.json",
      model_file: "linear-algebra-stage-2-forms.mjs",
    },
    {
      roadmap_slug: "real-analysis",
      stage_index: 1,
      form_count: 24,
      numeric_count: 14,
      choice_count: 10,
      families: [
        "ordered-field-properties-01",
        "ordered-field-properties-02",
        "ordered-field-properties-04",
        "ordered-field-properties-06",
        "completeness-axiom-02",
        "completeness-axiom-04",
        "completeness-axiom-07",
        "completeness-axiom-08",
        "archimedean-property-03",
        "archimedean-property-04",
        "archimedean-property-05",
        "archimedean-property-08",
        "density-of-rationals-and-irrationals-03",
        "density-of-rationals-and-irrationals-04",
        "density-of-rationals-and-irrationals-05",
        "density-of-rationals-and-irrationals-08",
        "nested-intervals-01",
        "nested-intervals-04",
        "nested-intervals-05",
        "nested-intervals-07",
        "construction-of-the-reals-overview-02",
        "construction-of-the-reals-overview-03",
        "construction-of-the-reals-overview-04",
        "construction-of-the-reals-overview-06",
      ],
      bank_file: "real-analysis-stage-2.json",
      model_file: "real-analysis-stage-2-forms.mjs",
    },
    {
      roadmap_slug: "calculus",
      stage_index: 1,
      form_count: 24,
      numeric_count: 16,
      choice_count: 8,
      families: [
        "numerical-graphical-and-algebraic-limits-01",
        "numerical-graphical-and-algebraic-limits-03",
        "numerical-graphical-and-algebraic-limits-05",
        "numerical-graphical-and-algebraic-limits-08",
        "one-sided-and-infinite-limits-01",
        "one-sided-and-infinite-limits-04",
        "one-sided-and-infinite-limits-07",
        "one-sided-and-infinite-limits-08",
        "limit-laws-and-squeeze-theorem-01",
        "limit-laws-and-squeeze-theorem-04",
        "limit-laws-and-squeeze-theorem-05",
        "limit-laws-and-squeeze-theorem-06",
        "continuity-and-discontinuities-02",
        "continuity-and-discontinuities-04",
        "continuity-and-discontinuities-05",
        "continuity-and-discontinuities-07",
        "intermediate-and-extreme-value-theorems-01",
        "intermediate-and-extreme-value-theorems-02",
        "intermediate-and-extreme-value-theorems-05",
        "intermediate-and-extreme-value-theorems-08",
        "epsilon-delta-intuition-01",
        "epsilon-delta-intuition-03",
        "epsilon-delta-intuition-04",
        "epsilon-delta-intuition-08",
      ],
      bank_file: "calculus-stage-2.json",
      model_file: "calculus-stage-2-forms.mjs",
    },
    {
      roadmap_slug: "discrete-math",
      stage_index: 1,
      form_count: 24,
      numeric_count: 16,
      choice_count: 8,
      families: [
        "set-operations-and-identities-01",
        "set-operations-and-identities-02",
        "set-operations-and-identities-05",
        "set-operations-and-identities-06",
        "cartesian-products-and-power-sets-02",
        "cartesian-products-and-power-sets-03",
        "cartesian-products-and-power-sets-04",
        "cartesian-products-and-power-sets-07",
        "injective-surjective-and-bijective-maps-01",
        "injective-surjective-and-bijective-maps-02",
        "injective-surjective-and-bijective-maps-04",
        "injective-surjective-and-bijective-maps-06",
        "equivalence-relations-and-partitions-01",
        "equivalence-relations-and-partitions-03",
        "equivalence-relations-and-partitions-04",
        "equivalence-relations-and-partitions-08",
        "partial-orders-and-hasse-diagrams-01",
        "partial-orders-and-hasse-diagrams-03",
        "partial-orders-and-hasse-diagrams-06",
        "partial-orders-and-hasse-diagrams-08",
        "closures-and-transitive-reduction-01",
        "closures-and-transitive-reduction-03",
        "closures-and-transitive-reduction-04",
        "closures-and-transitive-reduction-05",
      ],
      bank_file: "discrete-math-stage-2.json",
      model_file: "discrete-math-stage-2-forms.mjs",
    },
  ].map((release) =>
    Object.freeze({
      ...release,
      families: Object.freeze(release.families),
    }),
  ),
);
const exactFamilies = (actual, expected) =>
  Array.isArray(actual) &&
  actual.length === expected.length &&
  new Set(actual).size === expected.length &&
  expected.every((family) => actual.includes(family));

/** Actual later-form files must equal this explicit independently audited manifest. */
export async function auditStageFormReleases({
  root,
  stages,
  knownQuestions,
  assert,
  renderMath,
}) {
  let manifest;
  try {
    manifest = JSON.parse(
      readFileSync(
        join(root, "tools", "fixtures", "released_stage_forms.json"),
        "utf8",
      ),
    );
  } catch (error) {
    assert(
      false,
      "Missing or invalid later-stage form manifest: " + error.message,
    );
    return { releases: 0, forms: 0, numeric: 0, choices: 0 };
  }
  assert(
    sameKeys(manifest, ["version", "releases"]) &&
      manifest.version === 1 &&
      Array.isArray(manifest.releases),
    "Invalid later-stage form release manifest",
  );
  if (!record(manifest) || !Array.isArray(manifest.releases))
    return { releases: 0, forms: 0, numeric: 0, choices: 0 };
  const manifestedKeys = manifest.releases.map((release) =>
    record(release)
      ? release.roadmap_slug + ":" + release.stage_index
      : "invalid",
  );
  const auditedKeys = AUDITED_FORM_RELEASES.map(
    (release) => release.roadmap_slug + ":" + release.stage_index,
  );
  assert(
    manifestedKeys.length === auditedKeys.length &&
      new Set(manifestedKeys).size === auditedKeys.length &&
      manifestedKeys.every((key) => auditedKeys.includes(key)),
    "Only explicitly audited later-stage form releases are authorized",
  );
  const directory = join(
    root,
    "backend",
    "app",
    "roadmaps",
    "variants",
    "stages",
  );
  const actual = existsSync(directory)
    ? readdirSync(directory)
        .filter((name) => name.endsWith(".json"))
        .sort()
    : [];
  const expected = [],
    entries = new Set(),
    result = { releases: 0, forms: 0, numeric: 0, choices: 0 };
  for (const release of manifest.releases) {
    const valid =
      sameKeys(release, [
        "roadmap_slug",
        "stage_index",
        "form_count",
        "numeric_count",
        "choice_count",
        "families",
      ]) &&
      text(release.roadmap_slug) &&
      Number.isInteger(release.stage_index) &&
      release.stage_index >= 1 &&
      release.stage_index <= 9 &&
      release.form_count === 24 &&
      Number.isInteger(release.numeric_count) &&
      Number.isInteger(release.choice_count) &&
      release.numeric_count + release.choice_count === 24;
    assert(valid, "Invalid later-stage form release entry");
    if (!valid) continue;
    const audited = AUDITED_FORM_RELEASES.find(
      (entry) =>
        entry.roadmap_slug === release.roadmap_slug &&
        entry.stage_index === release.stage_index,
    );
    const authorized =
      audited &&
      ["form_count", "numeric_count", "choice_count"].every(
        (key) => release[key] === audited[key],
      ) &&
      exactFamilies(release.families, audited.families);
    assert(
      Boolean(authorized),
      "Only explicitly audited later-stage form releases are authorized: exact reviewed counts and families are required",
    );
    if (!authorized) continue;
    const key = audited.roadmap_slug + ":" + audited.stage_index;
    assert(!entries.has(key), `${key}: duplicate later-form release entry`);
    entries.add(key);
    expected.push(audited.bank_file);
    const stage = stages.get(key);
    assert(
      Boolean(stage),
      `${key}: later forms require an explicitly released original stage`,
    );
    if (!stage) continue;
    try {
      const bank = JSON.parse(
        readFileSync(join(directory, audited.bank_file), "utf8"),
      );
      // Inspect the current bytes at the fixed reviewed path on every audit.
      // A cached ESM module must not hide removal or edits in a repeated run.
      const modelPath = join(root, "tools", "stages", audited.model_file);
      if (!existsSync(modelPath))
        throw new Error("The independently reviewed model file is missing");
      const modelSource = readFileSync(modelPath);
      const modelUrl = pathToFileURL(modelPath);
      modelUrl.searchParams.set(
        "reviewed-bytes",
        createHash("sha256").update(modelSource).digest("hex"),
      );
      const { numericModels, choiceModels } = await import(modelUrl.href);
      const known = [...knownQuestions.entries()]
        .filter(([key]) => key.startsWith(release.roadmap_slug + ":"))
        .map(([, question]) => question);
      const counts = auditStageForms(bank, {
        stage,
        release,
        numericModels,
        choiceModels,
        assert,
        renderMath,
        seenIds: new Set(known.map((q) => q.id)),
        seenPrompts: new Set(known.map((q) => q.prompt)),
      });
      result.releases++;
      result.forms += counts.forms;
      result.numeric += counts.numeric;
      result.choices += counts.choices;
    } catch (error) {
      assert(
        false,
        `${key}: independently audited later forms unavailable: ${error.message}`,
      );
    }
  }
  assert(
    actual.join(",") === expected.sort().join(","),
    "Later-stage form files and the explicit independently audited manifest differ",
  );
  return result;
}
