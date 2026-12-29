import type { NotebookAttempt } from "@/lib/curriculum";

/** Comparison is descriptive only: saved JSON values are never regraded. */
function canonical(value: unknown, seen = new Set<object>(), depth = 0): string | null {
  if (depth > 40) return null;
  if (value === null) return "null";
  if (typeof value === "string" || typeof value === "boolean") return JSON.stringify(value);
  if (typeof value === "number") return Number.isFinite(value) ? JSON.stringify(value) : null;
  if (typeof value !== "object" || seen.has(value)) return null;
  const prototype = Object.getPrototypeOf(value);
  if (!Array.isArray(value) && prototype !== Object.prototype && prototype !== null) return null;
  seen.add(value);
  try {
    if (Array.isArray(value)) {
      const items = Array.from(value, (entry) => canonical(entry, seen, depth + 1));
      return items.some((item) => item === null) ? null : `[${items.join(",")}]`;
    }
    const record = value as Record<string, unknown>;
    const fields = Object.keys(record)
      .sort()
      .map((key) => {
        const encoded = canonical(record[key], seen, depth + 1);
        return encoded === null ? null : `${JSON.stringify(key)}:${encoded}`;
      });
    return fields.some((field) => field === null) ? null : `{${fields.join(",")}}`;
  } finally {
    seen.delete(value);
  }
}

export type SavedAnswerDisplay = { text: string; description: string; available: boolean };
export function displaySavedAnswer(value: unknown): SavedAnswerDisplay {
  if (value === undefined)
    return { text: "No answer recorded", description: "Saved answer unavailable", available: false };
  if (canonical(value) === null)
    return {
      text: "Saved value cannot be displayed",
      description: "Unsupported saved value",
      available: false,
    };
  if (typeof value === "string")
    return {
      text: value,
      description:
        value.length === 0
          ? "Empty text answer"
          : value.trim().length === 0
            ? "Whitespace-only text answer · spacing preserved"
            : "Text answer · spacing preserved",
      available: true,
    };
  return { text: JSON.stringify(value, null, 2), description: "Saved JSON value", available: true };
}

export function attemptComparisonScope(roadmapSlug: string, questionId: string): string {
  return JSON.stringify([roadmapSlug, questionId]);
}

/** Only an unambiguous identifier from the currently loaded owned history is selectable. */
export function loadedComparisonAttempts(attempts: readonly NotebookAttempt[]): NotebookAttempt[] {
  const counts = new Map<number, number>();
  for (const attempt of attempts)
    if (Number.isSafeInteger(attempt.attempt_id) && attempt.attempt_id > 0)
      counts.set(attempt.attempt_id, (counts.get(attempt.attempt_id) ?? 0) + 1);
  return attempts.filter((attempt) => counts.get(attempt.attempt_id) === 1);
}

export function formatAttemptDate(value: string): string {
  const fractionPattern = /\.(\d+)(?=(?:Z|[+-]\d{2}:?\d{2})?$)/i;
  const fraction = fractionPattern.exec(value)?.[1];
  const parseable = fraction
    ? value.replace(fractionPattern, `.${fraction.slice(0, 3).padEnd(3, "0")}`)
    : value;
  const date = new Date(/(?:Z|[+-]\d{2}:?\d{2})$/i.test(parseable) ? parseable : `${parseable}Z`);
  if (!Number.isFinite(date.getTime())) return "Saved date unavailable (UTC)";
  // A saved Python timestamp can retain microseconds beyond Date's millisecond
  // precision. Offset conversion changes the whole seconds, not that fraction.
  const whole = date.toISOString().split(".")[0]!.replace("T", " ");
  return `${whole}${fraction ? `.${fraction}` : ""} UTC`;
}
export function savedAssistance(attempt: Pick<NotebookAttempt, "assistance" | "hints_used">): string {
  const count = attempt.hints_used;
  const hints =
    count === null ? "Hint count untracked" : `${count} ${count === 1 ? "hint" : "hints"} recorded`;
  return `${attempt.assistance === "independent" ? "Independent work recorded" : attempt.assistance === "assisted" ? "Hint-assisted work recorded" : "Assistance untracked"} · ${hints}`;
}

export type AttemptComparison =
  | { state: "choose" | "same" | "unavailable" }
  | {
      state: "ready";
      first: NotebookAttempt;
      second: NotebookAttempt;
      promptChanged: boolean;
      conceptChanged: boolean;
      expectedAnswer: "same" | "different" | "unavailable";
      solutionChanged: boolean;
      proofFeedbackChanged: boolean;
      bothIndependent: boolean;
    };

export function compareLoadedAttempts(
  attempts: readonly NotebookAttempt[],
  firstId: string,
  secondId: string,
): AttemptComparison {
  if (!firstId || !secondId) return { state: "choose" };
  if (firstId === secondId) return { state: "same" };
  const loaded = loadedComparisonAttempts(attempts);
  const first = loaded.find((attempt) => String(attempt.attempt_id) === firstId);
  const second = loaded.find((attempt) => String(attempt.attempt_id) === secondId);
  if (!first || !second) return { state: "unavailable" };
  const a = canonical(first.expected_answer),
    b = canonical(second.expected_answer);
  return {
    state: "ready",
    first,
    second,
    promptChanged: first.prompt !== second.prompt,
    conceptChanged: first.concept !== second.concept,
    expectedAnswer: a === null || b === null ? "unavailable" : a === b ? "same" : "different",
    solutionChanged: first.solution !== second.solution,
    proofFeedbackChanged:
      first.proof_details === undefined && second.proof_details === undefined
        ? false
        : canonical(first.proof_details) !== canonical(second.proof_details),
    bothIndependent:
      first.assistance === "independent" &&
      first.hints_used === 0 &&
      second.assistance === "independent" &&
      second.hints_used === 0,
  };
}
