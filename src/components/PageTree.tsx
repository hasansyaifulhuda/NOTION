"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Globe,
  Link2,
  Lock,
  MoreHorizontal,
  Pin,
  Plus,
  RotateCcw,
  Trash2,
} from "lucide-react";
import type { AccessRole, PageMark, WorkspacePage } from "@/types/workspace";
import { PageIcon } from "@/components/PageIcon";

interface PageTreeProps {
  role: AccessRole;
  pages: WorkspacePage[];
  activePageId: string | null;
  pageMarks: Record<string, PageMark>;
  onSelectPage: (pageId: string) => void;
  onCreatePage: (parentId: string | null, isPublished: boolean) => void;
  onDuplicatePage: (page: WorkspacePage) => void;
  onTogglePublish: (page: WorkspacePage) => void;
  onMoveToTrash: (page: WorkspacePage) => void;
  onRestorePage: (page: WorkspacePage) => void;
  onDeletePermanent: (page: WorkspacePage) => void;
  onCopyLink: (page: WorkspacePage) => void;
  onOpenIconPicker: (page: WorkspacePage) => void;
}

function ReadStatusBadge({ mark }: { mark: PageMark | undefined }) {
  if (!mark || mark.read_status === "none") return null;

  if (mark.read_status === "done") {
    return (
      <span
        title="Sudah Dibaca"
        aria-label="Sudah Dibaca"
        className="shrink-0 text-[var(--accent)]"
      >
        <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
      </span>
    );
  }

  return (
    <span
      title="Sedang Dipelajari"
      aria-label="Sedang Dipelajari"
      className="shrink-0 text-[var(--text-secondary)]"
    >
      <BookOpen className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
    </span>
  );
}

