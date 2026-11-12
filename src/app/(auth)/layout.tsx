import { SiteHeader } from "@/components/layout/site-header";

export default function AuthLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <>
      <SiteHeader area="Account" />
      <main id="main-content" className="workspace">{children}</main>
    </>
  );
}
