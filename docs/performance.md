# Performance — Idle Budget & Regression Guards

**Core rule:** when the user is idle on the **Calendar view**, the app must do almost nothing. Because `MCStoreProvider`, `MissionSchedulerBridge`, `RemoteControlBridge`, `MissionOverlay`, and `MoodWindNotification` stay mounted on both views (`src/App.tsx`), any un-gated Mission Control background work also runs while the user is on the Calendar.

## What runs while idle on the Calendar (the budget)

Renderer timers that are allowed to fire on an idle Calendar (kept intentionally small — enforced by `src/__tests__/timer-registry.test.ts`):

| Timer | Cadence | Why it's OK |
|---|---|---|
| `Dashboard.tsx` data refresh | 5 min | Calendar needs fresh events/tasks/weather. |
| `useCurrentDate.ts` | 60 s | Midnight rollover; bails out (no re-render) unless the day changed. |
| `useTheme.ts` | 60 s | Time-based light/dark; bails out unless the theme changed. |
| `useBehaviorHeartbeat.ts` | 60 s | Mood-progress accrual. **Idle-optimized:** `mcReducer` returns the *same* state ref when nothing accrues (night / out of active window / gauge held full at the 5-token cap), so idle ticks cause no re-render and no persist. |

Everything else (mission expiry poll, live clock, game loops, privilege countdown) is gated to an active mission / open game / the Mission Control view and does **not** run on an idle Calendar.

Event-triggered network work from the always-mounted MC tree (no timer): `useSchoolCalendarSync` (mounted in `MCStoreProvider`) invokes `auth:check` then `data:events` in strict mode — one Google Calendar read plus the (cached) holiday feed — on launch, when a mission ends, on `system:resume` and on `auth:success`; never while a mission runs and never on ordinary state changes (pinned by `useSchoolCalendarSync.test.tsx`). A changed answer is one store write; an unchanged one returns the same state.

`CalendarSessionProvider` (`src/features/calendar-session/`, above `App.tsx`'s view switch, so mounted on both views) keeps the Calendar's last week while Mission Control is shown. It costs two IPC listeners (`auth:success`, `auth:signed-out`, which empty it) and nothing else: no timer, no read, no store write. The Calendar writes it from an effect when its own state changes (an object assignment, no re-render), and reads it when it mounts: CalendarApp (whether a week is kept, and the count of sign-ins it has heard) and the Dashboard's two hooks (2026-10-06).

Main process (always-on by design, independent of view — `electron/`): the Supabase Realtime WebSocket (remote control), a 60 s power-policy check (`main.ts`, can spawn a screen-off command when idle in the sleep window), a 60 s de-dup cleanup, and a 4 h auto-update check.

## Fixes applied (2026-07)

Root cause of the reported "CPU waking up on the Calendar view":

1. **`useMissionScheduler` 15 s expiry poll ran unconditionally** — even with no mission active it woke the main thread 4×/min. → Gated on `activeMission !== 'none'`; no interval exists while idle.
2. **Behavior heartbeat churned state every 60 s** — each tick created a new store object → re-render of all `useMCState` consumers + a `localStorage` write + a remote broadcast, even at night. → `applyBehaviorSync` now returns the same reference when nothing accrues; only advances during active hours.
3. **Dashboard "Syncing…" bar animated `width` forever** — the wrapper only faded to `opacity: 0` (never unmounted), so an infinite, layout-driven CSS loop ran continuously. → Animation classes are applied only while actually syncing.

## Fix applied (2026-09-22)

- **`useMissionScheduler` re-fired every second inside an open mission window**, running or not, on the Calendar view too: after each fire it re-armed at the window it had just handled (about 2 timers/s for up to 90 min a day). `timer-registry.test.ts` cannot see it, because it was a self-rescheduling `setTimeout`, not a `setInterval`. → The scheduler now aims at the next occurrence once today's has run (`Mission.lastActiveAt`, stamped at every start and end of a run), and never at an open window while any mission is running (the run ending re-arms it once). Pinned by `useMissionScheduler.stop.test.tsx` and `useMissionScheduler.early-start.test.tsx` (no timer armed in 10 s once the occurrence has run, while a mission started before its window runs into it, or while the other phase's mission blocks it), and by the named idle guard `idle-performance.test.tsx` (same assertion inside a handled window, while another mission runs, and outside every window).

