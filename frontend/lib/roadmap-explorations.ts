import {
  RELATIONS_LAB_TOPICS,
  DISTRIBUTIONS_LAB_TOPICS,
  LIMIT_TOPIC_MODES,
  ROW_REDUCTION_TOPICS,
  DERIVATIVE_TOPIC_MODES,
  CONSTRAINED_COUNTING_TOPIC_MODES,
  SEQUENCE_LAB_TOPICS,
  SUBSPACE_LAB_TOPICS,
} from "@/lib/roadmap-exploration-connections";
import { LAB_LESSONS, LAB_MODES, type LabMode } from "@/lib/linear-algebra-lab-types";
import { COUNTING_LESSONS, COUNTING_MODES, type CountingMode } from "@/lib/counting-lab-types";
import { FUNCTION_LESSONS, FUNCTION_MODES, type FunctionMode } from "@/lib/function-lab-types";
import { LOGIC_LESSONS, type LogicMode } from "@/lib/logic-lab-types";

export const LINEAR_ALGEBRA_LAB_URL = "/roadmaps/explore/linear-algebra";
export const LINEAR_SYSTEMS_LAB_URL = "/roadmaps/explore/linear-algebra/systems";
export const SUBSPACE_LAB_URL = "/roadmaps/explore/linear-algebra/subspaces";
export const COUNTING_LAB_URL = "/roadmaps/explore/probability";
export const DISTRIBUTIONS_LAB_URL = "/roadmaps/explore/probability/distributions";
export const CONDITIONING_LAB_URL = "/roadmaps/explore/probability/conditioning";
export const FUNCTION_LAB_URL = "/roadmaps/explore/calculus";
export const LIMITS_LAB_URL = "/roadmaps/explore/calculus/limits";
export const DERIVATIVE_LAB_URL = "/roadmaps/explore/calculus/derivatives";
export const ANALYSIS_LAB_URL = "/roadmaps/explore/real-analysis";
export const SEQUENCE_LAB_URL = "/roadmaps/explore/real-analysis/sequences";
export const RELATIONS_LAB_URL = "/roadmaps/explore/discrete-math";
export const CONSTRAINED_COUNTING_LAB_URL = "/roadmaps/explore/discrete-math/counting";
export const LOGIC_LAB_URL = "/roadmaps/explore/logic";

const EXPLORATIONS: Array<{ slug: string; href: string; label: string; topics: string[]; subject?: string }> =
  [
    {
      slug: "linear-algebra",
      href: LINEAR_ALGEBRA_LAB_URL,
      label: "Explore vectors and transformations",
      topics: Object.values(LAB_LESSONS).map((lesson) => lesson.topic),
    },
    {
      slug: "linear-algebra",
      href: LINEAR_SYSTEMS_LAB_URL,
      label: "Explore row reduction and solution families",
      topics: [...ROW_REDUCTION_TOPICS],
    },
    {
      slug: "linear-algebra",
      href: SUBSPACE_LAB_URL,
      label: "Explore subspaces, bases and direct sums",
      topics: [...SUBSPACE_LAB_TOPICS],
    },
    {
      slug: "probability",
      href: COUNTING_LAB_URL,
      label: "Explore counting constructions",
      topics: Object.values(COUNTING_LESSONS).map((lesson) => lesson.topic),
    },
    {
      slug: "calculus",
      href: FUNCTION_LAB_URL,
      label: "Explore functions and sequences",
      topics: Object.values(FUNCTION_LESSONS).map((lesson) => lesson.topic),
    },
    {
      slug: "probability",
      href: CONDITIONING_LAB_URL,
      label: "Explore conditioning and independence",
      topics: [
        "conditional-probability",
        "bayes-theorem-and-odds",
        "independence-and-conditional-independence",
      ],
    },
    {
      slug: "calculus",
      href: LIMITS_LAB_URL,
      label: "Explore limits and continuity",
      topics: LIMIT_TOPIC_MODES.map((item) => item.topic),
    },
    {
      slug: "probability",
      href: DISTRIBUTIONS_LAB_URL,
      label: "Explore discrete distributions and moments",
      topics: [...DISTRIBUTIONS_LAB_TOPICS],
    },
    {
      slug: "calculus",
      href: DERIVATIVE_LAB_URL,
      label: "Explore derivatives and local polynomial models",
      topics: DERIVATIVE_TOPIC_MODES.map((item) => item.topic),
    },
    ...(["real-analysis", "discrete-math"] as const).map((subject) => ({
      slug: subject,
      subject,
      href: LOGIC_LAB_URL,
      label: "Explore logic, counterexamples and proofs",
      topics: LOGIC_LESSONS.filter((lesson) => lesson.roadmap === subject).map((lesson) => lesson.topic),
    })),
    {
      slug: "discrete-math",
      href: RELATIONS_LAB_URL,
      label: "Explore relations, closures and finite maps",
      topics: [...RELATIONS_LAB_TOPICS],
    },
    {
      slug: "real-analysis",
      href: ANALYSIS_LAB_URL,
      label: "Explore completeness, density and bounds",
      topics: [
        "completeness-axiom",
        "archimedean-property",
        "density-of-rationals-and-irrationals",
        "nested-intervals",
      ],
    },
    {
      slug: "real-analysis",
      href: SEQUENCE_LAB_URL,
      label: "Explore sequence tails, branches and series",
      topics: [...SEQUENCE_LAB_TOPICS],
    },
    {
      slug: "discrete-math",
      href: CONSTRAINED_COUNTING_LAB_URL,
      label: "Explore constrained allocations and counting witnesses",
      topics: CONSTRAINED_COUNTING_TOPIC_MODES.map((entry) => entry.topic),
    },
  ];

