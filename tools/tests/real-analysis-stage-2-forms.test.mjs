import { EXPECTED_COUNTS } from "./stage-form-release-expectations.mjs";
import assert from "node:assert/strict";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import {
  auditStageForms,
  auditStageFormReleases,
} from "../released_stage_forms.mjs";
import {
  boundaryEvidence,
  numericModels,
  choiceModels,
} from "../stages/real-analysis-stage-2-forms.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const load = (name) => JSON.parse(readFileSync(join(root, name), "utf8"));
const bank = load(
  "backend/app/roadmaps/variants/stages/real-analysis-stage-2.json",
);
const stage = load("backend/app/roadmaps/stages/real-analysis-stage-2.json");
const manifest = load("tools/fixtures/released_stage_forms.json");
const release = manifest.releases.find(
  (entry) => entry.roadmap_slug === "real-analysis",
);
const fixture = () =>
  structuredClone({ bank, stage, release, numericModels, choiceModels });
function audit(input) {
  const errors = [];
  const counts = auditStageForms(input.bank, {
    ...input,
    assert: (condition, message) => {
      if (!condition) errors.push(message);
    },
  });
  return { errors, counts };
}
const fails = (input, regex) =>
  assert.match(audit(input).errors.join("\n"), regex);

test("24 reviewed forms cover four distinct nonproof practice families in each canonical lesson", () => {
  assert.deepEqual(audit(fixture()), {
    errors: [],
    counts: { forms: 24, numeric: 14, choices: 10 },
  });
  assert.equal(new Set(bank.forms.map((row) => row.family_id)).size, 24);
  const positions = bank.forms
    .filter((q) => q.kind === "choice")
    .map((q) => q.choices.indexOf(q.answer));
  assert.deepEqual(positions, [2, 0, 3, 1, 3, 0, 2, 1, 0, 1]);
  assert.deepEqual(
    [0, 1, 2, 3].map((p) => positions.filter((x) => x === p).length),
    [3, 3, 2, 2],
  );
  for (const period of [1, 2, 3, 4])
    assert(
      positions.some(
        (position, i) => i >= period && position !== positions[i % period],
      ),
    );
});

test("every independent numerical coordinate catches a changed stored key", () => {
  for (const model of numericModels) {
    const length = Array.isArray(model.expected) ? model.expected.length : 1;
    for (let i = 0; i < length; i++) {
      const input = fixture(),
        q = input.bank.forms.find((row) => row.id === model.id);
      q.answer = Array.isArray(q.answer)
        ? q.answer.map((x, j) => x + (j === i ? 1 : 0))
        : q.answer + 1;
      fails(input, /independent numerical expected result/);
    }
  }
});

test("every theory key and distractor requires its independent literal review", () => {
  for (const model of choiceModels) {
    const changed = fixture(),
      q = changed.bank.forms.find((row) => row.id === model.id);
    q.answer = q.choices.find((option) => option !== q.answer);
    fails(changed, /independently reviewed choice answer/);
    const option = fixture(),
      form = option.bank.forms.find((row) => row.id === model.id);
    form.choices[form.choices.findIndex((value) => value !== form.answer)] +=
      " changed";
    fails(option, /option binding changed/);
  }
});

test("all complete prompts are bound, including sign, strictness, domain and index assumptions", () => {
  for (const form of bank.forms) {
    const input = fixture();
    input.bank.forms.find((row) => row.id === form.id).prompt +=
      " Altered assumption.";
    fails(input, /complete .* binding changed/);
  }
  for (const [id, from, to] of [
    [
      "ordered-field-properties-06",
      "retaining the original domain restrictions",
      "ignoring canceled domain restrictions",
    ],
    ["archimedean-property-05", "2/3\\le a", "2/3<a"],
    ["nested-intervals-04", "I_0", "I_1"],
    ["construction-of-the-reals-overview-06", "for n>=2", "for all n"],
  ]) {
    const input = fixture(),
      form = input.bank.forms.find((row) => row.family_id === id);
    assert(form.prompt.includes(from));
    form.prompt = form.prompt.replace(from, to);
    fails(input, /complete .* binding changed/);
  }
});

test("exact boundary evidence distinguishes equality, shifts, negative roots and finite prefixes", () => {
  assert.deepEqual(boundaryEvidence.rationalDomainHoles, [-1, 1]);
  assert.deepEqual(boundaryEvidence.negativeQuotientProbes, [-3, 0]);
  assert.equal(boundaryEvidence.strictReciprocalEquality, true);
  assert.equal(boundaryEvidence.closedMultiplierEquality, true);
  assert.deepEqual(boundaryEvidence.shiftedRootSquares, [true, true]);
  assert.equal(boundaryEvidence.oscillatingEquality, true);
  assert.equal(boundaryEvidence.reciprocalTailError, 1 / 30);
  assert.deepEqual(boundaryEvidence.negativeIntervalComparison, [
    true,
    true,
    true,
    true,
  ]);
  const values = new Map(numericModels.map((q) => [q.id, q.expected]));
  assert.deepEqual(values.get("completeness-axiom-08--alt-01"), [-142, -141]);
  assert.equal(values.get("archimedean-property-05--alt-01"), 13);
  assert.equal(
    values.get("density-of-rationals-and-irrationals-04--alt-01"),
    16,
  );
  assert.equal(values.get("construction-of-the-reals-overview-04--alt-01"), 51);
});

