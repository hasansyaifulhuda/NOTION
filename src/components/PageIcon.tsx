"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState } from "react";
import { FileText, Folder, Search, X } from "lucide-react";
import { useDialogFocus } from "@/hooks/useDialogFocus";
import {
  CURATED_WORKSPACE_ICONS,
  getCanonicalLucideName,
  getTotalLucideIconCount,
  resolveLucideIconComponent,
  searchLucideCatalog,
} from "@/lib/lucideCatalog";
import { sanitizeImageUrl } from "@/lib/sanitize";

const IconColorPicker = dynamic(
  () =>
    import("@/components/IconColorPicker").then((mod) => mod.IconColorPicker),
  { ssr: false }
);

export const WORKSPACE_ICONS = CURATED_WORKSPACE_ICONS;

export const EMOJI_CHOICES = [
  "💻", "🌐", "🐧", "📁", "📝", "⚙️", "📄", "📚",
  "📖", "🗂️", "📌", "🔖", "💡", "🧠", "🛠️", "🗄️",
  "🔒", "🛡️", "✅", "📋", "🗓️", "🧭", "🎯", "🚀",
];

const SAFE_DATA_IMAGE_REGEX = /^data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/;
const SAFE_HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;
const SEARCH_PAGE_STEP = 120;

export function parseLucideIconSpec(
  icon: string | null
): { name: string; color: string | null } | null {
  if (!icon) return null;
  if (icon.startsWith("lucide:")) {
    const body = icon.slice("lucide:".length);
    const [rawName, rawColor] = body.split("|");
    const trimmedName = (rawName ?? "").trim();
    if (!trimmedName) return null;
    const canonical = getCanonicalLucideName(trimmedName) ?? trimmedName;
    const trimmedColor = rawColor?.trim() ?? "";
    const color = SAFE_HEX_COLOR_REGEX.test(trimmedColor)
      ? trimmedColor.toLowerCase()
      : null;
    return { name: canonical, color };
  }
  const canonicalBare = getCanonicalLucideName(icon);
  if (canonicalBare) {
    return { name: canonicalBare, color: null };
  }
  return null;
}

export function formatLucideIconSpec(name: string, color: string | null): string {
  const canonical = getCanonicalLucideName(name) ?? name;
  if (color && SAFE_HEX_COLOR_REGEX.test(color.trim())) {
    return `lucide:${canonical}|${color.trim().toLowerCase()}`;
  }
  return `lucide:${canonical}`;
}

export function resolveSafeCustomIconSrc(icon: string | null): string | null {
  if (!icon) return null;
  const raw = icon.startsWith("url:") ? icon.slice("url:".length).trim() : icon.trim();
  if (SAFE_DATA_IMAGE_REGEX.test(raw) && raw.length <= 32768) {
    return raw;
  }
  return sanitizeImageUrl(raw);
}

interface PageIconProps {
  icon: string | null;
  fallback?: "file" | "folder";
  className?: string;
}

export function PageIcon({
  icon,
  fallback = "file",
  className = "h-4 w-4 shrink-0",
}: PageIconProps) {
  const FallbackIcon = fallback === "folder" ? Folder : FileText;

  if (icon && (icon.startsWith("url:") || icon.startsWith("https://") || icon.startsWith("data:image/"))) {
    const safeSrc = resolveSafeCustomIconSrc(icon);
    if (safeSrc) {
      return (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={safeSrc}
          alt=""
          aria-hidden="true"
          className={`${className} rounded-[4px] object-contain`}
        />
      );
    }
  }

  if (icon && icon.startsWith("emoji:")) {
    const emoji = icon.slice("emoji:".length);
    const large = /\bh-(?:5|6|7|8)\b/.test(className);
    return (
      <span
        aria-hidden="true"
        className={`inline-flex shrink-0 items-center justify-center leading-none ${
          large ? "h-6 w-6 text-xl" : "h-4 w-4 text-sm"
        }`}
      >
        {emoji}
      </span>
    );
  }

  const lucideSpec = parseLucideIconSpec(icon);
  if (lucideSpec) {
    const IconComponent = resolveLucideIconComponent(lucideSpec.name) ?? FallbackIcon;
    return (
      <IconComponent
        className={className}
        style={lucideSpec.color ? { color: lucideSpec.color } : undefined}
        strokeWidth={1.75}
        aria-hidden="true"
      />
    );
  }

  return <FallbackIcon className={className} strokeWidth={1.75} aria-hidden="true" />;
}

