export const MAX_PROBABILITY_ATOMS = 12;

export type ProbabilityAtom = {
  id: string;
  label: string;
  weight: string;
  inA: boolean;
  inB: boolean;
};
export type ExactProbabilityValue = {
  numerator: string;
  denominator: string;
  exact: string;
  approximate: number;
};
export type ConditionalProbability =
  { defined: true; value: ExactProbabilityValue } | { defined: false; reason: string };
export type ProbabilityRegion = {
  id: "both" | "a-only" | "b-only" | "neither";
  label: string;
  weight: ExactProbabilityValue;
  probability: ExactProbabilityValue;
};
export type FiniteProbabilityResult =
  | { ok: false; error: string }
  | {
      ok: true;
      totalWeight: ExactProbabilityValue;
      atoms: Array<ProbabilityAtom & { probability: ExactProbabilityValue }>;
      regions: ProbabilityRegion[];
      a: ExactProbabilityValue;
      b: ExactProbabilityValue;
      intersection: ExactProbabilityValue;
      union: ExactProbabilityValue;
      notA: ExactProbabilityValue;
      notB: ExactProbabilityValue;
      aGivenB: ConditionalProbability;
      bGivenA: ConditionalProbability;
      product: ExactProbabilityValue;
      independent: boolean;
      conditionedOnB: Array<{
        id: string;
        label: string;
        inA: boolean;
        probability: ExactProbabilityValue;
      }>;
    };

type Rational = { n: bigint; d: bigint };
const ZERO: Rational = { n: 0n, d: 1n };
function gcd(a: bigint, b: bigint): bigint {
  while (b !== 0n) [a, b] = [b, a % b];
  return a;
}
function rational(n: bigint, d: bigint): Rational {
  const divisor = gcd(n, d);
  return { n: n / divisor, d: d / divisor };
}
function add(a: Rational, b: Rational) {
  return rational(a.n * b.d + b.n * a.d, a.d * b.d);
}
function multiply(a: Rational, b: Rational) {
  return rational(a.n * b.n, a.d * b.d);
}
function divide(a: Rational, b: Rational) {
  if (b.n === 0n) throw new Error("A probability denominator cannot be zero.");
  return rational(a.n * b.d, a.d * b.n);
}
function exact(value: Rational): ExactProbabilityValue {
  return {
    numerator: String(value.n),
    denominator: String(value.d),
    exact: value.d === 1n ? String(value.n) : `${value.n}/${value.d}`,
    approximate: Number(value.n) / Number(value.d),
  };
}
function weight(source: string): Rational {
  if (typeof source !== "string" || source.length > 32)
    throw new Error(
      "Use a nonnegative weight: a decimal with at most six decimal places or an integer fraction.",
    );
  const trimmed = source.trim();
  let parsed: Rational;
  const fraction = /^(\d{1,9})\s*\/\s*(\d{1,9})$/.exec(trimmed);
  if (fraction) {
    const denominator = BigInt(fraction[2]!);
    if (denominator === 0n) throw new Error("A weight fraction must have a positive denominator.");
    parsed = rational(BigInt(fraction[1]!), denominator);
  } else if (/^(?:\d{1,7}(?:\.\d{1,6})?|\.\d{1,6})$/.test(trimmed)) {
    const [whole = "", fractional = ""] = trimmed.split(".");
    parsed = rational(BigInt(`${whole || "0"}${fractional}`), 10n ** BigInt(fractional.length));
  } else {
    throw new Error(
      "Use a nonnegative weight: a decimal with at most six decimal places or an integer fraction.",
    );
  }
  if (parsed.n > 1_000_000n * parsed.d) throw new Error("Each weight must be at most 1,000,000.");
  return parsed;
}

/** Exact decimal/fraction parsing. Partial input is deliberately invalid, never coerced to zero. */
export function parseAtomWeight(source: string): ExactProbabilityValue {
  return exact(weight(source));
}
export function parseProbabilityPrediction(source: string): ExactProbabilityValue {
  const parsed = weight(source);
  if (parsed.n > parsed.d) throw new Error("A probability prediction must be between 0 and 1.");
  return exact(parsed);
}

