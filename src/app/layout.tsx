import { TopControls } from "@/components/layout/top-controls";
import { StageMount } from "@/components/three/stage-mount";
import { ToastProvider } from "@/components/ui/toast";
import { StageDirectorProvider } from "@/features/spin/stage-director-context";
import { I18nProvider } from "@/lib/i18n/context";
import { QualityTierProvider } from "@/lib/perf/quality-tier";
import type { Metadata, Viewport } from "next";
import { Galada, Inter, JetBrains_Mono, Manrope, Outfit } from "next/font/google";
import type { ReactNode } from "react";
import "@/styles/tokens.css";

const fontMain = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans",
  display: "swap",
});

const fontHeading = Galada({
  subsets: ["latin"],
  weight: ["400"],
  variable: "--font-heading",
  display: "swap",
});

const fontNav = Manrope({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-nav",
  display: "swap",
});

const fontDisplay = Outfit({
  subsets: ["latin"],
  weight: ["400", "600", "700", "900"],
  variable: "--font-display",
  display: "swap",
});

const fontMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Spin the Wheel — Interactive 3D Prize Platform",
  description: "Interactive 3D event prize wheel and verified Winners Board.",
};

export const viewport: Viewport = {
  themeColor: "#06131C",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

interface RootLayoutProps {
  children: ReactNode;
}

export default function RootLayout({ children }: RootLayoutProps) {
  return (
    <html
      lang="en"
      className={`${fontMain.variable} ${fontHeading.variable} ${fontNav.variable} ${fontDisplay.variable} ${fontMono.variable}`}
    >
      <body className="h-dvh w-full overflow-hidden font-sans antialiased selection:bg-[#fbcfe8] selection:text-[#011d17]">
        <QualityTierProvider>
          <I18nProvider>
            <ToastProvider>
              <StageDirectorProvider>
                <StageMount presetId="studio-default" />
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
