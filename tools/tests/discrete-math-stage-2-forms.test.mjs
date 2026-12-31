import {
  REVIEWED_SUBJECTS,
  EXPECTED_COUNTS,
} from "./stage-form-release-expectations.mjs";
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
  numericModels,
  choiceModels,
} from "../stages/discrete-math-stage-2-forms.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const load = (path) => JSON.parse(readFileSync(join(root, path), "utf8"));
const sourceBank = load(
  "backend/app/roadmaps/variants/stages/discrete-math-stage-2.json",
);
const sourceStage = load(
  "backend/app/roadmaps/stages/discrete-math-stage-2.json",
);
const sourceManifest = load("tools/fixtures/released_stage_forms.json");
const fixture = () =>
  structuredClone({
    bank: sourceBank,
    stage: sourceStage,
    release: sourceManifest.releases.find(
      (entry) =>
        entry.roadmap_slug === "discrete-math" && entry.stage_index === 1,
    ),
    numericModels,
    choiceModels,
  });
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
const wrong = (value) =>
  Array.isArray(value) ? [wrong(value[0]), ...value.slice(1)] : value + 1;

test("the exact model remains independent of application banks, graders and I/O", () => {
  const model = readFileSync(
    join(root, "tools/stages/discrete-math-stage-2-forms.mjs"),
    "utf8",
  );
  assert.doesNotMatch(
    model,
    /\bimport\s|\brequire\s*\(|\breadFile\w*\s*\(|\bfetch\s*\(|\beval\s*\(|new Function\b/,
  );
  assert.doesNotMatch(
    model,
    /backend\/app|question_forms|curriculum\.py|\.\.\/app\//,
  );
});

test("all 242 labeled posets up to four elements confirm the finite unique-minimal theorem", () => {
  let posets = 0,
    uniqueMinimal = 0;
  for (let n = 1; n <= 4; n++) {
    const distinct = Array.from({ length: n * n }, (_, i) => [
      Math.floor(i / n),
      i % n,
    ]).filter(([a, b]) => a !== b);
    for (let mask = 0; mask < 2 ** distinct.length; mask++) {
      const R = Array.from({ length: n }, (_, i) =>
        Array.from({ length: n }, (_, j) => i === j),
      );
      distinct.forEach(([a, b], i) => {
        if (mask & (1 << i)) R[a][b] = true;
      });
      if (distinct.some(([a, b]) => R[a][b] && R[b][a])) continue;
      if (
        R.some((row, a) =>
          row.some((ab, b) => ab && R[b].some((bc, c) => bc && !R[a][c])),
        )
      )
        continue;
      posets++;
      const minimal = Array.from({ length: n }, (_, i) => i).filter(
        (x) => !R.some((row, y) => y !== x && row[x]),
      );
      if (minimal.length === 1) {
        uniqueMinimal++;
        assert(R[minimal[0]].every(Boolean));
      }
    }
  }
  assert.equal(posets, 242);
  assert.equal(uniqueMinimal, 88);
});

test("independent Boolean path powers validate positive-cycle diagonals and noncommuting closures", () => {
  const positivePowers = (matrix) => {
    const n = matrix.length;
    let power = matrix,
      union = matrix.map((row) => [...row]);
    for (let length = 2; length <= n; length++) {
      power = power.map((row) =>
        matrix[0].map((_, j) =>
          Number(row.some((value, k) => value && matrix[k][j])),
        ),
      );
      union = union.map((row, i) =>
        row.map((value, j) => Number(value || power[i][j])),
      );
    }
    return union;
  };
  const symmetric = (matrix) =>
    matrix.map((row, i) =>
      row.map((value, j) => Number(value || matrix[j][i])),
    );
  const cycle = [
    [0, 1, 0],
    [1, 0, 1],
    [0, 0, 0],
  ];
  const computed = positivePowers(cycle);
  const form = sourceBank.forms.find(
    (row) => row.family_id === "closures-and-transitive-reduction-01",
  );
  assert.deepEqual(computed, form.answer);
  assert.equal(computed[0][0], 1);
  assert.equal(computed[1][1], 1);
  assert.equal(computed[2][2], 0);
  const chain = [
    [0, 1, 0],
    [0, 0, 1],
    [0, 0, 0],
  ];
  assert.equal(
    positivePowers(symmetric(chain)).flat().filter(Boolean).length,
    9,
  );
  assert.equal(
    symmetric(positivePowers(chain)).flat().filter(Boolean).length,
    6,
  );
});

test("only the reviewed 24 later-stage forms are released, with complete numerical and editorial bindings", () => {
  assert.deepEqual(audit(fixture()), {
    errors: [],
    counts: { forms: 24, numeric: 16, choices: 8 },
  });
  assert.equal(sourceManifest.releases.length, EXPECTED_COUNTS.releases);
  assert.ok(
    sourceManifest.releases.some(
      (entry) =>
        entry.roadmap_slug === "discrete-math" && entry.stage_index === 1,
    ),
  );
});
test("choice positions remain varied even if a predictable option order is rebound to its editorial model", () => {
  const input = fixture();
  for (const form of input.bank.forms.filter((row) => row.kind === "choice")) {
    form.choices = [
      form.answer,
      ...form.choices.filter((value) => value !== form.answer),
    ];
    input.choiceModels.find((model) => model.id === form.id).choices = [
      ...form.choices,
    ];
  }
  assert(
    audit(input).errors.some((message) =>
      message.includes("correct positions must be varied and balanced"),
    ),
  );
});
test("all scalar, vector and matrix coordinates have independent mutation coverage", () => {
  let mutations = 0;
  for (const model of numericModels) {
    const coordinates = Array.isArray(model.expected)
      ? model.expected.flatMap((row, i) =>
          Array.isArray(row) ? row.map((_, j) => [i, j]) : [[i]],
        )
      : [[]];
    for (const coordinate of coordinates) {
      const input = fixture();
      const form = input.bank.forms.find((row) => row.id === model.id);
      if (coordinate.length === 0) form.answer += 1;
      else if (coordinate.length === 1) form.answer[coordinate[0]] += 1;
      else form.answer[coordinate[0]][coordinate[1]] += 1;
      assert.match(
        audit(input).errors.join("\n"),
        /independent numerical expected result/,
        model.id + ":" + coordinate,
      );
      mutations++;
    }
  }
  assert.equal(mutations, 59);
});
test("every changed choice key is rejected even when it is another valid displayed option", () => {
  for (const model of choiceModels) {
    const input = fixture(),
      form = input.bank.forms.find((row) => row.id === model.id);
    form.answer = form.choices.find((choice) => choice !== form.answer);
    assert.match(
      audit(input).errors.join("\n"),
      /independently reviewed choice answer/,
      model.id,
    );
  }
});
test("all complete prompt bindings detect drift, including mathematically equivalent edits", () => {
  for (const form of sourceBank.forms) {
    const input = fixture();
    input.bank.forms.find((row) => row.id === form.id).prompt +=
      " An edited assumption.";
    assert.match(
      audit(input).errors.join("\n"),
      /complete .* binding changed/,
      form.id,
    );
  }
});
test("a changed distractor requires independent editorial review", () => {
  for (const model of choiceModels) {
    const input = fixture(),
      form = input.bank.forms.find((row) => row.id === model.id);
    const index = form.choices.findIndex((choice) => choice !== form.answer);
    form.choices[index] += " edited";
    assert.match(
      audit(input).errors.join("\n"),
      /option binding changed/,
      model.id,
    );
  }
});
test("nonfinite, boolean and malformed scalar/vector/matrix answers fail before grading", () => {
  for (const kind of ["number", "vector", "matrix"]) {
    for (const answer of [
      true,
      null,
      "0",
      NaN,
      Infinity,
      [],
      [true],
      [[false]],
      [[1], [1, 2]],
    ]) {
      const input = fixture();
      input.bank.forms.find((form) => form.kind === kind).answer = answer;
      assert.match(
        audit(input).errors.join("\n"),
        /kind or shape|expected result/,
        kind + ":" + String(answer),
      );
    }
  }
});
test("missing, duplicate and extra models cannot reduce numeric or choice coverage", () => {
  for (const field of ["numericModels", "choiceModels"]) {
    const missing = fixture();
    missing[field].pop();
    assert.match(audit(missing).errors.join("\n"), /missing independent/);
    const duplicate = fixture();
    duplicate[field].push(duplicate[field][0]);
    assert.match(audit(duplicate).errors.join("\n"), /duplicate .* model/);
    const extra = fixture();
    extra[field].push({ ...extra[field][0], id: "unreleased--alt-01" });
    assert.match(
      audit(extra).errors.join("\n"),
      /extra .* model targets no released form/,
    );
  }
});
test("missing, extra and duplicated forms cannot change the manifested four-per-lesson coverage", () => {
  const missing = fixture();
  missing.bank.forms.pop();
  assert.match(
    audit(missing).errors.join("\n"),
    /24 manifested forms|missing or extra manifested families/,
  );
  const extra = fixture();
  extra.bank.forms.push(extra.bank.forms[0]);
  assert.match(audit(extra).errors.join("\n"), /24 manifested forms|duplicate/);
  const duplicate = fixture();
  duplicate.bank.forms[1] = structuredClone(duplicate.bank.forms[0]);
  assert.match(
    audit(duplicate).errors.join("\n"),
    /duplicate or mismatched manifested family/,
  );
});
test("reserved parents, reserved forms and replacement families are rejected", () => {
  const reserved = fixture(),
    parent = reserved.stage.lessons[0].questions.find(
      (question) => question.exam,
    );
  Object.assign(reserved.bank.forms[0], {
    family_id: parent.id,
    id: parent.id + "--alt-01",
    kind: parent.kind,
    concept: parent.concept,
    difficulty: parent.difficulty,
  });
  assert.match(
    audit(reserved).errors.join("\n"),
    /reserved parents are forbidden/,
  );
  const flag = fixture();
  flag.bank.forms[0].exam = true;
  assert.match(audit(flag).errors.join("\n"), /exclude reserved/);
  const mismatch = fixture(),
    replacement = mismatch.stage.lessons[0].questions.find(
      (question) =>
        !question.exam &&
        question.kind !== "proof" &&
        !mismatch.release.families.includes(question.id),
    );
  Object.assign(mismatch.bank.forms[0], {
    family_id: replacement.id,
    id: replacement.id + "--alt-01",
    kind: replacement.kind,
    concept: replacement.concept,
    difficulty: replacement.difficulty,
  });
  assert.match(
    audit(mismatch).errors.join("\n"),
    /mismatched manifested family|missing or extra manifested families/,
  );
});
test("private helper fields, missing rationales, wrong envelope and manifest counts fail", () => {
  const stageIdentity = fixture();
  stageIdentity.stage.stage_index = 2;
  assert.match(
    audit(stageIdentity).errors.join("\n"),
    /stage and form release identity differ/,
  );
  const helper = fixture();
  helper.bank.forms[0].verification_secret = "private";
  assert.match(
    audit(helper).errors.join("\n"),
    /unsupported or missing private form fields/,
  );
  const rationale = fixture();
  rationale.choiceModels[0].rationale = "";
  assert.match(
    audit(rationale).errors.join("\n"),
    /choice answer or rationale/,
  );
  const envelope = fixture();
  envelope.bank.roadmap_slug = "calculus";
  assert.match(audit(envelope).errors.join("\n"), /invalid form envelope/);
  const counts = fixture();
  counts.release.numeric_count = 17;
  assert.match(
    audit(counts).errors.join("\n"),
    /exact numeric\/choice release counts/,
  );
  const families = fixture();
  families.release.families.pop();
  assert.match(
    audit(families).errors.join("\n"),
    /family manifest|manifested families/,
  );
});

function repositoryFixture() {
  const base = join(root, "tools", ".test-tmp");
  mkdirSync(base, { recursive: true });
  const temp = mkdtempSync(join(base, "stage-forms-"));
  const write = (path, value) => {
    const target = join(temp, path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, JSON.stringify(value));
  };
  write("tools/fixtures/released_stage_forms.json", sourceManifest);
  for (const subject of REVIEWED_SUBJECTS) {
    const bankPath =
      "backend/app/roadmaps/variants/stages/" + subject + "-stage-2.json";
    write(bankPath, load(bankPath));
    const modelPath = "tools/stages/" + subject + "-stage-2-forms.mjs";
    const model = join(temp, modelPath);
    mkdirSync(dirname(model), { recursive: true });
    copyFileSync(join(root, modelPath), model);
  }
  return {
    temp,
    write,
    cleanup: () => {
      assert.ok(resolve(temp).startsWith(resolve(base) + sep));
      rmSync(temp, { recursive: true, force: true });
    },
  };
}
async function auditRepository(
  temp,
  stages = new Map(
    REVIEWED_SUBJECTS.map((subject) => [
      subject + ":1",
      load("backend/app/roadmaps/stages/" + subject + "-stage-2.json"),
    ]),
  ),
) {
  const errors = [];
  const counts = await auditStageFormReleases({
    root: temp,
    stages,
    knownQuestions: new Map(),
    assert: (condition, message) => {
      if (!condition) errors.push(message);
    },
  });
  return { errors, counts };
}
test("file discovery permits every explicitly reviewed release and detects unmanifested extra files", async () => {
  const fixture = repositoryFixture();
  try {
    assert.deepEqual(await auditRepository(fixture.temp), {
      errors: [],
      counts: EXPECTED_COUNTS,
    });
    fixture.write(
      "backend/app/roadmaps/variants/stages/unreviewed-subject-stage-2.json",
      sourceBank,
    );
    assert.match(
      (await auditRepository(fixture.temp)).errors.join("\n"),
      /files and the explicit independently audited manifest differ/,
    );
  } finally {
    fixture.cleanup();
  }
});
test("missing model files, unregistered stages and widened release manifests fail closed", async () => {
  const fixture = repositoryFixture();
  try {
    assert.match(
      (await auditRepository(fixture.temp, new Map())).errors.join("\n"),
      /explicitly released original stage/,
    );
    const model = join(
      fixture.temp,
      "tools/stages/discrete-math-stage-2-forms.mjs",
    );
    rmSync(model);
    assert.match(
      (await auditRepository(fixture.temp)).errors.join("\n"),
      /audited later forms unavailable/,
    );
    fixture.write("tools/fixtures/released_stage_forms.json", {
      version: 1,
      releases: [
        ...sourceManifest.releases,
        { ...sourceManifest.releases[0], roadmap_slug: "unreviewed-subject" },
      ],
    });
    assert.match(
      (await auditRepository(fixture.temp)).errors.join("\n"),
      /Only explicitly audited later-stage form releases are authorized/,
    );
  } finally {
    fixture.cleanup();
  }
});

test("all literal reviewed identities are required; omission, duplication and additional releases fail", async () => {
  for (const mutate of [
    (data) => data.releases.pop(),
    (data) => (data.releases[1] = structuredClone(data.releases[0])),
    (data) =>
      data.releases.push({
        ...data.releases[1],
        roadmap_slug: "unreviewed-subject",
      }),
  ]) {
    const fixture = repositoryFixture();
    try {
      const manifest = structuredClone(sourceManifest);
      mutate(manifest);
      fixture.write("tools/fixtures/released_stage_forms.json", manifest);
      assert.match(
        (await auditRepository(fixture.temp)).errors.join("\n"),
        /Only explicitly audited/,
      );
    } finally {
      fixture.cleanup();
    }
  }
});

test("manifest edits cannot authorize changed counts, families or source paths", async () => {
  for (const mutate of [
    (entry) => {
      entry.numeric_count = 15;
      entry.choice_count = 9;
    },
    (entry) => {
      entry.families[0] = "different-family";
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
      entry.roadmap_slug = "../discrete-math";
    },
  ]) {
    const fixture = repositoryFixture();
    try {
      const manifest = structuredClone(sourceManifest);
      mutate(
        manifest.releases.find(
          (entry) => entry.roadmap_slug === "discrete-math",
        ),
      );
      fixture.write("tools/fixtures/released_stage_forms.json", manifest);
      assert.match(
        (await auditRepository(fixture.temp)).errors.join("\n"),
        /Only explicitly audited|Invalid later-stage form release entry/,
      );
    } finally {
      fixture.cleanup();
    }
  }
});

test("even a complete unreviewed source and model cannot widen the explicit loader policy", async () => {
  const fixture = repositoryFixture();
  try {
    const unauthorized = {
      ...sourceManifest.releases[1],
      roadmap_slug: "unreviewed-subject",
    };
    fixture.write("tools/fixtures/released_stage_forms.json", {
      version: 1,
      releases: [...sourceManifest.releases, unauthorized],
    });
    fixture.write(
      "backend/app/roadmaps/variants/stages/unreviewed-subject-stage-2.json",
      { ...sourceBank, roadmap_slug: "unreviewed-subject" },
    );
    copyFileSync(
      join(root, "tools/stages/discrete-math-stage-2-forms.mjs"),
      join(fixture.temp, "tools/stages/unreviewed-subject-stage-2-forms.mjs"),
    );
    const stages = new Map(
      REVIEWED_SUBJECTS.map((subject) => [
        subject + ":1",
        load("backend/app/roadmaps/stages/" + subject + "-stage-2.json"),
      ]),
    );
    stages.set("unreviewed-subject:1", {
      ...sourceStage,
      roadmap_slug: "unreviewed-subject",
    });
    const result = await auditRepository(fixture.temp, stages);
    assert.match(result.errors.join("\n"), /Only explicitly audited/);
    assert.deepEqual(result.counts, EXPECTED_COUNTS);
  } finally {
    fixture.cleanup();
  }
});

test("proof parents and reordered or scaled membership matrices cannot enter these practice families", () => {
  const input = fixture();
  const parent = input.stage.lessons[0].questions.find(
    (question) => question.kind === "proof",
  );
  Object.assign(input.bank.forms[0], {
    family_id: parent.id,
    id: parent.id + "--alt-01",
  });
  assert.match(audit(input).errors.join("\n"), /parent must be a non-proof/);
  const changed = fixture();
  const special = changed.bank.forms.find(
    (form) => form.family_id === "set-operations-and-identities-06",
  );
  special.answer.reverse();
  assert.match(
    audit(changed).errors.join("\n"),
    /independent numerical expected result/,
  );
  const scaled = fixture();
  const direction = scaled.bank.forms.find(
    (form) => form.family_id === "set-operations-and-identities-06",
  );
  direction.answer = direction.answer.map((row) =>
    row.map((value) => 2 * value),
  );
  assert.match(
    audit(scaled).errors.join("\n"),
    /independent numerical expected result/,
  );
});
