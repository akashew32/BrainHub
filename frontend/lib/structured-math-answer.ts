import { InputError, PrecisionError, parseMathInput } from "@/lib/math-input";

export type StructuredKind = "vector" | "matrix";
export const STRUCTURED_RAW_LIMIT = 4000;
export const STRUCTURED_ENTRY_LIMIT = 64;
export type StructuredGrid = {
  readonly kind: StructuredKind;
  readonly rows: number;
  readonly columns: number;
  /** Fixed, bounded storage retains hidden entries when the visible grid shrinks. */
  readonly cells: readonly (readonly string[])[];
};
export type GridImport = { ok: true; grid: StructuredGrid } | { ok: false; message: string };
export type GridValidation = {
  raw: string | null;
  cellErrors: Record<string, string>;
  message: string | null;
};

export function structuredDimensions(kind: StructuredKind, rows: number, columns: number): boolean {
  return (
    Number.isInteger(rows) &&
    Number.isInteger(columns) &&
    rows >= 1 &&
    columns >= 1 &&
    (kind === "vector" ? rows === 1 && columns <= 64 : kind === "matrix" && rows <= 8 && columns <= 8) &&
    rows * columns <= STRUCTURED_ENTRY_LIMIT
  );
}
export function dimensionInput(raw: string, maximum: number): number | null {
  if (!/^\d{1,2}$/.test(raw.trim())) return null;
  const value = Number(raw);
  return value >= 1 && value <= maximum ? value : null;
}
export function blankStructuredGrid(
  kind: StructuredKind,
  rows: number,
  columns: number,
): StructuredGrid | null {
  if (!structuredDimensions(kind, rows, columns)) return null;
  return {
    kind,
    rows,
    columns,
    cells: Array.from({ length: kind === "vector" ? 1 : 8 }, () =>
      Array<string>(kind === "vector" ? 64 : 8).fill(""),
    ),
  };
}
function validStorage(grid: StructuredGrid): boolean {
  const maxRows = grid.kind === "vector" ? 1 : 8,
    maxColumns = grid.kind === "vector" ? 64 : 8;
  return (
    structuredDimensions(grid.kind, grid.rows, grid.columns) &&
    Array.isArray(grid.cells) &&
    grid.cells.length === maxRows &&
    Array.from(grid.cells).every(
      (row) =>
        Array.isArray(row) &&
        row.length === maxColumns &&
        Array.from(row).every((cell) => typeof cell === "string" && cell.length <= STRUCTURED_RAW_LIMIT),
    )
  );
}
export function resizeStructuredGrid(
  grid: StructuredGrid,
  rows: number,
  columns: number,
): StructuredGrid | null {
  if (!validStorage(grid) || !structuredDimensions(grid.kind, rows, columns)) return null;
  return { ...grid, rows, columns, cells: grid.cells.map((row) => [...row]) };
}
export function setStructuredCell(
  grid: StructuredGrid,
  row: number,
  column: number,
  value: string,
): StructuredGrid | null {
  if (
    !validStorage(grid) ||
    !Number.isInteger(row) ||
    !Number.isInteger(column) ||
    row < 0 ||
    column < 0 ||
    row >= grid.rows ||
    column >= grid.columns ||
    typeof value !== "string" ||
    value.length > STRUCTURED_RAW_LIMIT
  )
    return null;
  return {
    ...grid,
    cells: grid.cells.map((values, r) => values.map((cell, c) => (r === row && c === column ? value : cell))),
  };
}
export const structuredCellKey = (row: number, column: number) => `${row}:${column}`;

function grammarMessage(problem: unknown): string {
  if (problem instanceof PrecisionError)
    return "The local grammar cannot verify this exact expression safely. Keep its original text in the raw answer for server validation; the grid does not round or replace it.";
  return problem instanceof InputError
    ? problem.message
    : "This notation cannot be copied into a grid safely. The raw answer is unchanged.";
}

