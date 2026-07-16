# IronPath Design System

Extracted from the IronPath asset pack. **Do not invent a different visual style.** Reference images are the primary visual source; tokens are the implementation source.

Asset pack root: external handoff (copy brand assets into the repo at implementation time).

---

## 1. Colour tokens

| Token | Value | Use |
|-------|-------|-----|
| bg | `#02060C` | Page background |
| bgElevated | `#07101A` | Elevated regions |
| surface | `#09131F` | Cards |
| surface2 | `#0D1927` | Nested surfaces |
| surface3 | `#112033` | Hover/emphasis surface |
| border | `#1B2B3D` | Default border |
| borderStrong | `#25415F` | Strong border / focus adjacent |
| text | `#F7FAFF` | Primary text |
| textMuted | `#91A0B3` | Secondary |
| textDim | `#637286` | Tertiary |
| blue | `#1687FF` | Primary accent |
| blueStrong | `#0875F5` | Pressed/primary gradient end |
| blueSoft | `#43A4FF` | Focus ring / soft accent |
| blueGlow | `rgba(22,135,255,.30)` | Selected glow only |
| cyan | `#24D0F3` | Secondary series / highlights |
| green | `#35D07F` | Success / improving |
| amber | `#FFB43A` | Warning / offline |
| red | `#FF5D5D` | Destructive / decline |
| white | `#FFFFFF` | Pure white accents |

Primary button fill gradient: `#2494ff` → `#0875f5` with blue glow.

---

## 2. Typography

| Token | Value |
|-------|-------|
| fontFamily | `Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif` |
| display | `clamp(2rem, 4vw, 3.5rem)` |
| h1 | 32px |
| h2 | 24px |
| h3 | 18px |
| body | 15px |
| small | 13px |
| micro | 11px |

Brand wordmark: prefer SVG wordmark over styled text when in nav/lock screens.  
**Note:** Inter is specified by the asset pack — follow it for v1.

---

## 3. Spacing

4 / 8 / 12 / 16 / 20 / 24 / 32 / 40 / 48 px scale (`space.1`–`space.12`).

Gutters: mobile 16px; desktop 24px. Max width 1440px.

---

## 4. Radius

| Token | Value | Use |
|-------|-------|-----|
| xs | 6px | chips |
| sm | 10px | controls |
| md | 14px | cards (`--radius-card`) |
| lg | 18px | large panels |
| xl | 24px | hero panels |
| pill | 999px | rare; avoid overuse |

---

## 5. Shadows

- card: `0 10px 30px rgba(0,0,0,.28)`
- blue: `0 0 28px rgba(22,135,255,.22)` — selected/current only
- modal: `0 24px 80px rgba(0,0,0,.62)`

Avoid glassmorphism blur.

---

## 6. Borders

1px `border` on cards. `borderStrong` for active inputs. No heavy multi-layer outlines.

---

## 7. Cards

- Background: surface (subtle vertical gradient allowed per tokens CSS)
- 1px border, 14px radius, card shadow
- One consistent `Card` component
- Blue glow reserved for current exercise / selected nav
- **Not** for every dashboard widget’s identity — hierarchy via typography and spacing

---

## 8. Buttons

| Variant | Style |
|---------|-------|
| Primary | Blue filled gradient + glow; white text |
| Secondary | surface + border |
| Destructive | dark red outline / text |
| Ghost | text only |

Min touch target **44px**. Never rely on colour alone (pair with icon/text).

---

## 9. Inputs

- Dark surface2 fill, border, radius control (10px)
- Focus: 2px `blueSoft` ring
- Set logging: steppers (− value +) acceptable on mobile
- Placeholder micro/small muted text

---

## 10. Tabs

- Desktop nav: icon + label; active = blue underline
- Progress metric tabs: compact segmented control
- Mobile bottom tabs: active icon/label blue

---

## 11. Charts

- Primary series: blue
- Related: cyan, green, amber, muted slate
- No incompatible units on one axis
- Tooltip: full date, value, delta
- Min height mobile 260px
- Grid lines dim; no garish gradients under area fills (soft blue fill OK)

---

## 12. Status colours

| Status | Colour |
|--------|--------|
| Improving | green |
| Maintaining | textMuted / cyan soft |
| Needs attention | amber or red per severity |
| Insufficient data | textDim |
| Synced | green muted |
| Saved offline | amber |
| PR | blue + optional trophy SVG |

---

## 13. Navigation

**Desktop:** fixed top 72px; logo left; sections centre; status right.  
**Mobile:** bottom tabs 68px — Dashboard, Workouts, Progress, Scans, More.

During active workout, rest timer sticky takes precedence over tabs.

---

## 14. Collapsible cards (active workout)

- Header: index, name, equipment, swap, skip, chevron
- Expanded: targets, rest, previous performance, set table
- Collapsed completed: check + summary (sets × top load)
- Collapsed upcoming: name + set count
- Motion: 220ms ease `cubic-bezier(.2,.8,.2,1)`; respect reduced motion

---

## 15. Rest timer

- Sticky footer mobile + desktop
- Remaining time, current set context, next target
- Actions: +30s, End rest / Start set
- Persist `rest_ends_at`; recompute remaining on visibility restore
- Circular progress optional (mobile refs)

---

## 16. Empty states

One short sentence + one primary action. No illustration spam. Optional muted decor asset at low opacity.

---

## 17. Toasts

Brief, bottom or top-right; success/error/info. Do not stack endlessly.

---

## 18. Skeleton loaders

Match card geometry; pulse using surface2→surface3; no layout shift.

---

## 19. Motion

| Token | ms |
|-------|----|
| fast | 140 |
| normal | 220 |
| slow | 360 |

Use for expand/collapse, timer, page ambience only — not constant neon flicker.

---

## 20. Visual asset map

| Asset | Intended use |
|-------|----------------|
| `ironpath-mark.svg` / `ironpath-wordmark.svg` | Nav, PIN, PWA |
| `app-icon.svg` | Favicon / PWA |
| `athlete-back-dashboard.png` | Next-workout hero decoration |
| `athlete-back-summary.png` | Workout complete hero |
| `incline-dumbbell-press.png` | Exercise / recommendation accent |
| `body-scan-front.png` / `body-scan-back.png` | Scan cards |
| `muscle-map-front-back.png` | Program volume/balance panel |
| `radial-glow-blue.png` / `neon-horizon.png` / `grid-floor.svg` | Page ambience (CSS preferred) |
| `confetti-blue-gold.png` | Workout complete accent |
| `noise-overlay.png` | Very low-opacity texture only |
| `diagonal-blue-streaks.png` | Optional hero accent |
| `photo-alignment-overlay.svg` | Progress photo guide |
| `trophy-glow.svg` | PR celebration |

**Rules:** decorative only; `object-fit: contain`; subtle bottom fade; do not upscale beyond source; do not replace functional UI with images; do not use AI imagery beyond the supplied pack.

---

## 21. Responsive layout

| Breakpoint | Grid |
|------------|------|
| ≥1100px | 12-col, max 1440; dashboard ~4/5/3 |
| 720–1099 | 8-col; stack right insights below |
| &lt;720 | 1-col; sticky tabs/timer |

Switch layouts; do not shrink tables to illegible sizes.

---

## 22. Iconography

lucide-react per `design/icon-map.md` in asset pack. Sizes 18 / 20 / 24; stroke ~1.75–2.

---

## 23. Implementation notes

- Port `design-tokens.css` and/or `tailwind-theme-snippet.js` into the app.
- Prefer real components (buttons, inputs, cards) over screenshots.
- Functional numbers come from program JSON and live data, not mockup placeholders.
