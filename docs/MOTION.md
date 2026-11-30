# 🎬 Motion and Cinematic Bible: "Gabi ng Parol"

> This is the creative direction for every animation in the app. If a motion doesn't serve the story, cut it.
>
> **Reusability note:** "Gabi ng Parol" (`gabi-ng-parol`) is the **first theme preset**. Choreography (scenes, beats, timings) is theme-agnostic. Only colors, materials, textures, shader uniforms, mascot, and sounds come from the active preset in `src/themes/<preset>/`.

---

## 1. Creative Concept

**"Gabi ng Parol"** is a **warm, filmic Filipino Christmas night** (inspired by San Fernando's Giant Lantern Festival and Noche Buena at Lola's house), shot with the depth and lighting of an animated feature film.
- **Giant glowing parols** with translucent **capiz-shell** panels, intricate floral star patterns, and warm tungsten inner glow
- **Night sky** in deep midnight blue-umber with a **live WebGL gradient shader** (amber horizon warmth rising into velvet night) and drifting **golden bokeh & light embers** (*kutitap*)
- **Materials:** brushed brass/gold, lacquered narra wood, frosted capiz shell (subsurface-scattering look via custom shader), deep crimson velvet
- **Mascot (Procedural 3D inside R3F):** "Tala", a warm little 3D capiz parol star who floats in the same 3D lighting/bloom as the wheel and reacts to idle, typing, spinning, near-miss, and win via GSAP/spring state machines (0 KB extra runtime, no external `.riv` needed)

### Palette (design tokens)
| Token | Value | Use |
|---|---|---|
| `--color-night` | `#0F0A1C` | Deep midnight base |
| `--color-ember-1` | `#3A101D` | Warm burgundy shadow gradient |
| `--color-ember-2` | `#8C1D2E` | Deep Pasko crimson |
| `--color-parol-gold` | `#F5B841` | Primary accent, brass rim, win states |
| `--color-lantern-amber` | `#FF8A3D` | Warm inner lantern glow |
| `--color-pasko-red` | `#D92B3A` | CTA, celebration energy |
| `--color-pine-green` | `#2E9E6B` | Success, confirm |
| `--color-capiz` | `#FAF3E3` | Warm pearlescent text & card surfaces |

> Final palette must pass **WCAG AA** contrast for all text.

### Type
- Display: a warm, high-contrast editorial/cinematic face (e.g. *Fraunces* or *Playfair Display* paired with *Plus Jakarta Sans*) for titles and prize reveals
- Body: *Plus Jakarta Sans* / *Inter* for forms and data
- Load via `next/font` with only the needed weights and subsets.

### Single-Canvas 3D & WebGL Background Architecture
To prevent mobile Safari WebGL context crashes and keep transitions seamless, the guest app uses **one persistent `<Canvas>`** behind the DOM layer:
- **Layer 0 (Shader Backdrop):** Full-screen quad running a lightweight custom GLSL gradient + film-grain + slow-drifting aurora/amber warmth shader (`uSceneProgress`, `uThemePalette`, `uTime`). Renders at 0.5× DPR on Medium/Low tiers.
- **Layer 1 (3D Environment):** Instanced distant parols and soft bokeh particles (`BokehField`), plus subtle volumetric light rays (`LightRays`, High tier only).
- **Layer 2 (Hero Stage):** The 3D capiz-and-brass Prize Wheel, lit by warm key/rim lights. During Scenes 1–3 the wheel rests softly out of focus in the background; in Scene 3.5 the camera dollies in and racks focus onto the wheel.

---

## 2. Motion Principles

1. **Physics over tweens.** Things have mass. The wheel winds up, overshoots, settles.
2. **Anticipation → Action → Follow-through** on every hero moment.
3. **One hero at a time.** Only one thing demands attention per beat.
4. **Silence before the drop.** Slow down right before the reveal (tension).
5. **Sound and motion are one system.** Every major beat has an audio cue, and ticks are frame-synced.
6. **Respect the user.** `prefers-reduced-motion` gets a calm, beautiful alternate path rather than a broken one.
7. **GPU only.** Animate `transform`, `opacity`, `filter` (sparingly), shader uniforms. Never animate layout properties.

### Easing library (shared tokens in `src/lib/motion/easings.ts`)
| Name | Curve | Use |
|---|---|---|
| `ease.out.cinematic` | `cubic-bezier(0.16, 1, 0.3, 1)` | Entrances |
| `ease.in.cinematic` | `cubic-bezier(0.7, 0, 0.84, 0)` | Exits |
| `ease.spring.soft` | spring(stiffness 120, damping 18) | UI cards, buttons |
| `ease.spring.snappy` | spring(stiffness 400, damping 30) | Micro-interactions |
| `ease.wheel.decel` | GSAP CustomEase (long quartic tail + micro overshoot) | Wheel spin-down |

