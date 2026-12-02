"use client";

import { BouncingDots } from "@/components/ui/bouncing-dots";
import { Button } from "@/components/ui/button";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { FloatingBottomNav } from "@/components/ui/floating-bottom-nav";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { type NavigationItem, SculptedSidebar } from "@/components/ui/sculpted-sidebar";
import { StatusBadge } from "@/components/ui/status-badge";
import { useToast } from "@/components/ui/toast";
import {
  type WorkspaceNotificationItem,
  type WorkspaceSearchSuggestion,
  WorkspaceTopBar,
} from "@/components/ui/workspace-top-bar";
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
import {
  EventWorkspacePanel,
  type EventWorkspaceTab,
} from "@/features/admin/event-workspace-panel";
import { EventsDirectoryPanel } from "@/features/admin/events-directory-panel";
import { INVITE_SESSION_CODES_KEY } from "@/features/admin/invites-qr-panel";
import {
  SettingsSecurityPanel,
  type SettingsSubPage,
} from "@/features/admin/settings-security-panel";
import type { DynamicEventConfig } from "@/features/spin/server-store";
import { playUiTap } from "@/lib/audio/sound-effects";
import { formatPesos } from "@/lib/format";
import { useReducedMotion } from "@/lib/perf/quality-tier";
import type { AdminAuthMode } from "@/lib/security/admin-session";
import { broadcastLiveSync } from "@/lib/supabase/live-sync";
import { useRealtimeAdmin } from "@/lib/supabase/use-realtime-admin";
import {
  ArrowLeft,
  BarChart3,
  CalendarRange,
  Database,
  Disc,
  KeyRound,
  Lock,
  Mail,
  Palette,
  Plus,
  QrCode,
  Send,
  Settings,
  ShieldCheck,
  Sliders,
  Sparkles,
  UserCheck,
  Wallet,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { type FormEvent, useCallback, useEffect, useRef, useState } from "react";

type AdminTab = "analytics" | "events" | "settings";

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
  const reducedMotion = useReducedMotion();
  const { toast } = useToast();
  const [authMode, setAuthMode] = useState<AdminAuthMode>("local-passcode");
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [adminEmailDisplay, setAdminEmailDisplay] = useState<string | null>(null);
  const [adminLastSignInAt, setAdminLastSignInAt] = useState<string | null>(null);

  const [passcode, setPasscode] = useState("");
  const [otpEmail, setOtpEmail] = useState("");
  const [otpToken, setOtpToken] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);

  const [activeTab, setActiveTab] = useState<AdminTab>("analytics");
  const [eventsViewMode, setEventsViewMode] = useState<"directory" | "workspace">("directory");
  const [eventSubTab, setEventSubTab] = useState<EventWorkspaceTab>("wheel");
  const [settingsSubPage, setSettingsSubPage] = useState<SettingsSubPage | null>(null);
  const [globalSearch, setGlobalSearch] = useState("");
  const [isBlueTheme, setIsBlueTheme] = useState(false);
  const [lockConfirmScope, setLockConfirmScope] = useState<"local" | "global" | null>(null);
  const [isCreateEventOpen, setIsCreateEventOpen] = useState(false);
  const [selectedEventId, setSelectedEventId] = useState<string | undefined>(undefined);
  const selectedEventIdRef = useRef<string | undefined>(undefined);
  const [isSwitchingEvent, setIsSwitchingEvent] = useState(false);
  const loadSeqRef = useRef(0);
  const [snapshot, setSnapshot] = useState<AdminDashboardSnapshot | null>(null);
  const lastSnapshotJsonRef = useRef<string>("");

  const loadSnapshot = useCallback(async (overrideEventId?: string) => {
    const seq = ++loadSeqRef.current;
    const targetId = overrideEventId ?? selectedEventIdRef.current;
    const res = await fetchAdminDashboardAction(targetId);
    // Discard stale out-of-order background responses so switching events never flashes back
    if (seq !== loadSeqRef.current) {
      return;
    }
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
      const switchingDifferent = eventId !== snapshot?.event.id;
      selectedEventIdRef.current = eventId;
      setSelectedEventId(eventId);
      try {
        window.sessionStorage.setItem(SELECTED_EVENT_STORAGE_KEY, eventId);
      } catch {
        // Ignore storage errors
      }
      lastSnapshotJsonRef.current = "";
      if (switchingDifferent) {
        setIsSwitchingEvent(true);
      }
      try {
        await loadSnapshot(eventId);
      } finally {
        setIsSwitchingEvent(false);
      }
    },
    [loadSnapshot, snapshot?.event.id],
  );

  const handleEventDeleted = useCallback(async () => {
    selectedEventIdRef.current = undefined;
    setSelectedEventId(undefined);
    try {
      window.sessionStorage.removeItem(SELECTED_EVENT_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    setEventsViewMode("directory");
    setActiveTab("events");
    lastSnapshotJsonRef.current = "";
    await loadSnapshot();
    broadcastLiveSync("event");
    broadcastLiveSync("wall");
  }, [loadSnapshot]);

  const handleEventCreated = useCallback(
    async (created: DynamicEventConfig) => {
      await handleSelectEvent(created.id);
      setActiveTab("events");
      setEventsViewMode("workspace");
      setEventSubTab("wheel");
      toast(`Created event "${created.content.title.en}". Ready to configure wedges & invites!`);
    },
    [handleSelectEvent, toast],
  );

  const openEventWorkspace = useCallback(
    (eventId?: string, subTab: EventWorkspaceTab = "wheel") => {
      setActiveTab("events");
      setEventsViewMode("workspace");
      setEventSubTab(subTab);
      if (eventId && eventId !== snapshot?.event.id) {
        void handleSelectEvent(eventId);
      }
    },
    [handleSelectEvent, snapshot?.event.id],
  );

  const handleLegacyTabJump = useCallback(
    (tab: "analytics" | "event-prizes" | "invites" | "participants" | "settings") => {
      if (tab === "analytics") {
        setActiveTab("analytics");
      } else if (tab === "settings") {
        setActiveTab("settings");
      } else if (tab === "event-prizes") {
        openEventWorkspace(undefined, "wheel");
      } else if (tab === "invites") {
        openEventWorkspace(undefined, "invites");
      } else if (tab === "participants") {
        openEventWorkspace(undefined, "payouts");
      }
    },
    [openEventWorkspace],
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
        setAdminLastSignInAt(res.data.lastSignInAt);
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
        setAdminLastSignInAt(res.data.lastSignInAt);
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

  // Real-time push updates across all admin tables (Postgres Realtime + Broadcast pings)
  useRealtimeAdmin(() => {
    void loadSnapshot();
  }, isUnlocked);

  // Sync CMS theme attribute to <html> so portaled modals inherit `--cms-popover-bg`
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.cmsTheme = isBlueTheme ? "blue" : "classic";
    return () => {
      delete root.dataset.cmsTheme;
    };
  }, [isBlueTheme]);

  // Safety background sync on focus + 10s visibility-aware fallback when Replication isn't toggled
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
    }, 10_000);

    return () => {
      window.removeEventListener("focus", onFocus);
      window.clearInterval(interval);
    };
  }, [isUnlocked, loadSnapshot]);

  const handleAdminMutationRefresh = useCallback(async () => {
    await loadSnapshot();
    broadcastLiveSync("event");
    broadcastLiveSync("wall");
  }, [loadSnapshot]);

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
    const scope = lockConfirmScope ?? "local";
    setLockConfirmScope(null);
    await signOutAdminAction(scope);
    broadcastAdminAuthEvent("signed-out");
    try {
      window.sessionStorage.removeItem(INVITE_SESSION_CODES_KEY);
      window.localStorage.removeItem(INVITE_SESSION_CODES_KEY);
    } catch {
      // Ignore storage errors
    }
    lastSnapshotJsonRef.current = "";
    setIsUnlocked(false);
    setSnapshot(null);
    setOtpSent(false);
    setOtpToken("");
    toast({
      message: scope === "global" ? "Signed out across all devices." : "Admin session locked.",
      variant: "info",
    });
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
                    loading={isVerifying}
                  >
                    {!isVerifying && <ShieldCheck className="h-4 w-4 shrink-0" />}
                    <span>
                      {isVerifying
                        ? otpSent
                          ? "Verifying Code"
                          : "Sending Email"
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
                        loading={isResending}
                        onClick={handleResendOtp}
                      >
                        {isResending ? "Resending" : "Resend Email"}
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
                  loading={isVerifying}
                >
                  {!isVerifying && <ShieldCheck className="h-4 w-4 shrink-0" />}
                  <span>{isVerifying ? "Verifying" : "Enter Admin Studio"}</span>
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
      description: "Active event KPIs, funnel telemetry & live participant activity",
      icon: BarChart3,
    },
    {
      id: "events",
      label: "Events",
      shortLabel: "Events",
      moduleCode: "STUDIO MODULE // 02",
      description:
        eventsViewMode === "workspace" && snapshot?.event.id
          ? "Manage this event's wheel wedges, invite links, payouts & configuration"
          : "Event history, per-event budget caps & workspace launcher",
      icon: CalendarRange,
      count: snapshot?.events.length,
    },
    {
      id: "settings",
      label: "System Settings",
      shortLabel: "Settings",
      moduleCode: "STUDIO MODULE // 03",
      description: "Account credentials, security guardrails, appearance theme & audit log",
      icon: Settings,
    },
  ];

  const activeNav = navItems.find((item) => item.id === activeTab) ?? navItems[0];
  const pendingPayoutCount = snapshot?.analytics.payoutCounts.pending ?? 0;
  const eventStatus = snapshot?.event.status.toUpperCase() ?? "DRAFT";
  const isEventWorkspaceView =
    activeTab === "events" && eventsViewMode === "workspace" && Boolean(snapshot?.event.id);
  const isViewportLockedCanvas =
    activeTab === "events" &&
    (eventsViewMode === "directory" || eventSubTab === "wheel" || eventSubTab === "invites");

  // Context-aware Sidebar Budget calculation:
  // Inside an Event Workspace or Overview -> follows the selected event;
  // On Events Directory / System Settings -> rolls up all Live Events (or latest event).
  const liveEventsList = (snapshot?.events ?? []).filter((ev) => ev.status === "live");
  const sidebarBudgetContext = (() => {
    if ((isEventWorkspaceView || activeTab === "analytics") && snapshot?.event.id) {
      return {
        label: snapshot.event.content.title.en || "Active Event",
        awarded: snapshot.analytics.budget.totalAwardedPhp,
        cap: snapshot.analytics.budget.budgetCapPhp,
        targetEventId: snapshot.event.id,
      };
    }
    if (liveEventsList.length > 1) {
      return {
        label: `Live Events (${liveEventsList.length})`,
        awarded: liveEventsList.reduce((sum, ev) => sum + ev.totalAwardedPhp, 0),
        cap: liveEventsList.reduce((sum, ev) => sum + ev.budgetCapPhp, 0),
        targetEventId: null as string | null,
      };
    }
    if (liveEventsList.length === 1 && liveEventsList[0]) {
      return {
        label: liveEventsList[0].titleEn || "Live Event",
        awarded: liveEventsList[0].totalAwardedPhp,
        cap: liveEventsList[0].budgetCapPhp,
        targetEventId: liveEventsList[0].id,
      };
    }
    return {
      label: snapshot?.event.content.title.en || "Budget Used",
      awarded: snapshot?.analytics.budget.totalAwardedPhp ?? 0,
      cap: snapshot?.analytics.budget.budgetCapPhp ?? 0,
      targetEventId: snapshot?.event.id || null,
    };
  })();

  const budgetPct =
    sidebarBudgetContext.cap > 0
      ? Math.min(100, Math.round((sidebarBudgetContext.awarded / sidebarBudgetContext.cap) * 100))
      : 0;
  const budgetBarTone =
    budgetPct >= 100 ? "bg-rose-400" : budgetPct >= 80 ? "bg-amber-400" : "bg-[#fbcfe8]";

  const handleSelectPrimaryNav = (nextTab: AdminTab) => {
    setActiveTab(nextTab);
    if (nextTab === "events" && activeTab === "events") {
      setEventsViewMode("directory");
    }
    if (nextTab === "settings") {
      setSettingsSubPage(null);
    }
  };

  const isAwaitingSelectedEvent =
    isSwitchingEvent ||
    Boolean(selectedEventId && snapshot?.event.id && snapshot.event.id !== selectedEventId);

  const mainViewKey =
    activeTab === "events"
      ? eventsViewMode === "workspace"
        ? isAwaitingSelectedEvent
          ? `events-workspace-loading-${selectedEventId ?? "next"}`
          : snapshot?.event.id
            ? `events-workspace-${snapshot.event.id}`
            : "events-directory"
        : "events-directory"
      : activeTab;

  // Build live actionable Studio notifications for the TopBar Bell Popover
  const studioNotifications: WorkspaceNotificationItem[] = (() => {
    if (!snapshot) return [];
    const items: WorkspaceNotificationItem[] = [];
    const nowMs = Date.now();
    const activeWedges = snapshot.prizes.filter((p) => p.isActive).length;

    if (pendingPayoutCount > 0) {
      items.push({
        id: `pending-payouts-${snapshot.event.id}-${pendingPayoutCount}`,
        title: `${pendingPayoutCount} pending payout${pendingPayoutCount === 1 ? "" : "s"} awaiting dispatch`,
        description: `${formatPesos(snapshot.analytics.budget.totalPendingPhp)} queued for GCash / gift fulfillment.`,
        tone: "warning",
        actionLabel: "Open Payouts →",
        onClick: () => openEventWorkspace(snapshot.event.id, "payouts"),
      });
    }

    if (sidebarBudgetContext.cap > 0 && budgetPct >= 80) {
      items.push({
        id: `budget-cap-${snapshot.event.id}-${budgetPct >= 100 ? "100" : "80"}`,
        title:
          budgetPct >= 100
            ? "Event budget cap reached (100%)"
            : `Event budget at ${budgetPct}% of cap`,
        description: `${formatPesos(sidebarBudgetContext.awarded)} awarded out of ${formatPesos(sidebarBudgetContext.cap)}.`,
        tone: budgetPct >= 100 ? "danger" : "warning",
        actionLabel: "Review Wheel & Cap →",
        onClick: () => openEventWorkspace(snapshot.event.id, "wheel"),
      });
    }

    if (snapshot.event.id && activeWedges < 2) {
      items.push({
        id: `wheel-unconfigured-${snapshot.event.id}-${activeWedges}`,
        title: "Prize Wheel needs at least 2 active wedges",
        description: `Currently ${activeWedges} active segment${activeWedges === 1 ? "" : "s"} on "${snapshot.event.content.title.en || "Untitled Event"}".`,
        tone: "info",
        actionLabel: "Configure Wheel →",
        onClick: () => openEventWorkspace(snapshot.event.id, "wheel"),
      });
    }

    const expiringSoon = snapshot.invites.filter((inv) => {
      if (inv.status !== "unused" || !inv.expiresAtIso) return false;
      const diffMs = new Date(inv.expiresAtIso).getTime() - nowMs;
      return diffMs > 0 && diffMs <= 48 * 60 * 60 * 1000;
    });
    if (expiringSoon.length > 0) {
      items.push({
        id: `expiring-invites-${snapshot.event.id}-${expiringSoon.length}`,
        title: `${expiringSoon.length} invite link${expiringSoon.length === 1 ? "" : "s"} expiring within 48h`,
        description: "Extend expiration or remind recipients before their links expire.",
        tone: "warning",
        actionLabel: "Open Invite Links →",
        onClick: () => openEventWorkspace(snapshot.event.id, "invites"),
      });
    }

    for (const part of snapshot.participants.slice(0, 3)) {
      items.push({
        id: `recent-spin-${part.spinId}`,
        title: `${part.displayName} won ${part.rewardType === "cash" ? formatPesos(part.amountPhp) : part.prizeLabel.en}`,
        description: `${part.prizeTierName.en} · Status: ${part.payoutStatus.toUpperCase()}`,
        tone: "success",
        timestampLabel: new Date(part.spunAtIso).toLocaleTimeString("en-PH", {
          hour: "2-digit",
          minute: "2-digit",
          timeZone: "Asia/Manila",
        }),
        actionLabel: "View Winner →",
        onClick: () => openEventWorkspace(snapshot.event.id, "payouts"),
      });
    }

    return items;
  })();

  // Build smart Command Search suggestions & contextual recommendations
  const searchSuggestions: WorkspaceSearchSuggestion[] = (() => {
    const q = globalSearch.trim().toLowerCase();
    const list: WorkspaceSearchSuggestion[] = [];

    const quickActions: Array<WorkspaceSearchSuggestion & { keywords: string }> = [
      {
        id: "qa-new-event",
        group: "Quick Actions",
        title: "Create New Event",
        subtitle: "Start a fresh prize wheel with its own budget cap & invites",
        badge: "Action",
        icon: Plus,
        keywords: "create new event start add",
        onSelect: () => {
          setGlobalSearch("");
          setIsCreateEventOpen(true);
        },
      },
      {
        id: "qa-overview",
        group: "Quick Actions",
        title: "Overview Telemetry HUD",
        subtitle: "Live gauges, funnel, prize fairness & 3D perf analytics",
        icon: BarChart3,
        keywords: "overview analytics dashboard telemetry funnel chart",
        onSelect: () => {
          setGlobalSearch("");
          handleSelectPrimaryNav("analytics");
        },
      },
      {
        id: "qa-events",
        group: "Quick Actions",
        title: "Events Directory & History",
        subtitle: "Browse all draft, live, paused, and ended events",
        icon: CalendarRange,
        keywords: "events directory history list all",
        onSelect: () => {
          setGlobalSearch("");
          setActiveTab("events");
          setEventsViewMode("directory");
        },
      },
      ...(snapshot?.event.id
        ? [
            {
              id: "qa-wheel",
              group: "Quick Actions" as const,
              title: "Wheel & Prizes Editor",
              subtitle: `Edit wedges, odds & live preview for ${snapshot.event.content.title.en || "active event"}`,
              icon: Disc,
              keywords: "wheel prizes wedges odds colors stock preview",
              onSelect: () => {
                setGlobalSearch("");
                openEventWorkspace(snapshot.event.id, "wheel");
              },
            },
            {
              id: "qa-invites",
              group: "Quick Actions" as const,
              title: "Invite Links & Branded QR Pass",
              subtitle: "Generate one-time invite links, edit chat message & download QR",
              icon: QrCode,
              keywords: "invite link qr code pass generate share",
              onSelect: () => {
                setGlobalSearch("");
                openEventWorkspace(snapshot.event.id, "invites");
              },
            },
            {
              id: "qa-payouts",
              group: "Quick Actions" as const,
              title: "Payouts & Winners Queue",
              subtitle: "View full GCash numbers, mark paid & export CSV",
              icon: Send,
              keywords: "payouts winners gcash paid pending csv",
              onSelect: () => {
                setGlobalSearch("");
                openEventWorkspace(snapshot.event.id, "payouts");
              },
            },
            {
              id: "qa-event-settings",
              group: "Quick Actions" as const,
              title: "Event Settings & Lifecycle",
              subtitle: "Change Draft/Live status, budget cap, end date & toggles",
              icon: Sliders,
              keywords: "event settings status budget cap audio guardian wall",
              onSelect: () => {
                setGlobalSearch("");
                openEventWorkspace(snapshot.event.id, "settings");
              },
            },
          ]
        : []),
      {
        id: "qa-appearance",
        group: "Quick Actions",
        title: "Appearance & Studio Backdrop",
        subtitle: "Switch between Classic Emerald-Teal and Zero Sapphire-Blue",
        icon: Palette,
        keywords: "appearance theme backdrop color sapphire emerald",
        onSelect: () => {
          setGlobalSearch("");
          setActiveTab("settings");
          setSettingsSubPage("appearance");
        },
      },
      {
        id: "qa-audit",
        group: "Quick Actions",
        title: "Audit Log & Vault Export",
        subtitle: "Inspect admin mutation history and export JSON backup",
        icon: Database,
        keywords: "audit log history backup export json vault",
        onSelect: () => {
          setGlobalSearch("");
          setActiveTab("settings");
          setSettingsSubPage("audit");
        },
      },
      {
        id: "qa-account",
        group: "Quick Actions",
        title: "Account & Session",
        subtitle: "Manage signed-in organizer session & sign out devices",
        icon: UserCheck,
        keywords: "account session sign out lock security",
        onSelect: () => {
          setGlobalSearch("");
          setActiveTab("settings");
          setSettingsSubPage("account");
        },
      },
    ];

    // When query is empty: show smart contextual Recommendations + top Quick Actions
    if (!q) {
      if (!snapshot || snapshot.events.length === 0) {
        list.push({
          id: "rec-first-event",
          group: "Recommended",
          title: "Create your first Prize Wheel event",
          subtitle: "Set up budget cap, wedges & one-time invite links",
          badge: "Start",
          icon: Sparkles,
          onSelect: () => setIsCreateEventOpen(true),
        });
      } else {
        const activeWedgesCount = snapshot.prizes.filter((p) => p.isActive).length;
        if (activeWedgesCount < 2) {
          list.push({
            id: "rec-add-wedges",
            group: "Recommended",
            title: "Configure at least 2 active wheel wedges",
            subtitle: `${snapshot.event.content.title.en || "Current event"} currently has ${activeWedgesCount} wedge(s)`,
            badge: "Setup",
            icon: Disc,
            onSelect: () => openEventWorkspace(snapshot.event.id, "wheel"),
          });
        }
        if (pendingPayoutCount > 0) {
          list.push({
            id: "rec-pending-payouts",
            group: "Recommended",
            title: `Process ${pendingPayoutCount} pending payout${pendingPayoutCount === 1 ? "" : "s"}`,
            subtitle: `${formatPesos(snapshot.analytics.budget.totalPendingPhp)} awaiting dispatch`,
            badge: "Action",
            icon: Send,
            onSelect: () => openEventWorkspace(snapshot.event.id, "payouts"),
          });
        }
        if (snapshot.invites.length === 0) {
          list.push({
            id: "rec-first-invite",
            group: "Recommended",
            title: "Generate your first one-time Invite Link & QR Pass",
            subtitle: `Shareable link for ${snapshot.event.content.title.en || "this event"}`,
            badge: "Next",
            icon: QrCode,
            onSelect: () => openEventWorkspace(snapshot.event.id, "invites"),
          });
        }
      }

      for (const qa of quickActions.slice(0, 6)) {
        list.push(qa);
      }
      return list;
    }

    // Live filtered search across Events, Participants, Invites, Prizes & Quick Actions
    if (snapshot) {
      for (const ev of snapshot.events) {
        if (
          ev.titleEn.toLowerCase().includes(q) ||
          ev.slug.toLowerCase().includes(q) ||
          ev.status.toLowerCase().includes(q)
        ) {
          list.push({
            id: `sr-ev-${ev.id}`,
            group: "Events",
            title: ev.titleEn || "Untitled Event",
            subtitle: `Cap ${formatPesos(ev.budgetCapPhp)} · ${ev.prizesCount} wedges · ${ev.invitesCount} invites`,
            badge: ev.status,
            icon: CalendarRange,
            onSelect: () => {
              setGlobalSearch("");
              openEventWorkspace(ev.id, "wheel");
            },
          });
        }
      }

      for (const part of snapshot.participants) {
        if (
          part.displayName.toLowerCase().includes(q) ||
          part.gcashNumberFull.includes(q) ||
          part.inviteCode.toLowerCase().includes(q) ||
          part.prizeLabel.en.toLowerCase().includes(q)
        ) {
          list.push({
            id: `sr-part-${part.spinId}`,
            group: "Participants",
            title: part.displayName,
            subtitle: `${part.prizeLabel.en} · ${part.gcashMasked}`,
            badge: part.payoutStatus,
            icon: UserCheck,
            onSelect: () => openEventWorkspace(snapshot.event.id, "payouts"),
          });
        }
      }

      for (const inv of snapshot.invites) {
        if (
          inv.nicknameHint.toLowerCase().includes(q) ||
          inv.codeDisplay.toLowerCase().includes(q) ||
          inv.status.toLowerCase().includes(q)
        ) {
          list.push({
            id: `sr-inv-${inv.id}`,
            group: "Invites",
            title: `${inv.nicknameHint} (${inv.codeDisplay})`,
            subtitle: inv.expiresAtIso
              ? `Expires ${new Date(inv.expiresAtIso).toLocaleDateString("en-PH", {
                  month: "short",
                  day: "numeric",
                  timeZone: "Asia/Manila",
                })}`
              : "No expiry",
            badge: inv.status,
            icon: QrCode,
            onSelect: () => openEventWorkspace(snapshot.event.id, "invites"),
          });
        }
      }

      for (const pr of snapshot.prizes) {
        if (
          pr.tierName.en.toLowerCase().includes(q) ||
          pr.label.en.toLowerCase().includes(q) ||
          (pr.rewardType ?? "cash").includes(q)
        ) {
          list.push({
            id: `sr-pr-${pr.id}`,
            group: "Prizes",
            title: pr.tierName.en || pr.label.en || "Wheel Wedge",
            subtitle: `${pr.label.en} · ${pr.weight}% chance`,
            badge: pr.rewardType ?? "cash",
            icon: Disc,
            onSelect: () => {
              setGlobalSearch("");
              openEventWorkspace(snapshot.event.id, "wheel");
            },
          });
        }
      }
    }

    for (const qa of quickActions) {
      if (
        qa.title.toLowerCase().includes(q) ||
        (qa.subtitle?.toLowerCase().includes(q) ?? false) ||
        qa.keywords.includes(q)
      ) {
        list.push(qa);
      }
    }

    return list.slice(0, 14);
  })();

  return (
    <div
      data-cms-theme={isBlueTheme ? "blue" : "classic"}
      className="prompt-radial-bg flex h-dvh w-full flex-col overflow-hidden text-white"
    >
      {/* 1. CLEAN FULL-WIDTH TOP BAR WITH COMMAND SEARCH & LIVE NOTIFICATIONS */}
      <WorkspaceTopBar
        brandTitle="Spin the Wheel"
        searchQuery={globalSearch}
        onSearchChange={setGlobalSearch}
        searchSuggestions={searchSuggestions}
        notifications={studioNotifications}
        onOpenSettings={() => handleSelectPrimaryNav("settings")}
        organizerName={adminEmailDisplay ?? "LouValdellon"}
        onLockSession={() => setLockConfirmScope("local")}
      />

      {/* 2. BODY AREA BELOW TOP BAR */}
      <div className="flex min-h-0 w-full flex-1 items-stretch overflow-hidden">
        {/* Vertically Centered, Single-Piece Combined Sculpted Left Rail */}
        <SculptedSidebar
          items={navItems}
          activeId={activeTab}
          onSelect={handleSelectPrimaryNav}
          footer={
            <button
              type="button"
              onClick={() => {
                playUiTap();
                if (sidebarBudgetContext.targetEventId) {
                  openEventWorkspace(sidebarBudgetContext.targetEventId, "wheel");
                } else {
                  setActiveTab("events");
                  setEventsViewMode("directory");
                }
              }}
              className="group w-full cursor-pointer space-y-1.5 text-left transition-opacity hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#fbcfe8]"
            >
              <div className="flex items-center justify-between gap-1.5 text-[11px]">
                <span className="font-nav-manrope flex min-w-0 items-center gap-1.5 font-semibold text-white/85 group-hover:text-white">
                  <Wallet className="h-3.5 w-3.5 shrink-0 text-[#fbcfe8]" />
                  <span className="truncate">{sidebarBudgetContext.label}</span>
                </span>
                <span className="shrink-0 font-mono-tech font-bold text-[#fbcfe8]">
                  {sidebarBudgetContext.cap > 0 ? `${budgetPct}%` : "—"}
                </span>
              </div>

              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${budgetBarTone}`}
                  style={{ width: `${budgetPct}%` }}
                />
              </div>

              <p className="flex justify-between font-mono-tech text-[10px] text-white/65">
                <span>{formatPesos(sidebarBudgetContext.awarded)}</span>
                <span>
                  {sidebarBudgetContext.cap > 0
                    ? `Cap ${formatPesos(sidebarBudgetContext.cap)}`
                    : "No cap set"}
                </span>
              </p>
            </button>
          }
        />

        {/* Full-Width Responsive Main Canvas using Reusable <ScrollArea /> + @container */}
        <ScrollArea
          maxHeightClass="h-full max-h-full"
          className={`@container min-h-0 min-w-0 flex-1 px-3 pt-3 pb-24 sm:px-5 sm:pt-4 lg:px-6 lg:pb-5 xl:px-8 ${
            isViewportLockedCanvas ? "xl:flex xl:flex-col xl:overflow-y-hidden" : ""
          }`}
        >
          {/* Module Header (deduplicated on < md inside drilled-in sub-pages to keep mobile content above the fold) */}
          <header
            className={`mb-3 shrink-0 flex-wrap items-end justify-between gap-3 sm:mb-3.5 ${
              isEventWorkspaceView || (activeTab === "settings" && settingsSubPage !== null)
                ? "hidden md:flex"
                : "flex"
            }`}
          >
            <div>
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-[#fbcfe8]" aria-hidden="true" />
                <span className="font-mono-tech text-[10px] font-bold tracking-[0.16em] text-[#fbcfe8] uppercase sm:text-[11px]">
                  {activeNav?.moduleCode ?? "STUDIO MODULE // 01"}
                </span>
                {snapshot?.event.id && (
                  <StatusBadge variant={eventStatus === "LIVE" ? "success" : "warning"} dot>
                    {eventStatus}
                  </StatusBadge>
                )}
              </div>

              <h1 className="font-heading-galada mt-1 text-2xl text-white sm:mt-1.5 sm:text-3xl">
                {activeTab === "events" && eventsViewMode === "workspace"
                  ? isAwaitingSelectedEvent
                    ? "Opening Workspace…"
                    : snapshot?.event.content.title.en || "Event Workspace"
                  : (activeNav?.label ?? "Overview")}
              </h1>

              <p className="mt-0.5 text-xs text-white/75">{activeNav?.description}</p>
            </div>
          </header>

          {snapshot && (
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={mainViewKey}
                initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
                animate={reducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
                exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
                transition={{ duration: reducedMotion ? 0.05 : 0.18, ease: [0.22, 1, 0.36, 1] }}
                className={`w-full ${
                  isViewportLockedCanvas ? "xl:flex xl:min-h-0 xl:flex-1 xl:flex-col" : ""
                }`}
              >
                {activeTab === "analytics" && (
                  <AnalyticsPanel
                    event={snapshot.event}
                    events={snapshot.events}
                    prizes={snapshot.prizes}
                    analytics={snapshot.analytics}
                    invites={snapshot.invites}
                    participants={snapshot.participants}
                    auditLogs={snapshot.auditLogs}
                    onSwitchEvent={(id) => void handleSelectEvent(id)}
                    onCreateNewEvent={() => {
                      playUiTap();
                      setIsCreateEventOpen(true);
                    }}
                    onNavigateTab={handleLegacyTabJump}
                  />
                )}

                {activeTab === "events" &&
                  (eventsViewMode === "workspace" ? (
                    isAwaitingSelectedEvent || !snapshot.event.id ? (
                      <div className="flex min-h-[280px] flex-col items-center justify-center rounded-3xl border border-white/15 bg-white/[0.04] p-8 text-center backdrop-blur-xl">
                        <div className="flex items-center gap-2.5 text-sm font-semibold text-white">
                          <span>Loading event workspace</span>
                          <BouncingDots size="sm" className="text-[#fbcfe8]" />
                        </div>
                      </div>
                    ) : (
                      <EventWorkspacePanel
                        snapshot={snapshot}
                        activeSubTab={eventSubTab}
                        globalSearch={globalSearch}
                        onChangeSubTab={setEventSubTab}
                        onBackToDirectory={() => {
                          playUiTap();
                          setEventsViewMode("directory");
                        }}
                        onSwitchEvent={(id) => void handleSelectEvent(id)}
                        onEventDeleted={handleEventDeleted}
                        onUpdated={handleAdminMutationRefresh}
                      />
                    )
                  ) : (
                    <EventsDirectoryPanel
                      events={snapshot.events}
                      activeEventId={selectedEventId ?? snapshot.event.id}
                      globalSearch={globalSearch}
                      onOpenEvent={(eventId) => openEventWorkspace(eventId, "wheel")}
                      onCreateNew={() => {
                        playUiTap();
                        setIsCreateEventOpen(true);
                      }}
                    />
                  ))}

                {activeTab === "settings" && (
                  <SettingsSecurityPanel
                    event={snapshot.event}
                    events={snapshot.events}
                    invites={snapshot.invites}
                    participants={snapshot.participants}
                    auditLogs={snapshot.auditLogs}
                    authMode={authMode}
                    adminEmail={adminEmailDisplay}
                    lastSignInAt={adminLastSignInAt}
                    isBlueTheme={isBlueTheme}
                    activePage={settingsSubPage}
                    onChangePage={setSettingsSubPage}
                    onSelectTheme={handleSelectTheme}
                    onLockSession={(scope = "local") => setLockConfirmScope(scope)}
                    onUpdated={handleAdminMutationRefresh}
                  />
                )}
              </motion.div>
            </AnimatePresence>
          )}
        </ScrollArea>
      </div>

      {/* 3. MOBILE & TABLET FLOATING BOTTOM NAVIGATION (< lg) */}
      <FloatingBottomNav items={navItems} activeId={activeTab} onSelect={handleSelectPrimaryNav} />

      {/* CREATE EVENT MODAL */}
      <CreateEventModal
        open={isCreateEventOpen}
        onClose={() => setIsCreateEventOpen(false)}
        onCreated={handleEventCreated}
      />

      {/* SESSION LOCK CONFIRMATION MODAL */}
      <ConfirmModal
        open={lockConfirmScope !== null}
        onCancel={() => setLockConfirmScope(null)}
        onConfirm={handleLockSession}
        title={
          lockConfirmScope === "global"
            ? "Sign Out All Devices"
            : authMode === "supabase"
              ? "Sign Out & Lock Studio"
              : "Lock Admin Session"
        }
        description={
          lockConfirmScope === "global"
            ? "Revoke your organizer session across every browser and device? You will need to verify via email again to sign back in."
            : authMode === "supabase"
              ? "Sign out of your organizer account on this device? You will need to verify via email again to unlock the Admin Studio."
              : "Lock the Admin Studio right now? You will need to re-enter your organizer passcode to unlock it again."
        }
        icon={Lock}
        tone="danger"
        confirmLabel={
          lockConfirmScope === "global"
            ? "Sign Out Everywhere"
            : authMode === "supabase"
              ? "Sign Out"
              : "Lock Session"
        }
      />
    </div>
  );
}
