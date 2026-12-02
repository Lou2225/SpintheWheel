# 🎡 Spin the Wheel: Pasko Edition (Project Plan)

> **Status:** Draft v0.3 · **Owner:** Ninong/Ninang (Admin) · **Last updated:** 2026-11-29
> **Hard deadline:** **Dec 24, 2026 (Noche Buena)**, which leaves **~25 days** from today.
> **Also a portfolio piece.** Code quality, 3D craft, and a public case study matter.

---

## 1. Vision

A **reusable, event-agnostic, cinematic 3D prize-wheel engine**. The **first event** is **"Pasko 2026"** for my inaanak, using the **"Gabi ng Parol"** theme preset (a warm, filmic Filipino Christmas night). Each invitee opens a personal one-time link, enters their name and GCash number, spins **once**, and gets a cash gift. Everyone can see the **Wall of Blessings**: who spun and what they won. The Admin (me) runs everything from a dashboard (events, prizes, invites with expiration, participants, payouts, analytics) **without code changes**.

**Experience pillars**
1. **Cinematic 3D.** Real-time 3D scenes, WebGL gradient backgrounds, and custom shaders, all built in-house (no template kits). It should feel like a movie trailer, not a web form. Every step (intro → name entry → confirm → spin → reveal → wall) is connected by transitions.
2. **Fair and tamper-proof.** Kids (and titos) *will* try to cheat.
3. **Fast on cheap phones, tolerant of bad signal.** Installable PWA, cached assets, and a form that survives going offline.
4. **Configurable and reusable.** Christmas, birthdays, reunions, office raffles: the same engine, with a different event config and theme.
5. **Bilingual.** English ⇄ Filipino toggle.

---

## 2. ⚔️ Plan Challenges (read this first)

I challenged the original idea. Each item is a risk in the plan as stated, followed by my recommendation.

| # | Your original idea | The problem | Recommendation |
|---|---|---|---|
| 1 | "They can see the list of users with the prize" | Showing **GCash numbers** publicly is a **Data Privacy Act (RA 10173)** problem. It also exposes the numbers to scams ("Na-wrong send po ako…"). | Public wall shows **name + prize only**. GCash is **masked** (`0917 ••• ••67`) and only visible in full to the Admin. |
| 2 | "2 roles: Admin and Users" with user accounts | Asking kids to sign up with email or a password causes friction and forgotten passwords. Accounts are overkill for something they do once. | **Users don't log in.** Each inaanak gets a **one-time invite link/QR code** (`/s/K7QX-9M2P`), and the code is their credential. Only the **Admin** has a real login. |
| 3 | The wheel decides the prize | If the browser decides the result, anyone with DevTools can pick ₱1,000. | The **server decides** the prize (in a DB transaction). The wheel animation just **plays to a predetermined result**. |
| 4 | Anyone can enter name + GCash | One link shared in the cousins' GC turns into 40 spins from classmates. Same person could spin twice with different names. | One spin per **invite code** **and** per **GCash number** (DB unique constraints) plus **Cloudflare Turnstile** and rate limiting. |
| 5 | Random prizes | Pure randomness can blow your budget (3 kids hit ₱1,000). | **Prize pool with stock and weights.** The Admin sets the budget, e.g. 1×₱1,000, 3×₱500, 10×₱200, ∞×₱100 consolation. The wheel can never give out more than what's in stock. |
| 6 | Kids enter "their" GCash number | Many inaanak are **minors**. GCash requires full verification for 18+, so many kids use a **parent's** account. | Label the field **"GCash number (yours or your parent's)"** and add a consent checkbox. Optionally add a "Parent/guardian name" field. |
| 7 | Show the prize each person got | Amounts shown side by side can cause **family drama** ("Bakit si Pia ₱500, ako ₱100?"). | Admin toggle: **show amounts / show tier names only** ("Golden Parol", "Silver Star"…). Your call. |
| 8 | "Top of the line" cinematic, 3D, frame-by-frame | Heavy 3D can drop to 10 fps on a ₱5k phone, which looks *worse* than a simple wheel. | **Adaptive quality tiers** (High / Medium / Low / Reduced-motion), a lazy-loaded 3D chunk, and a strict perf budget (see §9). |
| 9 | "Top of the line tools" | More tools mean more bugs, and there are only 25 days. Tools that overlap (3 animation libs doing the same job) slow you down. | Every dependency must **earn its place** and has a **single responsibility** (see §5). |
| 10 | Everything at once | Cinematic polish is endless. If the core isn't done by Dec 14, Pasko is at risk. | **Build a working core first (boring wheel that works), then layer cinema on top.** There's a strict MVP cut line (see §11). |
| 11 | Wrong GCash entered | A typo means money goes to a stranger and **can't be reversed**. | **Confirm screen** ("Tama ba? 0917 123 4567"), normalized format, and the Admin can **edit/verify** before sending. |
| 12 | (Implied) automatic GCash payout | The GCash API needs a **business/merchant account**, which is overkill for this. | **Manual payout** by the Admin, tracked in the app (`pending → sent`, with GCash ref no.). |
| 13 | "Reusable" | Over-engineering multi-tenant SaaS for a family event wastes time. | Reusable means **reusable components and an event-configurable engine** (themes, prizes, copy). It doesn't mean multi-tenancy. |

### Round 2 challenges (after owner decisions on 2026-11-29)

