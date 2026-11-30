# GEMINI.md: Agent Rules for "Spin the Wheel: Pasko Edition"

These rules are **always on** for this repository. Read `docs/PLAN.md` (scope, architecture, data model) and `docs/MOTION.md` (creative/motion direction) before any non-trivial task.

---

## 1. Project Context

- A **reusable, event-agnostic, cinematic 3D prize-wheel engine**. The first event is **Pasko 2026** for the owner's **inaanak** (godchildren) in the Philippines, using the **"Gabi ng Parol"** (`gabi-ng-parol`) theme preset (warm, filmic Filipino Christmas night — **not** neon/cyberpunk).
- It's also a **portfolio piece**, so code quality, custom 3D scenes, and in-house WebGL shaders matter. No external template kits.
- **Roles:** `Admin` (owner, single admin login) and `Guest/Invitee` (no account; **invite-only**, one-time **invite code** with optional expiration).
- Guests enter **name + GCash number**, spin **once**, and see a public **Wall of Blessings**.
- **Everything event-specific is admin-configurable** (events, content per language, prizes, invites + expiration, participants, payouts, analytics, theme preset, toggles). Core form fields (name + GCash) and their validation stay fixed in code.
- **Full 3D wheel + custom WebGL gradient backgrounds on a single persistent `<Canvas>`.** Only effects and resolution scale by quality tier. There is no 2D wheel.
- **Offline-tolerant PWA:** app shell, 3D assets, and sounds are cached; the entry form saves a draft offline and auto-submits when back online. **The spin itself and all admin writes require an internet connection.**
- **Language toggle:** English ⇄ Filipino.
- **Hard deadline: Dec 24, 2026.** Scope discipline beats polish. The MVP cut line is Dec 12. Only the `gabi-ng-parol` preset ships by Dec 24. Follow the pre-agreed cut list in `docs/PLAN.md` §2 #25 if behind schedule.

## 2. How You Should Behave

1. **Challenge the plan.** If a request adds risk, scope, cost, or a privacy/security issue, say so plainly, propose a better alternative, and *then* do what the owner decides.
2. **Ask before** adding a dependency, changing the DB schema, changing the stack, or touching anything in §4 (Security). State the bundle-size and maintenance cost of any new dependency.
3. **Log decisions** in `docs/PLAN.md` → *Decision Log* whenever a meaningful choice is made.
4. **Keep the timeline honest.** If a task threatens the schedule in `docs/PLAN.md` §11, flag it.
5. Prefer **small, reviewable changes**. Don't refactor unrelated code.
6. When finished, summarize **what changed, how it was verified, and what's left**.

## 3. Tech Stack (do not deviate without approval)

- **Next.js (App Router) + React + TypeScript (strict)**, package manager **pnpm** (pin exact versions).
- **Tailwind CSS v4** + CSS variable design tokens (`src/styles/tokens.css`), **shadcn/ui** primitives.
- **Motion** handles DOM UI/layout animation and admin SVG charts. **GSAP** (`@gsap/react`) handles cinematic timelines. **React Three Fiber + drei + postprocessing + Custom GLSL** handles the single persistent 3D stage (WebGL gradient backdrop, 3D environment & instanced bokeh/ember particles, procedural 3D Parol mascot **Tala**, and the 3D prize wheel). **canvas-confetti** handles the 2D win burst. **Howler.js** handles audio.
- **React Hook Form + Zod** (schemas shared client ↔ server).
- **In-house zero-dependency typed i18n** (`messages/en.json`, `messages/fil.json` + cookie/state toggle).
- **Serwist (`@serwist/next`) + `idb-keyval`** for offline-tolerant PWA caching and IndexedDB form drafts.
- **Supabase** (Postgres, Auth for Admin only, RLS, Realtime, Postgres-backed rate limiting).
- **Cloudflare Turnstile** + Postgres rate limiting on every guest write.
- **Biome (`@biomejs/biome`)** for linting & formatting, **Vitest** (unit), **Playwright** (E2E, mobile viewports).
- Hosting: **Vercel** + **Supabase**.

### Animation library boundaries (strict)
| Library | Owns | Never use it for |
|---|---|---|
| Motion | UI chrome, route/scene transitions, presence, micro-interactions, admin SVG charts | The wheel spin or 3D canvas objects |
| GSAP | Spin director, camera keyframes, reveal sequence, SplitText, mascot state timeline | Simple DOM hover/press states |
| R3F + Custom GLSL | The single persistent 3D stage (WebGL gradient backdrop, 3D environment scenes, instanced bokeh/embers, procedural 3D parol mascot **Tala**, 3D wheel, lights, camera, post-fx) | DOM UI, multiple separate `<Canvas>` instances |

