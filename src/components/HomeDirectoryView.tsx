"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  Clock,
  Eye,
  EyeOff,
  Folder,
  Globe,
  Lock,
  MoreHorizontal,
  PanelRight,
  Plus,
  Smile,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import {
  DEFAULT_FOLDER_CATEGORIES,
  isSectionPublic,
  resolveFolderSectionId,
} from "@/lib/blocks";
import type { AccessRole, PageMark, WorkspacePage } from "@/types/workspace";
import { PageIcon } from "@/components/PageIcon";

export type HomeTab = "public" | "private";

export interface FolderSectionItem {
  id: string;
  title: string;
  isPublic: boolean;
  isVirtual?: boolean;
  page?: WorkspacePage;
}

interface HomeDirectoryViewProps {
  role: AccessRole;
  activeTab: HomeTab;
  loading: boolean;
  folders: WorkspacePage[];
  sections: WorkspacePage[];
  pageMarks: Record<string, PageMark>;
  onChangeTab: (tab: HomeTab) => void;
  onSelectPage: (pageId: string) => void;
  onSidePeek: (folder: WorkspacePage) => void;
  onCreateFolder: (title: string, isPublished: boolean, sectionId?: string) => void;
  onCreateFilter: (
    title: string,
    isPublic: boolean,
    currentVirtualCategories: FolderSectionItem[]
  ) => void;
  onToggleFilterVisibility: (
    section: FolderSectionItem,
    currentVirtualCategories: FolderSectionItem[]
  ) => void;
  onDeleteFilter: (
    section: FolderSectionItem,
    remainingCategories: FolderSectionItem[]
  ) => void;
  onMoveFolderToSection: (
    folder: WorkspacePage,
    targetSectionId: string,
    currentVirtualCategories: FolderSectionItem[]
  ) => void;
  onReorderFolder: (
    orderedGroup: WorkspacePage[],
    index: number,
    direction: "up" | "down"
  ) => void;
  onOpenIconPicker: (folder: WorkspacePage) => void;
  onTogglePublish: (folder: WorkspacePage) => void;
  onMoveToTrash: (folder: WorkspacePage) => void;
}

function formatEditedTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "-";
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })
    .format(date)
    .replace(" pukul ", ", ");
}