| # | Decision | The risk | Mitigation |
|---|---|---|---|
| 14 | **Full 3D on every device** (no 2D wheel) | Budget phones can't do bloom, DOF, and heavy particles at 60 fps. | **One 3D wheel**, with *effects* scaled by tier. Low tier = same 3D wheel, no post-processing, fewer particles, lower DPR. This **saves time** because there's no separate 2D wheel to build. A **reduced-motion** path is still required (a11y, and reviewers check it). |
| 15 | **Use on many events, not just Christmas** | The temptation to build a full theme editor and event builder before Dec 24 would kill the deadline. | The **data model and code are event-agnostic from day 1** (cheap). **Only the Gabi ng Parol theme ships by Dec 24.** The theme is a JSON preset (tokens + assets + sounds). Other presets and an admin theme editor come **after launch**. |
| 16 | **"Dynamic info the admin can set"** | If this means a *custom form-field builder*, it conflicts with strict validation and adds ~1 week. | **Resolved (Round 3):** the admin manages events, prizes, invites (with expiration), participants, payouts, analytics, content per language, theme preset, and toggles. **Fixed in code:** the core fields (name + GCash) and their validation. |
| 17 | **Language toggle** | Admin-editable copy in 2 languages doubles content work, and an i18n library is a new dependency. | **UI strings** live in code message files (`en`, `fil`). **Event content** (title, greeting, prize names) is admin-editable per language with fallback to English. Proposed dependency: **`next-intl`** (~15 KB gz, well maintained), pending your approval. |
| 18 | **Portfolio piece** | Portfolio polish (case study, demo mode) competes with the real deadline. | Add a **public Demo Mode** (fake event, sandbox spins, no PII) **after** Dec 24, plus a case-study write-up. Keep a GIF/video capture checklist during development so the assets exist. |
| 19 | **Sound effects** | Audio is heavy and iOS autoplay rules are strict. | Sound bank ≤ 600 KB total (Opus + AAC). Unlock on first tap. Admin can toggle per event. Persistent user mute. |

### Round 3 challenges (after owner decisions on 2026-11-29, 13:08)

| # | Decision | The risk | Mitigation |
|---|---|---|---|
| 20 | **Offline-capable app** | (a) **The spin can never happen offline**, because the server must pick the prize for fairness and stock. (b) Service workers that cache the wrong things leak data or serve stale invite states. (c) A queued form stores a **GCash number on the device** (PII). (d) iOS Safari has no Background Sync. | **Offline-tolerant PWA, not offline-first.** Cache the app shell, 3D models, textures, shaders, sounds, and fonts. The entry form works offline and **auto-submits on reconnect** (`online` event, no Background Sync dependency). The spin button shows "Waiting for signal…" until online. **Never cache** `/admin/**`, Server Action responses, invite redemption, or the Wall's data. Queued drafts in IndexedDB are **deleted right after submit** and **expire after 24h**. Admin changes need internet. |
| 21 | **Analytics (all 6 widgets)** | Third-party analytics + kids' data = privacy risk. Six widgets are ~2–3 days of work on a deadline. | **First-party analytics only** (`analytics_events` table, no GCash, no names, no raw IP). Budget, stock, and payout KPIs ship in **MVP** (simple SQL). Funnel, distribution chart, live feed, and device/perf stats ship **after the MVP cut line**. Charts are **admin-only and lazy-loaded**, so the guest bundle is unaffected. |
| 22 | **Invite link expiration** | Expired links confuse grandparents forwarding them late. Timezones bite. | `invites.expires_at` (optional) + event `ends_at`. Stored UTC, shown in Asia/Manila. Expired → a friendly screen ("Expired na ang link. Message mo si Ninong!"). Admin can **extend** or **regenerate** in one tap. |
| 23 | **Cinematic 3D scenes, backgrounds, WebGL gradients built in-house** (no template kits) | Custom shaders are the most time-elastic work in the project. Multiple WebGL canvases crash mobile Safari (context limits) and drain battery. | **One persistent WebGL canvas** behind the whole guest app. Backgrounds, gradients, and the wheel are scenes inside it (drei `View` / scene switching), never separate canvases. Background shaders render at **reduced resolution**, pause when hidden, and drop to a static frame on Low tier. Timebox: **shader work stops on Dec 18** no matter what. |
| 24 | **Neo theme rejected → "Gabi ng Parol"** | Theme change on day 1 is cheap. A theme change after Dec 13 is not. | **Theme locked now.** See `MOTION.md`. |
| 25 | **Scope grew (admin suite + offline + analytics + custom WebGL)** | The plan now has **more work than days**. Something will slip. | **Pre-agreed cut list** (cut in this order if behind): 1) Rive mascot → procedural 3D parol character, 2) TV mode, 3) live activity feed, 4) shareable result card, 5) device/perf analytics, 6) DOF + volumetric light. **Never cut:** security, validation, server spin, admin payouts, reduced-motion path. |

---

## 3. Roles and Permissions

| Capability | Inaanak (Guest via invite) | Admin |
|---|:-:|:-:|
| Open invite link & view intro | ✅ | ✅ |
| Submit name + GCash (once) | ✅ | — |
| Spin (once) | ✅ | ✅ (test mode only) |
| View Wall of Blessings (masked) | ✅ | ✅ |
| See full GCash numbers | ❌ | ✅ |
| Manage prizes / weights / stock | ❌ | ✅ |
| Create / edit / clone / schedule events | ❌ | ✅ |
| Generate / revoke / extend invites, set expiration, QR codes | ❌ | ✅ |
| Manage invitees & participants (search, edit, void spin) | ❌ | ✅ (audited) |
| Mark payout as sent (+ ref no.) | ❌ | ✅ |
| View dashboard & analytics | ❌ | ✅ |
| Pause / resume / end event | ❌ | ✅ |
| Export CSV | ❌ | ✅ |

**Admin auth:** Supabase Auth (email magic link / OTP), an **allowlist** of admin user IDs, and optional TOTP MFA.
**Guest "auth":** the invite code is exchanged for a short-lived, signed, httpOnly session cookie.

---

## 4. User Flows

```mermaid
flowchart TD
    A["Inaanak opens invite link / scans QR"] --> B{"Invite valid?"}
    B -- "No / revoked" --> X["Friendly error screen"]
    B -- "Expired" --> XE["Expired screen: contact the host"]
    B -- "Already used" --> R["Show their result + Wall"]
    B -- "Yes" --> C["Cinematic intro (skippable)"]
    C --> D["Form: Name + GCash + consent"]
    D --> E["Confirm screen: Tama ba?"]
    E -- "Edit" --> D
    E -- "Confirm" --> ON{"Online?"}
    ON -- "No" --> Q["Save draft on device, show 'Waiting for signal…'"]
    Q -- "Back online" --> F
    ON -- "Yes" --> F["Turnstile + server validation"]
    F --> G["Server picks prize in DB transaction"]
    G --> H["Wheel animates to server result"]
    H --> I["Cinematic reveal + confetti + sound"]
    I --> J["Shareable result card"]
    J --> K["Wall of Blessings (live)"]
```

