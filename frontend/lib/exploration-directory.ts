import { publicExplorations } from "@/lib/roadmap-explorations";
import { buildRoadmapSearchIndex, type TopicSearchItem } from "@/lib/roadmap-search";
import { learningRoadmaps } from "@/lib/roadmaps";

export const EXPLORATION_DIRECTORY_URL = "/roadmaps/explore";
export const EXPLORATION_QUERY_LIMIT = 160;
export type ExplorationFilters = { q: string; subject: string };
export type ExplorationQuery = ExplorationFilters & { notices: string[] };
export type ExplorationDirectoryEntry = {
  key: string;
  href: string;
  baseHref: string;
  label: string;
  roadmapSlug: string;
  roadmapTitle: string;
  roadmapHref: string;
  topics: TopicSearchItem[];
};
const canonicalTopics = new Map(buildRoadmapSearchIndex().map((topic) => [topic.key, topic]));
const normalize = (value: string) =>
  value
    .normalize("NFKD")
    .replace(/\p{Mark}+/gu, "")
    .toLocaleLowerCase("en-US")
    .replace(/[^\p{Letter}\p{Number}]+/gu, " ")
    .trim();

/** All titles, links and stage contexts are public roadmap metadata, never release claims. */
export function explorationDirectory(): ExplorationDirectoryEntry[] {
  return publicExplorations().map((item) => {
    const roadmap = learningRoadmaps.find((candidate) => candidate.slug === item.roadmapSlug);
    if (!roadmap) throw new Error("An exploration connection has an unknown curriculum.");
    const topics = item.topicSlugs.map((slug) => {
      const topic = canonicalTopics.get(`${roadmap.slug}:${slug}`);
      if (!topic) throw new Error("An exploration connection has an unknown canonical topic.");
      return { ...topic };
    });
    return {
      key: `${roadmap.slug}:${item.baseHref}`,
      href: item.href,
      baseHref: item.baseHref,
      label: item.label,
      roadmapSlug: roadmap.slug,
      roadmapTitle: roadmap.title,
      roadmapHref: `/roadmaps/${roadmap.slug}`,
      topics,
    };
  });
}
const connectedSubjects = new Set(publicExplorations().map((item) => item.roadmapSlug));
export const explorationSubjects = learningRoadmaps
  .filter((roadmap) => connectedSubjects.has(roadmap.slug))
  .map(({ slug, title }) => ({ slug, title }));

/** Repeated, non-string and malformed query values are ignored, never first-value selected. */
export function parseExplorationFilters(source: unknown): ExplorationQuery {
  const values =
    source !== null && typeof source === "object" && !Array.isArray(source)
      ? (source as Record<string, unknown>)
      : {};
  const notices: string[] = [];
  const scalar = (key: "q" | "subject") => {
    if (!Object.hasOwn(values, key) || values[key] === undefined) return "";
    if (typeof values[key] !== "string") {
      notices.push(`The ${key === "q" ? "keyword" : "subject"} filter was ignored: use one text value.`);
      return "";
    }
    return values[key];
  };
  let q = scalar("q");
  const subjectValue = scalar("subject");
  if (q.length > EXPLORATION_QUERY_LIMIT || /[\p{Cc}\p{Cs}]/u.test(q)) {
    notices.push(
      `The keyword filter was ignored: use at most ${EXPLORATION_QUERY_LIMIT} characters without control characters.`,
    );
    q = "";
  }
  q = q.replace(/\s+/gu, " ").trim();
  if (q && !normalize(q)) {
    notices.push("The keyword filter was ignored: include a word or number from a lab or connected topic.");
    q = "";
  }
  const subject =
    subjectValue === "all" || explorationSubjects.some((item) => item.slug === subjectValue)
      ? subjectValue
      : "all";
  if (subjectValue && subject === "all" && subjectValue !== "all")
    notices.push("The unknown subject filter was ignored. All subjects are shown.");
  return { q, subject: subject || "all", notices };
}
export function explorationFilterHref(filters: ExplorationFilters) {
  const values = parseExplorationFilters(filters),
    params = new URLSearchParams();
  if (values.q) params.set("q", values.q);
  if (values.subject !== "all") params.set("subject", values.subject);
  return `${EXPLORATION_DIRECTORY_URL}${params.size ? `?${params}` : ""}`;
}
export function filterExplorations(
  entries: readonly ExplorationDirectoryEntry[],
  filters: ExplorationFilters,
) {
  const tokens = normalize(filters.q).split(" ").filter(Boolean);
  return entries.filter((item) => {
    if (filters.subject !== "all" && item.roadmapSlug !== filters.subject) return false;
    if (!tokens.length) return true;
    const text = normalize(
      [
        item.label,
        item.roadmapTitle,
        item.roadmapSlug,
        ...item.topics.flatMap((topic) => [topic.topicTitle, topic.topicSlug, topic.stageTitle]),
      ].join(" "),
    );
    return tokens.every((token) => text.includes(token));
  });
}