export type PublicExploration = {
  roadmapSlug: string;
  baseHref: string;
  href: string;
  label: string;
  topicSlugs: string[];
};
/** A defensive metadata-only view: changing a caller's copy cannot alter lesson discovery. */
export function publicExplorations(): PublicExploration[] {
  return EXPLORATIONS.map((item) => ({
    roadmapSlug: item.slug,
    baseHref: item.href,
    href: item.subject ? `${item.href}?subject=${item.subject}` : item.href,
    label: item.label,
    topicSlugs: [...item.topics],
  }));
}

export function experimentForTopic(topic: unknown): LabMode {
  return LAB_MODES.find((mode) => LAB_LESSONS[mode].topic === topic) ?? "combinations";
}

export function explorationForLesson(roadmapSlug: string, topicSlug: string): string | null {
  const exploration = EXPLORATIONS.find(
    (item) => item.slug === roadmapSlug && item.topics.includes(topicSlug),
  );
  return exploration
    ? `${exploration.href}?${exploration.subject ? `subject=${exploration.subject}&` : ""}lesson=${encodeURIComponent(topicSlug)}`
    : null;
}

export function countingExperimentForTopic(topic: unknown): CountingMode {
  return COUNTING_MODES.find((mode) => COUNTING_LESSONS[mode].topic === topic) ?? "rules";
}

export function functionExperimentForTopic(topic: unknown): FunctionMode {
  return FUNCTION_MODES.find((mode) => FUNCTION_LESSONS[mode].topic === topic) ?? "composition";
}

export function logicExperimentForTopic(topic: unknown, subject?: unknown): LogicMode {
  if (subject !== undefined && subject !== "real-analysis" && subject !== "discrete-math") return "truth";
  return (
    LOGIC_LESSONS.find(
      (lesson) => lesson.topic === topic && (subject === undefined || lesson.roadmap === subject),
    )?.mode ?? "truth"
  );
}

export function explorationsForRoadmap(roadmapSlug: string): Array<{ href: string; label: string }> {
  return EXPLORATIONS.filter((item) => item.slug === roadmapSlug).map((exploration) => ({
    href: exploration.subject ? `${exploration.href}?subject=${exploration.subject}` : exploration.href,
    label: exploration.label,
  }));
}

export function explorationForRoadmap(roadmapSlug: string): { href: string; label: string } | null {
  return explorationsForRoadmap(roadmapSlug)[0] ?? null;
}
