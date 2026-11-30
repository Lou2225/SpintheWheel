"use client";

import { Button } from "@/components/ui/button";
import { fetchPublicWallAction } from "@/features/spin/actions";
import type { PublicWallEntry } from "@/features/spin/server-store";
import { formatPesos } from "@/lib/format";
import { useI18n } from "@/lib/i18n/context";
import { useRealtimeWall } from "@/lib/supabase/use-realtime-wall";
import { ArrowLeft, Shield, Sparkles } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

/**
 * Public Winners Board (`/wall`): shows winners and their prizes with
 * RA 10173 masked GCash numbers (`0917 ••• ••67`), live-updated via Supabase Realtime.
 */
export function WinnersBoardView() {
  const { locale, messages } = useI18n();
  const [entries, setEntries] = useState<PublicWallEntry[]>([]);

  const loadWall = useCallback(() => {
    void fetchPublicWallAction().then((res) => {
      if (res.ok) {
        setEntries(res.data);
      }
    });
  }, []);

  useEffect(() => {
    loadWall();
  }, [loadWall]);

  useRealtimeWall(loadWall);

  const formatCurrency = (amount: number | null) =>
    amount === null ? "Mystery Tier" : formatPesos(amount);

  return (
    <section className="mx-auto flex w-full max-w-2xl flex-1 flex-col px-5 py-14">
      <div className="mb-6 flex items-center justify-between">
        <Button variant="pill" size="sm" asChild>
          <Link href="/">
            <ArrowLeft className="h-3.5 w-3.5 text-[var(--color-accent-gold)]" />
            <span>Spin Stage</span>
          </Link>
        </Button>

        <div className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--color-border-subtle)] bg-[var(--color-surface-glass)] px-3 text-[11px] text-[var(--color-accent-gold)] backdrop-blur-md">
          <Shield className="h-3.5 w-3.5" />
          <span>Privacy Masked</span>
        </div>
      </div>

      <div className="mb-6 text-center">
        <h1 className="text-3xl font-bold text-[var(--color-text-primary)] sm:text-4xl">
          {messages.wall.title}
        </h1>
        <p className="mt-1.5 text-sm text-[var(--color-text-muted)]">{messages.wall.subtitle}</p>
      </div>

      <div className="space-y-3">
        {entries.map((item) => (
          <article
            key={item.spinId}
            className="flex items-center justify-between rounded-2xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-glass)] px-5 py-4 shadow-lg backdrop-blur-xl"
          >
            <div className="flex items-center gap-3.5">
              <span
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[var(--color-border-subtle)]"
                style={{ backgroundColor: item.prizeColor }}
                aria-hidden="true"
              >
                <Sparkles className="h-4 w-4 text-[var(--color-text-primary)]" />
              </span>
              <div>
                <h2 className="text-sm font-bold text-[var(--color-text-primary)] sm:text-base">
                  {item.displayName}
                </h2>
                <p className="font-mono text-xs text-[var(--color-text-muted)]">
                  GCash: {item.gcashMasked}
                </p>
              </div>
            </div>

            <div className="text-right">
              <p className="text-base font-extrabold text-[var(--color-accent-gold)] sm:text-lg">
                {formatCurrency(item.amountPhp)}
              </p>
              <p className="text-xs text-[var(--color-text-muted)]">{item.prizeTierName[locale]}</p>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