```mermaid
flowchart LR
    A1["Admin login"] --> A2["Create / clone event"]
    A2 --> A3["Configure content, theme, prizes, stock, budget"]
    A3 --> A4["Generate invites + expiration + QR"]
    A4 --> A5["Test spin (sandbox)"]
    A5 --> A6["Go live"]
    A6 --> A7["Dashboard + analytics (live)"]
    A7 --> A8["Send GCash manually, mark paid"]
    A8 --> A9["End event, export CSV"]
```

---

## 5. Locked Tech Stack & Bundle Budget

> Pin **exact versions** at scaffold time (`pnpm add -E`). Use the latest **stable** releases, never canary/beta.
> **Round 4 Stack Audit saved ~210 KB gz** by dropping `tsParticles`, `@rive-app/react-canvas`, `recharts`, `next-intl`, and `@upstash/ratelimit` in favor of tools already in the stack.

| Layer | Package(s) | Chunk / Where it loads | Est. Size (gz) | Why it earns its place |
|---|---|---|---|---|
| **Framework** | `next`, `react`, `react-dom`, `typescript` | Initial route | ~92 KB (base) | App Router + Server Actions keep spin logic server-side; RSC gives fast first paint on 4G. |
| **Package manager** | `pnpm` | Dev / CI | 0 KB | Fast, strict lockfile, no phantom deps. |
| **Styling & Tokens** | `tailwindcss` (v4), `class-variance-authority`, `clsx`, `tailwind-merge` | Initial route | ~12 KB CSS + ~3 KB JS | CSS variable design tokens (`src/styles/tokens.css`) enable instant theme presets. |
| **UI Primitives** | **shadcn/ui** (`@radix-ui/react-dialog`, `checkbox`, `select`, `tabs`, `tooltip`, `lucide-react`) | Tree-shaken per route | ~14 KB | Accessible keyboard/screen-reader primitives owned in-repo. |
| **UI / Layout Motion** | `motion` (motion.dev) | Initial route | ~32 KB | Route/scene transitions (`AnimatePresence`), glass card entrances, micro-interactions, admin SVG chart bars. |
| **Cinematic Timelines** | `gsap`, `@gsap/react` (CustomEase, SplitText) | Lazy with Stage & Intro | ~28 KB | Frame-accurate spin director (wind-up → cruise → near-miss → slow-mo land) and SplitText reveals. |
| **3D Stage, Wheel, Mascot & Shaders** | `three`, `@react-three/fiber`, `@react-three/drei`, `@react-three/postprocessing`, `postprocessing` + **Custom GLSL** | **Lazy 3D chunk** (`next/dynamic`, `ssr: false`) | ~285 KB | **One persistent `<Canvas>`** owns: (1) WebGL gradient backdrop shader, (2) instanced 3D parol & bokeh particle field, (3) procedural 3D parol mascot **"Tala"**, (4) 3D capiz-and-brass wheel + bloom/DOF. |
| **Win Confetti** | `canvas-confetti` | Lazy on spin reveal | ~4 KB | Lightweight 2D celebration burst overlaying the 3D scene on win. |
| **Audio** | `howler` | Lazy on first user tap | ~10 KB | Battle-tested iOS/Safari audio unlock, audio sprites, frame-synced peg ticks, mute persistence. |
| **Forms & Validation** | `react-hook-form`, `@hookform/resolvers`, `zod` | Initial route + Server | ~24 KB | Single source of truth for strict Name + GCash + JSONB config validation on client and server. |
| **i18n (EN ⇄ FIL)** | **In-house typed i18n** (`messages/en.json`, `messages/fil.json` + cookie/context toggle) | Initial route + Server | **0 KB** | Strict TypeScript key checking without URL-prefix routing that could break `/s/[code]` invite links. |
| **Offline PWA** | `@serwist/next`, `serwist` | Build-time + Service Worker | **0 KB** main thread | Precaches app shell, 3D assets, shaders, and audio; enforces network-only on `/admin/**` and Server Actions. |
| **Offline Draft Store** | `idb-keyval` | Guest entry form | ~0.6 KB | Tiny IndexedDB wrapper for saving offline entry drafts (auto-deleted on submit + 24h TTL). |
| **Backend & DB** | `@supabase/supabase-js`, `@supabase/ssr` | Server + Realtime client | ~18 KB | Postgres + RLS + `fn_spin()` atomic transaction + Realtime for the Wall of Blessings + Admin Auth. |
| **Rate Limiting** | **Postgres RPC rate limiter** (`rate_limits` table in Supabase) | Server-only | **0 KB** | Atomic IP + invite-code rate limiting inside our existing Postgres DB — zero extra cloud accounts. |
| **Bot Protection** | **Cloudflare Turnstile** (lightweight script widget + server verify) | Entry confirm step | ~2 KB wrapper | Free, privacy-friendly bot check before guest writes. |
| **Admin Charts** | **In-house animated SVG + Tailwind + Motion** | `/admin/analytics` only | **0 KB** | Custom dark/gold funnel, budget bar, prize distribution, payout summary, and tier charts with zero Recharts bloat. |
| **QR Codes** | `qrcode` | `/admin/invites` only | ~14 KB (admin) | Printable QR invite cards. |
| **Quality & Testing** | `@biomejs/biome`, `vitest`, `@testing-library/react`, `@playwright/test` | Dev / CI only | **0 KB** | Single binary lint+format (Biome), unit tests for spin/GCash math (Vitest), mobile E2E tests (Playwright). |
| **Hosting & Monitoring** | **Vercel** + **Supabase** + `@vercel/analytics` | Edge / Platform | ~1 KB | Zero-config deploys and preview URLs. |

### Chunk Budget Verification
- **Initial Guest Route JS:** ~92 (Next/React) + 19 (Tailwind/shadcn) + 32 (Motion) + 24 (RHF/Zod) + 0.6 (idb-keyval) = **~167.6 KB gz** ✅ *(within ≤ 180 KB gz budget)*
- **Lazy 3D + Cinema Chunk:** ~285 (Three/R3F/drei/postfx) + 28 (GSAP) + 10 (Howler) + 4 (Confetti) = **~327 KB gz** ✅ *(within ≤ 350 KB gz budget, pre-warmed while guest fills the form)*

**Animation responsibility boundaries (strict):**
- **Motion** handles DOM UI chrome: buttons, glass cards, route/scene presence, form states, and admin SVG charts.
- **GSAP** handles the director: the spin timeline, camera keyframes, reveal choreography, and SplitText.
- **R3F + Custom GLSL** handles the single persistent 3D stage: WebGL gradient background, instanced 3D bokeh/ember particles, procedural 3D mascot **Tala**, the 3D prize wheel, lighting, and post-processing.

