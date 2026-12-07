import type { EditorBlock, TiptapDocument } from "@/types/workspace";

const SAFE_LINK_PROTOCOLS = new Set(["http:", "https:", "mailto:"]);
const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{3,8}$/;
const DRIVE_FILE_ID_REGEX = /^[a-zA-Z0-9_-]{4,160}$/;
const LOCAL_MEDIA_URL_REGEX = /^local-media:\/\/[a-zA-Z0-9_-]{8,128}$/;
const CONTROL_CHAR_REGEX = /[\u0000-\u001f\u007f]/;
const LOCAL_SVG_FRAGMENT_REGEX = /^#[A-Za-z_][A-Za-z0-9_.:-]*$/;
const MAX_TABLE_ROWS = 120;
const MAX_TABLE_COLS = 20;
const MAX_TABLE_CELL_LEN = 4000;
const MAX_MIKROTIK_PARAMS = 80;
const MAX_MIKROTIK_FIELD_LEN = 500;
const MAX_MIKROTIK_CLI_LEN = 20000;
const MAX_EDITOR_BLOCKS = 500;

function capText(raw: unknown, maxLen: number, fallback = ""): string {
  if (typeof raw !== "string") return fallback;
  return raw.length > maxLen ? raw.slice(0, maxLen) : raw;
}
const FORBIDDEN_SVG_TAGS = new Set([
  "script",
  "foreignobject",
  "iframe",
  "object",
  "embed",
  "applet",
  "meta",
  "link",
  "base",
  "form",
  "input",
  "button",
  "textarea",
  "animate",
  "animatetransform",
  "animatemotion",
  "set",
  "handler",
  "listener",
]);

export function sanitizeDriveFileId(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  return DRIVE_FILE_ID_REGEX.test(trimmed) ? trimmed : undefined;
}

export function isValidSlug(slug: string): boolean {
  return SLUG_REGEX.test(slug);
}

// Allows internal ?page=slug links, safe root-relative paths, and http(s)/mailto URIs.
export function sanitizeSafeUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed || CONTROL_CHAR_REGEX.test(trimmed)) return null;

  if (trimmed.startsWith("?page=")) {
    const slug = trimmed.slice("?page=".length);
    return isValidSlug(slug) ? trimmed : null;
  }

  if (
    trimmed.startsWith("/") &&
    !trimmed.startsWith("//") &&
    !trimmed.startsWith("/\\") &&
    !/\s/.test(trimmed)
  ) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    if (!SAFE_LINK_PROTOCOLS.has(parsed.protocol)) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

// Normalizes user-entered URLs by prepending https:// when no protocol or leading slash is provided.
export function normalizeAndSanitizeUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed || CONTROL_CHAR_REGEX.test(trimmed)) return null;

  if (
    trimmed.startsWith("?page=") ||
    trimmed.startsWith("/") ||
    /^(?:https?|mailto):/i.test(trimmed)
  ) {
    return sanitizeSafeUrl(trimmed);
  }

  // Reject explicit non-http schemes like javascript:, data:, vbscript:, file:.
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) {
    return null;
  }

  return sanitizeSafeUrl(`https://${trimmed}`);
}

