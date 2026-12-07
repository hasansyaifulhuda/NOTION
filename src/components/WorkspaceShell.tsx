"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import {
  getCurrentAuthState,
  GUEST_STATE,
  type AuthState,
} from "@/lib/auth";
import type { WorkspacePage } from "@/types/workspace";
import { PublicReaderShell } from "@/components/workspace/PublicReaderShell";

const AdminWorkspaceShell = dynamic(
  () =>
    import("@/components/workspace/AdminWorkspaceShell").then(
      (m) => m.AdminWorkspaceShell
    ),
  { ssr: false }
);

interface WorkspaceShellProps {
  initialPublicPages?: WorkspacePage[];
}

export function WorkspaceShell({ initialPublicPages }: WorkspaceShellProps) {
  const [auth, setAuth] = useState<AuthState>(GUEST_STATE);

  useEffect(() => {
    let active = true;
    void getCurrentAuthState().then((nextAuth) => {
      if (active && nextAuth.role === "admin") {
        setAuth(nextAuth);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  if (auth.role === "admin") {
    return (
      <AdminWorkspaceShell
        initialAuth={auth}
        initialPages={initialPublicPages}
        onSignedOut={() => setAuth(GUEST_STATE)}
      />
    );
  }

  return (
    <PublicReaderShell
      initialPublicPages={initialPublicPages}
      onAdminAuthenticated={(nextAuth) => setAuth(nextAuth)}
    />
  );
}
