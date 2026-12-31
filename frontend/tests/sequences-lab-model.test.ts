import { describe, expect, it } from "vitest";
import {
  periodicSequence,
  sequenceCertificates,
  sequencePrediction,
  seriesExperiment,
  SequenceLabError,
} from "@/lib/sequences-lab";
import {
  CERTIFICATE_PRESETS,
  DEFAULT_SERIES,
  type CertificateInput,
  type SeriesInput,
} from "@/lib/sequences-lab-types";

// Independent unnormalised fraction pairs; no model arithmetic is imported.
type F = readonly [bigint, bigint];
const f = (value: string | number | bigint): F => {
  const [n, d = "1"] = String(value).split("/");
  return [BigInt(n), BigInt(d)];
};
const add = (a: F, b: F): F => [a[0] * b[1] + b[0] * a[1], a[1] * b[1]],
  neg = (a: F): F => [-a[0], a[1]],
  sub = (a: F, b: F) => add(a, neg(b));
const mul = (a: F, b: F): F => [a[0] * b[0], a[1] * b[1]],
  div = (a: F, b: F): F => [a[0] * b[1], a[1] * b[0]];
const abs = (a: F): F => [a[0] < 0n ? -a[0] : a[0], a[1]],
  cmp = (a: F, b: F) => (a[0] * b[1] < b[0] * a[1] ? -1 : a[0] * b[1] > b[0] * a[1] ? 1 : 0);
const expectExact = (actual: string, expected: F) => expect(cmp(f(actual), expected)).toBe(0);
const power = (value: F, n: number) => Array.from({ length: n }, () => value).reduce(mul, f(1));
const first = (test: (n: number) => boolean, max = 200) => {
  for (let n = 1; n <= max; n++) if (test(n)) return n;
  throw new Error("Oracle bound insufficient");
};

describe("exact one-index and Cauchy certificates", () => {
  it("distinguishes a strict attained error from an unattained pairwise supremum", () => {
    const result = sequenceCertificates({ ...CERTIFICATE_PRESETS[0] });
    expect(result.error.exact).toBe("1/8");
    expect(result.limitCertificate).toMatchObject({ valid: false, minimum: "33", witness: { index: "32" } });
    expect(result.cauchyCertificate).toMatchObject({
      valid: true,
      minimum: "32",
      supremumAttained: false,
      witness: null,
    });
  });
  it("provides an actual finite violating pair when the Cauchy test fails", () => {
    const input = { ...CERTIFICATE_PRESETS[0], index: "31" },
      result = sequenceCertificates(input),
      witness = result.cauchyCertificate.witness!;
    expect(result.cauchyCertificate.valid).toBe(false);
    const a = (n: bigint) => add(f(2), div(f(4), f(n)));
    expectExact(witness.distance.exact, abs(sub(a(BigInt(witness.first)), a(BigInt(witness.second)))));
    expect(cmp(f(witness.distance.exact), f("1/8"))).toBe(1);
  });
  it("handles an increasing negative-coefficient family and a genuinely constant one", () => {
    expect(sequenceCertificates({ ...CERTIFICATE_PRESETS[1] }).monotonicity).toBe("nondecreasing");
    const constant = sequenceCertificates({ ...CERTIFICATE_PRESETS[3] });
    expect(constant).toMatchObject({
      monotonicity: "constant",
      error: { exact: "0" },
      limitCertificate: { valid: true, minimum: "1" },
      cauchyCertificate: { valid: true, minimum: "1", supremumAttained: true },
    });
  });
  it("agrees with direct finite-term threshold searches across 640 parameter/index cases", () => {
    let checked = 0;
    for (const coefficient of [-3, -1, 0, 1, 3])
      for (const scale of [1, 2, 3])
        for (const offset of [-1, 0, 2]) {
          if (scale + offset <= 0) continue;
          for (const epsilon of ["1", "1/2", "1/3", "2/3"]) {
            const error = (n: number) => div(f(Math.abs(coefficient)), f(scale * n + offset));
            const leastLimit = first((n) => cmp(error(n), f(epsilon)) < 0),
              leastCauchy = first((n) => cmp(error(n), f(epsilon)) <= 0);
            for (const index of [1, 2, 4, 8]) {
              const input: CertificateInput = {
                  center: "-2",
                  coefficient: String(coefficient),
                  scale: String(scale),
                  offset: String(offset),
                  epsilon,
                  index: String(index),
                },
                before = structuredClone(input),
                result = sequenceCertificates(input);
              expect(result.limitCertificate.minimum).toBe(String(leastLimit));
              expect(result.cauchyCertificate.minimum).toBe(String(leastCauchy));
              expect(result.limitCertificate.valid).toBe(index >= leastLimit);
              expect(result.cauchyCertificate.valid).toBe(index >= leastCauchy);
              expectExact(result.error.exact, error(index));
              expect(input).toEqual(before);
              if (result.cauchyCertificate.witness) {
                const w = result.cauchyCertificate.witness,
                  n = BigInt(w.first),
                  m = BigInt(w.second),
                  distance = abs(
                    sub(
                      div(f(coefficient), f(BigInt(scale) * n + BigInt(offset))),
                      div(f(coefficient), f(BigInt(scale) * m + BigInt(offset))),
                    ),
                  );
                expectExact(w.distance.exact, distance);
                expect(cmp(distance, f(epsilon))).toBe(1);
              }
              checked++;
            }
          }
        }
    expect(checked).toBe(640);
  });
  it("computes enormous least indices by closed-form exact arithmetic", () => {
    const result = sequenceCertificates({
      center: "0",
      coefficient: "10000",
      scale: "1/999999",
      offset: "0",
      epsilon: "1/999999",
      index: "1000000000000",
    });
    expect(result.limitCertificate.minimum).toBe(String(10000n * 999999n * 999999n + 1n));
    expect(result.cauchyCertificate.minimum).toBe(String(10000n * 999999n * 999999n));
    expect(result.cauchyCertificate.witness).not.toBeNull();
  });
  it.each(["", "1/", "1/0", "0", "-1", "1e-3"])("rejects an invalid error budget %j", (epsilon) => {
    expect(() => sequenceCertificates({ ...CERTIFICATE_PRESETS[0], epsilon })).toThrow(SequenceLabError);
  });
  it("requires a positive increasing denominator from the first index", () => {
    expect(() => sequenceCertificates({ ...CERTIFICATE_PRESETS[0], scale: "0" })).toThrow(/positive/);
    expect(() => sequenceCertificates({ ...CERTIFICATE_PRESETS[0], scale: "1", offset: "-1" })).toThrow(
      /n = 1/,
    );
  });
});