### Duration tokens
| Token | ms | Use |
|---|---|---|
| `dur.micro` | 120 | Hover, press |
| `dur.short` | 240 | Toggles, small reveals |
| `dur.medium` | 480 | Cards, page transitions |
| `dur.long` | 900 | Scene transitions |
| `dur.spin` | 6000–8000 | Full wheel spin (randomized per spin) |

---

## 3. Scene Breakdown (Storyboard)

### Scene 0: Loader (0–2s)
- A single parol outline draws itself (SVG stroke-dashoffset). Its capiz panels light up **one per 10% loaded**.
- On 100%: the parol pulses, then a **"Tap to begin"** gate appears. *(This tap also unlocks audio on iOS/Android.)*

### Scene 1: Intro (skippable, ~6s)
- Camera dollies through layered 3D depth on the shared canvas: warm WebGL night-sky gradient → floating glowing parols with soft bokeh → silhouette of a festive street/veranda strung with warm lights.
- Title **"Maligayang Pasko, {nickname}!"** reveals with GSAP SplitText (char stagger, blur-to-sharp, slight y-rise, warm gold sheen).
- Tala the parol mascot floats in and waves.
- A **"Skip ⏭"** button is always visible after 1s.

### Scene 2: Entry Form
- A frosted-capiz glass card (backdrop-blur, warm brass border shimmer) springs in over the softly defocused 3D night scene.
- Fields focus with a warm gold glow ring. Valid input gives a green check micro-pop. Invalid input gives a gentle **shake (6px, 3 cycles)** plus a helper message. No red flash spam.
- GCash auto-formats as you type (`0917 123 4567`).
- Tala "watches" the focused field (Rive look-at input).
- If the device goes **offline** while filling the form, a calm amber pill appears (*"Offline — your entry is saved on this device and will send when signal returns"*).

### Scene 3: Confirm
- Bottom sheet slides up: **"Tama ba ang details mo?"** with a big masked/full number view.
- Confirm button holds a subtle "breathing" warm-gold glow.

### Scene 3.5: Entry → Spin Transition (signature moment, ~1.8s)
The bridge from "filling a form" to "being on stage". Built with GSAP (director) + R3F (stage) on the single shared canvas. Motion only handles the DOM card exit.

