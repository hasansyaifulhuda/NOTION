"use client";

import { useEffect, useRef, useState } from "react";
import {
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  GitCompareArrows,
  Minus,
  Plus,
  RotateCcw,
  TableProperties,
  Terminal,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import type {
  DiagnosticStepItem,
  DiffComparisonData,
  EditorBlock,
  IpTableMode,
  TableScale,
  WorkspacePage,
} from "@/types/workspace";
import { HighlightedCodeSurface } from "@/components/editor/CodeBlockView";
import { InlineText } from "@/components/editor/InlineText";
import {
  AutoGrowCellTextarea,
  isNumericCellText,
  resolveTableScale,
  TABLE_SCALE_OPTIONS,
} from "@/components/editor/SpecialBlocks";

// Dynamic IP allocation table block (IPv4 / IPv6 / Dual-Stack).

const IP_TABLE_HEADERS: Record<IpTableMode, string[]> = {
  ipv4: [
    "Perangkat",
    "Interface",
    "IPv4 Address",
    "Subnet Mask / CIDR",
    "Gateway",
    "Keterangan",
  ],
  ipv6: [
    "Perangkat",
    "Interface",
    "IPv6 Global / Link-Local",
    "Prefix",
    "Gateway",
    "Keterangan",
  ],
  dual: [
    "Perangkat",
    "Interface",
    "IPv4 / CIDR",
    "IPv6 / Prefix",
    "Gateway",
    "Keterangan",
  ],
};

const IP_MODE_LABELS: Array<{ value: IpTableMode; label: string }> = [
  { value: "ipv4", label: "IPv4" },
  { value: "ipv6", label: "IPv6" },
  { value: "dual", label: "Dual-Stack IPv4 + IPv6" },
];

export function IpTableBlockView({
  block,
  isAdmin,
  allPages,
  onSelectPageById,
  onChange,
}: {
  block: EditorBlock;
  isAdmin: boolean;
  allPages: WorkspacePage[];
  onSelectPageById: (pageId: string) => void;
  onChange: (patch: Partial<EditorBlock>) => void;
}) {
  const mode: IpTableMode = block.ipTableMode ?? "ipv4";
  const defaultHeaders = IP_TABLE_HEADERS[mode];
  const rows =
    block.rows && block.rows.length > 0
      ? block.rows
      : [defaultHeaders, Array.from({ length: defaultHeaders.length }, () => "")];
  const colCount = Math.max(1, rows[0]?.length ?? defaultHeaders.length);
  const basePercents = (() => {
    const safe = Array.from({ length: colCount }, (_, i) => {
      const val = block.colWidths?.[i];
      return typeof val === "number" && Number.isFinite(val) && val > 0 ? val : 1;
    });
    const sum = safe.reduce((acc, w) => acc + w, 0);
    return safe.map((w) => (w / sum) * 100);
  })();

  const [activeCell, setActiveCell] = useState<{ r: number; c: number } | null>(null);
  const [livePercents, setLivePercents] = useState<number[] | null>(null);
  const [liveHeight, setLiveHeight] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const tableRef = useRef<HTMLTableElement>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    };
  }, []);
  const colPercents = livePercents ?? basePercents;
  const scaleConfig = resolveTableScale(block.tableScale);
  const scaleIdx = TABLE_SCALE_OPTIONS.findIndex((o) => o.value === scaleConfig.value);
  const isTidyLayout =
    block.tableLayoutMode === "autoFit" ||
    block.tableLayoutMode === "equal" ||
    block.tableLayoutMode === "compact";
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
    const nextIdx =
      direction === "smaller"
        ? Math.min(TABLE_SCALE_OPTIONS.length - 1, scaleIdx + 1)
        : Math.max(0, scaleIdx - 1);
    const nextScale = TABLE_SCALE_OPTIONS[nextIdx]?.value ?? 100;
    if (nextScale !== scaleConfig.value) {
      onChange({ tableScale: nextScale });
    }
  }

  function switchMode(nextMode: IpTableMode) {
    const nextHeader = [...IP_TABLE_HEADERS[nextMode]];
    const bodyRows = rows.slice(1).map((r) => {
      const padded = [...r];
      while (padded.length < nextHeader.length) padded.push("");
      return padded.slice(0, nextHeader.length);
    });
    const equalPct = Math.round((1000 / nextHeader.length)) / 10;
    const nextWidths = Array.from({ length: nextHeader.length }, () => equalPct);
    onChange({
      ipTableMode: nextMode,
      rows: [nextHeader, ...(bodyRows.length > 0 ? bodyRows : [Array.from({ length: nextHeader.length }, () => "")])],
      colWidths: nextWidths,
    });
  }

  function updateCell(rIdx: number, cIdx: number, value: string) {
    const nextRows = rows.map((row, ri) =>
      ri === rIdx ? row.map((cell, ci) => (ci === cIdx ? value : cell)) : row
    );
    onChange({ rows: nextRows });
  }

  function addColumn() {
    const nextRows = rows.map((row, ri) => [
      ...row,
      ri === 0 ? `Kolom ${colCount + 1}` : "",
    ]);
    const raw = [...basePercents, 100 / colCount];
    const sum = raw.reduce((a, b) => a + b, 0);
    const nextWidths = raw.map((w) => Math.round((w / sum) * 1000) / 10);
    onChange({ rows: nextRows, colWidths: nextWidths });
  }

  function deleteColumn(cIdx: number) {
    if (colCount <= 1) return;
    const nextRows = rows.map((row) => row.filter((_, ci) => ci !== cIdx));
    const remaining = basePercents.filter((_, ci) => ci !== cIdx);
    const sum = remaining.reduce((a, b) => a + b, 0) || 1;
    const nextWidths = remaining.map((w) => Math.round((w / sum) * 1000) / 10);
    onChange({ rows: nextRows, colWidths: nextWidths });
  }

  function addRow() {
    onChange({
      rows: [...rows, Array.from({ length: colCount }, () => "")],
    });
  }

  function deleteRow(rIdx: number) {
    if (rows.length <= 2 || rIdx === 0) return;
    onChange({ rows: rows.filter((_, ri) => ri !== rIdx) });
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
      180;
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

  async function handleCopyTable() {
    const header = `| ${rows[0]!.join(" | ")} |`;
    const sep = `| ${rows[0]!.map(() => "---").join(" | ")} |`;
    const body = rows.slice(1).map((r) => `| ${r.join(" | ")} |`);
    const md = [header, sep, ...body].join("\n");
    try {
      await navigator.clipboard?.writeText(md);
      setCopied(true);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => {
        setCopied(false);
        copyTimerRef.current = null;
      }, 1500);
    } catch {
      // Ignore clipboard denials.
    }
  }

  return (
    <div
      ref={containerRef}
      className="my-2 overflow-hidden rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
            <TableProperties className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
            <span>Tabel Alokasi IP</span>
          </span>

          {isAdmin ? (
            <div className="inline-flex rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-0.5 text-[11px]">
              {IP_MODE_LABELS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={mode === opt.value}
                  onClick={() => switchMode(opt.value)}
                  className={`rounded-[4px] px-2 py-0.5 font-medium transition-colors ${
                    mode === opt.value
                      ? "bg-[var(--accent)] text-[var(--accent-contrast)]"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          ) : (
            <span className="rounded-full bg-[var(--accent)]/12 px-2 py-0.5 font-code text-[10px] font-semibold text-[var(--accent)]">
              {IP_MODE_LABELS.find((m) => m.value === mode)?.label}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {isAdmin && (
            <>
              <button
                type="button"
                onClick={addColumn}
                className="inline-flex h-7 items-center gap-1 rounded-[5px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 text-[11px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
              >
                <Plus className="h-3 w-3 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
                <span>Kolom</span>
              </button>
              <button
                type="button"
                onClick={addRow}
                className="inline-flex h-7 items-center gap-1 rounded-[5px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 text-[11px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
              >
                <Plus className="h-3 w-3 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
                <span>Baris</span>
              </button>
              <div
                className="inline-flex h-7 items-center gap-0.5 rounded-[5px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-0.5"
                aria-label="Skala ukuran tabel alokasi IP"
              >
                <button
                  type="button"
                  disabled={scaleIdx >= TABLE_SCALE_OPTIONS.length - 1}
                  onClick={() => stepTableScale("smaller")}
                  aria-label="Perkecil tabel"
                  title="Perkecil keseluruhan tabel"
                  className="flex h-5 w-5 items-center justify-center rounded-[4px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-35"
                >
                  <Minus className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
                </button>
                <select
                  id={`ip-table-scale-${block.id}`}
                  name={`ip-table-scale-${block.id}`}
                  aria-label="Pilih skala ukuran tabel alokasi IP"
                  value={scaleConfig.value}
                  onChange={(e) =>
                    onChange({ tableScale: Number(e.target.value) as TableScale })
                  }
                  className="h-5 rounded-[4px] bg-transparent px-1 text-[11px] font-medium text-[var(--text-primary)] focus:outline-none"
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
                  onClick={() => stepTableScale("larger")}
                  aria-label="Perbesar tabel"
                  title="Perbesar keseluruhan tabel"
                  className="flex h-5 w-5 items-center justify-center rounded-[4px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-35"
                >
                  <Plus className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
                </button>
              </div>
              {persistedHeight !== null && (
                <button
                  type="button"
                  onClick={() => onChange({ customHeight: null })}
                  className="inline-flex h-7 items-center rounded-[5px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 text-[11px] font-medium text-[var(--accent)] hover:bg-[var(--bg-hover)]"
                >
                  Tinggi Auto
                </button>
              )}
            </>
          )}
          <button
            type="button"
            onClick={() => void handleCopyTable()}
            className="inline-flex h-7 items-center gap-1 rounded-[5px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 text-[11px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          >
            {copied ? (
              <>
                <Check className="h-3 w-3 text-[#27AE60]" strokeWidth={2} aria-hidden="true" />
                <span className="text-[#27AE60]">Tersalin!</span>
              </>
            ) : (
              <>
                <Copy className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                <span>Salin Tabel</span>
              </>
            )}
          </button>
        </div>
      </div>

      <div className="w-full max-w-full overflow-x-auto overflow-y-visible">
        <table
          ref={tableRef}
          className={`w-full table-fixed border-collapse text-left ${scaleConfig.tableTextClass} ${scaleConfig.narrowMinWidthClass(colCount)}`}
          style={activeHeight !== null ? { height: `${activeHeight}px` } : undefined}
        >
          <colgroup>
            {colPercents.map((pct, i) => (
              <col
                key={i}
                style={{
                  width: isAdmin ? `calc((100% - 34px) * ${pct / 100})` : `${pct}%`,
                }}
              />
            ))}
            {isAdmin && <col style={{ width: "34px" }} />}
          </colgroup>
          <thead>
            <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/75">
              {rows[0]!.map((headerCell, cIdx) => {
                const isHeaderEditing =
                  isAdmin && activeCell?.r === 0 && activeCell?.c === cIdx;
                return (
                  <th
                    key={cIdx}
                    onClick={() => isAdmin && setActiveCell({ r: 0, c: cIdx })}
                    className={`group/th relative border-r border-[var(--border-subtle)] ${scaleConfig.cellPadClass} ${
                      isTidyLayout ? "align-middle" : "align-top"
                    } font-semibold text-[var(--text-primary)] whitespace-normal break-words [overflow-wrap:anywhere] last:border-r-0 ${
                      isHeaderEditing
                        ? "ring-1 ring-inset ring-[var(--accent)]"
                        : isAdmin
                          ? "cursor-text"
                          : ""
                    }`}
                  >
                    <div className="flex items-start gap-1">
                      {isHeaderEditing ? (
                        <AutoGrowCellTextarea
                          autoFocus
                          value={headerCell}
                          onChange={(val) => updateCell(0, cIdx, val)}
                          onEscape={() => setActiveCell(null)}
                          ariaLabel={`Header kolom ${cIdx + 1}`}
                          className="min-w-0 flex-1 text-[inherit] font-semibold text-[var(--text-primary)]"
                        />
                      ) : (
                        <span className="min-w-0 flex-1 whitespace-normal break-words [overflow-wrap:anywhere] leading-snug">
                          {headerCell ? (
                            <InlineText
                              text={headerCell}
                              allPages={allPages}
                              onSelectPageById={onSelectPageById}
                            />
                          ) : (
                            "\u00A0"
                          )}
                        </span>
                      )}
                      {isAdmin && colCount > 1 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteColumn(cIdx);
                          }}
                          aria-label={`Hapus kolom ${headerCell || cIdx + 1}`}
                          title="Hapus kolom"
                          className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-[var(--text-secondary)] opacity-0 transition-opacity hover:bg-[var(--danger-bg)] hover:text-[var(--danger)] group-hover/th:opacity-100 focus-visible:opacity-100"
                        >
                          <X className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                        </button>
                      )}
                    </div>
                    {isAdmin && cIdx < colCount - 1 && (
                      <span
                        role="separator"
                        aria-orientation="vertical"
                        aria-label={`Ubah proporsi lebar kolom ${cIdx + 1}`}
                        onPointerDown={(e) => startColResize(cIdx, e)}
                        className="column-resize-handle touch-none opacity-0 transition-opacity hover:opacity-100"
                      />
                    )}
                  </th>
                );
              })}
              {isAdmin && <th aria-label="Aksi baris" className="px-1" />}
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-subtle)]">
            {rows.slice(1).map((row, bodyIdx) => {
              const rIdx = bodyIdx + 1;
              return (
                <tr key={rIdx} className="group/row hover:bg-[var(--bg-hover)]/40">
                  {row.map((cell, cIdx) => {
                    const isIpCol = cIdx >= 2 && cIdx <= 4;
                    const isCellEditing =
                      isAdmin && activeCell?.r === rIdx && activeCell?.c === cIdx;
                    const alignNumeric = isTidyLayout && isNumericCellText(cell);
                    return (
                      <td
                        key={cIdx}
                        onClick={() => isAdmin && setActiveCell({ r: rIdx, c: cIdx })}
                        className={`border-r border-[var(--border-subtle)] ${scaleConfig.cellPadClass} ${
                          isTidyLayout ? "align-middle" : "align-top"
                        } whitespace-normal break-words [overflow-wrap:anywhere] last:border-r-0 ${
                          alignNumeric ? "text-center tabular-nums" : "text-left"
                        } ${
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
                            value={cell}
                            onChange={(val) => updateCell(rIdx, cIdx, val)}
                            onEscape={() => setActiveCell(null)}
                            ariaLabel={`Baris ${rIdx} kolom ${cIdx + 1}`}
                            className={`text-[inherit] text-[var(--text-primary)] ${
                              isIpCol ? "font-code" : ""
                            }`}
                          />
                        ) : (
                          <div
                            className={`min-h-[1.25em] whitespace-normal break-words [overflow-wrap:anywhere] leading-snug ${
                              isIpCol ? "font-code" : ""
                            }`}
                          >
                            {cell ? (
                              <InlineText
                                text={cell}
                                allPages={allPages}
                                onSelectPageById={onSelectPageById}
                              />
                            ) : (
                              "\u00A0"
                            )}
                          </div>
                        )}
                      </td>
                    );
                  })}
                  {isAdmin && (
                    <td className="px-1 py-1.5 text-center align-middle">
                      {rows.length > 2 && (
                        <button
                          type="button"
                          onClick={() => deleteRow(rIdx)}
                          aria-label={`Hapus baris ${rIdx}`}
                          title="Hapus baris"
                          className="flex h-6 w-6 items-center justify-center rounded text-[var(--text-secondary)] opacity-0 transition-opacity hover:bg-[var(--danger-bg)] hover:text-[var(--danger)] group-hover/row:opacity-100 focus-visible:opacity-100"
                        >
                          <Trash2 className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                        </button>
                      )}
                    </td>
                  )}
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
          aria-label="Tarik ke bawah untuk mengatur tinggi tabel alokasi IP"
          title="Tarik ke atas/bawah untuk ubah tinggi tabel (klik ganda untuk reset otomatis)"
          onPointerDown={startVerticalResize}
          onDoubleClick={() => {
            if (persistedHeight !== null) onChange({ customHeight: null });
          }}
          className="group/handle relative flex h-4 w-full touch-none cursor-ns-resize select-none items-center justify-center border-t border-[var(--border-subtle)]/70 bg-[var(--bg-surface)]/45 transition-colors hover:bg-[var(--bg-hover)]/80"
        >
          <span
            className={`h-1 rounded-full transition-all duration-150 ${
              liveHeight !== null
                ? "w-16 bg-[var(--accent)]"
                : "w-12 bg-[var(--border-control)]/55 group-hover/handle:w-16 group-hover/handle:bg-[var(--accent)]"
            }`}
          />
          {liveHeight !== null && (
            <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 rounded bg-[var(--bg-canvas)] px-1.5 py-0.5 font-code text-[10px] font-medium text-[var(--accent)] shadow-sm ring-1 ring-[var(--border-subtle)]">
              {liveHeight}px
            </span>
          )}
        </div>
      )}
    </div>
  );
}

