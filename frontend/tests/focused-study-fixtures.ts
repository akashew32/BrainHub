import type { AssessmentResult, AssessmentSession, StudyFocus, StudyPlan } from "@/lib/curriculum";
import type { CurriculumIndex } from "@/lib/bookmarks";
import { learningRoadmaps } from "@/lib/roadmaps";
import { canonicalStudyTopics, STUDY_TOPICS } from "@/lib/study-focus";

export const SUBJECT = "calculus";
export const TOPICS = STUDY_TOPICS.filter((topic) => topic.roadmapSlug === SUBJECT && topic.stageIndex < 3);
export const A = TOPICS[0],
  B = TOPICS[6],
  C = TOPICS[12];
export const ID = "11111111-1111-4111-8111-111111111111";
export const SECOND_ID = "22222222-2222-4222-8222-222222222222";
export const preferences = {
  goal_minutes: 20,
  session_minutes: 5,
  preferred_roadmap_slug: null,
  revision: 0,
  updated_at: null,
};
export function authoredIndex(): CurriculumIndex {
  return {
    version: 1,
    pass_score: 75,
    roadmaps: learningRoadmaps.flatMap((roadmap) =>
      roadmap.stages.slice(0, 3).map((_, stage_index) => ({
        slug: roadmap.slug,
        stage_index,
        lessons: STUDY_TOPICS.filter(
          (topic) => topic.roadmapSlug === roadmap.slug && topic.stageIndex === stage_index,
        ).map((topic) => ({ topic_slug: topic.topicSlug, title: topic.topicTitle, question_count: 10 })),
      })),
    ),
  };
}
export function focus(topics: readonly string[] = [A.topicSlug], subject = SUBJECT): StudyFocus {
  return {
    version: 1,
    roadmap_slug: subject,
    topics: canonicalStudyTopics(subject, topics).map((slug) => {
      const topic = STUDY_TOPICS.find((item) => item.roadmapSlug === subject && item.topicSlug === slug)!;
      return { topic_slug: slug, title: topic.topicTitle, stage_index: topic.stageIndex };
    }),
  };
}
export function preview(topics: readonly string[] = [], subject = SUBJECT, budget = 5): StudyPlan {
  const selected = topics.length ? focus(topics, subject) : null;
  return {
    generated_at: "2026-12-15T12:00:00Z",
    preferences,
    daily_goal: {
      date: "2026-12-15",
      timezone: "UTC",
      goal_seconds: 1200,
      recorded_seconds: 0,
      recorded_sessions: 0,
      unknown_duration_sessions: 0,
      partial_duration_sessions: 0,
      goal_met: false,
    },
    focus: selected,
    empty_reason: null,
    recommendation: {
      roadmap_slug: subject,
      budget_minutes: budget,
      estimated_seconds: 270,
      question_count: 3,
      reason_counts: { due: 1, weak: 1, next: 1 },
      reason: "Within the chosen topics, due recall precedes new practice.",
      focus: selected,
    },
    subjects: (topics.length ? [subject] : learningRoadmaps.map((roadmap) => roadmap.slug)).map((slug) => ({
      slug,
      due: 1,
      weak: 1,
      unseen: 8,
    })),
  };
}
export function session(
  topics: readonly string[] = [A.topicSlug],
  subject = SUBJECT,
  budget = 5,
  id = ID,
): AssessmentSession {
  const selected = topics.length ? focus(topics, subject) : null;
  return {
    id,
    mode: "study",
    roadmap_slug: subject,
    topic_slug: null,
    scope: "roadmap",
    stage_index: null,
    expires_at: "2099-01-01T00:00:00Z",
    server_now: "2026-12-15T12:00:00Z",
    expires_in_seconds: 7200,
    state: "active",
    pass_score: 75,
    hint_usage: {},
    study_plan: {
      version: 1,
      budget_minutes: budget,
      preferences_revision: 0,
      estimated_seconds: 270,
      question_count: 3,
      reason_counts: { due: 1, weak: 1, next: 1 },
      notice: "Short study does not establish full lesson mastery.",
      focus: selected,
    },
    draft: { answers: [], revision: 0, time_spent_seconds: 0 },
    questions: Array.from({ length: 3 }, (_, index) => ({
      id: `focus-question-${index}`,
      kind: "number",
      prompt: `Compute the number ${index + 1}.`,
      hints: [],
      hint_count: 2,
      concept: "Basic arithmetic",
      difficulty: "foundation",
      topic_slug: selected?.topics[index % selected.topics.length].topic_slug ?? A.topicSlug,
      lesson_title: selected?.topics[index % selected.topics.length].title ?? "Legacy lesson",
      selection_reason: {
        code: (["due", "weak", "next"] as const)[index],
        text: "Selected from the frozen requested focus.",
        estimated_seconds: 90,
      },
    })),
  };
}
export function result(value: AssessmentSession): AssessmentResult {
  return {
    session_id: value.id,
    mode: "study",
    score: 100,
    passed: true,
    correct: 3,
    total: 3,
    progress: null,
    assistance: "independent",
    independent_score: 100,
    independent_passed: true,
    study_summary: {
      version: 1,
      notice: "Short practice does not complete lessons.",
      correct: 3,
      total: 3,
      reason_counts: { due: 1, weak: 1, next: 1 },
      focus: value.study_plan?.focus,
    },
    feedback: value.questions.map((q) => ({
      question_id: q.id,
      prompt: q.prompt,
      concept: q.concept,
      correct: true,
      submitted_answer: "1",
      expected_answer: 1,
      solution: "Use the stated value.",
      topic_slug: q.topic_slug,
      hints_used: 0,
      assistance: "independent",
    })),
  };
}
export const response = (value: unknown, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => value,
});
