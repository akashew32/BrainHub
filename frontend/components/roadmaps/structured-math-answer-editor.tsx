"use client";

import { useEffect, useId, useRef, useState } from "react";
import {
  blankStructuredGrid,
  dimensionInput,
  importStructuredGrid,
  resizeStructuredGrid,
  setStructuredCell,
  structuredCellKey,
  validateStructuredGrid,
  type GridValidation,
  type StructuredGrid,
  type StructuredKind,
} from "@/lib/structured-math-answer";

type EditorProps = {
  identity: string;
  kind: StructuredKind;
  label: string;
  value: string;
  rawAnswerId: string;
  disabled?: boolean;
  onApply: (raw: string, expectedCurrentRaw: string) => boolean | void;
};
type EditorState = {
  baseRaw: string;
  grid: StructuredGrid | null;
  rowsText: string;
  columnsText: string;
  dirty: boolean;
  importMessage: string;
  validation: GridValidation | null;
  rejected: boolean;
};
const inputClass = "input min-h-11 w-full";

export function StructuredMathAnswerEditor(props: EditorProps) {
  return <GridEditor key={JSON.stringify([props.identity, props.kind])} {...props} />;
}

function GridEditor({ kind, label, value, rawAnswerId, disabled = false, onApply }: EditorProps) {
  const uid = useId();
  const opener = useRef<HTMLButtonElement>(null),
    heading = useRef<HTMLHeadingElement>(null);
  const focusRequest = useRef<"heading" | "cell" | null>(null);
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [status, setStatus] = useState("");
  const open = editor !== null;
  const rows = kind === "vector" ? 1 : dimensionInput(editor?.rowsText ?? "", 8);
  const columns = dimensionInput(editor?.columnsText ?? "", kind === "vector" ? 64 : 8);
  const conflict = Boolean(editor && (editor.baseRaw !== value || editor.rejected));
  const pendingDimensions = Boolean(
    editor?.grid &&
    (rows === null || columns === null || rows !== editor.grid.rows || columns !== editor.grid.columns),
  );
  const cellId = (row: number, column: number) => `${uid}-cell-${row}-${column}`;
  useEffect(() => {
    if (!editor) return;
    if (focusRequest.current === "heading") heading.current?.focus();
    if (focusRequest.current === "cell") document.getElementById(`${uid}-cell-0-0`)?.focus();
    focusRequest.current = null;
  }, [editor, uid]);

  function loadRaw() {
    if (disabled) return;
    const imported = value.trim()
      ? importStructuredGrid(kind, value)
      : {
          ok: false as const,
          message:
            "The raw answer is empty. Choose your dimensions and start a blank grid; no answer shape is suggested.",
        };
    const grid = imported.ok ? imported.grid : null;
    focusRequest.current = "heading";
    setEditor({
      baseRaw: value,
      grid,
      rowsText: grid ? String(grid.rows) : "",
      columnsText: grid ? String(grid.columns) : "",
      dirty: false,
      importMessage: imported.ok
        ? "Copied source expressions from your raw notation. Nothing has been applied or submitted."
        : imported.message,
      validation: null,
      rejected: false,
    });
    setStatus("Grid editor opened from the current raw answer. The raw answer is unchanged.");
  }
  function close() {
    if (disabled) return;
    focusRequest.current = null;
    setEditor(null);
    setStatus("Grid edits canceled. The raw answer is unchanged.");
    opener.current?.focus();
  }
  function resize() {
    if (!editor || disabled || conflict || rows === null || columns === null) return;
    const grid = editor.grid
      ? resizeStructuredGrid(editor.grid, rows, columns)
      : blankStructuredGrid(kind, rows, columns);
    if (!grid) return;
    focusRequest.current = "cell";
    setEditor({
      ...editor,
      grid,
      dirty: true,
      validation: null,
      importMessage: editor.grid
        ? "Visible dimensions changed. Hidden cell text is retained locally and returns if you enlarge this grid."
        : "Blank grid started using your chosen dimensions. The raw answer is still unchanged.",
    });
    setStatus("Grid dimensions updated. Only visible cells will be applied; the raw answer is unchanged.");
  }
  function editCell(row: number, column: number, text: string) {
    if (!editor?.grid || disabled) return;
    const grid = setStructuredCell(editor.grid, row, column, text);
    if (grid) setEditor({ ...editor, grid, dirty: true, validation: null });
    setStatus("");
  }
  function apply() {
    if (!editor?.grid || disabled || conflict || pendingDimensions) return;
    const validation = validateStructuredGrid(editor.grid);
    if (validation.raw === null) {
      setEditor({ ...editor, validation });
      setStatus("The grid was not applied. Complete supported expressions; the raw answer is unchanged.");
      const first = Object.keys(validation.cellErrors)[0];
      if (first) {
        const [row, column] = first.split(":").map(Number);
        document.getElementById(cellId(row!, column!))?.focus();
      }
      return;
    }
    try {
      if (onApply(validation.raw, editor.baseRaw) === false)
        throw new Error("The answer changed before the update.");
    } catch {
      setEditor({ ...editor, rejected: true });
      setStatus(
        "The raw answer could not be updated. Your grid is retained; review the latest answer and session state.",
      );
      return;
    }
    setEditor(null);
    setStatus("Grid notation applied to the raw answer. Nothing was submitted or graded.");
    const target = document.getElementById(rawAnswerId);
    if (target instanceof HTMLElement && !target.matches(":disabled")) target.focus();
    else opener.current?.focus();
  }
  function cell(row: number, column: number) {
    if (!editor?.grid) return null;
    const id = cellId(row, column),
      error = editor.validation?.cellErrors[structuredCellKey(row, column)];
    const name =
      kind === "vector"
        ? `${label} vector entry ${column + 1}`
        : `${label} matrix row ${row + 1} column ${column + 1}`;
    return (
      <div className="min-w-0">
        <label className={kind === "matrix" ? "sr-only" : "mb-1 block text-xs text-[#a8c1da]"} htmlFor={id}>
          {name}
        </label>
        <input
          id={id}
          className={`${inputClass} min-w-24 text-base`}
          type="text"
          inputMode="text"
          maxLength={4000}
          autoComplete="off"
          spellCheck={false}
          value={editor.grid.cells[row]![column]!}
          onChange={(event) => editCell(row, column, event.target.value)}
          aria-required="true"
          aria-invalid={Boolean(error)}
          aria-describedby={`${uid}-grammar${error ? ` ${id}-error` : ""}`}
        />
        {error ? (
          <p id={`${id}-error`} className="mt-1 text-xs leading-6 text-[#ffc5ae]">
            {error}
          </p>
        ) : null}
      </div>
    );
  }
  return (
    <div className="mt-4 min-w-0">
      <button
        ref={opener}
        type="button"
        className="btn min-h-11"
        disabled={disabled}
        aria-expanded={open}
        aria-controls={`${uid}-editor`}
        onClick={() => (open ? heading.current?.focus() : loadRaw())}
      >
        Open {kind} grid for {label}
      </button>
      <p className="mt-2 text-xs leading-6 text-[#91a9c3]">
        Optional notation helper. Choose dimensions from the problem; applying a grid only updates your raw
        answer draft.
      </p>
      <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {status}
      </p>
      {editor ? (
        <section
          id={`${uid}-editor`}
          className="mt-4 min-w-0 rounded-xl border border-[#37516d] bg-[#0b1726] p-4 sm:p-5"
          aria-labelledby={`${uid}-heading`}
          onKeyDown={(event) => {
            if (event.key === "Escape" && !disabled && !event.nativeEvent.isComposing) {
              event.preventDefault();
              event.stopPropagation();
              close();
            }
          }}
        >
          <h3
            id={`${uid}-heading`}
            ref={heading}
            tabIndex={-1}
            className="text-lg font-semibold outline-offset-4 focus-visible:outline-2 focus-visible:outline-[#8ccfff]"
          >
            {label}: {kind} notation grid
          </h3>
          <p className="mt-3 text-sm leading-7 text-[#b5cbe2]">{editor.importMessage}</p>
          <p className="mt-2 text-xs leading-7 text-[#9fb6cf]">
            The grid keeps source expressions, not rounded preview values. Grid edits are local until Apply;
            Cancel or closing this assessment discards unapplied grid edits. Submit uses the raw answer, not
            unapplied cells.
          </p>
          {disabled ? (
            <p className="mt-3 text-sm leading-7 text-[#f0c6a6]">
              This assessment is not editable right now. Grid text is retained while this editor remains open;
              Apply is disabled.
            </p>
          ) : null}
          {conflict ? (
            <div className="mt-4 rounded-lg border border-[#875e43] p-4" role="alert">
              <p className="text-sm leading-7">
                The raw answer or assessment state changed before applying.
                {editor.dirty
                  ? " Your unapplied grid edits are kept."
                  : " The grid still reflects an earlier raw copy."}{" "}
                Review the current raw answer before replacing it.
              </p>
              <pre className="mt-3 max-h-44 overflow-auto whitespace-pre-wrap break-all rounded-lg bg-[#09111c] p-3 text-sm">
                <code>{value || "(empty raw answer)"}</code>
              </pre>
              <div className="mt-3 flex flex-wrap gap-3">
                <button className="btn min-h-11" type="button" disabled={disabled} onClick={loadRaw}>
                  Reload grid from current raw answer
                </button>
                {editor.grid ? (
                  <button
                    className="btn min-h-11"
                    type="button"
                    disabled={disabled}
                    onClick={() => {
                      if (disabled) return;
                      focusRequest.current = "cell";
                      setEditor({
                        ...editor,
                        baseRaw: value,
                        rejected: false,
                        validation: null,
                        dirty: true,
                      });
                      setStatus(
                        "Current raw answer reviewed. Applying will replace that answer only if it remains unchanged.",
                      );
                    }}
                  >
                    Keep grid and review replacement
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}
          <fieldset disabled={disabled} className="mt-4 min-w-0 space-y-4">
            <legend className="text-sm font-semibold text-[#cfdded]">Your chosen dimensions</legend>
            <div className="mt-3 flex flex-wrap items-end gap-4">
              {kind === "matrix" ? (
                <div className="min-w-0 text-sm">
                  <label htmlFor={`${uid}-rows`}>Rows (1–8)</label>
                  <input
                    id={`${uid}-rows`}
                    className={`${inputClass} mt-2 max-w-32`}
                    type="text"
                    inputMode="numeric"
                    value={editor.rowsText}
                    maxLength={2}
                    aria-required="true"
                    aria-invalid={Boolean(editor.rowsText) && rows === null}
                    aria-describedby={editor.rowsText && rows === null ? `${uid}-rows-error` : undefined}
                    onChange={(event) => {
                      if (!disabled) setEditor({ ...editor, rowsText: event.target.value, validation: null });
                    }}
                  />
                  {editor.rowsText && rows === null ? (
                    <p id={`${uid}-rows-error`} className="mt-1 text-xs leading-6 text-[#ffc5ae]">
                      Enter a whole number from 1 to 8.
                    </p>
                  ) : null}
                </div>
              ) : null}
              <div className="min-w-0 text-sm">
                <label htmlFor={`${uid}-columns`}>
                  {kind === "vector" ? "Entries (1–64)" : "Columns (1–8)"}
                </label>
                <input
                  id={`${uid}-columns`}
                  className={`${inputClass} mt-2 max-w-32`}
                  type="text"
                  inputMode="numeric"
                  value={editor.columnsText}
                  maxLength={2}
                  aria-required="true"
                  aria-invalid={Boolean(editor.columnsText) && columns === null}
                  aria-describedby={
                    editor.columnsText && columns === null ? `${uid}-columns-error` : undefined
                  }
                  onChange={(event) => {
                    if (!disabled)
                      setEditor({ ...editor, columnsText: event.target.value, validation: null });
                  }}
                />
                {editor.columnsText && columns === null ? (
                  <p id={`${uid}-columns-error`} className="mt-1 text-xs leading-6 text-[#ffc5ae]">
                    Enter a whole number from 1 to {kind === "vector" ? 64 : 8}.
                  </p>
                ) : null}
              </div>
              <button
                type="button"
                className="btn min-h-11"
                disabled={
                  conflict || rows === null || columns === null || Boolean(editor.grid && !pendingDimensions)
                }
                onClick={resize}
              >
                {editor.grid ? "Resize grid" : "Start blank grid"}
              </button>
              {editor.grid && pendingDimensions ? (
                <button
                  type="button"
                  className="btn min-h-11"
                  onClick={() => {
                    if (!disabled)
                      setEditor({
                        ...editor,
                        rowsText: String(editor.grid!.rows),
                        columnsText: String(editor.grid!.columns),
                        validation: null,
                      });
                  }}
                >
                  Restore current grid dimensions
                </button>
              ) : null}
            </div>
            {pendingDimensions ? (
              <p className="text-sm leading-7 text-[#f1c6a5]">
                Dimension edits are not applied yet. Resize the grid or restore its current dimensions before
                applying the answer. Existing cell text is retained.
              </p>
            ) : null}
            <p id={`${uid}-grammar`} className="text-xs leading-7 text-[#a2bbd5]">
              Enter one scalar expression per cell, such as 1/2, sqrt(2), pi/3 or -2^3. The public grammar
              limits expressions to 160 characters and the combined answer to 4000 characters. Matrix grids
              are bounded to 8×8; vectors to 64 entries. Only visible cells are applied.
            </p>
            {editor.grid ? (
              kind === "vector" ? (
                <ol className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  {Array.from({ length: editor.grid.columns }, (_, column) => (
                    <li key={column}>{cell(0, column)}</li>
                  ))}
                </ol>
              ) : (
                <div
                  className="max-w-full overflow-x-auto rounded-lg border border-[#304962]"
                  tabIndex={0}
                  role="region"
                  aria-label={`${label} matrix cells`}
                >
                  <table className="w-full text-left">
                    <caption className="p-3 text-left text-sm leading-7 text-[#a5bfd8]">
                      Your {editor.grid.rows}×{editor.grid.columns} grid. Tab through expression cells; row
                      and column labels identify every entry.
                    </caption>
                    <thead>
                      <tr>
                        <th className="p-2" scope="col">
                          Row / column
                        </th>
                        {Array.from({ length: editor.grid.columns }, (_, column) => (
                          <th key={column} className="p-2" scope="col">
                            {column + 1}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {Array.from({ length: editor.grid.rows }, (_, row) => (
                        <tr key={row}>
                          <th scope="row" className="p-2">
                            {row + 1}
                          </th>
                          {Array.from({ length: editor.grid!.columns }, (_, column) => (
                            <td key={column} className="min-w-32 p-2 align-top">
                              {cell(row, column)}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            ) : null}
          </fieldset>
          {editor.validation?.message ? (
            <p className="mt-4 text-sm leading-7 text-[#ffc5ae]" role="alert">
              {editor.validation.message}
            </p>
          ) : null}
          <div className="mt-5 flex flex-wrap gap-3">
            <button
              className="btn btn-primary min-h-11"
              type="button"
              disabled={disabled || !editor.grid || conflict || pendingDimensions}
              onClick={apply}
            >
              Apply grid to answer
            </button>
            <button className="btn min-h-11" type="button" disabled={disabled} onClick={close}>
              Cancel grid edits
            </button>
            {!conflict ? (
              <button className="btn min-h-11" type="button" disabled={disabled} onClick={loadRaw}>
                Reload raw answer{editor.dirty ? " (discard grid edits)" : ""}
              </button>
            ) : null}
          </div>
        </section>
      ) : null}
    </div>
  );
}
