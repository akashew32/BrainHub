import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import NotesPage from "@/app/roadmaps/notes/page";
import { buildRoadmapSearchIndex } from "@/lib/roadmap-search";
import {
  noteCurriculum,
  noteKey,
  noteResponse,
  probabilityNote,
  discreteNote,
  archivedNote,
  profileList,
} from "./notes-library-fixtures";

const index = buildRoadmapSearchIndex();
const editorTopics = [
  index.find((topic) => topic.key === probabilityNote)!,
  index.find((topic) => topic.key === discreteNote)!,
  ...["linear-algebra", "calculus", "real-analysis"].map((slug) =>
    index.find((topic) => topic.roadmapSlug === slug && topic.stageIndex === 9)!,
  ),
];
beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: unknown) =>
      String(input).endsWith("/curriculum") ? noteResponse(noteCurriculum) : noteResponse(profileList([])),
    ),
  );
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("renders the real default notes library route with safe separate-copy language", async () => {
  render(
    await NotesPage({
      searchParams: Promise.resolve({ q: "stars bars", subject: "probability", stage: "1" }),
    }),
  );
  expect(screen.getByRole("heading", { name: "Personal Notes Library" })).toBeVisible();
  expect(screen.getByRole("searchbox")).toHaveValue("stars bars");
  expect(screen.getByRole("combobox", { name: "Subject" })).toHaveValue("probability");
  expect(
    screen.getByText(/This library does not save, upload, merge, replace or delete note text/),
  ).toBeVisible();
  expect(screen.getByRole("link", { name: "Learning dashboard (new tab)" })).toHaveAttribute(
    "target",
    "_blank",
  );
  await waitFor(() => expect(screen.getByRole("button", { name: "Refresh profile notes" })).toBeEnabled());
});
it.each(editorTopics)(
  "opens protected existing note controls for canonical $key even without authored content",
  async (topic) => {
    const text = "  Existing raw note\nPreserve  ";
    localStorage.setItem(noteKey(topic.key), text);
    const fetch = vi.mocked(globalThis.fetch),
      set = vi.spyOn(Storage.prototype, "setItem");
    render(await NotesPage({ searchParams: Promise.resolve({ edit: topic.key }) }));
    expect(screen.getByRole("heading", { name: `${topic.topicTitle}: note editor` })).toBeVisible();
    expect(screen.queryByRole("heading", { name: "Personal Notes Library" })).not.toBeInTheDocument();
    const editor = screen.getByRole("textbox", { name: "Personal lesson notes" });
    await waitFor(() => expect(editor).toBeEnabled());
    expect(editor).toHaveValue(text);
    expect(screen.getByRole("button", { name: "Review profile note" })).toBeVisible();
    expect(screen.getByRole("link", { name: "Open lesson context in a new tab" })).toHaveAttribute(
      "href",
      topic.href,
    );
    expect(fetch).not.toHaveBeenCalled();
    expect(set).not.toHaveBeenCalled();
  },
);
it.each([archivedNote, "../probability:stars-and-bars", "constructor", [probabilityNote, discreteNote], ""])(
  "does not infer a protected editor from unavailable or repeated identity %s",
  async (edit) => {
    localStorage.setItem(noteKey(archivedNote), "Recover archived text");
    render(await NotesPage({ searchParams: Promise.resolve({ edit }) }));
    expect(screen.getByRole("alert")).toHaveTextContent("No editor was opened");
    expect(screen.getByRole("heading", { name: "Personal Notes Library" })).toBeVisible();
    expect(screen.queryByRole("textbox", { name: "Personal lesson notes" })).not.toBeInTheDocument();
    await screen.findByRole("article", { name: "retired-topic — retired-subject" });
  },
);
it("keeps profile HTTP unavailable while the explicit browser editor uses its existing conflict protection", async () => {
  localStorage.setItem(noteKey(), "Existing browser text");
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => {
      throw new Error("Profile offline");
    }),
  );
  render(await NotesPage({ searchParams: Promise.resolve({ edit: probabilityNote }) }));
  const editor = screen.getByRole("textbox", { name: "Personal lesson notes" });
  await waitFor(() => expect(editor).toBeEnabled());
  fireEvent.click(screen.getByRole("button", { name: "Review profile note" }));
  await screen.findByRole("alert");
  expect(editor).toHaveValue("Existing browser text");
  expect(localStorage.getItem(noteKey())).toBe("Existing browser text");
  expect(screen.queryByRole("button", { name: "Save current text to profile" })).not.toBeInTheDocument();
});
it("adds new-tab notes entry points without altering active workspace or API modules", () => {
  for (const file of [
    "app/roadmaps/page.tsx",
    "app/roadmaps/learning/page.tsx",
    "app/roadmaps/[slug]/[topic]/page.tsx",
    "components/roadmaps/lesson-notes.tsx",
  ]) {
    const source = readFileSync(path.join(process.cwd(), file), "utf8");
    expect(source).toMatch(/\/roadmaps\/notes/);
    expect(source).toMatch(/target="_blank"/);
  }
  const source = readFileSync(path.join(process.cwd(), "components/roadmaps/notes-library.tsx"), "utf8");
  expect(source).not.toMatch(
    /\.save\(|setItem\(|removeItem\(|\.clear\(|\.cookie\s*=|startAssessment|recordTime/,
  );
  expect(source).toContain("readDeviceLessonNotes(window.localStorage)");
});
