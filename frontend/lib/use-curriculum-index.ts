"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import type { CurriculumIndex } from "@/lib/bookmarks";
import { confirmedCurriculum } from "@/lib/curriculum-stages";

let inFlight: Promise<ReturnType<typeof confirmedCurriculum>> | null = null;
let consumers = 0;
function loadIndex(force: boolean) {
  if (!force && inFlight) return inFlight;
  const request = api
    .curriculumIndex()
    .then(confirmedCurriculum)
    .finally(() => {
      if (inFlight === request) inFlight = null;
    });
  inFlight = request;
  return request;
}

export function useCurriculumIndex(enabled = true) {
  const [data, setData] = useState<{ index: CurriculumIndex; authoredKeys: Set<string> } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(enabled);
  const [revision, setRevision] = useState(0);
  const generation = useRef(0);
  const refresh = useCallback(() => {
    setLoading(true);
    setRevision((value) => value + 1);
  }, []);
  useEffect(() => {
    if (!enabled) return;
    consumers += 1;
    const request = ++generation.current;
    let active = true;
    loadIndex(revision > 0)
      .then((next) => {
        if (active && generation.current === request) {
          setData(next);
          setError(null);
        }
      })
      .catch((problem: unknown) => {
        if (active && generation.current === request) {
          setData(null);
          setError(
            problem instanceof Error ? problem.message : "Curriculum availability could not be confirmed.",
          );
        }
      })
      .finally(() => {
        if (active && generation.current === request) setLoading(false);
      });
    return () => {
      active = false;
      consumers -= 1;
      if (consumers === 0) inFlight = null;
    };
  }, [enabled, revision]);
  return { index: data?.index ?? null, authoredKeys: data?.authoredKeys ?? null, error, loading, refresh };
}