/** Extract source slices only after the public grammar has verified the complete input. */
function sourceParts(source: string, separator: "," | ";"): string[] {
  const parts: string[] = [];
  let quoted = false,
    escaped = false,
    depth = 0,
    start = 0;
  for (let i = 0; i < source.length; i++) {
    const character = source[i]!;
    if (quoted) {
      if (escaped) escaped = false;
      else if (character === "\\") escaped = true;
      else if (character === '"') quoted = false;
      continue;
    }
    if (character === '"') quoted = true;
    else if (character === "[" || character === "(") depth++;
    else if (character === "]" || character === ")") depth--;
    else if (character === separator && depth === 0) {
      parts.push(source.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(source.slice(start));
  return parts;
}
function innerSource(source: string): string {
  // The complete public grammar was already verified. Square brackets here
  // can only be container delimiters, never scalar expression characters.
  // Slice the original source, including protocol whitespace JS trim omits.
  const opening = source.indexOf("[");
  const prefix = opening < 0 ? "" : source.slice(0, opening);
  return opening < 0 || /[^\s\u001c-\u001f\u0085]/u.test(prefix)
    ? source
    : source.slice(opening + 1, source.lastIndexOf("]"));
}
export function importStructuredGrid(kind: StructuredKind, raw: string): GridImport {
  try {
    const interpreted = parseMathInput(kind, raw);
    const source = innerSource(raw);
    const rows =
      kind === "vector"
        ? [sourceParts(source, ",")]
        : (() => {
            const semicolonRows = sourceParts(source, ";");
            return (semicolonRows.length > 1 ? semicolonRows : sourceParts(source, ",")).map((row) =>
              sourceParts(innerSource(row), ","),
            );
          })();
    const height = rows.length,
      width = rows[0]?.length ?? 0;
    const shape =
      kind === "vector"
        ? Array.isArray(interpreted) &&
          interpreted.length === width &&
          interpreted.every((value) => typeof value === "number") &&
          height === 1
        : Array.isArray(interpreted) &&
          interpreted.length === height &&
          interpreted.every((row) => Array.isArray(row) && row.length === width);
    if (!shape || rows.some((row) => row.length !== width))
      return {
        ok: false,
        message:
          "The raw notation is valid, but its source cells could not be copied without changing their text. Keep using the raw answer.",
      };
    const grid = blankStructuredGrid(kind, height, width);
    if (!grid)
      return {
        ok: false,
        message:
          kind === "matrix"
            ? "The raw matrix is valid, but this editor supports at most 8 rows and 8 columns. The raw answer remains available unchanged."
            : "The vector exceeds this editor's 64-entry bound. The raw answer is unchanged.",
      };
    const cells = grid.cells.map((row) => [...row]);
    rows.forEach((row, r) =>
      row.forEach((cell, c) => {
        cells[r]![c] = cell;
      }),
    );
    return { ok: true, grid: { ...grid, cells } };
  } catch (problem) {
    return { ok: false, message: grammarMessage(problem) };
  }
}

export function validateStructuredGrid(grid: StructuredGrid): GridValidation {
  const cellErrors: Record<string, string> = {};
  if (!validStorage(grid))
    return {
      raw: null,
      cellErrors,
      message:
        "Choose a vector with 1–64 entries or a matrix with 1–8 rows and columns, with at most 64 cells.",
    };
  const rows = grid.cells.slice(0, grid.rows).map((row) => row.slice(0, grid.columns));
  rows.forEach((row, r) =>
    row.forEach((cell, c) => {
      try {
        const value = parseMathInput("vector", `[${cell}]`);
        if (!Array.isArray(value) || value.length !== 1 || typeof value[0] !== "number")
          throw new InputError("Use exactly one scalar expression in each cell, without extra separators.");
      } catch (problem) {
        cellErrors[structuredCellKey(r, c)] = grammarMessage(problem);
      }
    }),
  );
  if (Object.keys(cellErrors).length)
    return {
      raw: null,
      cellErrors,
      message:
        "Complete each visible cell with one supported scalar expression. Your partial cell text and raw answer are kept.",
    };
  const raw =
    grid.kind === "vector"
      ? `[${rows[0]!.join(",")}]`
      : `[${rows.map((row) => `[${row.join(",")}]`).join(",")}]`;
  if (raw.length > STRUCTURED_RAW_LIMIT)
    return {
      raw: null,
      cellErrors,
      message:
        "The combined notation exceeds 4000 characters. Shorten the expressions; no cell text or raw answer has been replaced.",
    };
  try {
    const value = parseMathInput(grid.kind, raw);
    const shape =
      grid.kind === "vector"
        ? Array.isArray(value) &&
          value.length === grid.columns &&
          value.every((entry) => typeof entry === "number")
        : Array.isArray(value) &&
          value.length === grid.rows &&
          value.every((row) => Array.isArray(row) && row.length === grid.columns);
    if (!shape) throw new InputError("Keep exactly one scalar expression per visible cell.");
    return { raw, cellErrors, message: null };
  } catch (problem) {
    return { raw: null, cellErrors, message: grammarMessage(problem) };
  }
}
