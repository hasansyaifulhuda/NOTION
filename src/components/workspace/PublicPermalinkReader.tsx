"use client";

import { useRouter } from "next/navigation";
import type { WorkspacePage } from "@/types/workspace";
import { PublicReaderShell } from "@/components/workspace/PublicReaderShell";

interface PublicPermalinkReaderProps {
  initialPublicPages: WorkspacePage[];
  initialActivePageId: string;
  slug: string;
}

export function PublicPermalinkReader({
  initialPublicPages,
  initialActivePageId,
  slug,
}: PublicPermalinkReaderProps) {
  const router = useRouter();

  return (
    <PublicReaderShell
      initialPublicPages={initialPublicPages}
      initialActivePageId={initialActivePageId}
      onAdminAuthenticated={() => {
        router.push(`/?page=${encodeURIComponent(slug)}`);
      }}
    />
  );
}