### Dependencies explicitly rejected (to protect bundle size & schedule)
- **`tsParticles` (~40 KB gz):** Redundant with R3F `<Points>` / `<InstancedMesh>` on our persistent WebGL canvas.
- **`@rive-app/react-canvas` (~65 KB gz WASM):** Replaced by procedural 3D Parol mascot **Tala** in R3F (shares scene lights/bloom, 0 KB runtime, no external `.riv` authoring bottleneck).
- **`recharts` (~90 KB gz):** Replaced by custom SVG + Motion charts for our 6 admin analytics widgets.
- **`next-intl` (~15 KB gz):** Replaced by a zero-dependency typed dictionary module (`en.json` / `fil.json`) so `/s/[code]` URLs stay clean.
- **`@upstash/ratelimit`:** Replaced by a Postgres rate-limit table/RPC inside Supabase (one fewer cloud service to configure).

---

## 6. Architecture

```mermaid
flowchart LR
    subgraph Client["Browser (Next.js client, installable PWA)"]
        UI["UI + Motion"]
        STAGE["Single persistent R3F Canvas: WebGL gradient bg, 3D scenes, Tala 3D mascot, wheel + GSAP Director"]
        AUDIO["Howler Audio"]
        SW["Service Worker (Serwist): shell + asset cache"]
        IDB[("IndexedDB: offline form draft")]
    end
    subgraph Server["Next.js Server (Vercel)"]
        SA["Server Actions: redeemInvite, submitEntry, spin, track"]
        ADM["Admin Actions + analytics queries"]
        TS["Turnstile verify + Rate limit"]
    end
    subgraph DB["Supabase"]
        PG[("Postgres + RLS")]
        RPC["fn_spin() transaction"]
        RT["Realtime: public_wall + admin live feed"]
        AUTH["Auth (Admin only)"]
    end
    UI --> SA
    UI --> IDB
    SW -.-> UI
    SA --> TS
    SA --> RPC
    RPC --> PG
    ADM --> PG
    RT --> UI
    SA -- "prizeIndex + landing seed" --> STAGE
```

### Offline strategy
| Resource | Strategy |
|---|---|
| App shell, JS/CSS, fonts | Precache (versioned per deploy) |
| 3D models, KTX2 textures, shaders, audio, Rive file | Cache-first, warmed **during the intro/form** |
| Event config + translations (public parts) | Stale-while-revalidate |
| Wall of Blessings data | Network-first, show last snapshot labeled "offline" |
| Invite redemption, spin, Server Actions, `/admin/**` | **Network-only, never cached** |
| Entry form draft | IndexedDB, auto-submit on `online`, delete on success, 24h TTL |

### Server-authoritative spin (critical)
1. Client sends `{ inviteSession, turnstileToken }` to the `spin` Server Action.
2. The server verifies Turnstile, rate limit, and session, then calls the Postgres function `fn_spin(invite_id)`.
3. `fn_spin` runs inside **one transaction** with `SELECT … FOR UPDATE`:
   - asserts the event is `live`, the invite is `unused`, and the participant hasn't spun
   - selects a prize by **weight among prizes with `stock_remaining > 0`**
   - decrements stock, inserts the spin, marks the invite `used`, writes the audit log
4. Returns `{ prizeId, segmentIndex, landingJitter }`. The client animates to it.
5. **Idempotent:** re-calling returns the *same* result, so a refresh mid-spin can't re-roll.

---

## 7. Data Model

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
        text slug
        text status "draft|scheduled|live|paused|ended"
        text theme_preset "gabi-ng-parol|..."
        jsonb theme_overrides "token overrides"
        jsonb content "per-locale title, greeting, wall title, result copy"
        text default_locale "en|fil"
        jsonb settings "show_amounts, sounds_enabled, volume, guardian_field, intro_enabled"
        int budget_cap_php
        timestamptz starts_at
        timestamptz ends_at
    }
    PRIZES {
        uuid id PK
        uuid event_id FK
        jsonb label "per-locale"
        jsonb tier_name "per-locale"
        int amount_php
        int weight
        int stock_total "null = unlimited"
        int stock_remaining
        text color
        int sort_order
        bool is_active
    }
    INVITES {
        uuid id PK
        uuid event_id FK
        text code_hash "never store plaintext"
        text nickname_hint
        text status "unused|used|revoked"
        timestamptz expires_at "nullable; falls back to event ends_at"
        timestamptz first_opened_at
        timestamptz used_at
    }
    PARTICIPANTS {
        uuid id PK
        uuid event_id FK
        uuid invite_id FK "unique"
        text display_name
        text gcash_masked
    }
    PARTICIPANT_PRIVATE {
        uuid participant_id PK
        text gcash_number "admin-only via RLS, unique per event"
        text guardian_name
        bool consent_given
        timestamptz consent_at
    }
    SPINS {
        uuid id PK
        uuid participant_id FK "unique"
        uuid prize_id FK
        int segment_index
        text payout_status "pending|sent|failed|void"
        text payout_ref
        timestamptz paid_at
        timestamptz spun_at
    }
    ADMINS {
        uuid user_id PK
    }
    AUDIT_LOG {
        bigint id PK
        uuid actor
        text action
        jsonb payload
        timestamptz at
    }
    ANALYTICS_EVENTS {
        bigint id PK
        uuid event_id FK
        uuid invite_id FK "pseudonymous, nullable"
        text name "invite_opened|intro_skipped|form_started|form_submitted|offline_queued|spin_started|spin_completed|result_viewed|wall_viewed"
        text quality_tier "high|medium|low|reduced"
        text device_class "mobile|tablet|desktop"
        int load_ms "time to interactive / assets ready"
        jsonb props "small, schema-validated, NO PII"
        timestamptz at
    }
