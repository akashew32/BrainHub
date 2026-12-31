import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useInsertionEffect, type ReactNode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { SearchParamsContext } from "next/dist/shared/lib/hooks-client-context.shared-runtime";
import { StageRevisionWorkspace } from "@/components/roadmaps/stage-revision-workspace";
import { parseRevisionLocation, revisionHref } from "@/lib/stage-revision";
import { roadmapMap } from "@/lib/roadmaps";
import { api } from "@/lib/api";
import { coverageFixture } from "@/tests/fixtures/stage-coverage";

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useRouter: () => ({ push: vi.fn() }),
}));

const initial = parseRevisionLocation({ subject: "calculus", stage: "3" });
const third = roadmapMap.calculus!.stages[2]!,
  second = roadmapMap.calculus!.stages[1]!;

// Match Next's HistoryUpdater: the query context renders first, while the
// browser address is still old; history changes only in the insertion effect.
function NextCommit({
  url,
  method,
  children,
}: {
  url: string;
  method: "pushState" | "replaceState";
  children: ReactNode;
}) {
  useInsertionEffect(() => {
    window.history[method](null, "", url);
  }, [url, method]);
  return children;
}

beforeEach(() => window.history.replaceState(null, "", revisionHref("calculus", 2)));
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.history.replaceState(null, "", "/");
});

it.each(["pushState", "replaceState"] as const)(
  "updates after a Next %s commit without popstate or changed Page props, retaining stage plans",
  async (method) => {
    vi.spyOn(api, "stageCoverage").mockResolvedValue(coverageFixture());
    const popstate = vi.fn();
    window.addEventListener("popstate", popstate);
    const tree = (index: number) => {
      const url = revisionHref("calculus", index);
      return (
        <SearchParamsContext.Provider value={new URLSearchParams(url.split("?")[1])}>
          <NextCommit url={url} method={method}>
            <StageRevisionWorkspace location={initial} />
          </NextCommit>
        </SearchParamsContext.Provider>
      );
    };
    const view = render(tree(2));
    await screen.findByText("Six authored lessons available");
    fireEvent.click(screen.getByLabelText(`Include ${third.topics[0]} in focused study`));
    fireEvent.change(screen.getByLabelText(`Scratch draft for ${third.topics[0]}`), {
      target: { value: "1//" },
    });
    fireEvent.change(screen.getByLabelText("Remaining gaps and next step"), {
      target: { value: "Keep Stage 3 reflection" },
    });
    view.rerender(tree(1));
    expect(window.location.search).toBe("?subject=calculus&stage=2");
    await waitFor(() => expect(screen.getByText(second.title)).toBeVisible());
    expect(screen.queryByText(third.title)).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Stage 2 readiness and exam" })).toHaveAttribute(
      "href",
      "/roadmaps/calculus/exam?stage=2",
    );
    expect(screen.queryByRole("link", { name: "Review focused study in a new tab" })).not.toBeInTheDocument();
    expect(screen.getByLabelText("Remaining gaps and next step")).toHaveValue("");
    fireEvent.change(screen.getByLabelText("Remaining gaps and next step"), {
      target: { value: "Separate Stage 2 reflection" },
    });
    view.rerender(tree(2));
    await waitFor(() => expect(screen.getByText(third.title)).toBeVisible());
    expect(screen.getByLabelText(`Scratch draft for ${third.topics[0]}`)).toHaveValue("1//");
    expect(screen.getByLabelText("Remaining gaps and next step")).toHaveValue("Keep Stage 3 reflection");
    expect(screen.getByRole("link", { name: "Review focused study in a new tab" })).toBeVisible();
    expect(popstate).not.toHaveBeenCalled();
    window.removeEventListener("popstate", popstate);
  },
);
