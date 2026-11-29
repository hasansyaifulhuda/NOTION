"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { sanitizeImageUrl } from "@/lib/sanitize";

const IconColorPicker = dynamic(
  () =>
    import("@/components/IconColorPicker").then((mod) => mod.IconColorPicker),
  { ssr: false }
);
import {
  Activity,
  Archive,
  BookOpen,
  Bookmark,
  Bug,
  Calendar,
  CheckCircle2,
  CheckSquare,
  Cloud,
  Code2,
  Coffee,
  Compass,
  Cpu,
  Database,
  FileCode,
  FileText,
  Flag,
  Folder,
  GitBranch,
  Globe,
  HardDrive,
  Hash,
  Heart,
  Home,
  KeyRound,
  Laptop,
  Layers,
  Lightbulb,
  ListTodo,
  Lock,
  Map,
  Monitor,
  Music,
  Network,
  Package,
  PenTool,
  Router,
  Search,
  Server,
  Settings,
  Shield,
  Tag,
  Terminal,
  Wifi,
  Wrench,
  X,
  type LucideIcon,
} from "lucide-react";

export const WORKSPACE_ICONS: Array<{ name: string; label: string; Icon: LucideIcon }> = [
  { name: "FileText", label: "Dokumen", Icon: FileText },
  { name: "BookOpen", label: "Buku / Modul", Icon: BookOpen },
  { name: "Folder", label: "Folder", Icon: Folder },
  { name: "Terminal", label: "Terminal / CLI", Icon: Terminal },
  { name: "Network", label: "Jaringan / Topologi", Icon: Network },
  { name: "Router", label: "Router", Icon: Router },
  { name: "Server", label: "Server", Icon: Server },
  { name: "Wifi", label: "Wi-Fi / Nirkabel", Icon: Wifi },
  { name: "Shield", label: "Keamanan / Firewall", Icon: Shield },
  { name: "Code2", label: "Kode / Pemrograman", Icon: Code2 },
  { name: "FileCode", label: "Skrip / Konfigurasi", Icon: FileCode },
  { name: "Cpu", label: "Sistem / MikroTik", Icon: Cpu },
  { name: "Database", label: "Database", Icon: Database },
  { name: "Cloud", label: "Cloud / Internet", Icon: Cloud },
  { name: "HardDrive", label: "Storage / Disk", Icon: HardDrive },
  { name: "Laptop", label: "Komputer / Client", Icon: Laptop },
  { name: "Monitor", label: "Monitor / Display", Icon: Monitor },
  { name: "Wrench", label: "Alat / Praktikum", Icon: Wrench },
  { name: "Settings", label: "Pengaturan / Config", Icon: Settings },
  { name: "Activity", label: "Monitoring / Trafik", Icon: Activity },
  { name: "Bug", label: "Troubleshooting / Debug", Icon: Bug },
  { name: "GitBranch", label: "Diagram / Flowchart", Icon: GitBranch },
  { name: "CheckCircle2", label: "Verifikasi / Selesai", Icon: CheckCircle2 },
  { name: "CheckSquare", label: "Checklist", Icon: CheckSquare },
  { name: "ListTodo", label: "Tugas / Lab", Icon: ListTodo },
  { name: "KeyRound", label: "SSH / Autentikasi", Icon: KeyRound },
  { name: "Layers", label: "OSI / Lapisan", Icon: Layers },
  { name: "Globe", label: "Web / Publik", Icon: Globe },
  { name: "Lock", label: "Pribadi / Enkripsi", Icon: Lock },
  { name: "Lightbulb", label: "Tips / Ide", Icon: Lightbulb },
  { name: "PenTool", label: "Catatan / Tulisan", Icon: PenTool },
  { name: "Bookmark", label: "Markah / Referensi", Icon: Bookmark },
  { name: "Calendar", label: "Jadwal / Kalender", Icon: Calendar },
  { name: "Home", label: "Beranda", Icon: Home },
  { name: "Compass", label: "Panduan / Arah", Icon: Compass },
  { name: "Map", label: "Peta / Alur", Icon: Map },
  { name: "Flag", label: "Target / Penanda", Icon: Flag },
  { name: "Tag", label: "Label / Kategori", Icon: Tag },
  { name: "Hash", label: "Topik", Icon: Hash },
  { name: "Archive", label: "Arsip", Icon: Archive },
  { name: "Package", label: "Paket / Software", Icon: Package },
  { name: "Coffee", label: "Catatan Santai", Icon: Coffee },
  { name: "Music", label: "Audio", Icon: Music },
  { name: "Heart", label: "Favorit", Icon: Heart },
];