describe("periodic branches with a proved vanishing error", () => {
  it("separates a sampled maximum, an attained tail supremum and the limiting upper branch", () => {
    const result = periodicSequence({
      bases: ["-2", "3", "0"],
      coefficient: "2",
      prefix: "12",
      tail: "8",
      branch: "2",
      selected: "3",
    });
    expect(result.observedMaximum.exact).toBe("4");
    expect(result.limsup.exact).toBe("3");
    expect(result.tailSupremum).toMatchObject({ value: { exact: "13/4" }, attained: true, index: "8" });
    expect(result.tailInfimum).toMatchObject({ value: { exact: "-2" }, attained: false, index: null });
    expect(result.selected).toMatchObject({
      originalIndex: "8",
      value: { exact: "13/4" },
      limit: { exact: "3" },
    });
  });
  it("merges duplicate branch limits without removing their repeated indices", () => {
    const result = periodicSequence({
      bases: ["1/2", "2/4"],
      coefficient: "-3",
      prefix: "8",
      tail: "4",
      branch: "2",
      selected: "5",
    });
    expect(result.clusterValues.map((value) => value.exact)).toEqual(["1/2"]);
    expect(result.converges).toBe(true);
    expect(result.tailSupremum).toMatchObject({ value: { exact: "1/2" }, attained: false });
    expect(result.tailInfimum.attained).toBe(true);
  });
  it("correctly marks both extrema attained when the error coefficient is zero", () => {
    const result = periodicSequence({
      bases: ["2", "-1", "2"],
      coefficient: "0",
      prefix: "8",
      tail: "10",
      branch: "1",
      selected: "5",
    });
    expect(result.tailSupremum).toMatchObject({ value: { exact: "2" }, attained: true, index: "10" });
    expect(result.tailInfimum).toMatchObject({ value: { exact: "-1" }, attained: true, index: "11" });
  });
  it("matches independently walked residue tails across 468 bounded families", () => {
    let cases = 0;
    for (let p = 1; p <= 3; p++)
      for (let mask = 0; mask < 3 ** p; mask++) {
        const bases = Array.from({ length: p }, (_, i) => [-1, 0, 2][Math.floor(mask / 3 ** i) % 3]);
        for (const coefficient of [-2, 0, 3])
          for (const tail of [1, 2, 5, 8]) {
            const value = (n: number) => add(f(bases[(n - 1) % p]), div(f(coefficient), f(n))),
              candidates: F[] = [],
              seen = new Set<number>();
            for (let n = tail; seen.size < p; n++)
              if (!seen.has((n - 1) % p)) {
                seen.add((n - 1) % p);
                candidates.push(value(n));
              }
            const greatest = candidates.reduce((a, b) => (cmp(a, b) > 0 ? a : b)),
              least = candidates.reduce((a, b) => (cmp(a, b) < 0 ? a : b)),
              high = f(Math.max(...bases)),
              low = f(Math.min(...bases));
            const result = periodicSequence({
              bases: bases.map(String),
              coefficient: String(coefficient),
              prefix: "12",
              tail: String(tail),
              branch: String(p),
              selected: "4",
            });
            expectExact(result.tailSupremum.value.exact, coefficient > 0 ? greatest : high);
            expectExact(result.tailInfimum.value.exact, coefficient < 0 ? least : low);
            expect(result.clusterValues.map((entry) => entry.exact)).toEqual(
              [...new Set(bases)].sort((a, b) => a - b).map(String),
            );
            expect(result.converges).toBe(new Set(bases).size === 1);
            for (const bound of [result.tailSupremum, result.tailInfimum])
              if (bound.attained) expectExact(bound.value.exact, value(Number(bound.index)));
            for (let n = tail; n < tail + 5 * p; n++) {
              expect(cmp(value(n), f(result.tailSupremum.value.exact))).toBeLessThanOrEqual(0);
              expect(cmp(value(n), f(result.tailInfimum.value.exact))).toBeGreaterThanOrEqual(0);
            }
            cases++;
          }
      }
    expect(cases).toBe(468);
  });
  it("keeps large original and selected indices exact", () => {
    const result = periodicSequence({
      bases: ["0", "1", "2", "3"],
      coefficient: "1",
      prefix: "2",
      tail: "1000000000000",
      branch: "4",
      selected: "1000000000000",
    });
    expect(result.selected.originalIndex).toBe("4000000000000");
    expect(result.branches[3].firstTailIndex).toBe("1000000000000");
    expect(result.branches[0].firstTailIndex).toBe("1000000000001");
  });
  it("a longer finite prefix cannot alter the independently derived tail or limit conclusions", () => {
    const input = {
      bases: ["-1", "2"],
      coefficient: "3",
      prefix: "2",
      tail: "50",
      branch: "1",
      selected: "2",
    };
    const a = periodicSequence(input),
      b = periodicSequence({ ...input, prefix: "48" });
    expect(a.tailSupremum).toEqual(b.tailSupremum);
    expect(a.tailInfimum).toEqual(b.tailInfimum);
    expect(a.clusterValues).toEqual(b.clusterValues);
    expect(a.limsup).toEqual(b.limsup);
    expect(a.prefix).toHaveLength(2);
    expect(b.prefix).toHaveLength(48);
  });
  it.each([
    { bases: [] },
    { bases: ["0", "1", "2", "3", "4"] },
    { branch: "3" },
    { prefix: "49" },
    { selected: "0" },
    { tail: "1/" },
  ])("rejects unsupported branch input %j", (change) => {
    expect(() =>
      periodicSequence({
        bases: ["0", "1"],
        coefficient: "1",
        prefix: "8",
        tail: "4",
        branch: "1",
        selected: "2",
        ...change,
      }),
    ).toThrow(SequenceLabError);
  });
});

