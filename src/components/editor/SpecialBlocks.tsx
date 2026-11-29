"use client";

import { useEffect, useId, useRef, useState } from "react";
import {
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  File,
  FileArchive,
  FileCode2,
  FileSpreadsheet,
  FileText,
  Globe,
  Link2,
  Loader2,
  Maximize2,
  Minus,
  Pencil,
  Plus,
  RefreshCw,
  Sparkles,
  X,
} from "lucide-react";
import { extractDriveFileId } from "@/lib/blocks";
import {
  normalizeAndSanitizeUrl,
  sanitizeImageUrl,
  sanitizeSafeUrl,
} from "@/lib/sanitize";
import { formatFileSize } from "@/lib/storage/gdrive";
import type { EditorBlock, TableScale, WorkspacePage } from "@/types/workspace";
import {
  InlineText,
  normalizePastedInlineMath,
  toggleSuperscriptSelection,
} from "@/components/editor/InlineText";

export { CodeBlockView } from "@/components/editor/CodeBlockView";

export const TABLE_SCALE_OPTIONS: Array<{
  value: TableScale;
  label: string;
  tableTextClass: string;
  cellPadClass: string;
  narrowMinWidthClass: (colCount: number) => string;
}> = [
  {
    value: 100,
    label: "100% (Normal)",
    tableTextClass: "text-xs sm:text-sm",
    cellPadClass: "px-2 py-2 sm:px-2.5",
    narrowMinWidthClass: (c) => (c >= 5 ? "max-[479px]:min-w-[460px]" : ""),
  },
  {
    value: 85,
    label: "85% (Sedang)",
    tableTextClass: "text-[11px] sm:text-xs",
    cellPadClass: "px-2 py-1.5",
    narrowMinWidthClass: (c) => (c >= 6 ? "max-[479px]:min-w-[400px]" : ""),
  },
  {
    value: 75,
    label: "75% (Kompak)",
    tableTextClass: "text-[10.5px] sm:text-[11px]",
    cellPadClass: "px-1.5 py-1",
    narrowMinWidthClass: (c) => (c >= 8 ? "max-[479px]:min-w-[360px]" : ""),
  },
  {
    value: 65,
    label: "65% (Kecil)",
    tableTextClass: "text-[10px]",
    cellPadClass: "px-1 py-0.5",
    narrowMinWidthClass: () => "",
  },
];

export function resolveTableScale(scale?: TableScale) {
  return (
    TABLE_SCALE_OPTIONS.find((opt) => opt.value === scale) ??
    TABLE_SCALE_OPTIONS[0]!
  );
}

export function AutoGrowCellTextarea({
  value,
  placeholder,
  ariaLabel,
  className = "",
  autoFocus = false,
  textareaRef,
  onFocus,
  onChange,
  onEscape,
}: {
  value: string;
  placeholder?: string;
  ariaLabel: string;
  className?: string;
  autoFocus?: boolean;
  textareaRef?: (el: HTMLTextAreaElement | null) => void;
  onFocus?: () => void;
  onChange: (value: string) => void;
  onEscape?: () => void;
}) {
  const internalRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    const el = internalRef.current;
    if (!el) return;
    const syncHeight = () => {
      el.style.height = "auto";
      el.style.height = `${el.scrollHeight}px`;
    };
    syncHeight();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(syncHeight);
    observer.observe(el);
    return () => observer.disconnect();
  }, [value]);

  useEffect(() => {
    if (autoFocus && internalRef.current) {
      const el = internalRef.current;
      el.focus();
      const len = el.value.length;
      el.setSelectionRange(len, len);
    }
  }, [autoFocus]);

  const cellFieldId = useId();

  return (
    <textarea
      ref={(el) => {
        internalRef.current = el;
        textareaRef?.(el);
      }}
      id={cellFieldId}
      name={cellFieldId}
      autoComplete="off"
      rows={1}
      value={value}
      placeholder={placeholder}
      aria-label={ariaLabel}
      onFocus={onFocus}
      onChange={(e) => onChange(e.target.value)}
      onPaste={(e) => {
        if (e.clipboardData?.files && e.clipboardData.files.length > 0) return;
        const pasted = e.clipboardData?.getData("text/plain");
        if (!pasted) return;
        const normalized = normalizePastedInlineMath(pasted);
        if (normalized === pasted) return;
        e.preventDefault();
        const el = e.currentTarget;
        const start = el.selectionStart;
        const end = el.selectionEnd;
        const nextVal = `${value.slice(0, start)}${normalized}${value.slice(end)}`;
        onChange(nextVal);
        const caret = start + normalized.length;
        requestAnimationFrame(() => {
          el.focus();
          el.setSelectionRange(caret, caret);
        });
      }}
      onKeyDown={(e) => {
        if ((e.metaKey || e.ctrlKey) && e.key === ".") {
          e.preventDefault();
          const el = e.currentTarget;
          const result = toggleSuperscriptSelection(
            value,
            el.selectionStart,
            el.selectionEnd
          );
          onChange(result.text);
          requestAnimationFrame(() => {
            el.focus();
            el.setSelectionRange(result.caretStart, result.caretEnd);
          });
          return;
        }
        if (e.key === "Escape") {
          e.preventDefault();
          onEscape?.();
        }
      }}
      className={`block w-full resize-none overflow-hidden bg-transparent whitespace-normal break-words [overflow-wrap:anywhere] leading-snug focus:outline-none ${className}`}
    />
  );
}

function normalizeColumnPercents(weights: number[], colCount: number): number[] {
  const safe = Array.from({ length: colCount }, (_, i) => {
    const val = weights[i];
    return typeof val === "number" && Number.isFinite(val) && val > 0 ? val : 1;
  });
  const total = safe.reduce((sum, w) => sum + w, 0);
  return safe.map((w) => (w / total) * 100);
}