## 4. Security and Privacy Rules (non-negotiable)

1. **The server decides the prize.** The client never chooses, computes, or influences the outcome. The spin happens in the Postgres function `fn_spin()` inside a single transaction with row locks, called from a Server Action. The client only **animates to** the returned `segmentIndex`.
2. **Spins are idempotent.** Repeating a spin request for the same invite returns the original result.
3. **One spin per invite AND per GCash number per event**, enforced by **DB unique constraints**, not just app code.
4. **GCash numbers are PII (RA 10173, Data Privacy Act).**
   - Store full numbers only in `participant_private` (admin-only via RLS).
   - Guests only ever see the **masked** form `0917 ••• ••67` via the `public_wall` view.
   - Never log full GCash numbers (server logs, Sentry, analytics, console).
5. **RLS enabled on every table.** Guests get **no** direct table access. All guest reads go through `public_wall`, and all guest writes go through Server Actions.
6. **Never expose `SUPABASE_SERVICE_ROLE_KEY`** or any secret to the client. Only `NEXT_PUBLIC_*` vars may reach the browser, and they must be non-sensitive.
7. **Invite codes:** high-entropy (≥ 40 bits, unambiguous alphabet without `0/O/1/I/L`), stored **hashed**, rate-limited on redemption. Enforce `invites.expires_at` (falling back to `events.ends_at`) inside `fn_spin()` as well as on page load.
8. **Validate on the server** with the same Zod schema as the client. Never trust client validation alone.
9. **Every admin mutation** (edit participant, void spin, change prize, mark paid, extend/revoke invite) writes to `audit_log`.
10. **Admin access** requires an authenticated Supabase user **and** presence in the `admins` allowlist, checked server-side on every admin action.
11. No `dangerouslySetInnerHTML` with user input. Escape everything.
12. **First-party analytics only (`analytics_events`):** validate through a strict allowlisted Zod schema. **Never store PII** (names, GCash numbers, raw IPs, or raw user-agent strings) in analytics. Readable only by Admin via RLS.
13. **Offline & Service Worker safety:**
    - Never run a spin offline.
    - Never cache `/admin/**`, Server Action responses, invite redemption responses, or spin responses in the service worker.
    - Offline form drafts in IndexedDB must be **deleted immediately upon successful submission** and must enforce a **24-hour TTL** plus a user-visible "Clear my details" action.

## 5. Validation Rules (source of truth: `src/lib/validation/`)

- **Name:** NFC-normalize, trim, collapse spaces, 2–50 chars, letters incl. **Ñ/ñ** and accents, plus space `-` `'` `.`. Regex `^[\p{L}][\p{L} .'\-]{1,49}$`u. No digits, emoji, or HTML. Reject repeated punctuation.
- **GCash:** accept `09XXXXXXXXX`, `+639XXXXXXXXX`, `639XXXXXXXXX`, with spaces/dashes. **Normalize to `09XXXXXXXXX`** and validate `^09\d{9}$`. Don't hardcode network prefixes.
- Input UX: `inputMode="numeric"`, `autoComplete="tel"`, live formatting `0917 123 4567`, strip non-digits on paste.
- **Consent checkbox is required.** Store `consent_at`.
- Show a **confirm step** before the spin is allowed.
- Utility functions for GCash (`normalize`, `format`, `mask`, `isValid`) live in `src/lib/gcash.ts` and **must have unit tests**.

## 6. Code Style

- TypeScript `strict: true`. **No `any`** (use `unknown` and narrow). No non-null `!` unless justified with a comment.
- **Named exports** for components and utils. Default exports only where Next.js requires them (`page.tsx`, `layout.tsx`, etc.).
- Files: `kebab-case.ts(x)`. Components: `PascalCase`. Hooks: `useCamelCase`. Constants: `SCREAMING_SNAKE_CASE`.
- **Server Components by default.** Add `"use client"` only where interactivity/animation needs it, and push it as deep in the tree as possible.
- Data mutations go through **Server Actions** in `features/*/actions.ts`, which return typed results `{ ok: true, data } | { ok: false, error }`. Don't throw raw errors to the client.
- Absolute imports via `@/`.
- Keep components **< ~200 lines**. Extract hooks and subcomponents.
- No magic numbers in animation code. Use the tokens in `src/lib/motion/` (easings, durations).
- Money is **integer pesos** (`amount_php: int`). Format with `Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' })`.
- Dates are stored in UTC and displayed in **Asia/Manila**.

## 7. Reusable Component Rules

