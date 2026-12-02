"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Maximize2, X } from "lucide-react";
import { useDialogFocus } from "@/hooks/useDialogFocus";
import { parseBlocksFromPage } from "@/lib/blocks";
import type { WorkspacePage } from "@/types/workspace";
import { InlineText } from "@/components/editor/InlineText";
import { PageIcon } from "@/components/PageIcon";
import { PageProperties } from "@/components/PageProperties";

interface SidePeekDrawerProps {
  page: WorkspacePage | null;
  allPages?: WorkspacePage[];
  childPages?: WorkspacePage[];
  onOpenFull: (pageId: string) => void;
  onPeekPage?: (page: WorkspacePage) => void;
  onClose: () => void;
}

export function SidePeekDrawer({
  page,
  allPages = [],
  childPages = [],
  onOpenFull,
  onPeekPage,
  onClose,
}: SidePeekDrawerProps) {
  const [entered, setEntered] = useState(false);
  const drawerRef = useRef<HTMLElement>(null);

  useDialogFocus({
    open: Boolean(page),
    containerRef: drawerRef,
    onClose,
  });

  useEffect(() => {
    if (!page) {
      setEntered(false);
      return;
    }
    const frame = window.requestAnimationFrame(() => setEntered(true));
    return () => {
      window.cancelAnimationFrame(frame);
    };
  }, [page]);

  const previewBlocks = useMemo(
    () => (page ? parseBlocksFromPage(page) : []),
    [page]
  );

  if (!page) return null;

  function handleInternalLink(targetId: string) {
    const target = allPages.find((p) => p.id === targetId && !p.deleted_at);
    if (target && onPeekPage) {
      onPeekPage(target);
      return;
    }
    onOpenFull(targetId);
    onClose();
  }

  return (
    <div
      className={`fixed inset-0 z-50 flex items-end justify-end bg-black/40 backdrop-blur-[1px] transition-opacity duration-200 md:items-stretch ${
        entered ? "opacity-100" : "opacity-0"
      }`}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <aside
        ref={drawerRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={`Pratinjau ${page.title}`}
        className={`pb-safe flex h-[88dvh] w-full max-w-full flex-col rounded-t-2xl border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)] shadow-2xl transition-transform duration-200 ease-out md:h-full md:w-[440px] md:rounded-none md:border-l md:border-t-0 md:pb-0 lg:w-[500px] xl:w-[560px] ${
          entered
            ? "translate-y-0 md:translate-x-0"
            : "translate-y-8 md:translate-x-10 md:translate-y-0"
        }`}
      >
        <div className="flex shrink-0 items-center justify-between border-b border-[var(--border-subtle)] px-4 py-2.5">
          <button
            type="button"
            onClick={() => {
              onOpenFull(page.id);
              onClose();
            }}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--accent)]/50 hover:bg-[var(--bg-hover)]"
          >
            <Maximize2 className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
            <span>Buka Halaman Penuh</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pratinjau samping"
            title="Tutup (Esc)"
            className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-[6px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-6 sm:py-8">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--accent)]">
              <PageIcon icon={page.icon} className="h-5 w-5" />
            </span>
            <h2 className="font-editorial text-2xl font-semibold text-[var(--text-primary)]">
              {page.title}
            </h2>
          </div>

          <PageProperties updatedAt={page.updated_at} />

          {previewBlocks.length > 0 ? (
            <div className="mt-6 space-y-3 text-sm leading-relaxed text-[var(--text-primary)]">
              {previewBlocks.map((b) => {
                if (b.type === "heading1") {
                  return (
                    <h3 key={b.id} className="font-editorial pt-2 text-xl font-semibold">
                      <InlineText text={b.text ?? ""} allPages={allPages} onSelectPageById={handleInternalLink} />
                    </h3>
                  );
                }
                if (b.type === "heading2") {
                  return (
                    <h4 key={b.id} className="font-editorial pt-1 text-lg font-semibold">
                      <InlineText text={b.text ?? ""} allPages={allPages} onSelectPageById={handleInternalLink} />
                    </h4>
                  );
                }
                if (b.type === "heading3") {
                  return (
                    <h5 key={b.id} className="pt-1 text-base font-semibold">
                      <InlineText text={b.text ?? ""} allPages={allPages} onSelectPageById={handleInternalLink} />
                    </h5>
                  );
                }
                if (b.type === "codeBlock") {
                  return (
                    <pre
                      key={b.id}
                      className="overflow-x-auto rounded-[8px] border border-[var(--border-subtle)] bg-[#191816] p-3 font-code text-xs text-[#f1ede4]"
                    >
                      <code>{b.code ?? ""}</code>
                    </pre>
                  );
                }
                if (b.type === "mikrotikWinbox" && b.mikrotikData) {
                  const mk = b.mikrotikData;
                  const steps = mk.winboxPath
                    .split(/\s*(?:->|→|»|>)\s*/)
                    .map((s) => s.trim())
                    .filter(Boolean);
                  return (
                    <div
                      key={b.id}
                      className="space-y-2 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-xs"
                    >
                      {mk.title && (
                        <p className="font-semibold text-[var(--text-primary)]">{mk.title}</p>
                      )}
                      {steps.length > 0 && (
                        <p className="font-code text-[11px] text-[var(--accent)] break-words">
                          {steps.join(" -> ")}
                        </p>
                      )}
                      {mk.params.length > 0 && (
                        <ul className="space-y-1">
                          {mk.params.map((p) => (
                            <li key={p.id} className="break-words text-[var(--text-primary)]">
                              {p.tab ? `[${p.tab}] ` : ""}
                              <strong>{p.field}:</strong>{" "}
                              <code className="font-code">{p.value}</code>
                            </li>
                          ))}
                        </ul>
                      )}
                      {mk.cliCommand.trim() && (
                        <pre className="overflow-x-auto rounded-[6px] bg-[#191816] p-2 font-code text-[11px] text-[#f1ede4]">
                          <code>{mk.cliCommand}</code>
                        </pre>
                      )}
                    </div>
                  );
                }
                if (b.type === "callout") {
                  return (
                    <div
                      key={b.id}
                      className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-sm"
                    >
                      <InlineText text={b.text ?? ""} allPages={allPages} onSelectPageById={handleInternalLink} />
                    </div>
                  );
                }
                if (b.type === "table" && b.rows && b.rows.length > 0) {
                  return (
                    <div key={b.id} className="overflow-x-auto">
                      <table className="w-full table-fixed border-collapse text-left text-xs">
                        <tbody>
                          {b.rows.map((row, ri) => (
                            <tr key={ri}>
                              {row.map((cell, ci) => {
                                const Cell = ri === 0 ? "th" : "td";
                                return (
                                  <Cell
                                    key={ci}
                                    className={`border border-[var(--border-subtle)] px-2 py-1.5 align-top break-words [overflow-wrap:anywhere] ${
                                      ri === 0 ? "bg-[var(--bg-surface)] font-semibold" : ""
                                    }`}
                                  >
                                    <InlineText text={cell} allPages={allPages} onSelectPageById={handleInternalLink} />
                                  </Cell>
                                );
                              })}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  );
                }
                if (b.text?.trim()) {
                  return (
                    <p key={b.id} className="whitespace-pre-wrap break-words">
                      <InlineText text={b.text} allPages={allPages} onSelectPageById={handleInternalLink} />
                    </p>
                  );
                }
                return null;
              })}
            </div>
          ) : (page.content_md ?? "").trim() ? (
            <div className="mt-6 whitespace-pre-wrap text-sm leading-relaxed text-[var(--text-primary)]">
              <InlineText
                text={page.content_md ?? ""}
                allPages={allPages}
                onSelectPageById={handleInternalLink}
              />
            </div>
          ) : null}

          {childPages.length > 0 && (
            <div className="mt-6 border-t border-[var(--border-subtle)] pt-5">
              <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
                Daftar Materi ({childPages.length})
              </p>
              <ol className="mt-2.5 space-y-1.5">
                {childPages.map((child, idx) => (
                  <li key={child.id}>
                    <button
                      type="button"
                      onClick={() => {
                        onOpenFull(child.id);
                        onClose();
                      }}
                      className="flex min-h-[40px] w-full items-center gap-2.5 rounded-lg border border-black/10 bg-black/[0.015] px-3 text-left text-sm text-[var(--text-primary)] transition-colors hover:border-black/20 hover:bg-black/[0.04] dark:border-white/10 dark:bg-white/[0.02] dark:hover:border-white/25 dark:hover:bg-white/[0.06]"
                    >
                      <span className="w-5 shrink-0 text-xs text-[var(--text-secondary)]">
                        {idx + 1}.
                      </span>
                      <PageIcon icon={child.icon} className="h-4 w-4 shrink-0 text-[var(--accent)]" />
                      <span className="truncate font-medium">{child.title}</span>
                    </button>
                  </li>
                ))}
              </ol>
            </div>
          )}

          {previewBlocks.length === 0 && !(page.content_md ?? "").trim() && childPages.length === 0 && (
            <p className="mt-6 text-sm text-[var(--text-secondary)]">
              Belum ada konten di halaman ini.
            </p>
          )}
        </div>
      </aside>
    </div>
  );
}
