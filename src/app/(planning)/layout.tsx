import { PlanningShell } from "@/components/layout/planning-shell";
import { AccountUnavailable, planningRead } from "@/modules/auth/planning-page";
import { readWeddingCreationContext } from "@/modules/weddings/create-service";

// Presentation only: each page service independently checks current access.
export default async function PlanningLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const context = await planningRead(readWeddingCreationContext);
  if (!context) return <main id="main-content" className="workspace"><AccountUnavailable /></main>;
  return <PlanningShell name={context.user.displayName}>{children}</PlanningShell>;
}
