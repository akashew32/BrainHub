"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { confirmedCoverage, type StageCoverage } from "@/lib/stage-coverage";

/** One read-only aggregate per visit, with explicit refresh and stale-request guards. */
export function useStageCoverage() {
  const [data, setData] = useState<StageCoverage | null>(null),
    [error, setError] = useState<string | null>(null),
    [loading, setLoading] = useState(true);
  const mounted = useRef(false),
    generation = useRef(0),
    controller = useRef<AbortController | null>(null);
  const refresh = useCallback(() => {
    const current = ++generation.current;
    controller.current?.abort();
    const request = new AbortController();
    controller.current = request;
    setData(null);
    setError(null);
    setLoading(true);
    void api
      .stageCoverage(request.signal)
      .then(confirmedCoverage)
      .then((next) => {
        if (mounted.current && generation.current === current) setData(next);
      })
      .catch((problem: unknown) => {
        if (mounted.current && generation.current === current)
          setError(
            problem instanceof Error
              ? problem.message
              : "Coverage could not be confirmed. Retry when connected.",
          );
      })
      .finally(() => {
        if (mounted.current && generation.current === current) setLoading(false);
      });
  }, []);
  useEffect(() => {
    mounted.current = true;
    const initial = ++generation.current;
    queueMicrotask(() => {
      if (mounted.current && generation.current === initial) refresh();
    });
    return () => {
      mounted.current = false;
      controller.current?.abort();
    };
  }, [refresh]);
  return { data, error, loading, refresh };
}