| Beat | Time | Visual | Audio |
|---|---|---|---|
| **Lock-in** | 0–0.3s | Confirm button compresses, card glows warm gold, the name types itself onto a golden keepsake tag | Soft chime |
| **Dissolve** | 0.3–0.9s | Card dissolves into glowing golden embers (instanced points sampled from the card's rect), WebGL background gradient shifts warmer | Granular capiz shimmer |
| **Converge** | 0.9–1.4s | Embers swirl into the 3D scene, **igniting the parol spokes and brass rim of the wheel** | Rising warm whoosh |
| **Arrival** | 1.4–1.8s | Camera dollies from wide to hero framing and racks focus onto the wheel, rim bulbs light in sequence, invitee's name appears on the brass pointer plate | Warm bass "thoom" + gentle hum |

- **Pre-warm:** the 3D chunk, GLB, textures, and sounds load **while the user types**, so the transition never waits on the network.
- **Low tier:** particles reduced ~80%, same timing.
- **Reduced motion:** a simple crossfade (`dur.medium`) from card to static wheel.
- Must also play **in reverse** if the user taps "Edit" on the confirm step before the spin starts.

### Scene 4: THE SPIN (hero moment)

| Beat | Time | Visual | Audio |
|---|---|---|---|
| **Wind-up** | 0–0.6s | Wheel rotates **backward ~15°** (anticipation), camera pushes in slightly | Low whoosh build |
| **Launch** | 0.6–1.4s | Explosive acceleration, motion blur (shader), bloom ramps up, lights chase around the rim | Whoosh + ticks begin |
| **Cruise** | 1.4–3.5s | Max speed, rim LEDs streak, particles swirl outward | Fast ticks, music swell |
| **Decel** | 3.5–6.5s | Long `ease.wheel.decel` tail, camera slowly orbits to a dramatic low angle | Ticks slow and get louder per tick |
| **Near-miss** | last ~1s | Pointer flapper catches on a peg, wobbles, *almost* stops on a neighbor segment, then slips over | Ticks with gaps, heartbeat bass |
| **Land** | +0.3s | Micro overshoot and settle, **time slows (0.3×)**, everything except the winning segment dims | Silence (200ms) |
| **Reveal** | +0.5s | Winning capiz segment lights up from within, then a **camera punch-in**, warm golden shockwave ring, confetti + ember burst, Tala celebrates | Stinger + choir "Ahh" + coin sounds |

**Deterministic landing math** (the server gives `segmentIndex` and `landingJitter ∈ [-0.35, 0.35]`):

```
segmentAngle  = 360 / segmentCount
targetCenter  = segmentIndex * segmentAngle + segmentAngle / 2
jitter        = landingJitter * segmentAngle          // stays inside the segment
fullTurns     = 6 + random(0..2)                       // visual only
finalRotation = fullTurns * 360 + (360 - targetCenter) + jitter
```

- The near-miss is **choreographed**, not random: the decel curve is shaped so the pointer passes the previous segment's boundary slowly.
- **Ticks** fire when `floor(rotation / segmentAngle)` changes, computed in the same `requestAnimationFrame` / `useFrame` as rendering. Never use `setInterval`.

### Scene 5: Prize Card
- Card flips in 3D (rotateY) and reveals the prize tier art + amount (or tier name only, per event setting).
- Number counts up (₱0 → ₱500) with an easing tail.
- Actions: **Save image**, **Share**, **See the Wall →**

### Scene 6: Wall of Blessings
- Masonry/list of winners with staggered entrance.
- **Realtime:** a new winner slides in from the top with a gold shimmer sweep and a soft chime.
- TV mode (`/tv`): large type, auto-scrolling, ambient parol background, and a full-screen celebration overlay when a new spin lands.

---

## 4. Reusable Motion Primitives (`src/components/motion/`)

| Component / Hook | Purpose | Notes |
|---|---|---|
| `<Reveal>` | Fade/slide/blur in on mount or in-view | `direction`, `delay`, `distance` props |
| `<Stagger>` | Staggers children | Wraps Motion `variants` |
| `<SplitTextReveal>` | Char/word reveals | GSAP SplitText; reverts on unmount |
| `<MagneticButton>` | Cursor-attracted CTA (desktop only) | Disabled on touch |
| `<GlowCard>` | Glass + holographic border shimmer | CSS-only shimmer |
| `<ParallaxLayer>` | Depth layers driven by pointer/gyro | Gyro only after permission |
| `<CountUp>` | Animated numbers | Uses `Intl.NumberFormat('en-PH', {style:'currency', currency:'PHP'})` |
| `<SceneTransition>` | Route/scene crossfades | `AnimatePresence` mode="wait" |
| `useReducedMotion()` | Single source for the reduced-motion flag | Every primitive must honor it |
| `useQualityTier()` | High / Medium / Low / Reduced | Drives effects density |
| `useSound()` | Play named sounds from the sound bank | Respects mute toggle |
| `useHaptic()` | `navigator.vibrate` patterns | No-op where unsupported |

---

## 5. Sound Design

| Cue | Description | Format |
|---|---|---|
| `ui.tap` | Soft glassy click | Opus/AAC, < 10 KB |
| `ui.error` | Gentle low "bonk" | |
| `spin.windup` | Rising whoosh | |
| `spin.tick` | Wooden/metal peg tick (3 variants, randomized pitch ±5%) | |
| `spin.heartbeat` | Bass pulse for the near-miss | |
| `reveal.stinger` | Orchestral hit + chime | |
| `reveal.coins` | Coin shower | |
| `bgm.loop` | Ambient Christmas pad loop (low volume, ducked during the spin) | ≤ 400 KB |

- Use **royalty-free / CC0** audio only. **No copyrighted Christmas songs** (yes, Jose Mari Chan too 😄).
- Global **mute toggle**, persisted in `localStorage`.

---

## 6. Asset Pipeline

| Asset | Tool | Output rule |
|---|---|---|
| 3D wheel model | Blender | GLB with **meshopt/Draco** compression, ≤ 300 KB |
| Textures | — | **KTX2/Basis**, power-of-two, ≤ 1024px on mobile |
| Mascot | Rive editor (or procedural 3D fallback) | `.riv` with state machine `Tala` (inputs: `isSpinning`, `nearMiss`, `win`, `lookX`) |
| Icons / parol | Figma / SVG | Optimized with SVGO |
| Audio | Audacity | Opus (primary) + AAC (Safari fallback) |
| OG / share images | `@vercel/og` | 1200×630 |

---

## 7. Do / Don't

✅ **Do**
- Pre-load spin assets *while the user fills the form*
- Pause all render loops when the tab is hidden (`visibilitychange`)
- Test on a real budget Android phone every phase
- Keep the spin result on screen until the user acts

❌ **Don't**
- Autoplay sound before a user gesture
- Animate `width/height/top/left`
- Let decorative particles block taps (`pointer-events: none`)
- Make the user wait more than ~10s total from tap → reveal
- Use flashing effects > 3 per second (photosensitivity)