describe("partial sums and theorem-specific remainder certificates", () => {
  it("matches direct exact finite geometric sums and signed remainders in 144 cases", () => {
    let cases = 0;
    for (const coefficient of ["-2", "0", "3/2"])
      for (const ratio of ["-1/2", "0", "1/3", "2/3"])
        for (let N = 1; N <= 12; N++) {
          const c = f(coefficient),
            r = f(ratio),
            sum = div(c, sub(f(1), r));
          const partial = Array.from({ length: N }, (_, i) => mul(c, power(r, i))).reduce(add, f(0)),
            remainder = sub(sum, partial);
          const result = seriesExperiment({
            ...DEFAULT_SERIES,
            coefficient,
            ratio,
            terms: String(N),
            epsilon: "1/16",
          });
          expectExact(result.partialSum.exact, partial);
          expectExact(result.ordinary.sum!.exact, sum);
          expectExact(result.certificate!.signedRemainder!.exact, remainder);
          expectExact(result.certificate!.bound.exact, abs(remainder));
          expect(result.certificate!.valid).toBe(cmp(abs(remainder), f("1/16")) < 0);
          expect(result.ordinary.classification).toBe("absolute");
          cases++;
        }
    expect(cases).toBe(144);
  });
  it("does not invent a least geometric certificate beyond its exact search range", () => {
    const result = seriesExperiment({
      ...DEFAULT_SERIES,
      coefficient: "10000",
      ratio: "999998/999999",
      terms: "32",
      epsilon: "1/999999",
    });
    expect(result.certificate).toMatchObject({ valid: false, minimum: null, searchLimit: 32 });
    expect(result.ordinary.sum!.exact).toBe("9999990000");
  });
  it("checks telescope indexing with direct finite cancellation and allows a large closed-form N", () => {
    for (const start of [1, 3, 11])
      for (const coefficient of ["-3/2", "0", "2"])
        for (let N = 1; N <= 12; N++) {
          const partial = Array.from({ length: N }, (_, i) =>
            div(f(coefficient), f((start + i) * (start + i + 1))),
          ).reduce(add, f(0));
          const result = seriesExperiment({
            ...DEFAULT_SERIES,
            family: "telescoping",
            coefficient,
            start: String(start),
            terms: String(N),
          });
          expectExact(result.partialSum.exact, partial);
          expectExact(result.certificate!.signedRemainder!.exact, div(f(coefficient), f(start + N)));
        }
    const large = seriesExperiment({
      ...DEFAULT_SERIES,
      family: "telescoping",
      coefficient: "2",
      start: "3",
      terms: "1000000",
    });
    expectExact(large.partialSum.exact, sub(f("2/3"), f("2/1000003")));
    expect(large.prefix).toHaveLength(32);
    expect(large.prefix.at(-1)!.index).toBe("34");
  });
  it("retains sufficient-bound semantics and a genuine interval for alternating harmonic sums", () => {
    for (const coefficient of ["-2", "0", "3"])
      for (let N = 1; N <= 16; N++) {
        const partial = Array.from({ length: N }, (_, i) =>
          div(i % 2 ? neg(f(coefficient)) : f(coefficient), f(i + 1)),
        ).reduce(add, f(0));
        const next = div(N % 2 ? neg(f(coefficient)) : f(coefficient), f(N + 1)),
          other = add(partial, next),
          result = seriesExperiment({
            ...DEFAULT_SERIES,
            family: "alternating",
            coefficient,
            terms: String(N),
            epsilon: "1/8",
          });
        expectExact(result.partialSum.exact, partial);
        expectExact(result.certificate!.bound.exact, abs(next));
        expect(result.certificate!.kind).toBe("sufficient-bound");
        expect(result.certificate!.signedRemainder).toBeNull();
        expectExact(result.certificate!.interval!.lower.exact, cmp(partial, other) < 0 ? partial : other);
        expectExact(result.certificate!.interval!.upper.exact, cmp(partial, other) > 0 ? partial : other);
      }
    const boundary = seriesExperiment({
      ...DEFAULT_SERIES,
      family: "alternating",
      coefficient: "1",
      terms: "1",
      epsilon: "1/2",
    });
    expect(boundary.certificate).toMatchObject({ valid: false, minimum: "2", kind: "sufficient-bound" });
    // Later even partial sums already exceed 1/2, so this failed bound is not
    // evidence that the actual first-partial-sum error is at least 1/2.
    const fourthPartial = [f(1), neg(f("1/2")), f("1/3"), neg(f("1/4"))].reduce(add, f(0));
    expect(cmp(fourthPartial, f("1/2"))).toBe(1);
  });
  it("keeps Grandi Cesaro values separate from ordinary divergence, including zero coefficient", () => {
    for (const coefficient of ["-2", "0", "3/2"])
      for (let N = 1; N <= 20; N++) {
        let partial = f(0),
          total = f(0);
        for (let n = 1; n <= N; n++) {
          partial = add(partial, n % 2 ? f(coefficient) : neg(f(coefficient)));
          total = add(total, partial);
        }
        const result = seriesExperiment({
          ...DEFAULT_SERIES,
          family: "grandi",
          coefficient,
          terms: String(N),
          epsilon: "1/",
          ratio: "1/",
          start: "1/",
        });
        expectExact(result.partialSum.exact, partial);
        expectExact(result.cesaro!.finiteMean.exact, div(total, f(N)));
        expectExact(result.cesaro!.limit.exact, div(f(coefficient), f(2)));
        expect(result.certificate).toBeNull();
        expect(result.ordinary.classification).toBe(coefficient === "0" ? "absolute" : "divergent");
      }
    const large = seriesExperiment({ ...DEFAULT_SERIES, family: "grandi", terms: "1000000" });
    expect(large.cesaro!.error.exact).toBe("0");
    expect(large.prefix).toHaveLength(32);
  });
  it("ignores raw parameters belonging only to hidden series families", () => {
    expect(() => seriesExperiment({ ...DEFAULT_SERIES, start: "1/" })).not.toThrow();
    expect(() => seriesExperiment({ ...DEFAULT_SERIES, family: "telescoping", ratio: "1/" })).not.toThrow();
    expect(() =>
      seriesExperiment({ ...DEFAULT_SERIES, family: "alternating", ratio: "1/", start: "1/" }),
    ).not.toThrow();
    expect(() =>
      seriesExperiment({ ...DEFAULT_SERIES, family: "grandi", ratio: "1/", start: "1/", epsilon: "1/" }),
    ).not.toThrow();
  });
  it.each([
    { family: "geometric", terms: "33" },
    { family: "alternating", terms: "257" },
    { family: "telescoping", terms: "1000001" },
    { family: "grandi", terms: "0" },
    { family: "geometric", ratio: "1" },
    { family: "geometric", ratio: "-1" },
  ])("enforces the selected family's bounds %j", (change) => {
    expect(() => seriesExperiment({ ...DEFAULT_SERIES, ...change } as SeriesInput)).toThrow(SequenceLabError);
  });
  it.each(["1/", "1/0", "1e3", "sqrt(2)", "10001", "9".repeat(25)])(
    "rejects unsafe or incomplete parameter %j",
    (value) => {
      expect(() => sequencePrediction(value)).toThrow(SequenceLabError);
    },
  );
  it("does not mutate frozen raw parameters or expose BigInt state in JSON results", () => {
    const input = Object.freeze({ ...DEFAULT_SERIES });
    expect(() => JSON.stringify(seriesExperiment(input))).not.toThrow();
    expect(input).toEqual(DEFAULT_SERIES);
  });
});