interface LucideIconGridProps {
  query: string;
  onQueryChange: (next: string) => void;
  selectedName: string | null;
  color: string | null;
  onSelectName: (name: string) => void;
  inputRef?: React.RefObject<HTMLInputElement | null>;
  inputId: string;
  inputName: string;
}

export function LucideIconGrid({
  query,
  onQueryChange,
  selectedName,
  color,
  onSelectName,
  inputRef,
  inputId,
  inputName,
}: LucideIconGridProps) {
  const [visibleLimit, setVisibleLimit] = useState(SEARCH_PAGE_STEP);

  useEffect(() => {
    setVisibleLimit(SEARCH_PAGE_STEP);
  }, [query]);

  const trimmed = query.trim();
  const matchedIcons = useMemo(() => searchLucideCatalog(query), [query]);
  const totalCatalogCount = useMemo(() => getTotalLucideIconCount(), []);
  const visibleIcons = useMemo(
    () => matchedIcons.slice(0, visibleLimit),
    [matchedIcons, visibleLimit]
  );
  const remainingCount = matchedIcons.length - visibleIcons.length;

  return (
    <div className="space-y-2.5">
      <label htmlFor={inputId} className="sr-only">
        Cari nama ikon Lucide
      </label>
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]"
          strokeWidth={1.75}
          aria-hidden="true"
        />
        <input
          ref={inputRef}
          id={inputId}
          name={inputName}
          type="text"
          autoComplete="off"
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder="Cari 1.500+ ikon (mis. school, sekolah, building, router)..."
          className="min-h-[40px] w-full rounded-[6px] border border-[var(--border-control)] bg-[var(--bg-canvas)] py-2 pl-9 pr-9 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/70 focus:border-[var(--accent)] focus:outline-none sm:min-h-[36px] sm:text-xs"
        />
        {trimmed.length > 0 && (
          <button
            type="button"
            onClick={() => {
              onQueryChange("");
              inputRef?.current?.focus();
            }}
            aria-label="Hapus pencarian ikon"
            className="absolute right-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-[5px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <X className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          </button>
        )}
      </div>

      <div className="flex items-center justify-between px-0.5 text-[11px] text-[var(--text-secondary)]">
        {trimmed ? (
          <span>
            Menampilkan {visibleIcons.length} dari {matchedIcons.length} ikon cocok
          </span>
        ) : (
          <span>
            {visibleIcons.length} ikon pilihan · ketik untuk cari {totalCatalogCount.toLocaleString("id-ID")} ikon
          </span>
        )}
      </div>

      {visibleIcons.length === 0 ? (
        <p className="py-6 text-center text-xs text-[var(--text-secondary)] sm:text-sm">
          Tidak ada ikon yang cocok dengan &ldquo;{query}&rdquo;.
        </p>
      ) : (
        <div className="max-h-56 overflow-y-auto p-0.5">
          <div className="grid grid-cols-6 gap-1.5">
            {visibleIcons.map(({ name, label, Icon }) => {
              const active = selectedName === name;
              return (
                <button
                  key={name}
                  type="button"
                  title={`${label} (${name})`}
                  aria-label={`Pilih ikon ${label}`}
                  onClick={() => onSelectName(name)}
                  className={`flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[6px] border transition-colors ${
                    active
                      ? "border-[var(--accent)] bg-[var(--bg-active)]"
                      : "border-transparent text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                  }`}
                >
                  <Icon
                    className="h-4 w-4 shrink-0"
                    style={color ? { color } : undefined}
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                </button>
              );
            })}
          </div>

          {remainingCount > 0 && (
            <div className="mt-2.5 flex justify-center">
              <button
                type="button"
                onClick={() => setVisibleLimit((prev) => prev + SEARCH_PAGE_STEP)}
                className="min-h-[40px] w-full rounded-[6px] border border-[var(--border-control)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
              >
                Tampilkan lebih banyak ({remainingCount} tersisa)
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

interface IconPickerModalProps {
  open: boolean;
  currentIcon: string | null;
  onSelect: (icon: string | null) => void;
  onClose: () => void;
}

export function IconPickerModal({
  open,
  currentIcon,
  onSelect,
  onClose,
}: IconPickerModalProps) {
  const initialSpec = parseLucideIconSpec(currentIcon);
  const [tab, setTab] = useState<"lucide" | "emoji">("lucide");
  const [query, setQuery] = useState("");
  const [draftName, setDraftName] = useState<string>(initialSpec?.name ?? "Folder");
  const [draftColor, setDraftColor] = useState<string | null>(initialSpec?.color ?? null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  useDialogFocus({
    open,
    containerRef: dialogRef,
    initialFocusRef: searchRef,
    onClose,
  });

  useEffect(() => {
    if (!open) return;
    const spec = parseLucideIconSpec(currentIcon);
    setDraftName(spec?.name ?? "Folder");
    setDraftColor(spec?.color ?? null);
    setQuery("");
    if (currentIcon?.startsWith("emoji:")) {
      setTab("emoji");
    } else {
      setTab("lucide");
    }
  }, [open, currentIcon]);

  if (!open) return null;

  const previewValue = formatLucideIconSpec(draftName, draftColor);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="icon-picker-title"
        className="pb-safe max-h-[88dvh] w-full max-w-full overflow-y-auto rounded-t-2xl border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-5 shadow-lg sm:max-w-md sm:rounded-[10px] sm:border"
      >
        <div className="flex items-center justify-between gap-2">
          <h2
            id="icon-picker-title"
            className="font-editorial text-lg font-medium text-[var(--text-primary)]"
          >
            Pilih Ikon Halaman
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pemilih ikon"
            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-[6px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        <div className="mt-3 flex items-center gap-2 border-b border-[var(--border-subtle)] pb-3">
          <button
            type="button"
            onClick={() => setTab("lucide")}
            className={`min-h-[38px] rounded-[6px] px-3 text-xs font-medium transition-colors sm:text-sm ${
              tab === "lucide"
                ? "bg-[var(--accent)] text-[var(--accent-contrast)]"
                : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            }`}
          >
            Ikon Lucide
          </button>
          <button
            type="button"
            onClick={() => setTab("emoji")}
            className={`min-h-[38px] rounded-[6px] px-3 text-xs font-medium transition-colors sm:text-sm ${
              tab === "emoji"
                ? "bg-[var(--accent)] text-[var(--accent-contrast)]"
                : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            }`}
          >
            Emoji
          </button>
          {currentIcon && (
            <button
              type="button"
              onClick={() => {
                onSelect(null);
                onClose();
              }}
              className="ml-auto min-h-[38px] rounded-[6px] px-2.5 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              Reset Ikon
            </button>
          )}
        </div>

        {tab === "lucide" ? (
          <div className="mt-3 space-y-3">
            <IconColorPicker
              color={draftColor}
              onChange={setDraftColor}
              previewNode={<PageIcon icon={previewValue} className="h-4 w-4" />}
            />

            <LucideIconGrid
              query={query}
              onQueryChange={setQuery}
              selectedName={draftName}
              color={draftColor}
              onSelectName={setDraftName}
              inputRef={searchRef}
              inputId="icon-search-input"
              inputName="icon-search"
            />

            <div className="flex items-center justify-end gap-2 border-t border-[var(--border-subtle)] pt-3">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[40px] rounded-[6px] px-3 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] sm:min-h-[36px]"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  onSelect(previewValue);
                  onClose();
                }}
                className="min-h-[40px] rounded-[6px] bg-[var(--accent)] px-4 text-xs font-medium text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] sm:min-h-[36px]"
              >
                Simpan Ikon
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-3 grid grid-cols-6 gap-1.5">
            {EMOJI_CHOICES.map((emoji) => {
              const value = `emoji:${emoji}`;
              const active = currentIcon === value;
              return (
                <button
                  key={emoji}
                  type="button"
                  aria-label={`Pilih emoji ${emoji}`}
                  onClick={() => {
                    onSelect(value);
                    onClose();
                  }}
                  className={`flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[6px] border text-lg transition-colors ${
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
      </div>
    </div>
  );
}
