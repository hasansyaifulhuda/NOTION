"use client";

import { useEffect } from "react";
import { Maximize2, X } from "lucide-react";
import type { WorkspacePage } from "@/types/workspace";
import { PageIcon } from "@/components/PageIcon";
import { PageProperties } from "@/components/PageProperties";

interface SidePeekDrawerProps {
  page: WorkspacePage | null;
  childPages?: WorkspacePage[];
  onOpenFull: (pageId: string) => void;
  onClose: () => void;
}

export function SidePeekDrawer({
  page,
  childPages = [],
  onOpenFull,
  onClose,
}: SidePeekDrawerProps) {
  useEffect(() => {
    if (!page) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [page, onClose]);

  if (!page) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-end bg-black/35 md:items-stretch"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={`Pratinjau ${page.title}`}
        className="pb-safe flex h-[88dvh] w-full max-w-full flex-col rounded-t-2xl border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)] shadow-xl md:h-full md:w-[420px] md:rounded-none md:border-l md:border-t-0 md:pb-0 lg:w-[480px] xl:w-[560px]"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-[var(--border-subtle)] px-4 py-2.5">
          <button
            type="button"
            onClick={() => {
              onOpenFull(page.id);
              onClose();
            }}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[6px] px-2.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <Maximize2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>Buka Halaman Penuh</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pratinjau samping"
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

          {page.content_md.trim() && (
            <div className="mt-6 whitespace-pre-wrap text-sm leading-relaxed text-[var(--text-primary)]">
              {page.content_md}
            </div>
          )}

          {childPages.length > 0 && (
            <div className="mt-6 border-t border-[var(--border-subtle)] pt-5">
              <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
                Daftar Materi ({childPages.length})
              </p>
              <ol className="mt-2.5 space-y-1">
                {childPages.map((child, idx) => (
                  <li key={child.id}>
                    <button
                      type="button"
                      onClick={() => {
                        onOpenFull(child.id);
                        onClose();
                      }}
                      className="flex min-h-[38px] w-full items-center gap-2.5 rounded-[6px] px-2.5 text-left text-sm text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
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

          {!page.content_md.trim() && childPages.length === 0 && (
            <p className="mt-6 text-sm text-[var(--text-secondary)]">
              No pages yet
            </p>
          )}
        </div>
      </aside>
    </div>
  );
}
