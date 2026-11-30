# 🗺️ Project Roadmap — Spin the Wheel (3D Event Prize Platform)

> **Last updated:** 2026-11-29 · **Related docs:** [PLAN.md](./PLAN.md) · [MOTION.md](./MOTION.md) · [GEMINI.md](../GEMINI.md)

---

## Visual Roadmap

```mermaid
flowchart LR
    P1["Phase 1: Foundation\n✅ DONE"] --> P2A["Phase 2A: Guest Flow & Validation\n✅ DONE"]
    P2A --> P4A["Phase 4A: 3D Wheel & Time-of-Day Stage\n✅ DONE"]
    P4A --> P3["Phase 3: Admin Dashboard (/admin)\n✅ DONE"]
    P3 --> P2B["Phase 2B: Invite Lifecycle & Offline Sync\n✅ DONE"]
    P2B --> P5["Phase 5: Live Supabase, Auth & PWA Worker\n🎯 NEXT"]
    P5 --> P6["Phase 6: Playwright Mobile E2E & Production Launch\n⏳ UPCOMING"]
```

---

## Phase-by-Phase Status

### ✅ Phase 1 — Foundation & Security Core (Completed)
- [x] Next.js 15 (App Router) + React 19 + TypeScript (`strict: true`) + Tailwind CSS v4 + Biome scaffold
- [x] Reusable CSS design tokens (`src/styles/tokens.css`) & theme preset contract (`src/themes/studio-default/`)
- [x] Zero-dependency typed i18n (`messages/en.json`, `messages/fil.json`) with instant `EN ⇄ FIL` toggle
- [x] Strict GCash utilities (`normalizeGcash`, `isValidGcash`, `formatGcash`, RA 10173 `maskGcash`) + unit tests
- [x] Shared Zod validation schemas (Name, GCash, EventConfig, Zero-PII Analytics) + unit tests
- [x] Deterministic wheel landing math & weighted stock selection math (`src/lib/spin-math.ts`) + unit tests
- [x] High-entropy unambiguous invite code generator & SHA-256 hashing (`src/lib/security/invite-code.ts`) + unit tests
- [x] Initial Supabase migration (`supabase/migrations/0001_initial_schema.sql`) with RLS, `public_wall` view, rate limiter, and atomic `fn_spin()`

### ✅ Phase 2A & 4A — Mobile-First Guest Flow & 3D Roulette Stage (Completed)
- [x] Single persistent R3F `<Canvas>` with tier-adaptive Bloom and automatic quality-tier scaling
- [x] Solid 3D segmented Prize Wheel with high-DPI radial 3D prize plaques, 24 chasing rim LEDs, brass pegs, pointer flapper, and 3D landing shockwave ring
- [x] `prompt.md`-inspired 3D interactions: real-time cursor tilt, 12 floating pointer-repelled 3D gems across 3 parallax layers, rising translucent orbs, and 720° implode/explode transition
- [x] Time-of-Day dynamic sky & 3D lighting engine (Dawn, Morning Daylight, Midday, Sunset Afternoon, Twilight, Night)
- [x] Non-scrollable `100dvh` mobile-first & widescreen split layout (Left 3D Roulette, Right Registration & Live Winners Board)
- [x] Reusable `<FieldValidationMessage />` (calm 650ms post-typing debounce, red invalid input states) & reusable `<Button />` (`cva` standardized sizing)
- [x] Multi-wave side-cannon celebration fireworks, Web Audio synthesized wind-up/tick/fanfare cues, and session persistence across hard refreshes (`F5`)

---

### ✅ Phase 3 — Admin Dashboard & Dynamic Event Engine (`/admin`) (Completed)
- [x] **3.1 Admin Shell & Navigation (`/admin`):** Responsive glass dashboard layout (Overview, Events, Prizes, Invites & QR, Participants & Payouts, Analytics, Audit Log) + quick link to live 3D Stage
- [x] **3.2 Dynamic Event & Content Configurator:** Edit event title, subtitle, Winners Board title, and settings (`showAmounts`, `soundsEnabled`, `showGuardianField`, `budgetCapPhp`, event status `draft | live | paused | ended`)
- [x] **3.3 Dynamic Prize Pool & Live 3D Wheel Sync:** Add, edit, reorder, or toggle prizes (label, tier, peso amount, color, weight, stock) with live probability % and budget verification — **dynamically updating the 3D Wheel segments & plaques**
- [x] **3.4 Invite Link & QR Code Generator:** Generate one-time invite codes (`/s/XXXX-XXXX`) with nickname hints and **expiration dates**, one-click **Extend / Revoke**, and printable QR cards (`qrcode`)
- [x] **3.5 Participants & Payout Manager ("Users"):** View **full unmasked GCash numbers** (admin-only), search/filter participants, mark payouts `pending → sent` with GCash reference number, edit participant typos, or void a spin
- [x] **3.6 Analytics Suite (6 Custom Animated SVG + Motion Widgets):**
  1. Conversion Funnel (`Invite Opened → Registered → Spun → Revealed`)
  2. Budget Used vs. Cap & Stock Remaining bar
  3. Prize Tier Distribution chart
  4. Payout Status Summary (`Pending / Sent / Failed / Void`)
  5. Device Class & 3D Quality Tier Load-Time metrics
  6. Live Activity & Audit Feed

---

### ✅ Phase 2B — Invite Link Lifecycle (`/s/[code]`) & Offline Auto-Sync (Completed)
- [x] Enforce real per-invite states on `/s/[code]`:
  - **Unused & valid (`/s/P3QR-7V4X`):** Enters Registration & Spin stage (with recipient nickname pre-filled) and locks the invite as `"used"` upon spin completion
  - **Already spun (`/s/K7QX-9M2P`):** Directly snaps the 3D Wheel to the recorded segment and opens the Celebration Prize Modal + Winners Board (idempotent replay)
  - **Expired (`/s/E8XP-2D9K`), Revoked (`/s/R6VK-4W8N`), or Not Found:** Friendly glass status card with organizer contact hint and Winners Board access
- [x] Automatic IndexedDB offline draft persistence (`24h` TTL), user-visible `"Clear saved details"` action, and auto-sync when connection returns (`online` event)

---

### ✅ Phase 5 — Live Supabase, Admin Auth & Hardening *(Completed)*
- [x] Connected `@supabase/ssr` server/client adapters with live Supabase Postgres, `fn_spin()`, Realtime spins publication, and role/RPC security grants (`0001`–`0003` migrations applied)
- [x] Admin login gate (`/admin`) with Supabase Email OTP + Magic Link + cross-tab session sync + `admins` allowlist check + global sign-out
- [x] Cloudflare Turnstile widget on the Confirm step + Postgres-backed rate limiting
- [x] Event-Centric Admin Studio (`Overview` futuristic HUD telemetry, `Events` Directory + Workspace with Live Preview Wheel, `System Settings` dedicated sub-pages, Command Search & Notifications)
- [ ] Serwist (`@serwist/next`) production service worker verification on production build

---

### 🎯 Phase 6 — Guest 3D Polish, Mobile E2E Playwright Tests & Production Launch *(Next)*
- [x] Playwright 6-viewport responsive harness (`playwright.config.ts`, `tests/e2e/admin-responsive.spec.ts`)
- [ ] Full Playwright E2E test suite on mobile viewport (Galaxy A55 `360×800` / iPhone 12): Registration → Confirm → Spin → Reveal → Winners Board & duplicate-spin rejection
- [ ] Lighthouse mobile Performance (≥ 85) and Accessibility (≥ 95) audit
- [ ] Production Vercel + Supabase deployment & soft launch