/** Pure, bounded finite model. Weights need not sum to one; all normalization is exact. */
export function evaluateFiniteProbability(atoms: readonly ProbabilityAtom[]): FiniteProbabilityResult {
  if (!Array.isArray(atoms) || atoms.length < 1 || atoms.length > MAX_PROBABILITY_ATOMS)
    return {
      ok: false,
      error: `Use between 1 and ${MAX_PROBABILITY_ATOMS} distinct outcomes.`,
    };
  try {
    const ids = new Set<string>();
    const labels = new Set<string>();
    const weights = atoms.map((atom) => {
      if (
        !atom ||
        typeof atom.id !== "string" ||
        !atom.id.trim() ||
        ids.has(atom.id) ||
        typeof atom.label !== "string" ||
        !atom.label.trim() ||
        atom.label.length > 60 ||
        labels.has(atom.label.trim()) ||
        typeof atom.inA !== "boolean" ||
        typeof atom.inB !== "boolean"
      )
        throw new Error(
          "Give every outcome a distinct nonempty name (up to 60 characters) and event memberships.",
        );
      ids.add(atom.id);
      labels.add(atom.label.trim());
      return weight(atom.weight);
    });
    const total = weights.reduce(add, ZERO);
    if (total.n === 0n)
      return {
        ok: false,
        error: "Total weight must be positive. An all-zero sample space cannot be normalized.",
      };
    const sum = (matches: (atom: ProbabilityAtom) => boolean) =>
      weights.reduce((value, next, index) => (matches(atoms[index]!) ? add(value, next) : value), ZERO);
    const a = sum((atom) => atom.inA);
    const b = sum((atom) => atom.inB);
    const intersection = sum((atom) => atom.inA && atom.inB);
    const normalizedA = divide(a, total);
    const normalizedB = divide(b, total);
    const normalizedIntersection = divide(intersection, total);
    const product = multiply(normalizedA, normalizedB);
    const conditional = (denominator: Rational, event: "A" | "B"): ConditionalProbability =>
      denominator.n === 0n
        ? {
            defined: false,
            reason: `P(${event}) = 0, so conditioning on ${event} is undefined in this finite model.`,
          }
        : { defined: true, value: exact(divide(intersection, denominator)) };
    const definitions = [
      {
        id: "both" as const,
        label: "A ∩ B",
        matches: (atom: ProbabilityAtom) => atom.inA && atom.inB,
      },
      {
        id: "a-only" as const,
        label: "A only",
        matches: (atom: ProbabilityAtom) => atom.inA && !atom.inB,
      },
      {
        id: "b-only" as const,
        label: "B only",
        matches: (atom: ProbabilityAtom) => !atom.inA && atom.inB,
      },
      {
        id: "neither" as const,
        label: "Neither A nor B",
        matches: (atom: ProbabilityAtom) => !atom.inA && !atom.inB,
      },
    ];
    return {
      ok: true,
      totalWeight: exact(total),
      atoms: atoms.map((atom, index) => ({
        ...atom,
        probability: exact(divide(weights[index]!, total)),
      })),
      regions: definitions.map((region) => {
        const regionWeight = sum(region.matches);
        return {
          id: region.id,
          label: region.label,
          weight: exact(regionWeight),
          probability: exact(divide(regionWeight, total)),
        };
      }),
      a: exact(normalizedA),
      b: exact(normalizedB),
      intersection: exact(normalizedIntersection),
      union: exact(
        divide(
          sum((atom) => atom.inA || atom.inB),
          total,
        ),
      ),
      notA: exact(
        divide(
          sum((atom) => !atom.inA),
          total,
        ),
      ),
      notB: exact(
        divide(
          sum((atom) => !atom.inB),
          total,
        ),
      ),
      aGivenB: conditional(b, "B"),
      bGivenA: conditional(a, "A"),
      product: exact(product),
      independent: normalizedIntersection.n === product.n && normalizedIntersection.d === product.d,
      conditionedOnB:
        b.n === 0n
          ? []
          : atoms.flatMap((atom, index) =>
              atom.inB
                ? [
                    {
                      id: atom.id,
                      label: atom.label,
                      inA: atom.inA,
                      probability: exact(divide(weights[index]!, b)),
                    },
                  ]
                : [],
            ),
    };
  } catch (problem) {
    return {
      ok: false,
      error: problem instanceof Error ? problem.message : "The finite model is invalid.",
    };
  }
}

