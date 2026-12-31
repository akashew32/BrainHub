/** Exact finite public constructions. This is not an assessment allocator or grader. */
import {
  COUNT_ENTRY_LENGTH,
  COUNT_MAX_BOXES,
  COUNT_PREDICTION_LENGTH,
} from "@/lib/constrained-counting-lab-types";

export const COUNT_WITNESS_LIMIT = 20;
const MAX_BITS = 256;
const MAX_OPERATIONS = 30_000;
export class ConstrainedCountingError extends RangeError {
  constructor(
    message: string,
    readonly field?: string,
  ) {
    super(message);
  }
}
export type CompositionInput = {
  total: string;
  bounds: readonly { lower: string; upper: string }[];
};
export type IncidenceInput = { universe: string; subsetSize: string; marked: string };
export type CapacityInput = { objects: string; capacities: readonly string[] };
export type CompositionResult = {
  mode: "compositions";
  total: number;
  bounds: { lower: number; upper: number }[];
  lowerSum: number;
  translatedTotal: number;
  emptyRange: number | null;
  count: string;
  dpCount: string | null;
  inclusionCount: string | null;
  prefixCounts: string[];
  terms: {
    boxes: number[];
    shift: number;
    remaining: number;
    sign: "+" | "−";
    count: string;
    signedCount: string;
  }[];
  witnesses: number[][];
  sampleComplete: boolean;
};
export type IncidenceResult = {
  mode: "incidences";
  universe: number;
  subsetSize: number;
  marked: number;
  count: string;
  markFirstCount: string;
  subsetFirstCount: string;
  rows: { markedInside: number; subsets: string; incidences: string }[];
  witnesses: { subset: number[]; markedLabel: number; markedInside: number }[];
  sampleComplete: boolean;
};
export type CapacityResult = {
  mode: "pigeonhole";
  objects: number;
  capacities: number[];
  capacitySum: number;
  count: string;
  justBelow: number[];
  forced: boolean;
  avoidingLoadCount: string;
  inspectedAvoiding: number[] | null;
  inspectedViolation: number[] | null;
};
export type ConstrainedCountingResult = CompositionResult | IncidenceResult | CapacityResult;
export type CountPrediction = { kind: "omitted" } | { kind: "compared"; raw: string; agrees: boolean };

function whole(raw: string, maximum: number, field: string): number {
  if (typeof raw !== "string" || raw.length > COUNT_ENTRY_LENGTH || !/^\d{1,3}$/.test(raw.trim()))
    throw new ConstrainedCountingError(
      `Use a complete nonnegative integer from 0 through ${maximum}, with at most three digits.`,
      field,
    );
  const value = Number(raw.trim());
  if (value > maximum) throw new ConstrainedCountingError(`Use a value from 0 through ${maximum}.`, field);
  return value;
}
function boxes(value: unknown, field: string): void {
  if (!Array.isArray(value) || value.length < 1 || value.length > COUNT_MAX_BOXES)
    throw new ConstrainedCountingError("Use one through six labeled positions.", field);
}
function arithmetic() {
  let operations = 0;
  function tick() {
    if (++operations > MAX_OPERATIONS)
      throw new ConstrainedCountingError(
        "This experiment exceeds the bounded calculation budget. Use a smaller example; your entries are unchanged.",
      );
  }
  function exact(value: bigint): bigint {
    tick();
    if ((value < 0n ? -value : value).toString(2).length > MAX_BITS)
      throw new ConstrainedCountingError(
        "This exact count exceeds the arithmetic budget. Use a smaller example; your entries are unchanged.",
      );
    return value;
  }
  function choose(n: number, r: number): bigint {
    if (n < 0 || r < 0 || r > n) return 0n;
    let value = 1n;
    const size = Math.min(r, n - r);
    for (let index = 1; index <= size; index++) {
      const numerator = exact(value * BigInt(n - size + index));
      const denominator = BigInt(index);
      if (numerator % denominator !== 0n)
        throw new ConstrainedCountingError("The exact binomial consistency check failed.");
      value = exact(numerator / denominator);
    }
    return value;
  }
  function convolve(previous: readonly bigint[], cap: number, total: number): bigint[] {
    let window = 0n;
    return Array.from({ length: total + 1 }, (_, sum) => {
      window = exact(window + previous[sum]);
      if (sum > cap) window = exact(window - previous[sum - cap - 1]);
      return window;
    });
  }
  function dynamic(caps: readonly number[], total: number) {
    if (total < 0) return { count: 0n, rows: [] as bigint[][] };
    const initial: bigint[] = Array.from({ length: total + 1 }, (_, sum) => (sum === 0 ? 1n : 0n));
    const rows: bigint[][] = [initial];
    for (const cap of caps) rows.push(convolve(rows.at(-1)!, cap, total));
    return { count: rows.at(-1)![total], rows };
  }
  return { tick, exact, choose, convolve, dynamic };
}

