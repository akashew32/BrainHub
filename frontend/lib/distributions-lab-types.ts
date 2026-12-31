/** Public finite experiments; never import private questions or owned learning data. */
export type DistributionInput = { id: string; value: string; weight: string };
export const DISTRIBUTION_MAX_ROWS = 12;
export const DISTRIBUTION_PRESETS = [
  {
    id: "signed",
    label: "Signed payoffs",
    rows: [
      ["-1", "1"],
      ["0", "2"],
      ["2", "1"],
    ],
  },
  {
    id: "merged",
    label: "Two records, one numerical value",
    rows: [
      ["0", "1"],
      ["1/2", "1"],
      ["0.5", "2"],
      ["2", "0"],
    ],
  },
  {
    id: "squared",
    label: "Squaring merges two branches",
    rows: [
      ["-1", "1"],
      ["0", "1"],
      ["1", "1"],
    ],
  },
  {
    id: "indicator",
    label: "An event indicator",
    rows: [
      ["0", "3"],
      ["1", "1"],
    ],
  },
  { id: "constant", label: "A constant random variable", rows: [["3", "2"]] },
] as const;
export function distributionPreset(id: unknown): { id: string; rows: DistributionInput[] } {
  const preset = DISTRIBUTION_PRESETS.find((item) => item.id === id) ?? DISTRIBUTION_PRESETS[0];
  return {
    id: preset.id,
    rows: preset.rows.map(([value, weight], i) => ({ id: `preset-${i}`, value, weight })),
  };
}
export function distributionPresetForTopic(topic: unknown) {
  if (topic === "pmfs-and-cdfs") return "merged";
  if (topic === "expectation-and-tail-sum-formulas") return "squared";
  if (
    topic === "indicators-and-linearity-of-expectation" ||
    topic === "probability-generating-functions" ||
    topic === "bernoulli-binomial-geometric-and-poisson-laws"
  )
    return "indicator";
  return "signed";
}
