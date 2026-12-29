import { describe, expect, it } from "vitest";
import fixtures from "../../fixtures/math-input.json";
import { parseMathInput } from "@/lib/math-input";
import {
  blankStructuredGrid,
  dimensionInput,
  importStructuredGrid,
  resizeStructuredGrid,
  setStructuredCell,
  structuredDimensions,
  validateStructuredGrid,
  type StructuredGrid,
  type StructuredKind,
} from "@/lib/structured-math-answer";

function imported(kind: StructuredKind, raw: string): StructuredGrid {
  const result = importStructuredGrid(kind, raw);
  expect(result.ok).toBe(true);
  if (!result.ok) throw new Error(result.message);
  return result.grid;
}
function fill(grid: StructuredGrid, value: string): StructuredGrid {
  let result = grid;
  for (let row = 0; row < grid.rows; row++)
    for (let column = 0; column < grid.columns; column++)
      result = setStructuredCell(result, row, column, value)!;
  return result;
}
describe("bounded learner-owned structured notation", () => {
  it("copies exact vector scalar source slices instead of numerical previews or decoded legacy strings", () => {
    const raw = ' [ 1/2 , sqrt(2), "3 / 4" ] ';
    const grid = imported("vector", raw);
    expect(grid.rows).toBe(1);
    expect(grid.columns).toBe(3);
    expect(grid.cells[0]!.slice(0, 3)).toEqual([" 1/2 ", " sqrt(2)", ' "3 / 4" ']);
    expect(validateStructuredGrid(grid).raw).toBe('[ 1/2 , sqrt(2), "3 / 4" ]');
    const unicode = String.raw`["\u03c0/2","sqrt(2)"]`;
    expect(validateStructuredGrid(imported("vector", unicode)).raw).toBe(unicode);
  });
  it("preserves unbracketed matrix cell text, quoted expressions and exponent spelling", () => {
    const grid = imported("matrix", " 1 / 2 , sqrt(2); 3, -2**3 ");
    expect(grid.cells[0]!.slice(0, 2)).toEqual([" 1 / 2 ", " sqrt(2)"]);
    expect(grid.cells[1]!.slice(0, 2)).toEqual([" 3", " -2**3 "]);
    const raw = validateStructuredGrid(grid).raw!;
    expect(raw).toBe("[[ 1 / 2 , sqrt(2)],[ 3, -2**3 ]]");
    expect(parseMathInput("matrix", raw)).toEqual([
      [0.5, Math.sqrt(2)],
      [3, -8],
    ]);
    const quoted = '[["1/2", "sqrt(2)"], ["pi/2", "1e-3"]]';
    expect(validateStructuredGrid(imported("matrix", quoted)).raw).toBe(
      '[["1/2", "sqrt(2)"],["pi/2", "1e-3"]]',
    );
    expect(validateStructuredGrid(imported("matrix", " 1, 2; [3, 4]")).raw).toBe("[[ 1, 2],[3, 4]]");
  });
  it("uses only chosen or user-written dimensions, retains hidden cells on resize, and never mutates a prior draft", () => {
    const original = imported("matrix", "1,2;3,4");
    const edited = setStructuredCell(original, 1, 1, "sqrt(")!;
    const shrunk = resizeStructuredGrid(edited, 1, 1)!;
    expect(validateStructuredGrid(shrunk).raw).toBe("[[1]]");
    const restored = resizeStructuredGrid(shrunk, 2, 2)!;
    expect(restored.cells[1]![1]).toBe("sqrt(");
    expect(validateStructuredGrid(restored).raw).toBeNull();
    expect(original.cells[1]![1]).toBe("4");
    expect(blankStructuredGrid("vector", 1, 2)!.cells[0]!.slice(0, 2)).toEqual(["", ""]);
  });
  it("enforces 64 vector entries and an 8-by-8 matrix without inferring an expected shape", () => {
    const vector = fill(blankStructuredGrid("vector", 1, 64)!, "1/2");
    const matrix = fill(blankStructuredGrid("matrix", 8, 8)!, "sqrt(2)");
    expect(parseMathInput("vector", validateStructuredGrid(vector).raw!) as number[]).toHaveLength(64);
    expect(parseMathInput("matrix", validateStructuredGrid(matrix).raw!) as number[][]).toHaveLength(8);
    for (const [kind, rows, columns] of [
      ["vector", 1, 65],
      ["vector", 2, 2],
      ["matrix", 9, 1],
      ["matrix", 1, 9],
      ["matrix", 0, 1],
      ["matrix", 1, 0],
      ["matrix", 1.5, 2],
    ] as const) {
      expect(structuredDimensions(kind, rows, columns)).toBe(false);
      expect(blankStructuredGrid(kind, rows, columns)).toBeNull();
    }
    const tooWide = "[[" + Array(9).fill("1").join(",") + "]]";
    expect(importStructuredGrid("matrix", tooWide)).toMatchObject({ ok: false });
    expect(parseMathInput("matrix", tooWide)).toHaveLength(1); // raw protocol remains wider than the optional grid.
  });
  it.each(["", "1,", "[[1,2],[3]]", "alert(1)", "[[1,2]] trailing"])(
    "keeps invalid saved notation outside the grid (%s)",
    (raw) => {
      const result = importStructuredGrid(raw.startsWith("[[") ? "matrix" : "vector", raw);
      expect(result.ok).toBe(false);
    },
  );
  it("does not import or silently round server-only precision expressions, even when invalid text follows them", () => {
    for (const raw of ["[9007199254740993]", "[9007199254740993,alert(1)]", "[(2^53+1)-2^53]"]) {
      const result = importStructuredGrid("vector", raw);
      expect(result).toMatchObject({ ok: false });
      if (!result.ok) expect(result.message).toContain("does not round or replace");
    }
    const grid = setStructuredCell(blankStructuredGrid("vector", 1, 1)!, 0, 0, "9007199254740993")!;
    expect(validateStructuredGrid(grid).raw).toBeNull();
    expect(grid.cells[0]![0]).toBe("9007199254740993");
  });
  it("rejects partial cells and separator injection without discarding their original strings", () => {
    for (const value of ["", "sqrt(", "1/", "1,2", "1;2", "1/0", "NaN", "globalThis.changed=1"]) {
      const grid = setStructuredCell(blankStructuredGrid("vector", 1, 1)!, 0, 0, value)!;
      const result = validateStructuredGrid(grid);
      expect(result.raw).toBeNull();
      expect(result.cellErrors["0:0"]).toBeTruthy();
      expect(grid.cells[0]![0]).toBe(value);
    }
  });
  it("keeps scalar and total raw limits consistent with the public grammar, including exact boundary lengths", () => {
    const scalar = "1." + "0".repeat(158);
    expect(scalar).toHaveLength(160);
    expect(
      validateStructuredGrid(setStructuredCell(blankStructuredGrid("vector", 1, 1)!, 0, 0, scalar)!).raw,
    ).toBe(`[${scalar}]`);
    expect(
      validateStructuredGrid(setStructuredCell(blankStructuredGrid("vector", 1, 1)!, 0, 0, scalar + "0")!)
        .raw,
    ).toBeNull();
    const boundary = " ".repeat(3997) + "1";
    const exact = validateStructuredGrid(
      setStructuredCell(blankStructuredGrid("vector", 1, 1)!, 0, 0, boundary)!,
    );
    expect(exact.raw).toHaveLength(4000);
    expect(
      validateStructuredGrid(setStructuredCell(blankStructuredGrid("vector", 1, 1)!, 0, 0, boundary + " ")!)
        .raw,
    ).toBeNull();
    const many = fill(blankStructuredGrid("matrix", 8, 8)!, scalar);
    expect(validateStructuredGrid(many).raw).toBeNull();
    expect(many.cells[7]![7]).toBe(scalar);
  });
  it("bounds dimension editing and cell mutation while preserving valid raw partial states", () => {
    for (const raw of ["", "0", "65", "1.5", "NaN", "Infinity", "1/2", "-1"])
      expect(dimensionInput(raw, 64)).toBeNull();
    expect(dimensionInput("64", 64)).toBe(64);
    expect(dimensionInput("8", 8)).toBe(8);
    const grid = blankStructuredGrid("matrix", 2, 2)!;
    expect(setStructuredCell(grid, 0, 2, "1")).toBeNull();
    expect(setStructuredCell(grid, -1, 0, "1")).toBeNull();
    expect(setStructuredCell(grid, 0, 0, "x".repeat(4001))).toBeNull();
    expect(grid.cells[0]![0]).toBe("");
  });
  it("round-trips every locally verifiable bounded container fixture through its source cells", () => {
    const cases = fixtures.cases as Array<{
      kind: string;
      input: string;
      error?: boolean;
      preview_error?: boolean;
    }>;
    let checked = 0,
      supported = 0;
    for (const example of cases) {
      if (!["vector", "matrix"].includes(example.kind) || example.error || example.preview_error) continue;
      const kind = example.kind as StructuredKind,
        result = importStructuredGrid(kind, example.input),
        expected = parseMathInput(kind, example.input);
      const fitsEditor =
        kind === "vector" ||
        (Array.isArray(expected) &&
          expected.length <= 8 &&
          expected.every((row) => Array.isArray(row) && row.length <= 8));
      if (fitsEditor) supported++;
      expect(result.ok, example.input).toBe(fitsEditor);
      if (!result.ok) {
        expect(result.message).toContain("at most 8 rows and 8 columns");
        continue;
      }
      const serialized = validateStructuredGrid(result.grid);
      expect(serialized.raw).not.toBeNull();
      expect(parseMathInput(kind, serialized.raw!)).toEqual(expected);
      checked++;
    }
    expect(checked).toBe(supported);
    expect(checked).toBeGreaterThan(10);
  });
});