export function compareCountPrediction(raw: string, answer: string): CountPrediction {
  if (typeof raw !== "string" || raw.length > COUNT_PREDICTION_LENGTH)
    throw new ConstrainedCountingError(
      "Leave the prediction blank or enter a whole nonnegative count with at most 24 digits.",
      "prediction",
    );
  if (!raw.trim()) return { kind: "omitted" };
  if (!/^\d{1,24}$/.test(raw.trim()))
    throw new ConstrainedCountingError(
      "Leave the prediction blank or enter a whole nonnegative count with at most 24 digits.",
      "prediction",
    );
  return { kind: "compared", raw, agrees: BigInt(raw.trim()) === BigInt(answer) };
}

export function analyzeBoundedCompositions(input: CompositionInput): CompositionResult {
  const total = whole(input?.total, 120, "composition-total");
  boxes(input?.bounds, "composition-boxes");
  const bounds = Array.from(input.bounds, (bound, index) => {
    if (!bound || typeof bound !== "object")
      throw new ConstrainedCountingError(
        "Every labeled position needs its own lower and upper integer bounds.",
        "composition-boxes",
      );
    return {
      lower: whole(bound.lower, 120, `composition-lower-${index}`),
      upper: whole(bound.upper, 120, `composition-upper-${index}`),
    };
  });
  const lowerSum = bounds.reduce((sum, bound) => sum + bound.lower, 0);
  const translatedTotal = total - lowerSum;
  const empty = bounds.findIndex(({ lower, upper }) => lower > upper);
  if (empty >= 0)
    return {
      mode: "compositions",
      total,
      bounds,
      lowerSum,
      translatedTotal,
      emptyRange: empty + 1,
      count: "0",
      dpCount: null,
      inclusionCount: null,
      prefixCounts: [],
      terms: [],
      witnesses: [],
      sampleComplete: true,
    };
  const { exact, choose, dynamic, convolve, tick } = arithmetic();
  const caps = bounds.map(({ lower, upper }) => upper - lower);
  const dp = dynamic(caps, translatedTotal);
  let inclusion = 0n;
  const terms = Array.from({ length: 2 ** caps.length }, (_, mask) => {
    const selected = caps.map((_, index) => index).filter((index) => Boolean(mask & (1 << index)));
    const shift = selected.reduce((sum, index) => sum + caps[index] + 1, 0);
    const remaining = translatedTotal - shift;
    const value = remaining < 0 ? 0n : choose(remaining + caps.length - 1, caps.length - 1);
    const signed = selected.length % 2 === 0 ? value : -value;
    inclusion = exact(inclusion + signed);
    return {
      boxes: selected.map((index) => index + 1),
      shift,
      remaining,
      sign: selected.length % 2 === 0 ? ("+" as const) : ("−" as const),
      count: String(value),
      signedCount: String(signed),
    };
  });
  if (inclusion !== dp.count || inclusion < 0n)
    throw new ConstrainedCountingError(
      "The two exact counting methods disagreed. Try a preset; your entries are unchanged.",
    );
  const witnesses: number[][] = [];
  if (dp.count > 0n) {
    const suffix: bigint[][] = Array.from({ length: caps.length + 1 }, () => []);
    suffix[caps.length] = Array.from({ length: translatedTotal + 1 }, (_, sum) => (sum === 0 ? 1n : 0n));
    for (let index = caps.length - 1; index >= 0; index--)
      suffix[index] = convolve(suffix[index + 1], caps[index], translatedTotal);
    function visit(index: number, rest: number, prefix: number[]) {
      tick();
      if (witnesses.length === COUNT_WITNESS_LIMIT) return;
      if (index === caps.length) {
        if (rest === 0) witnesses.push(prefix.map((value, i) => value + bounds[i].lower));
        return;
      }
      for (let value = 0; value <= Math.min(caps[index], rest); value++) {
        tick();
        if (suffix[index + 1][rest - value] === 0n) continue;
        visit(index + 1, rest - value, [...prefix, value]);
        if (witnesses.length === COUNT_WITNESS_LIMIT) break;
      }
    }
    visit(0, translatedTotal, []);
  }
  if (dp.count <= BigInt(COUNT_WITNESS_LIMIT) && BigInt(witnesses.length) !== dp.count)
    throw new ConstrainedCountingError("The allocation-witness consistency check failed.");
  return {
    mode: "compositions",
    total,
    bounds,
    lowerSum,
    translatedTotal,
    emptyRange: null,
    count: String(dp.count),
    dpCount: String(dp.count),
    inclusionCount: String(inclusion),
    prefixCounts: dp.rows.map((row) => String(row[translatedTotal])),
    terms,
    witnesses,
    sampleComplete: BigInt(witnesses.length) === dp.count,
  };
}