export function sanitizeImageUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed || CONTROL_CHAR_REGEX.test(trimmed)) return null;

  if (LOCAL_MEDIA_URL_REGEX.test(trimmed)) {
    return trimmed;
  }

  // Allow safe root-relative static assets (e.g. /showcase/ratio-square.svg).
  if (
    trimmed.startsWith("/") &&
    !trimmed.startsWith("//") &&
    !trimmed.startsWith("/\\") &&
    !/[\s"'()\\]/.test(trimmed)
  ) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function sanitizeCoverUrl(
  raw: string | null | undefined,
  allowedPresetIds: ReadonlySet<string>
): string | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (allowedPresetIds.has(trimmed)) return trimmed;

  // Reject quotes/parentheses to prevent CSS url() injection even on https URLs.
  if (/["'()\\\n\r]/.test(trimmed)) return null;
  return sanitizeImageUrl(trimmed);
}

function sanitizeNode(node: unknown): Record<string, unknown> | null {
  if (!node || typeof node !== "object" || Array.isArray(node)) return null;
  const record = node as Record<string, unknown>;
  if (typeof record.type !== "string") return null;

  const out: Record<string, unknown> = { ...record };

  if (record.type === "image" && record.attrs && typeof record.attrs === "object") {
    const attrs = record.attrs as Record<string, unknown>;
    const safeSrc = typeof attrs.src === "string" ? sanitizeImageUrl(attrs.src) : null;
    if (!safeSrc) return null;
    const rawWidth = typeof attrs.width === "string" ? attrs.width.trim() : "";
    const safeWidth = /^\d+(?:\.\d+)?(?:%|px)$/.test(rawWidth) ? rawWidth : "100%";
    const safeAlign =
      attrs.align === "left" || attrs.align === "center" || attrs.align === "right"
        ? attrs.align
        : "center";
    out.attrs = {
      ...attrs,
      src: safeSrc,
      width: safeWidth,
      align: safeAlign,
    };
  }

  if (
    record.type === "fileAttachment" &&
    record.attrs &&
    typeof record.attrs === "object"
  ) {
    const attrs = record.attrs as Record<string, unknown>;
    const safeUrl = typeof attrs.url === "string" ? sanitizeSafeUrl(attrs.url) : null;
    if (!safeUrl) return null;
    out.attrs = {
      name: typeof attrs.name === "string" ? attrs.name : "Lampiran",
      size: typeof attrs.size === "number" && Number.isFinite(attrs.size) ? attrs.size : 0,
      mimeType: typeof attrs.mimeType === "string" ? attrs.mimeType : "",
      url: safeUrl,
    };
  }

  if (Array.isArray(record.marks)) {
    out.marks = record.marks
      .map((mark) => {
        if (!mark || typeof mark !== "object") return null;
        const m = mark as Record<string, unknown>;
        if (m.type === "link" && m.attrs && typeof m.attrs === "object") {
          const href = (m.attrs as Record<string, unknown>).href;
          const safeHref = typeof href === "string" ? sanitizeSafeUrl(href) : null;
          if (!safeHref) return null;
          return { ...m, attrs: { ...(m.attrs as Record<string, unknown>), href: safeHref } };
        }
        if (m.type === "textStyle" && m.attrs && typeof m.attrs === "object") {
          const rawColor = (m.attrs as Record<string, unknown>).color;
          const safeColor =
            typeof rawColor === "string" && HEX_COLOR_REGEX.test(rawColor.trim())
              ? rawColor.trim()
              : null;
          return { ...m, attrs: safeColor ? { color: safeColor } : {} };
        }
        return m;
      })
      .filter((m): m is Record<string, unknown> => m !== null);
  }

  if (Array.isArray(record.content)) {
    out.content = record.content
      .map(sanitizeNode)
      .filter((child): child is Record<string, unknown> => child !== null);
  }

  return out;
}

function sanitizeSvgCssText(css: string): string {
  // Preserve internal url(#marker-id) used by Mermaid connectors while blocking external url(), @import, and legacy expressions.
  return css
    .replace(/@import\b[^;]*;?/gi, "")
    .replace(/expression\s*\([^)]*\)/gi, "")
    .replace(/(?:javascript|vbscript)\s*:/gi, "")
    .replace(/url\(\s*(?!["']?#)[^)]*\)/gi, "none");
}

function stripSvgRegexFallback(rawSvg: string): string {
  let current = rawSvg;
  for (let pass = 0; pass < 3; pass += 1) {
    const next = current
      .replace(
        /<(?:script|foreignObject|iframe|object|embed|applet|meta|link|base|form|animate|animateTransform|animateMotion|set|handler|listener)\b[^>]*>[\s\S]*?<\/(?:script|foreignObject|iframe|object|embed|applet|meta|link|base|form|animate|animateTransform|animateMotion|set|handler|listener)\s*>/gi,
        ""
      )
      .replace(
        /<(?:script|foreignObject|iframe|object|embed|applet|meta|link|base|form|input|button|textarea|animate|animateTransform|animateMotion|set|handler|listener)\b[^>]*\/?>/gi,
        ""
      )
      .replace(
        /(?:^|[\s/])on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|`[^`]*`|[^\s>]+)/gi,
        " "
      )
      .replace(
        /(?:^|[\s/])(?:xlink:)?(?:href|src)\s*=\s*(?:"\s*(?:javascript|vbscript|data)[^"]*"|'\s*(?:javascript|vbscript|data)[^']*'|`[^`]*`|(?:javascript|vbscript|data)[^\s>]*)/gi,
        " "
      );
    if (next === current) break;
    current = next;
  }
  return current.replace(
    /<style\b[^>]*>([\s\S]*?)<\/style>/gi,
    (_, css: string) => `<style>${sanitizeSvgCssText(css)}</style>`
  );
}

export function sanitizeSvgMarkup(rawSvg: string): string {
  if (!rawSvg || typeof rawSvg !== "string") return "";

  if (typeof DOMParser !== "undefined" && typeof XMLSerializer !== "undefined") {
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(rawSvg, "image/svg+xml");
      const parserError = doc.querySelector("parsererror");
      const root = doc.documentElement;

      if (!parserError && root && root.tagName.toLowerCase() === "svg") {
        const walkAndClean = (el: Element) => {
          for (const child of Array.from(el.children)) {
            const tag = child.tagName.toLowerCase();
            if (FORBIDDEN_SVG_TAGS.has(tag)) {
              child.remove();
              continue;
            }
            if (tag === "style") {
              child.textContent = sanitizeSvgCssText(child.textContent ?? "");
            }
            for (const attr of Array.from(child.attributes)) {
              const nameLower = attr.name.toLowerCase();
              const val = attr.value.trim();
              if (nameLower.startsWith("on")) {
                child.removeAttribute(attr.name);
                continue;
              }
              if (nameLower === "style") {
                const cleanedStyle = sanitizeSvgCssText(val);
                if (cleanedStyle !== val) {
                  child.setAttribute(attr.name, cleanedStyle);
                }
                continue;
              }
              if (
                nameLower === "href" ||
                nameLower === "xlink:href" ||
                nameLower === "src"
              ) {
                const isLocalRef = LOCAL_SVG_FRAGMENT_REGEX.test(val);
                if (tag === "use") {
                  if (!isLocalRef) child.removeAttribute(attr.name);
                } else if (!isLocalRef && !sanitizeImageUrl(val)) {
                  child.removeAttribute(attr.name);
                }
              }
            }
            walkAndClean(child);
          }
        };

        for (const attr of Array.from(root.attributes)) {
          if (attr.name.toLowerCase().startsWith("on")) {
            root.removeAttribute(attr.name);
          } else if (attr.name.toLowerCase() === "style") {
            root.setAttribute(attr.name, sanitizeSvgCssText(attr.value));
          }
        }
        walkAndClean(root);
        return new XMLSerializer().serializeToString(root);
      }
    } catch {
      // Fall through to regex sanitizer if XML parsing fails.
    }
  }

  return stripSvgRegexFallback(rawSvg);
}

export function sanitizeEditorBlock(raw: unknown): EditorBlock | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const b = raw as Record<string, unknown>;
  if (typeof b.id !== "string" || typeof b.type !== "string") return null;

  const block: EditorBlock = { ...(b as unknown as EditorBlock) };
  if (block.type === "image") {
    const rawItems = Array.isArray(block.images) ? block.images : [];
    const sanitizedItems = rawItems
      .slice(0, 4)
      .map((rawItem) => {
        if (!rawItem || typeof rawItem !== "object") return null;
        const rec = rawItem as unknown as Record<string, unknown>;
        const itemFileId = sanitizeDriveFileId(rec.fileId);
        const itemSafeSrc =
          typeof rec.src === "string" ? sanitizeImageUrl(rec.src) : null;
        if (!itemSafeSrc && !itemFileId) return null;
        const rawW = typeof rec.width === "string" ? rec.width.trim() : "";
        const itemWidth = /^\d+(?:\.\d+)?%$/.test(rawW) ? rawW : "100%";
        return {
          id: typeof rec.id === "string" && rec.id ? rec.id : crypto.randomUUID(),
          fileId: itemFileId,
          src:
            itemSafeSrc ??
            `https://lh3.googleusercontent.com/d/${itemFileId}=w1600`,
          alt: typeof rec.alt === "string" ? rec.alt : "Gambar",
          caption: typeof rec.caption === "string" ? rec.caption : "",
          width: itemWidth,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);

    const safeBlockFileId = sanitizeDriveFileId(block.fileId);
    block.fileId = safeBlockFileId;
    const safeSrc = typeof block.src === "string" ? sanitizeImageUrl(block.src) : null;
    const hasPlaceholderLabel =
      (typeof block.caption === "string" && block.caption.trim().length > 0) ||
      (typeof block.alt === "string" && block.alt.trim().length > 0);
    if (sanitizedItems.length === 0 && !safeSrc && !safeBlockFileId && !hasPlaceholderLabel) {
      return null;
    }

    if (sanitizedItems.length > 0) {
      block.images = sanitizedItems;
      block.src = sanitizedItems[0]!.src;
      block.fileId = sanitizedItems[0]!.fileId;
    } else {
      block.images = undefined;
      block.src =
        safeSrc ??
        (safeBlockFileId ? `https://lh3.googleusercontent.com/d/${safeBlockFileId}=w1600` : "");
    }

    const rawWidth = typeof block.width === "string" ? block.width.trim() : "";
    block.width = /^\d+(?:\.\d+)?(?:%|px)$/.test(rawWidth) ? rawWidth : "100%";
    block.align =
      block.align === "left" || block.align === "right" ? block.align : "center";
    block.gridMode =
      block.gridMode === "1" ||
      block.gridMode === "2" ||
      block.gridMode === "3" ||
      block.gridMode === "4"
        ? block.gridMode
        : "auto";
    block.rowHeight =
      typeof block.rowHeight === "number" && Number.isFinite(block.rowHeight)
        ? Math.max(140, Math.min(420, Math.round(block.rowHeight)))
        : 220;
    block.verticalAlign =
      block.verticalAlign === "center" || block.verticalAlign === "bottom"
        ? block.verticalAlign
        : "top";
    block.aspect =
      block.aspect === "landscape" || block.aspect === "portrait" ? block.aspect : "auto";
    block.layout = block.layout === "half" ? "half" : "single";
    block.customHeight =
      typeof block.customHeight === "number" &&
      Number.isFinite(block.customHeight) &&
      block.customHeight >= 80 &&
      block.customHeight <= 1200
        ? Math.round(block.customHeight)
        : null;
    block.offsetX =
      typeof block.offsetX === "number" && Number.isFinite(block.offsetX)
        ? Math.max(-400, Math.min(400, Math.round(block.offsetX)))
        : 0;
    block.offsetY =
      typeof block.offsetY === "number" && Number.isFinite(block.offsetY)
        ? Math.max(-300, Math.min(300, Math.round(block.offsetY)))
        : 0;
    const rawPos = typeof block.objectPosition === "string" ? block.objectPosition.trim() : "";
    block.objectPosition = /^\d{1,3}%\s+\d{1,3}%$/.test(rawPos) ? rawPos : "50% 50%";
  }
  if (block.type === "codeBlock") {
    block.language = typeof block.language === "string" ? block.language : "";
    block.code = typeof block.code === "string" ? block.code : "";
    block.wrap = Boolean(block.wrap);
  }
  if (block.type === "multiPlatformConfig") {
    block.wrap = Boolean(block.wrap);
  }
  if (block.type === "callout") {
    const validIcon =
      block.icon === "info" ||
      block.icon === "lightbulb" ||
      block.icon === "alert" ||
      block.icon === "check"
        ? block.icon
        : "info";
    block.icon = validIcon;
    block.calloutTheme =
      block.calloutTheme === "info" ||
      block.calloutTheme === "tips" ||
      block.calloutTheme === "warning" ||
      block.calloutTheme === "important"
        ? block.calloutTheme
        : validIcon === "alert"
          ? "warning"
          : validIcon === "check" || validIcon === "lightbulb"
            ? "tips"
            : "info";
    block.text = typeof block.text === "string" ? block.text : "";
  }
  if (block.type === "toggle") {
    block.summary = typeof block.summary === "string" ? block.summary : "";
    block.text = typeof block.text === "string" ? block.text : "";
    block.open = block.open !== false;
  }
  if (block.type === "todo") {
    block.items = Array.isArray(block.items)
      ? block.items
          .filter((item) => item && typeof item === "object")
          .map((item) => {
            const rec = item as unknown as Record<string, unknown>;
            return {
              id: typeof rec.id === "string" && rec.id ? rec.id : crypto.randomUUID(),
              text: typeof rec.text === "string" ? rec.text : "",
              checked: Boolean(rec.checked),
            };
          })
      : [];
  }
  if (block.type === "labStep") {
    block.title = typeof block.title === "string" ? block.title : "";
    block.text = typeof block.text === "string" ? block.text : "";
  }
  if (block.type === "driveAttachment") {
    const safeUrl = typeof block.url === "string" ? sanitizeSafeUrl(block.url) : null;
    if (!safeUrl) return null;
    block.url = safeUrl;
    block.fileId = sanitizeDriveFileId(block.fileId);
  }
  if (block.type === "video") {
    if (typeof block.url === "string" && block.url.trim()) {
      block.url = normalizeAndSanitizeUrl(block.url) ?? "";
    }
    block.videoOrientation =
      block.videoOrientation === "portrait" ? "portrait" : "landscape";
    block.align =
      block.align === "left" || block.align === "right" ? block.align : "center";
  }
  if (block.type === "table") {
    if (Array.isArray(block.rows)) {
      block.rows = block.rows
        .slice(0, MAX_TABLE_ROWS)
        .filter((r) => Array.isArray(r))
        .map((r) =>
          r
            .slice(0, MAX_TABLE_COLS)
            .map((cell) =>
              capText(typeof cell === "string" ? cell : String(cell ?? ""), MAX_TABLE_CELL_LEN)
            )
        );
    } else {
      block.rows = [["Kolom 1", "Kolom 2"], ["", ""]];
    }
    if (Array.isArray(block.colWidths)) {
      block.colWidths = block.colWidths
        .slice(0, MAX_TABLE_COLS)
        .map((w) =>
          typeof w === "number" && Number.isFinite(w) && w > 0 ? Math.round(w) : 160
        );
    }
    block.customHeight =
      typeof block.customHeight === "number" &&
      Number.isFinite(block.customHeight) &&
      block.customHeight >= 100 &&
      block.customHeight <= 1600
        ? Math.round(block.customHeight)
        : null;
    block.tableScale =
      block.tableScale === 85 || block.tableScale === 75 || block.tableScale === 65
        ? block.tableScale
        : 100;
    block.tableLayoutMode =
      block.tableLayoutMode === "autoFit" ||
      block.tableLayoutMode === "equal" ||
      block.tableLayoutMode === "compact"
        ? block.tableLayoutMode
        : "default";
  }
  if (block.type === "ipTable") {
    if (Array.isArray(block.rows)) {
      block.rows = block.rows
        .slice(0, MAX_TABLE_ROWS)
        .filter((r) => Array.isArray(r))
        .map((r) =>
          r
            .slice(0, MAX_TABLE_COLS)
            .map((cell) =>
              capText(typeof cell === "string" ? cell : String(cell ?? ""), MAX_TABLE_CELL_LEN)
            )
        );
    }
    if (Array.isArray(block.colWidths)) {
      block.colWidths = block.colWidths
        .slice(0, MAX_TABLE_COLS)
        .map((w) =>
          typeof w === "number" && Number.isFinite(w) && w > 0 ? Math.round(w) : 140
        );
    }
    block.ipTableMode =
      block.ipTableMode === "ipv6" || block.ipTableMode === "dual"
        ? block.ipTableMode
        : "ipv4";
    block.customHeight =
      typeof block.customHeight === "number" &&
      Number.isFinite(block.customHeight) &&
      block.customHeight >= 100 &&
      block.customHeight <= 1600
        ? Math.round(block.customHeight)
        : null;
    block.tableScale =
      block.tableScale === 85 || block.tableScale === 75 || block.tableScale === 65
        ? block.tableScale
        : 100;
    block.tableLayoutMode =
      block.tableLayoutMode === "autoFit" ||
      block.tableLayoutMode === "equal" ||
      block.tableLayoutMode === "compact"
        ? block.tableLayoutMode
        : "default";
  }
  if (block.type === "diffComparison") {
    const rawDiff =
      block.diffData && typeof block.diffData === "object"
        ? (block.diffData as unknown as Record<string, unknown>)
        : {};
    block.diffData = {
      syntax: typeof rawDiff.syntax === "string" ? rawDiff.syntax : "cisco",
      wrongTitle:
        typeof rawDiff.wrongTitle === "string"
          ? rawDiff.wrongTitle
          : "Konfigurasi Salah / Error",
      wrongCode: typeof rawDiff.wrongCode === "string" ? rawDiff.wrongCode : "",
      wrongNote: typeof rawDiff.wrongNote === "string" ? rawDiff.wrongNote : "",
      rightTitle:
        typeof rawDiff.rightTitle === "string"
          ? rawDiff.rightTitle
          : "Konfigurasi Benar / Solusi",
      rightCode: typeof rawDiff.rightCode === "string" ? rawDiff.rightCode : "",
      rightNote: typeof rawDiff.rightNote === "string" ? rawDiff.rightNote : "",
    };
  }
  if (block.type === "asciiArt") {
    const rawAscii =
      block.asciiData && typeof block.asciiData === "object"
        ? (block.asciiData as unknown as Record<string, unknown>)
        : {};
    block.asciiData = {
      title: typeof rawAscii.title === "string" ? rawAscii.title : "Banner / Simbol",
      mode: rawAscii.mode === "grid" ? "grid" : "banner",
      size:
        rawAscii.size === "sm" || rawAscii.size === "lg" ? rawAscii.size : "md",
      align: rawAscii.align === "center" ? "center" : "left",
      content: typeof rawAscii.content === "string" ? rawAscii.content : "",
    };
  }
  if (block.type === "diagnosticChecklist") {
    block.diagnosticTitle =
      typeof block.diagnosticTitle === "string"
        ? block.diagnosticTitle
        : "Checklist Troubleshooting";
    block.diagnosticSteps = Array.isArray(block.diagnosticSteps)
      ? block.diagnosticSteps
          .filter((s) => s && typeof s === "object")
          .map((s) => {
            const rec = s as unknown as Record<string, unknown>;
            return {
              id: typeof rec.id === "string" ? rec.id : crypto.randomUUID(),
              layer: typeof rec.layer === "string" ? rec.layer : "",
              title: typeof rec.title === "string" ? rec.title : "",
              command: typeof rec.command === "string" ? rec.command : "",
            };
          })
      : [];
  }
  if (block.type === "multiPlatformConfig") {
    const rawPlat =
      block.platforms && typeof block.platforms === "object"
        ? (block.platforms as unknown as Record<string, unknown>)
        : {};
    block.platforms = {
      cisco: typeof rawPlat.cisco === "string" ? rawPlat.cisco : "",
      mikrotik: typeof rawPlat.mikrotik === "string" ? rawPlat.mikrotik : "",
      linux: typeof rawPlat.linux === "string" ? rawPlat.linux : "",
    };
  }
  if (block.type === "mikrotikWinbox") {
    const rawMk =
      block.mikrotikData && typeof block.mikrotikData === "object"
        ? (block.mikrotikData as unknown as Record<string, unknown>)
        : {};
    const rawParams = Array.isArray(rawMk.params) ? rawMk.params : [];
    block.mikrotikData = {
      title: capText(rawMk.title, MAX_MIKROTIK_FIELD_LEN),
      winboxPath: capText(rawMk.winboxPath, MAX_MIKROTIK_FIELD_LEN),
      params: rawParams
        .slice(0, MAX_MIKROTIK_PARAMS)
        .filter((row) => row && typeof row === "object")
        .map((row) => {
          const rec = row as Record<string, unknown>;
          const rawTab = capText(rec.tab, MAX_MIKROTIK_FIELD_LEN).trim();
          return {
            id: typeof rec.id === "string" && rec.id ? rec.id : crypto.randomUUID(),
            field: capText(rec.field, MAX_MIKROTIK_FIELD_LEN),
            value: capText(rec.value, MAX_MIKROTIK_FIELD_LEN),
            ...(rawTab ? { tab: rawTab } : {}),
          };
        }),
      cliCommand: capText(rawMk.cliCommand, MAX_MIKROTIK_CLI_LEN),
    };
  }
  if (block.type === "bookmark") {
    if (typeof block.url === "string" && block.url.trim()) {
      const safeUrl = normalizeAndSanitizeUrl(block.url);
      block.url = safeUrl ?? "";
    }
    if (typeof block.favicon === "string" && block.favicon.trim()) {
      block.favicon = sanitizeImageUrl(block.favicon) ?? undefined;
    } else {
      block.favicon = undefined;
    }
  }
  return block;
}

export function sanitizeEditorBlocksArray(raw: unknown[]): EditorBlock[] {
  return raw
    .slice(0, MAX_EDITOR_BLOCKS)
    .map(sanitizeEditorBlock)
    .filter((item): item is EditorBlock => item !== null);
}

export function sanitizeTiptapDocument(value: unknown): TiptapDocument {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { type: "doc", content: [], blocks: [] };
  }

  const doc = value as Record<string, unknown>;
  if (doc.type !== "doc") {
    return { type: "doc", content: [], blocks: [] };
  }

  const sanitizedBlocks = Array.isArray(doc.blocks)
    ? sanitizeEditorBlocksArray(doc.blocks)
    : undefined;

  const content = Array.isArray(doc.content)
    ? doc.content
        .map(sanitizeNode)
        .filter((child): child is Record<string, unknown> => child !== null)
    : [];

  const result: TiptapDocument = {
    type: "doc",
    content: sanitizedBlocks !== undefined ? [] : content,
    ...(sanitizedBlocks !== undefined ? { blocks: sanitizedBlocks } : {}),
  };

  if (doc.meta && typeof doc.meta === "object" && !Array.isArray(doc.meta)) {
    const rawMeta = doc.meta as Record<string, unknown>;
    const viewMode =
      rawMeta.view_mode === "document" ||
      rawMeta.view_mode === "kanban" ||
      rawMeta.view_mode === "table" ||
      rawMeta.view_mode === "calendar"
        ? rawMeta.view_mode
        : undefined;
    const kanbanStatus =
      rawMeta.kanban_status === "todo" ||
      rawMeta.kanban_status === "doing" ||
      rawMeta.kanban_status === "done"
        ? rawMeta.kanban_status
        : undefined;
    const difficulty =
      rawMeta.difficulty === "Easy" ||
      rawMeta.difficulty === "Medium" ||
      rawMeta.difficulty === "Hard"
        ? rawMeta.difficulty
        : undefined;
    const isSection = rawMeta.is_section === true ? true : undefined;
    const isFolder = rawMeta.is_folder === true ? true : undefined;
    const isPublic =
      typeof rawMeta.is_public === "boolean" ? rawMeta.is_public : undefined;
    const visibility =
      rawMeta.visibility === "public" ||
      rawMeta.visibility === "private" ||
      rawMeta.visibility === "pin"
        ? rawMeta.visibility
        : undefined;
    const hasPin =
      typeof rawMeta.has_pin === "boolean" ? rawMeta.has_pin : undefined;
    const sectionId =
      typeof rawMeta.section_id === "string" && rawMeta.section_id.trim()
        ? rawMeta.section_id.trim().slice(0, 64)
        : undefined;
    const groupSectionId =
      typeof rawMeta.group_section_id === "string" && rawMeta.group_section_id.trim()
        ? rawMeta.group_section_id.trim().slice(0, 64)
        : undefined;
    const contentSections = Array.isArray(rawMeta.content_sections)
      ? rawMeta.content_sections
          .slice(0, 60)
          .map((item) => {
            if (!item || typeof item !== "object") return null;
            const rec = item as Record<string, unknown>;
            const id = typeof rec.id === "string" ? rec.id.trim().slice(0, 64) : "";
            const title =
              typeof rec.title === "string" ? rec.title.trim().slice(0, 120) : "";
            return id && title ? { id, title } : null;
          })
          .filter((item): item is { id: string; title: string } => item !== null)
      : undefined;

    if (
      viewMode ||
      kanbanStatus ||
      difficulty ||
      isSection ||
      isFolder ||
      isPublic !== undefined ||
      visibility !== undefined ||
      hasPin !== undefined ||
      sectionId ||
      groupSectionId ||
      (contentSections && contentSections.length > 0)
    ) {
      result.meta = {
        ...(viewMode ? { view_mode: viewMode } : {}),
        ...(kanbanStatus ? { kanban_status: kanbanStatus } : {}),
        ...(difficulty ? { difficulty } : {}),
        ...(isSection ? { is_section: true } : {}),
        ...(isFolder ? { is_folder: true } : {}),
        ...(isPublic !== undefined ? { is_public: isPublic } : {}),
        ...(visibility !== undefined ? { visibility } : {}),
        ...(hasPin !== undefined ? { has_pin: hasPin } : {}),
        ...(sectionId ? { section_id: sectionId } : {}),
        ...(groupSectionId ? { group_section_id: groupSectionId } : {}),
        ...(contentSections && contentSections.length > 0
          ? { content_sections: contentSections }
          : {}),
      };
    }
  }

  return result;
}
