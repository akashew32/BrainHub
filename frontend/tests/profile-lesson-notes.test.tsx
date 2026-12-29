import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LessonNotes } from "@/components/roadmaps/lesson-notes";
import {
  profileLessonNotes,
  sameNoteProfile,
  validProfileNote,
  type ProfileNoteResponse,
} from "@/lib/profile-lesson-notes";

const lesson = "probability:sum-and-product-rules",
  other = "calculus:one-sided-limits";
const key = (id = lesson) => `brainhub:lesson-notes:v1:${id}`;
const element = (id = lesson) => <LessonNotes lessonId={id} accent="#89cbd6" />;
const editor = () => screen.getByRole("textbox", { name: "Personal lesson notes" });
const edit = (value: string) => fireEvent.change(editor(), { target: { value } });
const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const profile = { id: 7, name: "Current local profile", created_at: "2026-11-14T09:00:00.000000Z" };
function copy(text = "Profile reasoning", revision = 3, id = lesson, owner = profile): ProfileNoteResponse {
  const [slug, topic] = id.split(":");
  return {
    version: 1,
    profile: { ...owner },
    note: {
      lesson_id: id,
      roadmap_slug: slug,
      topic_slug: topic,
      text,
      revision,
      exists: revision > 0,
      created_at: revision ? "2026-11-14T10:00:00.000000Z" : null,
      updated_at: revision ? "2026-11-14T10:00:00.000000Z" : null,
    },
  };
}
function response(value: unknown, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => value };
}
type Body = { text: string; revision: number; expected_profile: { id: number; created_at: string } };
function api({
  read = async () => response(copy()),
  save = async (body: Body) => response(copy(body.text, body.revision + 1)),
}: {
  read?: () => Promise<ReturnType<typeof response>>;
  save?: (body: Body) => Promise<ReturnType<typeof response>>;
} = {}) {
  const bodies: Body[] = [],
    requests: Array<{ url: string; init?: RequestInit }> = [];
  const mock = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    requests.push({ url: String(input), init });
    if (init?.method === "PUT") {
      const body = JSON.parse(String(init.body)) as Body;
      bodies.push(body);
      return save(body);
    }
    return read();
  });
  vi.stubGlobal("fetch", mock);
  return { mock, bodies, requests };
}
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}
async function mount(text = "Browser draft", id = lesson) {
  localStorage.setItem(key(id), text);
  const view = render(element(id));
  await waitFor(() => expect(editor()).toBeEnabled());
  return view;
}
async function review() {
  click("Review profile note");
  await screen.findByRole("heading", { name: "Reviewed profile text" });
}

beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
describe("explicit profile copies preserve browser notes", () => {
  it("keeps the existing browser key and makes no automatic HTTP request on mount or editing", async () => {
    const { mock } = api();
    await mount("  Browser λ\nKeep exact  ");
    expect(editor()).toHaveValue("  Browser λ\nKeep exact  ");
    edit("Newest local text");
    expect(localStorage.getItem(key())).toBe("Newest local text");
    expect(mock).not.toHaveBeenCalled();
    expect(screen.getByRole("heading", { name: "Optional durable local profile copy" })).toBeInTheDocument();
  });
  it("loads and reviews the profile copy without changing the browser editor or its saved text", async () => {
    const { requests } = api();
    await mount();
    const writes = vi.spyOn(Storage.prototype, "setItem");
    await review();
    expect(screen.getByText("Profile reasoning")).toBeInTheDocument();
    expect(editor()).toHaveValue("Browser draft");
    expect(localStorage.getItem(key())).toBe("Browser draft");
    expect(writes).not.toHaveBeenCalled();
    expect(requests).toHaveLength(1);
    expect(requests[0].init?.cache).toBe("no-store");
  });
  it("saves only on explicit action with the reviewed profile identity and revision", async () => {
    const { bodies, requests } = api();
    await mount("  Current λ\nIncomplete (  ");
    await review();
    const writes = vi.spyOn(Storage.prototype, "setItem");
    click("Save current text to profile");
    await screen.findByText(/The submitted browser text was saved to the durable local profile/);
    expect(bodies).toEqual([
      {
        text: "  Current λ\nIncomplete (  ",
        revision: 3,
        expected_profile: { id: 7, created_at: profile.created_at },
      },
    ]);
    expect(editor()).toHaveValue("  Current λ\nIncomplete (  ");
    expect(writes).not.toHaveBeenCalled();
    expect(requests[1].init?.cache).toBe("no-store");
    expect(requests.every((request) => request.url.includes("/roadmaps/profile-notes/"))).toBe(true);
  });
  it("updates the profile comparison when the browser is edited after a successful save", async () => {
    let saved = copy("", 0);
    const { bodies } = api({
      read: async () => response(saved),
      save: async (body) => {
        saved = copy(body.text, body.revision + 1);
        return response(saved);
      },
    });
    await mount("Browser first");
    await review();
    click("Save current text to profile");
    await screen.findByText(/The submitted browser text was saved/);
    expect(screen.getByText("Browser text matches the last reviewed profile copy.")).toBeInTheDocument();
    edit("Newer local text");
    expect(editor()).toHaveValue("Newer local text");
    expect(localStorage.getItem(key())).toBe("Newer local text");
    expect(
      screen.getByText(/Browser text differs.*not saved to that reviewed profile copy/),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Browser text matches the last reviewed profile copy."),
    ).not.toBeInTheDocument();
    expect(screen.getByText("Browser first")).toBeInTheDocument();
    expect(saved.note.text).toBe("Browser first");
    expect(bodies).toHaveLength(1);
    click("Review profile note");
    await screen.findByText(/The profile copy was loaded for review/);
    expect(screen.getByText("Browser first")).toBeInTheDocument();
    expect(editor()).toHaveValue("Newer local text");
    expect(bodies).toHaveLength(1);
    edit("Browser first");
    expect(screen.getByText("Browser text matches the last reviewed profile copy.")).toBeInTheDocument();
    expect(bodies).toHaveLength(1);
  });
  it("copies reviewed text only after a fresh version check and uses the existing browser editor save path", async () => {
    const { requests, bodies } = api();
    await mount();
    await review();
    click("Copy reviewed profile text to browser editor");
    await waitFor(() => expect(editor()).toHaveValue("Profile reasoning"));
    expect(localStorage.getItem(key())).toBe("Profile reasoning");
    expect(requests).toHaveLength(2);
    expect(bodies).toHaveLength(0);
    expect([...Array(localStorage.length)].map((_, i) => localStorage.key(i))).toEqual([key()]);
  });
  it("does not offer an absent profile note as an implicit way to clear the browser editor", async () => {
    api({ read: async () => response(copy("", 0)) });
    await mount();
    await review();
    expect(
      screen.getByRole("button", { name: "Copy reviewed profile text to browser editor" }),
    ).toBeDisabled();
    expect(editor()).toHaveValue("Browser draft");
  });
  it("allows explicitly copying a deliberately saved empty profile note", async () => {
    api({ read: async () => response(copy("", 4)) });
    await mount();
    await review();
    click("Copy reviewed profile text to browser editor");
    await waitFor(() => expect(editor()).toHaveValue(""));
    expect(localStorage.getItem(key())).toBe("");
  });
  it("preserves exact local edits on a 409 and requires explicit review before retrying a newer version", async () => {
    let reads = 0,
      puts = 0;
    const { bodies } = api({
      read: async () => response(++reads === 1 ? copy() : copy("Updated elsewhere", 4)),
      save: async (body) =>
        ++puts === 1
          ? response({ detail: "Profile note changed; review it first." }, 409)
          : response(copy(body.text, 5)),
    });
    await mount("My exact local text");
    await review();
    click("Save current text to profile");
    await screen.findByRole("alert");
    expect(editor()).toHaveValue("My exact local text");
    expect(screen.getByRole("button", { name: "Save current text to profile" })).toBeDisabled();
    click("Review profile note");
    await screen.findByText("Updated elsewhere");
    expect(editor()).toHaveValue("My exact local text");
    click("Save current text to profile");
    await screen.findByText(/The submitted browser text was saved/);
    expect(bodies[1].revision).toBe(4);
  });
  it.each(["network", "json"])(
    "retries the same intended save after %s response loss without rewriting the browser",
    async (failure) => {
      let writes = 0;
      const { bodies } = api({
        save: async (body) => {
          if (++writes === 1) {
            if (failure === "network") throw new TypeError("Connection interrupted");
            return {
              ok: true,
              status: 200,
              json: async () => {
                throw new Error("Lost JSON body");
              },
            };
          }
          return response(copy(body.text, 4));
        },
      });
      await mount("Same exact intent");
      await review();
      click("Save current text to profile");
      await screen.findByRole("alert");
      click("Save current text to profile");
      await screen.findByText(/The submitted browser text was saved/);
      expect(bodies).toHaveLength(2);
      expect(bodies[1]).toEqual(bodies[0]);
      expect(editor()).toHaveValue("Same exact intent");
    },
  );
  it("does not replace newer editor text when an earlier profile save completes", async () => {
    const pending = deferred<ReturnType<typeof response>>();
    api({ save: async () => pending.promise });
    await mount("Submitted text");
    await review();
    click("Save current text to profile");
    edit("Newer unsaved-to-profile text");
    await act(async () => pending.resolve(response(copy("Submitted text", 4))));
    expect(editor()).toHaveValue("Newer unsaved-to-profile text");
    expect(localStorage.getItem(key())).toBe("Newer unsaved-to-profile text");
    expect(
      screen.getByText(/Browser text differs.*not saved to that reviewed profile copy/),
    ).toBeInTheDocument();
  });
  it("keeps writing available on a profile-read outage and requires an explicit retry", async () => {
    let reads = 0;
    api({
      read: async () => {
        if (++reads === 1) throw new Error("Profile is offline");
        return response(copy());
      },
    });
    await mount();
    click("Review profile note");
    await screen.findByRole("alert");
    edit("Still drafting through an outage");
    expect(editor()).toHaveValue("Still drafting through an outage");
    expect(screen.queryByRole("button", { name: "Save current text to profile" })).not.toBeInTheDocument();
    await review();
    expect(editor()).toHaveValue("Still drafting through an outage");
  });
  it.each([
    { ...profile, id: 23, name: "Another local profile" },
    { ...profile, created_at: "2026-11-15T09:00:00.000000Z" },
  ])("refuses a copy when the current profile changed, including reused numeric IDs", async (changed) => {
    let reads = 0;
    api({
      read: async () => response(++reads === 1 ? copy() : copy("Other profile text", 3, lesson, changed)),
    });
    await mount("Profile reasoning");
    await review();
    expect(screen.getByText("Browser text matches the last reviewed profile copy.")).toBeInTheDocument();
    click("Copy reviewed profile text to browser editor");
    await screen.findByRole("alert");
    expect(editor()).toHaveValue("Profile reasoning");
    expect(
      screen.queryByText("Browser text matches the last reviewed profile copy."),
    ).not.toBeInTheDocument();
    expect(screen.getByText(/The current profile copy is unconfirmed/)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Copy reviewed profile text to browser editor" }),
    ).toBeDisabled();
  });
  it.each([3, 4])(
    "does not copy a changed profile text/version (%s) that has not been reviewed",
    async (revision) => {
      let reads = 0;
      api({ read: async () => response(++reads === 1 ? copy() : copy("Unreviewed replacement", revision)) });
      await mount("Profile reasoning");
      await review();
      expect(screen.getByText("Browser text matches the last reviewed profile copy.")).toBeInTheDocument();
      click("Copy reviewed profile text to browser editor");
      await screen.findByRole("alert");
      expect(editor()).toHaveValue("Profile reasoning");
      expect(localStorage.getItem(key())).toBe("Profile reasoning");
      expect(
        screen.queryByText("Browser text matches the last reviewed profile copy."),
      ).not.toBeInTheDocument();
      expect(screen.getByText(/The current profile copy is unconfirmed/)).toBeInTheDocument();
    },
  );
  it("does not replace text typed while a copy's fresh check was pending", async () => {
    let reads = 0;
    const pending = deferred<ReturnType<typeof response>>();
    api({ read: async () => (++reads === 1 ? response(copy()) : pending.promise) });
    await mount();
    await review();
    click("Copy reviewed profile text to browser editor");
    edit("New text while checking");
    await act(async () => pending.resolve(response(copy())));
    expect(editor()).toHaveValue("New text while checking");
    expect(screen.getByRole("alert")).toHaveTextContent("editor changed");
  });
  it("preserves a newer lesson editor when an old lesson's profile read finishes late", async () => {
    const pending = deferred<ReturnType<typeof response>>();
    api({ read: async () => pending.promise });
    localStorage.setItem(key(other), "Other browser draft");
    const view = await mount();
    click("Review profile note");
    view.rerender(element(other));
    await waitFor(() => expect(editor()).toHaveValue("Other browser draft"));
    await act(async () => pending.resolve(response(copy())));
    expect(editor()).toHaveValue("Other browser draft");
    expect(screen.queryByText("Profile reasoning")).not.toBeInTheDocument();
  });
  it("does not bypass browser storage conflict protection when a reviewed profile text is explicitly copied", async () => {
    api();
    await mount();
    await review();
    localStorage.setItem(key(), "A newer browser-tab version");
    click("Copy reviewed profile text to browser editor");
    await waitFor(() => expect(editor()).toHaveValue("Profile reasoning"));
    expect(localStorage.getItem(key())).toBe("A newer browser-tab version");
    expect(screen.getByRole("heading", { name: "Review the saved note" })).toBeInTheDocument();
  });
  it("preserves oversized legacy browser text for download and disables profile saving", async () => {
    api();
    const text = "λ".repeat(4001);
    await mount(text);
    await review();
    expect(editor()).toHaveValue(text);
    expect(screen.getByRole("button", { name: "Save current text to profile" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Download notes" })).toBeEnabled();
  });
  it("preserves raw browser text if the profile rejects a NUL character", async () => {
    const { bodies } = api({
      save: async () => response({ detail: "Use note text without NUL characters." }, 422),
    });
    const raw = "Keep raw \u0000 text";
    await mount(raw);
    await review();
    click("Save current text to profile");
    await screen.findByRole("alert");
    expect(editor()).toHaveValue(raw);
    expect(localStorage.getItem(key())).toBe(raw);
    expect(bodies[0].text).toBe(raw);
  });
  it("renders note markup as literal text and rejects malformed profile responses", async () => {
    api({ read: async () => response(copy("<script>never execute</script>")) });
    await mount();
    await review();
    expect(screen.getByText("<script>never execute</script>")).toBeInTheDocument();
    expect(document.querySelector("script")).toBeNull();
    expect(validProfileNote(copy("🙂".repeat(4000)), lesson)).toBe(true);
    expect(validProfileNote(copy("\u0000"), lesson)).toBe(false);
    expect(validProfileNote(copy("\ud800"), lesson)).toBe(false);
    expect(validProfileNote({ ...copy(), note: { ...copy().note, text: "x".repeat(4001) } }, lesson)).toBe(
      false,
    );
    expect(validProfileNote({ ...copy(), note: { ...copy().note, revision: true } }, lesson)).toBe(false);
    expect(validProfileNote(copy("wrong", 3, other), lesson)).toBe(false);
    expect(sameNoteProfile(profile, { ...profile, created_at: "2026-11-15T09:00:00.000000Z" })).toBe(false);
  });
  it("rejects malformed lesson IDs before any network request", async () => {
    const { mock } = api();
    await expect(profileLessonNotes.read("probability:topic:extra")).rejects.toThrow(/identifier/);
    expect(mock).not.toHaveBeenCalled();
  });
  it("hydrates with the optional profile controls and no implicit requests or warnings", async () => {
    const { mock } = api(),
      errors = vi.spyOn(console, "error").mockImplementation(() => {}),
      container = document.createElement("div");
    localStorage.setItem(key(), "Hydrated browser text");
    container.innerHTML = renderToString(element());
    document.body.append(container);
    let root: Root | undefined;
    try {
      await act(async () => {
        root = hydrateRoot(container, element());
      });
      expect(errors).not.toHaveBeenCalled();
      expect(editor()).toHaveValue("Hydrated browser text");
      expect(mock).not.toHaveBeenCalled();
    } finally {
      await act(async () => root?.unmount());
      container.remove();
    }
  });
});
