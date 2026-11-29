"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  Folder,
  FolderPlus,
  RefreshCw,
  Search,
  UploadCloud,
  X,
} from "lucide-react";
import { useDialogFocus } from "@/hooks/useDialogFocus";
import {
  createDriveSubfolder,
  formatFileSize,
  listDriveSubfolders,
  type DriveFolder,
} from "@/lib/storage/gdrive";

function splitFileName(fileName: string): { stem: string; ext: string } {
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".tar.gz")) {
    return {
      stem: fileName.slice(0, -".tar.gz".length),
      ext: fileName.slice(-".tar.gz".length),
    };
  }
  const lastDot = fileName.lastIndexOf(".");
  if (lastDot <= 0) return { stem: fileName, ext: "" };
  return {
    stem: fileName.slice(0, lastDot),
    ext: fileName.slice(lastDot),
  };
}

interface DriveFolderPickerModalProps {
  open: boolean;
  files: File[];
  uploading: boolean;
  uploadProgress: string | null;
  errorText: string | null;
  onConfirmUpload: (
    folderId: string | undefined,
    renamedFileNames: string[]
  ) => Promise<void>;
  onClose: () => void;
}

export function DriveFolderPickerModal({
  open,
  files,
  uploading,
  uploadProgress,
  errorText,
  onConfirmUpload,
  onClose,
}: DriveFolderPickerModalProps) {
  const [folders, setFolders] = useState<DriveFolder[]>([]);
  const [loadingFolders, setLoadingFolders] = useState(false);
  const [folderError, setFolderError] = useState<string | null>(null);
  const [driveConnected, setDriveConnected] = useState(false);
  const [selectedFolderId, setSelectedFolderId] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState("");
  const [fileStems, setFileStems] = useState<string[]>([]);

  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [creatingFolder, setCreatingFolder] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);

  useDialogFocus({
    open,
    containerRef: dialogRef,
    onClose,
    closeOnEscape: !uploading,
  });

  const fileParts = useMemo(
    () => files.map((file) => splitFileName(file.name)),
    [files]
  );

  const loadFolders = useCallback(async () => {
    setLoadingFolders(true);
    setFolderError(null);
    try {
      const list = await listDriveSubfolders();
      setFolders(list);
      setDriveConnected(true);
    } catch (error) {
      setFolderError(
        error instanceof Error ? error.message : "Gagal memuat daftar folder."
      );
    } finally {
      setLoadingFolders(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    setSearchQuery("");
    setNewFolderOpen(false);
    setNewFolderName("");
    setFolderError(null);
    setFileStems(files.map((file) => splitFileName(file.name).stem));
    void loadFolders();
  }, [open, files, loadFolders]);

  const filteredFolders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return folders;
    return folders.filter((f) => f.name.toLowerCase().includes(q));
  }, [folders, searchQuery]);

  if (!open) return null;

  async function handleCreateFolder(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = newFolderName.trim();
    if (!trimmed) return;
    setCreatingFolder(true);
    setFolderError(null);
    try {
      const created = await createDriveSubfolder(trimmed);
      setFolders((prev) =>
        [...prev, created].sort((a, b) => a.name.localeCompare(b.name))
      );
      setSelectedFolderId(created.id);
      setNewFolderName("");
      setNewFolderOpen(false);
      setDriveConnected(true);
    } catch (error) {
      setFolderError(
        error instanceof Error ? error.message : "Gagal membuat folder baru."
      );
    } finally {
      setCreatingFolder(false);
    }
  }

  function handleConfirm() {
    const renamed = files.map((file, idx) => {
      const parts = fileParts[idx] ?? splitFileName(file.name);
      const editedStem = (fileStems[idx] ?? parts.stem).trim() || parts.stem;
      return `${editedStem}${parts.ext}`;
    });
    void onConfirmUpload(selectedFolderId || undefined, renamed);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 sm:items-center sm:p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget && !uploading) onClose();
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="drive-folder-picker-title"
        className="pb-safe max-h-[92dvh] w-full max-w-full overflow-y-auto rounded-t-2xl border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 shadow-lg sm:max-w-lg sm:rounded-[10px] sm:border sm:p-6"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2
                id="drive-folder-picker-title"
                className="font-editorial text-xl font-medium text-[var(--text-primary)]"
              >
                Pilih Folder Google Drive
              </h2>
              {driveConnected && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent)]/12 px-2 py-0.5 text-[11px] font-medium text-[var(--accent)]">
                  <Check className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                  <span>Terhubung</span>
                </span>
              )}
            </div>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              Atur nama file dan lokasi folder di Google Drive 5 TB sebelum diunggah.
            </p>
          </div>
          <button
            type="button"
            disabled={uploading}
            onClick={onClose}
            aria-label="Tutup pemilih folder Drive"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[6px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-50"
          >
            <X className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        <div className="mt-4 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
          <p className="text-xs font-medium text-[var(--text-secondary)]">
            File Siap Diunggah ({files.length})
          </p>
          <ul className="mt-2 max-h-36 space-y-2 overflow-y-auto">
            {files.map((file, idx) => {
              const parts = fileParts[idx] ?? splitFileName(file.name);
              return (
                <li
                  key={`${file.name}-${idx}`}
                  className="flex items-center gap-2 text-xs"
                >
                  <div className="flex min-w-0 flex-1 items-center rounded-[6px] border border-[var(--border-control)] bg-[var(--bg-canvas)] focus-within:ring-1 focus-within:ring-[var(--focus-ring)]">
                    <label htmlFor={`drive-rename-${idx}`} className="sr-only">
                      Nama file ke-{idx + 1}
                    </label>
                    <input
                      id={`drive-rename-${idx}`}
                      name={`drive-rename-${idx}`}
                      type="text"
                      autoComplete="off"
                      disabled={uploading}
                      value={fileStems[idx] ?? parts.stem}
                      onChange={(e) =>
                        setFileStems((prev) => {
                          const next = [...prev];
                          next[idx] = e.target.value;
                          return next;
                        })
                      }
                      className="min-h-[34px] min-w-0 flex-1 bg-transparent px-2.5 text-xs font-medium text-[var(--text-primary)] focus:outline-none"
                    />
                    {parts.ext && (
                      <span className="shrink-0 border-l border-[var(--border-subtle)] px-2 py-1 font-code text-[11px] text-[var(--text-secondary)]">
                        {parts.ext}
                      </span>
                    )}
                  </div>
                  <span className="shrink-0 text-[11px] text-[var(--text-secondary)]">
                    {formatFileSize(file.size)}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2 sm:flex-nowrap">
          <div className="relative min-w-[160px] flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-secondary)]"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <input
              id="drive-folder-search"
              name="drive-folder-search"
              type="text"
              autoComplete="off"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama folder..."
              aria-label="Cari nama folder"
              className="min-h-[40px] w-full rounded-[6px] border border-[var(--border-control)] bg-[var(--bg-canvas)] pl-8 pr-3 text-sm text-[var(--text-primary)]"
            />
          </div>
          <button
            type="button"
            disabled={loadingFolders || uploading}
            onClick={() => void loadFolders()}
            aria-label="Segarkan daftar folder"
            title="Segarkan daftar folder"
            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-[6px] border border-[var(--border-control)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-50"
          >
            <RefreshCw
              className={`h-4 w-4 ${loadingFolders ? "animate-spin" : ""}`}
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </button>
          <button
            type="button"
            disabled={uploading}
            onClick={() => setNewFolderOpen((prev) => !prev)}
            className="flex min-h-[40px] items-center gap-1.5 rounded-[6px] border border-[var(--border-control)] px-3 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-50"
          >
            <FolderPlus className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>Buat Folder Baru</span>
          </button>
        </div>

        {newFolderOpen && (
          <form
            onSubmit={(e) => void handleCreateFolder(e)}
            className="mt-2.5 flex items-center gap-2"
          >
            <input
              id="drive-new-folder-name"
              name="drive-new-folder-name"
              type="text"
              autoComplete="off"
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              placeholder="Nama folder baru (mis. Linux, Cisco)..."
              aria-label="Nama folder baru"
              className="min-h-[38px] flex-1 rounded-[6px] border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3 text-sm text-[var(--text-primary)]"
            />
            <button
              type="submit"
              disabled={creatingFolder || !newFolderName.trim()}
              className="min-h-[38px] rounded-[6px] bg-[var(--accent)] px-3 text-xs font-medium text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] disabled:opacity-50"
            >
              {creatingFolder ? "Membuat..." : "Buat"}
            </button>
          </form>
        )}

        <div className="mt-3 max-h-52 overflow-y-auto rounded-[8px] border border-[var(--border-subtle)] p-1.5">
          <button
            type="button"
            onClick={() => setSelectedFolderId("")}
            className={`flex min-h-[40px] w-full items-center justify-between gap-2 rounded-[6px] px-3 text-left text-sm transition-colors ${
              selectedFolderId === ""
                ? "bg-[var(--bg-active)] font-medium text-[var(--text-primary)]"
                : "text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            }`}
          >
            <span className="flex items-center gap-2">
              <Folder className="h-4 w-4 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
              <span>Folder Utama (Root)</span>
            </span>
            {selectedFolderId === "" && (
              <Check className="h-4 w-4 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
            )}
          </button>

          {loadingFolders && folders.length === 0 ? (
            <p className="px-3 py-3 text-xs text-[var(--text-secondary)]">
              Memuat sub-folder dari Google Drive...
            </p>
          ) : filteredFolders.length === 0 && searchQuery.trim() ? (
            <p className="px-3 py-3 text-xs text-[var(--text-secondary)]">
              Tidak ada folder yang cocok dengan &ldquo;{searchQuery}&rdquo;.
            </p>
          ) : (
            filteredFolders.map((folder) => {
              const selected = selectedFolderId === folder.id;
              return (
                <button
                  key={folder.id}
                  type="button"
                  onClick={() => setSelectedFolderId(folder.id)}
                  className={`mt-0.5 flex min-h-[40px] w-full items-center justify-between gap-2 rounded-[6px] px-3 text-left text-sm transition-colors ${
                    selected
                      ? "bg-[var(--bg-active)] font-medium text-[var(--text-primary)]"
                      : "text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                  }`}
                >
                  <span className="flex items-center gap-2 truncate">
                    <Folder className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" strokeWidth={1.75} aria-hidden="true" />
                    <span className="truncate">{folder.name}</span>
                  </span>
                  {selected && (
                    <Check className="h-4 w-4 shrink-0 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
                  )}
                </button>
              );
            })
          )}
        </div>

        {(folderError || errorText) && (
          <div
            role="alert"
            className="mt-3 flex items-start gap-2 rounded-[6px] border border-[var(--danger)] bg-[var(--danger-bg)] px-3 py-2 text-xs text-[var(--danger)]"
          >
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>{errorText ?? folderError}</span>
          </div>
        )}

        <div className="mt-5 flex flex-col-reverse items-stretch justify-end gap-2 sm:flex-row sm:items-center">
          <button
            type="button"
            disabled={uploading}
            onClick={onClose}
            className="min-h-[44px] rounded-[6px] border border-[var(--border-control)] px-4 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-50"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={uploading || files.length === 0}
            onClick={handleConfirm}
            className="flex min-h-[44px] items-center justify-center gap-2 rounded-[6px] bg-[var(--accent)] px-4 text-sm font-medium text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] disabled:opacity-60"
          >
            <UploadCloud className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            <span>
              {uploading
                ? uploadProgress ?? "Mengunggah..."
                : "Unggah ke Folder Terpilih"}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
