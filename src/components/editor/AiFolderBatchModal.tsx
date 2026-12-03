"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  Copy,
  Eraser,
  FolderTree,
  Layers,
  Loader2,
  Sparkles,
  X,
} from "lucide-react";
import { PageIcon } from "@/components/PageIcon";
import { useDialogFocus } from "@/hooks/useDialogFocus";
import {
  parseAiFolderBatch,
  type ParsedBatchResult,
} from "@/lib/aiBatchParser";
import { CLOUDNOTE_AI_PROMPT } from "@/lib/aiPrompt";
import { getItemGroupSectionId, isFolderPage } from "@/lib/blocks";
import type { FolderContentSection, WorkspacePage } from "@/types/workspace";

interface AiFolderBatchModalProps {
  open: boolean;
  folderTitle: string;
  existingSections: FolderContentSection[];
  existingChildren: WorkspacePage[];
  onApplyBatch: (parsed: ParsedBatchResult) => Promise<void>;
  onClose: () => void;
}

const BATCH_PASTE_PLACEHOLDER = `=== FILE ===
Section: Pertemuan 1 - Pengenalan & Dasar
Order: 1
Title: Pengenalan MikroTik & WinBox
Icon: router
Color: #337ea9
---CONTENT---
## Konsep Dasar
Penjelasan ringkas...
=== END FILE ===

=== FILE ===
Section: Pertemuan 1 - Pengenalan & Dasar
Order: 2
Title: Lab NAT Masquerade
Icon: shield-check
Color: #448361
---CONTENT---
...
=== END FILE ===`;

