/** Public experiment metadata only; no private questions, answers or owned data. */
import { CONSTRAINED_COUNTING_TOPIC_MODES } from "@/lib/roadmap-exploration-connections";

export const CONSTRAINED_COUNTING_MODES = ["compositions", "incidences", "pigeonhole"] as const;
export type ConstrainedCountingMode = (typeof CONSTRAINED_COUNTING_MODES)[number];
export const COUNT_ENTRY_LENGTH = 12;
export const COUNT_PREDICTION_LENGTH = 28;
export const COUNT_MAX_BOXES = 6;
export const COUNT_MODE_INFO: Record<
  ConstrainedCountingMode,
  { title: string; prediction: string; reflection: string }
> = {
  compositions: {
    title: "Bounded labeled allocations",
    prediction: "Predict the number of feasible allocation vectors (optional)",
    reflection: "Why do the shifted-capacity dynamic program and inclusion–exclusion count the same vectors?",
  },
  incidences: {
    title: "Marked-subset double counting",
    prediction: "Predict the number of marked-subset incidences (optional)",
    reflection:
      "Which objects are counted once by the marked label and once by the subset's marked membership?",
  },
  pigeonhole: {
    title: "Sharp capacity thresholds",
    prediction: "Predict the least object count forcing a capacity violation (optional)",
    reflection: "What proves the universal threshold, and what smaller allocation proves it is least?",
  },
};

export function constrainedCountingModeForTopic(topic: unknown): ConstrainedCountingMode {
  if (typeof topic !== "string") return "compositions";
  return CONSTRAINED_COUNTING_TOPIC_MODES.find((entry) => entry.topic === topic)?.mode ?? "compositions";
}

export function constrainedCountingDefaults() {
  return {
    compositions: {
      total: "9",
      boxes: 4,
      lower: ["1", "0", "2", "0", "0", "0"],
      upper: ["4", "5", "4", "3", "0", "0"],
    },
    incidences: { universe: "7", subsetSize: "3", marked: "2" },
    pigeonhole: { objects: "7", boxes: 3, capacities: ["2", "1", "4", "0", "0", "0"] },
  };
}
