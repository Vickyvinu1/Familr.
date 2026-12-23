import type { Metadata, Viewport } from "next";
import "@fontsource-variable/lora/wght.css";
import "@fontsource-variable/dm-sans/wght.css";
import "./globals.css";
import { FamilrProvider } from "@/components/familr-provider";
import { DemoBar } from "@/components/demo-bar";
import { GuideBar } from "@/components/guide-bar";
import { SiteHeader, TabBar } from "@/components/navigation";

export const metadata: Metadata = {
  title: { default: "familr: find your familiar", template: "%s | familr" },
  description: "Find a routine, a place and people you’d like to see again in Bengaluru. Go alone or join in.",
  robots: { index: false },
};
export const viewport: Viewport = { themeColor: "#F8F6F1" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN">
      <body>
        <a className="skip-link" href="#main">Skip to main content</a>
        <FamilrProvider>
          <DemoBar />
          <SiteHeader />
          <GuideBar />
          <main id="main" tabIndex={-1}>{children}</main>
          <TabBar />
        </FamilrProvider>
      </body>
    </html>
  );
}
