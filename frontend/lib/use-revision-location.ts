"use client";

import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import { useSearchParams } from "next/navigation";
import { parseRevisionLocation, REVISION_URL, type RevisionLocation } from "@/lib/stage-revision";

const browserSnapshot = () => window.location.pathname + window.location.search;
const serverSnapshot = () => null;

/** Browser URL wins while a Back/forward or Next RSC update still has old props. */
export function useRevisionLocation(initial: RevisionLocation): RevisionLocation {
  const query = useSearchParams()?.toString() ?? null;
  const listener = useRef<(() => void) | null>(null);
  const subscribe = useCallback((notify: () => void) => {
    listener.current = notify;
    window.addEventListener("popstate", notify);
    return () => {
      if (listener.current === notify) listener.current = null;
      window.removeEventListener("popstate", notify);
    };
  }, []);
  const url = useSyncExternalStore(subscribe, browserSnapshot, serverSnapshot);
  useEffect(() => {
    // Next renders the new query before HistoryUpdater writes the browser URL
    // in its insertion effect. Resample after that commit even when the render
    // saw the old snapshot. The live address, never the query token, wins.
    listener.current?.();
  }, [query]);
  if (url === null) return initial;
  const boundary = url.indexOf("?"),
    pathname = boundary < 0 ? url : url.slice(0, boundary);
  if (pathname !== REVISION_URL)
    return {
      subject: null,
      stageIndex: null,
      defaulted: false,
      error: "The browser is no longer on a revision-stage URL. Choose a revision stage explicitly.",
    };
  return parseRevisionLocation(new URLSearchParams(boundary < 0 ? "" : url.slice(boundary + 1)));
}
