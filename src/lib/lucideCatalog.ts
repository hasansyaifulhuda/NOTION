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
  icons,
  KeyRound,
  Laptop,
  Layers,
  Lightbulb,
  ListTodo,
  Lock,
  Map as MapIcon,
  Monitor,
  Music,
  Network,
  Package,
  PenTool,
  Router,
  Server,
  Settings,
  Shield,
  Tag,
  Terminal,
  Wifi,
  Wrench,
  type LucideIcon,
} from "lucide-react";

export interface LucideCatalogEntry {
  name: string;
  kebab: string;
  label: string;
  Icon: LucideIcon;
  searchKey: string;
  curated: boolean;
}

export const CURATED_WORKSPACE_ICONS: Array<{
  name: string;
  label: string;
  Icon: LucideIcon;
}> = [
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
  { name: "Map", label: "Peta / Alur", Icon: MapIcon },
  { name: "Flag", label: "Target / Penanda", Icon: Flag },
  { name: "Tag", label: "Label / Kategori", Icon: Tag },
  { name: "Hash", label: "Topik", Icon: Hash },
  { name: "Archive", label: "Arsip", Icon: Archive },
  { name: "Package", label: "Paket / Software", Icon: Package },
  { name: "Coffee", label: "Catatan Santai", Icon: Coffee },
  { name: "Music", label: "Audio", Icon: Music },
  { name: "Heart", label: "Favorit", Icon: Heart },
];

// Bilingual (Indonesian -> English Lucide icon stems) search expansion.
const KEYWORD_ALIASES: Record<string, string[]> = {
  sekolah: ["school", "graduation-cap", "book-open", "backpack", "library", "university"],
  kampus: ["university", "school", "graduation-cap", "landmark", "building-2"],
  kuliah: ["graduation-cap", "university", "school", "book-open", "notebook"],
  universitas: ["university", "graduation-cap", "landmark", "school"],
  pendidikan: ["graduation-cap", "school", "book-open", "library"],
  gedung: ["building", "building-2", "landmark", "university", "factory", "warehouse"],
  bangunan: ["building", "building-2", "landmark", "home", "house", "store"],
  kantor: ["building-2", "building", "briefcase", "landmark"],
  rumah: ["house", "home"],
  beranda: ["house", "home"],
  jaringan: ["network", "router", "server", "wifi", "globe", "cable", "ethernet-port"],
  internet: ["globe", "wifi", "cloud", "radio", "signal"],
  keamanan: ["shield", "lock", "key-round", "fingerprint", "eye-off"],
  sandi: ["key-round", "lock", "shield-check", "asterisk"],
  catatan: ["file-text", "notebook", "notebook-pen", "sticky-note", "pen-tool", "book-open"],
  buku: ["book", "book-open", "library", "notebook"],
  dokumen: ["file-text", "files", "file", "folder"],
  berkas: ["folder", "file", "files", "archive"],
  kode: ["code", "code-xml", "file-code", "terminal", "square-terminal", "braces"],
  perintah: ["terminal", "square-terminal", "command", "chevron-right"],
  tugas: ["list-todo", "clipboard-check", "check-square", "circle-check"],
  jadwal: ["calendar", "clock", "alarm-clock", "timer"],
  waktu: ["clock", "timer", "hourglass", "history", "watch"],
  gambar: ["image", "images", "camera", "frame"],
  foto: ["camera", "image", "aperture"],
  video: ["video", "film", "clapperboard", "play"],
  alat: ["wrench", "hammer", "settings", "sliders-horizontal", "tool-case"],
  pengaturan: ["settings", "sliders-horizontal", "cog", "wrench"],
  cari: ["search", "scan-search", "zoom-in"],
  orang: ["user", "users", "contact", "circle-user"],
  pengguna: ["user", "users", "user-check"],
  guru: ["graduation-cap", "user-check", "presentation", "school"],
  dosen: ["graduation-cap", "user-check", "presentation", "university"],
  siswa: ["graduation-cap", "backpack", "user", "school"],
  mahasiswa: ["graduation-cap", "backpack", "university", "users"],
  peta: ["map", "map-pin", "compass", "navigation"],
  lokasi: ["map-pin", "compass", "locate", "globe"],
  bintang: ["star", "sparkles", "award", "trophy"],
  uang: ["wallet", "coins", "banknote", "credit-card", "receipt"],
  grafik: ["bar-chart", "chart-line", "pie-chart", "trending-up", "activity"],
  peringatan: ["alert-triangle", "triangle-alert", "octagon-alert", "info"],
  listrik: ["zap", "plug", "battery", "power", "cpu"],
  sinyal: ["signal", "wifi", "antenna", "radio"],
};

function toKebabCase(pascalName: string): string {
  return pascalName
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .replace(/([A-Za-z])([0-9])/g, "$1-$2")
    .replace(/([0-9])([A-Za-z])/g, "$1-$2")
    .toLowerCase();
}

function normalizeLookupKey(rawName: string): string {
  return rawName.trim().toLowerCase().replace(/[-_\s]+/g, "");
}

