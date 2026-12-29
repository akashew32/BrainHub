import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AssessmentPanel } from "@/components/roadmaps/assessment-panel";
import { learningRoadmaps, roadmapMap } from "@/lib/roadmaps";
import { stageQueryIndex } from "@/lib/curriculum-stages";
import { ReleasedStage } from "@/components/roadmaps/released-stage";

type PageProps = {
  params: Promise<{ slug: string }>;
  searchParams?: Promise<{ stage?: string | string[] }>;
};

export const dynamicParams = false;
export function generateStaticParams() {
  return learningRoadmaps.map((roadmap) => ({ slug: roadmap.slug }));
}
export async function generateMetadata({ params, searchParams }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const stageIndex = stageQueryIndex((await searchParams)?.stage);
  return {
    title: `${roadmapMap[slug]?.title ?? "Mathematics"} ${stageIndex === 0 ? "Foundation" : `Stage ${stageIndex === null ? "" : stageIndex + 1}`} Diagnostic — BrainHub`,
    description:
      "Sample the six authored foundation lessons, then verify your next steps with full independent practice.",
  };
}

export default async function DiagnosticPage({ params, searchParams }: PageProps) {
  const { slug } = await params;
  const roadmap = roadmapMap[slug];
  const stageIndex = stageQueryIndex((await searchParams)?.stage);
  if (!roadmap || stageIndex === null || !roadmap.stages[stageIndex]) notFound();
  const stage = roadmap.stages[stageIndex]!;
  return (
    <div className="mx-auto max-w-4xl space-y-7">
      <nav className="flex flex-wrap gap-5 text-sm text-[#93a8c1]" aria-label="Diagnostic navigation">
        <Link href={`/roadmaps/${slug}`}>← {roadmap.title} curriculum</Link>
        <Link href="/roadmaps/learning">Your learning dashboard</Link>
      </nav>
      <header className="panel p-6 sm:p-8">
        <p className="metric" style={{ color: roadmap.accent }}>
          Find a starting point · Stage {stageIndex + 1} · {stage.title}
        </p>
        <h1 className="mt-3 text-3xl font-semibold sm:text-5xl">
          {roadmap.title} {stageIndex === 0 ? "foundation" : `stage ${stageIndex + 1}`} diagnostic
        </h1>
        <p className="mt-4 leading-8 text-[#a6b6cb]">
          Answer a limited sample of 12 questions from{" "}
          {stageIndex === 0
            ? "the six authored foundation lessons"
            : `the ${stage.topics.length} authored lessons in stage ${stageIndex + 1}`}
          : one foundation question and one core question per lesson. The diagnostic has no hints. Worked
          feedback and suggested study priorities appear after submission.
        </p>
        <p className="mt-4 rounded-xl border border-[#675530] p-4 text-sm leading-7 text-[#d9c699]">
          This sample guides your next study step. Completing it does not complete a lesson or unlock the
          stage exam. Verify each recommendation with that lesson&apos;s full eight-question independent
          practice set.
        </p>
        <p className="mt-4 text-sm leading-7 text-[#91a4bb]">
          This diagnostic covers only its selected authored stage. Other topics retain their authored or
          outline labels in the topic library.
        </p>
      </header>
      <ReleasedStage roadmapSlug={slug} stageIndex={stageIndex}>
        <AssessmentPanel
          key={`${slug}:diagnostic:${stageIndex}`}
          roadmapSlug={slug}
          mode="diagnostic"
          stageIndex={stageIndex}
        />
      </ReleasedStage>
    </div>
  );
}