```

- `public_wall` is a **view** exposing only `display_name`, `gcash_masked`, prize label/tier (and amount if `settings.show_amounts`), and `spun_at`. It's the only thing guests can read.
- **RLS is on for every table.** Guests have no direct table access. All guest writes go through Server Actions.
- **All JSONB config is validated by Zod** (`src/lib/validation/event-config.ts`) on admin save *and* on read, so bad config can never crash the guest flow.
- **Theme presets** live in code (`src/themes/<preset>/`: tokens, 3D materials, textures, sounds, Rive file). The event picks a preset and can override tokens. Adding a new event type = adding a preset folder, with no schema change.
- **Invite validity** = `status = 'unused'` AND `now() < coalesce(expires_at, event.ends_at)` AND event `status = 'live'`, checked inside `fn_spin` too, not just on page load.
- **Analytics** are written only through a rate-limited `track` Server Action with a Zod-validated allowlist of event names. **No names, no GCash, no IP addresses, no user-agent strings** are stored (only the coarse `device_class`). Admin-only via RLS. Dashboard aggregates come from SQL views (`v_funnel`, `v_budget`, `v_prize_distribution`, `v_payout_summary`, `v_perf_by_tier`).

### Admin dashboard modules
| Module | Contents | Phase |
|---|---|---|
| **Overview** | KPI cards: invites sent/opened/spun, budget used vs. cap, stock left, payouts pending | MVP |
| **Events** | Create, edit, clone, schedule, go live / pause / end, content per language, theme preset, toggles | MVP |
| **Prizes** | Label/tier per language, amount, color, weight, stock, live "odds" preview, budget math check | MVP |
| **Invites** | Bulk generate, nickname hint, expiration, extend, revoke, regenerate, copy link, QR sheet (print) | MVP |
| **Participants** | Search/filter, full GCash (admin only), edit, void spin, payout status + ref no. | MVP |
| **Analytics** | Funnel, prize distribution chart, live activity feed, device/tier/load-time stats | After cut line |
| **Audit log** | Read-only list of all admin mutations | MVP |
| **Export** | CSV of participants + payouts | Nice to have |

---

## 8. Validation Rules (strict)

Shared Zod schemas live in `src/lib/validation/`. They're used by **both** the form and the server.

### Name
| Rule | Value |
|---|---|
| Trim + collapse inner whitespace | `"  Juan   Dela  Cruz "` → `"Juan Dela Cruz"` |
| Unicode normalize | NFC |
| Allowed chars | Letters incl. **Ñ/ñ** and accents, space, hyphen `-`, apostrophe `'`, period `.` |
| Regex | `^[\p{L}][\p{L} .'\-]{1,49}$` (with `u` flag) |
| Length | 2 – 50 chars |
| Rejected | digits, emoji, HTML/script, repeated symbols (`--`, `..`), all-caps spam (auto Title Case) |

### GCash number (PH mobile)
| Rule | Value |
|---|---|
| Accepted input | `09171234567`, `0917 123 4567`, `0917-123-4567`, `+639171234567`, `639171234567` |
| Normalized storage | `09XXXXXXXXX` (11 digits) |
| Regex (after normalization) | `^09\d{9}$` |
| Input UX | `inputMode="numeric"`, `autocomplete="tel"`, auto-format as `0917 123 4567`, strip non-digits on paste, max length enforced |
| Uniqueness | One spin per GCash number per event (DB unique) |
| Confirmation | Shown big on the confirm screen before submit |
| Masking | `0917 ••• ••67` everywhere except the Admin view |

> ⚠️ Don't hardcode network prefixes (0917, 0998, …). Prefix lists change and GCash works across networks, so validating the format is enough.

### Consent
- Required checkbox: *"I agree that my name and GCash number will be used only to send my Pamasko. My GCash number will not be shown publicly."*

---

## 9. Performance and Quality Budgets

| Metric | Budget |
|---|---|
| Landing route JS (gzipped, initial) | **≤ 180 KB** (3D/Rive/audio lazy-loaded) |
| 3D chunk (lazy) | ≤ 350 KB gz |
| Total assets on first spin | ≤ 4 MB (compressed textures KTX2, Draco/meshopt GLB, Opus/AAC audio) |
| LCP (4G, mid-range Android) | ≤ 2.5 s |
| Spin animation FPS | 60 on High/Medium tier, ≥ 30 on Low tier |
| Lighthouse mobile | Perf ≥ 85, A11y ≥ 95 |
| `prefers-reduced-motion` | Fully respected, with a simplified, non-spinning reveal |
| Offline repeat visit | App shell + 3D assets load from cache with **zero network** |
| WebGL contexts | **Exactly 1** on guest routes. Background shader renders at ≤ 0.5× resolution on Medium/Low |

**Quality tiers** (auto-detected via drei `PerformanceMonitor` + `navigator.hardwareConcurrency` / `deviceMemory`, and user-overridable). **It's always the same 3D wheel; only the effects scale:**
- **High:** bloom, DOF, volumetric light, motion-blur shader, full particles, Rive mascot, DPR up to 2
- **Medium:** bloom only, reduced particles, DPR 1.5
- **Low:** no post-processing, baked lighting, minimal particles, DPR 1, simplified mascot
- **Reduced motion:** 3D wheel shown static, a short fade/scale reveal, no camera moves or fast rotation

---

## 10. Feature List

### MVP (must ship)
- [ ] Event config (single event active, multi-event-ready schema), validated JSONB settings
- [ ] Admin-configurable content per language, prizes, theme preset, toggles
- [ ] Language toggle (EN ⇄ FIL)
- [ ] Prize pool: label, tier, amount, weight, stock, color
- [ ] Invite generation (codes + links + printable QR cards) **with expiration, extend, revoke**
- [ ] Guest flow: intro → form → confirm → spin → reveal → result, with basic scene transitions
- [ ] Server-authoritative, idempotent spin
- [ ] Strict validation (shared Zod), Turnstile, rate limit
- [ ] Wall of Blessings (masked, realtime)
- [ ] Admin: Overview KPIs, Events, Prizes, Invites, Participants (full GCash, payout status + ref, edit, void), Audit log
- [ ] First-party analytics **tracking** (events recorded from day 1, even before the charts exist)
- [ ] **Basic 3D wheel** (R3F, no post-fx) landing deterministically on the server result + reduced-motion path
- [ ] **Basic WebGL gradient background** (theme-driven shader, same canvas)
- [ ] Installable PWA shell (manifest + icons + precache)
- [ ] Core sound effects (tap, tick, reveal) + mute toggle
- [ ] Deployed to production with a custom domain (optional)

