"use client";

import { memo, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  Clock,
  CloudUpload,
  Folder,
  Globe,
  Lock,
  MoreHorizontal,
  PanelRight,
  Plus,
  Smile,
  Trash2,
  X,
} from "lucide-react";
import type { AccessRole, PageMark, WorkspacePage } from "@/types/workspace";
import { PageIcon } from "@/components/PageIcon";

export type HomeTab = "public" | "private";

interface HomeDirectoryViewProps {
  role: AccessRole;
  activeTab: HomeTab;
  loading: boolean;
  folders: WorkspacePage[];
  pageMarks: Record<string, PageMark>;
  onChangeTab: (tab: HomeTab) => void;
  onSelectPage: (pageId: string) => void;
  onSidePeek: (folder: WorkspacePage) => void;
  onCreateFolder: (title: string, isPublished: boolean) => void;
  onReorderFolder: (
    orderedGroup: WorkspacePage[],
    index: number,
    direction: "up" | "down"
  ) => void;
  onOpenIconPicker: (folder: WorkspacePage) => void;
  onTogglePublish: (folder: WorkspacePage) => void;
  onMoveToTrash: (folder: WorkspacePage) => void;
  onOpenBackup?: () => void;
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
  canMoveUp,
  canMoveDown,
  onMoveUp,
  onMoveDown,
  onOpenIconPicker,
  onTogglePublish,
  onMoveToTrash,
}: {
  folder: WorkspacePage;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onOpenIconPicker: () => void;
  onTogglePublish: () => void;
  onMoveToTrash: () => void;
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
        aria-label={`Opsi folder ${folder.title}`}
        title="Opsi folder"
        className="flex h-9 w-9 items-center justify-center rounded-[6px] text-[var(--text-secondary)] hover:bg-[var(--bg-active)] hover:text-[var(--text-primary)] sm:h-7 sm:w-7 sm:rounded-[5px]"
      >
        <MoreHorizontal className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
      </button>

      {open && (
        <div
          role="menu"
          aria-label={`Menu aksi ${folder.title}`}
          onClick={(e) => e.stopPropagation()}
          className="absolute right-0 top-10 z-40 w-52 max-w-[calc(100vw-2rem)] rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-1.5 shadow-xl sm:top-8"
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onOpenIconPicker();
            }}
            className="flex min-h-[40px] w-full items-center gap-2 rounded-[6px] px-2.5 text-left text-xs text-[var(--text-primary)] hover:bg-[var(--bg-hover)] sm:min-h-[34px]"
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
            className="flex min-h-[40px] w-full items-center gap-2 rounded-[6px] px-2.5 text-left text-xs text-[var(--text-primary)] hover:bg-[var(--bg-hover)] sm:min-h-[34px]"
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
              onMoveToTrash();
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

const FolderRow = memo(function FolderRow({
  folder,
  role,
  index,
  orderedGroup,
  onSelectPage,
  onSidePeek,
  onReorderFolder,
  onOpenIconPicker,
  onTogglePublish,
  onMoveToTrash,
}: {
  folder: WorkspacePage;
  role: AccessRole;
  index: number;
  orderedGroup: WorkspacePage[];
  onSelectPage: (pageId: string) => void;
  onSidePeek: (folder: WorkspacePage) => void;
  onReorderFolder: (
    orderedGroup: WorkspacePage[],
    index: number,
    direction: "up" | "down"
  ) => void;
  onOpenIconPicker: (folder: WorkspacePage) => void;
  onTogglePublish: (folder: WorkspacePage) => void;
  onMoveToTrash: (folder: WorkspacePage) => void;
  onOpenBackup?: () => void;
}) {
  return (
    <li className="group relative [&:has([aria-expanded='true'])]:z-30">
      <div className="flex min-h-[48px] items-center justify-between gap-2.5 rounded-xl border border-black/10 bg-black/[0.015] px-3.5 py-2 transition-colors duration-200 hover:border-black/20 hover:bg-black/[0.04] hover:shadow-[0_2px_12px_rgba(0,0,0,0.04)] active:bg-black/[0.06] dark:border-white/10 dark:bg-white/[0.02] dark:hover:border-white/25 dark:hover:bg-white/[0.06] dark:hover:shadow-[0_0_15px_rgba(255,255,255,0.04)] dark:active:bg-white/[0.08]">
        <div className="flex min-w-0 flex-1 items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => onSelectPage(folder.id)}
            className="flex min-h-[32px] min-w-0 flex-1 items-center gap-2.5 text-left text-sm text-[var(--text-primary)]"
          >
            <PageIcon
              icon={folder.icon}
              fallback="folder"
              className="h-4 w-4 shrink-0 text-[var(--accent)]"
            />
            <span className="line-clamp-2 min-w-0 break-words font-medium leading-snug">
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

        <div className="flex w-[124px] shrink-0 items-center justify-between gap-1.5 border-l border-black/10 pl-2.5 text-[11px] text-[var(--text-secondary)] dark:border-white/10 sm:w-[185px] sm:pl-3 sm:text-xs md:w-[220px]">
          <time dateTime={folder.updated_at} className="truncate">
            {formatEditedTime(folder.updated_at)}
          </time>

          {role === "admin" && (
            <div className="flex shrink-0 items-center">
              <FolderActionMenu
                folder={folder}
                canMoveUp={index > 0}
                canMoveDown={index < orderedGroup.length - 1}
                onMoveUp={() => onReorderFolder(orderedGroup, index, "up")}
                onMoveDown={() => onReorderFolder(orderedGroup, index, "down")}
                onOpenIconPicker={() => onOpenIconPicker(folder)}
                onTogglePublish={() => onTogglePublish(folder)}
                onMoveToTrash={() => onMoveToTrash(folder)}
              />
            </div>
          )}
        </div>
      </div>
    </li>
  );
});

export const HomeDirectoryView = memo(function HomeDirectoryView({
  role,
  activeTab,
  loading,
  folders,
  pageMarks,
  onChangeTab,
  onSelectPage,
  onSidePeek,
  onCreateFolder,
  onReorderFolder,
  onOpenIconPicker,
  onTogglePublish,
  onMoveToTrash,
  onOpenBackup,
}: HomeDirectoryViewProps) {
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const folderInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (creatingFolder) folderInputRef.current?.focus();
  }, [creatingFolder]);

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

  function handleSubmitNewFolder(event?: React.FormEvent) {
    event?.preventDefault();
    const trimmed = newFolderName.trim();
    if (!trimmed) {
      setCreatingFolder(false);
      setNewFolderName("");
      return;
    }
    onCreateFolder(trimmed, activeTab === "public");
    setNewFolderName("");
    setCreatingFolder(false);
  }

  return (
    <section
      aria-label="Beranda materi pembelajaran"
      className="mx-auto w-full pt-3 sm:pt-5 lg:pt-6"
    >
      {role === "admin" && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2.5">
          <div
            role="tablist"
            aria-label="Visibilitas folder"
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

          <div className="flex items-center gap-1.5">
            {onOpenBackup && (
              <button
                type="button"
                onClick={onOpenBackup}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
              >
                <CloudUpload className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
                <span>Backup Drive</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setCreatingFolder(true)}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
            >
              <Plus className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
              <span>New Folder</span>
            </button>
          </div>
        </div>
      )}

      {creatingFolder && (
        <form
          onSubmit={handleSubmitNewFolder}
          className="mb-3 flex flex-wrap items-center gap-2 rounded-[8px] border border-[var(--accent)] bg-[var(--bg-surface)] px-3 py-2.5"
        >
          <Folder className="h-4 w-4 shrink-0 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
          <input
            ref={folderInputRef}
            id="home-new-folder-name"
            name="home-new-folder-name"
            type="text"
            autoComplete="off"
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
            className="min-h-[34px] min-w-0 flex-1 bg-transparent text-sm font-medium text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:outline-none"
          />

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

      {loading && folders.length === 0 ? (
        <div className="space-y-2.5 py-4" aria-live="polite">
          <div className="shanz-skeleton h-11 rounded-[8px]" />
          <div className="shanz-skeleton h-11 rounded-[8px]" />
          <div className="shanz-skeleton h-11 rounded-[8px]" />
        </div>
      ) : (
        <div>
          <div className="mb-2 flex items-center justify-between gap-2.5 border-b border-[var(--border-subtle)]/70 px-3.5 py-2 text-xs font-normal text-[var(--text-secondary)]">
            <span className="inline-flex min-w-0 flex-1 items-center gap-1.5">
              <span className="font-mono text-[11px] opacity-80">Aa</span>
              <span>Name</span>
            </span>
            <span className="inline-flex w-[124px] shrink-0 items-center gap-1.5 border-l border-[var(--border-subtle)]/70 pl-2.5 sm:w-[185px] sm:pl-3 md:w-[220px]">
              <Clock className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span className="truncate">Terakhir diubah</span>
            </span>
          </div>

          {visibleFolders.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[var(--border-subtle)] py-10 text-center text-sm text-[var(--text-secondary)]">
              No pages yet
            </p>
          ) : (
            <ul className="space-y-2">
              {visibleFolders.map((folder, idx) => (
                <FolderRow
                  key={folder.id}
                  folder={folder}
                  role={role}
                  index={idx}
                  orderedGroup={visibleFolders}
                  onSelectPage={onSelectPage}
                  onSidePeek={onSidePeek}
                  onReorderFolder={onReorderFolder}
                  onOpenIconPicker={onOpenIconPicker}
                  onTogglePublish={onTogglePublish}
                  onMoveToTrash={onMoveToTrash}
                />
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
});
