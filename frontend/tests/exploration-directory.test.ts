import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import {
  EXPLORATION_QUERY_LIMIT,
  explorationDirectory,
  explorationFilterHref,
  explorationSubjects,
  filterExplorations,
  parseExplorationFilters,
} from "@/lib/exploration-directory";
import {
  publicExplorations,
  explorationForLesson,
  explorationForRoadmap,
  explorationsForRoadmap,
} from "@/lib/roadmap-explorations";
import { learningRoadmaps } from "@/lib/roadmaps";
import { slugifyTopic } from "@/lib/roadmap-utils";

describe("public exploration directory", () => {
  it("covers every actual lab page through the shared registry, including both logic contexts", () => {
    function routes(directory: string): string[] {
      return readdirSync(directory, { withFileTypes: true }).flatMap((entry) =>
        entry.isDirectory()
          ? routes(path.join(directory, entry.name))
          : entry.name === "page.tsx"
            ? [
                "/" +
                  path
                    .relative(process.cwd(), path.join(directory, entry.name))
                    .replaceAll(path.sep, "/")
                    .replace(/^app\//, "")
                    .replace(/\/page\.tsx$/, ""),
              ]
            : [],
      );
    }
    const entries = explorationDirectory(),
      pages = routes(path.join(process.cwd(), "app/roadmaps/explore")).filter(
        (route) => route !== "/roadmaps/explore",
      );
    expect(new Set(entries.map((entry) => entry.baseHref))).toEqual(new Set(pages));
    expect(pages).toHaveLength(13);
    expect(entries).toHaveLength(14);
    expect(new Set(entries.map((entry) => entry.key)).size).toBe(14);
    expect(
      entries.filter((entry) => entry.baseHref === "/roadmaps/explore/logic").map((entry) => entry.href),
    ).toEqual([
      "/roadmaps/explore/logic?subject=real-analysis",
      "/roadmaps/explore/logic?subject=discrete-math",
    ]);
  });
  it("derives every connected title, stage and lesson URL independently from canonical public roadmaps", () => {
    for (const entry of explorationDirectory()) {
      const roadmap = learningRoadmaps.find((roadmap) => roadmap.slug === entry.roadmapSlug)!;
      expect(entry.roadmapTitle).toBe(roadmap.title);
      expect(entry.roadmapHref).toBe(`/roadmaps/${roadmap.slug}`);
      expect(entry.topics.length).toBeGreaterThan(0);
      expect(new Set(entry.topics.map((topic) => topic.key)).size).toBe(entry.topics.length);
      for (const topic of entry.topics) {
        const stageIndex = roadmap.stages.findIndex((stage) =>
          stage.topics.some((title) => slugifyTopic(title) === topic.topicSlug),
        );
        expect(stageIndex).toBeGreaterThanOrEqual(0);
        const stage = roadmap.stages[stageIndex];
        expect(topic.stageIndex).toBe(stageIndex);
        expect(topic.stageTitle).toBe(stage.title);
        expect(topic.level).toBe(stage.level);
        expect(topic.topicTitle).toBe(stage.topics.find((title) => slugifyTopic(title) === topic.topicSlug));
        expect(topic.href).toBe(`/roadmaps/${roadmap.slug}/${topic.topicSlug}`);
        expect(Object.keys(topic)).not.toContain("authored");
      }
    }
  });
  it("returns defensive metadata copies without changing singular, plural or lesson discovery", () => {
    const before = publicExplorations(),
      changed = publicExplorations();
    changed[0].label = "changed";
    changed[0].topicSlugs.push("made-up-topic");
    changed.splice(1, 1);
    expect(publicExplorations()).toEqual(before);
    const first = explorationDirectory();
    first[0].topics[0].topicTitle = "mutated";
    first[0].topics.length = 0;
    expect(explorationDirectory()[0].topics.length).toBeGreaterThan(0);
    for (const subject of explorationSubjects) {
      const projected = before
        .filter((entry) => entry.roadmapSlug === subject.slug)
        .map((entry) => ({ href: entry.href, label: entry.label }));
      expect(explorationsForRoadmap(subject.slug)).toEqual(projected);
      expect(explorationForRoadmap(subject.slug)).toEqual(projected[0]);
      for (const entry of before.filter((entry) => entry.roadmapSlug === subject.slug))
        for (const topic of entry.topicSlugs) {
          const lessonHref = explorationForLesson(subject.slug, topic)!;
          expect(lessonHref.split("?")[0]).toBe(
            before.find(
              (candidate) => candidate.roadmapSlug === subject.slug && candidate.topicSlugs.includes(topic),
            )!.baseHref,
          );
          expect(new URL(lessonHref, "https://brainhub.example").searchParams.get("lesson")).toBe(topic);
        }
    }
    expect(explorationsForRoadmap("constructor")).toEqual([]);
    expect(explorationForLesson("probability", "unimplemented-topic")).toBeNull();
  });
  it("lists the same five public subjects and every available context per subject", () => {
    expect(explorationSubjects).toEqual(learningRoadmaps.map(({ slug, title }) => ({ slug, title })));
    for (const { slug } of explorationSubjects)
      expect(filterExplorations(explorationDirectory(), { subject: slug, q: "" })).toHaveLength(
        ["probability", "linear-algebra", "calculus", "real-analysis"].includes(slug) ? 3 : 2,
      );
  });
  it.each([
    ["Bayés’ theorem", ["/roadmaps/explore/probability/conditioning"]],
    ["gauss jordan", ["/roadmaps/explore/linear-algebra/systems"]],
    ["EPSILON—DELTA", ["/roadmaps/explore/calculus/limits"]],
    ["nested intervals", ["/roadmaps/explore/real-analysis"]],
    ["closures finite", ["/roadmaps/explore/discrete-math"]],
    ["conditional nonexistingword", []],
  ] as const)("searches meaningful titles and all words for %s", (q, urls) => {
    expect(
      filterExplorations(explorationDirectory(), { subject: "all", q }).map((entry) => entry.baseHref),
    ).toEqual(urls);
  });
  it("combines subject with topic filters without mixing identical logic topic titles across subjects", () => {
    const result = filterExplorations(explorationDirectory(), {
      subject: "discrete-math",
      q: "contrapositive",
    });
    expect(result).toHaveLength(1);
    expect(result[0].href).toBe("/roadmaps/explore/logic?subject=discrete-math");
    expect(
      filterExplorations(explorationDirectory(), { subject: "calculus", q: "conditional probability" }),
    ).toEqual([]);
  });
  it.each([undefined, null, [], "q=logic", 12, {}, { q: undefined, subject: undefined }])(
    "uses safe defaults for malformed query container %j",
    (source) => expect(parseExplorationFilters(source)).toEqual({ q: "", subject: "all", notices: [] }),
  );
  it.each([
    { q: ["limits"] },
    { q: ["limits", "counting"] },
    { q: 42 },
    { subject: ["calculus"] },
    { subject: ["calculus", "probability"] },
    { subject: { toString: (): string => "calculus" } },
  ])("ignores non-scalar and repeated fields rather than choosing the first value %j", (source) => {
    const parsed = parseExplorationFilters(source);
    expect(parsed.q).toBe("");
    expect(parsed.subject).toBe("all");
    expect(parsed.notices).toHaveLength(1);
  });
  it.each(["constructor", "__proto__", "Calculus", " calculus ", "unknown", "a".repeat(1000)])(
    "does not accept unknown/noncanonical subject %s",
    (subject) => {
      const parsed = parseExplorationFilters({ subject });
      expect(parsed.subject).toBe("all");
      expect(parsed.notices).toEqual(["The unknown subject filter was ignored. All subjects are shown."]);
    },
  );
  it.each([
    "a".repeat(EXPLORATION_QUERY_LIMIT + 1),
    "logic\u0000",
    "logic\n",
    "\ud800",
    "\udc00",
    "---",
    "💡",
  ])("bounds and rejects malformed keyword input %j", (q) => {
    const parsed = parseExplorationFilters({ q, subject: "probability" });
    expect(parsed.q).toBe("");
    expect(parsed.subject).toBe("probability");
    expect(parsed.notices).toHaveLength(1);
  });
  it("preserves exactly bounded text, normalizes spaces, ignores inherited/unknown fields and encodes filter links", () => {
    expect(parseExplorationFilters({ q: "a".repeat(160) }).q).toHaveLength(160);
    expect(
      parseExplorationFilters({ q: "  conditional   probability  ", subject: "probability", stage: ["2"] }),
    ).toEqual({ q: "conditional probability", subject: "probability", notices: [] });
    expect(parseExplorationFilters(Object.create({ q: "logic", subject: "calculus" }))).toEqual({
      q: "",
      subject: "all",
      notices: [],
    });
    const href = explorationFilterHref({ q: "Bayes & odds", subject: "probability" });
    expect(href).toBe("/roadmaps/explore?q=Bayes+%26+odds&subject=probability");
    expect(explorationFilterHref({ q: "", subject: "all" })).toBe("/roadmaps/explore");
  });
  it("keeps discovery's transitive source graph metadata-only and independent of private content, owned APIs and heavy math models", () => {
    const visited = new Set<string>();
    function inspect(file: string) {
      if (visited.has(file)) return;
      visited.add(file);
      const source = readFileSync(file, "utf8"),
        ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
      for (const statement of ast.statements) {
        if (
          (ts.isImportDeclaration(statement) || ts.isExportDeclaration(statement)) &&
          statement.moduleSpecifier &&
          ts.isStringLiteral(statement.moduleSpecifier)
        ) {
          const specifier = statement.moduleSpecifier.text;
          expect(specifier).not.toMatch(
            /backend|private|curriculum|roadmap-lessons|\/api$|components|assessment|bookmarks/,
          );
          if (specifier.startsWith("@/")) {
            expect(specifier).not.toMatch(
              /(?:limits|relations|row-reduction|analysis|probability|linear-algebra|counting|function|logic)-lab$/,
            );
            inspect(path.resolve(process.cwd(), specifier.replace(/^@\//, "") + ".ts"));
          }
        }
      }
      expect(source).not.toMatch(/\b(?:fetch|localStorage|sessionStorage|useState|useEffect)\s*\(/);
    }
    inspect(path.resolve(process.cwd(), "lib/exploration-directory.ts"));
    expect(visited.size).toBeGreaterThan(5);
  });
});
