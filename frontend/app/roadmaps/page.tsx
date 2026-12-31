import type { Metadata } from "next";
import { AuthoredCurriculumSummary } from "@/components/roadmaps/authored-curriculum-summary";
import Link from "next/link";
import { BookOpenCheck, Layers3, Map, Network } from "lucide-react";
import { RoadmapCatalog } from "@/components/roadmaps/roadmap-catalog";
import { learningRoadmaps, roadmapCounts } from "@/lib/roadmaps";

export const metadata: Metadata = {
  title: "Learning Roadmaps — BrainHub",
  description:
    "Exhaustive mathematics roadmaps from foundations through advanced probability, algebra, calculus, analysis, and discrete mathematics.",
};

export default function RoadmapsPage() {
  return (
    <div>
      <Link href="/" className="mb-8 inline-flex items-center gap-2 text-sm text-[#8995a7] hover:text-white">
        ← BrainHub training floor
      </Link>

      <section className="grid gap-7 lg:grid-cols-[1fr_420px]">
        <div>
          <p className="metric mb-4 flex items-center gap-2 text-[#60a5fa]">
            <Map size={15} /> Learning roadmaps
          </p>
          <h1 className="max-w-3xl text-4xl font-semibold tracking-[-.04em] sm:text-6xl">
            See the whole field.
            <br />
            <span className="text-[#778398]">Then master it in order.</span>
          </h1>
          <p className="mt-5 max-w-2xl leading-7 text-[#98a4b5]">
            Explore 300 topics across five mathematics tracks. Authored stages provide worked lessons, graded
            practice, reserved-question exams, and review based on your recent answers. Outline topics show
            the full study plan while their teaching content is developed.
          </p>
          <AuthoredCurriculumSummary />
          <Link className="btn btn-primary mt-5 inline-block" href="/roadmaps/learning">
            Open your learning dashboard
          </Link>
          <Link className="btn ml-0 mt-3 inline-block sm:ml-3 sm:mt-5" href="/roadmaps/library">
            Search topics and bookmarks
          </Link>
          <p className="mt-3">
            <Link
              className="mr-5 inline-flex min-h-11 items-center text-sm text-[#9cb7d4] underline underline-offset-4 hover:text-white"
              href="/roadmaps/revise"
            >
              Stage revision workspace
            </Link>
            <Link
              className="mr-5 inline-flex min-h-11 items-center text-sm text-[#9cb7d4] underline underline-offset-4 hover:text-white"
              href="/roadmaps/notes"
              target="_blank"
              rel="noopener noreferrer"
            >
              Personal notes library (new tab)
            </Link>
            <Link
              className="mr-5 inline-flex min-h-11 items-center text-sm text-[#9cb7d4] underline underline-offset-4 hover:text-white"
              href="/roadmaps/coverage"
            >
              Stage coverage and readiness
            </Link>
            <Link
              className="mr-5 inline-flex min-h-11 items-center text-sm text-[#9cb7d4] underline underline-offset-4 hover:text-white"
              href="/roadmaps/explore"
            >
              Explore mathematics labs
            </Link>
            <Link className="btn min-h-11" href="/roadmaps/reference">
              Notation and definitions
            </Link>
            <Link
              className="mr-5 inline-flex min-h-11 items-center text-sm text-[#9cb7d4] underline underline-offset-4 hover:text-white"
              href="/roadmaps/collections"
            >
              Personal topic collections
            </Link>
            <Link
              className="inline-flex min-h-11 items-center text-sm text-[#9cb7d4] underline underline-offset-4 hover:text-white"
              href="/roadmaps/data"
            >
              Learning data controls
            </Link>
          </p>
        </div>

        <div className="panel grid grid-cols-2 gap-px overflow-hidden bg-[#202937]">
          <RoadmapMetric icon={Map} value={roadmapCounts.roadmaps} label="Roadmaps" />
          <RoadmapMetric icon={Layers3} value={roadmapCounts.stages} label="Stages" />
          <RoadmapMetric icon={Network} value={roadmapCounts.topics} label="Topics" />
          <RoadmapMetric icon={BookOpenCheck} value="Graduate" label="Depth" />
        </div>
      </section>

      <section className="mt-12">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="metric text-[#60a5fa]">Structured curriculum</p>
            <h2 className="mt-1 text-2xl font-semibold">Choose a mathematical track</h2>
          </div>
          <p className="max-w-xl text-sm leading-6 text-[#778398]">
            Each released stage has six authored lessons and its own examination. Solve the practice
            questions, explore the worked examples, and revisit the concepts behind your mistakes.
          </p>
        </div>
        <RoadmapCatalog roadmaps={learningRoadmaps} />
      </section>
    </div>
  );
}

function RoadmapMetric({
  icon: Icon,
  value,
  label,
}: {
  icon: typeof Map;
  value: string | number;
  label: string;
}) {
  return (
    <div className="bg-[#0d1118] p-5">
      <Icon size={17} className="mb-5 text-[#657287]" />
      <p className="text-2xl font-semibold">{value}</p>
      <p className="metric mt-1">{label}</p>
    </div>
  );
}
