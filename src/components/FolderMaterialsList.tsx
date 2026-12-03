"use client";

import { memo, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  ChevronRight,
  Globe,
  Lock,
  MoreHorizontal,
  PanelRight,
  Pencil,
  Trash2,
} from "lucide-react";
import { getItemGroupSectionId, isFolderPage } from "@/lib/blocks";
import type {
  AccessRole,
  FolderContentSection,
  PageMark,
  WorkspacePage,
} from "@/types/workspace";
import { PageIcon } from "@/components/PageIcon";
import { SmoothMarqueeText } from "@/components/ui/SmoothMarqueeText";

interface FolderMaterialsListProps {
  materials: WorkspacePage[];
  sections?: FolderContentSection[];
  role: AccessRole;
  pageMarks?: Record<string, PageMark>;
  onSelectPage: (pageId: string) => void;
  onSidePeek?: (page: WorkspacePage) => void;
  onEditMaterial: (page: WorkspacePage) => void;
  onTogglePublish?: (page: WorkspacePage) => void;
  onMoveMaterial: (
    groupItems: WorkspacePage[],
    index: number,
    direction: "up" | "down"
  ) => void;
  onDeleteMaterial: (page: WorkspacePage) => void;
  onRenameSection?: (section: FolderContentSection) => void;
  onMoveSection?: (index: number, direction: "up" | "down") => void;
  onDeleteSection?: (section: FolderContentSection) => void;
}