type ProbabilityPreset = {
  id: string;
  label: string;
  description: string;
  aLabel: string;
  bLabel: string;
  atoms: ProbabilityAtom[];
};
function fourRegions(
  weights: readonly [string, string, string, string],
  labels?: readonly [string, string, string, string],
): ProbabilityAtom[] {
  return weights.map((value, index) => ({
    id: `region-${index}`,
    label: labels?.[index] ?? ["Both", "A only", "B only", "Neither"][index]!,
    weight: value,
    inA: index < 2,
    inB: index === 0 || index === 2,
  }));
}
export const PROBABILITY_PRESETS: readonly ProbabilityPreset[] = [
  {
    id: "independent",
    label: "Independent weighted events",
    description:
      "Weights 1, 3, 2 and 6 give P(A) = 1/3 and P(B) = 1/4. Test independence even though the outcomes are not equally likely.",
    aLabel: "Event A",
    bLabel: "Event B",
    atoms: fourRegions(["1", "3", "2", "6"]),
  },
  {
    id: "dependent",
    label: "Evidence changes the probability",
    description:
      "A and B each contain half of the total weight, but their overlap is heavier than independence would require. Compare P(A | B) with P(A).",
    aLabel: "Event A",
    bLabel: "Event B",
    atoms: fourRegions(["3", "1", "1", "3"]),
  },
  {
    id: "disjoint",
    label: "Disjoint is different from independent",
    description:
      "Roll a fair six-sided die. A means a result below 3; B means a result above 4. These positive-probability events cannot happen together.",
    aLabel: "A: result below 3",
    bLabel: "B: result above 4",
    atoms: Array.from({ length: 6 }, (_, index) => ({
      id: `die-${index + 1}`,
      label: `Die ${index + 1}`,
      weight: "1",
      inA: index < 2,
      inB: index > 3,
    })),
  },
  {
    id: "rare-evidence",
    label: "Rare defects and an inspection flag",
    description:
      "In a fictional batch of 1,000 items, 10 are defective. Inspection flags 9 defective and 99 sound items. Compare the chance of a flag given a defect with the chance of a defect given a flag.",
    aLabel: "A: defective",
    bLabel: "B: inspection flag",
    atoms: fourRegions(
      ["9", "1", "99", "891"],
      ["Defective and flagged", "Defective, not flagged", "Sound and flagged", "Sound, not flagged"],
    ),
  },
  {
    id: "zero-evidence",
    label: "Conditioning on zero probability",
    description:
      "B contains only zero-weight outcomes. The event is present as a set, but P(B) is zero. Conditional probability on B cannot be formed.",
    aLabel: "Event A",
    bLabel: "B: zero-weight evidence",
    atoms: fourRegions(["0", "2", "0", "3"]),
  },
];

export function probabilityPresetForTopic(topic: unknown) {
  if (topic === "conditional-probability") return "dependent";
  if (topic === "bayes-theorem-and-odds") return "rare-evidence";
  return "independent";
}
export function probabilityPreset(id: unknown): ProbabilityPreset {
  const preset = PROBABILITY_PRESETS.find((candidate) => candidate.id === id) ?? PROBABILITY_PRESETS[0]!;
  return { ...preset, atoms: preset.atoms.map((atom) => ({ ...atom })) };
}
