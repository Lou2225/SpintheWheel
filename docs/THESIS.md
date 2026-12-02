# Spin the Wheel: Pasko Edition
## A Cinematic 3D Prize-Wheel Web Application
### Technical Documentation

---

> **Project Title:** Spin the Wheel: A Reusable, Event-Agnostic Cinematic 3D Prize-Wheel Engine
> **First Deployment Event:** Pasko 2026
> **Platform:** Progressive Web Application (PWA)
> **Stack:** Next.js · React · TypeScript · Three.js / React Three Fiber · Supabase · Vercel
> **Author / Admin:** Lou (Ninong)
> **Repository:** [github.com/Lou2225/SpintheWheel](https://github.com/Lou2225/SpintheWheel)

---

## Table of Contents

1. [Abstract](#1-abstract)
2. [Introduction](#2-introduction)
   - 2.1 Background and Motivation
   - 2.2 Problem Statement
   - 2.3 Objectives
   - 2.4 Scope and Limitations
3. [Review of Related Literature and Technology](#3-review-of-related-literature-and-technology)
4. [System Design and Architecture](#4-system-design-and-architecture)
   - 4.1 High-Level Architecture
   - 4.2 Frontend Architecture
   - 4.3 Backend Architecture
   - 4.4 Database Design
   - 4.5 Security Architecture
5. [Technology Stack](#5-technology-stack)
6. [Core Features](#6-core-features)
   - 6.1 Guest Experience Flow
   - 6.2 Admin Studio
   - 6.3 Wall of Blessings
   - 6.4 Offline-Tolerant PWA
7. [Cinematic 3D Engine](#7-cinematic-3d-engine)
   - 7.1 Creative Direction: *Gabi ng Parol*
   - 7.2 Single-Canvas WebGL Architecture
   - 7.3 Scene Breakdown
   - 7.4 Motion Principles and Animation
   - 7.5 Quality Tiers and Adaptive Performance
8. [Security and Privacy](#8-security-and-privacy)
   - 8.1 Server-Authoritative Spin
   - 8.2 Data Privacy (RA 10173 Compliance)
   - 8.3 Anti-Cheat Mechanisms
   - 8.4 Row-Level Security
9. [Validation and Data Integrity](#9-validation-and-data-integrity)
10. [Performance Engineering](#10-performance-engineering)
11. [Testing Strategy](#11-testing-strategy)
12. [Deployment and DevOps](#12-deployment-and-devops)
13. [Project Timeline](#13-project-timeline)
14. [Challenges and Design Decisions](#14-challenges-and-design-decisions)
15. [Future Work](#15-future-work)
16. [Conclusion](#16-conclusion)
17. [Appendices](#17-appendices)

---

## 1. Abstract

**Spin the Wheel: Pasko Edition** is a full-stack, cinematic 3D prize-wheel Progressive Web Application (PWA) built for a private Christmas gifting event among a godfather's godchildren (*inaanak*) in the Philippines. The system is simultaneously a **working production application** and a **portfolio-quality engineering artifact**.

The platform allows the administrator (the godfather/godmother) to configure a prize pool, generate single-use invite links for each invitee, and collect entries in a tamper-proof, server-authoritative manner. Each guest opens their personalized invite link, enters their name and GCash mobile wallet number, and spins a **real-time 3D prize wheel** rendered entirely in WebGL using React Three Fiber. The prize is selected by a PostgreSQL stored procedure in a single atomic transaction — the client never influences the outcome. After spinning, every winner's first name and masked GCash number appear on a live, public **Wall of Blessings**.

Beyond the event itself, the engine is **event-agnostic**: theme presets, prize pools, invite management, multilingual content, and analytics are all admin-configurable without code changes. The first theme — *Gabi ng Parol* (a warm, filmic Filipino Christmas night) — ships by December 24, 2026 (Noche Buena).

Key engineering challenges solved include: a server-authoritative, idempotent spin with Postgres row locking; RA 10173 (Data Privacy Act) compliance for GCash number handling; a single persistent WebGL canvas shared across all guest routes to prevent mobile Safari context crashes; adaptive quality tiers for budget Android devices; and an offline-tolerant PWA that caches 3D assets while enforcing network-only on all prize-related writes.

---

## 2. Introduction

### 2.1 Background and Motivation

The *aguinaldo* (Christmas gift-giving) tradition is central to Filipino family culture. During the holiday season, godparents (*ninong/ninang*) give cash gifts to their godchildren (*inaanak*). As families grow and inaanak numbers increase, managing individual cash envelopes becomes logistically complex, especially for overseas or remote godparents who send gifts digitally via GCash — the Philippines' dominant mobile wallet platform.

This project was conceived to digitize and gamify this tradition. Rather than a simple bank transfer, each inaanak spins a **3D prize wheel** to discover their Christmas gift amount — turning a routine transaction into a memorable shared experience.

The application doubles as a **portfolio piece**, demonstrating full-stack web engineering competence: custom WebGL shaders, server-authoritative game logic, production-grade security (Supabase RLS, SHA-256 hashed one-time invite codes, Postgres rate limiting), and a pixel-perfect cinematic mobile UI.

### 2.2 Problem Statement

Building a fair, secure, and delightful digital prize wheel for a private family event involves more complexity than it appears:

| Problem | Consequence if ignored |
|---|---|
| Client-computed prize outcomes | Any user with browser DevTools can manipulate the result to win ₱1,000 every spin |
| No access control | A leaked invite link, shared in a group chat, results in unlimited spins from strangers |
| Public GCash numbers | RA 10173 (Data Privacy Act) violation; exposes recipients to social-engineering scams |
| Pure random prizes | Statistical variance can exhaust the budget in the first few spins (e.g., three consecutive ₱1,000 wins) |
| Heavy 3D on cheap phones | An experience that stutters at 10 fps is worse than a simple HTML wheel |
| No offline resilience | Poor mobile signal in rural areas causes form loss and frustrated guests |
| Minor invitees using parent's GCash | The consent framework must acknowledge data is submitted on behalf of a minor |

### 2.3 Objectives

The system must:

1. **Ensure fairness and tamper-proofness** — the prize is always server-determined, idempotent, and enforced by DB-level unique constraints.
2. **Protect privacy** — GCash numbers are stored encrypted (admin-only via RLS) and publicly visible only as a masked format (`0917 ••• ••67`).
3. **Deliver a cinematic 3D experience** — a real-time WebGL prize wheel with custom GLSL shaders, postprocessing effects, and GSAP-directed animation timelines, while remaining playable on mid-range Android devices.
4. **Be reusable** — the same codebase, without modification, can run a birthday raffle, a New Year event, a corporate giveaway, or any future prize event by changing an event config in the Admin dashboard.
5. **Meet the deadline** — a working, deployed production system by December 24, 2026.

### 2.4 Scope and Limitations

**In Scope:**
- Single-admin, invite-only guest experience (no guest accounts)
- Server-authoritative spin using a PostgreSQL stored function
- Full 3D prize wheel on all supported devices (effects scale by quality tier)
- Admin dashboard: events, prizes, invites, participants, payouts, analytics, audit log
- Bilingual interface: English ⇄ Filipino
- Offline-tolerant PWA (assets cached; spin requires internet)
- First theme preset: *Gabi ng Parol* (Filipino Christmas night)
- Hosting: Vercel + Supabase

**Out of Scope (explicitly deferred):**
- Automated GCash disbursement via GCash API (requires a business/merchant account)
- Guest user accounts or passwords
- Multi-tenant / multi-admin organizations
- Native iOS/Android applications
- An admin theme editor with live visual preview

---

## 3. Review of Related Literature and Technology

### 3.1 Server-Authoritative Game Logic

The principle of server-authoritative outcome determination is a cornerstone of online gaming security. In lottery and casino systems, the concept of a **Verifiably Fair Random Number Generator** (VFRNG) ensures that neither the server nor the client alone can manipulate the outcome. This system adopts a simplified variant: the server selects the prize in a single Postgres transaction with `SELECT … FOR UPDATE` row-level locks, preventing race conditions under concurrent spin requests. The client receives only the resulting `segmentIndex` and animates to it — it has no knowledge of the internal selection logic.

### 3.2 Data Privacy Act of the Philippines (RA 10173)

Republic Act 10173, the Data Privacy Act of 2012, governs the collection, processing, and storage of personal information of Philippine citizens. GCash mobile wallet numbers constitute personal data under Section 3(g) of the Act. The system addresses RA 10173 requirements by:
- Storing full GCash numbers only in a `participant_private` table, accessible exclusively to the administrator via Postgres Row-Level Security.
- Never logging, transmitting, or displaying full GCash numbers in analytics, error tracking, or any client-facing surface.
- Requiring an explicit **consent checkbox** before submission.
- Providing a "Clear my details" action and enforcing a 24-hour TTL on any offline draft stored in IndexedDB.

### 3.3 Progressive Web Applications (PWAs)

PWAs leverage Service Workers, Web App Manifests, and modern browser APIs to deliver installable, offline-capable web experiences. For this application, the Service Worker (managed by **Serwist**, a TypeScript-first Workbox fork) precaches the app shell, 3D model assets (GLB), textures (KTX2/Basis), GLSL shaders, and audio files. This strategy ensures that returning invitees on a poor mobile connection still see the full 3D experience instantly, with network calls made only for data that must be live (spin outcomes, participant submission).

### 3.4 WebGL and 3D on the Mobile Web

The Web Graphics Library (WebGL) provides hardware-accelerated 2D/3D rendering in the browser via the OpenGL ES 2.0 API. Mobile browsers impose a strict limit on the number of simultaneous WebGL contexts — iOS Safari, for instance, allows only 8–16 active contexts before it begins destroying older ones. The system mitigates this by maintaining **exactly one persistent WebGL canvas** across all guest routes, shared by the gradient background shader, the 3D environment, and the prize wheel. Scene transitions are achieved by switching drei `<View>` targets or by modifying Three.js scene graph objects, never by mounting a new `<Canvas>`.

**React Three Fiber (R3F)** provides a declarative React abstraction over Three.js, enabling composition of 3D scenes as React component trees with full access to React hooks, context, and Suspense for asset loading.

### 3.5 Adaptive Quality in WebGL Applications

Browser-based 3D applications face extreme variance in target hardware, from flagship phones (Snapdragon 8 Gen 3, Apple A17) to budget devices (MediaTek Helio G85). The system implements **four quality tiers** (High, Medium, Low, Reduced Motion), auto-detected via `drei`'s `<PerformanceMonitor>`, `navigator.hardwareConcurrency`, and `deviceMemory`. Effects such as Bloom, Depth of Field, and volumetric light rays are conditionally rendered based on the current tier, while the core 3D prize wheel geometry is always present.

---

## 4. System Design and Architecture

### 4.1 High-Level Architecture

```mermaid
flowchart LR
    subgraph Client["Browser (Next.js Client + PWA)"]
        UI["UI Layer\n(React, Tailwind, Motion)"]
        STAGE["3D Stage\n(R3F Canvas — shared)\nGLSL shaders, wheel, Tala mascot"]
        AUDIO["Audio\n(Howler.js)"]
        SW["Service Worker\n(Serwist: shell + asset cache)"]
        IDB[("IndexedDB\nOffline form draft")]
    end
    subgraph Server["Next.js Server (Vercel)"]
        SA["Server Actions\nfetchInviteAccess · submitAndSpin · fetchWall · track"]
        ADM["Admin Actions\nanalytics queries · mutations"]
        RL["Postgres Rate Limit\n+ Zod Validation"]
    end
    subgraph DB["Supabase (Postgres)"]
        PG[("Postgres + RLS\nevents · prizes · invites\nparticipants · spins · audit")]
        RPC["fn_spin()\nAtomic transaction\nSELECT FOR UPDATE"]
        RT["Realtime\nBroadcast + postgres_changes"]
        AUTH["Auth\n(Admin only — Email OTP)"]
    end

    UI --> SA
    UI --> IDB
    SW -.- UI
    SA --> RL
    SA --> RPC
    RPC --> PG
    ADM --> PG
    RT --> UI
    SA -- "prizeIndex + jitter" --> STAGE
```

### 4.2 Frontend Architecture

The frontend is a **Next.js 15 App Router** application with React 19 and TypeScript in `strict` mode. All pages are **React Server Components by default** — the `"use client"` directive is used only where interactivity or animation is required, and is pushed as deep in the component tree as possible to maximize RSC benefits (smaller JS bundles, faster first paint).

#### Route Structure

| Route | Type | Purpose |
|---|---|---|
| `/` | Static shell + client gate | Invite-only entry gate (`InviteCodeGate` — accepts raw code or pasted `/s/[code]` URL) |
| `/s/[code]` | Dynamic (RSC shell + client spin flow) | Guest invite → form → confirm → 3D spin → reveal |
| `/wall` | Static shell + Realtime client | Public Wall of Blessings |
| `/admin` | Static shell + client dashboard | Admin Studio |
| `/auth/callback` | Dynamic | Supabase Email OTP / Magic Link callback |
| `/manifest.webmanifest` | Dynamic (`src/app/manifest.ts`) | PWA manifest |
| `/sw.js` | Build-time generated | Service Worker (Serwist) |

#### Component Organization

```
src/components/
├─ ui/           # shadcn/ui primitives: Button, Input, Dialog, Select…
├─ motion/       # Reusable motion primitives: Reveal, Stagger, GlowCard, CountUp…
├─ effects/      # DOM-layer effects: Confetti, Sparkles, BouncingDots…
├─ three/        # R3F components: StageMount (Canvas), ShaderGradient,
│                # BokehField, PrizeWheelScene, ParolField, PostFx…
└─ layout/       # TopControls, LanguageToggle, MuteButton…

src/features/
├─ spin/         # Wheel3D, SpinDirector (GSAP), useSpin hook, server-store
├─ entry/        # LandingHero, InviteCodeGate, EntryForm, ConfirmSheet, offline draft
├─ wall/         # WallList, WallCard, useRealtimeWall
└─ admin/        # AdminDashboard, AnalyticsPanel, EventWheelPrizesTab,
                 # ParticipantsPayoutPanel, InviteLinksTab, SettingsPanel…
```

#### Animation Library Boundaries (strict)

| Library | Owns | Never used for |
|---|---|---|
| **Motion** (motion.dev) | UI chrome, route/scene transitions, presence animations, micro-interactions, admin SVG charts | The wheel spin or any 3D canvas object |
| **GSAP** (`@gsap/react`) | Spin director timeline, camera keyframes, reveal choreography, SplitText char reveals | Simple DOM hover/press states |
| **R3F + Custom GLSL** | The single persistent 3D stage: WebGL gradient background, instanced bokeh/ember particles, procedural 3D mascot *Tala*, 3D prize wheel, lighting, post-processing | DOM UI, multiple separate `<Canvas>` instances |

### 4.3 Backend Architecture

All data mutations and prize logic run through **Next.js Server Actions** — colocated server functions called directly from client components over an encrypted, authenticated POST channel. This eliminates the need for a separate REST or GraphQL API layer.

#### Server Actions

| Action | File | Role |
|---|---|---|
| `fetchInviteAccessAction` | `src/features/spin/actions.ts` | Rate-limited lookup of invite lifecycle state (`active`, `already_used`, `expired`, `revoked`, `not_found`) |
| `submitAndSpinAction` | `src/features/spin/actions.ts` | Rate-limit, Zod validate, register participant, invoke `fn_spin()`, return `segmentIndex` + `landingJitter` |
| `fetchPublicWallAction` | `src/features/spin/actions.ts` | Fetch masked winners from `public_wall` view |
| `fetchPublicEventStateAction` | `src/features/spin/actions.ts` | Fetch active event configuration, scenery preset, and prize segments |
| `trackAnalyticsEventAction` | `src/features/spin/actions.ts` | Append allowlisted zero-PII analytics event |
| `createAdminEventAction` / `updateAdminEventConfigAction` | `src/features/admin/actions.ts` | Admin event CRUD + audit log |
| `createAdminInviteAction` / `regenerateAdminInviteAction` | `src/features/admin/actions.ts` | Single/bulk invite generation & regeneration with SHA-256 hashing |
| `updateAdminPayoutAction` / `voidAdminSpinAction` | `src/features/admin/actions.ts` | Payout tracking, spin voiding, and audit logging |

All Server Actions return a discriminated union `{ ok: true, data: T } | { ok: false, error: string }` — they never throw raw errors to the client.

### 4.4 Database Design

The database is a **PostgreSQL 15** instance hosted on Supabase, with Row-Level Security (RLS) enabled on every table.

```mermaid
erDiagram
    EVENTS ||--o{ PRIZES : has
    EVENTS ||--o{ INVITES : has
    INVITES ||--o| PARTICIPANTS : redeems
    PARTICIPANTS ||--|| PARTICIPANT_PRIVATE : has
    PARTICIPANTS ||--o| SPINS : makes
    PRIZES ||--o{ SPINS : awarded
    ADMINS ||--o{ AUDIT_LOG : writes
    EVENTS ||--o{ ANALYTICS_EVENTS : tracks

    EVENTS {
        uuid id PK
        text slug "URL-safe event identifier"
        text status "draft|scheduled|live|paused|ended"
        text theme_preset "gabi-ng-parol|christmas|birthday|..."
        jsonb content "per-locale: title, greeting, wall_title, result_copy"
        jsonb settings "show_amounts, sounds_enabled, volume, guardian_field"
        int budget_cap_php
        timestamptz starts_at
        timestamptz ends_at
    }
    PRIZES {
        uuid id PK
        uuid event_id FK
        jsonb label "per-locale prize name"
        jsonb tier_name "per-locale tier label"
        int amount_php "monetary value; 0 for item/try_again/no_prize"
        int weight "relative probability weight"
        int stock_total "null = unlimited"
        int stock_remaining
        text reward_type "cash|item|try_again|no_prize"
        text color "hex; maps to wheel wedge color"
    }
    INVITES {
        uuid id PK
        uuid event_id FK
        text code_hash "FIPS 180-4 SHA-256 hex digest — plaintext never stored"
        text code_hint "first 4 chars masked: 'K7QX-••••'"
        text nickname_hint "shown on the invite page greeting"
        text status "unused|used|revoked"
        timestamptz expires_at "nullable; falls back to event ends_at"
    }
    PARTICIPANTS {
        uuid id PK
        uuid event_id FK
        uuid invite_id FK "UNIQUE — one participant per invite"
        text display_name "NFC-normalized, trimmed"
        text gcash_masked "0917 ••• ••67 — public-safe"
    }
    PARTICIPANT_PRIVATE {
        uuid participant_id PK "FK to participants"
        text gcash_number "09XXXXXXXXX — admin-only via RLS"
        text guardian_name "optional, if minor"
        bool consent_given
        timestamptz consent_at
    }
    SPINS {
        uuid id PK
        uuid participant_id FK "UNIQUE — one spin per participant"
        uuid prize_id FK
        int segment_index
        text payout_status "pending|sent|failed|void"
        text payout_ref "GCash reference number"
        timestamptz spun_at
        timestamptz paid_at
    }
    AUDIT_LOG {
        bigint id PK
        uuid actor "admin user_id"
        text action "edit_participant|void_spin|mark_paid|..."
        jsonb payload "before/after values"
        timestamptz at
    }
    ANALYTICS_EVENTS {
        bigint id PK
        uuid event_id FK
        text name "invite_opened|form_started|spin_completed|..."
        text quality_tier "high|medium|low|reduced"
        text device_class "mobile|tablet|desktop"
        int load_ms
        jsonb props "schema-validated; NO PII"
        timestamptz at
    }
```

#### Key Design Decisions

- **`participant_private` is a separate table** so that the main `participants` table (readable by the admin for participant management) never contains the raw GCash number. The private table is RLS-restricted to the service role only — no Supabase client, no PostgREST endpoint, no direct read.
- **`invites.code_hash` stores the SHA-256 hash** (pure TypeScript FIPS 180-4 implementation), never the plaintext code. The plaintext code is cached only locally in the admin's browser (`localStorage`, cleared on sign-out) and is never persisted in Postgres; on another device it can only be regenerated.
- **All JSONB columns are validated by Zod** (`src/lib/validation/event-config.ts`) on both save and read. Invalid JSONB cannot crash the guest flow — a safe default is substituted.
- **`public_wall` is a PostgreSQL view** that exposes only `display_name`, `gcash_masked`, prize label/tier, and `spun_at`. It is the only object the guest's Supabase client is granted `SELECT` on.

### 4.5 Security Architecture

Security is treated as a non-negotiable constraint, not a feature. Every layer enforces the same rules:

```mermaid
flowchart TD
    G["Guest opens /s/[code]"] --> A["Server validates invite code\n(SHA-256 hash lookup, expiry, status)"]
    A -->|"Invalid / expired / revoked"| E["Friendly blocked screen\nNo spin allowed"]
    A -->|"Already used"| R["Idempotent replay\nShow recorded prize"]
    A -->|"Valid"| C["Guest submits entry + spins\n(Server Action: submitAndSpinAction)"]
    C --> F["Postgres rate limit RPC\n(per hashed IP + per invite code)"]
    F --> H["Zod server-side validation\n(same schema as client)"]
    H --> I["INSERT participant\n+ participant_private\n(RLS: service_role / admin only)"]
    I --> K["fn_spin() — Postgres stored function\nSELECT FOR UPDATE row lock\nAtomic: validate → select → decrement stock → insert spin → mark invite used"]
    K --> L["Returns segmentIndex + jitter\nClient animates to result"]
```

---

## 5. Technology Stack

> All versions are pinned exactly in `package.json` and `pnpm-lock.yaml` (managed by `pnpm@10.6.3` via Corepack). No canary or beta releases.

### Production Dependencies

| Category | Package | Version | Role |
|---|---|---|---|
| **Framework** | `next` | `15.5.29` | App Router, Server Actions, RSC, dynamic manifest & metadata |
| **UI Runtime** | `react`, `react-dom` | `19.0.9` | Component model, `createPortal` viewport modals |
| **Language** | `typescript` | `5.8.2` | Strict type safety (`strict: true`, no `any`) |
| **Styling** | `tailwindcss` | `4.0.14` | Utility CSS; theme-agnostic CSS variable design tokens (`src/styles/tokens.css`) |
| **Style Utilities** | `clsx`, `tailwind-merge`, `class-variance-authority` | `2.1.1` / `3.0.2` / `0.7.1` | Conditional classes, Tailwind conflict resolution, typed component variants |
| **UI Primitives** | `@radix-ui/react-checkbox`, `react-dialog`, `react-select`, `react-slot`, `react-tabs`, `react-tooltip` | `1.1.4` / `1.1.6` / `2.1.6` / `1.1.2` / `1.1.3` / `1.1.8` | Accessible headless primitives (shadcn/ui pattern) |
| **Icons** | `lucide-react` | `0.479.0` | Crisp SVG icon library |
| **UI Animation** | `motion` | `12.5.0` | DOM transitions, presence, micro-interactions, admin SVG charts |
| **Cinematic Timelines** | `gsap`, `@gsap/react` | `3.12.7` / `2.1.2` | Spin director, camera choreography, reveal timelines |
| **3D Rendering** | `three`, `@react-three/fiber` | `0.174.0` / `9.1.0` | Persistent WebGL2 scene graph & custom GLSL shaders |
| **3D Helpers** | `@react-three/drei` | `10.0.4` | `<PerformanceMonitor>`, environment helpers, 3D text & geometry utilities |
| **Post-Processing** | `@react-three/postprocessing`, `postprocessing` | `3.0.4` / `6.37.1` | Adaptive Bloom, vignette, and tone-mapped post-FX |
| **Confetti** | `canvas-confetti` | `1.9.3` | 2D celebratory fireworks burst on win reveal |
| **Audio** | `howler` | `2.2.4` | Audio playback, iOS gesture unlock, mute persistence |
| **Forms** | `react-hook-form`, `@hookform/resolvers` | `7.54.2` / `4.1.3` | Performant controlled/uncontrolled form state & Zod resolver |
| **Validation** | `zod` | `3.24.2` | Shared client ↔ server validation schemas & JSONB config parsing |
| **Backend & Realtime** | `@supabase/supabase-js`, `@supabase/ssr` | `2.49.1` / `0.5.2` | Postgres queries, Admin Email OTP Auth, SSR cookies, Realtime Broadcast & `postgres_changes` |
| **PWA** | `@serwist/next`, `serwist` | `9.0.12` | Service Worker generation, precaching, network-only security bypass |
| **Offline Store** | `idb-keyval` | `6.2.1` | IndexedDB wrapper for offline form drafts (24h TTL) |
| **QR Codes** | `qrcode` | `1.5.4` | Client-side QR generation for printable branded invite passes |

### Development Dependencies & Tooling

| Category | Package / Tool | Version | Role |
|---|---|---|---|
| **Package Manager** | `pnpm` (via Node.js Corepack) | `10.6.3` | Deterministic lockfile (`pnpm-lock.yaml`) and fast installs |
| **Linter & Formatter** | `@biomejs/biome` | `1.9.4` | Single-binary linting + formatting (replaces ESLint + Prettier) |
| **Unit Testing** | `vitest` | `3.0.8` | Fast TypeScript unit tests (GCash utils, Zod validation, spin math, security) |
| **E2E Testing** | `@playwright/test` | `1.51.1` | Mobile-viewport browser end-to-end tests |
| **CSS Build** | `@tailwindcss/postcss` | `4.0.14` | PostCSS plugin for Tailwind CSS v4 |
| **Type Definitions** | `@types/node`, `@types/react`, `@types/react-dom`, `@types/three`, `@types/howler`, `@types/canvas-confetti`, `@types/qrcode` | Pinned in `package.json` | Full strict-mode TypeScript bindings |
| **Version Control** | Git + GitHub | — | Source control, Conventional Commits, Vercel deploy trigger |

### Native Web & Browser Platform APIs Used

| API | Role |
|---|---|
| **WebGL2 / GLSL** | Custom fragment/vertex shaders for dynamic sky gradients, parol glow, and 3D lighting |
| **Web Audio API** | Procedural zero-asset sound synthesis (UI taps, tick clicks, chimes) paired with Howler.js |
| **HTML5 Canvas 2D API** | Procedural high-resolution PNG generation for downloadable Branded QR Invite Passes (`qr-pass-canvas.ts`) |
| **Web Crypto API (`crypto.getRandomValues`)** | Cryptographically secure invite code generation (`invite-code.ts`) |
| **IndexedDB / `localStorage` / `sessionStorage`** | Offline entry drafts (24h TTL), guest step hydration on refresh, and local-only admin invite code cache |
| **Service Worker & Page Visibility API** | Offline shell caching and pausing render loops/realtime sync when `document.hidden` |
| **BroadcastChannel API** | Instant cross-tab Admin auth session synchronization |
| **Google Fonts CDN (`<link>`)** | Webfont delivery (`Plus Jakarta Sans`, `Galada`, `Bebas Neue`, `JetBrains Mono`) bypassing Next.js Google font loader regex issues |

### Infrastructure

| Service | Role |
|---|---|
| **Vercel** | Hosting, Next.js Server Actions, automatic GitHub CI/CD, preview deployments |
| **Supabase** | Managed PostgreSQL 15, Admin Email OTP Auth, Row-Level Security, Realtime (Broadcast + Postgres Replication) |

### Explicitly Rejected / Removed Dependencies

The following were considered and rejected (or removed) to protect bundle size, UX smoothness, and schedule:

| Rejected / Removed | Replaced by | Benefit |
|---|---|---|
| `tsParticles` (~40 KB gz) | R3F `<Points>` / `<InstancedMesh>` on the shared canvas | −40 KB gz |
| `@rive-app/react-canvas` (~65 KB gz WASM) | Procedural 3D parol mascot *Tala* in R3F | −65 KB gz |
| `recharts` (~90 KB gz) | Custom animated SVG + Motion charts | −90 KB gz |
| `next-intl` (~15 KB gz) | Zero-dependency typed i18n (`messages/en.json`, `messages/fil.json` + cookie toggle) | −15 KB gz |
| `@upstash/ratelimit` | Postgres `rate_limits` table + `fn_check_rate_limit` RPC | 1 fewer cloud service |
| **Cloudflare Turnstile** *(removed)* | High-entropy 1-time invite codes + Postgres rate limiting + DB unique constraints | Frictionless mobile UX for family guests; zero CAPTCHA failures |
| **Total bundle saved** | | **~210 KB gz** |

---

## 6. Core Features

### 6.1 Guest Experience Flow

The guest journey is a **linear, guided sequence** of scenes, each connected by cinematic transitions:

```mermaid
flowchart TD
    A["Inaanak opens invite link\n/s/[code]"] --> B{"Invite valid?"}
    B -- "No / revoked" --> X["Friendly error screen"]
    B -- "Expired" --> XE["Expired: contact your Ninong!"]
    B -- "Already used" --> R["Show their result + Wall of Blessings"]
    B -- "Valid" --> C["Scene 0: Parol loader\n(SVG stroke animation)"]
    C --> D["Scene 1: Cinematic intro (skippable ~6s)\nMaligayang Pasko, {nickname}!"]
    D --> E["Scene 2: Entry form\nName + GCash + Consent"]
    E --> F["Scene 3: Confirm sheet\nTama ba ang details mo?"]
    F -- "Edit" --> E
    F -- "Confirm" --> ON{"Online?"}
    ON -- "No" --> Q["Save draft offline\n'Waiting for signal...'"]
    Q -- "Back online" --> G
    ON -- "Yes" --> G["Postgres Rate Limit\n+ Zod Server Validation"]
    G --> H["fn_spin: Postgres atomic transaction\nServer selects prize"]
    H --> I["Wheel animates to server result\n6–8 second spin"]
    I --> J["Scene 5: Prize card reveal\nCinematic reveal + confetti + sound"]
    J --> K["Scene 6: Wall of Blessings\nLive, masked, realtime"]
```

**Key UX decisions:**
- **No guest account required.** The invite code is the credential.
- **Confirm screen before submission.** The GCash number is shown prominently for the guest to verify before the irreversible spin.
- **Idempotent spin.** Refreshing mid-spin or resubmitting returns the original result — there is no way to re-roll.
- **Offline resilience.** The entry form draft is saved to IndexedDB with a 24-hour TTL and auto-submitted when connectivity returns. The spin button is disabled while offline.

### 6.2 Admin Studio

The Admin Studio (`/admin`) is a mobile-first single-page dashboard organized into three top-level modules:

#### Overview
- **Live HUD:** KPI cards for invites sent/opened/spun, budget utilization, stock remaining, payouts pending.
- **Spin Telemetry:** conversion rate, event status, budget orbit visualization.
- **Budget Utilization:** actual vs. cap spend with prize breakdown.

#### Events (Event-Centric Workspace)
Each event has its own dedicated workspace with four tabs:

| Tab | Contents |
|---|---|
| **Wheel & Prizes** | Prize pool management: label (per language), amount, reward type (cash/item/try_again/no_prize), weight, stock, color, wheel slot quantity (1–6 copies of the same prize distributed evenly around the wheel). Inline 3D Live Preview Wheel. |
| **Invite Links** | Bulk generate, with optional nickname hint and expiration date. Copy link, download QR, revoke, extend, regenerate. |
| **Payouts** | Participant list with full GCash (admin view), payout status (pending/sent/failed/void), reference number entry, CSV export. |
| **Event Settings** | Display content (per language), theme preset selector, toggles (show amounts, sounds, guardian field, intro), event schedule. |

#### System Settings
- **Account & Session:** Active admin session details, allowlist verification badge (RLS confirmed), last sign-in time.
- **Privacy & Security Posture:** RA 10173 compliance status, GCash masking confirmation.
- **Sign Out & Lock** / **Sign Out All Devices** actions.

### 6.3 Wall of Blessings

The public Wall of Blessings (`/wall`) is a live, Realtime-powered list of all winners. It shows:
- Display name
- Masked GCash number (`0917 ••• ••67`)
- Prize tier name (and optionally the amount, depending on the event's `show_amounts` setting)
- Time of spin

New entries appear live without manual refresh via a dual-layer Supabase Realtime architecture: zero-PII Realtime Broadcast pings (`stw-public-live-sync`, safe for anonymous guests without weakening RLS) trigger immediate Server Action refetches of `public_wall`, while authenticated admins also subscribe to `postgres_changes` across all 7 admin tables. The wall is accessible by anyone with the link; no invite code is required to *view* it.

### 6.4 Offline-Tolerant PWA

The app is installable as a PWA on iOS and Android. The Service Worker (built with Serwist) implements the following caching strategy:

| Resource Type | Strategy |
|---|---|
| App shell, JS/CSS chunks, fonts | **Precache** (versioned per deploy, stale-while-updating) |
| 3D GLB models, KTX2 textures, GLSL shaders, audio | **Cache-first** (warmed during the intro/form while the user reads and types) |
| Event config + translations | **Stale-while-revalidate** |
| Wall of Blessings data | **Network-first** (shows last snapshot labeled "offline" if network unavailable) |
| `/admin/**`, Server Actions, spin endpoint, invite redemption | **Network-only** (never cached) |
| Entry form draft | **IndexedDB** (auto-delete on submit + 24h TTL) |

---

## 7. Cinematic 3D Engine

### 7.1 Creative Direction: *Gabi ng Parol*

The *Gabi ng Parol* theme (lit. "Night of the Lantern") is inspired by the **San Fernando Giant Lantern Festival** and the warmth of *Noche Buena* at a Filipino grandmother's house. The visual language is cinematic and filmic — not the neon/cyberpunk aesthetic common in digital wheel apps.

#### Design Palette

| Token | Hex | Use |
|---|---|---|
| `--color-night` | `#0F0A1C` | Deep midnight base — sky and backgrounds |
| `--color-ember-1` | `#3A101D` | Warm burgundy shadow gradient |
| `--color-ember-2` | `#8C1D2E` | Deep Pasko crimson |
| `--color-parol-gold` | `#F5B841` | Primary accent — brass wheel rim, win states |
| `--color-lantern-amber` | `#FF8A3D` | Warm inner lantern glow |
| `--color-pasko-red` | `#D92B3A` | CTA buttons, celebration energy |
| `--color-pine-green` | `#2E9E6B` | Success states, confirm |
| `--color-capiz` | `#FAF3E3` | Warm pearlescent text and card surfaces |

#### Materials
- **Brushed brass/gold** — wheel rim, structural framework
- **Lacquered narra wood** — warm dark-brown segments
- **Frosted capiz shell** — translucent panels on the wheel and parol ornaments (subsurface scattering approximated via custom GLSL)
- **Deep crimson velvet** — prize reveal card backing

#### Typography
- Display (prize reveals, titles): *Galada* — a warm, decorative serif
- Navigation: *Manrope* — geometric sans-serif for clarity
- Body: *Inter* — neutral and highly legible at small sizes
- Display alternate: *Outfit* — for section headings in admin
- Monospace: *JetBrains Mono* — codes, references

### 7.2 Single-Canvas WebGL Architecture

```mermaid
flowchart TD
    CANVAS["Single persistent R3F Canvas\n(mounted once in RootLayout, never unmounted)"]
    CANVAS --> L0["Layer 0: Shader Backdrop\nFull-screen quad GLSL:\n- amber horizon gradient\n- film grain\n- slow aurora drift\nuTime · uSceneProgress · uThemePalette\nRenders at 0.5× DPR on Medium/Low tiers"]
    CANVAS --> L1["Layer 1: 3D Environment\n- Instanced distant parols\n- BokehField (golden bokeh particles)\n- LightRays (High tier only)\nframeloop='demand' when idle"]
    CANVAS --> L2["Layer 2: Hero Stage\n- 3D capiz-and-brass Prize Wheel\n- Warm key/rim lights\n- Procedural 3D mascot Tala\n- PostFx: Bloom, DOF, vignette, grain"]
```

The Canvas is mounted once at the root layout level and persists through all route changes. Scene content is swapped by modifying the Three.js scene graph — not by unmounting and remounting the Canvas. This prevents the WebGL context loss that would occur if multiple canvases were created on mobile Safari.

### 7.3 Scene Breakdown

#### Scene 0: Loader (0–2s)
A single parol outline draws itself via SVG `stroke-dashoffset` animation. Capiz panels light up one-by-one as assets load (each 10% = one panel). On 100%, the parol pulses and a "Tap to begin" prompt appears — this tap also unlocks iOS/Android audio.

#### Scene 1: Intro (skippable, ~6s)
The camera dollies through the shared 3D canvas: warm WebGL night-sky gradient → floating glowing parols with soft bokeh → festive street silhouette. The title **"Maligayang Pasko, {nickname}!"** reveals with GSAP SplitText (character stagger, blur-to-sharp, slight y-rise, warm gold sheen). The mascot *Tala* floats in and waves.

#### Scene 2: Entry Form
A frosted-capiz glass card (CSS `backdrop-blur`, warm brass border shimmer) springs in over the softly defocused 3D night scene. Fields focus with a warm gold glow ring. Valid input produces a green check micro-pop. Invalid input produces a gentle shake (6px, 3 cycles) with a kind, specific helper message.

#### Scene 3: Confirm Sheet
A bottom sheet slides up: **"Tama ba ang details mo?"** with the GCash number displayed prominently. The confirm button has a subtle "breathing" warm-gold glow animation.

#### Scene 3.5: Entry → Spin Transition (signature moment, ~1.8s)

This is the cinematic bridge between "filling a form" and "being on stage":

| Beat | Time | Visual | Audio |
|---|---|---|---|
| **Lock-in** | 0–0.3s | Confirm button compresses, card glows warm gold, the name types onto a golden keepsake tag | Soft chime |
| **Dissolve** | 0.3–0.9s | Card dissolves into glowing golden embers (instanced points sampled from the card's bounding rect), WebGL gradient shifts warmer | Granular capiz shimmer |
| **Converge** | 0.9–1.4s | Embers swirl into the 3D scene, igniting the parol spokes and brass rim of the wheel | Rising warm whoosh |
| **Arrival** | 1.4–1.8s | Camera dollies from wide to hero framing, racks focus onto the wheel, the invitee's name appears on the brass pointer plate | Warm bass "thoom" + gentle hum |

> **Pre-warming:** the 3D chunk, GLB model, textures, and sounds are loaded while the user types in Scene 2. The transition never waits on the network.

#### Scene 4: The Spin (hero moment)

| Beat | Time | Visual | Audio |
|---|---|---|---|
| **Wind-up** | 0–0.6s | Wheel rotates ~15° backward (anticipation), camera pushes in slightly | Low whoosh build |
| **Launch** | 0.6–1.4s | Explosive acceleration, motion-blur shader, bloom ramps up, rim lights chase | Whoosh + ticks begin |
| **Cruise** | 1.4–3.5s | Maximum speed, rim LEDs streak, particles swirl outward | Fast ticks + music swell |
| **Decel** | 3.5–6.5s | Long `ease.wheel.decel` tail (custom GSAP easing), camera orbits to dramatic low angle | Ticks slow and grow louder |
| **Near-miss** | last ~1s | Pointer flapper catches on a peg, wobbles, almost stops on a neighbor, then slips over | Ticks with gaps, heartbeat bass |
| **Land** | +0.3s | Micro overshoot and settle, time slows to 0.3×, all segments dim except the winner | Silence (200ms) |
| **Reveal** | +0.5s | Winning capiz segment lights up, camera punch-in, golden shockwave ring, confetti burst | Stinger + choir "Ahh" + coins |

**Deterministic landing math:**

$$
\text{targetCenter} = \text{segmentIndex} \times \frac{360°}{n} + \frac{360°}{2n}
$$

$$
\text{finalRotation} = \underbrace{(6 + r) \times 360°}_{\text{full turns (visual only)}} + (360° - \text{targetCenter}) + \underbrace{\text{jitter} \times \frac{360°}{n}}_{\text{stays within segment}}
$$

where $n$ = number of wheel segments, $r \in [0, 2]$ randomized for visual variety, and `jitter ∈ [-0.35, 0.35]` is provided by the server so the pointer lands naturally inside the winning segment.

Tick sounds fire when `floor(rotation / segmentAngle)` changes, computed in the same `useFrame` as rendering — never via `setInterval`.

#### Scene 5: Prize Card
The card flips in with a 3D `rotateY` animation and reveals the prize tier art and amount (or tier name only, per event settings). The number counts up from ₱0 to the prize amount with a trailing ease. Actions: **Save image**, **Share**, **See the Wall →**

#### Scene 6: Wall of Blessings
Masonry/list of winners with staggered entrance. New winners slide in from the top in real time with a gold shimmer sweep and a soft chime.

### 7.4 Motion Principles and Animation

Seven principles govern all motion in the app:

1. **Physics over tweens.** Things have mass. The wheel winds up, overshoots, and settles.
2. **Anticipation → Action → Follow-through** on every hero moment.
3. **One hero at a time.** Only one element demands attention per beat.
4. **Silence before the drop.** Slow down right before the reveal to build tension.
5. **Sound and motion are one system.** Every major beat has a synchronized audio cue.
6. **Respect the user.** `prefers-reduced-motion` receives a calm, beautiful alternate path.
7. **GPU only.** Only `transform`, `opacity`, and shader uniforms are animated. Layout properties are never animated.

#### Shared Easing Tokens (`src/lib/motion/easings.ts`)

| Name | Curve | Use |
|---|---|---|
| `ease.out.cinematic` | `cubic-bezier(0.16, 1, 0.3, 1)` | Entrances |
| `ease.in.cinematic` | `cubic-bezier(0.7, 0, 0.84, 0)` | Exits |
| `ease.spring.soft` | `spring(stiffness: 120, damping: 18)` | UI cards, buttons |
| `ease.spring.snappy` | `spring(stiffness: 400, damping: 30)` | Micro-interactions |
| `ease.wheel.decel` | GSAP `CustomEase` (long quartic tail + micro overshoot) | Wheel spin-down |

#### Duration Tokens

| Token | Duration | Use |
|---|---|---|
| `dur.micro` | 120ms | Hover, press |
| `dur.short` | 240ms | Toggles, small reveals |
| `dur.medium` | 480ms | Cards, page transitions |
| `dur.long` | 900ms | Scene transitions |
| `dur.spin` | 6000–8000ms | Full wheel spin (randomized per spin) |

### 7.5 Quality Tiers and Adaptive Performance

The system auto-detects the device's capability using `drei`'s `<PerformanceMonitor>`, `navigator.hardwareConcurrency`, and `navigator.deviceMemory`. Users can override in settings.

| Tier | Effects | Particle Count | DPR | Background Shader |
|---|---|---|---|---|
| **High** | Bloom, DOF, volumetric light, motion-blur, full particles | 100% | Up to 2× | Full resolution |
| **Medium** | Bloom only, reduced particles | ~50% | 1.5× | 0.75× resolution |
| **Low** | No post-processing, baked lighting, simplified shader | ~20% | 1× | 0.5× resolution |
| **Reduced Motion** | Static 3D wheel, simple crossfade reveal, no rotation | 0 | 1× | Static gradient |

The 3D wheel geometry is **always present** on all tiers. Only the surrounding effects scale — this was an explicit design decision to avoid building and maintaining two separate wheel implementations.

The render loop uses `frameloop="demand"` when idle (between scenes), and `frameloop="always"` during the spin. All render loops pause on `document.visibilitychange` to `"hidden"`.

---

## 8. Security and Privacy

### 8.1 Server-Authoritative Spin

```mermaid
sequenceDiagram
    participant G as Guest Browser
    participant SA as Server Action (submitAndSpinAction)
    participant RL as Postgres Rate Limiter
    participant DB as fn_spin() Transaction

    G->>SA: { inviteCode, displayName, gcashNumber, consentGiven }
    SA->>RL: fn_check_rate_limit(hashed_ip, invite_code)
    RL-->>SA: Allowed / Rate-exceeded
    SA->>SA: Zod schema validation + participant upsert
    SA->>DB: fn_spin(invite_id)
    DB->>DB: BEGIN TRANSACTION
    DB->>DB: SELECT invite FOR UPDATE
    DB->>DB: Assert event=live, invite=unused, no prior spin
    DB->>DB: SELECT prize by weight WHERE stock_remaining > 0
    DB->>DB: Decrement prize.stock_remaining
    DB->>DB: INSERT INTO spins
    DB->>DB: UPDATE invite SET status='used'
    DB->>DB: INSERT INTO audit_log
    DB->>DB: COMMIT
    DB-->>SA: { prizeId, segmentIndex, landingJitter }
    SA-->>G: { segmentIndex, landingJitter }
    G->>G: Animate wheel to segmentIndex
```

**Idempotency:** If the same `invite_id` calls `fn_spin()` again (refresh, network retry), the transaction detects the existing spin row and returns the original `{ prizeId, segmentIndex, landingJitter }`. The prize is never re-rolled.

**Stock integrity under concurrency:** `SELECT … FOR UPDATE` prevents two simultaneous spins from both claiming the last unit of a limited prize. The second transaction either waits (and then sees stock = 0) or is rolled back.

### 8.2 Data Privacy (RA 10173 Compliance)

| Requirement | Implementation |
|---|---|
| GCash is personal data | Stored only in `participant_private` (admin-only RLS) |
| Public display is safe | Only `gcash_masked` (`0917 ••• ••67`) is in the `public_wall` view |
| No logs of full GCash | Server Actions never log the raw number; Zod strips it from error payloads |
| Consent | Required checkbox: consent timestamp stored in `participant_private.consent_at` |
| Right to erasure | Admin can void a spin and delete participant data via the dashboard |
| Offline draft | 24h TTL + "Clear my details" CTA + auto-delete on submit |
| Analytics | No PII in `analytics_events`; names, GCash, and IPs are never recorded |

### 8.3 Anti-Cheat Mechanisms

| Attack Vector | Defense |
|---|---|
| Client picks prize | Server-only `fn_spin()` Postgres function; client only receives `segmentIndex` |
| Spin twice with same invite | DB `UNIQUE(participant_id)` on `spins`; invite marked `used` in same transaction |
| Spin twice with different names, same GCash | DB `UNIQUE(gcash_number, event_id)` on `participant_private` |
| Bot / brute-force invite lookups | Postgres sliding-window rate limiting (`fn_check_rate_limit`) per hashed IP + invite code |
| Leaked invite link used by strangers | High-entropy 10-char invite codes (~49.5 bits), stored SHA-256 hashed, rate-limited redemption |
| Expired invite used | `invites.expires_at` checked in both page load AND inside `fn_spin()` |
| Direct PostgREST API call to `fn_spin` | `REVOKE EXECUTE` on `fn_spin` and `fn_check_rate_limit` from `PUBLIC`, `anon`, and `authenticated` |
| Session cookie theft | `httpOnly`, `Secure`, `SameSite=Lax` admin cookies + Supabase Auth allowlist check on every admin Server Action |

### 8.4 Row-Level Security

RLS is enabled on **every table**. Verified live against Supabase (`anon` receives `42501` permission denied on all base tables):

| Table / View | `anon` | Authenticated Admin (`is_admin()`) / `service_role` |
|---|---|---|
| `events` | No access (`42501` — guests read via Server Actions) | Full access |
| `prizes` | No access (`42501` — guests read via Server Actions) | Full access |
| `invites` | No access (`42501`) | Full access |
| `participants` | No access (`42501`) | Full access |
| `participant_private` | **No access (`42501`)** | Admin / `service_role` only |
| `spins` | No access (`42501`) | Full access |
| `public_wall` (view) | `SELECT` (masked GCash, non-void only) | Full access |
| `audit_log` | No access (`42501`) | Full access |
| `analytics_events` | No access (`42501` — inserted via `service_role`) | Full access |

Guests never interact with Supabase directly. All guest reads go through the `public_wall` view, and all guest writes go through Server Actions which use the `service_role` key (server-side only, never exposed to the client).

---

## 9. Validation and Data Integrity

All validation schemas are in `src/lib/validation/` and are shared between the React Hook Form client form and the Server Action — the same Zod schema runs on both sides.

### Name Validation

| Rule | Detail |
|---|---|
| Unicode normalization | NFC |
| Trim + collapse whitespace | `"  Juan   Dela  Cruz "` → `"Juan Dela Cruz"` |
| Allowed characters | Unicode letters (including **Ñ/ñ** and all accented chars), space, hyphen `-`, apostrophe `'`, period `.` |
| Regex | `^[\p{L}][\p{L} .'\-]{1,49}$` with `u` flag |
| Length | 2–50 characters |
| Rejected | Digits, emoji, HTML/script tags, repeated punctuation (`--`, `..`), all-caps strings |

### GCash Number Validation

| Rule | Detail |
|---|---|
| Accepted formats | `09171234567`, `0917 123 4567`, `0917-123-4567`, `+639171234567`, `639171234567` |
| Normalization | Strip non-digits, convert `+63`/`63` prefix → `0`; output `09XXXXXXXXX` |
| Validation regex | `^09\d{9}$` (after normalization) |
| Input UX | `inputMode="numeric"`, `autoComplete="tel"`, auto-format `0917 123 4567` as typed, strip non-digits on paste |
| Public masking | `0917 ••• ••67` (first 4 + last 2 digits visible) |

> Network prefixes (0917, 0998, 0956, etc.) are **not hardcoded** — prefix lists change and GCash works across all Philippine mobile networks.

#### GCash Utility Functions (`src/lib/gcash.ts`)

```typescript
normalize(raw: string): string         // → "09XXXXXXXXX"
format(normalized: string): string     // → "0917 123 4567"
mask(normalized: string): string       // → "0917 ••• ••67"
isValid(normalized: string): boolean   // → true | false
```

All four functions have unit tests in `tests/unit/gcash.test.ts`.

### Consent

A required checkbox with the text:
> *"I agree that my name and GCash number will be used only to send my Pamasko. My GCash number will not be shown publicly."*

Consent timestamp is stored as `consent_at` in `participant_private`.

---

## 10. Performance Engineering

### Bundle Budget

| Chunk | Target | Actual (est.) | Contents |
|---|---|---|---|
| **Initial guest route JS** | ≤ 180 KB gz | ~167 KB gz | Next/React, Tailwind, Motion, RHF/Zod, idb-keyval |
| **Lazy 3D + Cinema chunk** | ≤ 350 KB gz | ~327 KB gz | Three.js, R3F, drei, postprocessing, GSAP, Howler, confetti |
| **Assets to first spin** | ≤ 4 MB total | — | GLB (meshopt/Draco), KTX2 textures, Opus+AAC audio |

The 3D chunk is loaded with `next/dynamic({ ssr: false })` and begins pre-warming in the background while the user reads the intro and fills the form.

### Rendering Performance

| Metric | Target |
|---|---|
| LCP (4G, mid-range Android) | ≤ 2.5 seconds |
| Spin animation FPS | 60 fps (High/Medium tier), ≥ 30 fps (Low tier) |
| Lighthouse Performance (mobile) | ≥ 85 |
| Lighthouse Accessibility | ≥ 95 |
| WebGL contexts on guest routes | Exactly 1 |
| Background shader resolution | 1× DPR (High), 0.75× (Medium), 0.5× (Low) |

### Key Optimizations

- **Single persistent WebGL canvas** prevents context loss on mobile Safari and eliminates re-initialization cost on route changes.
- **`frameloop="demand"`** pauses the Three.js render loop when no animation is running, reducing GPU/CPU load to near-zero while the user reads or fills the form.
- **`document.visibilitychange`** pauses all render loops and audio when the tab is backgrounded.
- **Asset formats:** GLB with meshopt/Draco compression; textures in KTX2/Basis Universal (GPU-native compression, no decode step); audio in Opus (primary) + AAC (Safari fallback).
- **Image optimization:** `next/image` for all raster images, with WebP/AVIF conversion and lazy loading.
- **Webfont loading:** Google Fonts loaded via `<link rel="stylesheet">` with `display=swap` (replacing `next/font/google` to avoid a Next.js 15 loader regex crash on Vercel builds) and mapped to CSS custom properties in `src/styles/tokens.css`.
- **Money arithmetic:** prize amounts are stored and computed as **integer pesos** (`amount_php: int`) to avoid floating-point precision errors. Display uses `Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' })`.

---

## 11. Testing Strategy

A task is considered **done** only when all of the following pass:

1. `pnpm typecheck` — TypeScript `tsc --noEmit` clean
2. `pnpm lint` — Biome lint + format check passes (120 files, 0 issues)
3. `pnpm test` — All Vitest unit tests pass (65+ tests across 10 test files)

### Unit Tests (Vitest)

| Test File | Coverage |
|---|---|
| `tests/unit/gcash.test.ts` | `normalize`, `format`, `mask`, `isValid` for all input formats |
| `tests/unit/validation.test.ts` | Name + GCash Zod schemas: valid/invalid boundary cases, Filipino characters, edge cases |
| `tests/unit/spin-math.test.ts` | `clampWheelSlots`, `expandPrizesToWheelSlots`, `resolveVisualSlotIndexForPrize`, landing angle math |
| `tests/unit/event-config.test.ts` | JSONB event config Zod parsing with safe defaults |

### End-to-End Tests (Playwright)

All E2E tests run on **mobile viewports** (Pixel 5 and iPhone 12) to match the primary target device class.

**Critical tests that must always exist:**

| Test | Scenario |
|---|---|
| `can-spin-once` | A guest can complete the full flow: invite → form → confirm → spin → reveal |
| `cannot-spin-twice` | Re-submitting the same invite returns the original result, not a new spin |
| `concurrent-spins` | Two simultaneous requests for the last unit of a prize: exactly one wins, one gets the consolation prize |
| `expired-invite` | An invite past `expires_at` shows the expired screen, not the form |
| `offline-form-draft` | Going offline mid-form preserves the draft; reconnecting auto-submits |
| `guest-rls` | A guest cannot `SELECT` from `participants`, `participant_private`, `spins`, or any base table directly |
| `segment-landing` | The wheel always visually lands on the server-provided `segmentIndex` |

---

## 12. Deployment and DevOps

### Infrastructure

```mermaid
flowchart LR
    DEV["Local Dev\n(Next.js dev server\n+ Supabase local or cloud)"] -->|"git push main"| GH["GitHub\ngithub.com/Lou2225/SpintheWheel"]
    GH -->|"Webhook trigger"| VC["Vercel Build\n(pnpm build, next build)\nSingapore region (sin1)"]
    VC -->|"Deploy"| PROD["Production\nspinthewheel.vercel.app"]
    VC -->|"Preview URL"| PR["Preview Deploy\nper commit / PR"]
    GH -.->|"Supabase migrations\n(manual apply)"| SB["Supabase\n(Postgres, Auth, Realtime)"]
```

### Environment Variables

| Variable | Environment | Purpose |
|---|---|---|
| `NEXT_PUBLIC_APP_URL` | All | Canonical production URL |
| `NEXT_PUBLIC_SUPABASE_URL` | All | Supabase project URL (safe to expose) |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` *(or `NEXT_PUBLIC_SUPABASE_ANON_KEY`)* | All | Supabase publishable/anon key (safe to expose; RLS enforced) |
| `SUPABASE_SECRET_KEY` *(or `SUPABASE_SERVICE_ROLE_KEY`)* | Server only | Bypasses RLS for Server Actions — **never sent to client** |
| `INVITE_SESSION_SECRET` | Server only | HMAC secret for local fallback admin session cookies |
| `ADMIN_PASSCODE` | Server only | Optional local development fallback passcode when Supabase Auth is unconfigured |

### Database Migration Strategy

Migrations are managed as plain SQL files in `supabase/migrations/`, applied sequentially:

| Migration | Description |
|---|---|
| `0001_initial_schema.sql` | Base tables: events, prizes, invites, participants, participant_private, spins, admins, audit_log, analytics_events, rate_limits |
| `0002_prize_outcomes_and_realtime.sql` | Added `reward_type`, fractional weights, `invites.code_hint`, Realtime publication on `public.spins`, admin analytics SQL views |
| `0003_role_grants_and_rpc_hardening.sql` | Explicit role grants; revoked `EXECUTE` on security-definer RPCs from `PUBLIC`, `anon`, and `authenticated` |
| `0004_realtime_admin_tables.sql` | Added `events`, `prizes`, `invites`, `participants`, `audit_log`, and `analytics_events` to `supabase_realtime` publication |
| `0005_fn_spin_budget_cap.sql` | Enforced `events.budget_cap_php` atomically inside `fn_spin()` with `events FOR UPDATE` serialization lock |
| `0006_multi_use_invites.sql` | Added `invites.max_uses` and `invites.use_count` for optional shared group invite links while preserving per-GCash uniqueness |

> **Rule:** Applied migrations are **never edited**. All schema changes require a new numbered migration file.

### Code Quality Gates

| Tool | Config | Rule |
|---|---|---|
| **Biome** | `biome.json` | Lint + format; CI fails on any issue |
| **TypeScript** | `tsconfig.json` (`strict: true`) | No `any`, no non-null `!` without comment |
| **Vitest** | `vitest.config.ts` | All unit tests must pass before commit |
| **Playwright** | `playwright.config.ts` | Mobile E2E tests run on every PR |

### Git Conventions

- **Commits:** Conventional Commits (`feat:`, `fix:`, `chore:`, `refactor:`, `test:`, `docs:`, `perf:`, `style:`)
- **Branches:** `feat/<short-name>`, `fix/<short-name>`
- **Secrets:** `.env*` files are gitignored. Only `.env.example` with placeholder values is committed.
- **Code freeze:** December 23, 2026 — only `fix:` commits for P0/P1 issues after this date.

---

## 13. Project Timeline

| Phase | Dates | Goal | Exit Criteria |
|---|---|---|---|
| **0. Decide** | Nov 29–Nov 30 | Answer open questions, approve dependencies, lock scope | Decisions logged in Decision Log |
| **1. Foundation** | Dec 1–Dec 4 | Scaffold, tokens + theme preset system, i18n, PWA shell, single-canvas stage, Supabase schema + RLS, CI | `pnpm build` green; migrations applied; preview deploy live; app installable |
| **2. Core Loop** | Dec 5–Dec 9 | Invites (+expiry), form + validation, `fn_spin`, basic 3D wheel, basic gradient bg, Wall, core sounds, analytics tracking | A guest can spin end-to-end on a phone. All tests pass. |
| **3. Admin** | Dec 10–Dec 12 | Overview KPIs, Events, Prizes, Invites, Participants/payouts, Audit log | Admin can configure and run the whole event without code changes |
| ✂️ **MVP Cut Line** | **Dec 12** | **Ship this if behind. It works.** | — |
| **4. Cinema** | Dec 13–Dec 18 | 3D scenes, advanced WebGL backgrounds, post-fx, GSAP director, entry→spin transition, full sound design, particles. **Shader timebox ends Dec 18.** | 60 fps on mid-range; ≥30 fps on low tier |
| **5. Analytics + Offline** | Dec 19–Dec 20 | Analytics dashboard; offline asset caching + draft queue | Airplane-mode test passes. Charts render with real data. |
| **6. Polish + QA** | Dec 21 | Device testing, a11y audit, perf budget, copy review | Lighthouse targets met. Tested on 3+ real budget Android phones. |
| **7. Soft Launch** | Dec 22 | 2–3 trusted pamangkin test in production, then data reset | No P0/P1 bugs |
| 🧊 **Code Freeze** | Dec 23 | Only critical fixes | — |
| 🎄 **Launch** | **Dec 24 (Noche Buena)** | Send invites | — |
| **Payout + Wrap** | Dec 25–Dec 31 | Send GCash manually, mark paid, export CSV, archive event | All spins marked `sent` |

> **Schedule risk:** The admin suite, analytics, offline support, and in-house WebGL combined have more scope than available days. The pre-agreed cut list (see §14) is applied in order if behind.

---

## 14. Challenges and Design Decisions

### Challenge 1: Server-Authoritative Prize Selection

**Problem:** If the browser selects the prize, any user with browser DevTools can manipulate the result.

**Solution:** A PostgreSQL stored function `fn_spin(invite_id UUID)` runs the entire selection within a single database transaction with `SELECT … FOR UPDATE` row-level locking. The client only receives the `segmentIndex` to animate to — it has no visibility into the prize selection logic.

**Decision Date:** 2026-11-29

---

### Challenge 2: GCash Privacy (RA 10173)

**Problem:** GCash mobile wallet numbers are personal data under Philippine law. Displaying them publicly exposes invitees to social-engineering fraud ("Na-wrong send po ako…").

**Solution:** GCash numbers are stored in a separate `participant_private` table, accessible only to the administrator via Postgres RLS. The public wall and all guest-facing surfaces show only a masked format (`0917 ••• ••67`). Analytics never record GCash numbers or names.

**Decision Date:** 2026-11-29

---

### Challenge 3: Mobile Safari WebGL Context Limits

**Problem:** Mobile Safari allows only 8–16 simultaneous WebGL contexts. A naive implementation mounting a new `<Canvas>` per route would exceed this limit and crash the app.

**Solution:** A single `<Canvas>` is mounted once at the root layout level and persists for the entire session. All 3D content (gradient background shader, environment particles, prize wheel, mascot) lives inside this single canvas. Scene transitions are achieved by modifying the Three.js scene graph, not by mounting new canvases.

**Decision Date:** 2026-11-29

---

### Challenge 4: Budget Phone Performance

**Problem:** Heavy 3D with bloom, DOF, and full particle systems drops below 10 fps on budget Android devices (MediaTek G85, 2 GB RAM), which looks worse than a simple 2D wheel.

**Solution:** Four adaptive quality tiers (High/Medium/Low/Reduced Motion), auto-detected via `drei`'s `<PerformanceMonitor>`. Critically, **the 3D wheel is always present** — only the surrounding effects (post-processing, particle count, shader resolution) scale. This avoided building and maintaining two separate wheel implementations.

**Decision Date:** 2026-11-29

---

### Challenge 5: Invite-Only Access Without Guest Accounts

**Problem:** Requiring invitees to create accounts (email + password) adds friction, causes forgotten-password support burden, and is unnecessary for a one-time interaction.

**Solution:** Each invitee receives a high-entropy invite code (≥ 40 bits, unambiguous alphabet). The code is exchanged for a short-lived, signed, `httpOnly` session cookie scoped to that invite. No passwords, no email verification, no session management on the guest's side.

**Decision Date:** 2026-11-29

---

### Challenge 6: Minor Invitees Using Parent's GCash

**Problem:** Many *inaanak* are children who do not have their own GCash account. They would submit a parent's or guardian's number.

**Solution:** The GCash field is labeled "GCash number (yours or your parent's)". A guardian name field is available as an admin-configurable toggle. The consent checkbox explicitly addresses this: *"I agree that my name and GCash number will be used only to send my Pamasko."*

**Decision Date:** 2026-11-29

---

### Challenge 7: Pure Random Budget Risk

**Problem:** With pure randomness, three consecutive ₱1,000 spins (at 1-in-10 probability each) can exhaust the budget before all inaanak have spun.

**Solution:** A weighted prize pool with stock limits. The admin configures, for example: 1× ₱1,000, 3× ₱500, 10× ₱200, unlimited consolation ₱50. `fn_spin()` selects from prizes where `stock_remaining > 0`, weighted by the `weight` column. Once a prize runs out of stock, it cannot be awarded again.

**Decision Date:** 2026-11-29

---

### Challenge 8: 210 KB Bundle Savings via Dependency Audit

**Problem:** Initial dependency proposals included libraries with significant overlap (`tsParticles`, Rive WASM, Recharts, `next-intl`, Upstash), collectively adding ~210 KB gz to the bundle.

**Solution:** Each was replaced by a capability already present in the stack:
- `tsParticles` → R3F `<InstancedMesh>` on the shared canvas
- `@rive-app/react-canvas` → Procedural 3D parol mascot built in R3F (same 3D scene, same lighting/bloom, 0 extra runtime KB)
- `recharts` → Custom animated SVG + Motion charts (6 admin widgets)
- `next-intl` → Zero-dependency typed i18n (JSON files + React context)
- `@upstash/ratelimit` → Postgres rate-limit table inside the existing Supabase instance

**Decision Date:** 2026-11-29

---

### Challenge 9: CVE-2025-66478 — Next.js Security Block on Vercel

**Problem:** Vercel blocked the initial production deploy because `next@15.2.4` was flagged with a critical vulnerability (CVE-2025-66478 — a Remote Code Execution in the middleware layer).

**Solution:** Upgraded to `next@15.5.29` (the latest security-patched 15.x backport), `react@19.0.9`, and `react-dom@19.0.9`. The upgrade cleared the Vercel security block. Remaining 10 audit findings are all in transitive dependencies (serwist's bundled postcss/glob, supabase auth-js) that are not exploitable in the production deployment context.

**Decision Date:** 2026-11-30

---

## 15. Future Work

### Post-December 24, 2026

| Feature | Priority | Description |
|---|---|---|
| **More theme presets** | High | Birthday, New Year, Reunion, Corporate — each as a folder in `src/themes/` with tokens, materials, sounds |
| **Admin theme editor** | Med | Live visual preview of token overrides and preset selection |
| **Public Demo Mode** | Med | Fake event with sandbox spins and no PII — for portfolio showcase |
| **TV / Big-screen mode** | Med | `/tv` route: project the live Wall during the event, with new winners animating in real time |
| **CSV export** | Low | Already in the Admin Payouts tab as a nice-to-have; full export with filter options |
| **Event cloning** | Low | Duplicate a past event as a template for the next one |
| **Shareable result card** | Low | PNG card via `@vercel/og` for social sharing |
| **Haptics** | Low | `navigator.vibrate` patterns on Android during near-miss and reveal |

### Explicitly Out of Scope (Permanent)

- Automated GCash disbursement via GCash API (requires a business/merchant GCash account)
- Native iOS/Android applications
- Multi-tenant / multi-admin organizations
- User accounts or passwords for guests

---

## 16. Conclusion

**Spin the Wheel: Pasko Edition** demonstrates that a production-quality, secure, and delightful web application can be built with modern web standards and a disciplined, minimal dependency set — without sacrificing either engineering rigor or creative ambition.

The system solves a genuine real-world problem (fair, private, accessible digital *aguinaldo* distribution) while showcasing advanced techniques: a server-authoritative prize engine with Postgres row locking, a custom WebGL rendering pipeline on a single persistent canvas, adaptive quality tiers for budget mobile devices, and RA 10173-compliant GCash privacy handling.

As an **event-agnostic engine**, the same codebase can be repurposed for any prize or raffle event by an administrator — without code changes. The first theme, *Gabi ng Parol*, launches on **December 24, 2026** (Noche Buena), and future themes will follow post-launch.

The project demonstrates full-stack ownership: database schema design, server-side security, custom GLSL shader programming, cinematic animation direction, accessibility compliance, and production deployment — all within a 25-day engineering sprint.

*"Maligayang Pasko sa lahat ng aking inaanak."*

---

## 17. Appendices

### Appendix A: Folder Structure

```
spin-the-wheel/
├─ GEMINI.md                      # Agent rules (always-on context)
├─ docs/
│  ├─ PLAN.md                     # Project plan (source of truth)
│  ├─ MOTION.md                   # Cinematic / motion bible
│  └─ THESIS.md                   # This document
├─ public/
│  ├─ audio/                      # Opus + AAC sound files
│  ├─ models/                     # GLB 3D models (Draco/meshopt compressed)
│  ├─ textures/                   # KTX2/Basis textures
│  └─ icons/                      # PWA icons, favicon
├─ src/
│  ├─ app/
│  │  ├─ page.tsx                 # Landing teaser (RSC, static)
│  │  ├─ s/[code]/page.tsx        # Guest invite → spin flow
│  │  ├─ wall/page.tsx            # Wall of Blessings
│  │  ├─ admin/page.tsx           # Admin Studio
│  │  ├─ auth/callback/route.ts   # Supabase OAuth callback
│  │  ├─ manifest.ts              # PWA manifest
│  │  └─ sw.ts                    # Serwist service worker source
│  ├─ components/
│  │  ├─ ui/                      # shadcn/ui primitives
│  │  ├─ motion/                  # Motion primitives: Reveal, Stagger, GlowCard, CountUp
│  │  ├─ effects/                 # BouncingDots, Confetti, Sparkles
│  │  ├─ three/                   # StageMount (Canvas), ShaderGradient, BokehField, PrizeWheelScene
│  │  └─ layout/                  # TopControls, LanguageToggle, MuteButton
│  ├─ shaders/                    # .glsl files: gradient, bokeh, rays, dissolve
│  ├─ themes/
│  │  └─ gabi-ng-parol/           # Tokens, materials, shader uniforms, sound references
│  ├─ features/
│  │  ├─ spin/                    # Wheel3D, SpinDirector (GSAP), server-store, actions
│  │  ├─ entry/                   # LandingHero, InviteCodeGate, EntryForm, ConfirmSheet
│  │  ├─ wall/                    # WallList, WallCard, useRealtimeWall
│  │  └─ admin/                   # AdminDashboard, all admin tab components, actions
│  ├─ lib/
│  │  ├─ supabase/                # server.ts, client.ts, admin.ts, repository.ts
│  │  ├─ validation/              # entry.ts, admin.ts, event-config.ts, analytics.ts
│  │  ├─ gcash.ts                 # normalize / format / mask / isValid
│  │  ├─ spin-math.ts             # clampWheelSlots, expandPrizesToWheelSlots, landing math
│  │  ├─ motion/                  # easings.ts, durations.ts, gsap.ts (plugin registration)
│  │  ├─ perf/                    # quality-tier.tsx (PerformanceMonitor context)
│  │  ├─ i18n/                    # context.tsx, useI18n hook
│  │  └─ security/                # admin-session.ts, invite-code.ts, rate-limit.ts
│  ├─ styles/
│  │  └─ tokens.css               # CSS variable design tokens (all theme-able)
│  └─ types/
├─ messages/
│  ├─ en.json                     # English UI strings
│  └─ fil.json                    # Filipino UI strings
├─ supabase/
│  ├─ migrations/                 # Sequential SQL migration files (0001–0004)
│  └─ seed.sql                    # Test/dev data seed
└─ tests/
   ├─ unit/                       # Vitest unit tests
   └─ e2e/                        # Playwright mobile E2E tests
```

### Appendix B: Invite Code Specification

- **Entropy:** ~49.5 bits (10 characters from an unambiguous 31-character alphabet, exceeding the ≥ 40-bit requirement)
- **Alphabet:** `23456789ABCDEFGHJKMNPQRSTUVWXYZ` (excludes `0/O`, `1/I/L` to prevent misreading)
- **Format:** `XXXXX-XXXXX` (grouped with a hyphen for readability)
- **Storage:** Only the pure TypeScript FIPS 180-4 SHA-256 hex digest is stored in `invites.code_hash` alongside a masked prefix hint (`K7QX-••••`) in `invites.code_hint`. Plaintext codes are never stored in Postgres.
- **Rate limiting:** Redemption attempts are rate-limited per hashed IP address via `fn_check_rate_limit`.

### Appendix C: Offline Strategy Reference

| Resource | Caching Strategy | Notes |
|---|---|---|
| App shell, JS/CSS, fonts | Precache (versioned per deploy) | Updated on next session after deploy |
| 3D GLB models | Cache-first | Warmed during Scene 2 (while user types) |
| KTX2 textures | Cache-first | Same warming window |
| GLSL shaders | Cache-first | Bundled in JS chunk at build time |
| Audio files | Cache-first | Lazy-loaded on first user gesture |
| Event config (public) | Stale-while-revalidate | Used for prize labels, translations |
| Wall of Blessings data | Network-first | Falls back to last cached snapshot |
| `/admin/**` | Network-only | Never cached |
| Server Actions | Network-only | Never cached |
| Spin endpoint | Network-only | Never cached |
| Invite redemption | Network-only | Never cached |

### Appendix D: Risk Register

| Risk | Likelihood | Impact | Mitigation |
|---|:-:|:-:|---|
| Miss Dec 24 deadline | Med | High | MVP cut line on Dec 12; cinema is additive |
| Low-end phones stutter | High | Med | Quality tiers, single canvas, reduced-res shaders, perf budget in CI |
| Wrong GCash entered | Med | High | Confirm screen; admin can verify before sending |
| Invite link leaked / shared | Med | Med | One-time codes (~49.5 bits); expiration; revoke; GCash uniqueness; Postgres rate limiting |
| Supabase free-tier project pauses | Med | High | Ping cron / check status before launch day |
| iOS audio blocked | High | Low | Unlock audio on first user gesture ("Tap to begin" gate) |
| Family drama over prize amounts | Med | Med 😅 | `show_amounts: false` toggle in event settings |
| Stale service worker serves old app | Med | High | Versioned precache; `skipWaiting` + "Update available" toast |
| Queued GCash draft on shared phone | Low | Med | Delete on submit; 24h TTL; "Clear my details" button |
| Shader work overruns | High | Med | Hard timebox Dec 18; apply cut list |
| Analytics leaks PII | Low | High | Allowlisted event schema; no free-text props; RLS admin-only |

---

*Document version: 1.1 · Last updated: December 1, 2026 · Author: Lou (Ninong)*
