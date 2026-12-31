import type { StudyFocus } from "@/lib/curriculum";

export function StudyFocusLabel({
  focus,
  heading = "Study focus",
}: {
  focus?: StudyFocus | null;
  heading?: string;
}) {
  return (
    <section className="mt-3 rounded-lg border border-[#35465c] p-3 text-sm leading-7" aria-label={heading}>
      <p className="font-semibold text-[#c4d4e7]">{heading}</p>
      {focus ? (
        <ul className="mt-1 space-y-1 text-[#a6bdd4]">
          {focus.topics.map((topic) => (
            <li key={topic.topic_slug}>
              Stage {topic.stage_index + 1} · {topic.title}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[#a6bdd4]">Roadmap-wide practice across authored topics.</p>
      )}
    </section>
  );
}
