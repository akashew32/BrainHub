import { TOPICS } from "./focused-study-fixtures";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "@/lib/api";
import { publicSession } from "@/components/roadmaps/assessment-panel";
import { validAssessmentResult } from "@/lib/assessment-recovery";
import {
  canonicalStudyTopics,
  focusAvailabilityError,
  isStudySubject,
  parseStudyLocation,
  readStudyChoice,
  studyFocusCovers,
  studyHref,
  studyOptionsError,
  studyTopicKey,
  validStudyFocus,
  validStudyPreview,
} from "@/lib/study-focus";
import { A, B, C, SUBJECT, focus, preview, response, result, session } from "./focused-study-fixtures";

afterEach(() => vi.unstubAllGlobals());
describe("bounded study locations and immutable choice identity", () => {
  it("parses awaited search-param records and repeated URL values into canonical order", () => {
    const object = parseStudyLocation({
      subject: SUBJECT,
      topic: [C.topicSlug, A.topicSlug, B.topicSlug],
      minutes: "7",
    });
    const url = parseStudyLocation(
      new URLSearchParams(
        `subject=${SUBJECT}&topic=${B.topicSlug}&topic=${C.topicSlug}&topic=${A.topicSlug}&minutes=7`,
      ),
    );
    expect(object).toEqual(url);
    expect(url.error).toBeNull();
    expect(url.options.topics).toEqual([A.topicSlug, B.topicSlug, C.topicSlug]);
    expect(studyHref(SUBJECT, [B.topicSlug, A.topicSlug], 7)).toBe(
      `/roadmaps/study?subject=${SUBJECT}&topic=${A.topicSlug}&topic=${B.topicSlug}&minutes=7`,
    );
    expect(studyTopicKey([A.topicSlug, B.topicSlug])).toBe(studyTopicKey([B.topicSlug, A.topicSlug]));
  });
  it.each(["constructor", "__proto__", "toString", "hasOwnProperty", "unknown"])(
    "rejects prototype or unknown subject %s locally",
    (subject) => {
      expect(isStudySubject(subject)).toBe(false);
      expect(parseStudyLocation({ subject }).error).toBeTruthy();
      expect(() => studyHref(subject)).toThrow();
      expect(
        readStudyChoice(
          JSON.stringify({ version: 1, id: "legacy-id", roadmapSlug: subject, budgetMinutes: 5 }),
        ),
      ).toBeNull();
      expect(validStudyFocus({ ...focus(), roadmap_slug: subject })).toBe(false);
    },
  );
  it.each([
    "subject=calculus&subject=calculus",
    "subject=calculus&minutes=5&minutes=10",
    "subject=",
    "minutes=",
    "minutes=05",
    "minutes=4",
    "minutes=61",
    "subject=calculus&stage=1",
    "topic=x",
    "subject=calculus&topic=",
    "subject=calculus&topic=bad_slug",
    "subject=calculus&topic=unknown-topic",
    `subject=calculus&topic=${A.topicSlug}&topic=${A.topicSlug}`,
  ])("does not silently broaden invalid query %s", (query) =>
    expect(parseStudyLocation(new URLSearchParams(query)).error).toBeTruthy(),
  );
  it("keeps known outlines distinct from unknown publication and enforces an inclusive six-topic bound", () => {
    const options = { subject: SUBJECT, budget: "5", topics: [A.topicSlug] };
    expect(focusAvailabilityError(options, null)).toMatch(/unconfirmed/);
    expect(focusAvailabilityError(options, new Set())).toMatch(/outline/);
    expect(focusAvailabilityError(options, new Set([A.key]))).toBeNull();
    const six = canonicalStudyTopics(
      SUBJECT,
      TOPICS.slice(0, 6).map((topic) => topic.topicSlug),
    );
    expect(studyOptionsError({ ...options, topics: six })).toBeNull();
    expect(
      studyOptionsError({ ...options, topics: Array.from({ length: 7 }, (_, i) => `topic-${i}`) }),
    ).toMatch(/six/);
  });
  it("reads legacy v1 choice without focus and preserves structurally valid retired-topic recovery", () => {
    const old = { version: 1, id: "old-choice", roadmapSlug: SUBJECT, budgetMinutes: 5 };
    expect(readStudyChoice(JSON.stringify(old))).toEqual(old);
    expect(readStudyChoice(JSON.stringify({ ...old, topics: ["retired-topic"] }))).toMatchObject({
      topics: ["retired-topic"],
    });
    for (const topics of [[], [A.topicSlug, A.topicSlug], [true], null])
      expect(readStudyChoice(JSON.stringify({ ...old, topics }))).toBeNull();
  });
});
describe("strict frozen focus and response validation", () => {
  it("validates frozen metadata without requiring current topic publication", () => {
    const old = focus();
    old.topics[0].topic_slug = "retired-topic";
    expect(validStudyFocus(old, SUBJECT)).toBe(true);
    expect(studyFocusCovers(old, ["retired-topic"], SUBJECT)).toBe(true);
    expect(studyFocusCovers(old, ["other-topic"], SUBJECT)).toBe(false);
    expect(validStudyFocus(old, "probability")).toBe(false);
    expect(validStudyFocus({ ...old, roadmap_slug: [SUBJECT] })).toBe(false);
  });
  it("keeps identical frozen topic names bound to their own subject", () => {
    const left = focus();
    left.topics[0].topic_slug = "shared-topic";
    const right = { ...left, roadmap_slug: "probability" };
    expect(validStudyFocus(left, SUBJECT)).toBe(true);
    expect(validStudyFocus(right, "probability")).toBe(true);
    expect(validStudyFocus(left, "probability")).toBe(false);
    expect(validStudyFocus(right, SUBJECT)).toBe(false);
    const assigned = session();
    assigned.study_plan!.focus = left;
    assigned.questions.forEach((question) => {
      question.topic_slug = "shared-topic";
    });
    expect(publicSession(assigned)).toBe(true);
    assigned.study_plan!.focus = right;
    expect(publicSession(assigned)).toBe(false);
  });
  it.each(["constructor", "__proto__", "toString"])(
    "rejects prototype subject %s even for legacy null focus",
    (subject) => {
      expect(publicSession(session([], subject))).toBe(false);
      const missing = session([], subject);
      delete missing.study_plan!.focus;
      expect(publicSession(missing)).toBe(false);
    },
  );
  it("rejects duplicate/private/coerced/control/surrogate fields and accepts a valid Unicode pair", () => {
    const mutations = [
      (v: ReturnType<typeof focus>) => {
        v.topics.push({ ...v.topics[0] });
      },
      (v: ReturnType<typeof focus>) => {
        Object.assign(v, { private_answer: 42 });
      },
      (v: ReturnType<typeof focus>) => {
        Object.assign(v.topics[0], { stage_index: true });
      },
      (v: ReturnType<typeof focus>) => {
        Object.assign(v.topics[0], { title: ["a"] });
      },
      (v: ReturnType<typeof focus>) => {
        v.topics[0].title = "a\nb";
      },
      (v: ReturnType<typeof focus>) => {
        v.topics[0].title = "bad\ud800";
      },
      (v: ReturnType<typeof focus>) => {
        v.topics[0].title = "bad\udc00";
      },
    ];
    for (const mutate of mutations) {
      const value = focus();
      mutate(value);
      expect(validStudyFocus(value)).toBe(false);
    }
    const valid = focus();
    valid.topics[0].title = "Unicode \ud834\udd1e";
    expect(validStudyFocus(valid)).toBe(true);
  });
  it("binds subjects, assigned topics, results and metadata without enum coercions", () => {
    const value = session();
    expect(publicSession(value)).toBe(true);
    for (const mutate of [
      (v: ReturnType<typeof session>) => {
        v.questions[0].topic_slug = B.topicSlug;
      },
      (v: ReturnType<typeof session>) => {
        Object.assign(v, { state: ["active"] });
      },
      (v: ReturnType<typeof session>) => {
        Object.assign(v.questions[0], { kind: ["number"] });
      },
      (v: ReturnType<typeof session>) => {
        Object.assign(v.questions[0].selection_reason!, { code: ["due"] });
      },
      (v: ReturnType<typeof session>) => {
        v.study_plan!.focus!.roadmap_slug = "probability";
      },
    ]) {
      const changed = session();
      mutate(changed);
      expect(publicSession(changed)).toBe(false);
    }
    const graded = result(value);
    expect(validAssessmentResult(graded, value.id, "study")).toBe(true);
    Object.assign(graded, { assistance: ["independent"] });
    expect(validAssessmentResult(graded, value.id, "study")).toBe(false);
    const complete = session();
    complete.result = structuredClone(result(complete));
    complete.result.study_summary!.focus!.roadmap_slug = "probability";
    expect(publicSession(complete)).toBe(false);
  });
  it("retains legacy missing/null focus while rejecting a broader focused preview", () => {
    const legacy = session([]);
    delete legacy.study_plan!.focus;
    expect(publicSession(legacy)).toBe(true);
    legacy.study_plan!.focus = null;
    expect(publicSession(legacy)).toBe(true);
    const options = { subject: SUBJECT, budget: "5", topics: [A.topicSlug] };
    expect(validStudyPreview(preview([A.topicSlug]), options)).toBe(true);
    expect(validStudyPreview(preview([]), options)).toBe(false);
    const changed = preview([A.topicSlug]);
    changed.recommendation!.focus = {
      ...focus(),
      topics: [{ ...focus().topics[0], title: "Wrong metadata" }],
    };
    expect(validStudyPreview(changed, options)).toBe(false);
  });
  it("sends repeated topic query values and exact study_topics JSON without writes during preview", async () => {
    const fetcher = vi.fn<
      (input: string | URL | Request, init?: RequestInit) => Promise<ReturnType<typeof response>>
    >(async () => response(preview([A.topicSlug, B.topicSlug])));
    vi.stubGlobal("fetch", fetcher);
    await api.studyPlan({ roadmap_slug: SUBJECT, budget_minutes: 5, topics: [B.topicSlug, A.topicSlug] });
    const query = new URL(String(fetcher.mock.calls[0][0])).searchParams;
    expect(query.getAll("topic")).toEqual([B.topicSlug, A.topicSlug]);
    expect(query.has("topics")).toBe(false);
    expect(fetcher.mock.calls[0][1]?.method).toBeUndefined();
    fetcher.mockImplementation(async () => response(session([A.topicSlug])));
    await api.startAssessment(SUBJECT, { mode: "study", study_topics: [A.topicSlug], budget_minutes: 5 });
    expect(JSON.parse(String(fetcher.mock.calls[1][1]?.body))).toEqual({
      mode: "study",
      study_topics: [A.topicSlug],
      budget_minutes: 5,
    });
  });
  it("rejects empty focus and mismatched responses before any choice can be created", async () => {
    const fetcher = vi.fn<
      (input: string | URL | Request, init?: RequestInit) => Promise<ReturnType<typeof response>>
    >(async () => response(preview([])));
    vi.stubGlobal("fetch", fetcher);
    await expect(api.studyPlan({ roadmap_slug: SUBJECT, topics: [] })).rejects.toMatchObject({ status: 422 });
    expect(fetcher).not.toHaveBeenCalled();
    await expect(api.studyPlan({ roadmap_slug: SUBJECT, topics: [A.topicSlug] })).rejects.toMatchObject({
      status: 502,
    });
  });
});
