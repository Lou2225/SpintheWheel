"use client";

import { CountUpCurrency } from "@/components/motion/count-up-currency";
import { Slide3DPanel } from "@/components/motion/slide-3d-panel";
import { BouncingDots } from "@/components/ui/bouncing-dots";
import { Button } from "@/components/ui/button";
import { FieldValidationMessage } from "@/components/ui/field-validation-message";
import { GuestPreloader, hasPreloaderBeenDismissed } from "@/components/ui/guest-preloader";
import { Modal } from "@/components/ui/modal";
import { ScrollArea } from "@/components/ui/scroll-area";
import { StatusBadge } from "@/components/ui/status-badge";
import { useToast } from "@/components/ui/toast";
import { TurnstileWidget } from "@/components/ui/turnstile-widget";
import {
  type SpinActionSuccess,
  fetchInviteAccessAction,
  fetchPublicWallAction,
  submitAndSpinAction,
  trackAnalyticsEventAction,
} from "@/features/spin/actions";
import {
  DEFAULT_EVENT_PRIZES,
  type InviteAccessState,
  type PrizeTierItem,
  type PublicWallEntry,
} from "@/features/spin/server-store";
import { useStageDirector } from "@/features/spin/stage-director-context";
import { playSpinWindup, playUiTap } from "@/lib/audio/sound-effects";
import { formatPesos } from "@/lib/format";
import { formatGcash, maskGcash } from "@/lib/gcash";
import { useI18n } from "@/lib/i18n/context";
import {
  clearOfflineEntryDraft,
  loadOfflineEntryDraft,
  saveOfflineEntryDraft,
} from "@/lib/offline/draft-store";
import { useQualityTier, useReducedMotion } from "@/lib/perf/quality-tier";
import { useRealtimeWall } from "@/lib/supabase/use-realtime-wall";
import type { AnalyticsEventPayload } from "@/lib/validation/analytics";
import {
  gcashNumberSchema,
  guestEntrySchema,
  optionalGuardianNameSchema,
  personNameSchema,
} from "@/lib/validation/entry";
import confetti from "canvas-confetti";
import {
  AlertCircle,
  ArrowLeft,
  Award,
  CheckCircle2,
  Clock,
  Compass,
  Gift,
  Heart,
  PartyPopper,
  RotateCcw,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  SunMedium,
  Trash2,
  Trophy,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useCallback, useEffect, useRef, useState } from "react";

type GuestFlowStep = "form" | "confirm" | "entering" | "stage" | "reveal" | "wall";
type FieldName = "displayName" | "gcashNumber" | "guardianName" | "consentGiven";
type FieldErrors = Partial<Record<FieldName, string>>;

const FIELD_ORDER: readonly FieldName[] = [
  "displayName",
  "gcashNumber",
  "guardianName",
  "consentGiven",
];

const POST_TYPING_VALIDATION_DELAY_MS = 650;
const FLOW_SESSION_KEY_PREFIX = "stw_flow_session:";