### Cinematic layer (should ship)
- [ ] Full 3D scenes: parol field, bokeh, light rays, camera choreography, quality tiers
- [ ] Advanced WebGL gradients/backgrounds per scene (crossfaded via uniforms during transitions)
- [ ] Post-processing: bloom, DOF, vignette, film grain (tier-scaled)
- [ ] GSAP spin director: anticipation, acceleration, long decel, near-miss tension, slow-mo landing
- [ ] Cinematic **entry → spin transition** (form card dissolves into particles that form the wheel, camera flies in; see MOTION.md)
- [ ] Pointer "flapper" physics with ticks synced to audio
- [ ] Rive mascot with state machine
- [ ] Full sound design (windup, heartbeat, stinger, ambient loop with ducking)
- [ ] Parol light particles, capiz sparkles, win confetti
- [ ] Shareable result card (PNG via `@vercel/og` / `html-to-image`)
- [ ] Haptics (`navigator.vibrate`, Android only)

### Analytics + offline (should ship, after cinema)
- [ ] Analytics dashboard: funnel, prize distribution, live activity feed, device/tier/load-time
- [ ] Offline asset caching (3D, audio, textures) + offline form draft with auto-submit on reconnect
- [ ] Offline indicators ("Offline ka, pero naka-save ang details mo")

### Nice to have (only if ahead of schedule)
- [ ] **TV / Big-screen mode** (`/tv`): project the live Wall during Noche Buena, with new winners animating in realtime 🎉
- [ ] CSV export
- [ ] Event cloning (duplicate an event as a template)

### Post-launch (after Dec 24)
- [ ] More theme presets (Birthday, New Year, Reunion, Corporate)
- [ ] Admin theme editor with live preview
- [ ] Public **Demo Mode** for the portfolio (fake data, sandbox spins)
- [ ] Case study page + video capture

### ❌ Explicitly out of scope
- Automated GCash disbursement / payment APIs
- User accounts / passwords for inaanak
- Multi-tenant / multi-admin orgs
- Native mobile apps

---

## 11. Timeline (25 days to Noche Buena)

| Phase | Dates | Goal | Exit criteria |
|---|---|---|---|
| **0. Decide** | Nov 29 – Nov 30 | Answer open questions (§13), approve dependencies, lock scope | Decisions logged in §14 |
| **1. Foundation** | Dec 1 – Dec 4 | Scaffold, tokens + theme preset system, i18n, PWA shell, single-canvas stage, Supabase schema + RLS, CI | `pnpm build` green, migrations applied, preview deploy live, app installable |
| **2. Core loop** | Dec 5 – Dec 9 | Invites (+ expiry), form + validation, `fn_spin`, **basic 3D wheel**, basic gradient bg, Wall, core sounds, analytics tracking | A guest can spin end to end on a phone. Tests pass. |
| **3. Admin** | Dec 10 – Dec 12 | Overview KPIs, Events, Prizes, Invites, Participants/payouts, Audit log | Admin can configure and run the whole event without code |
| ✂️ **MVP CUT LINE** | **Dec 12** | **If we're late, ship this. It works.** | |
| **4. Cinema** | Dec 13 – Dec 18 | 3D scenes, advanced WebGL backgrounds, post-fx, GSAP director, entry→spin transition, Rive, full sound, particles. **Shader timebox ends Dec 18.** | 60 fps on mid-range, ≥30 fps on low |
| **5. Analytics + offline** | Dec 19 – Dec 20 | Analytics dashboard, offline caching + draft queue | Airplane-mode test passes. Charts render with real data. |
| **6. Polish + QA** | Dec 21 | Device testing, a11y, perf budget, copy | Lighthouse targets met. Tested on 3+ real budget phones. |
| **7. Soft launch** | Dec 22 | 2–3 trusted pamangkin test in production (then reset data) | No P0/P1 bugs |
| 🧊 **Code freeze** | Dec 23 | Only critical fixes | |
| 🎄 **Launch** | **Dec 24 (Noche Buena)** | Send invites | |
| Payout + wrap | Dec 25 – Dec 31 | Send GCash, mark paid, export, archive | All spins `sent` |

> ⚠️ **Timeline honesty:** with the admin suite, analytics, offline, and in-house WebGL, polish/QA shrank from 3 days to **1 day**. That's the biggest schedule risk now. If Phase 4 isn't done by Dec 18, apply the **cut list** (§2, item 25) instead of eating into QA.

---

## 12. Proposed Folder Structure

```
spin-the-wheel/
├─ GEMINI.md                      # Agent rules (always-on)
├─ docs/
│  ├─ PLAN.md                     # This file
│  └─ MOTION.md                   # Cinematic / motion bible
├─ public/
│  ├─ audio/  models/  rive/  textures/
├─ src/
│  ├─ app/
│  │  ├─ (guest)/
│  │  │  ├─ page.tsx              # Landing / teaser
│  │  │  ├─ s/[code]/page.tsx     # Invite → spin flow
│  │  │  └─ wall/page.tsx         # Wall of Blessings
│  │  ├─ tv/page.tsx              # Big-screen mode
│  │  ├─ admin/
│  │  │  ├─ login/page.tsx
│  │  │  └─ (dashboard)/…         # overview, events, prizes, invites, participants, analytics, audit
│  │  ├─ manifest.ts              # PWA manifest
│  │  ├─ sw.ts                    # Serwist service worker source
│  │  └─ api/…                    # only if a Server Action won't do
│  ├─ components/
│  │  ├─ ui/                      # shadcn primitives (Button, Input, Dialog…)
│  │  ├─ motion/                  # Reusable motion primitives (Reveal, Stagger, Magnetic…)
│  │  ├─ effects/                 # Confetti, Sparkles, Glow (DOM-level)
│  │  ├─ three/                   # Stage (single Canvas), ShaderGradient, BokehField, LightRays, ParolField, PostFx
│  │  └─ layout/
│  ├─ shaders/                    # .glsl files (gradient, bokeh, rays, dissolve)
│  ├─ themes/
│  │  └─ gabi-ng-parol/           # tokens, materials, textures, sounds, rive, shader uniforms
│  ├─ features/
│  │  ├─ spin/                    # Wheel3D, SpinDirector, useSpin
│  │  ├─ entry/                   # EntryForm, ConfirmSheet, useOfflineDraft
│  │  ├─ wall/                    # WallList, WallCard, useRealtimeWall
│  │  ├─ mascot/                  # Rive mascot + state bindings
│  │  ├─ analytics/               # track(), event schema, admin charts
│  │  └─ admin/                   # dashboard features
│  ├─ lib/
│  │  ├─ supabase/                # server/client/admin clients
│  │  ├─ validation/              # Shared Zod schemas (name, gcash, event-config, analytics)
│  │  ├─ gcash.ts                 # normalize / format / mask
│  │  ├─ audio/                   # Howler sound bank
│  │  ├─ perf/                    # quality-tier detection
│  │  ├─ offline/                 # online status, IndexedDB draft store
│  │  └─ security/                # turnstile, ratelimit, invite codes
│  ├─ styles/tokens.css           # Design tokens (theme-able)
│  └─ types/
├─ messages/                      # en.json, fil.json
├─ supabase/
│  ├─ migrations/
│  └─ seed.sql
└─ tests/
   ├─ unit/
   └─ e2e/
```