- Generic primitives live in `src/components/{ui,motion,effects}`, and feature-specific code lives in `src/features/<feature>`.
- Components are **theme-agnostic**. Colors come from tokens, never hard-coded hex in components.
- Use `cva` (class-variance-authority) for variants. Props are typed and documented with a short JSDoc.
- Every animated component **must honor** `useReducedMotion()` and `useQualityTier()`.
- Event-specific copy, colors, and prizes come from **event config** (DB `events.content`, `events.settings`, `events.theme_preset` + `theme_overrides`), so the app can be reused for any event without code changes.
- Theme presets live in `src/themes/<preset>/` (tokens, 3D materials, textures, sounds, Rive file) behind one typed `ThemePreset` interface. Components never import a specific preset directly.
- All JSONB config is parsed with Zod (`src/lib/validation/event-config.ts`) on save **and** on read, with safe defaults.

### i18n
- UI strings live in message files (`messages/en.json`, `messages/fil.json`). **No hardcoded user-facing strings** in components.
- Admin-editable event content is stored per locale, with fallback to `en`.
- Validation error messages are localized too.

## 8. Animation and Performance Rules

- Animate only `transform`, `opacity`, and shader uniforms. **Never** animate layout properties.
- GSAP: always use `useGSAP()` / `gsap.context()` with cleanup. Register plugins once in `src/lib/motion/gsap.ts`.
- R3F: lazy-load the 3D stage with `next/dynamic({ ssr: false })`. Use **one persistent `<Canvas>`** on guest routes (backgrounds, 3D environment scenes, and the wheel share the same WebGL context). Use `<PerformanceMonitor>` to adjust the quality tier and lower background shader DPR on Medium/Low tiers. Dispose geometries/textures. Use `frameloop="demand"` when idle.
- Pause render loops and audio when `document.hidden`.
- Sync spin ticks/sounds inside the render loop (`useFrame` / rAF), **never `setInterval`**.
- **Budgets:** initial route JS ≤ 180 KB gz, 3D chunk ≤ 350 KB gz, assets to first spin ≤ 4 MB, LCP ≤ 2.5s on 4G mid-range Android, Lighthouse mobile Perf ≥ 85 and A11y ≥ 95.
- Assets: GLB with meshopt/Draco, textures in KTX2, audio in Opus + AAC fallback, images via `next/image`.
- Audio only starts after a user gesture. Provide a persistent mute toggle.
- No flashing > 3 times per second.

## 9. Accessibility

- All interactive elements are keyboard reachable with visible focus rings.
- Form errors are linked via `aria-describedby` and announced (`aria-live="polite"`).
- The spin result is announced to screen readers (`aria-live="assertive"` on reveal).
- Text contrast is WCAG AA minimum on all themes.
- Full `prefers-reduced-motion` alternate path (see `docs/MOTION.md`).

## 10. Testing and Verification (definition of done)

A task is **done** only when:
1. `pnpm typecheck`, `pnpm lint`, and `pnpm test` pass.
2. New logic has unit tests (validation, gcash utils, prize selection math, landing-angle math).
3. Changes to the guest flow are covered by a Playwright E2E test on a **mobile viewport** (e.g. Pixel 5 / iPhone 12).
4. DB changes ship as a **new migration** in `supabase/migrations/`. Never edit applied migrations. RLS policies come with tests or a documented manual check.
5. No secrets, full GCash numbers, or `console.log` left in committed code.

**Critical tests that must always exist:**
- Can't spin twice (same invite, same GCash, refresh mid-spin, parallel requests)
- Prize never exceeds stock under concurrent spins
- Guest cannot read `participant_private` or any base table
- Wheel lands on the server-provided segment for every `segmentIndex`

## 11. Git and Workflow

- **Conventional Commits:** `feat:`, `fix:`, `chore:`, `refactor:`, `test:`, `docs:`, `perf:`, `style:`.
- Branches: `feat/<short-name>`, `fix/<short-name>`.
- Never commit `.env*` (except `.env.example` with placeholder values).
- After **Dec 23 code freeze**, only `fix:` commits for P0/P1 issues.

## 12. Copy and Tone

- Warm, playful, family-friendly tone. Default copy is in the message files for both locales (e.g. FIL: "Tama ba ang details mo?", "Maligayang Pasko!"). Event-specific greetings come from admin config.
- Error messages are kind and specific: *"11 digits dapat ang GCash number, starting with 09."*, not *"Invalid input."*
- Never shame or compare prizes in copy.

## 13. Out of Scope (push back if requested before launch)

Automated GCash payouts/APIs, guest user accounts/passwords, multi-tenant orgs, native apps, and copyrighted music.