export function AiFolderBatchModal({
  open,
  folderTitle,
  existingSections,
  existingChildren,
  onApplyBatch,
  onClose,
}: AiFolderBatchModalProps) {
  const [rawText, setRawText] = useState("");
  const [promptCopied, setPromptCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const copyTimerRef = useRef<number | null>(null);
  const dialogRef = useRef<HTMLFormElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useDialogFocus({
    open,
    containerRef: dialogRef,
    initialFocusRef: textareaRef,
    onClose: () => {
      if (!busy) onClose();
    },
  });

  useEffect(() => {
    if (!open) return;
    setRawText("");
    setPromptCopied(false);
    setBusy(false);
  }, [open]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  async function handleCopyPrompt() {
    let copied = false;
    try {
      await navigator.clipboard.writeText(CLOUDNOTE_AI_PROMPT);
      copied = true;
    } catch {
      const helper = document.createElement("textarea");
      helper.value = CLOUDNOTE_AI_PROMPT;
      helper.setAttribute("readonly", "");
      helper.style.position = "fixed";
      helper.style.opacity = "0";
      document.body.appendChild(helper);
      helper.select();
      copied = document.execCommand("copy");
      document.body.removeChild(helper);
    }
    if (!copied) return;
    setPromptCopied(true);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setPromptCopied(false);
      copyTimerRef.current = null;
    }, 2000);
  }

  const parsed = useMemo(() => parseAiFolderBatch(rawText), [rawText]);

  const existingSectionLookup = useMemo(() => {
    const map = new Map<string, FolderContentSection>();
    for (const sec of existingSections) {
      map.set(sec.title.trim().toLowerCase(), sec);
    }
    return map;
  }, [existingSections]);

  // Index existing non-folder child files by (sectionId || "") + title for overwrite badges.
  const existingFileKeys = useMemo(() => {
    const set = new Set<string>();
    for (const child of existingChildren) {
      if (child.deleted_at || isFolderPage(child)) continue;
      const secId = getItemGroupSectionId(child) ?? "";
      set.add(`${secId}::${child.title.trim().toLowerCase()}`);
    }
    return set;
  }, [existingChildren]);

  const previewStats = useMemo(() => {
    let newSectionCount = 0;
    let reusedSectionCount = 0;
    let overwriteCount = 0;
    let createCount = 0;

    for (const group of parsed.sections) {
      const matchedSection = group.section
        ? existingSectionLookup.get(group.section.trim().toLowerCase())
        : undefined;
      if (group.section) {
        if (matchedSection) reusedSectionCount += 1;
        else newSectionCount += 1;
      }
      const targetSecId = matchedSection?.id ?? "";
      for (const item of group.items) {
        const key = `${targetSecId}::${item.title.trim().toLowerCase()}`;
        if ((matchedSection || !group.section) && existingFileKeys.has(key)) {
          overwriteCount += 1;
        } else {
          createCount += 1;
        }
      }
    }

    return { newSectionCount, reusedSectionCount, overwriteCount, createCount };
  }, [parsed, existingSectionLookup, existingFileKeys]);

  if (!open) return null;

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || parsed.items.length === 0) return;
    setBusy(true);
    try {
      await onApplyBatch(parsed);
      setRawText("");
      onClose();
    } catch {
      // Error message is surfaced by WorkspaceShell; keep modal open so pasted content is preserved.
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      <form
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="ai-folder-batch-title"
        onSubmit={(event) => void handleSubmit(event)}
        className="pb-safe flex max-h-[92dvh] w-full max-w-full flex-col overflow-hidden rounded-t-2xl border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)] shadow-2xl sm:max-w-3xl sm:rounded-[12px] sm:border"
      >
        <div className="flex flex-wrap items-start justify-between gap-2.5 border-b border-[var(--border-subtle)] px-4 py-3.5 sm:px-5">
          <div className="flex min-w-0 flex-1 items-start gap-2.5">
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] border border-[var(--accent)]/30 bg-[var(--accent)]/10 text-[var(--accent)]">
              <Sparkles className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2
                id="ai-folder-batch-title"
                className="font-editorial text-base font-medium text-[var(--text-primary)] sm:text-lg"
              >
                Tempel Struktur AI
              </h2>
              <p className="mt-0.5 truncate text-xs text-[var(--text-secondary)]">
                Buat atau perbarui banyak Section &amp; File sekaligus di folder &ldquo;{folderTitle}&rdquo;.
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => void handleCopyPrompt()}
              title="Salin instruksi CLOUDNOTE AI Prompt (Mode Batch Folder & Single File)"
              aria-label={promptCopied ? "Prompt Folder AI tersalin" : "Salin Prompt Folder AI"}
              className={`inline-flex min-h-[36px] items-center gap-1.5 whitespace-nowrap rounded-[6px] border px-2.5 text-xs font-medium transition-colors ${
                promptCopied
                  ? "border-[var(--accent)]/40 bg-[var(--accent)]/12 text-[var(--accent)]"
                  : "border-[var(--border-control)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
              }`}
            >
              {promptCopied ? (
                <Check className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              )}
              <span>{promptCopied ? "Tersalin!" : "Salin Prompt Folder AI"}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (!busy) onClose();
              }}
              disabled={busy}
              aria-label="Tutup dialog tempel struktur AI"
              title="Tutup (Esc)"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[6px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-45"
            >
              <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-5">
          <div>
            <label
              htmlFor="ai-folder-batch-input"
              className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
            >
              Tempel Output Batch AI (`=== FILE === ... === END FILE ===` atau JSON)
            </label>
            <textarea
              ref={textareaRef}
              id="ai-folder-batch-input"
              name="ai-folder-batch"
              autoComplete="off"
              rows={9}
              value={rawText}
              disabled={busy}
              onChange={(e) => setRawText(e.target.value)}
              placeholder={BATCH_PASTE_PLACEHOLDER}
              className="font-code min-h-[190px] w-full resize-y rounded-[8px] border border-[var(--border-control)] bg-[var(--bg-surface)]/70 p-3 text-xs leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/55 focus:border-[var(--accent)] focus:bg-[var(--bg-canvas)] focus:outline-none sm:min-h-[210px] sm:text-[13px]"
            />
          </div>

          {rawText.trim().length > 0 && parsed.items.length === 0 && (
            <div className="rounded-[8px] border border-[#cb912f]/35 bg-[#cb912f]/10 px-3.5 py-2.5 text-xs text-[var(--text-primary)]">
              Belum terdeteksi struktur batch. Pastikan teks memakai pemisah{" "}
              <code className="font-code text-[11px]">=== FILE ===</code>,{" "}
              <code className="font-code text-[11px]">---CONTENT---</code>, dan{" "}
              <code className="font-code text-[11px]">=== END FILE ===</code> (atau JSON{" "}
              <code className="font-code text-[11px]">{`{ "items": [...] }`}</code>).
            </div>
          )}

          {parsed.items.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-primary)]">
                  <FolderTree
                    className="h-3.5 w-3.5 text-[var(--accent)]"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span>Pratinjau Struktur</span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                  {previewStats.createCount > 0 && (
                    <span className="rounded-full border border-[#448361]/35 bg-[#448361]/10 px-2 py-0.5 font-medium text-[#448361]">
                      +{previewStats.createCount} file baru
                    </span>
                  )}
                  {previewStats.overwriteCount > 0 && (
                    <span className="rounded-full border border-[#cb912f]/35 bg-[#cb912f]/10 px-2 py-0.5 font-medium text-[#cb912f]">
                      {previewStats.overwriteCount} timpa isi
                    </span>
                  )}
                </div>
              </div>

              <div className="space-y-2.5">
                {parsed.sections.map((group, groupIndex) => {
                  const matchedSection = group.section
                    ? existingSectionLookup.get(group.section.trim().toLowerCase())
                    : undefined;
                  const targetSecId = matchedSection?.id ?? "";

                  return (
                    <div
                      key={`${group.section || "__ungrouped__"}-${groupIndex}`}
                      className="overflow-hidden rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]/55"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)]/80 bg-[var(--bg-surface)] px-3 py-2">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <Layers
                            className="h-3.5 w-3.5 shrink-0 text-[var(--text-secondary)]"
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                          <span className="truncate text-xs font-semibold text-[var(--text-primary)]">
                            {group.section || "Tanpa Section (Daftar Umum)"}
                          </span>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          {group.section && (
                            <span
                              className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${
                                matchedSection
                                  ? "border-[#337ea9]/35 bg-[#337ea9]/12 text-[#337ea9]"
                                  : "border-[#448361]/35 bg-[#448361]/12 text-[#448361]"
                              }`}
                            >
                              {matchedSection ? "Pakai Section Ada" : "Section Baru"}
                            </span>
                          )}
                          <span className="text-[11px] text-[var(--text-secondary)]">
                            {group.items.length} file
                          </span>
                        </div>
                      </div>

                      <ul className="divide-y divide-[var(--border-subtle)]/60">
                        {group.items.map((item, itemIdx) => {
                          const isOverwrite =
                            (Boolean(matchedSection) || !group.section) &&
                            existingFileKeys.has(
                              `${targetSecId}::${item.title.trim().toLowerCase()}`
                            );

                          return (
                            <li
                              key={`${item.title}-${itemIdx}`}
                              className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                            >
                              <div className="flex min-w-0 flex-1 items-center gap-2">
                                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
                                  <PageIcon
                                    icon={item.iconSpec}
                                    fallback="file"
                                    className="h-3.5 w-3.5"
                                  />
                                </span>
                                {item.color && (
                                  <span
                                    title={`Warna ${item.color}`}
                                    aria-hidden="true"
                                    className="h-2 w-2 shrink-0 rounded-full"
                                    style={{ backgroundColor: item.color }}
                                  />
                                )}
                                <span className="truncate font-medium text-[var(--text-primary)]">
                                  {item.title}
                                </span>
                              </div>

                              <div className="flex shrink-0 items-center gap-1.5">
                                {isOverwrite && (
                                  <span className="rounded bg-[#cb912f]/15 px-1.5 py-0.5 text-[10px] font-medium text-[#cb912f]">
                                    Timpa
                                  </span>
                                )}
                                <span className="font-code text-[11px] text-[var(--text-secondary)]">
                                  {item.blocks.length} blok
                                </span>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/55 px-4 py-3 sm:px-5">
          <div className="flex min-w-0 items-center gap-2 text-xs text-[var(--text-secondary)]">
            {parsed.items.length > 0 ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent)]/30 bg-[var(--accent)]/10 px-2.5 py-0.5 font-medium text-[var(--accent)]">
                {parsed.sections.filter((s) => s.section).length} section &middot;{" "}
                {parsed.items.length} file &middot; {parsed.totalBlocks} blok
              </span>
            ) : (
              <span>Tempel hasil AI Mode Batch Folder untuk pratinjau struktur.</span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {rawText.trim().length > 0 && (
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setRawText("");
                  textareaRef.current?.focus();
                }}
                className="inline-flex min-h-[36px] items-center gap-1 rounded-[6px] px-2.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-45"
              >
                <Eraser className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>Bersihkan</span>
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={onClose}
              className="min-h-[36px] rounded-[6px] px-3 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-45"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={busy || parsed.items.length === 0}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[6px] bg-[var(--accent)] px-3.5 text-xs font-medium text-[var(--accent-contrast)] transition-colors hover:bg-[var(--accent-hover)] disabled:opacity-45"
            >
              {busy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={2} aria-hidden="true" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              )}
              <span>{busy ? "Menerapkan..." : "Buat & Terapkan Semua"}</span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