// Troubleshooting diff comparison block (Salah vs Benar).

const DIFF_SYNTAX_OPTIONS = [
  { value: "cisco", label: "Cisco" },
  { value: "mikrotik", label: "MikroTik" },
  { value: "linux", label: "Linux Bash" },
  { value: "python", label: "Programming" },
  { value: "", label: "Teks Biasa" },
];

export function DiffComparisonBlockView({
  block,
  isAdmin,
  onChange,
}: {
  block: EditorBlock;
  isAdmin: boolean;
  onChange: (patch: Partial<EditorBlock>) => void;
}) {
  const data: DiffComparisonData = {
    syntax: block.diffData?.syntax ?? "cisco",
    wrongTitle: block.diffData?.wrongTitle ?? "Konfigurasi Salah / Error",
    wrongCode: block.diffData?.wrongCode ?? "",
    wrongNote: block.diffData?.wrongNote ?? "",
    rightTitle: block.diffData?.rightTitle ?? "Konfigurasi Benar / Solusi",
    rightCode: block.diffData?.rightCode ?? "",
    rightNote: block.diffData?.rightNote ?? "",
  };

  const [copiedSide, setCopiedSide] = useState<"wrong" | "right" | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  function updateDiff(patch: Partial<DiffComparisonData>) {
    onChange({ diffData: { ...data, ...patch } });
  }

  async function handleCopy(side: "wrong" | "right", code: string) {
    if (!code) return;
    try {
      await navigator.clipboard?.writeText(code);
      setCopiedSide(side);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedSide((prev) => (prev === side ? null : prev));
        copyTimerRef.current = null;
      }, 1500);
    } catch {
      // Ignore clipboard denials.
    }
  }

  return (
    <div className="my-3 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
          <GitCompareArrows className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
          <span>Perbandingan Troubleshooting</span>
        </span>

        {isAdmin ? (
          <select
            id={`diff-syntax-${block.id}`}
            name={`diff-syntax-${block.id}`}
            aria-label="Sintaks perbandingan"
            value={data.syntax}
            onChange={(e) => updateDiff({ syntax: e.target.value })}
            className="h-7 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-[11px] font-medium text-[var(--text-primary)] focus:outline-none"
          >
            {DIFF_SYNTAX_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        ) : (
          <span className="rounded-full bg-[var(--bg-surface)] px-2 py-0.5 font-code text-[10px] text-[var(--text-secondary)]">
            {DIFF_SYNTAX_OPTIONS.find((o) => o.value === data.syntax)?.label ?? "Teks Biasa"}
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {/* Left Panel: SALAH / ERROR */}
        <div className="flex flex-col overflow-hidden rounded-[9px] border border-rose-500/30 bg-rose-500/[0.04]">
          <div className="flex items-center justify-between gap-2 border-b border-rose-500/20 px-3 py-2">
            <div className="flex min-w-0 flex-1 items-center gap-1.5">
              <XCircle className="h-4 w-4 shrink-0 text-rose-500" strokeWidth={1.75} aria-hidden="true" />
              {isAdmin ? (
                <input
                  id={`diff-wrong-title-${block.id}`}
                  name={`diff-wrong-title-${block.id}`}
                  type="text"
                  autoComplete="off"
                  value={data.wrongTitle}
                  onChange={(e) => updateDiff({ wrongTitle: e.target.value })}
                  aria-label="Judul panel salah"
                  className="min-w-0 flex-1 bg-transparent text-xs font-semibold text-rose-700 focus:outline-none dark:text-rose-400"
                  style={{ color: "#e11d48" }}
                />
              ) : (
                <span className="truncate text-xs font-semibold" style={{ color: "#e11d48" }}>
                  {data.wrongTitle}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => void handleCopy("wrong", data.wrongCode)}
              className="inline-flex h-6 shrink-0 items-center gap-1 rounded-[4px] border border-rose-500/25 bg-[var(--bg-canvas)] px-2 text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              {copiedSide === "wrong" ? (
                <>
                  <Check className="h-3 w-3 text-[#27AE60]" strokeWidth={2} aria-hidden="true" />
                  <span className="text-[#27AE60]">Tersalin!</span>
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                  <span>Salin</span>
                </>
              )}
            </button>
          </div>

          <div className="flex-1 bg-[#191816]">
            <HighlightedCodeSurface
              code={data.wrongCode}
              language={data.syntax}
              isAdmin={isAdmin}
              wordWrap={false}
              maxHeightClass="max-h-[320px]"
              placeholder="Tulis konfigurasi yang salah / menyebabkan error..."
              ariaLabel="Kode konfigurasi salah"
              onChangeCode={(next) => updateDiff({ wrongCode: next })}
            />
          </div>

          {(isAdmin || data.wrongNote.trim()) && (
            <div className="border-t border-rose-500/20 px-3 py-2">
              {isAdmin ? (
                <input
                  id={`diff-wrong-note-${block.id}`}
                  name={`diff-wrong-note-${block.id}`}
                  type="text"
                  autoComplete="off"
                  value={data.wrongNote}
                  onChange={(e) => updateDiff({ wrongNote: e.target.value })}
                  placeholder="Catatan penyebab error (opsional)..."
                  aria-label="Catatan penyebab error"
                  className="w-full bg-transparent text-xs text-[var(--text-secondary)] placeholder:text-[var(--text-secondary)]/55 focus:outline-none"
                />
              ) : (
                <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                  {data.wrongNote}
                </p>
              )}
            </div>
          )}
        </div>

        {/* Right Panel: BENAR / SOLUSI */}
        <div className="flex flex-col overflow-hidden rounded-[9px] border border-emerald-500/30 bg-emerald-500/[0.04]">
          <div className="flex items-center justify-between gap-2 border-b border-emerald-500/20 px-3 py-2">
            <div className="flex min-w-0 flex-1 items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" strokeWidth={1.75} aria-hidden="true" />
              {isAdmin ? (
                <input
                  id={`diff-right-title-${block.id}`}
                  name={`diff-right-title-${block.id}`}
                  type="text"
                  autoComplete="off"
                  value={data.rightTitle}
                  onChange={(e) => updateDiff({ rightTitle: e.target.value })}
                  aria-label="Judul panel benar"
                  className="min-w-0 flex-1 bg-transparent text-xs font-semibold focus:outline-none"
                  style={{ color: "#10b981" }}
                />
              ) : (
                <span className="truncate text-xs font-semibold" style={{ color: "#10b981" }}>
                  {data.rightTitle}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => void handleCopy("right", data.rightCode)}
              className="inline-flex h-6 shrink-0 items-center gap-1 rounded-[4px] border border-emerald-500/25 bg-[var(--bg-canvas)] px-2 text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              {copiedSide === "right" ? (
                <>
                  <Check className="h-3 w-3 text-[#27AE60]" strokeWidth={2} aria-hidden="true" />
                  <span className="text-[#27AE60]">Tersalin!</span>
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                  <span>Salin</span>
                </>
              )}
            </button>
          </div>

          <div className="flex-1 bg-[#191816]">
            <HighlightedCodeSurface
              code={data.rightCode}
              language={data.syntax}
              isAdmin={isAdmin}
              wordWrap={false}
              maxHeightClass="max-h-[320px]"
              placeholder="Tulis konfigurasi yang benar / solusi perbaikan..."
              ariaLabel="Kode konfigurasi benar"
              onChangeCode={(next) => updateDiff({ rightCode: next })}
            />
          </div>

          {(isAdmin || data.rightNote.trim()) && (
            <div className="border-t border-emerald-500/20 px-3 py-2">
              {isAdmin ? (
                <input
                  id={`diff-right-note-${block.id}`}
                  name={`diff-right-note-${block.id}`}
                  type="text"
                  autoComplete="off"
                  value={data.rightNote}
                  onChange={(e) => updateDiff({ rightNote: e.target.value })}
                  placeholder="Catatan penjelasan perbaikan (opsional)..."
                  aria-label="Catatan penjelasan perbaikan"
                  className="w-full bg-transparent text-xs text-[var(--text-secondary)] placeholder:text-[var(--text-secondary)]/55 focus:outline-none"
                />
              ) : (
                <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                  {data.rightNote}
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// 3. Interactive Diagnostic Checklist Block (localStorage per device)

export function DiagnosticChecklistBlockView({
  block,
  isAdmin,
  onChange,
}: {
  block: EditorBlock;
  isAdmin: boolean;
  onChange: (patch: Partial<EditorBlock>) => void;
}) {
  const storageKey = `shanz_diag_checks_${block.id}`;
  const steps: DiagnosticStepItem[] = block.diagnosticSteps ?? [];
  const [checkedIds, setCheckedIds] = useState<string[]>([]);
  const [copiedStepId, setCopiedStepId] = useState<string | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setCheckedIds(parsed.filter((id): id is string => typeof id === "string"));
        }
      }
    } catch {
      // Ignore storage read errors.
    }
  }, [storageKey]);

  function persistChecked(next: string[]) {
    setCheckedIds(next);
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // Ignore storage write errors.
    }
  }

  function toggleStep(stepId: string) {
    const exists = checkedIds.includes(stepId);
    const next = exists
      ? checkedIds.filter((id) => id !== stepId)
      : [...checkedIds, stepId];
    persistChecked(next);
  }

  function resetChecks() {
    persistChecked([]);
  }

  function updateStep(stepId: string, patch: Partial<DiagnosticStepItem>) {
    onChange({
      diagnosticSteps: steps.map((s) => (s.id === stepId ? { ...s, ...patch } : s)),
    });
  }

  function addStep() {
    onChange({
      diagnosticSteps: [
        ...steps,
        {
          id: crypto.randomUUID(),
          layer: `Tahap ${steps.length + 1}`,
          title: "",
          command: "",
        },
      ],
    });
  }

  function deleteStep(stepId: string) {
    onChange({
      diagnosticSteps: steps.filter((s) => s.id !== stepId),
    });
  }

  async function handleCopyCmd(stepId: string, cmd: string) {
    if (!cmd.trim()) return;
    try {
      await navigator.clipboard?.writeText(cmd);
      setCopiedStepId(stepId);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedStepId((prev) => (prev === stepId ? null : prev));
        copyTimerRef.current = null;
      }, 1400);
    } catch {
      // Ignore clipboard denials.
    }
  }

  const completedCount = steps.filter((s) => checkedIds.includes(s.id)).length;
  const totalCount = steps.length;
  const pct = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  return (
    <div className="my-3 overflow-hidden rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]/75">
      <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <ClipboardCheck className="h-4 w-4 shrink-0 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
            {isAdmin ? (
              <input
                id={`diag-title-${block.id}`}
                name={`diag-title-${block.id}`}
                type="text"
                autoComplete="off"
                value={block.diagnosticTitle ?? ""}
                onChange={(e) => onChange({ diagnosticTitle: e.target.value })}
                placeholder="Judul panduan troubleshooting..."
                aria-label="Judul checklist troubleshooting"
                className="min-w-0 flex-1 bg-transparent text-sm font-semibold text-[var(--text-primary)] focus:outline-none"
              />
            ) : (
              <h4 className="truncate text-sm font-semibold text-[var(--text-primary)]">
                {block.diagnosticTitle || "Checklist Troubleshooting"}
              </h4>
            )}
          </div>

          <div className="flex items-center gap-2">
            <span className="rounded-full bg-[var(--accent)]/12 px-2.5 py-0.5 font-code text-[11px] font-semibold text-[var(--accent)]">
              {completedCount} / {totalCount} Langkah Selesai
            </span>
            <button
              type="button"
              onClick={resetChecks}
              disabled={completedCount === 0}
              className="inline-flex h-7 items-center gap-1 rounded-[5px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 text-[11px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-40"
            >
              <RotateCcw className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
              <span>Reset Centang</span>
            </button>
          </div>
        </div>

        <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--border-subtle)]/70">
          <div
            className="h-full rounded-full bg-[var(--accent)] transition-all duration-200"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      <ul className="divide-y divide-[var(--border-subtle)]/70 px-4 py-1">
        {steps.map((step, idx) => {
          const isDone = checkedIds.includes(step.id);
          return (
            <li key={step.id} className="py-3">
              <div className="flex items-start gap-3">
                <input
                  id={`diag-check-${step.id}`}
                  name={`diag-check-${step.id}`}
                  type="checkbox"
                  checked={isDone}
                  onChange={() => toggleStep(step.id)}
                  aria-label={`Tandai langkah ${idx + 1} selesai`}
                  className="mt-1 h-4 w-4 shrink-0 accent-[var(--accent)]"
                />

                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    {isAdmin ? (
                      <input
                        id={`diag-layer-${step.id}`}
                        name={`diag-layer-${step.id}`}
                        type="text"
                        autoComplete="off"
                        value={step.layer}
                        onChange={(e) => updateStep(step.id, { layer: e.target.value })}
                        placeholder="Layer / Tahap"
                        aria-label={`Badge tahap langkah ${idx + 1}`}
                        className="w-32 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-0.5 text-[11px] font-medium text-[var(--accent)] focus:border-[var(--accent)] focus:outline-none"
                      />
                    ) : (
                      step.layer && (
                        <span className="rounded-full border border-[var(--accent)]/30 bg-[var(--accent)]/10 px-2 py-0.5 text-[10px] font-semibold text-[var(--accent)]">
                          {step.layer}
                        </span>
                      )
                    )}

                    {isAdmin ? (
                      <input
                        id={`diag-step-title-${step.id}`}
                        name={`diag-step-title-${step.id}`}
                        type="text"
                        autoComplete="off"
                        value={step.title}
                        onChange={(e) => updateStep(step.id, { title: e.target.value })}
                        placeholder="Deskripsi langkah pengecekan..."
                        aria-label={`Deskripsi langkah ${idx + 1}`}
                        className="min-w-0 flex-1 bg-transparent text-sm text-[var(--text-primary)] focus:outline-none"
                      />
                    ) : (
                      <span
                        className={`text-sm ${
                          isDone
                            ? "text-[var(--text-secondary)] line-through"
                            : "text-[var(--text-primary)]"
                        }`}
                      >
                        {step.title}
                      </span>
                    )}
                  </div>

                  {(isAdmin || step.command.trim()) && (
                    <div className="flex items-center gap-2 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5">
                      <Terminal className="h-3.5 w-3.5 shrink-0 text-[var(--text-secondary)]" strokeWidth={1.75} aria-hidden="true" />
                      {isAdmin ? (
                        <input
                          id={`diag-step-cmd-${step.id}`}
                          name={`diag-step-cmd-${step.id}`}
                          type="text"
                          autoComplete="off"
                          value={step.command}
                          onChange={(e) => updateStep(step.id, { command: e.target.value })}
                          placeholder="Perintah uji cepat (mis. ping 192.168.10.1)"
                          aria-label={`Perintah uji langkah ${idx + 1}`}
                          className="font-code min-w-0 flex-1 bg-transparent text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/55 focus:outline-none"
                        />
                      ) : (
                        <code className="font-code min-w-0 flex-1 truncate text-xs text-[var(--text-primary)]">
                          {step.command}
                        </code>
                      )}
                      {step.command.trim() && (
                        <button
                          type="button"
                          onClick={() => void handleCopyCmd(step.id, step.command)}
                          aria-label={`Salin perintah langkah ${idx + 1}`}
                          className="inline-flex h-6 shrink-0 items-center gap-1 rounded px-1.5 text-[11px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                        >
                          {copiedStepId === step.id ? (
                            <Check className="h-3 w-3 text-[#27AE60]" strokeWidth={2} aria-hidden="true" />
                          ) : (
                            <Copy className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                          )}
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => deleteStep(step.id)}
                    aria-label={`Hapus langkah ${idx + 1}`}
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded text-[var(--text-secondary)] hover:bg-[var(--danger-bg)] hover:text-[var(--danger)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      {isAdmin && (
        <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)]/45 px-4 py-2">
          <button
            type="button"
            onClick={addStep}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--accent)] hover:underline"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>Tambah Langkah Pengecekan</span>
          </button>
        </div>
      )}
    </div>
  );
}