export function analyzeMarkedIncidences(input: IncidenceInput): IncidenceResult {
  const universe = whole(input?.universe, 60, "incidence-universe");
  const subsetSize = whole(input?.subsetSize, 60, "incidence-size");
  const marked = whole(input?.marked, 60, "incidence-marked");
  if (marked > universe)
    throw new ConstrainedCountingError(
      "The marked labels must be a subset of the universe; use m no greater than n.",
      "incidence-marked",
    );
  const { exact, choose, tick } = arithmetic();
  const markFirst =
    subsetSize === 0 || subsetSize > universe
      ? 0n
      : exact(BigInt(marked) * choose(universe - 1, subsetSize - 1));
  let subsetFirst = 0n;
  const rows = Array.from({ length: Math.min(marked, subsetSize) + 1 }, (_, markedInside) => {
    const subsets = exact(
      choose(marked, markedInside) * choose(universe - marked, subsetSize - markedInside),
    );
    const incidences = exact(BigInt(markedInside) * subsets);
    subsetFirst = exact(subsetFirst + incidences);
    return { markedInside, subsets: String(subsets), incidences: String(incidences) };
  });
  if (markFirst !== subsetFirst)
    throw new ConstrainedCountingError(
      "The two incidence decompositions disagreed. Your entries are unchanged.",
    );
  const witnesses: IncidenceResult["witnesses"] = [];
  if (markFirst > 0n) {
    for (let label = 1; label <= marked && witnesses.length < COUNT_WITNESS_LIMIT; label++) {
      const others = Array.from({ length: universe }, (_, i) => i + 1).filter((value) => value !== label);
      function visit(start: number, prefix: number[]) {
        tick();
        if (witnesses.length === COUNT_WITNESS_LIMIT) return;
        if (prefix.length === subsetSize - 1) {
          const subset = [...prefix, label].sort((a, b) => a - b);
          witnesses.push({
            subset,
            markedLabel: label,
            markedInside: subset.filter((value) => value <= marked).length,
          });
          return;
        }
        const needed = subsetSize - 1 - prefix.length;
        for (let index = start; index <= others.length - needed; index++) {
          visit(index + 1, [...prefix, others[index]]);
          if (witnesses.length === COUNT_WITNESS_LIMIT) break;
        }
      }
      visit(0, []);
    }
  }
  if (markFirst <= BigInt(COUNT_WITNESS_LIMIT) && BigInt(witnesses.length) !== markFirst)
    throw new ConstrainedCountingError("The incidence-witness consistency check failed.");
  return {
    mode: "incidences",
    universe,
    subsetSize,
    marked,
    count: String(markFirst),
    markFirstCount: String(markFirst),
    subsetFirstCount: String(subsetFirst),
    rows,
    witnesses,
    sampleComplete: BigInt(witnesses.length) === markFirst,
  };
}

export function analyzeCapacityThreshold(input: CapacityInput): CapacityResult {
  const objects = whole(input?.objects, 800, "capacity-objects");
  boxes(input?.capacities, "capacity-boxes");
  const capacities = Array.from(input.capacities, (raw, index) => whole(raw, 120, `capacity-${index}`));
  const capacitySum = capacities.reduce((sum, cap) => sum + cap, 0);
  const forced = objects > capacitySum;
  const { dynamic } = arithmetic();
  const avoidingCount = forced ? 0n : dynamic(capacities, objects).count;
  let rest = objects;
  const inspectedAvoiding = forced
    ? null
    : capacities.map((capacity) => {
        const load = Math.min(capacity, rest);
        rest -= load;
        return load;
      });
  if (inspectedAvoiding && (rest !== 0 || avoidingCount === 0n))
    throw new ConstrainedCountingError("The avoiding-allocation consistency check failed.");
  const inspectedViolation = forced
    ? capacities.map((capacity, i) => capacity + (i === capacities.length - 1 ? objects - capacitySum : 0))
    : null;
  return {
    mode: "pigeonhole",
    objects,
    capacities,
    capacitySum,
    count: String(capacitySum + 1),
    justBelow: [...capacities],
    forced,
    avoidingLoadCount: String(avoidingCount),
    inspectedAvoiding,
    inspectedViolation,
  };
}
