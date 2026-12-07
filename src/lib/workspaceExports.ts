import {
  blocksToMarkdown,
  blocksToMikrotikRsc,
  parseBlocksFromPage,
} from "@/lib/markdownSerializer";
import type { WorkspacePage } from "@/types/workspace";

export function downloadTextFile(
  filename: string,
  content: string,
  mimeType = "text/plain"
): void {
  const blob = new Blob([content], { type: `${mimeType};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export async function copyPageShareLink(
  page: WorkspacePage,
  readOnlyShare = true
): Promise<boolean> {
  if (typeof window === "undefined") return false;
  const url = new URL(window.location.href);
  url.searchParams.set("page", page.slug);
  if (readOnlyShare) {
    url.searchParams.set("share", "1");
  } else {
    url.searchParams.delete("share");
  }
  await navigator.clipboard.writeText(url.toString());
  return true;
}

export function exportPageMikrotikRscFile(source: WorkspacePage): void {
  const script = blocksToMikrotikRsc(source.title, parseBlocksFromPage(source));
  downloadTextFile(`${source.slug}.rsc`, script, "text/plain");
}

export function exportPageMarkdownFile(source: WorkspacePage): void {
  const md = blocksToMarkdown(source.title, parseBlocksFromPage(source));
  downloadTextFile(`${source.slug}.md`, md, "text/markdown");
}
