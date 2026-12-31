/** Fixed public real-analysis experiments and metadata-safe route selection. */
export type SequenceLabMode = "certificates" | "branches" | "series";
export type SeriesFamily = "geometric" | "telescoping" | "alternating" | "grandi";
export type CertificateInput = {
  center: string;
  coefficient: string;
  scale: string;
  offset: string;
  epsilon: string;
  index: string;
};
export type PeriodicInput = {
  bases: string[];
  coefficient: string;
  prefix: string;
  tail: string;
  branch: string;
  selected: string;
};
export type SeriesInput = {
  family: SeriesFamily;
  coefficient: string;
  ratio: string;
  start: string;
  terms: string;
  epsilon: string;
};
export const CERTIFICATE_PRESETS = [
  {
    name: "Strict error versus an unattained supremum",
    center: "2",
    coefficient: "4",
    scale: "1",
    offset: "0",
    epsilon: "1/8",
    index: "32",
  },
  {
    name: "Increasing from below",
    center: "-1",
    coefficient: "-3",
    scale: "2",
    offset: "1",
    epsilon: "1/20",
    index: "30",
  },
  {
    name: "A shifted positive denominator",
    center: "5",
    coefficient: "2",
    scale: "3",
    offset: "-2",
    epsilon: "1/10",
    index: "7",
  },
  {
    name: "A constant sequence",
    center: "-2",
    coefficient: "0",
    scale: "1",
    offset: "0",
    epsilon: "1/100",
    index: "1",
  },
] as const;
export const PERIODIC_PRESETS = [
  {
    name: "Three recurring branches",
    bases: ["-2", "3", "0"],
    coefficient: "2",
    prefix: "12",
    tail: "8",
    branch: "2",
    selected: "3",
  },
  {
    name: "Equal branches still converge",
    bases: ["1/2", "1/2"],
    coefficient: "-3",
    prefix: "12",
    tail: "5",
    branch: "1",
    selected: "4",
  },
  {
    name: "A periodic sequence without an error term",
    bases: ["-1", "2"],
    coefficient: "0",
    prefix: "10",
    tail: "6",
    branch: "2",
    selected: "3",
  },
] as const;
export const DEFAULT_SERIES: SeriesInput = {
  family: "geometric",
  coefficient: "2",
  ratio: "-1/3",
  start: "3",
  terms: "6",
  epsilon: "1/20",
};
export function sequenceModeForTopic(topic: unknown): SequenceLabMode {
  if (topic === "subsequences-and-bolzano-weierstrass" || topic === "limsup-and-liminf") return "branches";
  if (topic === "series-and-absolute-convergence" || topic === "rearrangements-and-summability")
    return "series";
  return "certificates";
}
