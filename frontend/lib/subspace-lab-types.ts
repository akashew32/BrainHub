/** Public teaching presets and route selection. No assessment or owned-data fields. */
export type SubspaceInput = {
  dimension: number;
  generators: string[][];
  otherGenerators: string[][];
  target: string[];
};
export const SUBSPACE_PRESETS = [
  {
    name: "Redundant generators in a plane",
    dimension: 3,
    generators: [
      ["1", "0", "1"],
      ["0", "1", "1"],
      ["1", "1", "2"],
    ],
    otherGenerators: [["0", "0", "1"]],
    target: ["2", "-1", "1"],
  },
  {
    name: "A target outside the span",
    dimension: 3,
    generators: [
      ["1", "0", "1"],
      ["0", "1", "1"],
    ],
    otherGenerators: [["0", "0", "1"]],
    target: ["1", "1", "0"],
  },
  {
    name: "Overlapping coordinate planes",
    dimension: 3,
    generators: [
      ["1", "0", "0"],
      ["0", "1", "0"],
    ],
    otherGenerators: [
      ["0", "1", "0"],
      ["0", "0", "1"],
    ],
    target: ["2", "3", "4"],
  },
  {
    name: "Fractional basis coordinates",
    dimension: 2,
    generators: [
      ["1/2", "1/3"],
      ["1", "-1"],
    ],
    otherGenerators: [],
    target: ["1", "0"],
  },
  {
    name: "Only the zero vector",
    dimension: 2,
    generators: [["0", "0"]],
    otherGenerators: [],
    target: ["0", "0"],
  },
  {
    name: "The empty spanning family",
    dimension: 2,
    generators: [],
    otherGenerators: [["0", "1"]],
    target: ["0", "1"],
  },
  {
    name: "Four coordinates and a common line",
    dimension: 4,
    generators: [
      ["1", "0", "0", "1"],
      ["0", "1", "0", "1"],
      ["1", "1", "0", "2"],
    ],
    otherGenerators: [
      ["0", "0", "1", "0"],
      ["1", "0", "0", "1"],
    ],
    target: ["1", "2", "3", "3"],
  },
] as const;

export function subspacePresetForTopic(topic: unknown): number {
  if (typeof topic !== "string") return 0;
  switch (topic) {
    case "vector-space-axioms":
      return 4;
    case "span-and-linear-independence":
      return 1;
    case "bases-and-dimension":
      return 3;
    case "direct-sums-and-quotient-spaces":
      return 2;
    default:
      return 0;
  }
}

export function subspacePreset(index: number): SubspaceInput {
  const item =
    SUBSPACE_PRESETS[Number.isInteger(index) && index >= 0 && index < SUBSPACE_PRESETS.length ? index : 0];
  return {
    dimension: item.dimension,
    generators: item.generators.map((column) => [...column]),
    otherGenerators: item.otherGenerators.map((column) => [...column]),
    target: [...item.target],
  };
}
