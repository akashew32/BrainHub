import type { Metadata } from "next";
import Link from "next/link";
import { DataControls } from "@/components/roadmaps/data-controls";

export const metadata: Metadata = {
  title: "Learning Data Controls — BrainHub",
  description:
    "Download your owned learning history and device lesson notes, and review selected bookmarks before importing them into your BrainHub profile.",
};

export default function LearningDataPage() {
  return (
    <div className="space-y-6">
      <nav
        aria-label="Learning data navigation"
        className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-[#a6b6cb]"
      >
        <Link href="/roadmaps" className="inline-flex min-h-11 items-center hover:text-white">
          All roadmaps
        </Link>
        <Link href="/roadmaps/library" className="inline-flex min-h-11 items-center hover:text-white">
          Topic library
        </Link>
        <Link href="/roadmaps/learning" className="inline-flex min-h-11 items-center hover:text-white">
          Learning dashboard
        </Link>
      </nav>
      <header className="panel p-6 sm:p-9">
        <p className="metric text-[#60a5fa]">Your records · Your study intentions</p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-5xl">Learning data controls</h1>
        <p className="mt-4 max-w-3xl leading-8 text-[#a6b7cc]">
          Download the learning history owned by your current local BrainHub profile. The learning JSON also
          includes personal lesson notes available in this browser; the answer CSV contains graded answer
          history.
        </p>
        <p className="mt-3 max-w-3xl text-sm leading-7 text-[#91a4bb]">
          Importing adds only the current-topic bookmarks you select and explicitly review. Scores, answers,
          reflections, preferences and recorded time in uploaded files are ignored.
        </p>
      </header>
      <DataControls />
    </div>
  );
}
