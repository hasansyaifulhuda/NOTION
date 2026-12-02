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
            <input
              id={`mk-title-${block.id}`}
              name={`mk-title-${block.id}`}
              type="text"
              autoComplete="off"
              value={data.title}
              onChange={(e) => updateData({ title: e.target.value })}
              placeholder="Judul konfigurasi MikroTik (mis. NAT Masquerade)..."
              aria-label="Judul konfigurasi MikroTik"
              className="min-w-0 flex-1 bg-transparent text-sm font-semibold text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/55 focus:outline-none"
            />
          ) : (
            <h4 className="min-w-0 flex-1 break-words text-sm font-semibold text-[var(--text-primary)]">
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
                <li key={`${idx}-${step}`} className="inline-flex items-center gap-1">
                  <span
                    className={`inline-flex max-w-full items-center break-words rounded-[5px] border px-2 py-0.5 text-xs font-medium ${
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
            <input
              id={`mk-path-${block.id}`}
              name={`mk-path-${block.id}`}
              type="text"
              autoComplete="off"
              value={data.winboxPath}
              onChange={(e) => updateData({ winboxPath: e.target.value })}
              placeholder="IP -> Firewall -> NAT -> (+) Add New"
              aria-label="Jalur menu WinBox (pisahkan dengan ->)"
              className="mt-2 block w-full rounded-[6px] border border-[var(--border-control)] bg-[var(--bg-canvas)] px-2.5 py-1.5 font-code text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/55 focus:border-[var(--accent)] focus:outline-none"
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
              <div className="overflow-x-auto rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
                <table
                  className={`w-full table-fixed border-collapse text-left text-xs ${
                    isAdmin ? "min-w-[440px] sm:min-w-0" : ""
                  }`}
                >
                  <thead>
                    <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 text-[11px] text-[var(--text-secondary)]">
                      {(isAdmin || hasAnyTab) && (
                        <th className="w-[24%] px-2.5 py-1.5 font-medium">Tab</th>
                      )}
                      <th
                        className={`${
                          isAdmin || hasAnyTab ? "w-[34%]" : "w-[42%]"
                        } px-2.5 py-1.5 font-medium`}
                      >
                        Field / Parameter
                      </th>
                      <th className="px-2.5 py-1.5 font-medium">Nilai</th>
                      {isAdmin && <th className="w-9 px-1 py-1.5" aria-label="Aksi" />}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {data.params.map((row) => (
                      <tr key={row.id}>
                        {(isAdmin || hasAnyTab) && (
                          <td className="px-2 py-1.5 align-middle break-words [overflow-wrap:anywhere]">
                            {isAdmin ? (
                              <input
                                id={`mk-tab-${row.id}`}
                                name={`mk-tab-${row.id}`}
                                type="text"
                                autoComplete="off"
                                value={row.tab ?? ""}
                                onChange={(e) =>
                                  updateParam(row.id, { tab: e.target.value })
                                }
                                placeholder="General"
                                aria-label="Nama tab WinBox"
                                className="w-full rounded-[4px] bg-transparent px-1 py-0.5 text-xs text-[var(--text-secondary)] placeholder:text-[var(--text-secondary)]/45 focus:bg-[var(--bg-surface)] focus:text-[var(--text-primary)] focus:outline-none"
                              />
                            ) : row.tab?.trim() ? (
                              <span className="inline-block rounded bg-[var(--bg-surface)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
                                {row.tab}
                              </span>
                            ) : (
                              <span className="text-[var(--text-secondary)]/50">-</span>
                            )}
                          </td>
                        )}
                        <td className="px-2 py-1.5 align-middle font-medium text-[var(--text-primary)] break-words [overflow-wrap:anywhere]">
                          {isAdmin ? (
                            <input
                              id={`mk-field-${row.id}`}
                              name={`mk-field-${row.id}`}
                              type="text"
                              autoComplete="off"
                              value={row.field}
                              onChange={(e) =>
                                updateParam(row.id, { field: e.target.value })
                              }
                              placeholder="Out. Interface"
                              aria-label="Nama parameter"
                              className="w-full rounded-[4px] bg-transparent px-1 py-0.5 text-xs font-medium text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/45 focus:bg-[var(--bg-surface)] focus:outline-none"
                            />
                          ) : (
                            row.field || "-"
                          )}
                        </td>
                        <td className="px-2 py-1.5 align-middle font-code text-[var(--text-primary)] break-words [overflow-wrap:anywhere]">
                          {isAdmin ? (
                            <input
                              id={`mk-val-${row.id}`}
                              name={`mk-val-${row.id}`}
                              type="text"
                              autoComplete="off"
                              value={row.value}
                              onChange={(e) =>
                                updateParam(row.id, { value: e.target.value })
                              }
                              placeholder="ether1"
                              aria-label="Nilai parameter"
                              className="w-full rounded-[4px] bg-transparent px-1 py-0.5 font-code text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/45 focus:bg-[var(--bg-surface)] focus:outline-none"
                            />
                          ) : (
                            row.value || "-"
                          )}
                        </td>
                        {isAdmin && (
                          <td className="px-1 py-1.5 text-center align-middle">
                            <button
                              type="button"
                              onClick={() => removeParamRow(row.id)}
                              aria-label={`Hapus parameter ${row.field || "ini"}`}
                              title="Hapus baris"
                              className="inline-flex h-8 w-8 items-center justify-center rounded-[5px] text-[var(--text-secondary)] hover:bg-[var(--danger-bg)] hover:text-[var(--danger)] sm:h-6 sm:w-6 sm:rounded-[4px]"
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
