import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { StrictMode } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LessonNotes } from "@/components/roadmaps/lesson-notes";

const lesson = "probability:sum-and-product-rules";
const key = (id = lesson) => `brainhub:lesson-notes:v1:${id}`;
const element = (id = lesson) => <LessonNotes lessonId={id} accent="#89cbd6" />;
const edit = (value: string) =>
  fireEvent.change(screen.getByRole("textbox", { name: "Personal lesson notes" }), { target: { value } });
const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
async function mount(node = element()) {
  let view: ReturnType<typeof render> | undefined;
  await act(async () => {
    view = render(node);
  });
  return view!;
}

function blobText(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsText(blob);
  });
}

function downloads() {
  const blobs: Blob[] = [];
  const create = vi.fn((blob: Blob) => {
    blobs.push(blob);
    return "blob:lesson-notes";
  });
  const revoke = vi.fn();
  const anchors: { filename: string; href: string }[] = [];
  vi.stubGlobal(
    "URL",
    class extends URL {
      static createObjectURL = create;
      static revokeObjectURL = revoke;
    },
  );
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
    anchors.push({ filename: this.download, href: this.href });
  });
  return { blobs, create, revoke, anchors };
}

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal(
    "fetch",
    vi.fn(() => {
      throw new Error("Lesson notes must not send HTTP requests");
    }),
  );
});
afterEach(() => {
  cleanup();
  expect(fetch).not.toHaveBeenCalled();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("personal lesson note storage", async () => {
  it("restores exact personal notes without an initial write or a server request", async () => {
    const text = "  α and β\nKeep $x$ literal.  ";
    localStorage.setItem(key(), text);
    const writes = vi.spyOn(Storage.prototype, "setItem");
    await mount();
    expect(screen.getByRole("textbox")).toHaveValue(text);
    expect(screen.getByRole("status")).toHaveTextContent("Saved locally on this device.");
    expect(writes).not.toHaveBeenCalled();
  });

  it("does not claim that a missing note was saved and stores a deliberate empty edit", async () => {
    const writes = vi.spyOn(Storage.prototype, "setItem");
    await mount();
    expect(screen.getByRole("status")).toHaveTextContent("Start typing");
    expect(writes).not.toHaveBeenCalled();
    edit("A concrete example");
    edit("");
    expect(localStorage.getItem(key())).toBe("");
    expect(screen.getByRole("status")).toHaveTextContent("Saved locally");
  });

  it("keeps edits on a write failure, reports unsaved state, and retries the latest exact text", async () => {
    localStorage.setItem(key(), "Original");
    const write = Storage.prototype.setItem;
    let blocked = true;
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, name, value) {
      if (blocked) throw new DOMException("Quota exceeded", "QuotaExceededError");
      write.call(this, name, value);
    });
    await mount();
    edit("  New reasoning λ\nIncomplete: ( ");
    expect(screen.getByRole("textbox")).toHaveValue("  New reasoning λ\nIncomplete: ( ");
    expect(localStorage.getItem(key())).toBe("Original");
    expect(screen.getByRole("status")).toHaveTextContent("latest edits have not been saved");
    expect(screen.queryByText("Saved locally on this device.")).not.toBeInTheDocument();
    edit("  Newer reasoning\nExact! ");
    blocked = false;
    click("Retry device storage");
    expect(localStorage.getItem(key())).toBe("  Newer reasoning\nExact! ");
    expect(screen.getByRole("status")).toHaveTextContent("Saved locally");
  });

  it("allows drafting after an initial read failure without overwriting an unseen saved note", async () => {
    localStorage.setItem(key(), "Unseen existing reasoning");
    const read = Storage.prototype.getItem;
    let blocked = true;
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(function (this: Storage, name) {
      if (blocked) throw new DOMException("Storage disabled", "SecurityError");
      return read.call(this, name);
    });
    const writes = vi.spyOn(Storage.prototype, "setItem");
    await mount();
    expect(screen.getByRole("textbox")).toBeEnabled();
    edit("My new draft");
    expect(screen.getByRole("status")).toHaveTextContent("Device storage could not be read");
    expect(writes).not.toHaveBeenCalled();
    blocked = false;
    click("Retry device storage");
    expect(screen.getByRole("textbox")).toHaveValue("My new draft");
    expect(screen.getByRole("region", { name: "Review the saved note" })).toHaveTextContent(
      "Unseen existing reasoning",
    );
    expect(localStorage.getItem(key())).toBe("Unseen existing reasoning");
    expect(writes).not.toHaveBeenCalled();
    click("Replace reviewed version with my text");
    expect(localStorage.getItem(key())).toBe("My new draft");
    expect(screen.queryByRole("region", { name: "Review the saved note" })).not.toBeInTheDocument();
  });

  it("reloads a recovered initial read with no edits without writing an empty replacement", async () => {
    localStorage.setItem(key(), "Existing note");
    const reads = vi.spyOn(Storage.prototype, "getItem").mockImplementationOnce(() => {
      throw new Error("blocked");
    });
    const writes = vi.spyOn(Storage.prototype, "setItem");
    await mount();
    reads.mockRestore();
    click("Retry device storage");
    expect(screen.getByRole("textbox")).toHaveValue("Existing note");
    expect(writes).not.toHaveBeenCalled();
  });

  it("saves a recovered draft only after explicit retry establishes that no old note exists", async () => {
    const reads = vi.spyOn(Storage.prototype, "getItem").mockImplementationOnce(() => {
      throw new Error("blocked");
    });
    const writes = vi.spyOn(Storage.prototype, "setItem");
    await mount();
    edit("Draft while unreadable");
    expect(writes).not.toHaveBeenCalled();
    reads.mockRestore();
    click("Retry device storage");
    expect(localStorage.getItem(key())).toBe("Draft while unreadable");
  });

  it("handles a blocked localStorage getter while retaining an editable draft and independent download", async () => {
    const download = downloads();
    vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
      throw new DOMException("blocked", "SecurityError");
    });
    await mount();
    edit("Temporary page-only explanation");
    click("Download notes");
    expect(await blobText(download.blobs[0]!)).toBe("Temporary page-only explanation");
    expect(screen.getByRole("textbox")).toHaveValue("Temporary page-only explanation");
    expect(screen.getAllByRole("status")[0]).toHaveTextContent("could not be read");
  });

  it("detects a different saved version before a new edit and preserves both versions for review", async () => {
    localStorage.setItem(key(), "Original");
    await mount();
    localStorage.setItem(key(), "Other tab's note");
    const writes = vi.spyOn(Storage.prototype, "setItem");
    edit("My new reasoning");
    edit("My refined reasoning");
    expect(writes).not.toHaveBeenCalled();
    expect(screen.getByRole("textbox")).toHaveValue("My refined reasoning");
    expect(screen.getByRole("region", { name: "Review the saved note" })).toHaveTextContent(
      "Other tab's note",
    );
    click("Use saved note");
    expect(screen.getByRole("textbox")).toHaveValue("Other tab's note");
    expect(writes).not.toHaveBeenCalled();
  });

  it("requires another review if the saved note changes again after the first review", async () => {
    localStorage.setItem(key(), "Initial");
    await mount();
    localStorage.setItem(key(), "First external edit");
    edit("My draft");
    localStorage.setItem(key(), "Second external edit");
    const writes = vi.spyOn(Storage.prototype, "setItem");
    click("Replace reviewed version with my text");
    expect(writes).not.toHaveBeenCalled();
    expect(screen.getByRole("region", { name: "Review the saved note" })).toHaveTextContent(
      "Second external edit",
    );
    expect(screen.getByRole("textbox")).toHaveValue("My draft");
    click("Replace reviewed version with my text");
    expect(localStorage.getItem(key())).toBe("My draft");
    expect(writes).toHaveBeenCalledTimes(1);
  });

  it("treats a note removed in another tab as a reviewable change rather than resurrecting it", async () => {
    localStorage.setItem(key(), "Initial saved note");
    await mount();
    localStorage.removeItem(key());
    edit("An unfinished revision");
    expect(localStorage.getItem(key())).toBeNull();
    expect(screen.getByRole("region", { name: "Review the saved note" })).toHaveTextContent(
      "No note is currently saved",
    );
    click("Use saved note");
    expect(screen.getByRole("textbox")).toHaveValue("");
    expect(localStorage.getItem(key())).toBeNull();
  });

  it("announces storage events without silently replacing the editor and ignores unrelated keys", async () => {
    localStorage.setItem(key(), "Initial saved note");
    await mount();
    localStorage.setItem(key(), "New note from another tab");
    fireEvent(window, new StorageEvent("storage", { key: "unrelated:key" }));
    expect(screen.queryByRole("region", { name: "Review the saved note" })).not.toBeInTheDocument();
    fireEvent(window, new StorageEvent("storage", { key: key() }));
    expect(screen.getByRole("textbox")).toHaveValue("Initial saved note");
    expect(screen.getByRole("status")).toHaveTextContent("Another saved version needs review");
    expect(screen.getByRole("region", { name: "Review the saved note" })).toHaveTextContent(
      "New note from another tab",
    );
  });

  it("does not write when another tab has already saved the identical draft", async () => {
    localStorage.setItem(key(), "Original");
    await mount();
    localStorage.setItem(key(), "Same new text");
    const writes = vi.spyOn(Storage.prototype, "setItem");
    edit("Same new text");
    expect(screen.getByRole("status")).toHaveTextContent("Saved locally");
    expect(writes).not.toHaveBeenCalled();
  });

  it("isolates lessons on client navigation and removes the previous lesson's listener", async () => {
    localStorage.setItem(key(), "Probability note");
    const other = "linear-algebra:vectors-and-scalars";
    localStorage.setItem(key(other), "Vector note");
    const remove = vi.spyOn(window, "removeEventListener");
    const view = await mount();
    await act(async () => {
      view.rerender(element(other));
    });
    expect(screen.getByRole("textbox")).toHaveValue("Vector note");
    expect(remove.mock.calls.some(([event]) => event === "storage")).toBe(true);
    edit("Vector revision");
    expect(localStorage.getItem(key())).toBe("Probability note");
    expect(localStorage.getItem(key(other))).toBe("Vector revision");
  });

  it("abandons a scheduled storage read when the editor is unmounted", async () => {
    const reads = vi.spyOn(Storage.prototype, "getItem");
    const view = render(element());
    view.unmount();
    await act(async () => {});
    expect(reads).not.toHaveBeenCalled();
  });

  it("loads only the new lesson when navigation replaces an editor before storage loads", async () => {
    const other = "calculus:functions-and-graphs";
    localStorage.setItem(key(other), "The actual destination note");
    const reads = vi.spyOn(Storage.prototype, "getItem");
    const view = render(element());
    view.rerender(element(other));
    await act(async () => {});
    expect(reads.mock.calls.map(([name]) => name)).toEqual([key(other)]);
    expect(screen.getByRole("textbox")).toHaveValue("The actual destination note");
  });

  it("survives StrictMode effect replay with one storage subscription and no initial write", async () => {
    localStorage.setItem(key(), "StrictMode note");
    const writes = vi.spyOn(Storage.prototype, "setItem");
    const reads = vi.spyOn(Storage.prototype, "getItem");
    const add = vi.spyOn(window, "addEventListener");
    await mount(<StrictMode>{element()}</StrictMode>);
    expect(reads).toHaveBeenCalledTimes(1);
    expect(add.mock.calls.filter(([name]) => name === "storage")).toHaveLength(1);
    expect(writes).not.toHaveBeenCalled();
    expect(screen.getByRole("textbox")).toHaveValue("StrictMode note");
  });

  it("returns focus to the editor when the focused reviewed-replacement control disappears", async () => {
    localStorage.setItem(key(), "Initial note");
    await mount();
    localStorage.setItem(key(), "Other tab's note");
    edit("My reviewed replacement");
    const button = screen.getByRole("button", { name: "Replace reviewed version with my text" });
    button.focus();
    fireEvent.click(button);
    expect(
      screen.queryByRole("button", { name: "Replace reviewed version with my text" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("textbox")).toHaveFocus();
    expect(screen.getByRole("textbox")).toHaveValue("My reviewed replacement");
    expect(localStorage.getItem(key())).toBe("My reviewed replacement");
  });

  it("returns focus to the editor when the focused use-saved control disappears", async () => {
    localStorage.setItem(key(), "Initial note");
    await mount();
    localStorage.setItem(key(), "Other tab's note");
    edit("My unsaved draft");
    const button = screen.getByRole("button", { name: "Use saved note" });
    button.focus();
    fireEvent.click(button);
    expect(screen.queryByRole("button", { name: "Use saved note" })).not.toBeInTheDocument();
    expect(screen.getByRole("textbox")).toHaveFocus();
    expect(screen.getByRole("textbox")).toHaveValue("Other tab's note");
  });

  it("returns focus to the editor when a focused storage retry successfully restores notes", async () => {
    localStorage.setItem(key(), "Existing note");
    const reads = vi.spyOn(Storage.prototype, "getItem").mockImplementationOnce(() => {
      throw new Error("Storage temporarily blocked");
    });
    await mount();
    reads.mockRestore();
    const button = screen.getByRole("button", { name: "Retry device storage" });
    button.focus();
    fireEvent.click(button);
    expect(screen.queryByRole("button", { name: "Retry device storage" })).not.toBeInTheDocument();
    expect(screen.getByRole("textbox")).toHaveFocus();
    expect(screen.getByRole("textbox")).toHaveValue("Existing note");
  });

  it("does not move focus during passive storage updates or an unfocused recovery activation", async () => {
    localStorage.setItem(key(), "Initial note");
    await mount(
      <>
        <button type="button">Other page control</button>
        {element()}
      </>,
    );
    const other = screen.getByRole("button", { name: "Other page control" });
    other.focus();
    localStorage.setItem(key(), "Saved elsewhere");
    fireEvent(window, new StorageEvent("storage", { key: key() }));
    expect(other).toHaveFocus();
    fireEvent.click(screen.getByRole("button", { name: "Use saved note" }));
    expect(other).toHaveFocus();
    expect(screen.getByRole("textbox")).toHaveValue("Saved elsewhere");
  });

  it("keeps focus on a recovery control when storage fails or the reviewed version changes again", async () => {
    localStorage.setItem(key(), "Initial note");
    await mount();
    localStorage.setItem(key(), "First external version");
    edit("My draft");
    const button = screen.getByRole("button", { name: "Replace reviewed version with my text" });
    button.focus();
    localStorage.setItem(key(), "Second external version");
    fireEvent.click(button);
    expect(button).toHaveFocus();
    expect(screen.getByRole("textbox")).toHaveValue("My draft");
    expect(localStorage.getItem(key())).toBe("Second external version");
    const reads = vi.spyOn(Storage.prototype, "getItem").mockImplementationOnce(() => {
      throw new Error("Storage temporarily blocked");
    });
    fireEvent.click(button);
    expect(button).toHaveFocus();
    expect(screen.getByRole("textbox")).toHaveValue("My draft");
    reads.mockRestore();
  });
});

