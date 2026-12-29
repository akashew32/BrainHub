import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ExamReadiness } from "@/components/roadmaps/exam-readiness";
import { learningRoadmaps, roadmapMap } from "@/lib/roadmaps";
import { stageHref, stageQueryIndex } from "@/lib/curriculum-stages";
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
    title: `${roadmapMap[slug]?.title ?? "Mathematics"} Stage ${stageIndex === null ? "" : stageIndex + 1} Exam — BrainHub`,
  };
}
export default async function StageExamPage({ params, searchParams }: PageProps) {
  const { slug } = await params;
  const roadmap = roadmapMap[slug];
  const stageIndex = stageQueryIndex((await searchParams)?.stage);
  if (!roadmap || stageIndex === null || !roadmap.stages[stageIndex]) notFound();
  const stage = roadmap.stages[stageIndex]!;
  return (
    <div className="mx-auto max-w-4xl">
      <Link className="mb-6 inline-block text-sm text-[#93a8c1]" href={`/roadmaps/${slug}`}>
        ← {roadmap.title} curriculum
      </Link>
      <header className="mb-7">
        <p className="metric" style={{ color: roadmap.accent }}>
          Stage {stageIndex + 1} checkpoint · {stage.title}
        </p>
        <h1 className="mt-3 text-4xl font-semibold">
          {roadmap.title}: stage {stageIndex + 1} exam
        </h1>
        <p className="mt-4 leading-8 text-[#9fb1c7]">
          {stage.checkpoint} The exam draws two reserved questions from each of this stage&apos;s{" "}
          {stage.topics.length} lessons. Earn at least 75% independent practice in every lesson to start a new
          exam. There are no hints, and solutions are revealed after submission. Existing exams can still be
          resumed.
        </p>
        <Link
          className="mt-4 inline-block text-sm text-[#c4a5ff]"
          href={stageHref(slug, "diagnostic", stageIndex)}
        >
          {stageIndex === 0
            ? "Need a starting point? Try the foundation diagnostic sample →"
            : `Need a starting point? Try the stage ${stageIndex + 1} diagnostic sample →`}
        </Link>
      </header>
      <ReleasedStage roadmapSlug={slug} stageIndex={stageIndex}>
        <ExamReadiness roadmapSlug={slug} stageIndex={stageIndex} />
      </ReleasedStage>
    </div>
  );
}
