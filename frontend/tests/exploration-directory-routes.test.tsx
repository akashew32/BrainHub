import { readFileSync } from "node:fs";
import path from "node:path";
import { renderToString } from "react-dom/server";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ExplorationDirectoryPage, { metadata } from "@/app/roadmaps/explore/page";
import RoadmapsPage from "@/app/roadmaps/page";
import { explorationDirectory, explorationSubjects } from "@/lib/exploration-directory";

vi.mock("@/components/roadmaps/authored-curriculum-summary", () => ({
  AuthoredCurriculumSummary: () => <p>Confirmed authored summary</p>,
}));
vi.mock("@/components/roadmaps/roadmap-catalog", () => ({ RoadmapCatalog: () => <p>Roadmap catalog</p> }));
type Query = Record<string, string | string[] | undefined>;
const page = (query: Query = {}) => ExplorationDirectoryPage({ searchParams: Promise.resolve(query) });
beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Directory must not fetch")));
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("server-rendered exploration directory route", () => {
  it("renders all thirteen distinct lab URLs in fourteen subject-context cards with canonical topic and stage links", async () => {
    render(await page());
    expect(metadata.title).toBe("Mathematics Exploration Labs — BrainHub");
    expect(screen.getByRole("heading", { level: 1, name: "Mathematics exploration labs" })).toBeVisible();
    const cards = screen.getAllByRole("article"),
      entries = explorationDirectory();
    expect(cards).toHaveLength(14);
    expect(screen.getByText(/Showing 14 of 14 curriculum connections · 13 distinct lab pages/)).toBeVisible();
    for (const [index, entry] of entries.entries()) {
      const card = within(cards[index]);
      expect(card.getByRole("heading", { level: 3, name: entry.label })).toBeVisible();
      expect(
        card.getByRole("link", { name: `Open local lab: ${entry.label} — ${entry.roadmapTitle}` }),
      ).toHaveAttribute("href", entry.href);
      for (const topic of entry.topics) {
        expect(card.getByRole("link", { name: topic.topicTitle })).toHaveAttribute("href", topic.href);
        expect(
          card.getByRole("link", {
            name: `Stage ${topic.stageIndex + 1}: ${topic.stageTitle} · ${topic.level}`,
          }),
        ).toHaveAttribute("href", `${entry.roadmapHref}#stage-${topic.stageIndex + 1}`);
      }
      expect(card.queryByText(/authored lesson|mastered|stage readiness/i)).not.toBeInTheDocument();
    }
    expect(fetch).not.toHaveBeenCalled();
  });
  it("exposes a labeled native GET form, bounded search field, canonical subjects and keyboard/touch entry points", async () => {
    render(await page());
    const form = screen.getByRole("search", { name: "Filter exploration labs" });
    expect(form).toHaveAttribute("action", "/roadmaps/explore");
    expect(form).toHaveAttribute("method", "get");
    const query = screen.getByRole("searchbox", { name: "Keywords or connected topic" });
    expect(query).toHaveAttribute("name", "q");
    expect(query).toHaveAttribute("maxlength", "160");
    expect(query).toHaveAccessibleDescription(/All entered words must match/);
    expect(screen.getByRole("combobox", { name: "Subject" })).toHaveAttribute("name", "subject");
    expect(screen.getAllByRole("option").map((option) => option.getAttribute("value"))).toEqual([
      "all",
      ...explorationSubjects.map((subject) => subject.slug),
    ]);
    const submit = screen.getByRole("button", { name: "Apply filters" });
    expect(submit).toHaveAttribute("type", "submit");
    expect(submit).toHaveClass("min-h-11");
    expect(screen.getByRole("link", { name: "Skip to lab results" })).toHaveAttribute(
      "href",
      "#exploration-results",
    );
    expect(screen.getByRole("heading", { name: "Lab results" })).toHaveAttribute("tabindex", "-1");
    for (const link of screen.getAllByRole("link")) expect(link).toHaveClass("min-h-11");
    query.focus();
    expect(query).toHaveFocus();
    screen.getByRole("combobox", { name: "Subject" }).focus();
    expect(screen.getByRole("combobox", { name: "Subject" })).toHaveFocus();
  });
  it.each(explorationSubjects)(
    "server-filters the $title subject with correct active and removal links",
    async ({ slug, title }) => {
      render(await page({ subject: slug }));
      expect(screen.getAllByRole("article")).toHaveLength(
        ["probability", "linear-algebra", "calculus", "real-analysis"].includes(slug) ? 3 : 2,
      );
      expect(screen.getByRole("combobox", { name: "Subject" })).toHaveValue(slug);
      expect(
        screen.getByText(
          new RegExp(
            `Showing ${["probability", "linear-algebra", "calculus", "real-analysis"].includes(slug) ? 3 : 2} of 14 curriculum connections.*${title}`,
          ),
        ),
      ).toBeVisible();
      expect(screen.getByRole("link", { name: `Remove subject: ${title}` })).toHaveAttribute(
        "href",
        "/roadmaps/explore",
      );
      expect(screen.getByRole("link", { name: "Clear all filters" })).toHaveAttribute(
        "href",
        "/roadmaps/explore",
      );
      expect(fetch).not.toHaveBeenCalled();
    },
  );
  it("awaits actual query promises and applies connected lesson-title search together with subject", async () => {
    render(await page({ subject: "probability", q: "Bayes’ theorem and odds" }));
    expect(screen.getAllByRole("article")).toHaveLength(1);
    expect(screen.getByRole("link", { name: /Open local lab: Explore conditioning/ })).toHaveAttribute(
      "href",
      "/roadmaps/explore/probability/conditioning",
    );
    expect(screen.getByRole("link", { name: "Bayes' theorem and odds" })).toHaveAttribute(
      "href",
      "/roadmaps/probability/bayes-theorem-and-odds",
    );
    expect(screen.getByRole("link", { name: "Remove keywords: Bayes’ theorem and odds" })).toHaveAttribute(
      "href",
      "/roadmaps/explore?subject=probability",
    );
    expect(screen.getByRole("link", { name: "Remove subject: Probability" }).getAttribute("href")).toBe(
      "/roadmaps/explore?q=Bayes%E2%80%99+theorem+and+odds",
    );
  });
  it("round-trips a real GET form's changed values through the page and resets controls on a new URL", async () => {
    const view = render(await page({ q: "conditional", subject: "probability" }));
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "row reduction" } });
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "linear-algebra" } });
    const form = screen.getByRole("search") as HTMLFormElement,
      query = Object.fromEntries(new FormData(form).entries()) as Record<string, string>;
    view.rerender(await page(query));
    expect(screen.getAllByRole("article")).toHaveLength(1);
    expect(screen.getByRole("link", { name: /Open local lab: Explore row reduction/ })).toHaveAttribute(
      "href",
      "/roadmaps/explore/linear-algebra/systems",
    );
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "unsent text" } });
    view.rerender(await page());
    expect(screen.getByRole("searchbox")).toHaveValue("");
    expect(screen.getByRole("combobox")).toHaveValue("all");
    expect(screen.getAllByRole("article")).toHaveLength(14);
  });
  it.each([
    { subject: ["probability", "calculus"], q: ["conditional", "limits"] },
    { subject: "constructor", q: "a".repeat(161) },
    { subject: ["calculus"], q: "bad\u0000query" },
  ])(
    "ignores unknown, repeated and malformed fields visibly without exposing their raw values %#",
    async (query) => {
      render(await page(query));
      expect(screen.getAllByRole("article")).toHaveLength(14);
      expect(screen.getByRole("searchbox")).toHaveValue("");
      expect(screen.getByRole("combobox")).toHaveValue("all");
      expect(screen.getByRole("status")).toHaveTextContent("Some URL filters were ignored.");
      expect(fetch).not.toHaveBeenCalled();
    },
  );
  it("keeps a valid subject when just the repeated keyword is ignored", async () => {
    render(await page({ subject: "calculus", q: ["limits"] }));
    expect(screen.getAllByRole("article")).toHaveLength(3);
    expect(screen.getByRole("combobox")).toHaveValue("calculus");
    expect(screen.getByRole("status")).toHaveTextContent("keyword filter was ignored");
  });
  it("renders a useful empty state with preserved filters and an explicit browse-all action", async () => {
    render(await page({ subject: "calculus", q: "conditional probability" }));
    expect(screen.queryByRole("article")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "No labs match these filters." })).toBeVisible();
    expect(screen.getByRole("searchbox")).toHaveValue("conditional probability");
    expect(screen.getByRole("combobox")).toHaveValue("calculus");
    expect(screen.getByRole("link", { name: "Browse every exploration" })).toHaveAttribute(
      "href",
      "/roadmaps/explore",
    );
  });
  it("escapes untrusted keyword text and only uses generated internal URLs", async () => {
    const q = '\"><script>window.hacked=1</script>';
    const markup = renderToString(await page({ q }));
    const view = render(await page({ q }));
    expect(view.container.querySelector("script")).toBeNull();
    expect(markup).toContain("&lt;script&gt;");
    expect(screen.getByRole("searchbox")).toHaveValue(q);
    for (const link of screen.getAllByRole("link"))
      expect(link.getAttribute("href")).toMatch(/^\/(?:roadmaps|#)|^#exploration-results$/);
    expect(fetch).not.toHaveBeenCalled();
  });
  it("renders the full usable directory in server HTML without API requests or browser storage", async () => {
    const get = vi.spyOn(Storage.prototype, "getItem"),
      set = vi.spyOn(Storage.prototype, "setItem");
    const markup = renderToString(await page({ subject: "real-analysis" }));
    expect(markup).toContain('method="get"');
    expect(markup).toContain("Completeness");
    expect(markup).toContain("/roadmaps/explore/logic?subject=real-analysis");
    expect(get).not.toHaveBeenCalled();
    expect(set).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
    const source = readFileSync(path.resolve(process.cwd(), "app/roadmaps/explore/page.tsx"), "utf8");
    expect(source).not.toMatch(/use client|useState|useEffect|localStorage|sessionStorage|\bfetch\s*\(/);
  });
  it("truthfully distinguishes local exploration from learning credit and curriculum context from authored availability", async () => {
    render(await page());
    expect(screen.getByText(/They do not save answers or scores, record study time/)).toBeVisible();
    expect(screen.getByText(/do not promise that teaching content is authored/)).toBeVisible();
    expect(
      screen.getByText(/Stage numbers below describe curriculum context, not completion or readiness/),
    ).toBeVisible();
    expect(screen.getAllByText("Curriculum context")).toHaveLength(14);
  });
  it("adds a landing discovery link without displacing topic library or owned-data controls", () => {
    render(<RoadmapsPage />);
    expect(screen.getByRole("link", { name: "Explore mathematics labs" })).toHaveAttribute(
      "href",
      "/roadmaps/explore",
    );
    expect(screen.getByRole("link", { name: "Search topics and bookmarks" })).toHaveAttribute(
      "href",
      "/roadmaps/library",
    );
    expect(screen.getByRole("link", { name: "Learning data controls" })).toHaveAttribute(
      "href",
      "/roadmaps/data",
    );
    expect(screen.getByRole("link", { name: "Personal topic collections" })).toHaveAttribute(
      "href",
      "/roadmaps/collections",
    );
  });
});
