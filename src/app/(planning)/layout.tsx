import { PlanningShell } from "@/components/layout/planning-shell";
import { AccountUnavailable, planningRead } from "@/modules/auth/planning-page";
import { readWeddingCreationContext } from "@/modules/weddings/create-service";
import { Suspense } from "react";
import { WorkspaceLoading } from "@/components/layout/workspace-loading";

// Presentation only: each page service independently checks current access.
async function AuthenticatedPlanningLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const context = await planningRead(readWeddingCreationContext);
  if (!context) return <main id="main-content" className="workspace"><AccountUnavailable /></main>;
  return <PlanningShell name={context.user.displayName}>{children}</PlanningShell>;
}

export default function PlanningLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <Suspense fallback={<main id="main-content" className="workspace"><WorkspaceLoading /></main>}>
    <AuthenticatedPlanningLayout>{children}</AuthenticatedPlanningLayout>
  </Suspense>;
}