const ICON_MAP: Record<string, LucideIcon> = Object.fromEntries(
  WORKSPACE_ICONS.map((item) => [item.name, item.Icon])
);

export const EMOJI_CHOICES = [
  "💻", "🌐", "🐧", "📁", "📝", "⚙️", "📄", "📚",
  "📖", "🗂️", "📌", "🔖", "💡", "🧠", "🛠️", "🗄️",
  "🔒", "🛡️", "✅", "📋", "🗓️", "🧭", "🎯", "🚀",
];

const SAFE_DATA_IMAGE_REGEX = /^data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/;
const SAFE_HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;

export function parseLucideIconSpec(
  icon: string | null
): { name: string; color: string | null } | null {
  if (!icon) return null;
  if (icon.startsWith("lucide:")) {
    const body = icon.slice("lucide:".length);
    const [rawName, rawColor] = body.split("|");
    const name = (rawName ?? "").trim();
    if (!name) return null;
    const trimmedColor = rawColor?.trim() ?? "";
    const color = SAFE_HEX_COLOR_REGEX.test(trimmedColor)
      ? trimmedColor.toLowerCase()
      : null;
    return { name, color };
  }
  if (ICON_MAP[icon]) {
    return { name: icon, color: null };
  }
  return null;
}

export function formatLucideIconSpec(name: string, color: string | null): string {
  if (color && SAFE_HEX_COLOR_REGEX.test(color.trim())) {
    return `lucide:${name}|${color.trim().toLowerCase()}`;
  }
  return `lucide:${name}`;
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
    const IconComponent = ICON_MAP[lucideSpec.name] ?? FallbackIcon;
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
  const searchRef = useRef<HTMLInputElement>(null);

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
      window.requestAnimationFrame(() => searchRef.current?.focus());
    }
  }, [open, currentIcon]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const trimmed = query.trim().toLowerCase();
  const filteredIcons = WORKSPACE_ICONS.filter(
    (item) =>
      !trimmed ||
      item.name.toLowerCase().includes(trimmed) ||
      item.label.toLowerCase().includes(trimmed)
  );
  const previewValue = formatLucideIconSpec(draftName, draftColor);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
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
            className={`min-h-[36px] rounded-[6px] px-3 text-xs font-medium transition-colors sm:text-sm ${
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
            className={`min-h-[36px] rounded-[6px] px-3 text-xs font-medium transition-colors sm:text-sm ${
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
              className="ml-auto min-h-[36px] rounded-[6px] px-2.5 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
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

            <label htmlFor="icon-search-input" className="sr-only">
              Cari nama ikon Lucide
            </label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <input
                ref={searchRef}
                id="icon-search-input"
                type="text"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Cari ikon (mis. Terminal, Router, Network, Server)..."
                className="w-full rounded-[6px] border border-[var(--border-control)] bg-[var(--bg-canvas)] py-2 pl-9 pr-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[var(--accent)] focus:outline-none"
              />
            </div>

            {filteredIcons.length === 0 ? (
              <p className="mt-4 text-center text-sm text-[var(--text-secondary)]">
                Tidak ada ikon yang cocok dengan &ldquo;{query}&rdquo;.
              </p>
            ) : (
              <div className="grid max-h-52 grid-cols-6 gap-1.5 overflow-y-auto p-0.5">
                {filteredIcons.map(({ name, label, Icon }) => {
                  const active = draftName === name;
                  return (
                    <button
                      key={name}
                      type="button"
                      title={`${label} (${name})`}
                      aria-label={`Pilih ikon ${label}`}
                      onClick={() => setDraftName(name)}
                      className={`flex min-h-[40px] flex-col items-center justify-center rounded-[6px] border text-xs transition-colors ${
                        active
                          ? "border-[var(--accent)] bg-[var(--bg-active)]"
                          : "border-transparent text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                      }`}
                    >
                      <Icon
                        className="h-4 w-4"
                        style={draftColor ? { color: draftColor } : undefined}
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                    </button>
                  );
                })}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 border-t border-[var(--border-subtle)] pt-3">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[36px] rounded-[6px] px-3 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  onSelect(previewValue);
                  onClose();
                }}
                className="min-h-[36px] rounded-[6px] bg-[var(--accent)] px-4 text-xs font-medium text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)]"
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
                  className={`flex min-h-[44px] items-center justify-center rounded-[6px] border text-lg transition-colors ${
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