it("independently checks a negative reciprocal with fractional scale and a strict finite failure pair", () => {
  const input = {
    center: "7/3",
    coefficient: "-5/7",
    scale: "2/3",
    offset: "-1/3",
    epsilon: "1/7",
    index: "7",
  };
  const result = sequenceCertificates(input);
  expect(result.limitCertificate.minimum).toBe("9");
  expect(result.cauchyCertificate.minimum).toBe("8");
  expect(result.cauchyCertificate.witness).toMatchObject({
    first: "7",
    second: "50",
    distance: { exact: "430/3003" },
  });
  const equality = sequenceCertificates({ ...input, index: "8" });
  expect(equality.error.exact).toBe("1/7");
  expect(equality.limitCertificate.valid).toBe(false);
  expect(equality.cauchyCertificate.valid).toBe(true);
});
it("independently checks signed periodic infinite extrema and original subsequence indices", () => {
  const result = periodicSequence({
    bases: ["-2", "3/2", "0"],
    coefficient: "-7/3",
    prefix: "9",
    tail: "5",
    branch: "2",
    selected: "4",
  });
  expect(result.limsup.exact).toBe("3/2");
  expect(result.liminf.exact).toBe("-2");
  expect(result.tailInfimum).toMatchObject({ value: { exact: "-7/3" }, attained: true, index: "7" });
  expect(result.tailSupremum).toMatchObject({ value: { exact: "3/2" }, attained: false, index: null });
  expect(result.selected).toMatchObject({
    originalIndex: "11",
    value: { exact: "85/66" },
    limit: { exact: "3/2" },
  });
});
