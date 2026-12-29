import { describe, expect, it } from "vitest";
import { analyzeSystem, transformSystem } from "@/lib/row-reduction-lab";

const value = (raw: string) => {
  const [n, d = 1] = raw.split("/").map(Number);
  return n / d;
};
describe("exact linear-system exploration", () => {
  it("uses a required row exchange without swapping variable order", () => {
    const result = analyzeSystem([
      ["0", "2", "8"],
      ["3", "1", "7"],
    ]);
    expect(result.classification).toBe("unique");
    expect(result.particular).toEqual(["1", "4"]);
    expect(result.rref).toEqual([
      ["1", "0", "1"],
      ["0", "1", "4"],
    ]);
    expect(result.steps[0].operation).toEqual({ type: "swap", a: 0, b: 1 });
  });
  it("keeps nonterminating rational solutions exact", () => {
    expect(
      analyzeSystem([
        ["2", "-1", "1", "5"],
        ["0", "3", "2", "12"],
        ["0", "0", "4", "8"],
      ]).particular,
    ).toEqual(["17/6", "8/3", "2"]);
  });
  it("describes a complete affine family with canonical free coordinates", () => {
    const result = analyzeSystem([
      ["1", "2", "0", "-1", "3"],
      ["0", "0", "1", "4", "2"],
    ]);
    expect(result.classification).toBe("infinite");
    expect(result.pivotColumns).toEqual([1, 3]);
    expect(result.freeColumns).toEqual([2, 4]);
    expect(result.particular).toEqual(["3", "0", "2", "0"]);
    expect(result.nullDirections).toEqual([
      ["-2", "1", "0", "0"],
      ["1", "0", "-4", "1"],
    ]);
  });
  it("distinguishes coefficient rank from an augmented-only pivot", () => {
    const result = analyzeSystem([
      ["1", "2", "3"],
      ["2", "4", "7"],
    ]);
    expect(result.rankA).toBe(1);
    expect(result.rankAugmented).toBe(2);
    expect(result.classification).toBe("inconsistent");
    expect(result.particular).toBeNull();
    expect(result.nullDirections).toEqual([["-2", "1"]]);
  });
  it("handles the zero homogeneous system and zero coefficient contradictions", () => {
    expect(analyzeSystem([["0", "0", "0"]])).toMatchObject({
      classification: "infinite",
      rankA: 0,
      rankAugmented: 0,
      particular: ["0", "0"],
      nullDirections: [
        ["1", "0"],
        ["0", "1"],
      ],
    });
    expect(analyzeSystem([["0", "0", "1"]])).toMatchObject({
      classification: "inconsistent",
      rankA: 0,
      rankAugmented: 1,
      particular: null,
      nullDirections: [
        ["1", "0"],
        ["0", "1"],
      ],
    });
  });
  it("changes the whole augmented row and preserves the caller's input", () => {
    const raw = [
      ["2", "-1", "3", "5"],
      ["4", "1", "-2", "6"],
    ];
    const saved = structuredClone(raw);
    expect(transformSystem(raw, { type: "add", target: 1, source: 0, factor: "-2" })).toEqual([
      ["2", "-1", "3", "5"],
      ["0", "3", "-8", "-4"],
    ]);
    analyzeSystem(raw);
    expect(raw).toEqual(saved);
  });
  it("can continue operating on exact generated values larger than the starting entries", () => {
    const first = transformSystem([["1000", "1", "2"]], {
      type: "scale",
      row: 0,
      factor: "1000",
    });
    expect(transformSystem(first, { type: "scale", row: 0, factor: "1/1000" })).toEqual([["1000", "1", "2"]]);
  });
  it.each(["", "1/0", "2+3", "sqrt(4)", "Infinity", "1e3", "0.5", "--1", "1/2/3", "9".repeat(161)])(
    "rejects invalid rational input %s without inventing a value",
    (raw) => {
      expect(() => analyzeSystem([[raw, "1"]])).toThrow(RangeError);
    },
  );
  it.each([0, -0, 1.5, NaN, Infinity])("rejects invalid or destructive row operations %s", (scalar) => {
    if (scalar === 0)
      expect(() =>
        transformSystem([["1", "2"]], {
          type: "scale",
          row: 0,
          factor: String(scalar),
        }),
      ).toThrow(/zero/);
    else
      expect(() =>
        transformSystem([["1", "2"]], {
          type: "scale",
          row: scalar,
          factor: "2",
        }),
      ).toThrow(/row/);
  });
  it("rejects a self replacement and incompatible row widths", () => {
    expect(() =>
      transformSystem([["1", "2"]], {
        type: "add",
        source: 0,
        target: 0,
        factor: "2",
      }),
    ).toThrow(/different/);
    expect(() => analyzeSystem([["1", "2"], ["3"]])).toThrow(/Every row/);
    expect(() => analyzeSystem([])).toThrow(/one to four/);
    expect(() => analyzeSystem(Array(5).fill(["1", "2"]))).toThrow(/one to four/);
  });
  it("matches Cramer's rule and rank compatibility across every small two-equation system", () => {
    let unique = 0;
    for (const a of [-1, 0, 1])
      for (const b of [-1, 0, 1])
        for (const c of [-1, 0, 1])
          for (const d of [-1, 0, 1])
            for (const e of [-1, 0, 1])
              for (const f of [-1, 0, 1]) {
                const determinant = a * d - b * c;
                const result = analyzeSystem(
                  [
                    [a, b, e],
                    [c, d, f],
                  ].map((row) => row.map(String)),
                );
                const rankA = determinant ? 2 : [a, b, c, d].some(Boolean) ? 1 : 0;
                const compatible =
                  rankA === 2 ||
                  (rankA === 1 ? a * f - c * e === 0 && b * f - d * e === 0 : e === 0 && f === 0);
                expect(result.rankA).toBe(rankA);
                expect(result.rankAugmented).toBe(compatible ? rankA : rankA + 1);
                expect(result.classification).toBe(
                  !compatible ? "inconsistent" : determinant ? "unique" : "infinite",
                );
                if (determinant) {
                  unique++;
                  expect(result.particular!.map(value)).toEqual(
                    [(e * d - b * f) / determinant, (a * f - e * c) / determinant].map((x) =>
                      x === 0 ? 0 : x,
                    ),
                  );
                }
                if (compatible) {
                  const [x, y] = result.particular!.map(value);
                  expect(a * x + b * y === e).toBe(true);
                  expect(c * x + d * y === f).toBe(true);
                }
                for (const direction of result.nullDirections) {
                  const [x, y] = direction.map(value);
                  expect(a * x + b * y === 0).toBe(true);
                  expect(c * x + d * y === 0).toBe(true);
                }
                expect(result.nullDirections.length).toBe(2 - rankA);
              }
    expect(unique).toBe(432);
  });
});
