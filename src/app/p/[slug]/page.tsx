import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  blocksToPlainText,
  parseBlocksFromPage,
  stripInlineMarkup,
} from "@/lib/markdownSerializer";
import { buildDriveImageUrls, normalizeBlockImages } from "@/lib/pageHierarchy";
import {
  loadPublicPageByKey,
  loadPublicPageSummaries,
} from "@/lib/server/publicPages";
import { PublicPermalinkReader } from "@/components/workspace/PublicPermalinkReader";

export const revalidate = 60;

interface PublicPageRouteProps {
  params: Promise<{ slug: string }>;
}

function buildExcerpt(page: NonNullable<Awaited<ReturnType<typeof loadPublicPageByKey>>>): string {
  const blocks = parseBlocksFromPage(page);
  const plain =
    blocks.length > 0
      ? blocksToPlainText(blocks)
      : stripInlineMarkup(page.content_md || "");
  const collapsed = plain.replace(/\s+/g, " ").trim();
  if (!collapsed) {
    return `Catatan teknis CLOUDNOTE: ${page.title}`;
  }
  return collapsed.length > 160 ? `${collapsed.slice(0, 157)}...` : collapsed;
}

function findFirstPublicImage(
  page: NonNullable<Awaited<ReturnType<typeof loadPublicPageByKey>>>
): string | null {
  if (page.cover_url && (page.cover_url.startsWith("/") || page.cover_url.startsWith("https://"))) {
    return page.cover_url;
  }
  for (const block of parseBlocksFromPage(page)) {
    if (block.type !== "image") continue;
    for (const img of normalizeBlockImages(block)) {
      const url = buildDriveImageUrls(img.fileId, img.src).primary;
      if (url && (url.startsWith("/api/media/") || url.startsWith("https://"))) {
        return url;
      }
    }
  }
  return null;
}

export async function generateMetadata({
  params,
}: PublicPageRouteProps): Promise<Metadata> {
  const { slug } = await params;
  const page = await loadPublicPageByKey({ slug, timeoutMs: 4000 });
  if (!page) {
    return {
      title: "Halaman Tidak Ditemukan - CLOUDNOTE",
      robots: { index: false, follow: false },
    };
  }

  const description = buildExcerpt(page);
  const ogImage = findFirstPublicImage(page);
  const pagePath = `/p/${encodeURIComponent(page.slug)}`;

  return {
    title: `${page.title} - CLOUDNOTE`,
    description,
    alternates: { canonical: pagePath },
    openGraph: {
      type: "article",
      locale: "id_ID",
      url: pagePath,
      siteName: "CLOUDNOTE",
      title: page.title,
      description,
      ...(ogImage ? { images: [{ url: ogImage, alt: page.title }] } : {}),
    },
    twitter: {
      card: ogImage ? "summary_large_image" : "summary",
      title: page.title,
      description,
      ...(ogImage ? { images: [ogImage] } : {}),
    },
    robots: {
      index: true,
      follow: true,
    },
  };
}

export default async function PublicPageRoute({ params }: PublicPageRouteProps) {
  const { slug } = await params;
  const [page, summaries] = await Promise.all([
    loadPublicPageByKey({ slug, timeoutMs: 5000 }),
    loadPublicPageSummaries(5000),
  ]);

  if (!page) {
    notFound();
  }

  const hasEntry = summaries.some((item) => item.id === page.id);
  const mergedPages = hasEntry
    ? summaries.map((item) => (item.id === page.id ? page : item))
    : [page, ...summaries];

  return (
    <PublicPermalinkReader
      initialPublicPages={mergedPages}
      initialActivePageId={page.id}
      slug={page.slug}
    />
  );
}
