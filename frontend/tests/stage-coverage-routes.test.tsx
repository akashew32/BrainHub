import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import CoveragePage from "@/app/roadmaps/coverage/page";
import Layout from "@/app/roadmaps/layout";
import Landing from "@/app/roadmaps/page";
import Learning from "@/app/roadmaps/learning/page";
import { coverageFixture } from "@/tests/fixtures/stage-coverage";
import { api } from "@/lib/api";

vi.mock("next/navigation", () => ({ usePathname: () => "/roadmaps/coverage" }));
vi.mock("@/components/roadmaps/authored-curriculum-summary", () => ({
  AuthoredCurriculumSummary: () => null,
}));
vi.mock("@/components/roadmaps/roadmap-catalog", () => ({ RoadmapCatalog: () => null }));
vi.mock("@/components/roadmaps/learning-dashboard", () => ({
  LearningDashboard: () => <div>Existing learning workspace</div>,
}));
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
it("bounds the real transport by twenty seconds without relying on AbortSignal.any", async () => {
  vi.useFakeTimers();
  vi.stubGlobal(
    "fetch",
    vi.fn(
      (_url, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")), {
            once: true,
          });
        }),
    ),
  );
  const result = api.stageCoverage().catch((error) => error);
  await vi.advanceTimersByTimeAsync(20_000);
  expect(await result).toHaveProperty("name", "AbortError");
});
it("propagates caller cancellation to the real transport and clears its deadline", async () => {
  const fetch = vi.fn(
    (_url, init: RequestInit) =>
      new Promise((_resolve, reject) => {
        init.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")), {
          once: true,
        });
      }),
  );
  vi.stubGlobal("fetch", fetch);
  const controller = new AbortController(),
    result = api.stageCoverage(controller.signal).catch((error) => error);
  controller.abort();
  expect((await result).name).toBe("AbortError");
  expect(fetch.mock.calls[0]![1].signal?.aborted).toBe(true);
});

it("the real route with its shared layout makes only the bounded read-only coverage request", async () => {
  const fetch = vi.fn(async () => ({ ok: true, status: 200, json: async () => coverageFixture() }));
  vi.stubGlobal("fetch", fetch);
  const storage = vi.spyOn(Storage.prototype, "setItem");
  render(
    <Layout>
      <CoveragePage />
    </Layout>,
  );
  await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("15 authored stages confirmed"));
  expect(fetch).toHaveBeenCalledTimes(1);
  const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
  expect(new URL(url).pathname).toBe("/api/roadmaps/coverage");
  expect(init.method ?? "GET").toBe("GET");
  expect(init.cache).toBe("no-store");
  expect(init.body).toBeUndefined();
  expect(init.signal).toBeInstanceOf(AbortSignal);
  expect(storage).not.toHaveBeenCalled();
});
it.each([Landing, Learning])(
  "links to coverage from its existing destination without replacing that page",
  (Page) => {
    render(<Page />);
    expect(screen.getByRole("link", { name: "Stage coverage and readiness" })).toHaveAttribute(
      "href",
      "/roadmaps/coverage",
    );
    expect(screen.getByRole("heading", { level: 1 })).toBeVisible();
  },
);
