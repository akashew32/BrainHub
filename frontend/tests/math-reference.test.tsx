import { readFileSync } from "node:fs";
import { render, cleanup, screen, within } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import katex from "katex";
import { afterEach, expect, it, vi } from "vitest";
import {
  filteredReferences,
  referenceEntries,
  referenceFilters,
  REFERENCE_QUERY_LIMIT,
} from "@/lib/math-reference";
import ReferencePage, { metadata } from "@/app/roadmaps/reference/page";
import { buildRoadmapSearchIndex } from "@/lib/roadmap-search";
import { learningRoadmaps } from "@/lib/roadmaps";
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
const page = (query: Record<string, string | string[] | undefined> = {}) =>
  ReferencePage({ searchParams: Promise.resolve(query) });
it("covers forty reviewed definitions evenly across canonical subject/topic contexts", () => {
  const entries = referenceEntries(),
    topics = new Map(buildRoadmapSearchIndex().map((topic) => [topic.key, topic]));
  expect(entries).toHaveLength(40);
  expect(new Set(entries.map((x) => x.id)).size).toBe(40);
  for (const subject of learningRoadmaps)
    expect(entries.filter((x) => x.subject === subject.slug)).toHaveLength(8);
  for (const entry of entries) {
    expect(entry.context).toEqual(topics.get(entry.context.key));
    expect(entry.context.roadmapSlug).toBe(entry.subject);
    expect(entry.meaning.trim()).not.toBe("");
    expect(entry.conditions.trim()).not.toBe("");
    for (const text of [entry.notation, entry.meaning, entry.conditions, entry.example])
      for (const match of text.matchAll(/\$([^$\n]+)\$/g)) {
        expect(() =>
          katex.renderToString(match[1], {
            throwOnError: true,
            strict: "error",
            trust: false,
            maxExpand: 500,
          }),
        ).not.toThrow();
      }
  }
  // Semantic notation guard: commands must be commands, not accidental TeX line breaks.
  expect(entries[0].notation).toContain("\\Omega");
  expect(entries[0].notation).not.toContain("\\\\Omega");
});
it("returns independent public metadata objects and never imports private answers or learning I/O", () => {
  const changed = referenceEntries();
  changed[0].context.topicTitle = "changed";
  changed[0].title = "changed";
  expect(referenceEntries()[0].title).toBe("Sample space and event algebra");
  expect(referenceEntries()[0].context.topicTitle).not.toBe("changed");
  const source = readFileSync("lib/math-reference.ts", "utf8");
  expect(source).not.toMatch(/backend|assessment|curriculum\/|fetch\(|localStorage|sessionStorage/);
});
it.each(["probability", "linear-algebra", "calculus", "real-analysis", "discrete-math"])(
  "filters %s without changing the reference corpus",
  (subject) => {
    expect(filteredReferences({ subject }).entries).toHaveLength(8);
    expect(referenceEntries()).toHaveLength(40);
  },
);
it.each([
  ["factorial moment", "probability", ["probability-pgf"]],
  ["epsilon delta", "calculus", ["calculus-epsilon"]],
  ["unattained", "all", []],
  ["Hasse cover", "discrete-math", ["discrete-order"]],
  ["Césaro", "real-analysis", ["analysis-absolute"]],
  ["σ", "probability", ["probability-space"]],
])("searches every word in %s with subject %s", (q, subject, ids) =>
  expect(filteredReferences({ q, subject }).entries.map((x) => x.id)).toEqual(ids),
);
it.each([
  { q: ["kernel"] },
  { q: "x".repeat(161) },
  { q: "\ud800" },
  { q: "bad\nquery" },
  { q: "---" },
  { subject: ["calculus"] },
  { subject: "constructor" },
])("rejects ambiguous/malformed filter values visibly %j", (query) => {
  const parsed = referenceFilters(query);
  expect(parsed.notices).toHaveLength(1);
  expect(parsed.q).toBe("");
  expect(parsed.subject).toBe("all");
});
it("preserves bounded text, ignores inherited filters and keeps a valid independent subject", () => {
  expect(referenceFilters({ q: "a".repeat(REFERENCE_QUERY_LIMIT) }).q).toHaveLength(160);
  expect(referenceFilters(Object.create({ q: "kernel", subject: "calculus" }))).toEqual({
    q: "",
    subject: "all",
    notices: [],
  });
  expect(referenceFilters({ q: ["x"], subject: "real-analysis" })).toMatchObject({
    q: "",
    subject: "real-analysis",
  });
  expect(referenceFilters({ q: "  rank   nullity ", subject: "all" }).q).toBe("rank nullity");
});
it("renders useful complete server HTML with native filters, canonical links and no learning I/O", async () => {
  vi.stubGlobal("fetch", vi.fn());
  const get = vi.spyOn(Storage.prototype, "getItem"),
    set = vi.spyOn(Storage.prototype, "setItem");
  const element = await page({ subject: "linear-algebra" });
  const markup = renderToString(element);
  const view = render(element);
  expect(screen.getByRole("heading", { name: "Mathematics Reference" })).toBeVisible();
  expect(screen.getAllByRole("article")).toHaveLength(8);
  expect(screen.getByRole("combobox")).toHaveValue("linear-algebra");
  expect(screen.getByRole("searchbox")).toHaveAttribute("maxlength", "160");
  expect(markup).toContain('method="get"');
  expect(view.container.querySelectorAll(".katex-error")).toHaveLength(0);
  expect(view.container.querySelectorAll("math").length).toBeGreaterThan(7);
  for (const card of screen.getAllByRole("article")) {
    expect(within(card).getByRole("link")).toHaveAttribute(
      "href",
      expect.stringMatching(/^\/roadmaps\/linear-algebra\//),
    );
    const region = within(card).getByRole("region", { name: /notation, horizontally scrollable/ });
    region.focus();
    expect(region).toHaveFocus();
    expect(card.querySelector("summary")).toHaveClass("min-h-11");
  }
  expect(screen.getByText(/do not promise a currently authored lesson/)).toBeVisible();
  expect(fetch).not.toHaveBeenCalled();
  expect(get).not.toHaveBeenCalled();
  expect(set).not.toHaveBeenCalled();
  expect(metadata.title).toContain("Reference");
});
it("renders an honest empty state and escapes untrusted query markup", async () => {
  const query = '\"><script>bad()</script>';
  const element = await page({ q: query });
  const markup = renderToString(element);
  const view = render(element);
  expect(view.container.querySelector("script")).toBeNull();
  expect(markup).toContain("&lt;script&gt;");
  expect(screen.getByRole("searchbox")).toHaveValue(query);
  expect(screen.queryByRole("article")).not.toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "No definitions match these filters." })).toBeVisible();
  expect(screen.getByRole("link", { name: "Browse every definition" })).toHaveAttribute(
    "href",
    "/roadmaps/reference",
  );
});
it("explains ignored URL fields without displaying their raw invalid values", async () => {
  render(await page({ subject: ["calculus"], q: ["injected"] }));
  expect(screen.getAllByRole("article")).toHaveLength(40);
  expect(screen.getByRole("status")).toHaveTextContent("filter was ignored");
  expect(screen.queryByText("injected")).not.toBeInTheDocument();
});