function FolderActionMenu({
  folder,
  sectionId,
  categories,
  canMoveUp,
  canMoveDown,
  onChangeCategory,
  onMoveUp,
  onMoveDown,
  onOpenIconPicker,
  onTogglePublish,
  onMoveToTrash,
}: {
  folder: WorkspacePage;
  sectionId: string | null;
  categories: FolderSectionItem[];
  canMoveUp: boolean;
  canMoveDown: boolean;
  onChangeCategory: (targetId: string) => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onOpenIconPicker: () => void;
  onTogglePublish: () => void;
  onMoveToTrash: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [categoryPickerOpen, setCategoryPickerOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
        setCategoryPickerOpen(false);
      }
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
        setCategoryPickerOpen(false);
      }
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
          setCategoryPickerOpen(false);
        }}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Opsi folder ${folder.title}`}
        title="Opsi folder"
        className="flex h-7 w-7 items-center justify-center rounded-[5px] text-[var(--text-secondary)] hover:bg-[var(--bg-active)] hover:text-[var(--text-primary)]"
      >
        <MoreHorizontal className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
      </button>

      {open && (
        <div
          role="menu"
          aria-label={`Menu aksi ${folder.title}`}
          onClick={(e) => e.stopPropagation()}
          className="absolute right-0 top-8 z-40 w-56 max-w-[calc(100vw-2rem)] rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-1.5 shadow-xl"
        >
          {categories.length > 0 && (
            <div>
              <button
                type="button"
                role="menuitem"
                onClick={() => setCategoryPickerOpen((prev) => !prev)}
                className="flex min-h-[34px] w-full items-center justify-between gap-2 rounded-[6px] px-2.5 text-left text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
              >
                <span className="flex items-center gap-2">
                  <Tag className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
                  <span>Ubah Filter / Kategori</span>
                </span>
              </button>

              {categoryPickerOpen && (
                <div className="my-1 ml-2 space-y-0.5 border-l border-[var(--border-subtle)] pl-2">
                  {categories.map((cat) => {
                    const isCurrent = cat.id === sectionId;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        role="menuitemradio"
                        aria-checked={isCurrent}
                        onClick={() => {
                          onChangeCategory(cat.id);
                          setOpen(false);
                          setCategoryPickerOpen(false);
                        }}
                        className={`flex min-h-[30px] w-full items-center justify-between gap-2 rounded-[5px] px-2 text-left text-xs transition-colors ${
                          isCurrent
                            ? "bg-[var(--bg-active)] font-medium text-[var(--accent)]"
                            : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                        }`}
                      >
                        <span className="truncate">{cat.title}</span>
                        {isCurrent && (
                          <Check className="h-3 w-3 shrink-0" strokeWidth={2} aria-hidden="true" />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onOpenIconPicker();
            }}
            className="flex min-h-[34px] w-full items-center gap-2 rounded-[6px] px-2.5 text-left text-xs text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          >
            <Smile className="h-3.5 w-3.5 text-[var(--text-secondary)]" strokeWidth={1.75} aria-hidden="true" />
            <span>Ubah Ikon</span>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onTogglePublish();
            }}
            className="flex min-h-[34px] w-full items-center gap-2 rounded-[6px] px-2.5 text-left text-xs text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          >
            {folder.is_published ? (
              <>
                <Lock className="h-3.5 w-3.5 text-[var(--text-secondary)]" strokeWidth={1.75} aria-hidden="true" />
                <span>Ubah ke Pribadi</span>
              </>
            ) : (
              <>
                <Globe className="h-3.5 w-3.5 text-[var(--text-secondary)]" strokeWidth={1.75} aria-hidden="true" />
                <span>Publikasikan</span>
              </>
            )}
          </button>

          <div className="my-1 border-t border-[var(--border-subtle)]" />

          <button
            type="button"
            role="menuitem"
            disabled={!canMoveUp}
            onClick={() => {
              setOpen(false);
              onMoveUp();
            }}
            className="flex min-h-[34px] w-full items-center gap-2 rounded-[6px] px-2.5 text-left text-xs text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-35"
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
            className="flex min-h-[34px] w-full items-center gap-2 rounded-[6px] px-2.5 text-left text-xs text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-35"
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
              onMoveToTrash();
            }}
            className="flex min-h-[34px] w-full items-center gap-2 rounded-[6px] px-2.5 text-left text-xs text-[var(--danger)] hover:bg-[var(--danger-bg)]"
          >
            <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>Pindah ke Sampah</span>
          </button>
        </div>
      )}
    </div>
  );
}

export function HomeDirectoryView({
  role,
  activeTab,
  loading,
  folders,
  sections,
  pageMarks,
  onChangeTab,
  onSelectPage,
  onSidePeek,
  onCreateFolder,
  onCreateFilter,
  onToggleFilterVisibility,
  onDeleteFilter,
  onMoveFolderToSection,
  onReorderFolder,
  onOpenIconPicker,
  onTogglePublish,
  onMoveToTrash,
}: HomeDirectoryViewProps) {
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [newFolderSectionId, setNewFolderSectionId] = useState("");
  const [creatingFilter, setCreatingFilter] = useState(false);
  const [newFilterName, setNewFilterName] = useState("");
  const [newFilterPublic, setNewFilterPublic] = useState(true);
  const [activeFilter, setActiveFilter] = useState<string>("all");

  const folderInputRef = useRef<HTMLInputElement>(null);
  const filterInputRef = useRef<HTMLInputElement>(null);

  const effectiveCategories: FolderSectionItem[] = useMemo(() => {
    const cleaned = sections.filter(
      (s) => s.title.trim().toLowerCase() !== "materi utama"
    );
    if (cleaned.length === 0) {
      return DEFAULT_FOLDER_CATEGORIES.map((c) => ({
        id: c.id,
        title: c.title,
        isPublic: true,
        isVirtual: true,
      }));
    }
    return [...cleaned]
      .sort(
        (a, b) =>
          a.position - b.position || a.created_at.localeCompare(b.created_at)
      )
      .map((s) => ({
        id: s.id,
        title: s.title,
        isPublic: isSectionPublic(s),
        isVirtual: false,
        page: s,
      }));
  }, [sections]);

  const visibleFilterPills = useMemo(
    () =>
      role === "admin"
        ? effectiveCategories
        : effectiveCategories.filter((c) => c.isPublic),
    [role, effectiveCategories]
  );

  const categoryById = useMemo(
    () => new Map(effectiveCategories.map((c) => [c.id, c])),
    [effectiveCategories]
  );

  useEffect(() => {
    if (creatingFolder) folderInputRef.current?.focus();
  }, [creatingFolder]);

  useEffect(() => {
    if (creatingFilter) filterInputRef.current?.focus();
  }, [creatingFilter]);

  useEffect(() => {
    if (
      activeFilter !== "all" &&
      !visibleFilterPills.some((c) => c.id === activeFilter)
    ) {
      setActiveFilter("all");
    }
  }, [activeFilter, visibleFilterPills]);

  const publicFolders = useMemo(
    () => folders.filter((f) => f.is_published),
    [folders]
  );
  const privateFolders = useMemo(
    () => folders.filter((f) => !f.is_published),
    [folders]
  );

  const visibleFolders = useMemo(() => {
    const base =
      role === "admin" && activeTab === "private" ? privateFolders : publicFolders;
    return [...base].sort((a, b) => {
      const pinA = pageMarks[a.id]?.is_pinned ? 1 : 0;
      const pinB = pageMarks[b.id]?.is_pinned ? 1 : 0;
      if (pinA !== pinB) return pinB - pinA;
      return a.position - b.position || a.created_at.localeCompare(b.created_at);
    });
  }, [role, activeTab, privateFolders, publicFolders, pageMarks]);

  const folderEntries = useMemo(
    () =>
      visibleFolders.map((folder) => ({
        folder,
        categoryId: resolveFolderSectionId(folder, effectiveCategories),
      })),
    [visibleFolders, effectiveCategories]
  );

  const countByCategoryId = useMemo(() => {
    const counts = new Map<string, number>();
    for (const entry of folderEntries) {
      if (entry.categoryId) {
        counts.set(entry.categoryId, (counts.get(entry.categoryId) ?? 0) + 1);
      }
    }
    return counts;
  }, [folderEntries]);

  const filteredEntries = useMemo(() => {
    if (activeFilter === "all") return folderEntries;
    return folderEntries.filter((entry) => entry.categoryId === activeFilter);
  }, [folderEntries, activeFilter]);

  const orderedFilteredFolders = useMemo(
    () => filteredEntries.map((e) => e.folder),
    [filteredEntries]
  );

  function openNewFolderForm() {
    const defaultCat =
      activeFilter !== "all"
        ? activeFilter
        : (effectiveCategories[0]?.id ?? "");
    setNewFolderSectionId(defaultCat);
    setCreatingFilter(false);
    setCreatingFolder(true);
  }

  function handleSubmitNewFolder(event?: React.FormEvent) {
    event?.preventDefault();
    const trimmed = newFolderName.trim();
    if (!trimmed) {
      setCreatingFolder(false);
      setNewFolderName("");
      return;
    }
    const chosenSection =
      newFolderSectionId || effectiveCategories[0]?.id || undefined;
    onCreateFolder(trimmed, activeTab === "public", chosenSection);
    setNewFolderName("");
    setCreatingFolder(false);
  }

  function handleSubmitNewFilter(event?: React.FormEvent) {
    event?.preventDefault();
    const trimmed = newFilterName.trim();
    if (!trimmed) {
      setCreatingFilter(false);
      setNewFilterName("");
      setNewFilterPublic(true);
      return;
    }
    onCreateFilter(trimmed, newFilterPublic, effectiveCategories);
    setNewFilterName("");
    setNewFilterPublic(true);
    setCreatingFilter(false);
  }

  return (
    <section
      aria-label="Beranda materi pembelajaran"
      className="mx-auto w-full pt-3 sm:pt-5 lg:pt-6"
    >
      {role === "admin" && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2.5">
          <div
            role="tablist"
            aria-label="Filter visibilitas topik"
            className="flex items-center gap-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "public"}
              onClick={() => onChangeTab("public")}
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-[6px] px-3 text-xs font-medium transition-colors ${
                activeTab === "public"
                  ? "bg-[var(--bg-active)] text-[var(--accent)]"
                  : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              }`}
            >
              <Globe className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Publik</span>
              <span className="text-[11px] opacity-80">({publicFolders.length})</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "private"}
              onClick={() => onChangeTab("private")}
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-[6px] px-3 text-xs font-medium transition-colors ${
                activeTab === "private"
                  ? "bg-[var(--bg-active)] text-[var(--accent)]"
                  : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              }`}
            >
              <Lock className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Pribadi</span>
              <span className="text-[11px] opacity-80">({privateFolders.length})</span>
            </button>
          </div>

          <button
            type="button"
            onClick={openNewFolderForm}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
          >
            <Plus className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
            <span>New Folder</span>
          </button>
        </div>
      )}

      {/* Dynamic Category Filter Pills (Admin & Guest) */}
      <div
        role="tablist"
        aria-label="Filter kategori folder"
        className="mb-4 flex flex-wrap items-center gap-1.5"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeFilter === "all"}
          onClick={() => setActiveFilter("all")}
          className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors ${
            activeFilter === "all"
              ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-contrast)]"
              : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          }`}
        >
          <span>Semua</span>
          <span className="text-[10px] opacity-80">{visibleFolders.length}</span>
        </button>

        {visibleFilterPills.map((section) => {
          const active = activeFilter === section.id;
          const count = countByCategoryId.get(section.id) ?? 0;
          const remaining = effectiveCategories.filter((c) => c.id !== section.id);
          const isPrivate = !section.isPublic;
          return (
            <div
              key={section.id}
              className={`inline-flex min-h-[32px] items-center rounded-full border transition-colors ${
                active
                  ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-contrast)]"
                  : isPrivate
                    ? "border-dashed border-[var(--border-control)] bg-[var(--bg-surface)]/70 text-[var(--text-secondary)] opacity-70 hover:bg-[var(--bg-hover)] hover:opacity-100"
                    : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              }`}
            >
              <button
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveFilter(section.id)}
                className="inline-flex min-h-[30px] items-center gap-1.5 pl-3 pr-2 text-xs font-medium"
              >
                <span className="max-w-[150px] truncate">{section.title}</span>
                <span className="text-[10px] opacity-80">{count}</span>
              </button>

              {role === "admin" && (
                <div className="mr-1 flex items-center gap-0.5">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleFilterVisibility(section, effectiveCategories);
                    }}
                    aria-pressed={isPrivate}
                    aria-label={
                      isPrivate
                        ? `Filter ${section.title} Private. Klik untuk ubah ke Public.`
                        : `Filter ${section.title} Public. Klik untuk ubah ke Private.`
                    }
                    title={
                      isPrivate
                        ? "Private: Tersembunyi dari Guest (klik untuk Public)"
                        : "Public: Tampil untuk Guest (klik untuk Private)"
                    }
                    className={`flex h-5 w-5 items-center justify-center rounded-full transition-colors ${
                      active
                        ? "hover:bg-white/20"
                        : "hover:bg-[var(--bg-active)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {isPrivate ? (
                      <EyeOff className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                    ) : (
                      <Eye className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                    )}
                  </button>

                  {effectiveCategories.length > 1 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteFilter(section, remaining);
                      }}
                      aria-label={`Hapus filter ${section.title}`}
                      title={`Hapus filter ${section.title}`}
                      className={`flex h-5 w-5 items-center justify-center rounded-full transition-colors ${
                        active
                          ? "hover:bg-white/20"
                          : "hover:bg-[var(--danger-bg)] hover:text-[var(--danger)]"
                      }`}
                    >
                      <X className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}

        {role === "admin" &&
          (creatingFilter ? (
            <form
              onSubmit={handleSubmitNewFilter}
              className="inline-flex min-h-[32px] items-center gap-1 rounded-full border border-[var(--accent)] bg-[var(--bg-canvas)] pl-3 pr-1"
            >
              <input
                ref={filterInputRef}
                type="text"
                value={newFilterName}
                onChange={(e) => setNewFilterName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    setCreatingFilter(false);
                    setNewFilterName("");
                    setNewFilterPublic(true);
                  }
                }}
                placeholder="Nama filter baru..."
                aria-label="Nama kategori filter baru"
                className="w-32 bg-transparent text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/65 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setNewFilterPublic((prev) => !prev)}
                aria-pressed={!newFilterPublic}
                aria-label={
                  newFilterPublic
                    ? "Status filter baru: Public. Klik untuk ubah ke Private."
                    : "Status filter baru: Private. Klik untuk ubah ke Public."
                }
                title={
                  newFilterPublic
                    ? "Public: Tampil untuk Guest"
                    : "Private: Tersembunyi dari Guest"
                }
                className={`flex h-6 w-6 items-center justify-center rounded-full transition-colors ${
                  newFilterPublic
                    ? "text-[var(--accent)] hover:bg-[var(--bg-hover)]"
                    : "bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                }`}
              >
                {newFilterPublic ? (
                  <Eye className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                ) : (
                  <EyeOff className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                )}
              </button>
              <button
                type="submit"
                aria-label="Simpan filter baru"
                className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--accent-contrast)]"
              >
                <Check className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setCreatingFilter(false);
                  setNewFilterName("");
                  setNewFilterPublic(true);
                }}
                aria-label="Batal tambah filter"
                className="flex h-6 w-6 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
              >
                <X className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
              </button>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => {
                setCreatingFolder(false);
                setCreatingFilter(true);
              }}
              className="inline-flex min-h-[32px] items-center gap-1 rounded-full border border-dashed border-[var(--border-control)] bg-transparent px-3 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--accent)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              <Plus className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
              <span>Filter</span>
            </button>
          ))}
      </div>

      {/* Inline create Folder form with Category / Filter picker */}
      {creatingFolder && (
        <form
          onSubmit={handleSubmitNewFolder}
          className="mb-4 flex flex-wrap items-center gap-2 rounded-[8px] border border-[var(--accent)] bg-[var(--bg-surface)] px-3 py-2.5"
        >
          <Folder className="h-4 w-4 shrink-0 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
          <input
            ref={folderInputRef}
            type="text"
            value={newFolderName}
            onChange={(e) => setNewFolderName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                setCreatingFolder(false);
                setNewFolderName("");
              }
            }}
            placeholder="Nama folder baru (mis. VLAN Cisco, Debian Server)..."
            aria-label="Nama folder baru"
            className="min-h-[34px] min-w-[180px] flex-1 bg-transparent text-sm font-medium text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:outline-none"
          />

          <div className="flex items-center gap-1.5">
            <label
              htmlFor="shanz-new-folder-category"
              className="text-[11px] font-medium text-[var(--text-secondary)]"
            >
              Kategori:
            </label>
            <select
              id="shanz-new-folder-category"
              value={newFolderSectionId}
              onChange={(e) => setNewFolderSectionId(e.target.value)}
              className="h-[32px] rounded-[6px] border border-[var(--border-control)] bg-[var(--bg-canvas)] px-2.5 text-xs font-medium text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
            >
              {effectiveCategories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.title}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="submit"
              className="inline-flex min-h-[32px] items-center gap-1 rounded-[5px] bg-[var(--accent)] px-3 text-xs font-medium text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)]"
            >
              <Check className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Buat</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setCreatingFolder(false);
                setNewFolderName("");
              }}
              aria-label="Batal buat folder"
              className="flex h-[32px] w-[32px] items-center justify-center rounded-[5px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
            >
              <X className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>
        </form>
      )}

      {/* Pure Single Folder Table (1 Header Row + Continuous Folder Rows) */}
      {loading && folders.length === 0 ? (
        <div className="space-y-2.5 py-4" aria-live="polite">
          <div className="shanz-skeleton h-11 rounded-[8px]" />
          <div className="shanz-skeleton h-11 rounded-[8px]" />
          <div className="shanz-skeleton h-11 rounded-[8px]" />
        </div>
      ) : (
        <table className="w-full table-fixed border-collapse text-left">
          <thead>
            <tr className="border-y border-[var(--border-subtle)] text-xs font-normal text-[var(--text-secondary)]">
              <th scope="col" className="py-2.5 pl-2 pr-3 font-normal">
                <span className="inline-flex items-center gap-1.5">
                  <span className="font-mono text-[11px] opacity-80">Aa</span>
                  <span>Name</span>
                </span>
              </th>
              <th
                scope="col"
                className="w-[155px] border-l border-[var(--border-subtle)] py-2.5 pl-3 pr-2 font-normal sm:w-[205px] md:w-[240px]"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  <span className="truncate">Terakhir diubah</span>
                </span>
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-[var(--border-subtle)] border-b border-[var(--border-subtle)]">
            {filteredEntries.length === 0 ? (
              <tr>
                <td
                  colSpan={2}
                  className="py-10 text-center text-sm text-[var(--text-secondary)]"
                >
                  {activeFilter === "all"
                    ? "No pages yet"
                    : `Belum ada folder pada kategori ${categoryById.get(activeFilter)?.title ?? ""}`}
                </td>
              </tr>
            ) : (
              filteredEntries.map(({ folder, categoryId }, idx) => (
                <tr
                  key={folder.id}
                  className="group transition-colors hover:bg-[var(--bg-hover)]"
                >
                  <td className="py-2 pl-2 pr-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectPage(folder.id)}
                        className="flex min-h-[36px] min-w-0 flex-1 items-center gap-2.5 text-left text-sm text-[var(--text-primary)]"
                      >
                        <PageIcon
                          icon={folder.icon}
                          className="h-4 w-4 shrink-0 text-[var(--accent)]"
                        />
                        <span className="truncate font-medium underline decoration-[var(--border-subtle)] underline-offset-4 group-hover:decoration-[var(--accent)]">
                          {folder.title}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onSidePeek(folder)}
                        aria-label={`Buka pratinjau samping ${folder.title}`}
                        className="hidden h-7 shrink-0 items-center gap-1 rounded-[5px] border border-[var(--border-control)] bg-[var(--bg-canvas)] px-2 text-[11px] font-medium tracking-wide text-[var(--text-secondary)] opacity-0 transition-opacity hover:border-[var(--accent)] hover:text-[var(--text-primary)] group-hover:opacity-100 focus-visible:opacity-100 md:inline-flex"
                      >
                        <PanelRight className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                        <span>OPEN</span>
                      </button>
                    </div>
                  </td>

                  <td className="border-l border-[var(--border-subtle)] py-2 pl-3 pr-1.5 text-[11px] text-[var(--text-secondary)] sm:text-xs">
                    <div className="flex items-center justify-between gap-1">
                      <time dateTime={folder.updated_at} className="truncate">
                        {formatEditedTime(folder.updated_at)}
                      </time>

                      {role === "admin" && (
                        <FolderActionMenu
                          folder={folder}
                          sectionId={categoryId}
                          categories={effectiveCategories}
                          canMoveUp={idx > 0}
                          canMoveDown={idx < filteredEntries.length - 1}
                          onChangeCategory={(targetId) =>
                            onMoveFolderToSection(
                              folder,
                              targetId,
                              effectiveCategories
                            )
                          }
                          onMoveUp={() =>
                            onReorderFolder(orderedFilteredFolders, idx, "up")
                          }
                          onMoveDown={() =>
                            onReorderFolder(orderedFilteredFolders, idx, "down")
                          }
                          onOpenIconPicker={() => onOpenIconPicker(folder)}
                          onTogglePublish={() => onTogglePublish(folder)}
                          onMoveToTrash={() => onMoveToTrash(folder)}
                        />
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      )}
    </section>
  );
}
