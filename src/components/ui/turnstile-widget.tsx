"use client";

import { useEffect, useRef } from "react";

const TURNSTILE_SCRIPT_ID = "cf-turnstile-api-script";
const TURNSTILE_SCRIPT_SRC =
  "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
const TURNSTILE_TEST_SITE_KEY = "1x00000000000000000000AA";

interface TurnstileApi {
  render: (
    container: HTMLElement,
    options: {
      sitekey: string;
      theme?: "light" | "dark" | "auto";
      appearance?: "always" | "execute" | "interaction-only";
      callback?: (token: string) => void;
      "expired-callback"?: () => void;
      "error-callback"?: () => void;
    },
  ) => string;
  remove: (widgetId: string) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

export interface TurnstileWidgetProps {
  /** Invoked when Cloudflare Turnstile issues a one-time verification token. */
  onVerify: (token: string) => void;
  /** Invoked when a previously issued token expires. */
  onExpire?: () => void;
  /** Invoked when Cloudflare Turnstile fails to initialize (e.g. hostname mismatch). */
  onError?: () => void;
  /** Widget display mode. */
  appearance?: "always" | "execute" | "interaction-only";
  /** Optional className for container placement. */
  className?: string;
}

/**
 * Lightweight zero-dependency Cloudflare Turnstile wrapper (~1 KB) mounted on the guest Confirm & Stage steps.
 */
export function TurnstileWidget({
  onVerify,
  onExpire,
  onError,
  appearance = "interaction-only",
  className,
}: TurnstileWidgetProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const onVerifyRef = useRef(onVerify);
  const onExpireRef = useRef(onExpire);
  const onErrorRef = useRef(onError);
  onVerifyRef.current = onVerify;
  onExpireRef.current = onExpire;
  onErrorRef.current = onError;

  useEffect(() => {
    const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim() || TURNSTILE_TEST_SITE_KEY;

    // When offline or using Cloudflare's official test key without network, emit test token cleanly
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      if (siteKey === TURNSTILE_TEST_SITE_KEY) {
        onVerifyRef.current("XXXX.DUMMY.TOKEN.XXXX");
      }
      return;
    }

    let widgetId: string | null = null;
    let cancelled = false;

    const mountWidget = () => {
      if (cancelled || !containerRef.current || !window.turnstile) {
        return;
      }
      widgetId = window.turnstile.render(containerRef.current, {
        sitekey: siteKey,
        theme: "dark",
        appearance,
        callback: (token) => onVerifyRef.current(token),
        "expired-callback": () => onExpireRef.current?.(),
        "error-callback": () => {
          if (siteKey === TURNSTILE_TEST_SITE_KEY) {
            onVerifyRef.current("XXXX.DUMMY.TOKEN.XXXX");
          } else {
            onExpireRef.current?.();
            onErrorRef.current?.();
          }
        },
      });
    };

    if (window.turnstile) {
      mountWidget();
    } else {
      let script = document.getElementById(TURNSTILE_SCRIPT_ID) as HTMLScriptElement | null;
      if (!script) {
        script = document.createElement("script");
        script.id = TURNSTILE_SCRIPT_ID;
        script.src = TURNSTILE_SCRIPT_SRC;
        script.async = true;
        script.defer = true;
        document.head.appendChild(script);
      }
      const handleLoad = () => mountWidget();
      const handleError = () => {
        if (siteKey === TURNSTILE_TEST_SITE_KEY) {
          onVerifyRef.current("XXXX.DUMMY.TOKEN.XXXX");
        }
      };
      script.addEventListener("load", handleLoad);
      script.addEventListener("error", handleError);

      return () => {
        cancelled = true;
        script?.removeEventListener("load", handleLoad);
        script?.removeEventListener("error", handleError);
        if (widgetId && window.turnstile) {
          window.turnstile.remove(widgetId);
        }
      };
    }

    return () => {
      cancelled = true;
      if (widgetId && window.turnstile) {
        window.turnstile.remove(widgetId);
      }
    };
  }, [appearance]);

  return <div ref={containerRef} className={className} />;
}
