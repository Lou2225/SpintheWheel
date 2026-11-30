import { TopControls } from "@/components/layout/top-controls";
import { StageMount } from "@/components/three/stage-mount";
import { ToastProvider } from "@/components/ui/toast";
import { StageDirectorProvider } from "@/features/spin/stage-director-context";
import { I18nProvider } from "@/lib/i18n/context";
import { QualityTierProvider } from "@/lib/perf/quality-tier";
import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@/styles/tokens.css";

const GOOGLE_FONTS_STYLESHEET =
  "https://fonts.googleapis.com/css2?family=Galada&family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600;700&family=Manrope:wght@400;500;600;700;800&family=Outfit:wght@400;600;700;900&display=swap";

export const metadata: Metadata = {
  title: "Spin the Wheel — Interactive 3D Prize Platform",
  description: "Interactive 3D event prize wheel and verified Winners Board.",
};

export const viewport: Viewport = {
  themeColor: "#06131C",
  width: "device-width",
  initialScale: 1,
};

interface RootLayoutProps {
  children: ReactNode;
}

export default function RootLayout({ children }: RootLayoutProps) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link rel="stylesheet" href={GOOGLE_FONTS_STYLESHEET} />
      </head>
      <body className="h-dvh w-full overflow-hidden font-sans antialiased selection:bg-[#fbcfe8] selection:text-[#011d17]">
        <QualityTierProvider>
          <I18nProvider>
            <ToastProvider>
              <StageDirectorProvider>
                <StageMount />
                <TopControls />
                <main className="relative z-10 flex h-dvh w-full flex-col overflow-hidden">
                  {children}
                </main>
              </StageDirectorProvider>
            </ToastProvider>
          </I18nProvider>
        </QualityTierProvider>
      </body>
    </html>
  );
}
