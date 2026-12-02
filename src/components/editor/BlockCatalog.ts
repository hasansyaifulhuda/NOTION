import {
  CheckSquare,
  ChevronRight,
  ClipboardCheck,
  Code2,
  Cpu,
  GitBranch,
  GitCompareArrows,
  Globe,
  Heading1,
  Heading2,
  Heading3,
  ImagePlus,
  Layers,
  Lightbulb,
  List,
  ListChecks,
  ListOrdered,
  Minus,
  Network,
  Paperclip,
  Pilcrow,
  Quote,
  SlidersHorizontal,
  Sparkles,
  SquareTerminal,
  Table2,
  TableProperties,
  Terminal,
  Video,
  type LucideIcon,
} from "lucide-react";

export type BlockCatalogActionId =
  | "paragraph"
  | "heading1"
  | "heading2"
  | "heading3"
  | "bulletList"
  | "orderedList"
  | "todo"
  | "divider"
  | "callout"
  | "toggle"
  | "quote"
  | "table"
  | "codeBlock"
  | "codeCisco"
  | "codeLinux"
  | "codeMikrotik"
  | "mikrotikWinbox"
  | "multiPlatformConfig"
  | "ipTable"
  | "diffComparison"
  | "diagnosticChecklist"
  | "labStep"
  | "terminalOutput"
  | "mermaid"
  | "image"
  | "video"
  | "driveAttachment"
  | "asciiArt"
  | "bookmark";

export interface BlockCatalogItem {
  id: BlockCatalogActionId;
  label: string;
  description: string;
  Icon: LucideIcon;
}

export interface BlockCatalogGroup {
  category: string;
  items: BlockCatalogItem[];
}

export const BLOCK_MENU_GROUPS: BlockCatalogGroup[] = [
  {
    category: "Dasar",
    items: [
      {
        id: "paragraph",
        label: "Teks / Paragraf",
        description: "Paragraf teks biasa (ketik [[ untuk tautkan halaman)",
        Icon: Pilcrow,
      },
      {
        id: "heading1",
        label: "Heading 1",
        description: "Judul utama bagian besar",
        Icon: Heading1,
      },
      {
        id: "heading2",
        label: "Heading 2",
        description: "Subjudul bagian",
        Icon: Heading2,
      },
      {
        id: "heading3",
        label: "Heading 3",
        description: "Judul kecil",
        Icon: Heading3,
      },
      {
        id: "bulletList",
        label: "Bullet List",
        description: "Daftar berpoin sederhana",
        Icon: List,
      },
      {
        id: "orderedList",
        label: "Numbered List",
        description: "Daftar urut bernomor",
        Icon: ListOrdered,
      },
      {
        id: "todo",
        label: "To-do Checklist",
        description: "Kotak centang tugas interaktif",
        Icon: CheckSquare,
      },
      {
        id: "divider",
        label: "Divider",
        description: "Garis pemisah antar bagian",
        Icon: Minus,
      },
    ],
  },
  {
    category: "Struktur & Sorotan",
    items: [
      {
        id: "callout",
        label: "Callout / Kotak Info",
        description: "Kotak sorotan dengan 4 tema warna",
        Icon: Lightbulb,
      },
      {
        id: "toggle",
        label: "Toggle / Accordion",
        description: "Blok lipat buka-tutup untuk detail materi",
        Icon: ChevronRight,
      },
      {
        id: "quote",
        label: "Quote",
        description: "Blok kutipan dengan garis kiri tegas",
        Icon: Quote,
      },
      {
        id: "table",
        label: "Tabel Interaktif",
        description: "Tabel dengan geser kolom dan kontrol baris",
        Icon: Table2,
      },
    ],
  },
  {
    category: "Jaringan & Pemrograman",
    items: [
      {
        id: "codeBlock",
        label: "Blok Code (Programming)",
        description: "Python, JS, TS, HTML, CSS, SQL, PHP, C++, Java, JSON, YAML",
        Icon: Code2,
      },
      {
        id: "codeCisco",
        label: "Blok Cisco CLI",
        description: "Terminal Cisco (prompt, perintah, IP, komentar !)",
        Icon: Network,
      },
      {
        id: "codeLinux",
        label: "Blok Linux Terminal",
        description: "Terminal Linux Bash (sudo, apt, path, flag, komentar #)",
        Icon: Terminal,
      },
      {
        id: "codeMikrotik",
        label: "Blok MikroTik RouterOS",
        description: "Terminal RouterOS (menu /ip, add/set/print, key=value)",
        Icon: Cpu,
      },
      {
        id: "mikrotikWinbox",
        label: "MikroTik WinBox / CLI",
        description: "Jalur menu WinBox, tabel parameter, & perintah RouterOS CLI",
        Icon: SlidersHorizontal,
      },
      {
        id: "multiPlatformConfig",
        label: "Multi-Platform Config",
        description: "3 tab perbandingan: Cisco | MikroTik | Linux",
        Icon: Layers,
      },
      {
        id: "ipTable",
        label: "Tabel Alokasi IP (IPv4 / IPv6)",
        description: "Tabel dinamis IPv4, IPv6, & Dual-Stack + salin tabel",
        Icon: TableProperties,
      },
      {
        id: "diffComparison",
        label: "Perbandingan Salah vs Benar (Troubleshooting)",
        description: "Panel 2 kolom Error vs Solusi dengan syntax highlight",
        Icon: GitCompareArrows,
      },
      {
        id: "diagnosticChecklist",
        label: "Checklist Troubleshooting Interaktif",
        description: "Panduan cek berjenjang per layer + progres & reset",
        Icon: ClipboardCheck,
      },
      {
        id: "labStep",
        label: "Langkah Praktikum (Lab Step)",
        description: "Kartu berurutan Step 01, Step 02 + judul & instruksi",
        Icon: ListChecks,
      },
      {
        id: "terminalOutput",
        label: "Output Verifikasi",
        description: "Hasil ping, traceroute, show ip interface brief",
        Icon: SquareTerminal,
      },
      {
        id: "mermaid",
        label: "Diagram Topologi & Flowchart (Mermaid)",
        description: "Live diagram SVG + preset Topologi, Flowchart & Sequence",
        Icon: GitBranch,
      },
    ],
  },
  {
    category: "Media & Teknis",
    items: [
      {
        id: "image",
        label: "Gambar (Drive / URL)",
        description: "Unggah gambar ke Drive atau URL + caption",
        Icon: ImagePlus,
      },
      {
        id: "video",
        label: "Video (YouTube, TikTok, IG, MP4)",
        description: "Putar langsung YouTube, Shorts, TikTok, IG, Vimeo, Drive, MP4",
        Icon: Video,
      },
      {
        id: "driveAttachment",
        label: "File Lampiran / Download (.pkt, .rsc, .zip)",
        description: "Kartu unduhan Drive 5 TB + pratinjau PDF langsung",
        Icon: Paperclip,
      },
      {
        id: "asciiArt",
        label: "Teks Khusus, Simbol & Logo ASCII",
        description: "Banner MOTD, struktur folder, & grid kartu simbol salin cepat",
        Icon: Sparkles,
      },
      {
        id: "bookmark",
        label: "Web Bookmark / Preview URL",
        description: "Kartu pratinjau website (judul, deskripsi, favicon)",
        Icon: Globe,
      },
    ],
  },
];