export function PageTree({
  role,
  pages,
  activePageId,
  pageMarks,
  onSelectPage,
  onCreatePage,
  onDuplicatePage,
  onTogglePublish,
  onMoveToTrash,
  onRestorePage,
  onDeletePermanent,
  onCopyLink,
  onOpenIconPicker,
}: PageTreeProps) {
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [trashOpen, setTrashOpen] = useState(false);
  const navRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!openMenuId) return;
    function handleOutside(event: MouseEvent) {
      if (navRef.current && !navRef.current.contains(event.target as Node)) {
        setOpenMenuId(null);
      }
    }
    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpenMenuId(null);
    }
    window.addEventListener("mousedown", handleOutside);
    window.addEventListener("keydown", handleKey);
    return () => {
      window.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleKey);
    };
  }, [openMenuId]);

  const activePages = useMemo(
    () => pages.filter((page) => !page.deleted_at),
    [pages]
  );

  const trashPages = useMemo(
    () => pages.filter((page) => Boolean(page.deleted_at)),
    [pages]
  );

  const pageById = useMemo(
    () => new Map(activePages.map((page) => [page.id, page])),
    [activePages]
  );

  // Resolve the top-level folder owning the active page so the sidebar highlights it.
  const activeRootFolderId = useMemo(() => {
    if (!activePageId) return null;
    const seen = new Set<string>();
    let curr = pageById.get(activePageId);
    while (curr?.parent_id && !seen.has(curr.id)) {
      seen.add(curr.id);
      const parent = pageById.get(curr.parent_id);
      if (!parent) break;
      curr = parent;
    }
    return curr?.id ?? activePageId;
  }, [activePageId, pageById]);

  const childCountByFolder = useMemo(() => {
    const counts = new Map<string, number>();
    for (const page of activePages) {
      if (page.parent_id) {
        counts.set(page.parent_id, (counts.get(page.parent_id) ?? 0) + 1);
      }
    }
    return counts;
  }, [activePages]);

  // Sidebar displays only root-level folders (parent_id === null); sub-pages live inside each folder.
  const rootFolders = useMemo(
    () => activePages.filter((page) => page.parent_id === null),
    [activePages]
  );

  const publicFolders = useMemo(
    () => rootFolders.filter((page) => page.is_published),
    [rootFolders]
  );

  const privateFolders = useMemo(
    () => rootFolders.filter((page) => !page.is_published),
    [rootFolders]
  );

  const pinnedPages = useMemo(
    () => activePages.filter((page) => pageMarks[page.id]?.is_pinned),
    [activePages, pageMarks]
  );

  function renderQuickList(
    title: string,
    items: WorkspacePage[],
    IconComp: typeof Pin
  ) {
    if (items.length === 0) return null;
    return (
      <div className="mb-4">
        <p className="flex items-center gap-1.5 px-2 text-[11px] font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
          <IconComp className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          <span>{title}</span>
        </p>
        <ul className="mt-1 space-y-0.5">
          {items.map((page) => {
            const selected = page.id === activePageId;
            return (
              <li key={`${title}-${page.id}`}>
                <button
                  type="button"
                  onClick={() => onSelectPage(page.id)}
                  className={`flex min-h-[38px] w-full items-center gap-2 rounded-[6px] px-2.5 text-left text-sm transition-colors ${
                    selected
                      ? "bg-[var(--bg-active)] font-medium text-[var(--text-primary)]"
                      : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  <PageIcon icon={page.icon} />
                  <span className="truncate">{page.title}</span>
                  <ReadStatusBadge mark={pageMarks[page.id]} />
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    );
  }

  function renderFolderSection(
    folders: WorkspacePage[],
    label: string,
    IconComp: typeof Globe,
    defaultPublished: boolean,
    withTopDivider = false
  ) {
    return (
      <div
        className={
          withTopDivider
            ? "mt-5 border-t border-[var(--border-subtle)] pt-4"
            : "mb-2"
        }
      >
        <div className="flex items-center justify-between px-2">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
            <IconComp className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>{label}</span>
          </p>
          {role === "admin" && (
            <button
              type="button"
              onClick={() => onCreatePage(null, defaultPublished)}
              aria-label={`Tambah folder ${label.toLowerCase()}`}
              title={`Tambah folder ${label.toLowerCase()}`}
              className="flex h-7 w-7 items-center justify-center rounded-[4px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            </button>
          )}
        </div>

        {folders.length === 0 ? (
          <div className="mt-1.5 px-2">
            <p className="text-xs text-[var(--text-secondary)]">No pages yet</p>
            {role === "admin" && (
              <button
                type="button"
                onClick={() => onCreatePage(null, defaultPublished)}
                className="mt-1 inline-flex items-center gap-1 rounded-[4px] py-1 text-xs font-medium text-[var(--accent)] hover:underline"
              >
                <Plus className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                <span>New page</span>
              </button>
            )}
          </div>
        ) : (
          <ul className="mt-1.5 space-y-0.5">
            {folders.map((folder) => {
              const selected = folder.id === activeRootFolderId;
              const menuOpen = openMenuId === folder.id;
              const subCount = childCountByFolder.get(folder.id) ?? 0;

              return (
                <li key={folder.id}>
                  <div
                    className={`group relative flex min-h-[40px] items-center gap-1.5 rounded-[6px] pl-2 pr-1 transition-colors ${
                      selected
                        ? "bg-[var(--bg-active)] font-medium text-[var(--text-primary)]"
                        : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {selected && (
                      <span
                        aria-hidden="true"
                        className="absolute bottom-1.5 left-0 top-1.5 w-0.5 rounded-full bg-[var(--accent)]"
                      />
                    )}

                    {role === "admin" ? (
                      <button
                        type="button"
                        onClick={() => onOpenIconPicker(folder)}
                        aria-label={`Ubah ikon ${folder.title}`}
                        title="Ubah ikon"
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[4px] hover:bg-[var(--bg-hover)]"
                      >
                        <PageIcon icon={folder.icon} />
                      </button>
                    ) : (
                      <span className="flex h-7 w-5 shrink-0 items-center justify-center">
                        <PageIcon icon={folder.icon} />
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={() => onSelectPage(folder.id)}
                      aria-current={folder.id === activePageId ? "page" : undefined}
                      className="flex min-h-[36px] min-w-0 flex-1 items-center gap-1.5 text-left text-sm"
                    >
                      <span className="truncate">{folder.title}</span>
                      <ReadStatusBadge mark={pageMarks[folder.id]} />
                    </button>

                    {subCount > 0 && (
                      <span className="shrink-0 px-1 text-[11px] text-[var(--text-secondary)]">
                        {subCount}
                      </span>
                    )}

                    {role === "admin" && (
                      <div className="relative shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setOpenMenuId((prev) =>
                              prev === folder.id ? null : folder.id
                            )
                          }
                          aria-haspopup="menu"
                          aria-expanded={menuOpen}
                          aria-label={`Menu aksi untuk ${folder.title}`}
                          className="flex h-8 w-8 items-center justify-center rounded-[6px] text-[var(--text-secondary)] opacity-80 hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] group-hover:opacity-100"
                        >
                          <MoreHorizontal className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                        </button>

                        {menuOpen && (
                          <div
                            role="menu"
                            aria-label={`Aksi folder ${folder.title}`}
                            className="absolute right-0 top-9 z-40 w-52 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-1.5 shadow-lg"
                          >
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setOpenMenuId(null);
                                onCreatePage(folder.id, folder.is_published);
                              }}
                              className="flex min-h-[40px] w-full items-center gap-2 rounded-[6px] px-2.5 text-left text-sm text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                            >
                              <Plus className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                              <span>Tambah Materi</span>
                            </button>
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setOpenMenuId(null);
                                onDuplicatePage(folder);
                              }}
                              className="flex min-h-[40px] w-full items-center gap-2 rounded-[6px] px-2.5 text-left text-sm text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                            >
                              <Copy className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                              <span>Duplikat Halaman</span>
                            </button>
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setOpenMenuId(null);
                                onCopyLink(folder);
                              }}
                              className="flex min-h-[40px] w-full items-center gap-2 rounded-[6px] px-2.5 text-left text-sm text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                            >
                              <Link2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                              <span>Salin Tautan</span>
                            </button>
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setOpenMenuId(null);
                                onTogglePublish(folder);
                              }}
                              className="flex min-h-[40px] w-full items-center gap-2 rounded-[6px] px-2.5 text-left text-sm text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                            >
                              {folder.is_published ? (
                                <>
                                  <Lock className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                                  <span>Jadikan Pribadi</span>
                                </>
                              ) : (
                                <>
                                  <Globe className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                                  <span>Jadikan Publik</span>
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setOpenMenuId(null);
                                onMoveToTrash(folder);
                              }}
                              className="flex min-h-[40px] w-full items-center gap-2 rounded-[6px] px-2.5 text-left text-sm text-[var(--danger)] hover:bg-[var(--danger-bg)]"
                            >
                              <Trash2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                              <span>Hapus ke Sampah</span>
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    );
  }

  return (
    <nav ref={navRef} aria-label="Daftar folder utama" className="flex-1 overflow-y-auto px-2.5 py-3">
      {renderQuickList("Disematkan", pinnedPages, Pin)}

      {role === "admin" ? (
        <>
          {renderFolderSection(publicFolders, "Publik", Globe, true, false)}
          {renderFolderSection(privateFolders, "Pribadi", Lock, false, true)}

          <div className="mt-5 border-t border-[var(--border-subtle)] pt-3">
            <button
              type="button"
              onClick={() => setTrashOpen((prev) => !prev)}
              aria-expanded={trashOpen}
              className="flex min-h-[40px] w-full items-center justify-between rounded-[6px] px-2 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              <span className="flex items-center gap-1.5">
                <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>Sampah ({trashPages.length})</span>
              </span>
              {trashOpen ? (
                <ChevronDown className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              )}
            </button>

            {trashOpen && (
              <div className="mt-1 space-y-1">
                {trashPages.length === 0 ? (
                  <p className="px-2 py-1 text-xs text-[var(--text-secondary)]">
                    Sampah kosong.
                  </p>
                ) : (
                  trashPages.map((page) => (
                    <div
                      key={page.id}
                      className="flex items-center justify-between gap-1 rounded-[6px] px-2 py-1.5 text-xs hover:bg-[var(--bg-hover)]"
                    >
                      <span className="truncate text-[var(--text-primary)]">
                        {page.title}
                      </span>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onRestorePage(page)}
                          aria-label={`Pulihkan ${page.title}`}
                          title="Pulihkan halaman"
                          className="flex h-7 w-7 items-center justify-center rounded-[4px] text-[var(--accent)] hover:bg-[var(--bg-active)]"
                        >
                          <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeletePermanent(page)}
                          aria-label={`Hapus permanen ${page.title}`}
                          title="Hapus permanen"
                          className="flex h-7 w-7 items-center justify-center rounded-[4px] text-[var(--danger)] hover:bg-[var(--danger-bg)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </>
      ) : (
        renderFolderSection(publicFolders, "Publik", Globe, true, false)
      )}
    </nav>
  );
}
