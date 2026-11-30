"use client";

import { Button } from "@/components/ui/button";
import { FieldValidationMessage } from "@/components/ui/field-validation-message";
import { GuestPreloader, hasPreloaderBeenDismissed } from "@/components/ui/guest-preloader";
import { useStageDirector } from "@/features/spin/stage-director-context";
import { playUiTap } from "@/lib/audio/sound-effects";
import { useI18n } from "@/lib/i18n/context";
import { formatInviteCode, normalizeInviteCode } from "@/lib/security/invite-code";
import { ArrowRight, Compass, KeyRound, ShieldCheck, Trophy } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useState } from "react";

function extractCodeFromInput(raw: string): string {
  const trimmed = raw.trim();
  const urlMatch = /\/s\/([a-zA-Z0-9\-\s]+)/i.exec(trimmed);
  const candidate = urlMatch?.[1] ?? trimmed;
  return formatInviteCode(candidate);
}

/**
 * Invite-only entry gate rendered on `/` when a guest opens the app directly
 * without a `/s/[code]` invite link. Accepts either a raw code or a full pasted URL.
 */
export function InviteCodeGate() {
  const router = useRouter();
  const { locale, messages } = useI18n();
  const { skyPalette, eventConfig, setMode } = useStageDirector();

  const [codeInput, setCodeInput] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isNavigating, setIsNavigating] = useState(false);
  const [showPreloader, setShowPreloader] = useState(() => !hasPreloaderBeenDismissed());

  useEffect(() => {
    setMode("backdrop");
  }, [setMode]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    playUiTap();
    const formatted = extractCodeFromInput(codeInput);
    const normalized = normalizeInviteCode(formatted);
    if (normalized.length < 4) {
      setErrorMsg(messages.invite.codeRequiredError);
      return;
    }
    setErrorMsg(null);
    setIsNavigating(true);
    router.push(`/s/${encodeURIComponent(formatted)}`);
  };

  const eventTitle = eventConfig?.content.title[locale] || messages.intro.greetingDefault;
  const eventSubtitle = eventConfig?.content.subtitle[locale] || messages.invite.gateSubtitle;

  return (
    <>
      {showPreloader && (
        <GuestPreloader
          onBegin={() => {
            playUiTap();
            setShowPreloader(false);
          }}
        />
      )}
      <section className="mx-auto flex h-dvh w-full max-w-7xl flex-col justify-between overflow-hidden px-3.5 pt-2.5 pb-4 sm:px-8 sm:pt-4 sm:pb-6">
        {/* Minimal App Bar */}
        <header className="flex shrink-0 items-center justify-between gap-2 pr-[88px] sm:pr-28">
          <div className="flex min-w-0 items-center gap-2">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/20 bg-black/35 text-[var(--color-accent-gold)] backdrop-blur-md sm:h-9 sm:w-9">
              <Compass className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-xs font-bold tracking-tight text-white sm:text-sm">
                {messages.common.appName}
              </p>
              <p className="truncate text-[9px] font-semibold tracking-widest text-[var(--color-accent-gold)] uppercase sm:text-[10px]">
                {messages.invite.gateBadge} • {skyPalette.label}
              </p>
            </div>
          </div>
        </header>

        {/* Center / Right Split Gate Card */}
        <div className="relative my-auto flex min-h-0 w-full flex-1 items-center justify-center lg:justify-end">
          <div className="w-full max-w-md rounded-3xl border border-white/20 bg-[var(--color-surface-glass)] p-5 shadow-2xl backdrop-blur-2xl sm:p-7">
            <div className="mb-4 inline-flex items-center gap-1.5 rounded-full border border-[var(--color-accent-gold)]/40 bg-black/40 px-3 py-1 text-[10px] font-bold tracking-widest text-[var(--color-accent-gold)] uppercase">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{messages.invite.gateBadge}</span>
            </div>

            <h1 className="text-xl font-extrabold tracking-tight text-white sm:text-2xl">
              {eventTitle}
            </h1>
            <p className="mt-1.5 text-xs leading-relaxed text-white/75">{eventSubtitle}</p>

            <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="guest-invite-code-input"
                  className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-white/90"
                >
                  <KeyRound className="h-3.5 w-3.5 text-[var(--color-accent-gold)]" />
                  <span>{messages.invite.codeLabel}</span>
                </label>

                <input
                  id="guest-invite-code-input"
                  type="text"
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  value={codeInput}
                  onChange={(e) => {
                    const next = e.target.value;
                    if (next.includes("/s/")) {
                      setCodeInput(extractCodeFromInput(next));
                    } else {
                      setCodeInput(next.toUpperCase());
                    }
                    if (errorMsg) setErrorMsg(null);
                  }}
                  placeholder={messages.invite.codePlaceholder}
                  aria-invalid={Boolean(errorMsg)}
                  aria-describedby={errorMsg ? "guest-invite-code-err" : undefined}
                  className={`h-11 w-full rounded-xl border px-3.5 font-mono text-sm font-bold tracking-widest uppercase transition-colors focus:outline-none ${
                    errorMsg
                      ? "border-rose-500/90 bg-rose-950/35 text-rose-100 placeholder:text-rose-300/40 ring-1 ring-rose-500/35"
                      : "border-white/20 bg-black/45 text-white placeholder:text-white/35 focus:border-[var(--color-accent-gold)]"
                  }`}
                />

                <FieldValidationMessage id="guest-invite-code-err" message={errorMsg} />
              </div>

              <div className="flex flex-col gap-2.5">
                <Button type="submit" variant="primary" size="lg" fullWidth loading={isNavigating}>
                  <span>{isNavigating ? "Entering" : messages.invite.enterCta}</span>
                  {!isNavigating && <ArrowRight className="h-4 w-4 shrink-0" />}
                </Button>

                <Button variant="secondary" size="md" fullWidth asChild>
                  <Link href="/wall">
                    <Trophy className="h-4 w-4 shrink-0 text-[var(--color-accent-gold)]" />
                    <span>{messages.wall.title}</span>
                  </Link>
                </Button>
              </div>
            </form>
          </div>
        </div>

        {/* Subtle footer spacer */}
        <div className="h-2 shrink-0" aria-hidden="true" />
      </section>
    </>
  );
}
