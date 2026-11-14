import { SiteHeader } from "@/components/layout/site-header";
import { AccountUnavailable, planningRead } from "@/modules/auth/planning-page";
import { readWeddingCreationContext } from "@/modules/weddings/create-service";

// Identity is used for presentation only. Each page's service independently
// checks its current session and, where applicable, wedding membership.
export default async function PlanningLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const context = await planningRead(readWeddingCreationContext);
  return (
    <>
      <SiteHeader area="Planning" signedInName={context?.user.displayName} />
      <main id="main-content" className="workspace">{context ? children : <AccountUnavailable />}</main>
    </>
  );
}