## Fix applied (2026-10-04): Mission Control's idle main view

Mission Control's main view is an idle screen too: the child's touchscreen sits on it until it returns to the Calendar by itself (5 min, `useMCAutoReturn`). Release QA for v0.0.44 measured it at 19.5 % of one CPU core (v0.0.43 the same). The cause was the Remote dot's `mc-remote-pulse`, a 2 s `transform` + `opacity` loop marked `infinite`, whose comment called a compositor-driven loop "safe".

How it was measured (and how to measure again): the built app on a throwaway profile (`createIsolatedUserData()`), 1280x720 at `--force-device-scale-factor=1.5`, shown with `showInactive()`, calendar data mocked, remote online. CPU is the delta of `app.getAppMetrics()` `cumulativeCPUUsage` (CPU seconds) over the window, reported as % of one core; not `percentCPUUsage`, which on this Electron is a share of the whole 12-thread machine. Survey: one launch, a fresh `?mc=1` per variant, 25 s settle, 90 s measured.

| Variant (pre-fix build) | % of one core |
|---|---|
| As is: the dot loops inside the status brow | 25.4 (26.5 repeated at the end) |
| Dot still (`animation: none`) | 0.4 |
| Loop, every `backdrop-filter` off | 17.4 |
| Loop, only `.mc-brow`'s `backdrop-filter` off | 18.4 |
| The same loop on a dot in a corner, no backdrop-filter above it | 22.4 |
| Opacity-only loop, in the brow | 27.0 |
| Opacity-only + `will-change: opacity`, in the brow | 25.0 |
| Opacity-only + `will-change`, in a corner (the cheapest loop) | 12.9 |
| 3 pulses, then still (the fix), after they ended | 0.3 |
| `.mc-notification-dot` loop (on screen at most ~10 s per cheat attempt) | 23.4 |
| Cheat-trap finger wag over its 4 px blur overlay (5 s per show) | 40.3 |

