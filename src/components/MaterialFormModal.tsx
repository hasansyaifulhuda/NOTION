"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Loader2, Search, Upload, X } from "lucide-react";
import { useDialogFocus } from "@/hooks/useDialogFocus";
import { sanitizeImageUrl } from "@/lib/sanitize";
import { isGDriveConfigured, uploadMediaViaOAuth } from "@/lib/storage/gdrive";
import type { FolderContentSection } from "@/types/workspace";
import { IconColorPicker } from "@/components/IconColorPicker";
import {
  EMOJI_CHOICES,
  formatLucideIconSpec,
  PageIcon,
  parseLucideIconSpec,
  WORKSPACE_ICONS,
} from "@/components/PageIcon";

interface MaterialFormModalProps {
  open: boolean;
  mode: "create" | "edit";
  kind?: "file" | "folder";
  initialTitle?: string;
  initialIcon?: string | null;
  sections?: FolderContentSection[];
  initialSectionId?: string;
  onSubmit: (title: string, icon: string | null, sectionId?: string) => void;
  onClose: () => void;
}

type PickerTab = "lucide" | "emoji" | "upload";

async function fileToCompactIconDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Gagal membaca file ikon."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("File bukan gambar yang valid."));
      img.onload = () => {
        const size = 96;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Canvas tidak tersedia."));
          return;
        }
        const scale = Math.min(size / img.width, size / img.height);
        const w = img.width * scale;
        const h = img.height * scale;
        ctx.clearRect(0, 0, size, size);
        ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
        const dataUrl = canvas.toDataURL("image/png");
        resolve(`url:${dataUrl}`);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function MaterialFormModal({
  open,
  mode,
  kind = "file",
  initialTitle = "",
  initialIcon,
  sections = [],
  initialSectionId = "",
  onSubmit,
  onClose,
}: MaterialFormModalProps) {
  const defaultIconName = kind === "folder" ? "Folder" : "FileText";
  const resolvedInitialIcon = initialIcon ?? `lucide:${defaultIconName}`;
  const [title, setTitle] = useState(initialTitle);
  const [selectedIcon, setSelectedIcon] = useState<string | null>(resolvedInitialIcon);
  const [selectedSectionId, setSelectedSectionId] = useState(initialSectionId);
  const [lucideColor, setLucideColor] = useState<string | null>(
    () => parseLucideIconSpec(resolvedInitialIcon)?.color ?? null
  );
  const [tab, setTab] = useState<PickerTab>("lucide");
  const [iconQuery, setIconQuery] = useState("");
  const [customUrl, setCustomUrl] = useState("");
  const [uploadingIcon, setUploadingIcon] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const dialogRef = useRef<HTMLFormElement>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useDialogFocus({
    open,
    containerRef: dialogRef,
    initialFocusRef: titleInputRef,
    onClose,
    closeOnEscape: !uploadingIcon,
  });

  useEffect(() => {
    if (!open) return;
    const nextIcon = initialIcon ?? `lucide:${kind === "folder" ? "Folder" : "FileText"}`;
    const parsed = parseLucideIconSpec(nextIcon);
    setTitle(initialTitle);
    setSelectedIcon(nextIcon);
    setSelectedSectionId(initialSectionId);
    setLucideColor(parsed?.color ?? null);
    setIconQuery("");
    setCustomUrl("");
    setUploadError(null);
    if (nextIcon.startsWith("emoji:")) {
      setTab("emoji");
    } else if (nextIcon.startsWith("url:")) {
      setTab("upload");
    } else {
      setTab("lucide");
    }
    if (mode === "edit") {
      window.requestAnimationFrame(() => {
        titleInputRef.current?.select();
      });
    }
  }, [open, mode, kind, initialTitle, initialIcon, initialSectionId]);

  const filteredIcons = useMemo(() => {
    const q = iconQuery.trim().toLowerCase();
    if (!q) return WORKSPACE_ICONS;
    return WORKSPACE_ICONS.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.label.toLowerCase().includes(q)
    );
  }, [iconQuery]);

  if (!open) return null;

  async function handleUploadIconFile(file: File) {
    if (!file.type.startsWith("image/")) {
      setUploadError("Pilih file gambar (PNG, JPG, WebP, atau SVG).");
      return;
    }
    setUploadingIcon(true);
    setUploadError(null);
    try {
      if (isGDriveConfigured()) {
        const uploaded = await uploadMediaViaOAuth(file, undefined, `icon-${file.name}`);
        setSelectedIcon(`url:https://lh3.googleusercontent.com/d/${uploaded.id}=w256`);
      } else {
        const compact = await fileToCompactIconDataUrl(file);
        setSelectedIcon(compact);
      }
    } catch {
      try {
        const compact = await fileToCompactIconDataUrl(file);
        setSelectedIcon(compact);
      } catch (fallbackErr) {
        setUploadError(
          fallbackErr instanceof Error
            ? fallbackErr.message
            : "Gagal mengunggah ikon kustom."
        );
      }
    } finally {
      setUploadingIcon(false);
    }
  }

  function handleApplyCustomUrl() {
    const safe = sanitizeImageUrl(customUrl);
    if (!safe) {
      setUploadError("Masukkan URL gambar HTTPS yang valid.");
      return;
    }
    setUploadError(null);
    setSelectedIcon(`url:${safe}`);
    setCustomUrl("");
  }

  function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed || uploadingIcon) return;
    onSubmit(trimmed, selectedIcon, selectedSectionId || undefined);
    onClose();
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="material-form-title"
      onClick={() => !uploadingIcon && onClose()}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
    >
      <form
        ref={dialogRef}
        tabIndex={-1}
        onSubmit={handleFormSubmit}
        onClick={(e) => e.stopPropagation()}
        className="pb-safe flex max-h-[90dvh] w-full max-w-full flex-col overflow-hidden rounded-t-2xl border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)] shadow-xl sm:max-w-md sm:rounded-[12px] sm:border"
      >
        <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-5 py-3.5">
          <h2
            id="material-form-title"
            className="font-editorial text-lg font-medium text-[var(--text-primary)]"
          >
            {mode === "create"
              ? kind === "folder"
                ? "New Folder"
                : "New File"
              : "Ubah Nama & Ikon"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={uploadingIcon}
            aria-label={kind === "folder" ? "Tutup dialog folder" : "Tutup dialog file"}
            className="flex h-8 w-8 items-center justify-center rounded-[6px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto px-5 py-4">
          {/* Live icon preview + title input */}
          <div>
            <label
              htmlFor="shanz-material-title-input"
              className="block text-xs font-medium text-[var(--text-secondary)]"
            >
              {kind === "folder" ? "Nama Sub-Folder" : "Nama File"}
            </label>
            <div className="mt-1.5 flex items-center gap-2.5">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--accent)]">
                <PageIcon
                  icon={selectedIcon}
                  fallback={kind}
                  className="h-5 w-5"
                />
              </span>
              <input
                ref={titleInputRef}
                id="shanz-material-title-input"
                name="material-title"
                type="text"
                autoComplete="off"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                  kind === "folder"
                    ? "Masukkan nama sub-folder..."
                    : "Masukkan nama file..."
                }
                className="min-h-[40px] min-w-0 flex-1 rounded-[8px] border border-[var(--border-control)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/65 focus:border-[var(--accent)] focus:bg-[var(--bg-canvas)] focus:outline-none"
              />
            </div>
          </div>

          {sections.length > 0 && (
            <div>
              <label
                htmlFor="shanz-material-section-select"
                className="block text-xs font-medium text-[var(--text-secondary)]"
              >
                Kelompok / Judul Bagian
              </label>
              <select
                id="shanz-material-section-select"
                name="material-section-id"
                value={selectedSectionId}
                onChange={(e) => setSelectedSectionId(e.target.value)}
                className="mt-1.5 min-h-[38px] w-full rounded-[8px] border border-[var(--border-control)] bg-[var(--bg-surface)] px-3 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:bg-[var(--bg-canvas)] focus:outline-none"
              >
                <option value="">Tanpa Kelompok</option>
                {sections.map((sec) => (
                  <option key={sec.id} value={sec.id}>
                    {sec.title}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Icon Picker Tabs */}
          <div>
            <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2">
              <div className="flex items-center gap-1">
                {(
                  [
                    { id: "lucide", label: "Ikon Lucide" },
                    { id: "emoji", label: "Emoji" },
                    { id: "upload", label: "Upload Kustom" },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTab(t.id)}
                    className={`min-h-[32px] rounded-[6px] px-2.5 text-xs font-medium transition-colors ${
                      tab === t.id
                        ? "bg-[var(--accent)] text-[var(--accent-contrast)]"
                        : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            {tab === "lucide" && (
              <div className="mt-2.5 space-y-2.5">
                <IconColorPicker
                  color={lucideColor}
                  onChange={(nextColor) => {
                    setLucideColor(nextColor);
                    const currentName =
                      parseLucideIconSpec(selectedIcon)?.name ?? defaultIconName;
                    setSelectedIcon(formatLucideIconSpec(currentName, nextColor));
                  }}
                  previewNode={
                    <PageIcon
                      icon={formatLucideIconSpec(
                        parseLucideIconSpec(selectedIcon)?.name ?? defaultIconName,
                        lucideColor
                      )}
                      fallback={kind}
                      className="h-4 w-4"
                    />
                  }
                />

                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-secondary)]"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <input
                    id="shanz-material-icon-search"
                    name="material-icon-search"
                    type="text"
                    autoComplete="off"
                    value={iconQuery}
                    onChange={(e) => setIconQuery(e.target.value)}
                    placeholder="Cari ikon (Terminal, Network, Router, Server)..."
                    aria-label="Cari ikon Lucide"
                    className="min-h-[36px] w-full rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] pl-8 pr-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/65 focus:border-[var(--accent)] focus:bg-[var(--bg-canvas)] focus:outline-none"
                  />
                </div>

                {filteredIcons.length === 0 ? (
                  <p className="py-5 text-center text-xs text-[var(--text-secondary)]">
                    Tidak ada ikon yang cocok.
                  </p>
                ) : (
                  <div className="grid max-h-44 grid-cols-6 gap-1 overflow-y-auto p-0.5">
                    {filteredIcons.map(({ name, label, Icon }) => {
                      const active = parseLucideIconSpec(selectedIcon)?.name === name;
                      return (
                        <button
                          key={name}
                          type="button"
                          title={`${label} (${name})`}
                          aria-label={`Pilih ikon ${label}`}
                          onClick={() =>
                            setSelectedIcon(formatLucideIconSpec(name, lucideColor))
                          }
                          className={`flex h-9 items-center justify-center rounded-[6px] border transition-colors ${
                            active
                              ? "border-[var(--accent)] bg-[var(--bg-active)]"
                              : "border-transparent text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                          }`}
                        >
                          <Icon
                            className="h-4 w-4"
                            style={lucideColor ? { color: lucideColor } : undefined}
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {tab === "emoji" && (
              <div className="mt-2.5 grid max-h-48 grid-cols-6 gap-1 overflow-y-auto p-0.5">
                {EMOJI_CHOICES.map((emoji) => {
                  const val = `emoji:${emoji}`;
                  const active = selectedIcon === val;
                  return (
                    <button
                      key={emoji}
                      type="button"
                      aria-label={`Pilih emoji ${emoji}`}
                      onClick={() => setSelectedIcon(val)}
                      className={`flex h-9 items-center justify-center rounded-[6px] border text-base transition-colors ${
                        active
                          ? "border-[var(--accent)] bg-[var(--bg-active)]"
                          : "border-transparent hover:bg-[var(--bg-hover)]"
                      }`}
                    >
                      {emoji}
                    </button>
                  );
                })}
              </div>
            )}

            {tab === "upload" && (
              <div className="mt-3 space-y-2.5">
                <input
                  ref={fileInputRef}
                  id="shanz-material-icon-file"
                  name="material-icon-file"
                  type="file"
                  accept="image/*"
                  aria-label="Pilih gambar ikon kustom"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (file) void handleUploadIconFile(file);
                  }}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploadingIcon}
                  onClick={() => fileInputRef.current?.click()}
                  className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-[8px] border border-dashed border-[var(--border-control)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent)] hover:bg-[var(--bg-hover)] disabled:opacity-60"
                >
                  {uploadingIcon ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
                      <span>Mengunggah ikon...</span>
                    </>
                  ) : (
                    <>
                      <Upload className="h-4 w-4 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
                      <span>Pilih Gambar Ikon Kustom</span>
                    </>
                  )}
                </button>

                <div className="flex items-center gap-1.5">
                  <input
                    id="shanz-material-icon-url"
                    name="material-icon-url"
                    type="url"
                    autoComplete="off"
                    value={customUrl}
                    onChange={(e) => setCustomUrl(e.target.value)}
                    placeholder="Atau tempel URL gambar ikon HTTPS..."
                    aria-label="URL ikon kustom HTTPS"
                    className="min-h-[34px] flex-1 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:bg-[var(--bg-canvas)] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleApplyCustomUrl}
                    className="min-h-[34px] rounded-[6px] border border-[var(--border-control)] bg-[var(--bg-canvas)] px-2.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                  >
                    Pakai URL
                  </button>
                </div>

                {uploadError && (
                  <p className="text-[11px] text-[var(--danger)]">{uploadError}</p>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/55 px-5 py-3">
          <button
            type="button"
            disabled={uploadingIcon}
            onClick={onClose}
            className="min-h-[36px] rounded-[6px] px-3.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={!title.trim() || uploadingIcon}
            className="min-h-[36px] rounded-[6px] bg-[var(--accent)] px-4 text-xs font-medium text-[var(--accent-contrast)] transition-colors hover:bg-[var(--accent-hover)] disabled:opacity-45"
          >
            {mode === "create"
              ? kind === "folder"
                ? "Buat Folder"
                : "Buat File"
              : "Simpan Perubahan"}
          </button>
        </div>
      </form>
    </div>
  );
}
