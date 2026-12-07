export type AccessRole = "guest" | "admin";

export type ThemeMode = "light" | "dark";

export type ReadStatus = "none" | "reading" | "done";

export type PageFont = "sans" | "serif" | "mono";

export type PageFontSize = "sm" | "md" | "lg";

export type SubpageViewMode = "document" | "kanban" | "table" | "calendar";

export type KanbanStatus = "todo" | "doing" | "done";

export type DifficultyLevel = "Easy" | "Medium" | "Hard";

export type PageVisibilityMode = "public" | "private" | "pin";

export interface FolderContentSection {
  id: string;
  title: string;
}

export interface PageMeta {
  schema_version?: number;
  view_mode?: SubpageViewMode;
  kanban_status?: KanbanStatus;
  difficulty?: DifficultyLevel;
  is_section?: boolean;
  is_folder?: boolean;
  is_public?: boolean;
  visibility?: PageVisibilityMode;
  has_pin?: boolean;
  section_id?: string;
  content_sections?: FolderContentSection[];
  group_section_id?: string;
}

export interface TodoBlockItem {
  id: string;
  text: string;
  checked: boolean;
}

export type CalloutTheme = "info" | "tips" | "warning" | "important";

export type ImageAspect = "auto" | "landscape" | "portrait";

export type ImageLayout = "single" | "half";

export type ImageGridMode = "auto" | "1" | "2" | "3" | "4";

export type ImageVerticalAlign = "top" | "center" | "bottom";

export interface ImageBlockItem {
  id: string;
  fileId?: string;
  src: string;
  alt?: string;
  caption?: string;
  width?: string;
}

export type EditorBlockType =
  | "paragraph"
  | "heading1"
  | "heading2"
  | "heading3"
  | "bulletList"
  | "orderedList"
  | "todo"
  | "quote"
  | "callout"
  | "toggle"
  | "codeBlock"
  | "mikrotikWinbox"
  | "multiPlatformConfig"
  | "labStep"
  | "ipTable"
  | "diffComparison"
  | "diagnosticChecklist"
  | "video"
  | "asciiArt"
  | "image"
  | "table"
  | "driveAttachment"
  | "bookmark"
  | "divider"
  | "backlinks";

export interface MultiPlatformSnippets {
  cisco: string;
  mikrotik: string;
  linux: string;
}

export type IpTableMode = "ipv4" | "ipv6" | "dual";
export type TableScale = 100 | 85 | 75 | 65;
export type TableLayoutMode = "default" | "autoFit" | "equal" | "compact";

export interface DiffComparisonData {
  syntax: string;
  wrongTitle: string;
  wrongCode: string;
  wrongNote: string;
  rightTitle: string;
  rightCode: string;
  rightNote: string;
}

export interface AsciiArtData {
  title: string;
  mode: "banner" | "grid";
  size: "sm" | "md" | "lg";
  align: "left" | "center";
  content: string;
}

export interface DiagnosticStepItem {
  id: string;
  layer: string;
  title: string;
  command: string;
}

export interface MikrotikParamRow {
  id: string;
  field: string;
  value: string;
  tab?: string;
}

export interface MikrotikWinboxData {
  title: string;
  winboxPath: string;
  params: MikrotikParamRow[];
  cliCommand: string;
}

export interface EditorBlock {
  id: string;
  type: EditorBlockType;
  text?: string;
  items?: TodoBlockItem[];
  icon?: "info" | "lightbulb" | "alert" | "check";
  calloutTheme?: CalloutTheme;
  summary?: string;
  open?: boolean;
  language?: string;
  code?: string;
  wrap?: boolean;
  platforms?: MultiPlatformSnippets;
  ipTableMode?: IpTableMode;
  diffData?: DiffComparisonData;
  asciiData?: AsciiArtData;
  diagnosticTitle?: string;
  diagnosticSteps?: DiagnosticStepItem[];
  mikrotikData?: MikrotikWinboxData;
  videoOrientation?: "landscape" | "portrait";
  fileId?: string;
  src?: string;
  alt?: string;
  caption?: string;
  width?: string;
  align?: "left" | "center" | "right";
  aspect?: ImageAspect;
  layout?: ImageLayout;
  gridMode?: ImageGridMode;
  rowHeight?: number;
  verticalAlign?: ImageVerticalAlign;
  images?: ImageBlockItem[];
  customHeight?: number | null;
  offsetX?: number;
  offsetY?: number;
  objectPosition?: string;
  rows?: string[][];
  colWidths?: number[];
  tableScale?: TableScale;
  tableLayoutMode?: TableLayoutMode;
  name?: string;
  size?: number;
  mimeType?: string;
  url?: string;
  title?: string;
  description?: string;
  favicon?: string;
}

export interface ContentBlock {
  id: string;
  type: "paragraph" | "heading" | "quote" | "code" | "todo" | "image";
  text: string;
  checked?: boolean;
  level?: 1 | 2 | 3;
  mediaUrl?: string;
}

export interface TiptapDocument {
  type: "doc";
  content?: Array<Record<string, unknown>>;
  blocks?: EditorBlock[];
  meta?: PageMeta;
}

export interface LocalHighlight {
  id: string;
  text: string;
  created_at: string;
}

export interface WorkspacePage {
  id: string;
  parent_id: string | null;
  slug: string;
  title: string;
  icon: string | null;
  cover_url: string | null;
  content_md: string;
  blocks: TiptapDocument | ContentBlock[];
  position: number;
  is_published: boolean;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
  /** Local-only hydration flag (false when fetched as lightweight metadata summary). Never sent to Supabase. */
  content_loaded?: boolean;
  schemaVersion?: number;
}

export interface DevicePreference {
  key: string;
  value: string;
  updated_at: string;
}

export interface PageMark {
  page_id: string;
  is_pinned: boolean;
  is_locked?: boolean;
  read_status: ReadStatus;
  local_highlights: LocalHighlight[];
  font_family: PageFont;
  font_size?: PageFontSize;
  full_width: boolean;
  small_text: boolean;
  updated_at: string;
}

export type ExportScope = "workspace" | "folder" | "file";

export type PageVersionReason =
  | "ai-notes"
  | "ai-batch"
  | "bulk-replace"
  | "manual"
  | "restore";

export interface PageVersionSnapshot {
  id: string;
  page_id: string;
  title: string;
  content_md: string;
  blocks: TiptapDocument | ContentBlock[];
  reason: PageVersionReason;
  summary?: string;
  created_at: string;
}

export interface BackupSnapshot {
  version: 1;
  schemaVersion?: number;
  exported_at: string;
  exportedAt?: string;
  workspace: "cloudnote" | "shanz-workspace";
  export_scope?: ExportScope;
  root_title?: string;
  total_pages?: number;
  pages: WorkspacePage[];
  page_marks?: PageMark[];
  preferences?: DevicePreference[];
}

export interface MediaOutboxEntry {
  id: string;
  pageId: string;
  blockId: string;
  blob: Blob;
  fileName: string;
  mimeType: string;
  folderId?: string;
  makePublic: boolean;
  retryCount: number;
  createdAt: string;
}