function MaterialRowMenu({
  item,
  canMoveUp,
  canMoveDown,
  onEdit,
  onTogglePublish,
  onMoveUp,
  onMoveDown,
  onDelete,
}: {
  item: WorkspacePage;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onEdit: () => void;
  onTogglePublish?: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onDelete: () => void;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Opsi materi ${item.title}`}
        title="Opsi materi"
        className="flex h-9 w-9 items-center justify-center rounded-[6px] text-[var(--text-secondary)] hover:bg-[var(--bg-active)] hover:text-[var(--text-primary)] sm:h-7 sm:w-7 sm:rounded-[5px]"
      >
        <MoreHorizontal className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
      </button>

      {open && (
        <div
          role="menu"
          aria-label={`Menu aksi ${item.title}`}
          onClick={(e) => e.stopPropagation()}
          className="absolute right-0 top-10 z-40 w-48 max-w-[calc(100vw-2rem)] rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-1.5 shadow-xl sm:top-8"
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onEdit();
            }}
            className="flex min-h-[40px] w-full items-center gap-2 rounded-[6px] px-2.5 text-left text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] sm:min-h-[34px]"
          >
            <Pencil className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
            <span>Ubah Nama &amp; Ikon</span>
          </button>

          {onTogglePublish && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onTogglePublish();
              }}
              className="flex min-h-[40px] w-full items-center gap-2 rounded-[6px] px-2.5 text-left text-xs text-[var(--text-primary)] hover:bg-[var(--bg-hover)] sm:min-h-[34px]"
            >
              {item.is_published ? (
                <>
                  <Lock className="h-3.5 w-3.5 text-[var(--text-secondary)]" strokeWidth={1.75} aria-hidden="true" />
                  <span>Jadikan Pribadi</span>
                </>
              ) : (
                <>
                  <Globe className="h-3.5 w-3.5 text-[var(--text-secondary)]" strokeWidth={1.75} aria-hidden="true" />
                  <span>Jadikan Public</span>
                </>
              )}
            </button>
          )}

          <div className="my-1 border-t border-[var(--border-subtle)]" />

          <button
            type="button"
            role="menuitem"
            disabled={!canMoveUp}
            onClick={() => {
              setOpen(false);
              onMoveUp();
            }}
            className="flex min-h-[40px] w-full items-center gap-2 rounded-[6px] px-2.5 text-left text-xs text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-35 sm:min-h-[34px]"
          >
            <ArrowUp className="h-3.5 w-3.5 text-[var(--text-secondary)]" strokeWidth={1.75} aria-hidden="true" />
            <span>Geser ke Atas</span>
          </button>

          <button
            type="button"
            role="menuitem"
            disabled={!canMoveDown}
            onClick={() => {
              setOpen(false);
              onMoveDown();
            }}
            className="flex min-h-[40px] w-full items-center gap-2 rounded-[6px] px-2.5 text-left text-xs text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-35 sm:min-h-[34px]"
          >
            <ArrowDown className="h-3.5 w-3.5 text-[var(--text-secondary)]" strokeWidth={1.75} aria-hidden="true" />
            <span>Geser ke Bawah</span>
          </button>

          <div className="my-1 border-t border-[var(--border-subtle)]" />

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onDelete();
            }}
            className="flex min-h-[40px] w-full items-center gap-2 rounded-[6px] px-2.5 text-left text-xs text-[var(--danger)] hover:bg-[var(--danger-bg)] sm:min-h-[34px]"
          >
            <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>Pindah ke Sampah</span>
          </button>
        </div>
      )}
    </div>
  );
}

const MaterialRow = memo(function MaterialRow({
  item,
  index,
  rows,
  role,
  readStatus,
  onSelectPage,
  onSidePeek,
  onEditMaterial,
  onTogglePublish,
  onMoveMaterial,
  onDeleteMaterial,
}: {
  item: WorkspacePage;
  index: number;
  rows: WorkspacePage[];
  role: AccessRole;
  readStatus: PageMark["read_status"];
  onSelectPage: (pageId: string) => void;
  onSidePeek?: (page: WorkspacePage) => void;
  onEditMaterial: (page: WorkspacePage) => void;
  onTogglePublish?: (page: WorkspacePage) => void;
  onMoveMaterial: (
    groupItems: WorkspacePage[],
    index: number,
    direction: "up" | "down"
  ) => void;
  onDeleteMaterial: (page: WorkspacePage) => void;
}) {
  const isSubFolder = isFolderPage(item);
  return (
    <li className="group relative [&:has([aria-expanded='true'])]:z-30">
      <div className="flex min-h-[46px] items-center justify-between gap-2.5 rounded-xl border border-black/10 bg-black/[0.015] px-3.5 py-2 transition-colors duration-200 hover:border-black/20 hover:bg-black/[0.04] hover:shadow-[0_2px_12px_rgba(0,0,0,0.04)] active:bg-black/[0.06] dark:border-white/10 dark:bg-white/[0.02] dark:hover:border-white/25 dark:hover:bg-white/[0.06] dark:hover:shadow-[0_0_15px_rgba(255,255,255,0.04)] dark:active:bg-white/[0.08]">
        <button
          type="button"
          onClick={() => onSelectPage(item.id)}
          className="inline-flex min-w-0 flex-1 items-center gap-2.5 py-0.5 text-left text-sm leading-none text-[var(--text-primary)]"
        >
          <PageIcon
            icon={item.icon}
            fallback={isSubFolder ? "folder" : "file"}
            className="h-4 w-4 shrink-0 text-[var(--accent)]"
          />
          <SmoothMarqueeText
            text={item.title}
            className="font-medium leading-snug"
          />
          {isSubFolder && (
            <ChevronRight
              className="h-3.5 w-3.5 shrink-0 text-[var(--text-secondary)]/65 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-[var(--accent)]"
              strokeWidth={1.75}
              aria-hidden="true"
            />
          )}
          {!item.is_published && (
            <span className="shrink-0 rounded bg-[var(--bg-surface)] px-1.5 py-0.5 text-[11px] leading-none text-[var(--text-secondary)]">
              Pribadi
            </span>
          )}
          {readStatus === "done" && (
            <span
              title="Sudah Dibaca"
              className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--accent)]/12 px-2 py-0.5 text-[11px] font-medium leading-none text-[var(--accent)]"
            >
              <CheckCircle2 className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
              <span className="hidden sm:inline">Selesai</span>
            </span>
          )}
          {readStatus === "reading" && (
            <span
              title="Sedang Dipelajari"
              className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] leading-none text-[var(--text-secondary)]"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-[#F2994A]" aria-hidden="true" />
              <span className="hidden sm:inline">Dipelajari</span>
            </span>
          )}
        </button>

        <div className="flex shrink-0 items-center gap-1.5">
          {onSidePeek && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSidePeek(item);
              }}
              aria-label={`Buka pratinjau samping ${item.title}`}
              title="Pratinjau cepat (Side Peek)"
              className="hidden h-7 shrink-0 items-center gap-1 rounded-[5px] border border-[var(--border-control)] bg-[var(--bg-canvas)] px-2 text-[11px] font-medium tracking-wide text-[var(--text-secondary)] opacity-0 transition-opacity hover:border-[var(--accent)] hover:text-[var(--text-primary)] group-hover:opacity-100 focus-visible:opacity-100 md:inline-flex"
            >
              <PanelRight className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
              <span>OPEN</span>
            </button>
          )}

          {role === "admin" && (
            <MaterialRowMenu
              item={item}
              canMoveUp={index > 0}
              canMoveDown={index < rows.length - 1}
              onEdit={() => onEditMaterial(item)}
              onTogglePublish={
                onTogglePublish ? () => onTogglePublish(item) : undefined
              }
              onMoveUp={() => onMoveMaterial(rows, index, "up")}
              onMoveDown={() => onMoveMaterial(rows, index, "down")}
              onDelete={() => onDeleteMaterial(item)}
            />
          )}
        </div>
      </div>
    </li>
  );
});

export const FolderMaterialsList = memo(function FolderMaterialsList({
  materials,
  sections = [],
  role,
  pageMarks,
  onSelectPage,
  onSidePeek,
  onEditMaterial,
  onTogglePublish,
  onMoveMaterial,
  onDeleteMaterial,
  onRenameSection,
  onMoveSection,
  onDeleteSection,
}: FolderMaterialsListProps) {
  const { ungrouped, visibleSections } = useMemo(() => {
    const validSectionIds = new Set(sections.map((s) => s.id));
    const groupedMap = new Map<string, WorkspacePage[]>();
    const ungroupedRows: WorkspacePage[] = [];
    for (const item of materials) {
      const sid = getItemGroupSectionId(item);
      if (sid && validSectionIds.has(sid)) {
        const bucket = groupedMap.get(sid);
        if (bucket) bucket.push(item);
        else groupedMap.set(sid, [item]);
      } else {
        ungroupedRows.push(item);
      }
    }
    const vis = sections
      .map((sec, idx) => ({
        section: sec,
        index: idx,
        items: groupedMap.get(sec.id) ?? [],
      }))
      .filter((entry) => role === "admin" || entry.items.length > 0);
    return { ungrouped: ungroupedRows, visibleSections: vis };
  }, [materials, sections, role]);

  function renderRows(rows: WorkspacePage[]) {
    return (
      <ul className="space-y-2">
        {rows.map((item, idx) => {
          const isSubFolder = isFolderPage(item);
          const readStatus = isSubFolder
            ? "none"
            : pageMarks?.[item.id]?.read_status ?? "none";
          return (
            <MaterialRow
              key={item.id}
              item={item}
              index={idx}
              rows={rows}
              role={role}
              readStatus={readStatus}
              onSelectPage={onSelectPage}
              onSidePeek={onSidePeek}
              onEditMaterial={onEditMaterial}
              onTogglePublish={onTogglePublish}
              onMoveMaterial={onMoveMaterial}
              onDeleteMaterial={onDeleteMaterial}
            />
          );
        })}
      </ul>
    );
  }

  return (
    <section aria-label="Daftar file materi dalam folder" className="mt-5 space-y-6">
      {ungrouped.length === 0 && visibleSections.length === 0 ? (
        <div className="py-8 text-center text-sm text-[var(--text-secondary)]">
          <p>Belum ada materi di folder ini.</p>
          {role === "admin" && (
            <p className="mt-1 text-xs text-[var(--text-secondary)]/80">
              Gunakan tombol New File atau New Folder di atas untuk mulai menambahkan.
            </p>
          )}
        </div>
      ) : (
        <>
          {ungrouped.length > 0 && renderRows(ungrouped)}

          {visibleSections.map(({ section, index, items }) => (
            <div
              key={section.id}
              className="group/sec border-b border-[var(--border-subtle)]/55 pb-5 last:border-b-0 last:pb-0"
            >
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <h2 className="text-lg font-semibold tracking-tight text-[var(--text-primary)]">
                  {section.title}
                </h2>

                {role === "admin" && (
                  <div className="flex shrink-0 items-center gap-1 opacity-85 transition-opacity group-hover/sec:opacity-100 sm:gap-0.5">
                    {onRenameSection && (
                      <button
                        type="button"
                        onClick={() => onRenameSection(section)}
                        aria-label={`Ubah judul section ${section.title}`}
                        title="Ubah judul section"
                        className="flex h-9 w-9 items-center justify-center rounded-[6px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] sm:h-7 sm:w-7 sm:rounded-[5px]"
                      >
                        <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                      </button>
                    )}
                    {onMoveSection && (
                      <>
                        <button
                          type="button"
                          disabled={index === 0}
                          onClick={() => onMoveSection(index, "up")}
                          aria-label={`Geser section ${section.title} ke atas`}
                          title="Geser ke atas"
                          className="flex h-9 w-9 items-center justify-center rounded-[6px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-30 sm:h-7 sm:w-7 sm:rounded-[5px]"
                        >
                          <ArrowUp className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          disabled={index === sections.length - 1}
                          onClick={() => onMoveSection(index, "down")}
                          aria-label={`Geser section ${section.title} ke bawah`}
                          title="Geser ke bawah"
                          className="flex h-9 w-9 items-center justify-center rounded-[6px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-30 sm:h-7 sm:w-7 sm:rounded-[5px]"
                        >
                          <ArrowDown className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                        </button>
                      </>
                    )}
                    {onDeleteSection && (
                      <button
                        type="button"
                        onClick={() => onDeleteSection(section)}
                        aria-label={`Hapus judul section ${section.title}`}
                        title="Hapus section (file tetap aman)"
                        className="flex h-9 w-9 items-center justify-center rounded-[6px] text-[var(--text-secondary)] hover:bg-[var(--danger-bg)] hover:text-[var(--danger)] sm:h-7 sm:w-7 sm:rounded-[5px]"
                      >
                        <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                )}
              </div>

              {items.length > 0 ? (
                renderRows(items)
              ) : (
                <p className="py-2 text-xs text-[var(--text-secondary)]/70">
                  Belum ada file di bagian ini. Pilih &ldquo;{section.title}&rdquo; saat membuat atau mengedit file.
                </p>
              )}
            </div>
          ))}
        </>
      )}
    </section>
  );
});

interface SiblingPageNavProps {
  prevPage: WorkspacePage | null;
  nextPage: WorkspacePage | null;
  onSelectPage: (pageId: string) => void;
}

export const SiblingPageNav = memo(function SiblingPageNav({
  prevPage,
  nextPage,
  onSelectPage,
}: SiblingPageNavProps) {
  if (!prevPage && !nextPage) return null;

  return (
    <nav
      aria-label="Navigasi materi sebelumnya dan selanjutnya"
      className="print-hidden mt-10 grid grid-cols-1 gap-3 border-t border-[var(--border-subtle)] pt-6 sm:grid-cols-2"
    >
      {prevPage ? (
        <button
          type="button"
          onClick={() => onSelectPage(prevPage.id)}
          aria-label={`Materi Sebelumnya: ${prevPage.title}`}
          className="group flex min-h-[68px] items-center gap-3 rounded-xl border border-black/10 bg-black/[0.015] px-4 py-3 text-left transition-all duration-200 hover:border-black/20 hover:bg-black/[0.04] active:scale-[0.99] dark:border-white/10 dark:bg-white/[0.02] dark:hover:border-white/25 dark:hover:bg-white/[0.06] dark:hover:shadow-[0_0_15px_rgba(255,255,255,0.04)]"
        >
          <ArrowLeft
            className="h-4 w-4 shrink-0 text-[var(--text-secondary)] transition-transform group-hover:-translate-x-0.5 group-hover:text-[var(--accent)]"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <span className="min-w-0 flex-1">
            <span className="block text-[11px] font-medium text-[var(--text-secondary)]">
              Materi Sebelumnya
            </span>
            <span className="mt-0.5 flex items-center gap-1.5 text-sm font-medium text-[var(--text-primary)]">
              <PageIcon icon={prevPage.icon} className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
              <span className="truncate">{prevPage.title}</span>
            </span>
          </span>
        </button>
      ) : (
        <div className="hidden sm:block" aria-hidden="true" />
      )}

      {nextPage && (
        <button
          type="button"
          onClick={() => onSelectPage(nextPage.id)}
          aria-label={`Materi Selanjutnya: ${nextPage.title}`}
          className="group flex min-h-[68px] items-center justify-end gap-3 rounded-xl border border-black/10 bg-black/[0.015] px-4 py-3 text-right transition-all duration-200 hover:border-black/20 hover:bg-black/[0.04] active:scale-[0.99] dark:border-white/10 dark:bg-white/[0.02] dark:hover:border-white/25 dark:hover:bg-white/[0.06] dark:hover:shadow-[0_0_15px_rgba(255,255,255,0.04)]"
        >
          <span className="min-w-0 flex-1">
            <span className="block text-[11px] font-medium text-[var(--text-secondary)]">
              Materi Selanjutnya
            </span>
            <span className="mt-0.5 flex items-center justify-end gap-1.5 text-sm font-medium text-[var(--text-primary)]">
              <span className="truncate">{nextPage.title}</span>
              <PageIcon icon={nextPage.icon} className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
            </span>
          </span>
          <ArrowRight
            className="h-4 w-4 shrink-0 text-[var(--text-secondary)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--accent)]"
            strokeWidth={1.75}
            aria-hidden="true"
          />
        </button>
      )}
    </nav>
  );
});
