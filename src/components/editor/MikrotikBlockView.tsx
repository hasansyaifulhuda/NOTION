"use client";

import { memo, useEffect, useRef, useState } from "react";
import {
  Check,
  ChevronRight,
  Copy,
  Plus,
  SlidersHorizontal,
  Terminal,
  Trash2,
} from "lucide-react";
import type {
  EditorBlock,
  MikrotikParamRow,
  MikrotikWinboxData,
} from "@/types/workspace";
import { HighlightedCodeSurface } from "@/components/editor/CodeBlockView";
import { AutoGrowCellTextarea } from "@/components/editor/SpecialBlocks";

function splitWinboxBreadcrumbs(pathText: string): string[] {
  return pathText
    .split(/\s*(?:->|→|»|>)\s*/)
    .map((part) => part.trim())
    .filter(Boolean);
}

const DEFAULT_MIKROTIK_DATA: MikrotikWinboxData = {
  title: "",
  winboxPath: "",
  params: [],
  cliCommand: "",
};

export const MikrotikBlockView = memo(function MikrotikBlockView({
  block,
  isAdmin,
  onChange,
}: {
  block: EditorBlock;
  isAdmin: boolean;
  onChange: (patch: Partial<EditorBlock>) => void;
}) {
  const [copiedCli, setCopiedCli] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const data: MikrotikWinboxData = block.mikrotikData ?? DEFAULT_MIKROTIK_DATA;
  const breadcrumbs = splitWinboxBreadcrumbs(data.winboxPath);
  const hasAnyTab = data.params.some((row) => Boolean(row.tab?.trim()));
  const cliText = data.cliCommand.trim();

  function updateData(patch: Partial<MikrotikWinboxData>) {
    onChange({
      mikrotikData: {
        ...data,
        ...patch,
      },
    });
  }

  function updateParam(id: string, patch: Partial<MikrotikParamRow>) {
    updateData({
      params: data.params.map((row) =>
        row.id === id ? { ...row, ...patch } : row
      ),
    });
  }

  function addParamRow() {
    updateData({
      params: [
        ...data.params,
        { id: crypto.randomUUID(), tab: "", field: "", value: "" },
      ],
    });
  }

  function removeParamRow(id: string) {
    updateData({
      params: data.params.filter((row) => row.id !== id),
    });
  }

  async function handleCopyCli() {
    if (!cliText) return;
    let copied = false;
    try {
      await navigator.clipboard.writeText(cliText);
      copied = true;
    } catch {
      const helper = document.createElement("textarea");
      helper.value = cliText;
      helper.setAttribute("readonly", "");
      helper.style.position = "fixed";
      helper.style.opacity = "0";
      document.body.appendChild(helper);
      helper.select();
      copied = document.execCommand("copy");
      document.body.removeChild(helper);
    }
    if (!copied) return;
    setCopiedCli(true);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopiedCli(false);
      copyTimerRef.current = null;
    }, 2000);
  }

  return (
    <div className="my-3 overflow-hidden rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]/70">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <span className="inline-flex shrink-0 items-center gap-1 rounded-[5px] border border-[var(--accent)]/35 bg-[var(--accent)]/10 px-2 py-0.5 font-code text-[10.5px] font-semibold text-[var(--accent)]">
            <SlidersHorizontal className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
            <span>WinBox</span>
          </span>
          {isAdmin ? (
            <AutoGrowCellTextarea
              id={`mk-title-${block.id}`}
              name={`mk-title-${block.id}`}
              value={data.title}
              onChange={(val) => updateData({ title: val })}
              placeholder="Judul konfigurasi MikroTik (mis. NAT Masquerade)..."
              ariaLabel="Judul konfigurasi MikroTik"
              className="min-w-0 flex-1 text-sm font-semibold text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/55"
            />
          ) : (
            <h4 className="min-w-0 flex-1 whitespace-pre-wrap break-words text-sm font-semibold leading-snug text-[var(--text-primary)]">
              {data.title.trim() || "Konfigurasi MikroTik WinBox"}
            </h4>
          )}
        </div>
      </div>

      <div className="space-y-3 p-3.5">
        <div>
          <p className="mb-1.5 text-[11px] font-medium uppercase tracking-wide text-[var(--text-secondary)]">
            Jalur Menu WinBox
          </p>
          {breadcrumbs.length > 0 ? (
            <ol
              aria-label="Jalur menu WinBox"
              className="flex flex-wrap items-center gap-1"
            >
              {breadcrumbs.map((step, idx) => (
                <li key={`${idx}-${step}`} className="inline-flex max-w-full min-w-0 items-center gap-1">
                  <span
                    className={`inline-flex max-w-full items-center whitespace-pre-wrap break-words [overflow-wrap:anywhere] rounded-[5px] border px-2 py-0.5 text-xs font-medium leading-snug ${
                      idx === breadcrumbs.length - 1
                        ? "border-[var(--accent)]/40 bg-[var(--accent)]/12 text-[var(--accent)]"
                        : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-primary)]"
                    }`}
                  >
                    {step}
                  </span>
                  {idx < breadcrumbs.length - 1 && (
                    <ChevronRight
                      className="h-3.5 w-3.5 shrink-0 text-[var(--text-secondary)]/70"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                  )}
                </li>
              ))}
            </ol>
          ) : !isAdmin ? (
            <p className="text-xs text-[var(--text-secondary)]">
              Jalur menu belum diisi.
            </p>
          ) : null}

          {isAdmin && (
            <AutoGrowCellTextarea
              id={`mk-path-${block.id}`}
              name={`mk-path-${block.id}`}
              value={data.winboxPath}
              onChange={(val) => updateData({ winboxPath: val })}
              placeholder="IP -> Firewall -> NAT -> (+) Add New"
              ariaLabel="Jalur menu WinBox (pisahkan dengan ->)"
              className="mt-2 rounded-[6px] border border-[var(--border-control)] bg-[var(--bg-canvas)] px-2.5 py-1.5 font-code text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/55 focus:border-[var(--accent)]"
            />
          )}
        </div>

        {(data.params.length > 0 || isAdmin) && (
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <p className="text-[11px] font-medium uppercase tracking-wide text-[var(--text-secondary)]">
                Parameter &amp; Nilai
              </p>
              {isAdmin && (
                <button
                  type="button"
                  onClick={addParamRow}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-[6px] border border-[var(--border-control)] bg-[var(--bg-canvas)] px-2.5 text-[11px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] sm:min-h-[28px] sm:rounded-[5px] sm:px-2"
                >
                  <Plus className="h-3 w-3 text-[var(--accent)]" strokeWidth={2} aria-hidden="true" />
                  <span>Tambah Parameter</span>
                </button>
              )}
            </div>

            {data.params.length > 0 && (
              <div className="w-full max-w-full overflow-hidden rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
                <table className="w-full table-fixed border-collapse text-left text-xs">
                  <colgroup>
                    {isAdmin ? (
                      <>
                        <col style={{ width: "calc((100% - 34px) * 0.18)" }} />
                        <col style={{ width: "calc((100% - 34px) * 0.28)" }} />
                        <col style={{ width: "calc((100% - 34px) * 0.54)" }} />
                        <col style={{ width: "34px" }} />
                      </>
                    ) : hasAnyTab ? (
                      <>
                        <col style={{ width: "18%" }} />
                        <col style={{ width: "28%" }} />
                        <col style={{ width: "54%" }} />
                      </>
                    ) : (
                      <>
                        <col style={{ width: "34%" }} />
                        <col style={{ width: "66%" }} />
                      </>
                    )}
                  </colgroup>
                  <thead>
                    <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 text-[11px] text-[var(--text-secondary)]">
                      {(isAdmin || hasAnyTab) && (
                        <th className="px-2 py-1.5 font-medium sm:px-2.5">Tab</th>
                      )}
                      <th className="px-2 py-1.5 font-medium sm:px-2.5">
                        Field / Parameter
                      </th>
                      <th className="px-2 py-1.5 font-medium sm:px-2.5">Nilai</th>
                      {isAdmin && <th className="px-1 py-1.5" aria-label="Aksi" />}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {data.params.map((row) => (
                      <tr key={row.id}>
                        {(isAdmin || hasAnyTab) && (
                          <td className="px-2 py-2 align-top whitespace-pre-wrap break-words [overflow-wrap:anywhere] sm:px-2.5">
                            {isAdmin ? (
                              <AutoGrowCellTextarea
                                id={`mk-tab-${row.id}`}
                                name={`mk-tab-${row.id}`}
                                value={row.tab ?? ""}
                                onChange={(val) => updateParam(row.id, { tab: val })}
                                placeholder="General"
                                ariaLabel="Nama tab WinBox"
                                className="rounded-[4px] px-1 py-0.5 text-xs text-[var(--text-secondary)] placeholder:text-[var(--text-secondary)]/45 focus:bg-[var(--bg-surface)] focus:text-[var(--text-primary)]"
                              />
                            ) : row.tab?.trim() ? (
                              <span className="inline-block max-w-full whitespace-pre-wrap break-words [overflow-wrap:anywhere] rounded bg-[var(--bg-surface)] px-1.5 py-0.5 text-[11px] font-medium leading-snug text-[var(--text-secondary)]">
                                {row.tab}
                              </span>
                            ) : (
                              <span className="text-[var(--text-secondary)]/50">-</span>
                            )}
                          </td>
                        )}
                        <td className="px-2 py-2 align-top font-medium text-[var(--text-primary)] whitespace-pre-wrap break-words [overflow-wrap:anywhere] sm:px-2.5">
                          {isAdmin ? (
                            <AutoGrowCellTextarea
                              id={`mk-field-${row.id}`}
                              name={`mk-field-${row.id}`}
                              value={row.field}
                              onChange={(val) => updateParam(row.id, { field: val })}
                              placeholder="Out. Interface"
                              ariaLabel="Nama parameter"
                              className="rounded-[4px] px-1 py-0.5 text-xs font-medium text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/45 focus:bg-[var(--bg-surface)]"
                            />
                          ) : (
                            <div className="whitespace-pre-wrap break-words [overflow-wrap:anywhere] leading-snug">
                              {row.field || "-"}
                            </div>
                          )}
                        </td>
                        <td className="px-2 py-2 align-top font-code text-[var(--text-primary)] whitespace-pre-wrap break-words [overflow-wrap:anywhere] sm:px-2.5">
                          {isAdmin ? (
                            <AutoGrowCellTextarea
                              id={`mk-val-${row.id}`}
                              name={`mk-val-${row.id}`}
                              value={row.value}
                              onChange={(val) => updateParam(row.id, { value: val })}
                              placeholder="ether1"
                              ariaLabel="Nilai parameter"
                              className="rounded-[4px] px-1 py-0.5 font-code text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/45 focus:bg-[var(--bg-surface)]"
                            />
                          ) : (
                            <div className="whitespace-pre-wrap break-words [overflow-wrap:anywhere] leading-snug">
                              {row.value || "-"}
                            </div>
                          )}
                        </td>
                        {isAdmin && (
                          <td className="px-1 py-1.5 text-center align-top">
                            <button
                              type="button"
                              onClick={() => removeParamRow(row.id)}
                              aria-label={`Hapus parameter ${row.field || "ini"}`}
                              title="Hapus baris"
                              className="inline-flex h-7 w-7 items-center justify-center rounded-[5px] text-[var(--text-secondary)] hover:bg-[var(--danger-bg)] hover:text-[var(--danger)] sm:h-6 sm:w-6 sm:rounded-[4px]"
                            >
                              <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {(cliText.length > 0 || isAdmin) && (
          <div className="overflow-hidden rounded-[8px] border border-[var(--border-subtle)] bg-[#191816] text-[#f1ede4]">
            <div className="flex items-center justify-between gap-2 border-b border-white/10 bg-[#201e1b] px-3 py-1.5">
              <span className="inline-flex items-center gap-1.5 font-code text-[11px] font-medium text-[#fcd34d]">
                <Terminal className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                <span>RouterOS CLI</span>
              </span>
              {cliText.length > 0 && (
                <button
                  type="button"
                  onClick={() => void handleCopyCli()}
                  aria-label={copiedCli ? "Perintah RouterOS tersalin" : "Salin perintah RouterOS CLI"}
                  className="print-hidden inline-flex min-h-[32px] items-center gap-1 rounded-[5px] border border-white/10 bg-white/5 px-2.5 text-[11px] text-[#d6cfc2] transition-colors hover:bg-white/15 hover:text-white sm:min-h-[24px] sm:rounded-[4px] sm:px-2"
                >
                  {copiedCli ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#6ee7b7]" strokeWidth={1.75} aria-hidden="true" />
                      <span className="text-[#6ee7b7]">Tersalin!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                      <span>Salin CLI</span>
                    </>
                  )}
                </button>
              )}
            </div>
            <HighlightedCodeSurface
              code={data.cliCommand}
              language="mikrotik"
              isAdmin={isAdmin}
              wordWrap={true}
              placeholder="/ip firewall nat add chain=srcnat out-interface=ether1 action=masquerade"
              ariaLabel="Perintah RouterOS CLI"
              onChangeCode={(nextCode) => updateData({ cliCommand: nextCode })}
            />
          </div>
        )}
      </div>
    </div>
  );
});
