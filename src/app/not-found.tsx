import { FoundationPanel } from "@/components/layout/foundation-panel";
import { SiteHeader } from "@/components/layout/site-header";

export default function NotFound() {
  return (
    <>
      <SiteHeader area="Welcome" />
      <main id="main-content" className="workspace">
        <FoundationPanel
          eyebrow="Page not found"
          title="This page isn’t here."
          description="The address may be incorrect, or this page may not be available yet."
        />
      </main>
    </>
  );
}