**Root cause.** A loop makes Chromium produce a frame on every vsync for as long as the element is on screen: 59 frames a second in the trace, each drawn by the renderer's compositor thread, aggregated and drawn by viz and presented by the GPU process (DXGI swap chain). "Compositor-driven" removes the per-frame main-thread work (style, layout, paint), not the frame: the renderer's main thread ran about 15 frame updates a second in every looping variant, against 59 drawn frames, and the GPU process carried about 80 % of the bill. So the dot was not the problem as an element (with the brow's blur off it had its own layer, reasons "active accelerated transform/opacity animation"); the loop was. Its parent made it worse: `.mc-brow` is a composited layer of its own ("Has a backdrop filter", 1920x108 device px), and with that blur on, viz draws two render passes per frame instead of one, redrawing the brow's 8 px backdrop blur 59 times a second: 25.4 % against 18.4 % with only that blur removed, about a quarter of the cost. Changing the property or promoting the layer did not help (25-27 %), and the cheapest loop measured (12.9 %) is still far above the Calendar's idle level, so the loop had to go.

**Fix.** The dot pulses 3 times (6 s) when Mission Control opens and when the remote's status changes, then stands still at full opacity. Connected is a filled green dot, offline a hollow red ring, and both carry a label ("Remote: connected" / "Remote: offline"), so the state is not told by colour alone. `RemoteIndicator` remounts the dot to replay the finite CSS animation, but only if the last pulse started at least 30 s earlier (`REMOTE_PULSE_GAP_MS`): a remote that keeps reconnecting (Supabase retries about every 10 s) would otherwise pulse most of the time. Under any flapping the dot pulses at most a fifth of the time; the colour changes at once. The two other loops on the main view, the red dot on Logs and the cheat-trap finger, now play for 10.5 s and 10.2 s, which covers the cheat trap (about 10 s), and stop: Mission Control's stylesheets hold no `infinite` any more. (The survey above measured them as loops, at 23.4 % and 40.3 % while on screen.)

5 minutes idle, measured the same way (the auto-return held off with a window `keydown`, the view checked at the end):

| | Before (cb2d1f2, v0.0.44) | After |
|---|---|---|
| Mission Control main view, 1280x720 at 150 % | 24.4 % (GPU 19.0, renderer 5.2) | 0.49 % (GPU 0.19, renderer 0.17) |
| Calendar, default window | 0.19 % | 0.19 % |
| Mission Control memory, first → last sample (peak) | 517 → 505 MB (529) | 500 → 491 MB (517) |

Whole-machine CPU during the runs (other work on the machine, not controlled): 20 % for MC before, 8.6 % for MC after, 9.3 % and 7.9 % for the Calendar runs. QA's numbers on a quiet machine were 19.5 % (MC) and 0.2 % (Calendar).

**Guards.** `src/__tests__/infinite-animation-registry.test.ts`, `src/__tests__/idle-calendar-animations.test.tsx` and `src/mission-control/__tests__/idle-animations.test.tsx` (see below).

**Closed (2026-10-07).** `.mc-brow`'s `backdrop-filter: blur(8px)` blurred a backdrop that never moves (the brow is a flex row above the stage; behind it is only `.mc-root`'s still gradient), yet it added a render pass to every frame in which anything in the brow changed. Idle, that is the clock (`LiveClockDisplay`, `useMinuteClock`: once a minute) and the Remote dot's pulse when the status changes. The owner approved removing it: the brow keeps its translucent white and looks the same. The Logs button inside the brow lost its `backdrop-blur-sm` too. Guarded by `src/mission-control/__tests__/brow-no-backdrop-filter.test.tsx`. Measured on the built app (PR 199 review), Mission Control's main view at 1280x720 / 150 %, 60 s settle then 3 min: 0.374 % → 0.298 % of one core in total, renderer 0.115 → 0.102 %, within the noise of an already idle view (the survey's 25.4 % → 18.4 % was taken while the dot looped). The one visible change: without the blur the brow's text renders slightly crisper, with subpixel smoothing (seen in the review's screenshots).

## Microbe Patrol (2026-11-26): a game with its own frame loop

The owner's worry for this game was speed, since earlier games had performance trouble. Its budget (contract: `docs/tasks/space-invaders/design.md` → Performance contract):

| State | What runs |
|---|---|
| Calendar view | Nothing: `MissionControl` (which mounts the game's overlay) is not mounted on the Calendar. No memory either (2026-11-30): leaving Mission Control unmounts the overlay, which frees the kept sprite atlas and background canvases at once (`releaseGameAssets`, `render/assets.ts`). |
| Mission Control, game closed | Nothing: the overlay renders nothing and owns no timer or loop while closed. It keeps the latest scale's atlas and four background canvases for the next game (about 4 x 600x800 px x scale², RGBA: 29-117 MB), so a second game in one visit draws at once. |
| Playing | One `requestAnimationFrame` loop, owned by the game's hook. A fixed 60 Hz simulation step, at most 5 steps per frame (a long stall does not spiral). The world is mutated in place in preallocated pools; React hears only phase changes and HUD numbers, when they changed and at most every 6th frame. Paused when the window is hidden or loses focus, and (2026-11-30) after 20 s of play with neither left nor right held (`IDLE_PAUSE_FRAMES`, counted by the loop itself, no timer): an abandoned game no longer runs its loop for minutes. |
| Any other game screen (start, level clear, the two quizzes, "Another round?") | One still frame, then no loop. |

**Memory (review of 0982653, 2026-11-30).** The kept canvases used to live for the app's lifetime, and an old scale's were dropped by reference only (their pixels stay until a garbage collection). Now a canvas nothing keeps and nothing draws from is freed at once (width and height 0): the old scale when its canvas stops drawing it, everything when Mission Control unmounts. Never under a live renderer: `drawImage` of a 0 x 0 canvas throws, and a new scale keeps the old renderer drawing until its own is built, so `InvadersCanvas` holds what it draws from (`holdGameAssets`). Tests: `render/__tests__/assets.test.ts`, `InvadersCanvas.test.tsx`, `InvadersGameOverlay.test.tsx`.

Never: a `setInterval` (`timer-registry.test.ts` would fail), a `repeat: Infinity` or CSS `infinite` (`infinite-animation-registry.test.ts`), a canvas `filter`, `shadowBlur`, per-frame gradient or `save`/`restore` per entity. Sprites are rasterised once into an atlas at `devicePixelRatio` size and the background is pre-rendered tiles, so a frame is `drawImage` calls on an `alpha: false` context.

Guards: `src/mission-control/games/invaders/sim/sim-boundary.test.ts` (the simulation: no allocation per tick, no timers or wall clock) and `src/mission-control/games/invaders/render/__tests__/render-boundary.test.ts` (the renderer: the banned canvas calls, no allocation on the per-frame path); the hook's half (the loop gated on open + playing, cancelled on close, the HUD cadence) is `useInvadersGame.loop.test.tsx` (behaviour) and `glue-boundary.test.ts` (source: no `setInterval` or loop animation in the game, `requestAnimationFrame` and `setTimeout` only in `useInvadersGame.ts`); the rule registry lists neither until each records a red proof. Neither registry sees a `requestAnimationFrame` loop, so those guards are the only automated defence of that half. **Not measured yet on the built app**: before release, measure a game being played and the game closed on Mission Control's main view with the method in the 2026-10-04 section (built app, 1280x720 at 150 %, `cumulativeCPUUsage`).

**Weapons v2 and flight paths (2026-11-28).** Contract: `docs/tasks/space-invaders/design-v2-weapons.md` 2.6 and 5.9.
- **No new timer or loop.** The timer and infinite-animation registries did not change. The hook's chevron blink and the warning strips are draw decisions inside the game's one loop.
- **Pools** (`POOL_SIZES`): beams 4 → 8; enemies 40, shots 128, bombs 64, pickups 4, arcs 16, pops 32 unchanged. Worst live at L20 with the maxed loadout: 25 enemies (one wave on screen), about 25 shots, 40 bombs, 6 beams, 6 arcs.
- **Per tick, worst case** (25 live germs): about 625 shot-against-germ box tests, 150 beam tests, one lightning discharge a second (about 900 distance checks), 25 path table lookups with one lerp each, at most 30 dive checks and two capsule rolls. The new per-tick files (`sim/waves.ts`, `sim/drops.ts`, `sim/paths.ts`, `sim/dives.ts`) and `rungSpec` are scanned by `sim-boundary.test.ts`; transient buffers live in `sim/preallocated.ts` (`AIM_SCRATCH` joins `CHAIN_SCRATCH`).
- **Per frame**: about 135 `drawImage` (germs, bubbles, shots, bombs, capsules, pops, the ship), at most about 156 dots while a path is shown, 3 beam strokes, 2 arc strokes, 3 bar fills and 2 strip fills. The new per-frame files `render/drawEnemies.ts` and `render/drawPaths.ts` are scanned by `render-boundary.test.ts`; the iced sprites, the path dot, the chevron and the arrow are baked into the atlas once.
- **At import**: the 7 path tables (`pathLibrary.ts`, about 4,900 samples in `Float32Array`s, about 39 KB) and the ladder, built once.
- The balance bot (`balanceBotTestKit.ts`) is test-only and never shipped (`test-kit-boundary.test.ts`). **Still not measured on the built app**; the frame time with the path cues on is part of the owner's play test.

## Live HUD (`src/components/PerformanceHud.tsx`)

An always-on, bottom-right readout mounted at the App root (`src/App.tsx`) — visible on **both** views and during games. Colour is the primary signal (green → yellow → orange → red):

- **FPS** — frames/sec (drops when the main thread is busy).
- **JANK** — worst single frame time (ms) in the last second; the clearest "did the UI hitch/freeze" signal.
- **MEM** — JS heap in use (MB), coloured by fraction of the heap limit (watch it climb → leak).

It intentionally runs one `requestAnimationFrame` loop (the only always-on loop on the Calendar) and pushes to React state just once per second, so its own overhead is negligible. It never intercepts clicks (`pointer-events: none`). Escape hatch: `localStorage.setItem('perf-hud','off')` + reload.

## Regression guards (run in `npm run test:unit`)

- **`src/__tests__/timer-registry.test.ts`** — scans `src/` for `setInterval`; fails if one appears in an unregistered file, and caps how many timers may run on an idle Calendar. Adding a timer forces a conscious, reviewed registration.
- **`src/mission-control/__tests__/idle-performance.test.tsx`** — asserts the scheduler creates no interval while idle, and that the heartbeat is a no-op (same state ref) at night / out of window.
- **`src/__tests__/infinite-animation-registry.test.ts`** (2026-10-04) — scans `src/` for every looping animation and fails on one that is not registered with when it is on screen, or whose count per file changed. TS/TSX is read with the TypeScript parser: Framer `repeat` / WAAPI `iterations` / `animationIterationCount` holding `Infinity` anywhere (`cond ? Infinity : 0` too) or anything but a plain number, and any string or template text containing `infinite` or a Tailwind looping class (an arbitrary `animate-[…infinite…]` too). CSS: `infinite`, an iteration count in a CSS variable, `@apply` of a looping utility. The idle-view budget is 0. It also checks that Tailwind does not scan test files, so a class named in a test never ships its CSS.
- **`src/__tests__/idle-calendar-animations.test.tsx`** (2026-10-04) — renders the real `App` on the Calendar, signed in, data loaded, nothing syncing, and fails if any element matches a looping rule from any stylesheet in `src/`, carries a Tailwind looping class or has an inline loop (`::after` and `:hover` rules are matched on their host element).
- **`src/mission-control/__tests__/idle-animations.test.tsx`** (2026-10-04) — the same check on Mission Control's idle screens, remote online: a fresh start, a goal ready, a goal part-filled, a responsibility DONE, the shield broken, a privilege suspended, the game tokens full, a mission running (overlay open, every task done, minimized to the pill). Also: no rule under `src/mission-control/styles` loops, and the cheat trap's two animations last as long as the trap (`CHEAT_TRAP_TOTAL_MS`) and stop.
- **Blind spots of the two renders:** a loop driven by JavaScript (Framer `repeat: Infinity`, WAAPI, `requestAnimationFrame`) leaves nothing in the DOM to see, and jsdom does not show Framer's frame loop either (probed: no `requestAnimationFrame` call with a Framer infinite span on screen). For those, the registry's hand-set `onIdleView` is the only defence. A custom `animate-*` utility added in `tailwind.config.js` is not recognised as a loop.
- **CLAUDE.md → Performance checklist** — the per-feature self-review (timers, Calendar-idle impact, infinite animations, store-write cadence, effect cleanup).

## Backlog / optional next steps (not yet done — need a decision)

Done 2026-08-20 (reading-practice change): **`behaviorProgress` dropped from the remote-sync
dependency list** — it still rides every broadcast's payload, but no longer *triggers* one, so the
per-minute mood drip (and, new, every answered quiz question) stops pushing Supabase messages.
Related invariants added in the same change: `skillProgress` never enters the broadcast
(`skill-progress-boundaries.test.ts`), and `createLogEntry` short-circuits unlogged action types
before its speculative reducer run, so per-answer recording pays the reducer once, not twice.

- **Gate the main-process 60 s power-policy interval** (`electron/main.ts`) so it only runs when a sleep window is configured, instead of always.
- **Managed-timer wrapper** (`useManagedInterval(fn, ms, { enabled })`) + an ESLint `no-restricted-syntax` ban on raw `setInterval` in `src/`, to make gating the default and the registry auto-maintained.
- **Dev-only Performance HUD at the app root** (generalize `games/blocks/PerformanceHUD.tsx`) showing live active-interval count, renders/sec, and idle-work warnings.
- **Consider `backgroundThrottling`** — currently the window is always fullscreen/visible so Chromium never throttles; a hidden/occluded state would.