interface PersistedFlowSession {
  step: GuestFlowStep;
  previousStepBeforeWall: GuestFlowStep;
  displayName: string;
  gcashInput: string;
  guardianName: string;
  consentGiven: boolean;
  spinResult: SpinActionSuccess | null;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function detectDeviceClass(): "mobile" | "tablet" | "desktop" {
  if (typeof window === "undefined") return "desktop";
  if (window.innerWidth < 640) return "mobile";
  if (window.innerWidth < 1024) return "tablet";
  return "desktop";
}

interface LandingHeroProps {
  inviteCode?: string;
  initialStep?: GuestFlowStep;
}

/**
 * Fires a multi-wave celebratory side-cannon & center star fireworks burst (`canvas-confetti`).
 */
function fireCelebrationFireworks(): void {
  const palette = ["#E5B84B", "#38BDF8", "#10B981", "#F8FAFC", "#F59E0B"];

  void confetti({
    particleCount: 75,
    spread: 80,
    origin: { x: 0.35, y: 0.58 },
    colors: palette,
  });

  window.setTimeout(() => {
    void confetti({
      particleCount: 55,
      angle: 60,
      spread: 55,
      origin: { x: 0.04, y: 0.75 },
      colors: palette,
    });
    void confetti({
      particleCount: 55,
      angle: 120,
      spread: 55,
      origin: { x: 0.96, y: 0.75 },
      colors: palette,
    });
  }, 180);

  window.setTimeout(() => {
    void confetti({
      particleCount: 65,
      spread: 100,
      startVelocity: 38,
      origin: { x: 0.5, y: 0.45 },
      colors: palette,
    });
  }, 420);
}

/**
 * Mobile-First & Widescreen-Responsive Non-Scrollable (`100dvh`) Experience:
 * - Time-of-Day dynamic sky & 3D lighting (Dawn, Morning Daylight, Midday, Sunset Afternoon, Twilight, Night)
 * - Mobile Portrait Optimized: Responsive 3D wheel scaling, compact non-overlapping App Bar,
 *   and ergonomic one-handed bottom thumb dock (`Spin`, `Winners Board`, `Sign Out`)
 * - Desktop Split Layout: 3D Roulette on the left, Registration / Live Winners Board Card on the right
 */
export function LandingHero({ inviteCode = "VIP-2026", initialStep = "form" }: LandingHeroProps) {
  const router = useRouter();
  const { locale, messages } = useI18n();
  const { toast } = useToast();
  const reducedMotion = useReducedMotion();
  const { tier: qualityTier } = useQualityTier();
  const {
    mode,
    skyPalette,
    activePrizes,
    eventConfig,
    setMode,
    refreshPublicEventState,
    restoreLandedSpinTarget,
    triggerRouletteEntryScene,
    triggerWheelSpin,
  } = useStageDirector();

  const hasTrackedOpenRef = useRef(false);
  const trackZeroPiiEvent = useCallback(
    (
      name: AnalyticsEventPayload["name"],
      options?: { loadMs?: number | null; segmentIndex?: number },
    ) => {
      const evId = eventConfig?.id;
      if (!evId || !UUID_REGEX.test(evId)) {
        return;
      }
      void trackAnalyticsEventAction({
        eventId: evId,
        name,
        qualityTier,
        deviceClass: detectDeviceClass(),
        loadMs: options?.loadMs ?? null,
        props: {
          locale,
          ...(options?.segmentIndex !== undefined ? { segmentIndex: options.segmentIndex } : {}),
        },
      });
    },
    [eventConfig?.id, qualityTier, locale],
  );

  const [step, setStep] = useState<GuestFlowStep>(initialStep);
  const [previousStepBeforeWall, setPreviousStepBeforeWall] = useState<GuestFlowStep>("form");
  const [slideDirection, setSlideDirection] = useState<1 | -1>(1);
  const [hasHydratedSession, setHasHydratedSession] = useState(false);

  // Preloader: shown on first load, dismissed by the user tapping "Tap to begin".
  // Skip it on /wall or if already dismissed earlier in this session.
  const [showPreloader, setShowPreloader] = useState(
    () => initialStep !== "wall" && !hasPreloaderBeenDismissed(),
  );

  const [displayName, setDisplayName] = useState("");
  const [gcashInput, setGcashInput] = useState("");
  const [guardianName, setGuardianName] = useState("");
  const [consentGiven, setConsentGiven] = useState(false);

  const [dirtyFields, setDirtyFields] = useState<Partial<Record<FieldName, boolean>>>({});
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [stageError, setStageError] = useState<string | null>(null);

  const [isOffline, setIsOffline] = useState(false);
  const [hasSavedDraft, setHasSavedDraft] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [inviteAccess, setInviteAccess] = useState<InviteAccessState | null>(null);
  const [spinResult, setSpinResult] = useState<SpinActionSuccess | null>(null);
  const [isPrizeModalOpen, setIsPrizeModalOpen] = useState(false);
  const [wallEntries, setWallEntries] = useState<PublicWallEntry[]>([]);

  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const gcashInputRef = useRef<HTMLInputElement | null>(null);
  const guardianInputRef = useRef<HTMLInputElement | null>(null);
  const consentInputRef = useRef<HTMLInputElement | null>(null);
  const offlineMessagesRef = useRef({
    offlineSaved: messages.common.offlineSaved,
    offlineDraftSynced: messages.common.offlineDraftSynced,
  });
  offlineMessagesRef.current = {
    offlineSaved: messages.common.offlineSaved,
    offlineDraftSynced: messages.common.offlineDraftSynced,
  };

  const translateValidationKey = useCallback(
    (key: string): string => {
      const table = messages.validation as Record<string, string>;
      return table[key] ?? key;
    },
    [messages.validation],
  );

  const validateSingleField = useCallback(
    (field: FieldName, value: string | boolean): string | null => {
      if (field === "displayName") {
        const res = personNameSchema.safeParse(String(value));
        return res.success
          ? null
          : translateValidationKey(res.error.issues[0]?.message ?? "nameRequired");
      }
      if (field === "gcashNumber") {
        const res = gcashNumberSchema.safeParse(String(value));
        return res.success
          ? null
          : translateValidationKey(res.error.issues[0]?.message ?? "gcashInvalid");
      }
      if (field === "guardianName") {
        const res = optionalGuardianNameSchema.safeParse(String(value));
        return res.success
          ? null
          : translateValidationKey(res.error.issues[0]?.message ?? "nameInvalidChars");
      }
      if (field === "consentGiven") {
        return value === true ? null : translateValidationKey("consentRequired");
      }
      return null;
    },
    [translateValidationKey],
  );

  const focusFieldElement = useCallback((field: FieldName) => {
    const map: Record<FieldName, HTMLInputElement | null> = {
      displayName: nameInputRef.current,
      gcashNumber: gcashInputRef.current,
      guardianName: guardianInputRef.current,
      consentGiven: consentInputRef.current,
    };
    const target = map[field];
    if (target) {
      target.focus({ preventScroll: true });
      target.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, []);

  useEffect(() => {
    if (!dirtyFields.displayName) {
      return;
    }
    const immediateCheck = validateSingleField("displayName", displayName);
    if (!immediateCheck && fieldErrors.displayName) {
      setFieldErrors((prev) => ({ ...prev, displayName: undefined }));
      return;
    }
    if (!displayName.trim()) {
      return;
    }
    const timer = window.setTimeout(() => {
      const msg = validateSingleField("displayName", displayName);
      setFieldErrors((prev) => ({ ...prev, displayName: msg ?? undefined }));
    }, POST_TYPING_VALIDATION_DELAY_MS);

    return () => window.clearTimeout(timer);
  }, [displayName, dirtyFields.displayName, fieldErrors.displayName, validateSingleField]);

  useEffect(() => {
    if (!dirtyFields.gcashNumber) {
      return;
    }
    const immediateCheck = validateSingleField("gcashNumber", gcashInput);
    if (!immediateCheck && fieldErrors.gcashNumber) {
      setFieldErrors((prev) => ({ ...prev, gcashNumber: undefined }));
      return;
    }
    if (!gcashInput.trim()) {
      return;
    }
    const timer = window.setTimeout(() => {
      const msg = validateSingleField("gcashNumber", gcashInput);
      setFieldErrors((prev) => ({ ...prev, gcashNumber: msg ?? undefined }));
    }, POST_TYPING_VALIDATION_DELAY_MS);

    return () => window.clearTimeout(timer);
  }, [gcashInput, dirtyFields.gcashNumber, fieldErrors.gcashNumber, validateSingleField]);

  useEffect(() => {
    if (!dirtyFields.guardianName) {
      return;
    }
    const immediateCheck = validateSingleField("guardianName", guardianName);
    if (!immediateCheck && fieldErrors.guardianName) {
      setFieldErrors((prev) => ({ ...prev, guardianName: undefined }));
      return;
    }
    if (!guardianName.trim()) {
      setFieldErrors((prev) => ({ ...prev, guardianName: undefined }));
      return;
    }
    const timer = window.setTimeout(() => {
      const msg = validateSingleField("guardianName", guardianName);
      setFieldErrors((prev) => ({ ...prev, guardianName: msg ?? undefined }));
    }, POST_TYPING_VALIDATION_DELAY_MS);

    return () => window.clearTimeout(timer);
  }, [guardianName, dirtyFields.guardianName, fieldErrors.guardianName, validateSingleField]);

  const refreshWallEntries = useCallback(async () => {
    const res = await fetchPublicWallAction();
    if (res.ok) {
      setWallEntries(res.data);
    }
  }, []);

  useEffect(() => {
    void refreshWallEntries();
  }, [refreshWallEntries]);

  useRealtimeWall(() => {
    void refreshWallEntries();
  });

  // Restore exact active step, form inputs, spin result, invite lifecycle state, and 3D stage mode on Hard Refresh
  useEffect(() => {
    setIsOffline(!navigator.onLine);
    const onOnline = () => {
      setIsOffline(false);
      // Auto-sync queued offline draft when connection returns
      void loadOfflineEntryDraft(inviteCode).then((draft) => {
        if (!draft) {
          return;
        }
        setHasSavedDraft(true);
        const valid = guestEntrySchema.safeParse({
          displayName: draft.displayName,
          gcashNumber: draft.gcashNumber,
          guardianName: draft.guardianName,
          consentGiven: draft.consentGiven,
        });
        if (valid.success) {
          toast({
            message: offlineMessagesRef.current.offlineDraftSynced,
            variant: "success",
            durationMs: 6000,
          });
          setStep((currentStep) => {
            if (currentStep === "form") {
              setMode("confirm");
              return "confirm";
            }
            return currentStep;
          });
        }
      });
    };
    const onOffline = () => {
      setIsOffline(true);
      toast({
        message: offlineMessagesRef.current.offlineSaved,
        variant: "warning",
        durationMs: 5000,
      });
    };
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);

    let restoredFromSession = false;
    try {
      const rawSession = window.sessionStorage.getItem(`${FLOW_SESSION_KEY_PREFIX}${inviteCode}`);
      if (rawSession) {
        const parsedSession = JSON.parse(rawSession) as PersistedFlowSession;
        const resolvedStep: GuestFlowStep =
          initialStep === "wall"
            ? "wall"
            : parsedSession.step === "entering"
              ? "stage"
              : parsedSession.step;

        setDisplayName(parsedSession.displayName ?? "");
        setGcashInput(parsedSession.gcashInput ?? "");
        setGuardianName(parsedSession.guardianName ?? "");
        setConsentGiven(Boolean(parsedSession.consentGiven));
        setSpinResult(parsedSession.spinResult ?? null);
        setPreviousStepBeforeWall(parsedSession.previousStepBeforeWall ?? "form");
        setStep(resolvedStep);

        if (resolvedStep === "wall") {
          setMode("wall");
        } else if (resolvedStep === "confirm") {
          setMode("confirm");
        } else if (resolvedStep === "stage") {
          setMode("ready");
        } else if (resolvedStep === "reveal" && parsedSession.spinResult) {
          setIsPrizeModalOpen(true);
          restoreLandedSpinTarget({
            segmentIndex: parsedSession.spinResult.segmentIndex,
            landingJitter: parsedSession.spinResult.landingJitter,
          });
        } else {
          setMode("backdrop");
        }
        restoredFromSession = true;
      }
    } catch {
      // Ignore sessionStorage parse errors
    }

    if (!restoredFromSession) {
      if (initialStep === "wall") {
        setMode("wall");
      } else {
        setMode("backdrop");
      }
    }

    void loadOfflineEntryDraft(inviteCode).then((draft) => {
      if (draft) {
        setHasSavedDraft(true);
        if (!restoredFromSession) {
          setDisplayName(draft.displayName);
          setGcashInput(formatGcash(draft.gcashNumber));
          setGuardianName(draft.guardianName ?? "");
          setConsentGiven(draft.consentGiven);
        }
      }
    });

    // Enforce /s/[code] invite lifecycle state on load (active, already_used, expired, revoked, not_found)
    void fetchInviteAccessAction(inviteCode).then((res) => {
      if (!res.ok) {
        return;
      }
      const access = res.data;
      setInviteAccess(access);

      if ((access.state === "active" || access.state === "already_used") && access.eventId) {
        void refreshPublicEventState(access.eventId);
      }

      if (access.state === "already_used") {
        setDisplayName(access.recordedSpin.entry.displayName);
        setGcashInput(access.recordedSpin.entry.gcashMasked);
        setSpinResult(access.recordedSpin);
        if (initialStep !== "wall") {
          setStep("reveal");
          setIsPrizeModalOpen(true);
          restoreLandedSpinTarget({
            segmentIndex: access.recordedSpin.segmentIndex,
            landingJitter: access.recordedSpin.landingJitter,
          });
        }
      } else if (
        access.state === "active" &&
        !access.isOpenPreview &&
        access.nicknameHint &&
        !restoredFromSession
      ) {
        setDisplayName((prev) => (prev.trim() ? prev : access.nicknameHint));
      }
    });

    setHasHydratedSession(true);

    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [inviteCode, initialStep, setMode, refreshPublicEventState, restoreLandedSpinTarget, toast]);

  // Record initial zero-PII invite_opened / wall_viewed telemetry with loadMs once eventConfig is hydrated
  useEffect(() => {
    if (hasTrackedOpenRef.current || !eventConfig?.id || !UUID_REGEX.test(eventConfig.id)) {
      return;
    }
    hasTrackedOpenRef.current = true;
    const loadMs =
      typeof performance !== "undefined" ? Math.min(120_000, Math.round(performance.now())) : null;
    trackZeroPiiEvent(initialStep === "wall" ? "wall_viewed" : "invite_opened", { loadMs });
  }, [eventConfig?.id, initialStep, trackZeroPiiEvent]);

  // Continuously save offline draft to IndexedDB (24h TTL) while filling out the registration form
  useEffect(() => {
    if (!hasHydratedSession || step !== "form") {
      return;
    }
    if (!displayName.trim() && !gcashInput.trim() && !guardianName.trim()) {
      return;
    }
    const timer = window.setTimeout(() => {
      void saveOfflineEntryDraft({
        inviteCode,
        displayName,
        gcashNumber: gcashInput,
        guardianName,
        consentGiven,
      }).then(() => {
        setHasSavedDraft(true);
      });
    }, 450);

    return () => window.clearTimeout(timer);
  }, [hasHydratedSession, step, inviteCode, displayName, gcashInput, guardianName, consentGiven]);

  // Persist current flow state on every change so Hard Refresh stays on the exact screen
  useEffect(() => {
    if (!hasHydratedSession) {
      return;
    }
    try {
      const payload: PersistedFlowSession = {
        step: step === "entering" ? "stage" : step,
        previousStepBeforeWall,
        displayName,
        gcashInput,
        guardianName,
        consentGiven,
        spinResult,
      };
      window.sessionStorage.setItem(
        `${FLOW_SESSION_KEY_PREFIX}${inviteCode}`,
        JSON.stringify(payload),
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [
    hasHydratedSession,
    inviteCode,
    step,
    previousStepBeforeWall,
    displayName,
    gcashInput,
    guardianName,
    consentGiven,
    spinResult,
  ]);

  const navigateWith3DSlide = (nextStep: GuestFlowStep, direction: 1 | -1) => {
    playUiTap();
    setSlideDirection(direction);
    setStep(nextStep);

    if (nextStep === "form") {
      setMode("backdrop");
    } else if (nextStep === "confirm") {
      setMode("confirm");
    } else if (nextStep === "wall") {
      setMode("wall");
      void refreshWallEntries();
    } else if (nextStep === "stage") {
      setMode("ready");
      void refreshWallEntries();
    }
  };

  const handleOpenWall = () => {
    setIsPrizeModalOpen(false);
    setPreviousStepBeforeWall(step === "wall" ? "form" : step);
    trackZeroPiiEvent("wall_viewed");
    navigateWith3DSlide("wall", 1);
  };

  const handleCloseWall = () => {
    if (initialStep === "wall") {
      playUiTap();
      router.push("/");
      return;
    }
    navigateWith3DSlide(previousStepBeforeWall, -1);
  };

  const handleBackToRegistration = () => {
    setIsPrizeModalOpen(false);
    setStageError(null);
    setSpinResult(null);
    navigateWith3DSlide("form", -1);
  };

  const handleSpinAgain = () => {
    playUiTap();
    setIsPrizeModalOpen(false);
    setStageError(null);
    setSpinResult(null);
    setSlideDirection(-1);
    setStep("stage");
    setMode("ready");
  };

  const handleClearSavedDetails = async () => {
    playUiTap();
    await clearOfflineEntryDraft(inviteCode);
    try {
      window.sessionStorage.removeItem(`${FLOW_SESSION_KEY_PREFIX}${inviteCode}`);
    } catch {
      // Ignore storage errors
    }
    setDisplayName("");
    setGcashInput("");
    setGuardianName("");
    setConsentGiven(false);
    setDirtyFields({});
    setFieldErrors({});
    setHasSavedDraft(false);
  };

  const handleFieldBlur = (field: FieldName, value: string) => {
    if (!value.trim() && !dirtyFields[field]) {
      return;
    }
    const msg = validateSingleField(field, value);
    setFieldErrors((prev) => ({ ...prev, [field]: msg ?? undefined }));
  };

  const handleReviewDetails = async (event: FormEvent) => {
    event.preventDefault();
    setStageError(null);

    const nextErrors: FieldErrors = {
      displayName: validateSingleField("displayName", displayName) ?? undefined,
      gcashNumber: validateSingleField("gcashNumber", gcashInput) ?? undefined,
      guardianName: validateSingleField("guardianName", guardianName) ?? undefined,
      consentGiven: validateSingleField("consentGiven", consentGiven) ?? undefined,
    };

    const firstInvalid = FIELD_ORDER.find((field) => Boolean(nextErrors[field]));
    if (firstInvalid) {
      playUiTap();
      setDirtyFields({
        displayName: true,
        gcashNumber: true,
        guardianName: true,
        consentGiven: true,
      });
      setFieldErrors(nextErrors);
      focusFieldElement(firstInvalid);
      return;
    }

    const parsed = guestEntrySchema.parse({
      displayName,
      gcashNumber: gcashInput,
      guardianName,
      consentGiven,
    });

    setFieldErrors({});
    setDisplayName(parsed.displayName);
    setGcashInput(formatGcash(parsed.gcashNumber));
    await saveOfflineEntryDraft({
      inviteCode,
      displayName: parsed.displayName,
      gcashNumber: parsed.gcashNumber,
      guardianName: parsed.guardianName,
      consentGiven: parsed.consentGiven,
    });

    trackZeroPiiEvent(isOffline ? "offline_queued" : "form_submitted");
    navigateWith3DSlide("confirm", 1);
  };

  const handleEnterSpinStage = () => {
    playUiTap();
    playSpinWindup();
    setSlideDirection(1);
    setStep("entering");
    void refreshWallEntries();

    triggerRouletteEntryScene(() => {
      setStep("stage");
    });
  };

  const handleSpinWheel = async () => {
    if (isOffline || isSubmitting || mode === "spinning") {
      return;
    }
    playUiTap();
    setIsSubmitting(true);
    setStageError(null);
    trackZeroPiiEvent("spin_started");

    const isDedicatedInvite =
      inviteAccess && inviteAccess.state === "active" && !inviteAccess.isOpenPreview;
    const effectiveInviteSession = isDedicatedInvite
      ? inviteAccess.codeDisplay
      : `${inviteCode}-${gcashInput.replace(/\D/g, "")}`;

    const response = await submitAndSpinAction({
      inviteCode: effectiveInviteSession,
      displayName,
      gcashNumber: gcashInput,
      guardianName,
      consentGiven,
      turnstileToken,
    });

    setIsSubmitting(false);

    if (!response.ok) {
      setStageError(translateValidationKey(response.error));
      return;
    }

    await clearOfflineEntryDraft(inviteCode);
    setHasSavedDraft(false);
    setSpinResult(response.data);

    triggerWheelSpin({
      segmentIndex: response.data.segmentIndex,
      landingJitter: response.data.landingJitter,
      onSpinComplete: () => {
        const rewardType = response.data.entry.rewardType ?? "cash";
        trackZeroPiiEvent("spin_completed", { segmentIndex: response.data.segmentIndex });
        trackZeroPiiEvent("result_viewed", { segmentIndex: response.data.segmentIndex });
        if (rewardType === "cash" || rewardType === "item") {
          void refreshWallEntries();
          if (!reducedMotion) {
            fireCelebrationFireworks();
          }
        }
        setSlideDirection(1);
        setStep("reveal");
        setIsPrizeModalOpen(true);
      },
    });
  };

  const formatCurrency = (amount: number | null) =>
    amount === null ? "Mystery Tier" : formatPesos(amount);

  const formatPrizeHeadline = (prize: PrizeTierItem): string => {
    const rewardType = prize.rewardType ?? "cash";
    if (rewardType === "item") {
      return prize.label[locale] || prize.tierName[locale];
    }
    if (rewardType === "try_again") {
      return messages.spin.tryAgainTitle;
    }
    if (rewardType === "no_prize") {
      return messages.spin.noPrizeTitle;
    }
    return eventConfig?.settings.showAmounts === false
      ? prize.tierName[locale]
      : formatCurrency(prize.amountPhp);
  };

  const formatWallOutcome = (entry: PublicWallEntry): { primary: string; secondary: string } => {
    const rewardType = entry.rewardType ?? "cash";
    if (rewardType === "item") {
      return {
        primary: entry.prizeLabel[locale] || entry.prizeTierName[locale],
        secondary: entry.prizeTierName[locale],
      };
    }
    if (rewardType === "try_again") {
      return {
        primary: messages.spin.tryAgainTitle,
        secondary: entry.prizeLabel[locale],
      };
    }
    if (rewardType === "no_prize") {
      return {
        primary: messages.spin.noPrizeTitle,
        secondary: entry.prizeLabel[locale],
      };
    }
    if (entry.amountPhp === null) {
      return {
        primary: entry.prizeTierName[locale],
        secondary: messages.spin.youWon,
      };
    }
    return {
      primary: formatCurrency(entry.amountPhp),
      secondary: entry.prizeTierName[locale],
    };
  };

  const getFieldInputClasses = (hasError: boolean, isMono = false) =>
    [
      "h-10 w-full rounded-xl border px-3.5 text-sm transition-colors duration-200 focus:outline-none",
      isMono ? "font-mono tracking-wider" : "font-sans",
      hasError
        ? "border-rose-500/90 bg-rose-950/30 text-rose-100 placeholder:text-rose-300/40 focus:border-rose-400 ring-1 ring-rose-500/35"
        : "border-[var(--color-border-subtle)] bg-[var(--color-surface-base)]/75 text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)]/45 focus:border-[var(--color-accent-gold)]",
    ].join(" ");

  const isRouletteSplitStage = step === "stage" || step === "reveal";
  const isCheckingInvite = inviteAccess === null && initialStep !== "wall";
  const isInviteBlocked =
    inviteAccess?.state === "expired" ||
    inviteAccess?.state === "revoked" ||
    // "not_found" only blocks when we are NOT on the form step.
    // On the form step the user can still type a valid code — so don't
    // show the blocked screen (this avoids the flash when returning from
    // the Winners Board on the root landing page where no code is pre-filled).
    (inviteAccess?.state === "not_found" && step !== "form");
  const eventHeadline = eventConfig?.content.title[locale] || messages.intro.greetingDefault;
  const eventSubtitle = eventConfig?.content.subtitle[locale] || messages.intro.subtitleDefault;
  const wallTitle = eventConfig?.content.wallTitle[locale] || messages.wall.title;
  const showGuardianField = eventConfig?.settings.showGuardianField ?? true;
  const isEventClosed = Boolean(eventConfig?.id && eventConfig.status !== "live");
  const spinOutcomeType = spinResult?.entry.rewardType ?? "cash";
  const isLockedOneTimeSpin =
    inviteAccess?.state === "already_used" ||
    (inviteAccess?.state === "active" &&
      !inviteAccess.isOpenPreview &&
      step === "reveal" &&
      spinOutcomeType !== "try_again");

  return (
    <>
      {/* Scene 0: Parol Preloader — dismissed by user tap, also unlocks audio */}
      {showPreloader && (
        <GuestPreloader
          onBegin={() => {
            playUiTap();
            setShowPreloader(false);
          }}
        />
      )}

      <section
        style={{ perspective: "1400px" }}
        className="mx-auto flex h-dvh w-full max-w-7xl flex-col justify-between overflow-hidden px-3.5 pt-2.5 pb-3 sm:px-8 sm:pt-4 sm:pb-6"
      >
        {/* Unified Mobile-First & Widescreen App Bar */}
        <header className="flex shrink-0 items-center justify-between gap-2 pr-[88px] sm:pr-28">
          <div className="flex min-w-0 items-center gap-2">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/20 bg-black/35 text-[var(--color-accent-gold)] backdrop-blur-md sm:h-9 sm:w-9">
              <Compass className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <p className="truncate text-xs font-bold tracking-tight text-white sm:text-sm">
                  {messages.common.appName}
                </p>
                {isOffline && (
                  <StatusBadge variant="warning" dot>
                    Offline
                  </StatusBadge>
                )}
              </div>
              <p className="truncate text-[9px] font-semibold tracking-widest text-[var(--color-accent-gold)] uppercase sm:text-[10px]">
                {inviteCode} • {skyPalette.label}
              </p>
            </div>
          </div>
        </header>

        {/* Main Responsive Stage Area */}
        <div className="relative my-auto flex min-h-0 w-full flex-1 items-center py-1 sm:py-2">
          <AnimatePresence mode="wait" initial={false}>
            {/* =====================================================================
              INVITE VERIFICATION LOADER (Prevents flashing registration form on invalid/expired codes)
             ===================================================================== */}
            {isCheckingInvite && step !== "wall" && (
              <motion.div
                key="scene-verifying-invite"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="mx-auto flex flex-col items-center justify-center text-center"
              >
                <div className="rounded-full border border-white/20 bg-black/50 px-5 py-2.5 shadow-2xl backdrop-blur-xl">
                  <div className="flex items-center gap-2.5">
                    <span className="text-xs font-semibold text-white">
                      Verifying invite {inviteCode}
                    </span>
                    <BouncingDots size="sm" className="text-[var(--color-accent-gold)]" />
                  </div>
                </div>
              </motion.div>
            )}

            {/* =====================================================================
              INVITE LIFECYCLE BLOCKED SCREEN (Expired, Revoked, or Not Found)
             ===================================================================== */}
            {isInviteBlocked && step !== "wall" && inviteAccess && (
              <Slide3DPanel
                key="panel-invite-blocked"
                panelKey="panel-invite-blocked"
                direction={slideDirection}
                className="mx-auto w-full max-w-md"
              >
                <div className="w-full rounded-3xl border border-rose-400/45 bg-[var(--color-surface-glass)] p-5 text-center shadow-2xl backdrop-blur-2xl sm:p-6">
                  <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-rose-400/50 bg-rose-500/20 text-rose-300">
                    {inviteAccess.state === "expired" ? (
                      <Clock className="h-6 w-6" aria-hidden="true" />
                    ) : inviteAccess.state === "revoked" ? (
                      <ShieldAlert className="h-6 w-6" aria-hidden="true" />
                    ) : (
                      <AlertCircle className="h-6 w-6" aria-hidden="true" />
                    )}
                  </div>

                  <div className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/45 px-3 py-0.5 font-mono text-[11px] font-bold text-[var(--color-accent-gold)]">
                    <span>{inviteAccess.codeDisplay}</span>
                    {"nicknameHint" in inviteAccess && inviteAccess.nicknameHint && (
                      <span className="font-sans text-white/70">• {inviteAccess.nicknameHint}</span>
                    )}
                  </div>

                  <h1 className="text-lg font-extrabold tracking-tight text-white sm:text-xl">
                    {inviteAccess.state === "expired"
                      ? messages.invite.expiredTitle
                      : inviteAccess.state === "revoked"
                        ? messages.invite.revokedTitle
                        : messages.invite.invalidTitle}
                  </h1>

                  <p className="mt-1.5 text-xs leading-relaxed text-white/75">
                    {inviteAccess.state === "expired"
                      ? messages.invite.expiredBody
                      : inviteAccess.state === "revoked"
                        ? messages.invite.revokedBody
                        : messages.invite.invalidBody}
                  </p>

                  <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <Button variant="secondary" size="lg" fullWidth asChild>
                      <Link href="/">
                        <Compass className="h-4 w-4 shrink-0 text-[var(--color-accent-gold)]" />
                        <span className="truncate">{messages.invite.openPreviewCta}</span>
                      </Link>
                    </Button>

                    <Button variant="primary" size="lg" fullWidth onClick={handleOpenWall}>
                      <Trophy className="h-4 w-4 shrink-0" />
                      <span className="truncate">{messages.wall.title} →</span>
                    </Button>
                  </div>
                </div>
              </Slide3DPanel>
            )}
            {/* =====================================================================
              SCENE 3.5: "ENTERING THE ROULETTE" CHOREOGRAPHED 3D FLY-IN SCENE
             ===================================================================== */}
            {step === "entering" && (
              <motion.div
                key="scene-entering-roulette"
                initial={{ opacity: 0, scale: 0.88 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 1.06 }}
                transition={{ duration: 0.45 }}
                className="mx-auto flex flex-col items-center justify-center text-center"
              >
                <div className="rounded-full border border-[var(--color-accent-gold)]/60 bg-black/50 px-5 py-2.5 shadow-2xl backdrop-blur-xl sm:px-6 sm:py-3">
                  <div className="flex items-center gap-3">
                    <BouncingDots size="md" className="text-[var(--color-accent-gold)]" />
                    <div className="text-left">
                      <p className="text-[11px] font-bold tracking-widest text-[var(--color-accent-gold)] uppercase">
                        Preparing 3D Roulette Stage
                      </p>
                      <p className="text-xs font-semibold text-white sm:text-sm">
                        Locking verified entry for {displayName}
                      </p>
                    </div>
                  </div>
                </div>
              </motion.div>
            )}

            {/* =====================================================================
              SCENE 4 & 5: ROULETTE STAGE (Mobile Thumb Dock + Desktop Split Layout)
             ===================================================================== */}
            {isRouletteSplitStage && !isCheckingInvite && !isInviteBlocked && (
              <Slide3DPanel
                key="panel-roulette-split"
                panelKey="panel-roulette-split"
                direction={slideDirection}
                className="grid h-full w-full grid-cols-1 items-end gap-4 lg:grid-cols-12 lg:items-center lg:gap-6"
              >
                {/* LEFT COLUMN (Mobile Full Height Thumb Dock, Desktop 7 cols): Open 3D Wheel + Bottom Dock */}
                <div className="flex h-full flex-col justify-end pb-0.5 lg:col-span-7 lg:pb-4">
                  {/* Desktop Top Floating Participant Pill */}
                  <div className="mb-auto hidden items-center gap-3 self-start rounded-full border border-white/15 bg-black/35 px-4 py-1.5 text-xs text-white/85 backdrop-blur-md lg:inline-flex">
                    <span className="h-2 w-2 rounded-full bg-emerald-400" />
                    <span>
                      Participant: <strong className="text-white">{displayName}</strong> (
                      {maskGcash(gcashInput)})
                    </span>
                  </div>

                  {/* Ergonomic Mobile & Desktop Bottom Dock */}
                  {step === "stage" ? (
                    <div className="mx-auto w-full max-w-md rounded-2xl border border-white/20 bg-[var(--color-surface-glass)] p-3.5 text-center shadow-2xl backdrop-blur-xl sm:rounded-3xl sm:p-4">
                      <div className="mb-2.5 grid grid-cols-2 gap-2 text-xs text-white/85 lg:flex lg:items-center lg:justify-between">
                        <Button
                          variant="pill"
                          size="sm"
                          fullWidth
                          className="lg:w-auto"
                          disabled={isSubmitting || mode === "spinning"}
                          onClick={handleBackToRegistration}
                        >
                          <ArrowLeft className="h-3.5 w-3.5 shrink-0 text-[var(--color-accent-gold)]" />
                          <span className="truncate">{messages.common.backToRegistration}</span>
                        </Button>

                        {/* Mobile-only Winners Board drawer trigger */}
                        <Button
                          variant="accentPill"
                          size="sm"
                          fullWidth
                          onClick={handleOpenWall}
                          className="lg:hidden"
                        >
                          <Trophy className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">{messages.wall.title}</span>
                        </Button>
                      </div>

                      <p className="mb-2 truncate text-xs font-semibold text-[var(--color-accent-gold)]">
                        {displayName} • {maskGcash(gcashInput)}
                      </p>

                      <FieldValidationMessage
                        id="stage-spin-validation-msg"
                        message={stageError}
                        className="mb-2 flex justify-center"
                      />

                      {!turnstileToken && !isLockedOneTimeSpin && !isEventClosed && !isOffline && (
                        <TurnstileWidget
                          appearance="always"
                          onVerify={(token) => {
                            setTurnstileToken(token);
                            setStageError(null);
                          }}
                          onExpire={() => setTurnstileToken("")}
                          onError={() =>
                            setStageError(
                              "Security widget failed to load. Check Turnstile hostname settings.",
                            )
                          }
                          className="mb-2 flex justify-center"
                        />
                      )}

                      <Button
                        variant="primary"
                        size="lg"
                        fullWidth
                        loading={isSubmitting || mode === "spinning"}
                        disabled={isOffline || isSubmitting || mode === "spinning"}
                        onClick={handleSpinWheel}
                      >
                        {isOffline
                          ? messages.common.waitingForSignal
                          : isSubmitting || mode === "spinning"
                            ? messages.spin.spinning.replace(/\.+$/, "")
                            : messages.spin.readyToSpin}
                      </Button>
                    </div>
                  ) : (
                    spinResult && (
                      <div className="mx-auto w-full max-w-md rounded-2xl border border-[var(--color-accent-gold)]/55 bg-[var(--color-surface-glass)] p-3 text-center shadow-2xl backdrop-blur-xl sm:rounded-3xl sm:p-4">
                        <div className="mb-2.5 grid grid-cols-2 gap-2 text-xs text-white/85 lg:flex lg:items-center lg:justify-between">
                          {isLockedOneTimeSpin ? (
                            <Button
                              variant="pill"
                              size="sm"
                              fullWidth
                              className="lg:w-auto"
                              asChild
                            >
                              <Link href="/">
                                <Compass className="h-3.5 w-3.5 shrink-0 text-[var(--color-accent-gold)]" />
                                <span className="truncate">{messages.invite.openPreviewCta}</span>
                              </Link>
                            </Button>
                          ) : (
                            <Button
                              variant="pill"
                              size="sm"
                              fullWidth
                              className="lg:w-auto"
                              onClick={handleBackToRegistration}
                            >
                              <ArrowLeft className="h-3.5 w-3.5 shrink-0 text-[var(--color-accent-gold)]" />
                              <span className="truncate">{messages.common.backToRegistration}</span>
                            </Button>
                          )}

                          <Button
                            variant="accentPill"
                            size="sm"
                            fullWidth
                            onClick={handleOpenWall}
                            className="lg:hidden"
                          >
                            <Trophy className="h-3.5 w-3.5 shrink-0" />
                            <span className="truncate">{messages.wall.title}</span>
                          </Button>
                        </div>

                        {spinOutcomeType === "try_again" ? (
                          <Button variant="primary" size="lg" fullWidth onClick={handleSpinAgain}>
                            <RotateCcw className="h-4 w-4 shrink-0" />
                            <span className="truncate">{messages.spin.spinAgainCta} →</span>
                          </Button>
                        ) : (
                          <Button
                            variant="primary"
                            size="lg"
                            fullWidth
                            onClick={() => {
                              playUiTap();
                              setIsPrizeModalOpen(true);
                            }}
                          >
                            {spinOutcomeType === "item" ? (
                              <Gift className="h-4 w-4 shrink-0" />
                            ) : spinOutcomeType === "no_prize" ? (
                              <Heart className="h-4 w-4 shrink-0" />
                            ) : (
                              <Trophy className="h-4 w-4 shrink-0" />
                            )}
                            <span className="truncate">
                              {spinOutcomeType === "no_prize"
                                ? messages.spin.noPrizeTitle
                                : spinOutcomeType === "item"
                                  ? `${messages.spin.giftUnlocked}: ${formatWallOutcome(spinResult.entry).primary}`
                                  : `${messages.spin.youWon}: ${formatWallOutcome(spinResult.entry).primary}`}
                            </span>
                          </Button>
                        )}
                      </div>
                    )
                  )}
                </div>

                {/* RIGHT COLUMN (Desktop 5 cols): Live Winners Board Card beside the 3D Roulette! */}
                <aside className="hidden h-full max-h-[76dvh] flex-col justify-center lg:col-span-5 lg:flex">
                  <div className="flex max-h-full w-full flex-col rounded-3xl border border-white/20 bg-[var(--color-surface-glass)] p-5 shadow-2xl backdrop-blur-2xl">
                    <div className="mb-3.5 flex shrink-0 items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Trophy className="h-4 w-4 text-[var(--color-accent-gold)]" />
                        <h2 className="text-base font-bold text-white">{wallTitle}</h2>
                      </div>
                      <div className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/40 px-2.5 py-1 text-[11px] text-[var(--color-accent-gold)]">
                        <Shield className="h-3 w-3" />
                        <span>Privacy Masked</span>
                      </div>
                    </div>

                    <p className="mb-3 text-left text-xs text-white/70">{messages.wall.subtitle}</p>

                    {wallEntries.length === 0 ? (
                      <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-white/15 bg-black/25 px-4 py-10 text-center">
                        <Trophy className="mb-2 h-7 w-7 text-[var(--color-accent-gold)]/70" />
                        <p className="text-xs font-bold text-white">No winners recorded yet</p>
                        <p className="mt-1 max-w-[220px] text-[11px] text-white/60">
                          Be the first to spin the 3D wheel and appear on {wallTitle}.
                        </p>
                      </div>
                    ) : (
                      <ScrollArea
                        maxHeightClass="max-h-full"
                        className="min-h-0 flex-1 space-y-2.5"
                      >
                        {wallEntries.map((item) => {
                          const isJustWon = spinResult?.entry.spinId === item.spinId;
                          return (
                            <article
                              key={item.spinId}
                              className={`flex items-center justify-between rounded-2xl border px-3.5 py-2.5 transition-colors ${
                                isJustWon
                                  ? "border-[var(--color-accent-gold)] bg-[var(--color-accent-gold)]/15 shadow-md"
                                  : "border-white/15 bg-black/40 hover:border-[var(--color-accent-gold)]/50"
                              }`}
                            >
                              <div className="flex items-center gap-3">
                                <span
                                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/25"
                                  style={{ backgroundColor: item.prizeColor }}
                                  aria-hidden="true"
                                >
                                  {item.rewardType === "item" ? (
                                    <Gift className="h-3.5 w-3.5 text-white" />
                                  ) : (
                                    <Sparkles className="h-3.5 w-3.5 text-white" />
                                  )}
                                </span>
                                <div className="text-left">
                                  <h3 className="text-xs font-bold text-white sm:text-sm">
                                    {item.displayName}
                                  </h3>
                                  <p className="font-mono text-[11px] text-white/65">
                                    {item.gcashMasked}
                                  </p>
                                </div>
                              </div>

                              <div className="text-right">
                                <p className="text-sm font-extrabold text-[var(--color-accent-gold)] sm:text-base">
                                  {formatWallOutcome(item).primary}
                                </p>
                                <p className="text-[11px] text-white/65">
                                  {formatWallOutcome(item).secondary}
                                </p>
                              </div>
                            </article>
                          );
                        })}
                      </ScrollArea>
                    )}
                  </div>
                </aside>
              </Slide3DPanel>
            )}

            {/* =====================================================================
              SCENE 2 & 3: REGISTRATION & CONFIRM (Mobile Compact Card / Desktop Split)
             ===================================================================== */}
            {(step === "form" || step === "confirm") && !isInviteBlocked && !isCheckingInvite && (
              <Slide3DPanel
                key={`panel-${step}`}
                panelKey={`panel-${step}`}
                direction={slideDirection}
                className="grid h-full w-full grid-cols-1 items-center gap-4 lg:grid-cols-12 lg:gap-6"
              >
                {/* LEFT SHOWCASE COLUMN (Desktop 7 cols) */}
                <div className="hidden h-full flex-col justify-between py-4 text-left lg:col-span-7 lg:flex">
                  <div className="max-w-xl space-y-3">
                    <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3.5 py-1 text-xs font-semibold text-[var(--color-accent-gold)] backdrop-blur-md">
                      <SunMedium className="h-3.5 w-3.5" />
                      <span>{skyPalette.label} • Interactive 3D Stage</span>
                    </div>

                    <h1 className="text-4xl font-extrabold tracking-tight text-white xl:text-5xl">
                      {eventHeadline}
                    </h1>

                    <p className="max-w-md text-sm leading-relaxed text-white/75">
                      {eventSubtitle}
                    </p>
                  </div>

                  {/* Bottom Prize Tiers & Recent Winners Strip */}
                  <div className="space-y-3">
                    <div className="flex flex-wrap gap-2">
                      {activePrizes
                        .filter((p) => {
                          const rType = p.rewardType ?? "cash";
                          return rType === "cash" || rType === "item";
                        })
                        .slice(0, 4)
                        .map((prize) => (
                          <div
                            key={prize.id}
                            className="flex items-center gap-2 rounded-2xl border border-white/15 bg-black/35 px-3 py-2 backdrop-blur-md"
                          >
                            <span
                              className="h-2.5 w-2.5 rounded-full"
                              style={{ backgroundColor: prize.color }}
                            />
                            <div className="text-left">
                              <p className="text-xs font-extrabold text-white">
                                {formatPrizeHeadline(prize)}
                              </p>
                              <p className="text-[10px] text-white/65">{prize.tierName[locale]}</p>
                            </div>
                          </div>
                        ))}
                    </div>

                    <div className="flex w-fit items-center gap-3 rounded-2xl border border-white/15 bg-black/35 px-3.5 py-2 backdrop-blur-md">
                      <Trophy className="h-4 w-4 shrink-0 text-[var(--color-accent-gold)]" />
                      <div className="flex items-center gap-2 text-xs text-white/85">
                        <span className="font-semibold text-[var(--color-accent-gold)]">
                          {wallTitle}:
                        </span>
                        {wallEntries.length === 0 ? (
                          <span className="text-white/65">Waiting for the first spin</span>
                        ) : (
                          wallEntries.slice(0, 2).map((entry) => (
                            <span
                              key={entry.spinId}
                              className="rounded-full border border-white/15 bg-white/5 px-2.5 py-0.5 text-[11px]"
                            >
                              <strong className="text-white">{entry.displayName}</strong> •{" "}
                              <span className="text-[var(--color-accent-gold)]">
                                {formatWallOutcome(entry).primary}
                              </span>
                            </span>
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* RIGHT FORM / CONFIRM COLUMN (Mobile-first compact card, Desktop 5 cols) */}
                <div className="custom-scroll-area mx-auto max-h-full w-full max-w-lg overflow-y-auto pr-0.5 lg:col-span-5">
                  {/* Mobile-only compact title & prize preview pill */}
                  <div className="mb-2.5 text-center lg:hidden">
                    <p className="text-xl font-bold tracking-tight text-white sm:text-2xl">
                      {eventHeadline}
                    </p>
                    <p className="mt-0.5 text-[11px] text-white/75 sm:text-xs">{eventSubtitle}</p>
                  </div>

                  {step === "form" ? (
                    <form
                      onSubmit={handleReviewDetails}
                      noValidate
                      className="w-full rounded-2xl border border-white/20 bg-[var(--color-surface-glass)] p-4 shadow-2xl backdrop-blur-2xl sm:rounded-3xl sm:p-6"
                    >
                      <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex min-w-0 items-center gap-2 text-xs font-semibold text-[var(--color-accent-gold)] sm:text-sm">
                          <Award className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span className="truncate">{messages.entry.cardTitle}</span>
                        </div>

                        <div className="flex w-full min-w-0 items-center gap-2 sm:w-auto sm:shrink-0 sm:gap-1.5">
                          {(hasSavedDraft ||
                            Boolean(
                              displayName.trim() || gcashInput.trim() || guardianName.trim(),
                            )) && (
                            <Button
                              variant="pill"
                              size="sm"
                              onClick={handleClearSavedDetails}
                              title={messages.common.clearMyDetails}
                              className="min-w-0 flex-1 sm:flex-none"
                            >
                              <Trash2 className="h-3 w-3 shrink-0 text-rose-300" />
                              <span className="truncate text-[11px]">
                                {messages.common.clearMyDetails}
                              </span>
                            </Button>
                          )}

                          {/* Mobile-only Winners Board button */}
                          <Button
                            variant="accentPill"
                            size="sm"
                            onClick={handleOpenWall}
                            className="min-w-0 flex-1 lg:hidden"
                          >
                            <span className="truncate">{messages.wall.title} →</span>
                          </Button>
                        </div>
                      </div>

                      {isEventClosed && eventConfig && (
                        <output className="mb-3 flex items-start gap-2 rounded-xl border border-amber-400/45 bg-amber-500/15 px-3 py-2 text-left text-[11px] leading-snug text-amber-100">
                          <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" />
                          <span>
                            {eventConfig.status === "ended"
                              ? "This event has concluded. You can still view the Winners Board."
                              : eventConfig.status === "paused"
                                ? "This event is currently paused by the organizer. Please check back shortly."
                                : "This event is still in setup mode and not accepting spins yet."}
                          </span>
                        </output>
                      )}

                      <div className="space-y-2.5 text-left sm:space-y-3">
                        {/* Field 1: Full Name */}
                        <div>
                          <label
                            htmlFor="displayName"
                            className={`mb-1 block truncate text-xs font-semibold leading-5 transition-colors ${
                              fieldErrors.displayName ? "text-rose-300" : "text-white"
                            }`}
                          >
                            {messages.entry.nameLabel}
                          </label>
                          <input
                            ref={nameInputRef}
                            id="displayName"
                            type="text"
                            required
                            maxLength={50}
                            autoComplete="name"
                            value={displayName}
                            onChange={(e) => {
                              setDisplayName(e.target.value);
                              setDirtyFields((prev) => ({ ...prev, displayName: true }));
                            }}
                            onBlur={() => handleFieldBlur("displayName", displayName)}
                            placeholder={messages.entry.namePlaceholder}
                            aria-invalid={Boolean(fieldErrors.displayName)}
                            aria-describedby={
                              fieldErrors.displayName ? "displayName-validation-msg" : undefined
                            }
                            className={getFieldInputClasses(Boolean(fieldErrors.displayName))}
                          />
                          <FieldValidationMessage
                            id="displayName-validation-msg"
                            message={fieldErrors.displayName}
                          />
                        </div>

                        {/* Aligned Row: GCash Number & Optional Guardian / Representative */}
                        <div
                          className={`grid grid-cols-1 items-start gap-2.5 sm:gap-3 ${
                            showGuardianField ? "sm:grid-cols-2" : ""
                          }`}
                        >
                          <div>
                            <label
                              htmlFor="gcashNumber"
                              className={`mb-1 block truncate text-xs font-semibold leading-5 transition-colors ${
                                fieldErrors.gcashNumber ? "text-rose-300" : "text-white"
                              }`}
                            >
                              {messages.entry.gcashLabel}
                            </label>
                            <input
                              ref={gcashInputRef}
                              id="gcashNumber"
                              type="tel"
                              inputMode="numeric"
                              autoComplete="tel"
                              required
                              value={gcashInput}
                              onChange={(e) => {
                                setGcashInput(formatGcash(e.target.value));
                                setDirtyFields((prev) => ({ ...prev, gcashNumber: true }));
                              }}
                              onBlur={() => handleFieldBlur("gcashNumber", gcashInput)}
                              placeholder={messages.entry.gcashPlaceholder}
                              aria-invalid={Boolean(fieldErrors.gcashNumber)}
                              aria-describedby={
                                fieldErrors.gcashNumber ? "gcashNumber-validation-msg" : undefined
                              }
                              className={getFieldInputClasses(
                                Boolean(fieldErrors.gcashNumber),
                                true,
                              )}
                            />
                            <FieldValidationMessage
                              id="gcashNumber-validation-msg"
                              message={fieldErrors.gcashNumber}
                            />
                          </div>

                          {showGuardianField && (
                            <div>
                              <label
                                htmlFor="guardianName"
                                className={`mb-1 block truncate text-xs font-semibold leading-5 transition-colors ${
                                  fieldErrors.guardianName ? "text-rose-300" : "text-white/75"
                                }`}
                              >
                                {messages.entry.guardianLabel}
                              </label>
                              <input
                                ref={guardianInputRef}
                                id="guardianName"
                                type="text"
                                maxLength={50}
                                value={guardianName}
                                onChange={(e) => {
                                  setGuardianName(e.target.value);
                                  setDirtyFields((prev) => ({ ...prev, guardianName: true }));
                                }}
                                onBlur={() => handleFieldBlur("guardianName", guardianName)}
                                placeholder={messages.entry.guardianPlaceholder}
                                aria-invalid={Boolean(fieldErrors.guardianName)}
                                aria-describedby={
                                  fieldErrors.guardianName
                                    ? "guardianName-validation-msg"
                                    : undefined
                                }
                                className={getFieldInputClasses(Boolean(fieldErrors.guardianName))}
                              />
                              <FieldValidationMessage
                                id="guardianName-validation-msg"
                                message={fieldErrors.guardianName}
                              />
                            </div>
                          )}
                        </div>

                        {/* Field 4: Consent Checkbox */}
                        <div>
                          <label
                            className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-2.5 text-[11px] leading-snug transition-colors sm:text-xs ${
                              fieldErrors.consentGiven
                                ? "border-rose-500/85 bg-rose-950/25 text-rose-200"
                                : "border-white/15 bg-black/35 text-white/75"
                            }`}
                          >
                            <input
                              ref={consentInputRef}
                              type="checkbox"
                              checked={consentGiven}
                              onChange={(e) => {
                                const checked = e.target.checked;
                                setConsentGiven(checked);
                                setDirtyFields((prev) => ({ ...prev, consentGiven: true }));
                                setFieldErrors((prev) => ({
                                  ...prev,
                                  consentGiven: checked
                                    ? undefined
                                    : translateValidationKey("consentRequired"),
                                }));
                              }}
                              aria-invalid={Boolean(fieldErrors.consentGiven)}
                              aria-describedby={
                                fieldErrors.consentGiven ? "consentGiven-validation-msg" : undefined
                              }
                              className="mt-0.5 h-4 w-4 shrink-0 rounded accent-[var(--color-accent-gold)]"
                            />
                            <span>{messages.entry.consentLabel}</span>
                          </label>
                          <FieldValidationMessage
                            id="consentGiven-validation-msg"
                            message={fieldErrors.consentGiven}
                          />
                        </div>
                      </div>

                      <Button
                        type="submit"
                        variant="primary"
                        size="lg"
                        fullWidth
                        disabled={isEventClosed}
                        className="mt-3.5"
                      >
                        {messages.entry.continueToConfirm}
                      </Button>
                    </form>
                  ) : (
                    <div className="w-full rounded-2xl border border-[var(--color-accent-gold)]/60 bg-[var(--color-surface-glass)] p-4 shadow-2xl backdrop-blur-2xl sm:rounded-3xl sm:p-6">
                      <div className="mb-2 flex items-center justify-center gap-2 text-sm font-semibold text-[var(--color-accent-gold)]">
                        <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                        <span>{messages.entry.confirmSheetTitle}</span>
                      </div>

                      <p className="mb-3 text-center text-xs text-white/75">
                        {messages.entry.confirmSheetHint}
                      </p>

                      <div className="space-y-2 rounded-2xl border border-white/15 bg-black/45 p-3.5 text-left">
                        <div>
                          <span className="text-[11px] uppercase tracking-wider text-white/60">
                            {messages.entry.nameLabel}
                          </span>
                          <p className="text-base font-bold text-white">{displayName}</p>
                        </div>
                        <div>
                          <span className="text-[11px] uppercase tracking-wider text-white/60">
                            {messages.entry.gcashLabel}
                          </span>
                          <p className="font-mono text-xl font-bold tracking-wider text-[var(--color-accent-gold)]">
                            {gcashInput}
                          </p>
                          <p className="text-[11px] text-white/60">
                            Public display: {maskGcash(gcashInput)}
                          </p>
                        </div>
                      </div>

                      <TurnstileWidget
                        onVerify={(token) => {
                          setTurnstileToken(token);
                          setStageError(null);
                        }}
                        onExpire={() => setTurnstileToken("")}
                        onError={() =>
                          setStageError(
                            "Security widget failed to load. Check Turnstile hostname settings.",
                          )
                        }
                        className="mt-3 flex justify-center"
                      />

                      <div className="mt-4 grid grid-cols-2 gap-2.5">
                        <Button
                          variant="secondary"
                          size="lg"
                          fullWidth
                          onClick={() => navigateWith3DSlide("form", -1)}
                        >
                          <span className="truncate">{messages.common.backToEdit}</span>
                        </Button>
                        <Button
                          variant="primary"
                          size="lg"
                          fullWidth
                          onClick={handleEnterSpinStage}
                        >
                          <span className="truncate">{messages.common.confirmAndProceed}</span>
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              </Slide3DPanel>
            )}

            {/* =====================================================================
              SCENE 6: DEDICATED WINNERS BOARD VIEW (Mobile & Direct /wall Route)
             ===================================================================== */}
            {step === "wall" && (
              <Slide3DPanel
                key="panel-wall"
                panelKey="panel-wall"
                direction={slideDirection}
                className="mx-auto flex max-h-full w-full max-w-2xl flex-col lg:ml-auto lg:mr-0 lg:max-w-xl"
              >
                <div className="flex max-h-[76dvh] w-full flex-col rounded-2xl border border-white/20 bg-[var(--color-surface-glass)] p-4 shadow-2xl backdrop-blur-2xl sm:rounded-3xl sm:p-6">
                  <div className="mb-3 flex shrink-0 items-center justify-between">
                    <Button variant="pill" size="sm" onClick={handleCloseWall}>
                      <ArrowLeft className="h-3.5 w-3.5 text-[var(--color-accent-gold)]" />
                      <span>Back</span>
                    </Button>

                    <div className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/45 px-2.5 py-1 text-[11px] text-[var(--color-accent-gold)]">
                      <Shield className="h-3 w-3" />
                      <span>Privacy Masked</span>
                    </div>
                  </div>

                  {wallEntries.length === 0 ? (
                    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/15 bg-black/25 px-5 py-12 text-center">
                      <Trophy className="mb-2.5 h-8 w-8 text-[var(--color-accent-gold)]/75" />
                      <p className="text-sm font-bold text-white">No winners on {wallTitle} yet</p>
                      <p className="mt-1 max-w-xs text-xs text-white/60">
                        Completed spins will appear here live with privacy-masked GCash numbers.
                      </p>
                    </div>
                  ) : (
                    <ScrollArea maxHeightClass="max-h-full" className="min-h-0 flex-1 space-y-2.5">
                      {wallEntries.map((item) => {
                        const formatted = formatWallOutcome(item);
                        return (
                          <article
                            key={item.spinId}
                            className="flex items-center justify-between rounded-2xl border border-white/15 bg-black/45 px-3.5 py-2.5"
                          >
                            <div className="flex items-center gap-3">
                              <span
                                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/25"
                                style={{ backgroundColor: item.prizeColor }}
                                aria-hidden="true"
                              >
                                {item.rewardType === "item" ? (
                                  <Gift className="h-3.5 w-3.5 text-white" />
                                ) : (
                                  <Sparkles className="h-3.5 w-3.5 text-white" />
                                )}
                              </span>
                              <div className="text-left">
                                <h2 className="text-xs font-bold text-white sm:text-sm">
                                  {item.displayName}
                                </h2>
                                <p className="font-mono text-[11px] text-white/65">
                                  {item.gcashMasked}
                                </p>
                              </div>
                            </div>

                            <div className="text-right">
                              <p className="text-sm font-extrabold text-[var(--color-accent-gold)] sm:text-base">
                                {formatted.primary}
                              </p>
                              <p className="text-[11px] text-white/65">{formatted.secondary}</p>
                            </div>
                          </article>
                        );
                      })}
                    </ScrollArea>
                  )}
                </div>
              </Slide3DPanel>
            )}
          </AnimatePresence>
        </div>

        {/* =====================================================================
          CELEBRATION PRIZE MODAL POPUP (Reusable <Modal /> Component)
         ===================================================================== */}
        <Modal
          open={step === "reveal" && Boolean(spinResult) && isPrizeModalOpen}
          onClose={() => setIsPrizeModalOpen(false)}
          glowColorHex={spinResult?.entry.prizeColor}
          footer={
            spinResult && (
              <div className="grid w-full grid-cols-1 gap-2.5 sm:grid-cols-2">
                {isLockedOneTimeSpin ? (
                  <Button variant="secondary" size="lg" fullWidth asChild>
                    <Link href="/">
                      <Compass className="h-3.5 w-3.5 shrink-0 text-[var(--color-accent-gold)]" />
                      <span className="truncate">{messages.invite.openPreviewCta}</span>
                    </Link>
                  </Button>
                ) : spinOutcomeType === "try_again" ? (
                  <Button variant="secondary" size="lg" fullWidth onClick={handleOpenWall}>
                    <Trophy className="h-3.5 w-3.5 shrink-0 text-[var(--color-accent-gold)]" />
                    <span className="truncate">{messages.wall.title}</span>
                  </Button>
                ) : (
                  <Button
                    variant="secondary"
                    size="lg"
                    fullWidth
                    onClick={handleBackToRegistration}
                  >
                    <ArrowLeft className="h-3.5 w-3.5 shrink-0 text-[var(--color-accent-gold)]" />
                    <span className="truncate">{messages.common.backToRegistration}</span>
                  </Button>
                )}

                {spinOutcomeType === "try_again" ? (
                  <Button variant="primary" size="lg" fullWidth onClick={handleSpinAgain}>
                    <RotateCcw className="h-4 w-4 shrink-0" />
                    <span className="truncate">{messages.spin.spinAgainCta} →</span>
                  </Button>
                ) : (
                  <Button variant="primary" size="lg" fullWidth onClick={handleOpenWall}>
                    <Trophy className="h-4 w-4 shrink-0" />
                    <span className="truncate">{messages.wall.title} →</span>
                  </Button>
                )}
              </div>
            )
          }
        >
          {spinResult && (
            <div className="-mt-3 flex flex-col items-center text-center" aria-live="assertive">
              {spinOutcomeType === "try_again" ? (
                <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl border-2 border-sky-400/70 bg-sky-500/20 text-sky-300 shadow-[0_0_30px_rgba(56,189,248,0.3)]">
                  <RotateCcw className="h-7 w-7" aria-hidden="true" />
                </div>
              ) : spinOutcomeType === "no_prize" ? (
                <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl border-2 border-rose-400/60 bg-rose-500/20 text-rose-200 shadow-[0_0_24px_rgba(244,63,94,0.25)]">
                  <Heart className="h-7 w-7" aria-hidden="true" />
                </div>
              ) : spinOutcomeType === "item" ? (
                <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl border-2 border-[var(--color-accent-gold)]/70 bg-[var(--color-accent-gold)]/20 text-[var(--color-accent-gold)] shadow-[0_0_30px_rgba(229,184,75,0.35)]">
                  <Gift
                    className={reducedMotion ? "h-7 w-7" : "h-7 w-7 animate-bounce"}
                    aria-hidden="true"
                  />
                </div>
              ) : (
                <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl border-2 border-[var(--color-accent-gold)]/70 bg-[var(--color-accent-gold)]/20 text-[var(--color-accent-gold)] shadow-[0_0_30px_rgba(229,184,75,0.35)]">
                  <Trophy
                    className={reducedMotion ? "h-7 w-7" : "h-7 w-7 animate-bounce"}
                    aria-hidden="true"
                  />
                </div>
              )}

              <div className="inline-flex items-center gap-1.5 rounded-full border border-[var(--color-accent-gold)]/50 bg-[var(--color-accent-gold)]/15 px-3.5 py-1 text-[11px] font-extrabold tracking-widest text-[var(--color-accent-gold)] uppercase">
                {spinOutcomeType === "try_again" || spinOutcomeType === "no_prize" ? (
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <PartyPopper className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>
                  {spinOutcomeType === "try_again"
                    ? spinResult.entry.prizeTierName[locale]
                    : spinOutcomeType === "no_prize"
                      ? spinResult.entry.prizeTierName[locale]
                      : spinOutcomeType === "item"
                        ? messages.spin.giftUnlocked
                        : messages.spin.youWon}
                </span>
              </div>

              <h2 className="mt-2.5 text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
                {spinOutcomeType === "try_again" ? (
                  <span>{messages.spin.tryAgainTitle}</span>
                ) : spinOutcomeType === "no_prize" ? (
                  <span>{messages.spin.noPrizeTitle}</span>
                ) : spinOutcomeType === "item" ? (
                  <span>
                    {spinResult.entry.prizeLabel[locale] || spinResult.entry.prizeTierName[locale]}
                  </span>
                ) : spinResult.entry.amountPhp !== null ? (
                  <span className="text-4xl sm:text-5xl">
                    <CountUpCurrency amountPhp={spinResult.entry.amountPhp} />
                  </span>
                ) : (
                  <span>{spinResult.entry.prizeTierName[locale]}</span>
                )}
              </h2>

              <p className="mt-1 text-xs font-bold tracking-wider text-[var(--color-accent-gold)] uppercase sm:text-sm">
                {spinOutcomeType === "item"
                  ? spinResult.entry.prizeTierName[locale]
                  : `${spinResult.entry.prizeTierName[locale]} — ${spinResult.entry.prizeLabel[locale]}`}
              </p>

              {(spinOutcomeType === "try_again" || spinOutcomeType === "no_prize") && (
                <p className="mt-2 max-w-sm text-xs leading-relaxed text-white/75">
                  {spinOutcomeType === "try_again"
                    ? messages.spin.tryAgainBody
                    : messages.spin.noPrizeBody}
                </p>
              )}

              {/* Verified Participant / Winner Summary Card */}
              <div className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl border border-white/15 bg-black/50 px-3.5 py-2.5 text-xs text-white/85">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                <span className="truncate">
                  {spinOutcomeType === "cash" || spinOutcomeType === "item"
                    ? "Verified Winner: "
                    : "Participant: "}
                  <strong className="text-white">{spinResult.entry.displayName}</strong> (
                  {spinResult.entry.gcashMasked})
                </span>
              </div>

              {/* Idempotent One-Time Spin Replay Notice */}
              {spinResult.idempotentReplay && (
                <p className="mt-2.5 w-full rounded-xl border border-[var(--color-accent-gold)]/35 bg-[var(--color-accent-gold)]/10 px-3 py-1.5 text-[11px] leading-snug text-[var(--color-accent-gold)]">
                  {messages.spin.alreadySpunNotice}
                </p>
              )}
            </div>
          )}
        </Modal>
      </section>
    </>
  );
}
