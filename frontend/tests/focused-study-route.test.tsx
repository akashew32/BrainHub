import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import StudyPage, { metadata } from "@/app/roadmaps/study/page";
import { A, B, SUBJECT } from "./focused-study-fixtures";
vi.mock("@/components/roadmaps/study-planner", () => ({
  StudyPlanner: ({ initialLocation }: { initialLocation: unknown }) => (
    <pre aria-label="Parsed study location">{JSON.stringify(initialLocation)}</pre>
  ),
}));
afterEach(cleanup);
describe("awaited study route query", () => {
  it("awaits searchParams and preserves duplicate singleton errors before client work", async () => {
    let resolve!: (value: Record<string, string | string[] | undefined>) => void;
    let completed = false;
    const page = StudyPage({
      searchParams: new Promise((done) => {
        resolve = done;
      }),
    }).then((value) => {
      completed = true;
      return value;
    });
    await Promise.resolve();
    expect(completed).toBe(false);
    resolve({ subject: [SUBJECT, SUBJECT], topic: [A.topicSlug], minutes: "5" });
    render(await page);
    expect(JSON.parse(screen.getByLabelText("Parsed study location").textContent!)).toMatchObject({
      error: expect.any(String),
    });
    expect(metadata.title).toContain("Study");
  });
  it("server-passes canonical focus and supports the legacy empty query", async () => {
    const first = render(
      await StudyPage({
        searchParams: Promise.resolve({ subject: SUBJECT, topic: [B.topicSlug, A.topicSlug], minutes: "5" }),
      }),
    );
    expect(JSON.parse(screen.getByLabelText("Parsed study location").textContent!)).toEqual({
      options: { subject: SUBJECT, budget: "5", topics: [A.topicSlug, B.topicSlug] },
      error: null,
    });
    first.unmount();
    render(await StudyPage({ searchParams: Promise.resolve({}) }));
    expect(JSON.parse(screen.getByLabelText("Parsed study location").textContent!)).toEqual({
      options: { subject: "", budget: "", topics: [] },
      error: null,
    });
  });
});
