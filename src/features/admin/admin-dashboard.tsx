"use client";

import { Button } from "@/components/ui/button";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { type DropdownOption, DropdownSelect } from "@/components/ui/dropdown";
import { FloatingBottomNav } from "@/components/ui/floating-bottom-nav";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { type NavigationItem, SculptedSidebar } from "@/components/ui/sculpted-sidebar";
import { StatusBadge } from "@/components/ui/status-badge";
import { useToast } from "@/components/ui/toast";
import { WorkspaceTopBar } from "@/components/ui/workspace-top-bar";
import {
  type AdminDashboardSnapshot,
  fetchAdminDashboardAction,
  getAdminAuthStatusAction,
  sendAdminOtpAction,
  signOutAdminAction,
  verifyAdminOtpAction,
  verifyAdminPasscodeAction,
} from "@/features/admin/actions";
import { AdminPreloader } from "@/features/admin/admin-preloader";
import { AnalyticsPanel } from "@/features/admin/analytics-panel";
import { CreateEventModal } from "@/features/admin/create-event-modal";
import { EventHistoryModal } from "@/features/admin/event-history-modal";
import { EventPrizesPanel } from "@/features/admin/event-prizes-panel";
import { INVITE_SESSION_CODES_KEY, InvitesQrPanel } from "@/features/admin/invites-qr-panel";
import { ParticipantsPayoutPanel } from "@/features/admin/participants-payout-panel";
import { SettingsSecurityPanel } from "@/features/admin/settings-security-panel";
import type { DynamicEventConfig } from "@/features/spin/server-store";
import { playUiTap } from "@/lib/audio/sound-effects";
import { formatPesos } from "@/lib/format";
import type { AdminAuthMode } from "@/lib/security/admin-session";
import { useRealtimeWall } from "@/lib/supabase/use-realtime-wall";
import {
  ArrowLeft,
  BarChart3,
  CalendarRange,
  History,
  KeyRound,
  Lock,
  Mail,
  Plus,
  QrCode,
  Settings,
  ShieldCheck,
  Sliders,
  Users,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import { type FormEvent, useCallback, useEffect, useRef, useState } from "react";

type AdminTab = "analytics" | "event-prizes" | "invites" | "participants" | "settings";

const CMS_THEME_STORAGE_KEY = "stw_cms_flavor_theme";
const SELECTED_EVENT_STORAGE_KEY = "stw_admin_selected_event_id";
const ADMIN_AUTH_CHANNEL = "stw-admin-auth";
const ADMIN_AUTH_SYNC_KEY = "stw_admin_auth_sync";

function broadcastAdminAuthEvent(eventType: "authenticated" | "signed-out"): void {
  if (typeof window === "undefined") {
    return;
  }
  const payload = { type: eventType, at: Date.now() };
  try {
    if ("BroadcastChannel" in window) {
      const channel = new BroadcastChannel(ADMIN_AUTH_CHANNEL);
      channel.postMessage(payload);
      channel.close();
    }
  } catch {
    // Ignore unsupported BroadcastChannel contexts
  }
  try {
    window.localStorage.setItem(ADMIN_AUTH_SYNC_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota / private mode errors
  }
}

/**
 * Full-Width Real-Time Admin Studio (`/admin`):
 * - Server-verified Admin auth (Supabase Email OTP + `admins` allowlist when configured, or signed `httpOnly` cookie locally)
 * - Real-time snapshot diffing + Supabase Realtime subscription so background sync never causes header flicker
 * - Viewport uses reusable `<ScrollArea />`, `<WorkspaceTopBar />`, `<SculptedSidebar />`, `<FloatingBottomNav />`
 */
export function AdminDashboard() {
  const { toast } = useToast();
  const [authMode, setAuthMode] = useState<AdminAuthMode>("local-passcode");
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [adminEmailDisplay, setAdminEmailDisplay] = useState<string | null>(null);

  const [passcode, setPasscode] = useState("");
  const [otpEmail, setOtpEmail] = useState("");
  const [otpToken, setOtpToken] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);

  const [activeTab, setActiveTab] = useState<AdminTab>("analytics");
  const [globalSearch, setGlobalSearch] = useState("");
  const [isBlueTheme, setIsBlueTheme] = useState(false);
  const [isLockConfirmOpen, setIsLockConfirmOpen] = useState(false);
  const [isCreateEventOpen, setIsCreateEventOpen] = useState(false);
  const [isEventHistoryOpen, setIsEventHistoryOpen] = useState(false);
  const [selectedEventId, setSelectedEventId] = useState<string | undefined>(undefined);
  const selectedEventIdRef = useRef<string | undefined>(undefined);
  const [snapshot, setSnapshot] = useState<AdminDashboardSnapshot | null>(null);
  const lastSnapshotJsonRef = useRef<string>("");

  const loadSnapshot = useCallback(async (overrideEventId?: string) => {
    const targetId = overrideEventId ?? selectedEventIdRef.current;
    const res = await fetchAdminDashboardAction(targetId);
    if (res.ok) {
      const resolvedId = res.data.event.id || undefined;
      if (resolvedId && resolvedId !== selectedEventIdRef.current) {
        selectedEventIdRef.current = resolvedId;
        setSelectedEventId(resolvedId);
        try {
          window.sessionStorage.setItem(SELECTED_EVENT_STORAGE_KEY, resolvedId);
        } catch {
          // Ignore storage errors
        }
      }
      const nextJson = JSON.stringify(res.data);
      if (nextJson !== lastSnapshotJsonRef.current) {
        lastSnapshotJsonRef.current = nextJson;
        setSnapshot(res.data);
      }
      return;
    }
    // Session expired or revoked server-side
    lastSnapshotJsonRef.current = "";
    setIsUnlocked(false);
    setSnapshot(null);
  }, []);

  const handleSelectEvent = useCallback(
    async (eventId: string) => {
      playUiTap();
      selectedEventIdRef.current = eventId;
      setSelectedEventId(eventId);
      try {
        window.sessionStorage.setItem(SELECTED_EVENT_STORAGE_KEY, eventId);
      } catch {
        // Ignore storage errors
      }
      lastSnapshotJsonRef.current = "";
      await loadSnapshot(eventId);
    },
    [loadSnapshot],
  );

  const handleEventCreated = useCallback(
    async (created: DynamicEventConfig) => {
      await handleSelectEvent(created.id);
      toast(`Created event "${created.content.title.en}". Ready to configure wedges & invites!`);
    },
    [handleSelectEvent, toast],
  );

  useEffect(() => {
    try {
      const savedTheme = window.localStorage.getItem(CMS_THEME_STORAGE_KEY);
      if (savedTheme === "blue") {
        setIsBlueTheme(true);
      }
      const savedEventId = window.sessionStorage.getItem(SELECTED_EVENT_STORAGE_KEY);
      if (savedEventId) {
        selectedEventIdRef.current = savedEventId;
        setSelectedEventId(savedEventId);
      }
    } catch {
      // Ignore storage errors
    }

    const params = new URLSearchParams(window.location.search);
    const callbackErr = params.get("authError");
    if (callbackErr === "expired") {
      setAuthError(
        "That sign-in link has expired or was already used. Request a fresh link below.",
      );
      window.history.replaceState({}, "", "/admin");
    } else if (callbackErr === "unauthorized") {
      setAuthError("This email account is not in the authorized admins allowlist.");
      window.history.replaceState({}, "", "/admin");
    }

    void (async () => {
      const res = await getAdminAuthStatusAction();
      if (res.ok) {
        setAuthMode(res.data.mode);
        setAdminEmailDisplay(res.data.email);
        if (res.data.authenticated) {
          setIsUnlocked(true);
          broadcastAdminAuthEvent("authenticated");
          await loadSnapshot();
        }
      }
      setIsCheckingAuth(false);
    })();
  }, [loadSnapshot]);

  // Cross-tab auth synchronization: if you click a Magic Link in Gmail (which opens a new tab),
  // this original `/admin` tab automatically detects the new session and unlocks into the Studio.
  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const syncSessionFromServer = () => {
      void getAdminAuthStatusAction().then((res) => {
        if (!res.ok) {
          return;
        }
        setAuthMode(res.data.mode);
        setAdminEmailDisplay(res.data.email);
        if (res.data.authenticated && !isUnlocked) {
          setOtpSent(false);
          setOtpToken("");
          setAuthError(null);
          setIsUnlocked(true);
          void loadSnapshot();
        } else if (!res.data.authenticated && isUnlocked) {
          lastSnapshotJsonRef.current = "";
          setIsUnlocked(false);
          setSnapshot(null);
        }
      });
    };

    let channel: BroadcastChannel | null = null;
    try {
      if ("BroadcastChannel" in window) {
        channel = new BroadcastChannel(ADMIN_AUTH_CHANNEL);
        channel.onmessage = () => {
          syncSessionFromServer();
        };
      }
    } catch {
      // Ignore BroadcastChannel errors
    }

    const handleStorage = (event: StorageEvent) => {
      if (event.key === ADMIN_AUTH_SYNC_KEY) {
        syncSessionFromServer();
      }
    };
    const handleVisibilityOrFocus = () => {
      if (!isUnlocked && document.visibilityState === "visible") {
        syncSessionFromServer();
      }
    };

    window.addEventListener("storage", handleStorage);
    window.addEventListener("focus", handleVisibilityOrFocus);
    document.addEventListener("visibilitychange", handleVisibilityOrFocus);

    const pollInterval =
      !isUnlocked && otpSent
        ? window.setInterval(() => {
            if (document.visibilityState === "visible") {
              syncSessionFromServer();
            }
          }, 2500)
        : null;

    return () => {
      channel?.close();
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener("focus", handleVisibilityOrFocus);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
      if (pollInterval !== null) {
        window.clearInterval(pollInterval);
      }
    };
  }, [isUnlocked, otpSent, loadSnapshot]);

  // Real-time push updates when Supabase Realtime is active
  useRealtimeWall(() => {
    void loadSnapshot();
  }, isUnlocked);

  // Real-time background sync without unnecessary React re-renders
  useEffect(() => {
    if (!isUnlocked) {
      return;
    }
    const onFocus = () => {
      void loadSnapshot();
    };
    window.addEventListener("focus", onFocus);

    const interval = window.setInterval(() => {
      if (typeof document !== "undefined" && !document.hidden) {
        void loadSnapshot();
      }
    }, 4000);

    return () => {
      window.removeEventListener("focus", onFocus);
      window.clearInterval(interval);
    };
  }, [isUnlocked, loadSnapshot]);

  const handleSelectTheme = (nextBlue: boolean) => {
    setIsBlueTheme(nextBlue);
    try {
      window.localStorage.setItem(CMS_THEME_STORAGE_KEY, nextBlue ? "blue" : "classic");
    } catch {
      // Ignore storage errors
    }
    toast(
      nextBlue
        ? "Switched Admin Studio backdrop to Zero Sapphire-Blue."
        : "Switched Admin Studio backdrop to Classic Emerald-Teal.",
    );
  };

  const handleUnlockSubmit = async (e: FormEvent) => {
    e.preventDefault();
    playUiTap();
    setAuthError(null);

    if (authMode === "supabase") {
      if (!otpSent) {
        if (!otpEmail.trim()) {
          setAuthError("Please enter your allowlisted admin email address.");
          return;
        }
        setIsVerifying(true);
        const res = await sendAdminOtpAction(otpEmail);
        setIsVerifying(false);
        if (!res.ok) {
          setAuthError(res.error);
          return;
        }
        setOtpSent(true);
        toast("Sign-in code & magic link sent! Check your inbox.");
        return;
      }

      if (!otpToken.trim()) {
        setAuthError("Please enter the verification code from your email.");
        return;
      }
      setIsVerifying(true);
      const res = await verifyAdminOtpAction({ email: otpEmail, token: otpToken });
      setIsVerifying(false);
      if (!res.ok) {
        setAuthError(res.error);
        return;
      }
      setAdminEmailDisplay(otpEmail.trim());
      setOtpToken("");
      setOtpSent(false);
      setIsUnlocked(true);
      broadcastAdminAuthEvent("authenticated");
      void loadSnapshot();
      return;
    }

    if (!passcode.trim()) {
      setAuthError("Please enter the organizer passcode.");
      return;
    }
    setIsVerifying(true);
    const res = await verifyAdminPasscodeAction(passcode);
    setIsVerifying(false);

    if (!res.ok) {
      setAuthError(res.error);
      return;
    }

    setPasscode("");
    setAdminEmailDisplay("Local Organizer");
    setIsUnlocked(true);
    void loadSnapshot();
  };

  const handleResendOtp = async () => {
    if (!otpEmail.trim() || isResending) {
      return;
    }
    playUiTap();
    setAuthError(null);
    setIsResending(true);
    const res = await sendAdminOtpAction(otpEmail);
    setIsResending(false);
    if (!res.ok) {
      setAuthError(res.error);
      return;
    }
    toast("Fresh sign-in code & link sent to your inbox.");
  };

  const handleLockSession = async () => {
    playUiTap();
    setIsLockConfirmOpen(false);
    await signOutAdminAction();
    broadcastAdminAuthEvent("signed-out");
    try {
      window.sessionStorage.removeItem(INVITE_SESSION_CODES_KEY);
    } catch {
      // Ignore sessionStorage errors
    }
    lastSnapshotJsonRef.current = "";
    setIsUnlocked(false);
    setSnapshot(null);
    setOtpSent(false);
    setOtpToken("");
    toast({ message: "Admin session locked.", variant: "info" });
  };

  if (isCheckingAuth || (isUnlocked && !snapshot)) {
    return (
      <AdminPreloader
        variant="fullscreen"
        isBlueTheme={isBlueTheme}
        label={isCheckingAuth ? "Verifying Admin Session…" : "Loading Admin Studio…"}
        sublabel={
          isCheckingAuth
            ? "Checking secure organizer credentials"
            : "Loading events, prizes, invites & live data"
        }
      />
    );
  }

  if (!isUnlocked) {
    return (
      <section
        data-cms-theme={isBlueTheme ? "blue" : "classic"}
        className="prompt-radial-bg relative flex h-dvh w-full flex-col items-center justify-center overflow-hidden px-4 text-white"
      >
        <div className="relative z-10 w-full max-w-md rounded-[28px] border border-white/20 bg-white/[0.08] p-6 shadow-[0_8px_32px_rgba(0,0,0,0.25),inset_0_0_0_1px_rgba(255,255,255,0.1)] backdrop-blur-xl">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <p className="font-nav-manrope text-[10px] font-bold tracking-widest text-[#fbcfe8] uppercase">
                {authMode === "supabase" ? "SUPABASE ADMIN AUTH" : "ORGANIZER ACCESS"}
              </p>
              <h1 className="font-heading-galada mt-1 text-3xl text-white">Spin the Wheel</h1>
            </div>
            <Button variant="cmsPill" size="sm" asChild>
              <Link href="/">
                <ArrowLeft className="h-3.5 w-3.5 text-[#fbcfe8]" />
                <span>Stage</span>
              </Link>
            </Button>
          </div>

          {authMode === "supabase" ? (
            <>
              <p className="mb-4 text-xs leading-relaxed text-white/75">
                Sign in with an allowlisted organizer email to unlock{" "}
                <code className="font-mono-tech font-bold text-[#fbcfe8]">/admin</code>.
              </p>

              <form onSubmit={handleUnlockSubmit} noValidate className="space-y-4">
                <FormField
                  htmlFor="admin-route-email"
                  label="Admin Email"
                  error={!otpSent ? authError : null}
                  errorId="admin-route-email-err"
                >
                  <Input
                    id="admin-route-email"
                    type="email"
                    shape="pill"
                    icon={Mail}
                    value={otpEmail}
                    disabled={otpSent}
                    hasError={!otpSent && Boolean(authError)}
                    onChange={(e) => {
                      setOtpEmail(e.target.value);
                      if (authError) setAuthError(null);
                    }}
                    placeholder="organizer@example.com"
                  />
                </FormField>

                {otpSent && (
                  <>
                    <div className="rounded-2xl border border-emerald-300/25 bg-emerald-500/10 p-3.5 text-xs leading-relaxed text-emerald-100">
                      <p className="font-semibold text-white">Check your inbox</p>
                      <p className="mt-1 text-emerald-100/85">
                        Enter the <strong className="text-white">6-digit code</strong> below, or
                        click the <strong className="text-white">Sign in</strong> link in your email
                        — this tab will unlock automatically.
                      </p>
                    </div>

                    <FormField
                      htmlFor="admin-route-otp"
                      label="Verification Code"
                      error={authError}
                      errorId="admin-route-otp-err"
                    >
                      <Input
                        id="admin-route-otp"
                        type="text"
                        inputMode="numeric"
                        maxLength={8}
                        shape="pill"
                        icon={KeyRound}
                        value={otpToken}
                        hasError={Boolean(authError)}
                        onChange={(e) => {
                          setOtpToken(e.target.value.replace(/\D/g, "").slice(0, 8));
                          if (authError) setAuthError(null);
                        }}
                        placeholder="123456"
                        className="font-mono-tech tracking-widest"
                      />
                    </FormField>
                  </>
                )}

                <div className="flex flex-col gap-2">
                  <Button
                    type="submit"
                    variant="cmsPrimary"
                    size="lg"
                    fullWidth
                    disabled={isVerifying}
                  >
                    <ShieldCheck className="h-4 w-4 shrink-0" />
                    <span>
                      {isVerifying
                        ? otpSent
                          ? "Verifying Code…"
                          : "Sending Email…"
                        : otpSent
                          ? "Verify Code & Enter Studio"
                          : "Send Sign-In Code"}
                    </span>
                  </Button>

                  {otpSent && (
                    <div className="grid grid-cols-2 gap-2">
                      <Button
                        type="button"
                        variant="cmsPill"
                        size="sm"
                        fullWidth
                        disabled={isResending}
                        onClick={handleResendOtp}
                      >
                        {isResending ? "Resending…" : "Resend Email"}
                      </Button>
                      <Button
                        type="button"
                        variant="cmsPill"
                        size="sm"
                        fullWidth
                        onClick={() => {
                          setOtpSent(false);
                          setOtpToken("");
                          setAuthError(null);
                        }}
                      >
                        Change email
                      </Button>
                    </div>
                  )}
                </div>
              </form>
            </>
          ) : (
            <>
              <p className="mb-4 text-xs leading-relaxed text-white/75">
                Enter your organizer passcode to unlock the Admin Studio at{" "}
                <code className="font-mono-tech font-bold text-[#fbcfe8]">/admin</code>.
                <span className="mt-1 block font-mono-tech text-[11px] font-bold text-[#fbcfe8]">
                  Local dev mode (signed cookie) · Default passcode: 2026
                </span>
              </p>

              <form onSubmit={handleUnlockSubmit} noValidate className="space-y-4">
                <FormField
                  htmlFor="admin-route-passcode"
                  label="Organizer Passcode"
                  error={authError}
                  errorId="admin-route-passcode-err"
                >
                  <Input
                    id="admin-route-passcode"
                    type="password"
                    shape="pill"
                    icon={KeyRound}
                    value={passcode}
                    hasError={Boolean(authError)}
                    onChange={(e) => {
                      setPasscode(e.target.value);
                      if (authError) {
                        setAuthError(null);
                      }
                    }}
                    placeholder="Enter passcode (2026)"
                    aria-invalid={Boolean(authError)}
                    aria-describedby={authError ? "admin-route-passcode-err" : undefined}
                    className="font-mono-tech tracking-widest"
                  />
                </FormField>

                <Button
                  type="submit"
                  variant="cmsPrimary"
                  size="lg"
                  fullWidth
                  disabled={isVerifying}
                >
                  <ShieldCheck className="h-4 w-4 shrink-0" />
                  <span>{isVerifying ? "Verifying…" : "Enter Admin Studio"}</span>
                </Button>
              </form>
            </>
          )}
        </div>
      </section>
    );
  }

  const navItems: readonly NavigationItem<AdminTab>[] = [
    {
      id: "analytics",
      label: "Overview",
      shortLabel: "Overview",
      moduleCode: "STUDIO MODULE // 01",
      description: "Funnel conversion, prize pool telemetry & live participant activity",
      icon: BarChart3,
    },
    {
      id: "event-prizes",
      label: "Wheel Prizes",
      shortLabel: "Prizes",
      moduleCode: "STUDIO MODULE // 02",
      description: "Event copy, reward types, win chances & live 3D wheel segments",
      icon: Sliders,
      count: snapshot?.prizes.filter((p) => p.isActive).length,
    },
    {
      id: "invites",
      label: "Invite Links",
      shortLabel: "Invites",
      moduleCode: "STUDIO MODULE // 03",
      description: "High-entropy one-time invite links, expiration windows & printable QR cards",
      icon: QrCode,
      count: snapshot?.invites.length,
    },
    {
      id: "participants",
      label: "Payouts",
      shortLabel: "Payouts",
      moduleCode: "STUDIO MODULE // 04",
      description: "Verified winners, full GCash fulfillment numbers & transfer reference audit",
      icon: Users,
      count: snapshot?.participants.length,
    },
    {
      id: "settings",
      label: "System Settings",
      shortLabel: "Settings",
      moduleCode: "STUDIO MODULE // 05",
      description: "Account credentials, security guardrails, appearance theme & offline PWA",
      icon: Settings,
    },
  ];

  const activeNav = navItems.find((item) => item.id === activeTab) ?? navItems[0];
  const pendingPayoutCount = snapshot?.analytics.payoutCounts.pending ?? 0;
  const eventStatus = snapshot?.event.status.toUpperCase() ?? "LIVE";
  const budgetAwarded = snapshot?.analytics.budget.totalAwardedPhp ?? 0;
  const budgetCap = snapshot?.analytics.budget.budgetCapPhp ?? 10000;
  const budgetPct =
    budgetCap > 0 ? Math.min(100, Math.round((budgetAwarded / budgetCap) * 100)) : 0;

  return (
    <div
      data-cms-theme={isBlueTheme ? "blue" : "classic"}
      className="prompt-radial-bg flex h-dvh w-full flex-col overflow-hidden text-white"
    >
      {/* 1. CLEAN FULL-WIDTH TOP BAR */}
      <WorkspaceTopBar
        brandTitle="Spin the Wheel"
        searchQuery={globalSearch}
        onSearchChange={(q) => {
          setGlobalSearch(q);
          if (q.trim() && activeTab === "analytics") {
            const lower = q.toLowerCase();
            if (lower.startsWith("09") || lower.includes("gcash")) {
              setActiveTab("participants");
            }
          }
        }}
        notificationCount={pendingPayoutCount}
        onNotificationClick={() => setActiveTab("participants")}
        onOpenSettings={() => setActiveTab("settings")}
        organizerName={adminEmailDisplay ?? "LouValdellon"}
        onLockSession={() => setIsLockConfirmOpen(true)}
      />

      {/* 2. BODY AREA BELOW TOP BAR */}
      <div className="flex min-h-0 w-full flex-1 items-stretch overflow-hidden">
        {/* Vertically Centered, Single-Piece Combined Sculpted Left Rail */}
        <SculptedSidebar
          items={navItems}
          activeId={activeTab}
          onSelect={setActiveTab}
          footer={
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-nav-manrope flex items-center gap-1.5 font-semibold text-white/80">
                  <Wallet className="h-3.5 w-3.5 text-[#fbcfe8]" />
                  <span>Budget Used</span>
                </span>
                <span className="font-mono-tech font-bold text-[#fbcfe8]">{budgetPct}%</span>
              </div>

              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full rounded-full bg-[#fbcfe8] transition-all duration-300"
                  style={{ width: `${budgetPct}%` }}
                />
              </div>

              <p className="flex justify-between font-mono-tech text-[10px] text-white/65">
                <span>{formatPesos(budgetAwarded)}</span>
                <span>Cap {formatPesos(budgetCap)}</span>
              </p>
            </div>
          }
        />

        {/* Full-Width Responsive Main Canvas using Reusable <ScrollArea /> */}
        <ScrollArea
          maxHeightClass="h-full max-h-full"
          className={`min-h-0 min-w-0 flex-1 px-3.5 pt-4 pb-24 sm:px-7 lg:px-8 lg:pt-4 lg:pb-5 ${
            activeTab === "event-prizes"
              ? "lg:flex lg:flex-col lg:overflow-y-hidden"
              : activeTab === "invites"
                ? "xl:flex xl:flex-col xl:overflow-y-hidden"
                : ""
          }`}
        >
          {/* Module Header + Multi-Event Switcher */}
          <header className="mb-3 flex shrink-0 flex-wrap items-end justify-between gap-3 sm:mb-3.5">
            <div>
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-[#fbcfe8]" aria-hidden="true" />
                <span className="font-mono-tech text-[10px] font-bold tracking-[0.16em] text-[#fbcfe8] uppercase sm:text-[11px]">
                  {activeNav?.moduleCode ?? "STUDIO MODULE // 01"}
                </span>
                <StatusBadge variant={eventStatus === "LIVE" ? "success" : "warning"} dot>
                  {eventStatus}
                </StatusBadge>
              </div>

              <h1 className="font-heading-galada mt-1 text-2xl text-white sm:mt-1.5 sm:text-3xl">
                {activeNav?.label ?? "Overview"}
              </h1>

              <p className="mt-0.5 text-xs text-white/75">{activeNav?.description}</p>
            </div>

            {snapshot && (
              <div className="flex flex-wrap items-center gap-2">
                {snapshot.events.length > 0 && (
                  <div className="w-52 sm:w-60">
                    <DropdownSelect
                      size="sm"
                      icon={CalendarRange}
                      ariaLabel="Select active event"
                      value={selectedEventId ?? snapshot.event.id}
                      onChange={(nextId) => void handleSelectEvent(nextId)}
                      options={snapshot.events.map(
                        (ev): DropdownOption<string> => ({
                          value: ev.id,
                          label: ev.titleEn || "Untitled Event",
                          description: `${ev.status.toUpperCase()} · Cap ${formatPesos(ev.budgetCapPhp)} · ${ev.invitesCount} invites`,
                          badgeColor:
                            ev.status === "live"
                              ? "#10B981"
                              : ev.status === "ended"
                                ? "#F43F5E"
                                : ev.status === "paused"
                                  ? "#F59E0B"
                                  : "#38BDF8",
                        }),
                      )}
                    />
                  </div>
                )}

                <Button
                  variant="cmsPill"
                  size="sm"
                  onClick={() => {
                    playUiTap();
                    setIsEventHistoryOpen(true);
                  }}
                >
                  <History className="h-3.5 w-3.5 text-sky-300" />
                  <span>History ({snapshot.events.length})</span>
                </Button>

                <Button
                  variant="cmsPrimary"
                  size="sm"
                  onClick={() => {
                    playUiTap();
                    setIsCreateEventOpen(true);
                  }}
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>New Event</span>
                </Button>
              </div>
            )}
          </header>

          {snapshot && (
            <div
              className={`w-full ${
                activeTab === "event-prizes"
                  ? "lg:flex lg:min-h-0 lg:flex-1 lg:flex-col"
                  : activeTab === "invites"
                    ? "xl:flex xl:min-h-0 xl:flex-1 xl:flex-col"
                    : ""
              }`}
            >
              {activeTab === "analytics" && (
                <AnalyticsPanel
                  analytics={snapshot.analytics}
                  invites={snapshot.invites}
                  participants={snapshot.participants}
                  auditLogs={snapshot.auditLogs}
                  onNavigateTab={setActiveTab}
                />
              )}

              {activeTab === "event-prizes" && (
                <EventPrizesPanel
                  key={snapshot.event.id || "blank-event"}
                  event={snapshot.event}
                  prizes={snapshot.prizes}
                  onUpdated={() => loadSnapshot()}
                />
              )}

              {activeTab === "invites" && (
                <InvitesQrPanel
                  key={snapshot.event.id || "blank-invites"}
                  invites={snapshot.invites}
                  eventId={snapshot.event.id}
                  eventTitle={snapshot.event.content.title.en || "Spin the Wheel"}
                  globalSearch={globalSearch}
                  onUpdated={() => loadSnapshot()}
                />
              )}

              {activeTab === "participants" && (
                <ParticipantsPayoutPanel
                  participants={snapshot.participants}
                  globalSearch={globalSearch}
                  onUpdated={() => loadSnapshot()}
                />
              )}

              {activeTab === "settings" && (
                <SettingsSecurityPanel
                  event={snapshot.event}
                  invites={snapshot.invites}
                  participants={snapshot.participants}
                  auditLogs={snapshot.auditLogs}
                  isBlueTheme={isBlueTheme}
                  onSelectTheme={handleSelectTheme}
                  onLockSession={() => setIsLockConfirmOpen(true)}
                  onUpdated={() => loadSnapshot()}
                />
              )}
            </div>
          )}
        </ScrollArea>
      </div>

      {/* 3. MOBILE & TABLET FLOATING BOTTOM NAVIGATION (< lg) */}
      <FloatingBottomNav items={navItems} activeId={activeTab} onSelect={setActiveTab} />

      {/* CREATE EVENT & EVENT HISTORY MODALS */}
      <CreateEventModal
        open={isCreateEventOpen}
        onClose={() => setIsCreateEventOpen(false)}
        onCreated={handleEventCreated}
      />

      <EventHistoryModal
        open={isEventHistoryOpen}
        onClose={() => setIsEventHistoryOpen(false)}
        events={snapshot?.events ?? []}
        activeEventId={snapshot?.event.id ?? ""}
        onSelectEvent={(id) => void handleSelectEvent(id)}
        onCreateNew={() => setIsCreateEventOpen(true)}
      />

      {/* SESSION LOCK CONFIRMATION MODAL */}
      <ConfirmModal
        open={isLockConfirmOpen}
        onCancel={() => setIsLockConfirmOpen(false)}
        onConfirm={handleLockSession}
        title="Lock Admin Session"
        description="Lock the Admin Studio right now? You will need to re-enter your organizer passcode to unlock it again."
        icon={Lock}
        tone="danger"
        confirmLabel="Lock Session"
      />
    </div>
  );
}
