import type { Metadata, Viewport } from "next";
import { RegisterServiceWorker } from "@/components/RegisterServiceWorker";
import "./globals.css";

export const metadata: Metadata = {
  title: "Workspace EC4U – Morning Meeting",
  description: "Daily morning meeting task updates for every EC4You team.",
  applicationName: "Workspace EC4U",
  // iPhone "Add to Home Screen": open full screen, with this name under the icon.
  appleWebApp: { capable: true, title: "EC4U", statusBarStyle: "default" },
  formatDetection: { telephone: false },
  // Next emits the standard "mobile-web-app-capable"; older iOS versions only read the Apple one.
  other: { "apple-mobile-web-app-capable": "yes" },
};

export const viewport: Viewport = {
  themeColor: "#f6f8fc",
  // Use the whole screen on phones with a notch; the layout adds safe-area padding.
  viewportFit: "cover",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Outfit:wght@300;400;500&display=swap" />
      </head>
      {/* suppressHydrationWarning: browser extensions (e.g. ColorZilla's cz-shortcut-listen) inject attributes on <body> before React hydrates */}
      <body suppressHydrationWarning>
        {children}
        <RegisterServiceWorker />
      </body>
    </html>
  );
}