export function stripInlineFormatting(raw: string): string {
  return raw
    .replace(/\[color:#[0-9a-fA-F]{3,8}\]/g, "")
    .replace(/\[\/color\]/g, "")
    .replace(/<\/?sup>/g, "")
    .replace(/\[\[(?:[^|\]]+\|)?([^\]]+)\]\]/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/(\*\*|__|~~|\*|`|\$)/g, "")
    .replace(/\^\{([^}]+)\}/g, "$1")
    .replace(/\^/g, "")
    .trim();
}

export function isNumericCellText(raw: string): boolean {
  const plain = stripInlineFormatting(raw);
  if (!plain) return false;
  return /^[+-]?(?:\d+(?:[.,:/-]\d+)*)(?:\s*(?:%|bit|bits|B|KB|MB|GB|bps|Kbps|Mbps|Gbps))?$/i.test(
    plain
  );
}

export type SmartTablePreset = "autoFit" | "equal" | "compact";

export function computeSmartTablePatch(
  block: EditorBlock,
  preset: SmartTablePreset
): Partial<EditorBlock> {
  const rows = block.rows && block.rows.length > 0 ? block.rows : [["", "", ""]];
  const colCount = Math.max(1, rows[0]?.length ?? 1);

  if (preset === "equal") {
    const equalPct = Math.round(1000 / colCount) / 10;
    return {
      colWidths: Array.from({ length: colCount }, () => equalPct),
      customHeight: null,
      tableLayoutMode: "equal",
    };
  }

  // Measure visible character length per column so short bit/numeric columns shrink
  // proportionally while wide explanation columns gain breathing room.
  const rawWeights = Array.from({ length: colCount }, (_, cIdx) => {
    let maxLineLen = 2;
    for (const row of rows) {
      const cellText = stripInlineFormatting(row[cIdx] ?? "");
      for (const line of cellText.split("\n")) {
        const len = line.trim().length;
        if (len > maxLineLen) maxLineLen = len;
      }
    }
    const clamped = Math.min(34, Math.max(3, maxLineLen));
    return Math.pow(clamped, 0.78);
  });

  const minFloorPct = Math.min(8, Math.floor(65 / colCount));
  let percents = normalizeColumnPercents(rawWeights, colCount);
  percents = percents.map((p) => Math.max(minFloorPct, p));
  const finalPercents = normalizeColumnPercents(percents, colCount).map(
    (p) => Math.round(p * 10) / 10
  );

  if (preset === "compact") {
    const compactScale: TableScale = colCount >= 9 ? 65 : 75;
    return {
      colWidths: finalPercents,
      tableScale: compactScale,
      customHeight: null,
      tableLayoutMode: "compact",
    };
  }

  const autoScale: TableScale =
    colCount >= 9 ? 75 : colCount >= 7 ? 85 : block.tableScale ?? 100;
  return {
    colWidths: finalPercents,
    tableScale: autoScale,
    customHeight: null,
    tableLayoutMode: "autoFit",
  };
}

export function TableBlockView({
  block,
  isAdmin,
  allPages,
  onSelectPageById,
  onChange,
  onDeleteBlock,
}: {
  block: EditorBlock;
  isAdmin: boolean;
  allPages: WorkspacePage[];
  onSelectPageById: (pageId: string) => void;
  onChange: (patch: Partial<EditorBlock>) => void;
  onDeleteBlock: () => void;
}) {
  const rows = block.rows && block.rows.length > 0 ? block.rows : [["", "", ""]];
  const colCount = Math.max(1, rows[0]?.length ?? 1);
  const basePercents = normalizeColumnPercents(block.colWidths ?? [], colCount);

  const [activeCell, setActiveCell] = useState<{ r: number; c: number } | null>(null);
  const [livePercents, setLivePercents] = useState<number[] | null>(null);
  const [liveHeight, setLiveHeight] = useState<number | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const tableRef = useRef<HTMLTableElement>(null);
  const activeTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const colPercents = livePercents ?? basePercents;
  const scaleConfig = resolveTableScale(block.tableScale);
  const scaleIdx = TABLE_SCALE_OPTIONS.findIndex((o) => o.value === scaleConfig.value);
  const isTidyLayout =
    block.tableLayoutMode === "autoFit" ||
    block.tableLayoutMode === "equal" ||
    block.tableLayoutMode === "compact";
  const columnIsNumeric = Array.from({ length: colCount }, (_, cIdx) => {
    const bodyCells = rows.slice(1).map((r) => (r[cIdx] ?? "").trim()).filter(Boolean);
    return bodyCells.length > 0 && bodyCells.every((c) => isNumericCellText(c));
  });
  const persistedHeight =
    typeof block.customHeight === "number" && Number.isFinite(block.customHeight)
      ? Math.max(100, Math.min(1600, Math.round(block.customHeight)))
      : null;
  const activeHeight = liveHeight ?? persistedHeight;

  useEffect(() => {
    if (!activeCell) return;
    function onOutsideMouseDown(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setActiveCell(null);
      }
    }
    window.addEventListener("mousedown", onOutsideMouseDown);
    return () => window.removeEventListener("mousedown", onOutsideMouseDown);
  }, [activeCell]);

  function stepTableScale(direction: "smaller" | "larger") {
    // Options are ordered 100, 85, 75, 65 (larger -> smaller).
    const nextIdx =
      direction === "smaller"
        ? Math.min(TABLE_SCALE_OPTIONS.length - 1, scaleIdx + 1)
        : Math.max(0, scaleIdx - 1);
    const nextScale = TABLE_SCALE_OPTIONS[nextIdx]?.value ?? 100;
    if (nextScale !== scaleConfig.value) {
      onChange({ tableScale: nextScale });
    }
  }

  function applySuperscriptToActiveCell() {
    if (!activeCell) return;
    const { r, c } = activeCell;
    const currentText = rows[r]?.[c] ?? "";
    const el = activeTextareaRef.current;
    const start = el ? el.selectionStart : currentText.length;
    const end = el ? el.selectionEnd : currentText.length;
    const result = toggleSuperscriptSelection(currentText, start, end);
    updateCell(r, c, result.text);
    if (el) {
      requestAnimationFrame(() => {
        el.focus();
        el.setSelectionRange(result.caretStart, result.caretEnd);
      });
    }
  }

  function updateCell(rIdx: number, cIdx: number, value: string) {
    const nextRows = rows.map((row, ri) =>
      ri === rIdx ? row.map((cell, ci) => (ci === cIdx ? value : cell)) : row
    );
    onChange({ rows: nextRows });
  }

  function addColumnRight() {
    const idx = activeCell ? activeCell.c + 1 : colCount;
    const nextRows = rows.map((row) => [
      ...row.slice(0, idx),
      "",
      ...row.slice(idx),
    ]);
    const insertedWeight = 100 / colCount;
    const rawWidths = [
      ...basePercents.slice(0, idx),
      insertedWeight,
      ...basePercents.slice(idx),
    ];
    const nextWidths = normalizeColumnPercents(rawWidths, colCount + 1).map(
      (p) => Math.round(p * 10) / 10
    );
    onChange({ rows: nextRows, colWidths: nextWidths });
    setActiveCell({ r: activeCell?.r ?? 0, c: idx });
  }

  function deleteActiveColumn() {
    if (colCount <= 1) {
      onDeleteBlock();
      return;
    }
    const idx = activeCell?.c ?? colCount - 1;
    const nextRows = rows.map((row) => row.filter((_, ci) => ci !== idx));
    const remaining = basePercents.filter((_, ci) => ci !== idx);
    const nextWidths = normalizeColumnPercents(remaining, colCount - 1).map(
      (p) => Math.round(p * 10) / 10
    );
    onChange({ rows: nextRows, colWidths: nextWidths });
    setActiveCell({ r: activeCell?.r ?? 0, c: Math.max(0, idx - 1) });
  }

  function addRowBelow() {
    const idx = activeCell ? activeCell.r + 1 : rows.length;
    const emptyRow = Array.from({ length: colCount }, () => "");
    const nextRows = [...rows.slice(0, idx), emptyRow, ...rows.slice(idx)];
    onChange({ rows: nextRows });
    setActiveCell({ r: idx, c: activeCell?.c ?? 0 });
  }

  function deleteActiveRow() {
    if (rows.length <= 1) {
      onDeleteBlock();
      return;
    }
    const idx = activeCell?.r ?? rows.length - 1;
    const nextRows = rows.filter((_, ri) => ri !== idx);
    onChange({ rows: nextRows });
    setActiveCell({ r: Math.max(0, idx - 1), c: activeCell?.c ?? 0 });
  }

  function startColResize(colIndex: number, event: React.PointerEvent) {
    if (!isAdmin || colIndex >= colCount - 1) return;
    event.preventDefault();
    event.stopPropagation();

    const startX = event.clientX;
    const tableWidth = tableRef.current?.getBoundingClientRect().width || 640;
    const startPercents = [...colPercents];
    const leftStart = startPercents[colIndex] ?? 100 / colCount;
    const rightStart = startPercents[colIndex + 1] ?? 100 / colCount;
    const pairTotal = leftStart + rightStart;
    const minColPct = Math.min(10, pairTotal / 3);
    let latestPercents = [...startPercents];

    function handleMove(moveEvent: PointerEvent) {
      const deltaPct = ((moveEvent.clientX - startX) / tableWidth) * 100;
      const nextLeft = Math.max(
        minColPct,
        Math.min(pairTotal - minColPct, leftStart + deltaPct)
      );
      const nextRight = pairTotal - nextLeft;
      latestPercents = startPercents.map((pct, i) => {
        if (i === colIndex) return Math.round(nextLeft * 10) / 10;
        if (i === colIndex + 1) return Math.round(nextRight * 10) / 10;
        return Math.round(pct * 10) / 10;
      });
      setLivePercents(latestPercents);
    }

    function handleUp() {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
      window.removeEventListener("pointercancel", handleUp);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      setLivePercents(null);
      onChange({ colWidths: latestPercents });
    }

    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
    window.addEventListener("pointercancel", handleUp);
  }

  function startVerticalResize(event: React.PointerEvent) {
    if (!isAdmin) return;
    event.preventDefault();
    event.stopPropagation();

    const startY = event.clientY;
    const startHeight =
      tableRef.current?.getBoundingClientRect().height ??
      persistedHeight ??
      160;
    let latestHeight = Math.max(100, Math.min(1600, Math.round(startHeight)));

    function handleMove(moveEvent: PointerEvent) {
      latestHeight = Math.max(
        100,
        Math.min(1600, Math.round(startHeight + (moveEvent.clientY - startY)))
      );
      setLiveHeight(latestHeight);
    }

    function handleUp() {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
      window.removeEventListener("pointercancel", handleUp);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      setLiveHeight(null);
      onChange({ customHeight: latestHeight });
    }

    document.body.style.cursor = "ns-resize";
    document.body.style.userSelect = "none";
    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
    window.addEventListener("pointercancel", handleUp);
  }

  return (
    <div ref={containerRef} className="my-2">
      {isAdmin && activeCell && (
        <div
          role="toolbar"
          aria-label="Kontrol tabel"
          className="mb-1.5 inline-flex max-w-full flex-wrap items-center gap-1 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/95 px-1.5 py-1 text-xs shadow-sm backdrop-blur-sm"
        >
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              addColumnRight();
            }}
            className="min-h-[28px] rounded-[5px] px-2 text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          >
            + Kolom Kanan
          </button>
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              deleteActiveColumn();
            }}
            className="min-h-[28px] rounded-[5px] px-2 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            Hapus Kolom
          </button>
          <span aria-hidden="true" className="mx-0.5 h-3.5 w-px bg-[var(--border-subtle)]" />
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              addRowBelow();
            }}
            className="min-h-[28px] rounded-[5px] px-2 text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          >
            + Baris Bawah
          </button>
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              deleteActiveRow();
            }}
            className="min-h-[28px] rounded-[5px] px-2 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            Hapus Baris
          </button>
          <span aria-hidden="true" className="mx-0.5 h-3.5 w-px bg-[var(--border-subtle)]" />
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              applySuperscriptToActiveCell();
            }}
            aria-label="Pangkat (Superscript)"
            title="Pangkat / Superscript (Ctrl+.)"
            className="inline-flex min-h-[28px] min-w-[28px] items-center justify-center rounded-[5px] px-1.5 font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          >
            <span>
              X<sup className="ml-[1px] text-[9px]">2</sup>
            </span>
          </button>
          <span aria-hidden="true" className="mx-0.5 h-3.5 w-px bg-[var(--border-subtle)]" />
          <div
            className="inline-flex items-center gap-0.5 rounded-[5px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]/70 p-0.5"
            aria-label="Skala ukuran tabel"
          >
            <button
              type="button"
              disabled={scaleIdx >= TABLE_SCALE_OPTIONS.length - 1}
              onMouseDown={(e) => {
                e.preventDefault();
                stepTableScale("smaller");
              }}
              aria-label="Perkecil tabel"
              title="Perkecil keseluruhan tabel"
              className="flex h-6 w-6 items-center justify-center rounded-[4px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-35"
            >
              <Minus className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
            </button>
            <select
              id={`table-scale-${block.id}`}
              name={`table-scale-${block.id}`}
              aria-label="Pilih skala ukuran tabel"
              value={scaleConfig.value}
              onChange={(e) => {
                const next = Number(e.target.value) as TableScale;
                onChange({ tableScale: next });
              }}
              className="h-6 rounded-[4px] bg-transparent px-1 text-[11px] font-medium text-[var(--text-primary)] focus:outline-none"
            >
              {TABLE_SCALE_OPTIONS.map((opt) => (
                <option
                  key={opt.value}
                  value={opt.value}
                  className="bg-[var(--bg-canvas)] text-[var(--text-primary)]"
                >
                  {opt.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={scaleIdx <= 0}
              onMouseDown={(e) => {
                e.preventDefault();
                stepTableScale("larger");
              }}
              aria-label="Perbesar tabel"
              title="Perbesar keseluruhan tabel"
              className="flex h-6 w-6 items-center justify-center rounded-[4px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-35"
            >
              <Plus className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
          {persistedHeight !== null && (
            <>
              <span aria-hidden="true" className="mx-0.5 h-3.5 w-px bg-[var(--border-subtle)]" />
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  onChange({ customHeight: null });
                }}
                className="min-h-[28px] rounded-[5px] px-2 text-[var(--accent)] hover:bg-[var(--bg-hover)]"
              >
                Tinggi Auto
              </button>
            </>
          )}
          <span aria-hidden="true" className="mx-0.5 h-3.5 w-px bg-[var(--border-subtle)]" />
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              onDeleteBlock();
            }}
            className="min-h-[28px] rounded-[5px] px-2 text-[var(--text-secondary)] hover:bg-[var(--danger-bg)] hover:text-[var(--danger)]"
          >
            Hapus Tabel
          </button>
        </div>
      )}

      <div className="group/table relative w-full max-w-full">
        <div className="w-full max-w-full overflow-x-auto overflow-y-visible">
          <table
            ref={tableRef}
            className={`w-full table-fixed border-collapse text-left ${scaleConfig.tableTextClass} ${scaleConfig.narrowMinWidthClass(colCount)}`}
            style={activeHeight !== null ? { height: `${activeHeight}px` } : undefined}
          >
            <colgroup>
              {colPercents.map((pct, i) => (
                <col key={i} style={{ width: `${pct}%` }} />
              ))}
            </colgroup>
            <tbody>
              {rows.map((row, rIdx) => {
                const isHeader = rIdx === 0;
                const CellTag = isHeader ? "th" : "td";
                return (
                  <tr key={rIdx}>
                    {row.map((cell, cIdx) => {
                      const isCellEditing =
                        isAdmin && activeCell?.r === rIdx && activeCell?.c === cIdx;
                      const alignNumeric =
                        isTidyLayout &&
                        ((!isHeader && isNumericCellText(cell)) ||
                          (isHeader && columnIsNumeric[cIdx]));
                      return (
                        <CellTag
                          key={cIdx}
                          onClick={() => isAdmin && setActiveCell({ r: rIdx, c: cIdx })}
                          className={`relative border border-[color-mix(in_srgb,var(--border-control)_45%,var(--border-subtle))] ${scaleConfig.cellPadClass} ${
                            isTidyLayout ? "align-middle" : "align-top"
                          } whitespace-normal break-words [overflow-wrap:anywhere] ${
                            isHeader ? "bg-[var(--bg-surface)] font-semibold text-[var(--text-primary)]" : ""
                          } ${alignNumeric ? "text-center tabular-nums" : "text-left"} ${
                            isCellEditing
                              ? "ring-1 ring-inset ring-[var(--accent)]"
                              : isAdmin
                                ? "cursor-text"
                                : ""
                          }`}
                        >
                          {isCellEditing ? (
                            <AutoGrowCellTextarea
                              autoFocus
                              textareaRef={(el) => {
                                activeTextareaRef.current = el;
                              }}
                              value={cell}
                              onFocus={() => setActiveCell({ r: rIdx, c: cIdx })}
                              onChange={(val) => updateCell(rIdx, cIdx, val)}
                              onEscape={() => setActiveCell(null)}
                              placeholder={isHeader ? `Kolom ${cIdx + 1}` : ""}
                              ariaLabel={`Baris ${rIdx + 1} kolom ${cIdx + 1}`}
                              className={`text-[inherit] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 ${
                                alignNumeric ? "text-center tabular-nums" : ""
                              }`}
                            />
                          ) : (
                            <div className="min-h-[1.25em] whitespace-normal break-words [overflow-wrap:anywhere] leading-snug">
                              {cell ? (
                                <InlineText
                                  text={cell}
                                  allPages={allPages}
                                  onSelectPageById={onSelectPageById}
                                />
                              ) : isAdmin && isHeader ? (
                                <span className="text-[var(--text-secondary)]/55">
                                  Kolom {cIdx + 1}
                                </span>
                              ) : (
                                "\u00A0"
                              )}
                            </div>
                          )}

                          {isAdmin && cIdx < colCount - 1 && (
                            <span
                              role="separator"
                              aria-orientation="vertical"
                              aria-label={`Ubah proporsi lebar kolom ${cIdx + 1}`}
                              onPointerDown={(e) => startColResize(cIdx, e)}
                              className="column-resize-handle touch-none opacity-0 transition-opacity hover:opacity-100"
                            />
                          )}
                        </CellTag>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {isAdmin && (
          <div
            role="separator"
            aria-orientation="horizontal"
            aria-label="Tarik ke bawah untuk mengatur tinggi tabel"
            title="Tarik ke atas/bawah untuk ubah tinggi tabel (klik ganda untuk reset otomatis)"
            onPointerDown={startVerticalResize}
            onDoubleClick={() => {
              if (persistedHeight !== null) onChange({ customHeight: null });
            }}
            className="group/handle relative mt-0.5 flex h-4 w-full touch-none cursor-ns-resize select-none items-center justify-center rounded-b-[6px] transition-colors hover:bg-[var(--bg-hover)]/70"
          >
            <span
              className={`h-1 rounded-full transition-all duration-150 ${
                liveHeight !== null
                  ? "w-16 bg-[var(--accent)]"
                  : "w-12 bg-[var(--border-control)]/50 group-hover/table:bg-[var(--border-control)] group-hover/handle:w-16 group-hover/handle:bg-[var(--accent)]"
              }`}
            />
            {liveHeight !== null && (
              <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 rounded bg-[var(--bg-surface)] px-1.5 py-0.5 font-code text-[10px] font-medium text-[var(--accent)] shadow-sm ring-1 ring-[var(--border-subtle)]">
                {liveHeight}px
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function pickAttachmentIcon(name: string, mimeType: string) {
  const lower = name.toLowerCase();
  if (
    /\.(zip|rar|7z|tar|gz|backup)$/.test(lower) ||
    mimeType.includes("zip") ||
    mimeType.includes("compressed")
  ) {
    return FileArchive;
  }
  if (/\.(pkt|rsc|conf|cfg|py|sh|json|yaml|yml)$/.test(lower)) {
    return FileCode2;
  }
  if (/\.(xls|xlsx|csv)$/.test(lower) || mimeType.includes("spreadsheet")) {
    return FileSpreadsheet;
  }
  if (/\.(pdf|doc|docx|txt|md)$/.test(lower) || mimeType.includes("pdf") || mimeType.includes("text")) {
    return FileText;
  }
  return File;
}

function extractFileExtension(name: string): string | null {
  const match = name.trim().match(/\.([a-z0-9]{1,8})$/i);
  return match?.[1] ? match[1].toUpperCase() : null;
}

export function DriveAttachmentBlockView({
  block,
  isAdmin,
  onReplace,
  onChange,
}: {
  block: EditorBlock;
  isAdmin: boolean;
  onReplace: () => void;
  onChange?: (patch: Partial<EditorBlock>) => void;
}) {
  const name = block.name || "Lampiran";
  const size = block.size ?? 0;
  const mimeType = block.mimeType ?? "";
  const extBadge = extractFileExtension(name);
  const safeUrl = sanitizeSafeUrl(block.url ?? "");
  const fileId = block.fileId || extractDriveFileId(safeUrl ?? undefined);
  const downloadUrl = fileId
    ? `https://drive.google.com/uc?export=download&id=${encodeURIComponent(fileId)}`
    : safeUrl;
  const isPdfUrl = Boolean(
    safeUrl &&
      (/\.pdf(?:[?#].*)?$/i.test(safeUrl) ||
        /\.pdf$/i.test(name) ||
        mimeType.includes("pdf"))
  );
  const isDrivePreviewable = Boolean(
    fileId &&
      (/\.(pdf|ppt|pptx)$/i.test(name) ||
        mimeType.includes("pdf") ||
        mimeType.includes("presentation"))
  );
  const previewUrl = isDrivePreviewable
    ? `https://drive.google.com/file/d/${fileId}/preview`
    : isPdfUrl && safeUrl
      ? safeUrl
      : null;

  const [previewOpen, setPreviewOpen] = useState(Boolean(previewUrl));
  const [iframeLoaded, setIframeLoaded] = useState(false);
  const [fullscreenOpen, setFullscreenOpen] = useState(false);
  const [urlEditorOpen, setUrlEditorOpen] = useState(!safeUrl && isAdmin);
  const [draftUrl, setDraftUrl] = useState(block.url ?? "");
  const [draftName, setDraftName] = useState(block.name ?? "");
  const IconComp = pickAttachmentIcon(name, mimeType);

  useEffect(() => {
    setIframeLoaded(false);
  }, [previewUrl, previewOpen]);

  useEffect(() => {
    if (!fullscreenOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setFullscreenOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [fullscreenOpen]);

  return (
    <div className="my-2 overflow-hidden rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
      <div className="flex flex-wrap items-center justify-between gap-2.5 px-3.5 py-3">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[7px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--accent)]">
            <IconComp className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              {isAdmin && onChange ? (
                <input
                  id={`drive-att-name-${block.id}`}
                  name={`drive-att-name-${block.id}`}
                  type="text"
                  autoComplete="off"
                  value={block.name ?? ""}
                  onChange={(e) => onChange({ name: e.target.value })}
                  placeholder="Nama file lampiran..."
                  aria-label="Nama file lampiran"
                  className="min-w-[140px] flex-1 bg-transparent text-sm font-medium text-[var(--text-primary)] focus:outline-none"
                />
              ) : (
                <p className="truncate text-sm font-medium text-[var(--text-primary)]">{name}</p>
              )}
              {extBadge && (
                <span className="rounded bg-[var(--accent)]/12 px-1.5 py-0.5 font-code text-[10px] font-semibold text-[var(--accent)]">
                  .{extBadge}
                </span>
              )}
              <span className="text-[11px] text-[var(--text-secondary)]">
                {size > 0 ? formatFileSize(size) : "Google Drive"}
              </span>
            </div>

            {isAdmin && onChange ? (
              <input
                id={`drive-att-desc-${block.id}`}
                name={`drive-att-desc-${block.id}`}
                type="text"
                autoComplete="off"
                value={block.description ?? ""}
                onChange={(e) => onChange({ description: e.target.value })}
                placeholder="Deskripsi singkat file (opsional, mis. Lab Packet Tracer VLAN)..."
                aria-label="Deskripsi singkat lampiran"
                className="mt-0.5 w-full bg-transparent text-xs text-[var(--text-secondary)] placeholder:text-[var(--text-secondary)]/55 focus:outline-none"
              />
            ) : (
              block.description && (
                <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                  {block.description}
                </p>
              )
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {previewUrl && (
            <>
              <button
                type="button"
                onClick={() => setPreviewOpen((prev) => !prev)}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
              >
                {previewOpen ? (
                  <>
                    <EyeOff className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                    <span>Sembunyikan Preview</span>
                  </>
                ) : (
                  <>
                    <Eye className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                    <span>Tampilkan Preview</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => setFullscreenOpen(true)}
                aria-label="Tampilkan PDF layar penuh"
                title="Layar Penuh"
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
              >
                <Maximize2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>Layar Penuh</span>
              </button>
            </>
          )}
          {downloadUrl && (
            <a
              href={downloadUrl}
              target="_blank"
              rel="noopener noreferrer"
              download={name}
              className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-[6px] bg-[var(--accent)] px-3 text-xs font-medium text-[var(--accent-contrast)] no-underline hover:bg-[var(--accent-hover)]"
            >
              <Download className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Download</span>
            </a>
          )}
          {safeUrl && safeUrl !== downloadUrl && (
            <a
              href={safeUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Buka file di Google Drive"
              title="Buka di Drive"
              className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] no-underline hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            </a>
          )}
          {isAdmin && onChange && (
            <button
              type="button"
              onClick={() => {
                setDraftUrl(block.url ?? "");
                setDraftName(block.name ?? "");
                setUrlEditorOpen((prev) => !prev);
              }}
              aria-label="Tempel tautan file atau Google Drive"
              title="Tempel tautan Drive / URL"
              className="flex h-[34px] w-[34px] items-center justify-center rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              <Link2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            </button>
          )}
          {isAdmin && (
            <button
              type="button"
              onClick={onReplace}
              aria-label="Unggah atau ganti file dari Google Drive"
              title="Unggah / ganti file Drive"
              className="flex h-[34px] w-[34px] items-center justify-center rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {isAdmin && urlEditorOpen && onChange && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const normalized = normalizeAndSanitizeUrl(draftUrl);
            if (!normalized) return;
            const extractedId = extractDriveFileId(normalized);
            const fallbackName =
              draftName.trim() ||
              normalized.split("/").pop()?.split("?")[0] ||
              "Dokumen.pdf";
            onChange({
              url: normalized,
              fileId: extractedId,
              name: fallbackName,
              mimeType: /\.pdf(?:[?#].*)?$/i.test(normalized)
                ? "application/pdf"
                : block.mimeType || "application/pdf",
            });
            setUrlEditorOpen(false);
            setPreviewOpen(true);
          }}
          className="flex flex-wrap items-center gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5"
        >
          <input
            id={`drive-pdf-name-${block.id}`}
            name={`drive-pdf-name-${block.id}`}
            type="text"
            autoComplete="off"
            value={draftName}
            onChange={(e) => setDraftName(e.target.value)}
            placeholder="Nama dokumen (mis. Modul Jaringan.pdf)"
            aria-label="Nama dokumen PDF"
            className="h-8 min-w-0 flex-1 rounded-[5px] border border-[var(--border-control)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--text-primary)] sm:min-w-[160px]"
          />
          <input
            id={`drive-pdf-url-${block.id}`}
            name={`drive-pdf-url-${block.id}`}
            type="url"
            autoComplete="off"
            value={draftUrl}
            onChange={(e) => setDraftUrl(e.target.value)}
            placeholder="Tempel tautan PDF atau Google Drive..."
            aria-label="Tautan PDF atau Google Drive"
            className="h-8 w-full min-w-0 flex-[2] rounded-[5px] border border-[var(--border-control)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--text-primary)] sm:w-auto sm:min-w-[200px]"
          />
          <button
            type="submit"
            className="h-8 rounded-[5px] bg-[var(--accent)] px-3 text-xs font-medium text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)]"
          >
            Simpan Tautan
          </button>
        </form>
      )}

      {previewUrl && previewOpen && (
        <div className="relative h-[520px] border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
          {!iframeLoaded && (
            <div
              aria-hidden="true"
              className="shanz-skeleton absolute inset-0 flex items-center justify-center"
            >
              <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/90 px-3 py-1 text-xs text-[var(--text-secondary)]">
                Memuat pratinjau dokumen...
              </span>
            </div>
          )}
          <iframe
            src={previewUrl}
            title={`Pratinjau ${name}`}
            loading="lazy"
            onLoad={() => setIframeLoaded(true)}
            className={`h-[520px] w-full max-w-full border-0 transition-opacity duration-200 ${
              iframeLoaded ? "opacity-100" : "opacity-0"
            }`}
            allow="autoplay; fullscreen"
          />
        </div>
      )}

      {fullscreenOpen && previewUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Pratinjau layar penuh ${name}`}
          className="fixed inset-0 z-50 flex flex-col bg-black/80 p-2 backdrop-blur-sm sm:p-4"
        >
          <div className="mb-2 flex items-center justify-between gap-2 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2">
            <div className="flex min-w-0 items-center gap-2">
              <FileText className="h-4 w-4 shrink-0 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
              <span className="truncate text-sm font-medium text-[var(--text-primary)]">
                {name}
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              {safeUrl && (
                <a
                  href={safeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[32px] items-center gap-1.5 rounded-[6px] border border-[var(--border-control)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--text-primary)] no-underline hover:bg-[var(--bg-hover)]"
                >
                  <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  <span>Buka / Unduh</span>
                </a>
              )}
              <button
                type="button"
                onClick={() => setFullscreenOpen(false)}
                aria-label="Tutup layar penuh"
                className="inline-flex min-h-[32px] items-center gap-1 rounded-[6px] bg-[var(--accent)] px-2.5 text-xs font-medium text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)]"
              >
                <X className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>Tutup</span>
              </button>
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-hidden rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
            <iframe
              src={previewUrl}
              title={`Pratinjau layar penuh ${name}`}
              className="h-full w-full border-0"
              allow="autoplay; fullscreen"
            />
          </div>
        </div>
      )}
    </div>
  );
}

function extractDomain(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

function buildFallbackTitle(url: string): string {
  try {
    const parsed = new URL(url);
    const domain = parsed.hostname.replace(/^www\./, "");
    const seg = parsed.pathname
      .split("/")
      .filter(Boolean)
      .pop();
    if (!seg) return domain;
    const cleaned = decodeURIComponent(seg)
      .replace(/[-_]+/g, " ")
      .replace(/\.[a-z0-9]+$/i, "")
      .trim();
    return cleaned ? `${cleaned} (${domain})` : domain;
  } catch {
    return url;
  }
}

function buildFaviconUrl(url: string): string {
  const domain = extractDomain(url);
  return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=64`;
}

async function fetchWebsiteMetadata(url: string): Promise<{
  title: string;
  description: string;
  favicon: string;
}> {
  const fallbackTitle = buildFallbackTitle(url);
  const fallbackFavicon = buildFaviconUrl(url);
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 3500);

  try {
    const res = await fetch(
      `https://api.microlink.io/?url=${encodeURIComponent(url)}`,
      { signal: controller.signal }
    );
    if (!res.ok) {
      return { title: fallbackTitle, description: "", favicon: fallbackFavicon };
    }
    const payload = (await res.json()) as {
      status?: string;
      data?: {
        title?: string | null;
        description?: string | null;
        logo?: { url?: string | null } | null;
      };
    };
    const data = payload?.data;
    const rawLogo = typeof data?.logo?.url === "string" ? sanitizeImageUrl(data.logo.url) : null;
    return {
      title: data?.title?.trim() || fallbackTitle,
      description: data?.description?.trim() || "",
      favicon: rawLogo ?? fallbackFavicon,
    };
  } catch {
    return { title: fallbackTitle, description: "", favicon: fallbackFavicon };
  } finally {
    window.clearTimeout(timer);
  }
}

export function BookmarkBlockView({
  block,
  isAdmin,
  onChange,
}: {
  block: EditorBlock;
  isAdmin: boolean;
  onChange: (patch: Partial<EditorBlock>) => void;
}) {
  const safeUrl = normalizeAndSanitizeUrl(block.url ?? "");
  const [editing, setEditing] = useState(!safeUrl && isAdmin);
  const [draftUrl, setDraftUrl] = useState(block.url ?? "");
  const [draftTitle, setDraftTitle] = useState(block.title ?? "");
  const [draftDesc, setDraftDesc] = useState(block.description ?? "");
  const [draftFavicon, setDraftFavicon] = useState(block.favicon ?? "");
  const [fetchingMeta, setFetchingMeta] = useState(false);
  const [faviconBroken, setFaviconBroken] = useState(false);

  async function handleFetchMeta() {
    const normalized = normalizeAndSanitizeUrl(draftUrl);
    if (!normalized) return;
    setFetchingMeta(true);
    try {
      const meta = await fetchWebsiteMetadata(normalized);
      setDraftTitle((prev) => prev.trim() || meta.title);
      setDraftDesc((prev) => prev.trim() || meta.description);
      setDraftFavicon(meta.favicon);
    } finally {
      setFetchingMeta(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const normalized = normalizeAndSanitizeUrl(draftUrl);
    if (!normalized) return;

    let finalTitle = draftTitle.trim();
    let finalDesc = draftDesc.trim();
    let finalFavicon = sanitizeImageUrl(draftFavicon) ?? buildFaviconUrl(normalized);

    if (!finalTitle) {
      setFetchingMeta(true);
      try {
        const meta = await fetchWebsiteMetadata(normalized);
        finalTitle = meta.title;
        if (!finalDesc) finalDesc = meta.description;
        finalFavicon = meta.favicon;
      } finally {
        setFetchingMeta(false);
      }
    }

    setFaviconBroken(false);
    onChange({
      url: normalized,
      title: finalTitle || extractDomain(normalized),
      description: finalDesc,
      favicon: finalFavicon,
    });
    setEditing(false);
  }

  if (isAdmin && editing) {
    return (
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="my-2 space-y-2.5 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5"
      >
        <div className="flex flex-wrap items-center gap-2">
          <input
            id={`bookmark-url-${block.id}`}
            name={`bookmark-url-${block.id}`}
            type="text"
            autoComplete="off"
            autoFocus
            value={draftUrl}
            onChange={(e) => setDraftUrl(e.target.value)}
            placeholder="Tempel URL website eksternal (mis. https://docs.mikrotik.com)..."
            aria-label="Alamat URL bookmark"
            className="min-h-[36px] w-full min-w-0 flex-1 rounded-[6px] border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3 text-sm text-[var(--text-primary)] sm:w-auto sm:min-w-[180px]"
          />
          <button
            type="button"
            disabled={fetchingMeta || !draftUrl.trim()}
            onClick={() => void handleFetchMeta()}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-50"
          >
            {fetchingMeta ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <Sparkles className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
            )}
            <span>Ambil Info</span>
          </button>
        </div>

        <div className="grid gap-2 sm:grid-cols-2">
          <input
            id={`bookmark-title-${block.id}`}
            name={`bookmark-title-${block.id}`}
            type="text"
            autoComplete="off"
            value={draftTitle}
            onChange={(e) => setDraftTitle(e.target.value)}
            placeholder="Judul halaman (otomatis jika dikosongkan)"
            aria-label="Judul bookmark"
            className="min-h-[36px] rounded-[6px] border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3 text-xs text-[var(--text-primary)]"
          />
          <input
            id={`bookmark-desc-${block.id}`}
            name={`bookmark-desc-${block.id}`}
            type="text"
            autoComplete="off"
            value={draftDesc}
            onChange={(e) => setDraftDesc(e.target.value)}
            placeholder="Deskripsi singkat website (opsional)"
            aria-label="Deskripsi bookmark"
            className="min-h-[36px] rounded-[6px] border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3 text-xs text-[var(--text-primary)]"
          />
        </div>

        <div className="flex items-center justify-end gap-1.5">
          {safeUrl && (
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="min-h-[32px] rounded-[5px] px-2.5 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
            >
              Batal
            </button>
          )}
          <button
            type="submit"
            disabled={fetchingMeta}
            className="inline-flex min-h-[32px] items-center gap-1.5 rounded-[5px] bg-[var(--accent)] px-3 text-xs font-medium text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] disabled:opacity-60"
          >
            {fetchingMeta && (
              <Loader2 className="h-3 w-3 animate-spin" strokeWidth={1.75} aria-hidden="true" />
            )}
            <span>Simpan Web Bookmark</span>
          </button>
        </div>
      </form>
    );
  }

  if (!safeUrl) return null;
  const domain = extractDomain(safeUrl);
  const faviconSrc = block.favicon || buildFaviconUrl(safeUrl);

  return (
    <div className="my-2 flex items-stretch justify-between gap-2 overflow-hidden rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] transition-colors hover:border-[var(--accent)]/60">
      <a
        href={safeUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="flex min-w-0 flex-1 flex-col justify-between gap-2 px-4 py-3 no-underline"
      >
        <div className="min-w-0">
          <span className="block truncate text-sm font-medium text-[var(--text-primary)]">
            {block.title || domain}
          </span>
          {block.description && (
            <span className="mt-1 line-clamp-2 text-xs leading-relaxed text-[var(--text-secondary)]">
              {block.description}
            </span>
          )}
        </div>

        <span className="flex items-center gap-2 text-[11px] text-[var(--text-secondary)]">
          {!faviconBroken ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={faviconSrc}
              alt=""
              width={16}
              height={16}
              loading="lazy"
              onError={() => setFaviconBroken(true)}
              className="h-4 w-4 shrink-0 rounded-[3px] object-contain"
            />
          ) : (
            <Globe className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
          )}
          <span className="truncate font-medium text-[var(--text-primary)]/80">{domain}</span>
          <ExternalLink className="h-3 w-3 shrink-0 opacity-70" strokeWidth={1.75} aria-hidden="true" />
        </span>
      </a>

      {isAdmin && (
        <button
          type="button"
          onClick={() => {
            setDraftUrl(block.url ?? "");
            setDraftTitle(block.title ?? "");
            setDraftDesc(block.description ?? "");
            setDraftFavicon(block.favicon ?? "");
            setEditing(true);
          }}
          aria-label="Edit web bookmark"
          title="Edit web bookmark"
          className="m-2 flex h-8 w-8 shrink-0 items-center justify-center self-center rounded-[5px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
        >
          <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