let cachedCatalog: LucideCatalogEntry[] | null = null;
let cachedLookup: Map<string, LucideIcon> | null = null;
let cachedNameLookup: Map<string, string> | null = null;

function ensureCatalogBuilt(): {
  catalog: LucideCatalogEntry[];
  lookup: Map<string, LucideIcon>;
  nameLookup: Map<string, string>;
} {
  if (cachedCatalog && cachedLookup && cachedNameLookup) {
    return {
      catalog: cachedCatalog,
      lookup: cachedLookup,
      nameLookup: cachedNameLookup,
    };
  }

  const catalog: LucideCatalogEntry[] = [];
  const lookup = new Map<string, LucideIcon>();
  const nameLookup = new Map<string, string>();
  const seenNormalized = new Set<string>();

  const register = (
    name: string,
    label: string,
    Icon: LucideIcon,
    curated: boolean
  ) => {
    const norm = normalizeLookupKey(name);
    lookup.set(name, Icon);
    lookup.set(norm, Icon);
    if (!nameLookup.has(norm)) {
      nameLookup.set(norm, name);
    }
    if (seenNormalized.has(norm)) return;
    seenNormalized.add(norm);

    const kebab = toKebabCase(name);
    catalog.push({
      name,
      kebab,
      label,
      Icon,
      searchKey: `${name.toLowerCase()} ${kebab} ${label.toLowerCase()}`,
      curated,
    });
  };

  for (const item of CURATED_WORKSPACE_ICONS) {
    register(item.name, item.label, item.Icon, true);
  }

  const allEntries = Object.entries(icons) as Array<[string, LucideIcon]>;
  for (const [name, Icon] of allEntries) {
    if (!name || !Icon) continue;
    const kebab = toKebabCase(name);
    const label = kebab.replace(/-/g, " ");
    register(name, label, Icon, false);
  }

  cachedCatalog = catalog;
  cachedLookup = lookup;
  cachedNameLookup = nameLookup;

  return { catalog, lookup, nameLookup };
}

/**
 * Resolves any Lucide icon component from PascalCase, kebab-case, or legacy aliases.
 */
export function resolveLucideIconComponent(rawName: string): LucideIcon | null {
  if (!rawName) return null;
  const { lookup } = ensureCatalogBuilt();
  return lookup.get(rawName) ?? lookup.get(normalizeLookupKey(rawName)) ?? null;
}

export function getCanonicalLucideName(rawName: string): string | null {
  if (!rawName) return null;
  const { nameLookup } = ensureCatalogBuilt();
  return nameLookup.get(normalizeLookupKey(rawName)) ?? null;
}

export function getTotalLucideIconCount(): number {
  return ensureCatalogBuilt().catalog.length;
}

export const INITIAL_IDLE_ICON_LIMIT = 96;

/**
 * Searches the full 1,500+ Lucide icon catalog with bilingual Indonesian + English alias support.
 */
export function searchLucideCatalog(rawQuery: string): LucideCatalogEntry[] {
  const { catalog } = ensureCatalogBuilt();
  const q = rawQuery.trim().toLowerCase();
  if (!q) {
    return catalog.slice(0, INITIAL_IDLE_ICON_LIMIT);
  }

  const tokens = q.split(/\s+/).filter(Boolean);
  const expandedTerms = new Set<string>(tokens);
  const compactQuery = q.replace(/[-_\s]+/g, "");

  for (const token of tokens) {
    for (const [indoKey, targets] of Object.entries(KEYWORD_ALIASES)) {
      if (indoKey.includes(token) || token.includes(indoKey)) {
        for (const t of targets) expandedTerms.add(t);
      }
    }
  }

  const terms = Array.from(expandedTerms);
  const scored: Array<{ entry: LucideCatalogEntry; score: number }> = [];

  for (const entry of catalog) {
    const lowerName = entry.name.toLowerCase();
    let bestScore = -1;

    if (lowerName === compactQuery || entry.kebab === q) {
      bestScore = 100;
    } else if (lowerName.startsWith(compactQuery) || entry.kebab.startsWith(q)) {
      bestScore = 80;
    } else if (entry.searchKey.includes(q) || lowerName.includes(compactQuery)) {
      bestScore = 60;
    } else {
      for (const term of terms) {
        const termCompact = term.replace(/[-_\s]+/g, "");
        if (entry.kebab === term || lowerName === termCompact) {
          bestScore = Math.max(bestScore, 55);
        } else if (
          entry.kebab.startsWith(term) ||
          lowerName.startsWith(termCompact) ||
          entry.searchKey.includes(term)
        ) {
          bestScore = Math.max(bestScore, 35);
        }
      }
    }

    if (bestScore > 0) {
      scored.push({
        entry,
        score: bestScore + (entry.curated ? 5 : 0),
      });
    }
  }

  scored.sort(
    (a, b) => b.score - a.score || a.entry.name.localeCompare(b.entry.name)
  );
  return scored.map((item) => item.entry);
}
