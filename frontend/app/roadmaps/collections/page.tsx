import Link from "next/link";
import { TopicCollections } from "@/components/roadmaps/topic-collections";

export const metadata = {
  title: "Personal Topic Collections — BrainHub",
  description:
    "Build device-only named and ordered topic study collections with learner intentions and reviewed JSON backups.",
};
export default function CollectionsPage() {
  return (
    <div className="min-w-0 space-y-6">
      <Link href="/roadmaps" className="inline-flex min-h-11 items-center text-sm text-[#9eacc0]">
        All roadmaps
      </Link>
      <header className="panel p-6 sm:p-9">
        <p className="metric text-[#8ac3ff]">Personal planning · Device only</p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-5xl">Topic study collections</h1>
        <p className="mt-4 max-w-3xl leading-8 text-[#a6b7cc]">
          Arrange canonical curriculum topics around your own learning intention. Keep distinct plans, choose
          their order and export a backup. Availability labels distinguish authored lessons from curriculum
          outlines.
        </p>
      </header>
      <TopicCollections />
    </div>
  );
}
