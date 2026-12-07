"use client";

import dynamic from "next/dynamic";
import type { AuthState } from "@/lib/auth";
import type { WorkspacePage } from "@/types/workspace";
import { ChunkErrorBoundary } from "@/components/ChunkErrorBoundary";

const AdminLoginModal = dynamic(
  () => import("@/components/AdminLoginModal").then((m) => m.AdminLoginModal),
  { ssr: false }
);
const CommandPalette = dynamic(
  () => import("@/components/CommandPalette").then((m) => m.CommandPalette),
  { ssr: false }
);
const NetworkToolsModal = dynamic(
  () => import("@/components/tools/NetworkToolsModal").then((m) => m.NetworkToolsModal),
  { ssr: false }
);
const SidePeekDrawer = dynamic(
  () => import("@/components/SidePeekDrawer").then((m) => m.SidePeekDrawer),
  { ssr: false }
);
const TopPillToast = dynamic(
  () => import("@/components/TopPillToast").then((m) => m.TopPillToast),
  { ssr: false }
);

interface PublicModalsLazyProps {
  contentPages: WorkspacePage[];
  sidePeekPage: WorkspacePage | null;
  sidePeekChildPages: WorkspacePage[];
  loginModalOpen: boolean;
  commandOpen: boolean;
  toolsModalOpen: boolean;
  syncMessage: string | null;
  onDismissSyncMessage: () => void;
  onNavigatePage: (id: string) => void;
  onSetSidePeekPage: (page: WorkspacePage | null) => void;
  onCloseLogin: () => void;
  onAuthenticated: (state: AuthState) => void;
  onCloseCommand: () => void;
  onCloseTools: () => void;
}

export function PublicModalsLazy({
  contentPages,
  sidePeekPage,
  sidePeekChildPages,
  loginModalOpen,
  commandOpen,
  toolsModalOpen,
  syncMessage,
  onDismissSyncMessage,
  onNavigatePage,
  onSetSidePeekPage,
  onCloseLogin,
  onAuthenticated,
  onCloseCommand,
  onCloseTools,
}: PublicModalsLazyProps) {
  return (
    <ChunkErrorBoundary>
      {sidePeekPage && (
        <SidePeekDrawer
          page={sidePeekPage}
          childPages={sidePeekChildPages}
          allPages={contentPages}
          onClose={() => onSetSidePeekPage(null)}
          onOpenFull={(id) => onNavigatePage(id)}
          onPeekPage={(nextPage) => onSetSidePeekPage(nextPage)}
        />
      )}

      {commandOpen && (
        <CommandPalette
          open={commandOpen}
          pages={contentPages}
          onClose={onCloseCommand}
          onSelectPage={(pageId) => {
            onCloseCommand();
            onNavigatePage(pageId);
          }}
        />
      )}

      {toolsModalOpen && (
        <NetworkToolsModal open={toolsModalOpen} onClose={onCloseTools} />
      )}

      {loginModalOpen && (
        <AdminLoginModal
          open={loginModalOpen}
          onClose={onCloseLogin}
          onAuthenticated={onAuthenticated}
        />
      )}

      {syncMessage && (
        <TopPillToast message={syncMessage} onDismiss={onDismissSyncMessage} />
      )}
    </ChunkErrorBoundary>
  );
}
