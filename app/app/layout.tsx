import { AdminProvider } from "@/context/AdminContext";
import { AppProviders } from "@/components/app/AppProviders";
import { AppShell } from "@/components/app/AppShell";
import type { ReactNode } from "react";

export default function AppSectionLayout({ children }: { children: ReactNode }) {
  return (
    <AppProviders>
      <AdminProvider><AppShell>{children}</AppShell></AdminProvider>
    </AppProviders>
  );
}
