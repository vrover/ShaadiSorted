import { SiteHeader } from "@/components/layout/site-header";

// Presentation only. Future server services must verify sessions and wedding
// membership on every protected operation, including direct Server Component reads.
export default function PlanningLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <>
      <SiteHeader area="Planning" />
      <main id="main-content" className="workspace">{children}</main>
    </>
  );
}