describe("note recovery and accessible server rendering", async () => {
  it("downloads exact raw text, including legacy CRLF and Unicode, and releases its object URL", async () => {
    const text = "  λ proof\r\nSecond line <script>literal</script>  ";
    localStorage.setItem(key(), text);
    const download = downloads();
    await mount();
    click("Download notes");
    expect(await blobText(download.blobs[0]!)).toBe(text);
    expect(download.blobs[0]!.type).toBe("text/plain;charset=utf-8");
    expect(download.anchors).toEqual([
      { filename: "brainhub-notes-probability-sum-and-product-rules.txt", href: "blob:lesson-notes" },
    ]);
    expect(download.revoke).toHaveBeenCalledWith("blob:lesson-notes");
    expect(document.querySelectorAll("a[download]")).toHaveLength(0);
    expect(document.querySelector("script")).not.toBeInTheDocument();
  });

  it("preserves an oversized legacy note for recovery rather than truncating it on load", async () => {
    const text = "λ".repeat(4200) + " legacy tail ";
    localStorage.setItem(key(), text);
    const download = downloads();
    const writes = vi.spyOn(Storage.prototype, "setItem");
    await mount();
    expect(screen.getByRole("textbox")).toHaveValue(text);
    expect(screen.getByRole("textbox")).toHaveAttribute("maxlength", "4000");
    expect(screen.getByText(/existing note exceeds the editor limit/)).toBeInTheDocument();
    click("Download notes");
    expect(await blobText(download.blobs[0]!)).toBe(text);
    expect(writes).not.toHaveBeenCalled();
  });

  it("reports a failed download without changing text or falsely claiming it was prepared", async () => {
    const download = downloads();
    download.create.mockImplementationOnce(() => {
      throw new Error("Download blocked");
    });
    await mount();
    edit("Keep my exact draft");
    click("Download notes");
    expect(screen.getByRole("alert")).toHaveTextContent("Download failed");
    expect(screen.getByRole("textbox")).toHaveValue("Keep my exact draft");
    expect(screen.queryByText(/download prepared/)).not.toBeInTheDocument();
    click("Download notes");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByText(/Notes download prepared/)).toBeInTheDocument();
  });

  it("associates visible labels, status and counts with distinct editor instances", async () => {
    await mount(
      <>
        {element()}
        {element("calculus:functions-and-graphs")}
      </>,
    );
    const editors = screen.getAllByRole("textbox", { name: "Personal lesson notes" });
    expect(editors).toHaveLength(2);
    expect(editors[0]!.id).not.toBe(editors[1]!.id);
    for (const editor of editors) {
      const targets = editor.getAttribute("aria-describedby")!.split(" ");
      expect(targets).toHaveLength(3);
      expect(targets.every((id) => document.getElementById(id))).toBe(true);
    }
    for (const button of screen.getAllByRole("button")) expect(button).toHaveClass("min-h-11");
    for (const status of screen.getAllByRole("status")) expect(status).toHaveAttribute("aria-atomic", "true");
  });

  it("renders a stable disabled preview on the server and hydrates existing notes without mismatch", async () => {
    localStorage.setItem(key(), "Saved before hydration");
    const reads = vi.spyOn(Storage.prototype, "getItem");
    const container = document.createElement("div");
    container.innerHTML = renderToString(element());
    expect(reads).not.toHaveBeenCalled();
    expect(within(container).getByRole("textbox")).toBeDisabled();
    document.body.appendChild(container);
    const errors: unknown[] = [];
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    let root: ReturnType<typeof hydrateRoot> | undefined;
    try {
      await act(async () => {
        root = hydrateRoot(container, element(), { onRecoverableError: (error) => errors.push(error) });
      });
      expect(within(container).getByRole("textbox")).toHaveValue("Saved before hydration");
      expect(within(container).getByRole("textbox")).toBeEnabled();
      expect(errors).toEqual([]);
      expect(consoleError).not.toHaveBeenCalled();
    } finally {
      await act(async () => {
        root?.unmount();
      });
      container.remove();
    }
  });
});
