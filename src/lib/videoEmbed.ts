import { normalizeAndSanitizeUrl, sanitizeImageUrl } from "@/lib/sanitize";

export type VideoOrientation = "landscape" | "portrait";

export interface ParsedVideoSource {
  kind: "iframe" | "video";
  provider: "YouTube" | "TikTok" | "Instagram" | "Vimeo" | "Google Drive" | "Video";
  embedUrl: string;
  originalUrl: string;
  defaultOrientation: VideoOrientation;
}

const DIRECT_VIDEO_REGEX = /\.(?:mp4|webm|mov|mkv)(?:[?#].*)?$/i;

export function parseVideoSource(rawUrl: string): ParsedVideoSource | null {
  const safe = normalizeAndSanitizeUrl(rawUrl);
  if (!safe) return null;

  let parsed: URL;
  try {
    parsed = new URL(safe);
  } catch {
    return null;
  }

  const host = parsed.hostname.replace(/^www\./, "").toLowerCase();
  const path = parsed.pathname;

  // YouTube watch, shorts, embed, and youtu.be short links.
  if (
    host === "youtube.com" ||
    host === "m.youtube.com" ||
    host === "youtube-nocookie.com"
  ) {
    const shortsMatch = path.match(/^\/shorts\/([a-zA-Z0-9_-]{6,})/);
    if (shortsMatch?.[1]) {
      return {
        kind: "iframe",
        provider: "YouTube",
        embedUrl: `https://www.youtube-nocookie.com/embed/${shortsMatch[1]}?rel=0`,
        originalUrl: safe,
        defaultOrientation: "portrait",
      };
    }

    const embedMatch = path.match(/^\/embed\/([a-zA-Z0-9_-]{6,})/);
    const watchId = parsed.searchParams.get("v");
    const videoId = embedMatch?.[1] ?? (watchId && /^[a-zA-Z0-9_-]{6,}$/.test(watchId) ? watchId : null);
    if (videoId) {
      return {
        kind: "iframe",
        provider: "YouTube",
        embedUrl: `https://www.youtube-nocookie.com/embed/${videoId}?rel=0`,
        originalUrl: safe,
        defaultOrientation: "landscape",
      };
    }
  }

  if (host === "youtu.be") {
    const id = path.replace(/^\/+/, "").split("/")[0];
    if (id && /^[a-zA-Z0-9_-]{6,}$/.test(id)) {
      return {
        kind: "iframe",
        provider: "YouTube",
        embedUrl: `https://www.youtube-nocookie.com/embed/${id}?rel=0`,
        originalUrl: safe,
        defaultOrientation: "landscape",
      };
    }
  }

  // TikTok video URLs.
  if (host === "tiktok.com" || host === "m.tiktok.com") {
    const tiktokMatch = path.match(/\/video\/(\d+)/);
    if (tiktokMatch?.[1]) {
      return {
        kind: "iframe",
        provider: "TikTok",
        embedUrl: `https://www.tiktok.com/embed/v2/${tiktokMatch[1]}`,
        originalUrl: safe,
        defaultOrientation: "portrait",
      };
    }
  }

  // Instagram Reels, Posts, and TV.
  if (host === "instagram.com" || host === "m.instagram.com") {
    const igMatch = path.match(/^\/(reel|reels|p|tv)\/([a-zA-Z0-9_-]+)/);
    if (igMatch?.[1] && igMatch?.[2]) {
      const segment = igMatch[1] === "reels" ? "reel" : igMatch[1];
      return {
        kind: "iframe",
        provider: "Instagram",
        embedUrl: `https://www.instagram.com/${segment}/${igMatch[2]}/embed`,
        originalUrl: safe,
        defaultOrientation: "portrait",
      };
    }
  }

  // Vimeo.
  if (host === "vimeo.com" || host === "player.vimeo.com") {
    const vimeoMatch = path.match(/\/(?:video\/)?(\d{5,})/);
    if (vimeoMatch?.[1]) {
      return {
        kind: "iframe",
        provider: "Vimeo",
        embedUrl: `https://player.vimeo.com/video/${vimeoMatch[1]}`,
        originalUrl: safe,
        defaultOrientation: "landscape",
      };
    }
  }

  // Google Drive video preview.
  if (host === "drive.google.com") {
    const driveMatch = path.match(/\/d\/([a-zA-Z0-9_-]+)/);
    const idParam = parsed.searchParams.get("id");
    const fileId = driveMatch?.[1] ?? (idParam && /^[a-zA-Z0-9_-]+$/.test(idParam) ? idParam : null);
    if (fileId) {
      return {
        kind: "iframe",
        provider: "Google Drive",
        embedUrl: `https://drive.google.com/file/d/${fileId}/preview`,
        originalUrl: safe,
        defaultOrientation: "landscape",
      };
    }
  }

  // Direct HTML5 video files (.mp4, .webm, .mov, .mkv) restricted to https or safe root-relative paths.
  const safeDirectUrl = sanitizeImageUrl(safe);
  if (safeDirectUrl && DIRECT_VIDEO_REGEX.test(safeDirectUrl)) {
    return {
      kind: "video",
      provider: "Video",
      embedUrl: safeDirectUrl,
      originalUrl: safeDirectUrl,
      defaultOrientation: "landscape",
    };
  }

  return null;
}
