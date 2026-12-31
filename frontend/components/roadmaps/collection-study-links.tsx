import Link from "next/link";
import { STUDY_TOPICS, studyHref } from "@/lib/study-focus";

export function CollectionStudyLinks({
  topics,
  authoredKeys,
}: {
  topics: readonly string[];
  authoredKeys: Set<string> | null;
}) {
  if (authoredKeys === null)
    return (
      <p className="mt-3 text-xs leading-6 text-[#d8be95]">
        Study-link availability is unknown until the authored index is confirmed. Your collection and browsing
        order are unchanged.
      </p>
    );
  const known = new Map(STUDY_TOPICS.map((topic) => [topic.key, topic]));
  const groups = new Map<string, typeof STUDY_TOPICS>();
  for (const key of topics) {
    const topic = known.get(key);
    if (!topic || !authoredKeys.has(key)) continue;
    groups.set(topic.roadmapSlug, [...(groups.get(topic.roadmapSlug) ?? []), topic]);
  }
  const count = [...groups.values()].reduce((sum, group) => sum + group.length, 0);
  return (
    <nav
      className="mt-4 min-w-0 rounded-lg border border-[#33445c] p-3"
      aria-label="Focused study from this collection"
    >
      <p className="text-xs leading-6 text-[#a9bdd5]">
        Study links include {count} confirmed authored topics; {topics.length - count} outline or unavailable
        topics remain in this collection. Collection browsing order stays intact. Study selection follows
        canonical roadmap order, with at most six topics per link. Links open a new tab and do not save or
        start a session.
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        {[...groups.values()].flatMap((group) =>
          Array.from({ length: Math.ceil(group.length / 6) }, (_, batch) => {
            const selected = group.slice(batch * 6, batch * 6 + 6);
            return (
              <Link
                className="btn min-h-11"
                key={selected.map((topic) => topic.key).join(",")}
                target="_blank"
                rel="noopener"
                href={studyHref(
                  selected[0].roadmapSlug,
                  selected.map((topic) => topic.topicSlug),
                )}
              >
                Plan {selected.length} {selected[0].roadmapTitle} topics
                {group.length > 6 ? ` (batch ${batch + 1})` : ""} · new tab
              </Link>
            );
          }),
        )}
      </div>
    </nav>
  );
}
