"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { RoadmapProgressProvider } from "@/components/roadmaps/roadmap-progress-provider";
import { BookmarkProvider } from "@/components/roadmaps/bookmark-provider";

/** Exact passive pages only: keep provider identities and all queued intent. */
export function passiveRoadmapRoute(pathname: string | null): boolean {
  return (
    pathname === "/roadmaps/coverage" ||
    pathname === "/roadmaps/notes" ||
    pathname === "/roadmaps/reference" ||
    pathname === "/roadmaps/revise"
  );
}

export function RoadmapProviders({ children }: { children: ReactNode }) {
  const enabled = !passiveRoadmapRoute(usePathname());
  return (
    <RoadmapProgressProvider enabled={enabled}>
      <BookmarkProvider enabled={enabled}>{children}</BookmarkProvider>
    </RoadmapProgressProvider>
  );
}