---

## 13. ❓ Open Questions (need your answers)

### Answered on 2026-11-29
- ~~Show amounts?~~ Admin setting per event (`settings.show_amounts`).
- ~~Invite-only or open?~~ **Invite-only.**
- ~~3D or 2D?~~ **Full 3D** (portfolio centerpiece).
- ~~Language?~~ **Toggle EN ⇄ FIL.**
- ~~Sound?~~ **Yes, sound effects.**
- ~~Dynamic info?~~ Admin manages events, prizes, invites + expiration, participants, payouts, analytics, dashboard. Core form fields stay fixed.
- ~~Theme?~~ **Gabi ng Parol** (Neo-Pasko rejected).
- ~~"Users" in admin?~~ Invitee/participant management. Single admin account.
- ~~Offline?~~ **Offline-tolerant PWA.** The spin needs internet.
- ~~Analytics?~~ All six: funnel, budget, distribution, live feed, device/perf, payouts.
- ~~getlayers.ai?~~ Dropped. All 3D scenes, backgrounds, and WebGL gradients are built in-house.
- ~~Tech stack & dependency audit?~~ **Locked** (Round 4): R3F instanced particles + `canvas-confetti` (dropped `tsParticles`), procedural 3D Parol mascot **Tala** in R3F (dropped Rive WASM), custom SVG + Motion admin charts (dropped Recharts), zero-dep typed i18n (dropped `next-intl`), Postgres rate limiter (dropped Upstash), `howler`, `@serwist/next` + `idb-keyval`, `@biomejs/biome`.

### Still open (event business rules — can be configured in seed/Admin UI)
1. **Budget & prizes:** What's your total budget, and what's the prize breakdown (amounts × quantity) for your initial seed data?
2. **How many inaanak?** (Affects stock math. Total stock must be ≥ invites, or there must be an unlimited consolation prize.)
3. **Should the Wall be visible to anyone with the link,** or only to invitees with a valid invite? (Recommended: invite-only during the live event, plus a public Demo Mode for your portfolio.)
4. **Filipino or Taglish** for the `fil` locale copy?
5. **Default invite expiration:** e.g. Dec 31, 11:59 PM Manila, or no expiry unless set?
6. **Big-screen TV mode (`/tv`)** for Noche Buena: keep on the nice-to-have list?

---

## 14. Decision Log

