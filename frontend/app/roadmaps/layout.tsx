import type { ReactNode } from "react";
import { RoadmapProviders } from "@/components/roadmaps/roadmap-providers";

export default function RoadmapsLayout({ children }: { children: ReactNode }) {
  return <RoadmapProviders>{children}</RoadmapProviders>;
}
