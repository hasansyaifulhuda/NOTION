import { WorkspaceShell } from "@/components/WorkspaceShell";
import { loadPublicPageSummaries } from "@/lib/server/publicPages";
import type { WorkspacePage } from "@/types/workspace";

export const revalidate = 60;

export default async function HomePage() {
  let initialPublicPages: WorkspacePage[] = [];
  try {
    initialPublicPages = await loadPublicPageSummaries(3000);
  } catch {
    initialPublicPages = [];
  }

  return <WorkspaceShell initialPublicPages={initialPublicPages} />;
}