| Date | Decision | Reason |
|---|---|---|
| 2026-11-29 | Server-authoritative spin | Prevent client-side tampering |
| 2026-11-29 | Mask GCash publicly | RA 10173 + anti-scam |
| 2026-11-29 | Invite-code guests, no user accounts | Lower friction, controls abuse |
| 2026-11-29 | Invite-only access | Owner confirmed |
| 2026-11-29 | Prizes limited by stock + weights | Budget safety |
| 2026-11-29 | Guardian-aware GCash label + consent checkbox | Many invitees are minors |
| 2026-11-29 | Show-amounts is an admin setting | Avoid family comparisons |
| 2026-11-29 | **Full 3D wheel on all tiers**, effects scale by tier, no 2D wheel | Portfolio centerpiece; saves building two wheels |
| 2026-11-29 | **Event-agnostic engine** with theme presets; only the first preset ships by Dec 24 | Reuse for other events without risking the deadline |
| 2026-11-29 | Admin-configurable content, prizes, theme, toggles (JSONB + Zod) | Nothing event-specific hardcoded |
| 2026-11-29 | EN ⇄ FIL language toggle | Owner request |
| 2026-11-29 | Sound effects in scope (core in MVP, full design in Cinema phase) | Owner request |
| 2026-11-29 | Cinematic transitions from entry → spin | Owner request |
| 2026-11-29 | **Neo-Pasko rejected → "Gabi ng Parol"** theme | Owner preference: warm, filmic, premium |
| 2026-11-29 | Admin suite: overview, events, prizes, invites (+ expiration), participants, payouts, analytics, audit | Owner request |
| 2026-11-29 | "Users" = invitee/participant management; single admin | Owner choice; avoids multi-admin roles |
| 2026-11-29 | **Offline-tolerant PWA** (`@serwist/next` + `idb-keyval`); spin + admin writes need internet | Fairness and stock integrity require the server |
| 2026-11-29 | **First-party analytics** (no PII), all six widgets; KPIs in MVP, charts after cut line | Privacy (RA 10173) + schedule |
| 2026-11-29 | getlayers.ai dropped; **in-house** 3D scenes, backgrounds, WebGL gradients on **one shared canvas** | Owner request; portfolio value; mobile WebGL context limits |
| 2026-11-29 | Pre-agreed **cut list** (§2 #25) | Scope now exceeds days |
| 2026-11-29 | **Locked lean tech stack (saved ~210 KB gz):** R3F instanced particles + `canvas-confetti`, procedural 3D Parol mascot **Tala** in R3F, custom SVG + Motion admin charts, zero-dep typed i18n, Postgres rate limiter, `howler`, `@biomejs/biome` | Faster mobile load on 4G, fewer external services/editors, cohesive 3D lighting |
| 2026-11-29 | **Clean, professional event-agnostic theme & copy ("Obsidian Studio"):** removed all Christmas/Aguinaldo/Pasko labels; inline post-typing field validation with red invalid states and focus follower | Owner wants the platform ready for any event with a sleek, universal, professional look |
| 2026-11-30 | **Migration `0002_prize_outcomes_and_realtime.sql` + Dual-Mode Admin Auth:** added `reward_type`, fractional `weight`, masked `invites.code_hint`, Realtime publication on `public.spins`, admin SQL analytics views, and server-side `requireAdminSession()` (Supabase Email OTP + `admins` allowlist when configured; HMAC-signed `httpOnly` cookie fallback locally) | Supports all 4 prize outcome types (`cash`/`item`/`try_again`/`no_prize`), live wall updates, and non-bypassable server-side admin auth without breaking local dev before `.env.local` is provisioned |
| 2026-11-30 | **Migration `0003_role_grants_and_rpc_hardening.sql`:** explicit `service_role` / `authenticated` / `anon` table & analytics-view grants, and revoked `EXECUTE` on `SECURITY DEFINER` RPCs (`fn_spin`, `fn_check_rate_limit`) from `PUBLIC`, `anon`, and `authenticated` | Required by hardened Supabase default schema grants and ensures guests can never invoke `fn_spin` directly via PostgREST bypassing Turnstile and rate limiting |
| 2026-11-30 | **Event-Centric Admin Studio (Option A):** reorganized `/admin` into 3 top-level modules (`Overview`, `Events`, `System Settings`), where `Events` opens a first-class Event Directory & History leading into each event's dedicated workspace (`Wheel & Prizes` with inline Live Preview Wheel, `Invite Links`, `Payouts` + CSV export, `Event Settings`) | Aligns UI 1:1 with the multi-event Postgres schema (`event_id`), makes Event History first-class, eliminates cross-event invite ambiguity, and gives the Prize Pool + inline Live Preview Wheel clean side-by-side space |
| 2026-11-30 | **6 Built-In 3D Guest Stage Sceneries (Dioramas):** added Clash-of-Clans-style procedural 3D architectural dioramas (`studio-default`, `christmas`, `new-year`, `birthday`, `halloween`, `wishing-pond`) rendered inside the single persistent R3F `<Canvas>`, selectable per event in `Event Settings` and `Create Event Modal` via existing `events.theme_preset` column (0 DB migrations, 0 new npm deps); excluded custom scenery builder and optional nice-to-haves per owner direction | Owner wanted immersive per-event 3D surroundings (pedestal, wishing pond, gothic altar, parol plaza, skydeck, carnival stage) while keeping quality curated and scope disciplined |
| 2026-11-30 | **Upgrade `next` → `15.5.29`, `react` / `react-dom` → `19.0.9`:** cleared Vercel security block CVE-2025-66478 on `next@15.2.4`; remaining 10 audit findings are all transitive (serwist/next internals, supabase/auth-js) and not exploitable in production context; `@serwist/next` upgrade deferred | Vercel blocked production deploy on the vulnerable Next.js version; `15.5.29` is the latest security-patched `15.x` backport; React `19.0.9` is latest `19.0.x` patch compatible with all R3F/drei peer deps |
| 2026-11-30 | **Removed Cloudflare Turnstile from guest spin flow:** disconnected `TurnstileWidget` and `verifyTurnstileToken` from `submitAndSpinAction` per owner decision; guest writes remain protected by high-entropy one-time invite codes, Postgres rate limiting (`checkServerRateLimit`), Zod validation, and DB unique constraints | Eliminates third-party widget/hostname friction for family guests on mobile while preserving server-authoritative anti-abuse protections |
| 2026-12-01 | **Dual-Layer Realtime (`0004_realtime_admin_tables.sql` + Broadcast `stw-public-live-sync`):** added all admin tables to `supabase_realtime` publication and added a zero-PII Realtime Broadcast channel for instant guest & admin sync without weakening RLS | Anonymous guests are blocked from reading base tables by RLS (`42501`); Broadcast pings trigger safe Server Action refetches while authenticated admins also receive `postgres_changes` across all 7 tables |
| 2026-12-01 | **Migration `0005_fn_spin_budget_cap.sql` + Data Integrity Hardening:** enforced `events.budget_cap_php` atomically inside `fn_spin()` with `events FOR UPDATE` lock; restored finite prize stock on `void` payouts; pre-validated invite & cleaned up orphaned participants on spin failure; updated `participant_private` before `participants` on admin GCash edits; passed `prizeId` into 3D wheel replay | Prevents overspending event budget cap under concurrent spins, avoids burning finite stock or GCash numbers on voided/failed spins, and ensures accurate wheel landing replay even if prizes are later reordered |
| 2026-12-02 | **Migration `0006_multi_use_invites.sql` + Multi-Event Isolation:** added optional Multi-Use / Group Invite Links (`max_uses` = 1, N, or unlimited; `use_count` tracked atomically in `fn_spin`) while keeping strict 1 spin per GCash number per event; scoped Public Wall and Overview Live Activity per event; added sequence-guarded event switching (eliminating stale workspace flash); added Delete Event (non-live only) and EN/FIL 3D wheel labels | Enables sharing one group link in family chats without sacrificing per-GCash uniqueness or budget safety, and keeps multi-event analytics/walls cleanly separated |

---

## 15. Risks Register

| Risk | Likelihood | Impact | Mitigation |
|---|:-:|:-:|---|
| Miss Dec 24 deadline | Med | High | MVP cut line on Dec 12. Cinema is additive. |
| Low-end phones stutter | High | Med | Quality tiers, single canvas, reduced-res shaders, perf budget in CI |
| Wrong GCash entered | Med | High | Confirm screen, admin verification before sending |
| Invite link leaked | Med | Med | One-time codes, expiration, revoke, GCash uniqueness, Turnstile |
| Supabase free-tier project pauses after inactivity | Med | High | Keep active (cron ping) / check status before launch day |
| Audio blocked on iOS | High | Low | Unlock audio on first tap ("Tap to begin" intro gate) |
| Family drama over amounts | Med | Med 😅 | Tier-names-only toggle |
| Stale service worker serves old app after a hotfix | Med | High | Versioned precache, `skipWaiting` + "Update available" toast, never cache Server Actions |
| Queued GCash draft left on a shared phone | Low | Med | Delete on submit, 24h TTL, "Clear my details" button |
| Custom shader work overruns | High | Med | Hard timebox Dec 18, cut list |
| Analytics leaks PII | Low | High | Allowlisted event schema, no free-text props, RLS admin-only |