test("the independent reference module reads no bank, grader, application or external file", () => {
  const source = readFileSync(
    join(root, "tools/stages/real-analysis-stage-2-forms.mjs"),
    "utf8",
  );
  assert.doesNotMatch(
    source,
    /(?:^|\n)\s*import\s|\brequire\s*\(|\breadFile(?:Sync)?\s*\(|\bfetch\s*\(/,
  );
  assert.doesNotMatch(
    source,
    /app\/services|app\/roadmaps|variants\/stages|question_forms/,
  );
});

test("missing, duplicated and extraneous models cannot reduce exact coverage", () => {
  for (const field of ["numericModels", "choiceModels"]) {
    const missing = fixture();
    missing[field].pop();
    fails(missing, /missing independent/);
    const duplicate = fixture();
    duplicate[field].push(duplicate[field][0]);
    fails(duplicate, /duplicate .* model/);
    const extra = fixture();
    extra[field].push({ ...extra[field][0], id: "unreleased--alt-01" });
    fails(extra, /extra .* model/);
  }
});

test("reserved or proof parents, metadata changes and private fields fail closed", () => {
  for (const predicate of [(q) => q.exam, (q) => q.kind === "proof"]) {
    const input = fixture(),
      parent = stage.lessons.flatMap((l) => l.questions).find(predicate);
    Object.assign(input.bank.forms[0], {
      family_id: parent.id,
      id: parent.id + "--alt-01",
    });
    fails(input, /non-proof original practice question/);
  }
  for (const [key, value] of [
    ["exam", true],
    ["concept", "changed"],
    ["difficulty", "advanced"],
    ["kind", "proof"],
  ]) {
    const input = fixture();
    input.bank.forms[0][key] = value;
    fails(input, /metadata must preserve/);
  }
  const privateField = fixture();
  privateField.bank.forms[0].private_note = "never-public";
  fails(privateField, /unsupported or missing private/);
});

test("nonfinite, boolean and wrong numerical shapes cannot enter scalar or vector forms", () => {
  for (const answer of [null, true, "3", NaN, Infinity, [], [3], [[3]]]) {
    const input = fixture();
    input.bank.forms[0].answer = answer;
    fails(input, /kind or shape|expected result/);
  }
  for (const answer of [
    -142,
    [-142],
    [-142, -141, 0],
    [[-142, -141]],
    [true, -141],
  ]) {
    const input = fixture();
    input.bank.forms.find(
      (q) => q.family_id === "completeness-axiom-08",
    ).answer = answer;
    fails(input, /kind or shape|expected result/);
  }
});

test("missing, duplicate and replacement families cannot change four-per-lesson coverage", () => {
  const missing = fixture();
  missing.bank.forms.pop();
  fails(missing, /24 manifested forms|missing or extra manifested/);
  const duplicate = fixture();
  duplicate.bank.forms[1] = structuredClone(duplicate.bank.forms[0]);
  fails(duplicate, /duplicate or mismatched manifested/);
  const replaced = fixture(),
    parent = stage.lessons[0].questions.find(
      (q) => q.id === "ordered-field-properties-05",
    );
  Object.assign(replaced.bank.forms[0], {
    family_id: parent.id,
    id: parent.id + "--alt-01",
  });
  fails(replaced, /mismatched manifested family|missing or extra manifested/);
});

function repositoryFixture() {
  const base = join(root, "tools", ".test-tmp");
  mkdirSync(base, { recursive: true });
  const temp = mkdtempSync(join(base, "analysis-forms-"));
  const write = (name, data) => {
    const target = join(temp, name);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, JSON.stringify(data), "utf8");
  };
  write("tools/fixtures/released_stage_forms.json", manifest);
  const stages = new Map();
  for (const entry of manifest.releases) {
    const name = entry.roadmap_slug + "-stage-" + (entry.stage_index + 1);
    const bankPath = "backend/app/roadmaps/variants/stages/" + name + ".json";
    write(bankPath, load(bankPath));
    const modelPath = "tools/stages/" + name + "-forms.mjs";
    mkdirSync(dirname(join(temp, modelPath)), { recursive: true });
    copyFileSync(join(root, modelPath), join(temp, modelPath));
    stages.set(
      entry.roadmap_slug + ":" + entry.stage_index,
      load("backend/app/roadmaps/stages/" + name + ".json"),
    );
  }
  const run = async () => {
    const errors = [];
    const counts = await auditStageFormReleases({
      root: temp,
      stages,
      knownQuestions: new Map(),
      assert: (ok, message) => {
        if (!ok) errors.push(message);
      },
    });
    return { errors, counts };
  };
  const cleanup = () => {
    assert(resolve(temp).startsWith(resolve(base) + sep));
    rmSync(temp, { recursive: true, force: true });
  };
  return { temp, stages, write, run, cleanup };
}

test("all explicitly reviewed banks load with exact independent aggregate counts", async () => {
  const f = repositoryFixture();
  try {
    assert.deepEqual(await f.run(), {
      errors: [],
      counts: EXPECTED_COUNTS,
    });
  } finally {
    f.cleanup();
  }
});

test("omitting or duplicating the reviewed entry fails closed", async () => {
  for (const mutate of [
    (data) => data.releases.pop(),
    (data) => {
      data.releases[2] = structuredClone(data.releases[1]);
    },
  ]) {
    const f = repositoryFixture();
    try {
      const data = structuredClone(manifest);
      mutate(data);
      f.write("tools/fixtures/released_stage_forms.json", data);
      assert.match(
        (await f.run()).errors.join("\n"),
        /Only explicitly audited/,
      );
    } finally {
      f.cleanup();
    }
  }
});

test("manifest data cannot authorize new counts, family replacements or executable paths", async () => {
  for (const mutate of [
    (entry) => {
      entry.numeric_count = 13;
      entry.choice_count = 11;
    },
    (entry) => {
      entry.families[0] = "ordered-field-properties-05";
    },
    (entry) => {
      entry.families[0] = entry.families[1];
    },
    (entry) => {
      entry.stage_index = 2;
    },
    (entry) => {
      entry.model_file = "../../unreviewed.mjs";
    },
    (entry) => {
      entry.bank_file = "../../unreviewed.json";
    },
    (entry) => {
      entry.roadmap_slug = "../real-analysis";
    },
  ]) {
    const f = repositoryFixture();
    try {
      const data = structuredClone(manifest);
      mutate(
        data.releases.find((entry) => entry.roadmap_slug === "real-analysis"),
      );
      f.write("tools/fixtures/released_stage_forms.json", data);
      assert.match(
        (await f.run()).errors.join("\n"),
        /Only explicitly audited|Invalid later-stage form release entry/,
      );
    } finally {
      f.cleanup();
    }
  }
});

test("a complete unreviewed bank and model cannot self-authorize or execute its model", async () => {
  const f = repositoryFixture();
  try {
    const unauthorized = { ...release, roadmap_slug: "unreviewed-subject" };
    f.write("tools/fixtures/released_stage_forms.json", {
      version: 1,
      releases: [...manifest.releases, unauthorized],
    });
    f.write(
      "backend/app/roadmaps/variants/stages/unreviewed-subject-stage-2.json",
      {
        ...bank,
        roadmap_slug: "unreviewed-subject",
      },
    );
    writeFileSync(
      join(f.temp, "tools/stages/unreviewed-subject-stage-2-forms.mjs"),
      'throw new Error("UNAUTHORIZED MODEL EXECUTED");',
      "utf8",
    );
    f.stages.set("unreviewed-subject:1", {
      ...stage,
      roadmap_slug: "unreviewed-subject",
    });
    const result = await f.run();
    assert.match(result.errors.join("\n"), /Only explicitly audited/);
    assert(
      !result.errors.some((message) =>
        message.includes("UNAUTHORIZED MODEL EXECUTED"),
      ),
    );
    assert.deepEqual(result.counts, EXPECTED_COUNTS);
  } finally {
    f.cleanup();
  }
});

test("unmanifested files and same-root model removal remain hard release failures", async () => {
  const f = repositoryFixture();
  try {
    f.write(
      "backend/app/roadmaps/variants/stages/unmanifested-stage-2.json",
      bank,
    );
    assert.match(
      (await f.run()).errors.join("\n"),
      /files and the explicit independently audited manifest differ/,
    );
    rmSync(join(f.temp, "tools/stages/real-analysis-stage-2-forms.mjs"));
    assert.match(
      (await f.run()).errors.join("\n"),
      /audited later forms unavailable/,
    );
  } finally {
    f.cleanup();
  }
});

test("repeated audits inspect changed current bytes only at the fixed reviewed model path", async () => {
  const f = repositoryFixture();
  try {
    assert.equal((await f.run()).errors.length, 0);
    const modelPath = join(
      f.temp,
      "tools/stages/real-analysis-stage-2-forms.mjs",
    );
    const source = readFileSync(modelPath, "utf8");
    assert(source.includes("export const numericModels = ["));
    writeFileSync(
      modelPath,
      source.replace(
        "export const numericModels = [",
        "export const numericModels = [];\nconst unusedNumericalModels = [",
      ),
      "utf8",
    );
    assert.match(
      (await f.run()).errors.join("\n"),
      /missing independent numerical model/,
    );
    writeFileSync(modelPath, source, "utf8");
    assert.equal((await f.run()).errors.length, 0);
  } finally {
    f.cleanup();
  }
});
