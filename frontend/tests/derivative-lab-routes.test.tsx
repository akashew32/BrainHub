import { cleanup, render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Page, { metadata } from "@/app/roadmaps/explore/calculus/derivatives/page";
import { derivativeModeForTopic } from "@/lib/derivative-lab-types";
import { DERIVATIVE_TOPIC_MODES } from "@/lib/roadmap-exploration-connections";
import {
  DERIVATIVE_LAB_URL,
  FUNCTION_LAB_URL,
  LIMITS_LAB_URL,
  explorationForLesson,
  explorationForRoadmap,
  explorationsForRoadmap,
  publicExplorations,
} from "@/lib/roadmap-explorations";
import { buildRoadmapSearchIndex } from "@/lib/roadmap-search";

beforeEach(() => vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("No lab API"))));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("third-stage topic connections and a separate derivative route", () => {
  it.each(DERIVATIVE_TOPIC_MODES)(
    "opens the intended $mode experiment from $topic",
    async ({ topic, mode }) => {
      expect(explorationForLesson("calculus", topic)).toBe(DERIVATIVE_LAB_URL + "?lesson=" + topic);
      expect(explorationForLesson("probability", topic)).toBeNull();
      render(await Page({ searchParams: Promise.resolve({ lesson: topic }) }));
      expect(
        screen.getByRole("heading", { level: 1, name: "Derivative and Local Models Lab" }),
      ).toBeVisible();
      expect(screen.getByRole("combobox", { name: "Experiment" })).toHaveValue(mode);
      expect(screen.getByRole("link", { name: "Differential calculus curriculum" })).toHaveAttribute(
        "href",
        "/roadmaps/calculus#stage-3",
      );
      expect(screen.getByRole("link", { name: "All exploration labs" })).toHaveAttribute(
        "href",
        "/roadmaps/explore",
      );
      expect(screen.getByText(/does not save scores or answers/)).toBeVisible();
      expect(screen.getByText(/current lesson or outline/)).toBeVisible();
      expect(fetch).not.toHaveBeenCalled();
    },
  );
  it.each([
    { lesson: undefined },
    { lesson: "constructor" },
    { lesson: "__proto__" },
    { lesson: "arbitrary-expression" },
    { lesson: ["higher-derivatives-and-taylor-polynomials"] },
  ])("ignores malformed or unrelated lesson query $lesson", async ({ lesson }) => {
    expect(derivativeModeForTopic(lesson)).toBe("secants");
    render(await Page({ searchParams: Promise.resolve({ lesson }) }));
    expect(screen.getByRole("combobox", { name: "Experiment" })).toHaveValue("secants");
    expect(metadata.title).toBe("Derivative and Local Models Lab — BrainHub");
  });
  it("preserves both existing calculus labs and the old singular discovery preference", () => {
    expect(explorationsForRoadmap("calculus").map(({ href }) => href)).toEqual([
      FUNCTION_LAB_URL,
      LIMITS_LAB_URL,
      DERIVATIVE_LAB_URL,
    ]);
    expect(explorationForRoadmap("calculus")?.href).toBe(FUNCTION_LAB_URL);
    expect(explorationForLesson("calculus", "epsilon-delta-intuition")).toBe(
      LIMITS_LAB_URL + "?lesson=epsilon-delta-intuition",
    );
    expect(explorationForLesson("calculus", "function-composition-and-inverses")).toBe(
      FUNCTION_LAB_URL + "?lesson=function-composition-and-inverses",
    );
    for (const topic of [
      "implicit-and-logarithmic-differentiation",
      "derivatives-of-inverse-and-transcendental-functions",
    ])
      expect(explorationForLesson("calculus", topic)).toBeNull();
  });
  it("connects only canonical stage-three topics and keeps discovery metadata independent of arithmetic", () => {
    const topics = buildRoadmapSearchIndex();
    const entry = publicExplorations().find(({ baseHref }) => baseHref === DERIVATIVE_LAB_URL)!;
    expect(entry.roadmapSlug).toBe("calculus");
    expect(entry.topicSlugs).toEqual(DERIVATIVE_TOPIC_MODES.map(({ topic }) => topic));
    for (const topic of entry.topicSlugs)
      expect(topics.find((item) => item.key === "calculus:" + topic)?.stageIndex).toBe(2);
    const registry = readFileSync(path.resolve(process.cwd(), "lib/roadmap-explorations.ts"), "utf8");
    expect(registry).not.toMatch(/from ["']@\/lib\/derivative-lab["']/);
    for (const name of [
      "lib/derivative-lab.ts",
      "lib/derivative-lab-types.ts",
      "components/roadmaps/derivative-lab.tsx",
    ]) {
      const source = readFileSync(path.resolve(process.cwd(), name), "utf8");
      expect(source).not.toMatch(
        /backend\/|services\/curriculum|localStorage|sessionStorage|document\.cookie|\bfetch\s*\(|\beval\s*\(|new Function/,
      );
    }
  });
});
