"use client";

import { Button } from "@/components/ui/button";
import { playUiTap } from "@/lib/audio/sound-effects";
import { useI18n } from "@/lib/i18n/context";
import { Globe, Volume2, VolumeX } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

const MUTE_STORAGE_KEY = "stw_muted";

/**
 * Persistent top control bar for EN ⇄ FIL language toggle and audio mute toggle.
 * Displays "EN" when the active language is English, and "FIL" when set to Filipino.
 */
export function TopControls() {
  const pathname = usePathname();
  const { locale, messages, toggleLocale } = useI18n();
  const [muted, setMuted] = useState(false);

  useEffect(() => {
    try {
      setMuted(window.localStorage.getItem(MUTE_STORAGE_KEY) === "1");
    } catch {
      // Ignore storage errors
    }
  }, []);

  if (pathname?.startsWith("/admin")) {
    return null;
  }

  const handleToggleLanguage = () => {
    playUiTap();
    toggleLocale();
  };

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    try {
      window.localStorage.setItem(MUTE_STORAGE_KEY, next ? "1" : "0");
    } catch {
      // Ignore storage errors
    }
  };

  return (
    <header className="fixed top-3 right-3 z-30 flex items-center gap-1.5 sm:top-4 sm:right-6 sm:gap-2">
      <Button
        variant="pill"
        size="sm"
        onClick={handleToggleLanguage}
        aria-label={`Current language: ${locale.toUpperCase()}. Click to switch language.`}
        className="font-bold tracking-wider"
      >
        <Globe className="h-3.5 w-3.5 text-[var(--color-accent-gold)]" aria-hidden="true" />
        <span>{locale === "en" ? "EN" : "FIL"}</span>
      </Button>

      <Button
        variant="pill"
        size="icon"
        onClick={handleToggleMute}
        aria-label={muted ? messages.common.unmute : messages.common.mute}
        aria-pressed={muted}
      >
        {muted ? (
          <VolumeX className="h-4 w-4 text-[var(--color-text-muted)]" aria-hidden="true" />
        ) : (
          <Volume2 className="h-4 w-4 text-[var(--color-accent-gold)]" aria-hidden="true" />
        )}
      </Button>
    </header>
  );
}
