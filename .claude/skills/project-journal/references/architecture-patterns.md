# Architecture patterns, invariants and false positives

Settled decisions from past reviews of `gcal-simplified`. The **false positives** section matters as much as the rest — those are things that look wrong and are deliberate.

---

## Confirmed false positives — do NOT flag these

- **Missing `whileTap` visual feedback on long-press buttons in Mission Control.** Intentional. The user explicitly asked for no visual feedback so long-press features stay hidden from the child.
- **Two HH:MM parsers in `store/hhmm.ts` ("the rule says one").** Deliberate (2026-09-26). `hhmmToMins` is the one rule for an *entered* time. `windowEndToMins` reads a mission's `endsAt`, which is start + duration, not a wall-clock time: it passes midnight unwrapped (`'24:30'`, hence `h < 48`) and carries the 10-second test duration's fraction of a minute. Checking `endsAt` with the strict rule loses every overnight window (proven by mutation against `useMissionScheduler.overnight.test.tsx`). The real simplification is to stop storing `endsAt` at all — an open decision for Nathan, not a review finding.

*(Add to this list whenever a review finding is investigated and turns out to be deliberate. Recording it is what stops the next reviewer from spending a cycle on it.)*

---

## State & data flow

**Transient signals must not live in root `MCState`.** Supabase connection status, heartbeats, or any high-frequency binary flag from an external system re-renders every `useMCState()` consumer if placed in root state. Use an isolated context (`RemoteStatusContext`) that only the relevant indicators subscribe to.

**Bounded log arrays.** `activityLogs` is capped at 200 entries in the `ADD_LOG` reducer case (`.slice(0, 200)`). The 7-day age filter alone is not enough for high-frequency signals. Enforce at the reducer, never at render.

**Hydration migrations.** When removing a class of persisted data, apply a one-time migration at the `useMCStore` hydration point *before* first render, and apply both the filter and the current cap during that migration.

**Global listeners mount at global scope.** A listener that updates a global store (IPC, WebSocket, Supabase) must be mounted at the same level as the store provider — a bridge component in `App.tsx` — not inside a view that unmounts on navigation. Otherwise events are silently dropped whenever the user is on the other view.

**Dedicated channels for non-action signals.** UI status signals (connection state, sync indicators) get their own IPC channel (`remote:status-changed`), separate from the validated `remote-control:action` channel. Mixing status into an action-dispatch channel overloads a security-sensitive boundary.

**Dual mission broadcasting.** The host synchronises and broadcasts both Morning and Evening mission state (task checklist, whining detection, durations) at once, so the remote stays interactive for either phase regardless of which is globally active.

**Backward-compatible sync payloads.** When adding a new structured array (e.g. `missions`) to the realtime payload, build a fallback in the client from the legacy individual fields. An older host must not crash a newer remote, or vice versa.

## Components & hooks

**Extract reusable interaction hooks at the second use site.** Pointer logic (long-press, drag, swipe) used on 2+ elements becomes a hook immediately. `useLongPress(onShort, onLong, thresholdMs)` returns `{ onPointerDown, onPointerUp, onPointerLeave }` and centralises ref cleanup.

**Split large orchestrators by section.** When a dashboard component (e.g. `MainController.tsx`) crosses 300 lines because it renders several distinct sections, extract each section into its own component. Same for helper subcomponents inside a canvas file (`ShapeItem` out of `BlocksCanvas.tsx`).

**Hoist repeated resolution helpers.** `createLogEntry` resolved goal names from `REWARD_MAP` in 5+ places; a single `goalLabel(caseId, state)` helper at the top prevents drift.

**Defer synchronous `setState` in effects.** A synchronous `setState` in a `useEffect` body triggers React render-cascade warnings. Defer it (`setTimeout(() => setDisplay(null), 0)`).

**Keep impure calls out of the render path.** Extract functions calling `Date.now()` and friends to module scope, outside the component declaration.

**A `setState` updater may run more than once — schedule nothing in it.** StrictMode runs it twice in dev; in production a sync-lane update (a pointerup, even from a native window listener — React reads `window.event`) rendered ahead of a pending default/transition update is *replayed* on top of it. `useBlocksGame.placeShape` started the line-clear `setTimeout` in its updater, so one clear resolved twice (2026-09-18). Put the pending thing in state and schedule from an effect keyed on the committed value, with cleanup (`lineClear.ts` + the effect in `useBlocksGame.ts`). A timer whose update must beat the next input wraps it in `flushSync`, or a lift in the same frame is rendered on the old state first and replayed on the new one. The effect's key must stay the *same object* when nothing changed: an exploding row (4s) still read as "full", so every drop minted a fresh `PendingClear` and restarted the timer — one fact ("exploding") stored twice, and the check read the copy that still said "full".

**…and roll nothing in it either: seed outside, generator inside.** The same replay makes `Math.random()` inside an updater re-roll, so the two runs commit different state and the second replaces the first. The line clear's meteors landed in different cells (2026-09-18, a real bug: StrictMode's discarded run still *scheduled* a timer, so dev saw it). Every deal `useBlocksGame` made inside an updater could likewise swap the shapes in the tray after one drop (2026-09-23) — that one was reasoned out from the meteor bug, never observed, and is not reachable today — but mind *why*, because the tempting reason is wrong: it is not that the app has no lower-priority writers (in React 18 with `createRoot`, ANY `setState` outside a discrete event is default-lane — a `setTimeout`, a `.then`, a passive effect; `startTransition` is only the loudest source). `useBlocksGame` has two. Neither is pending *at the moment a shape drops*, which is a claim about timing that one new deferred write invalidates. StrictMode double-runs the updater but commits once, so dev shows nothing. Fixed anyway, because it costs four lines and the next deferred update makes it live. Roll a `seed: number` outside and build `seededRandom(seed)` *inside*. Passing the generator is the trap: it is stateful, so the replay continues the sequence rather than repeating it and the symptom survives the "fix" — which is why `refillBank`, `refreshRescue` and `resolvePendingClear` take the number, not an `Rng` (`rng.ts` is its home; neither the clear nor the dealer owns it). Drop the `= Math.random` defaults on the functions an updater calls, so a forgotten argument is a type error — done for the dealer, still outstanding for `applyClearEffects`/`spawnObstacles` in `types.ts`, whose ~16 test call sites rely on the default. **Testing it:** record every committed frame in a layout effect and assert the frames are identical — but that alone is not a test. Two commits prove two lanes rendered, not two updater runs, so a harness that stops forcing the replay keeps passing with the bug restored (proven by mutation against `refill.test.tsx` and `line-clear.test.tsx`, which both still pass that way). Add a *sensitivity witness*: partial-mock the dealer and assert it was called twice. Safe only in a file that never uses StrictMode, where the discarded run would be counted too. See `useBlocksGame.deal-replay.test.tsx`.

**Shared time formatting.** Countdown / time-remaining math lives in a shared utility, not copy-pasted between panels and buttons.

## Games

**Decouple game modules from each other.** `games/quiz/` must not import constants from `games/snake/`. Pass props with sensible defaults (`totalLives`) so a module stays reusable across future games.

**Ref-based rAF loops.** Never put mutable game state in the dependency array of the effect driving `requestAnimationFrame` — it tears down and restarts the loop on each change. Store state in a ref and keep `[]` deps. (Also in `perf-learnings.md`.)

**Safe random placement on bounded grids.** Never use rejection sampling (`do…while`) to place an item on a grid that could be fully occupied — precompute the free-cell list and pick from it. O(grid) instead of potentially unbounded.

**`preventDefault` only when consuming the key.** Call it inside the branch that actually handles the key. Blanket prevention breaks accessibility tools and browser navigation during inactive game phases.

**Bounded look-ahead for game-over.** With refreshable fallback slots (e.g. the Golden Rescue shape), a deadlock check must verify that standard shapes *and* current rescue shapes *and* everything in the active pool cannot be placed. Checking less ends the game while the player still has moves.

**Pause idle timers during gameplay.** An auto-return/idle timer must consult game-active flags so it can't terminate an in-progress game.

## Time & dates

**Duration math across midnight.** Any duration from `startsAt`/`endsAt` `HH:MM` strings must handle the wrap: `if (durationMins < 0) durationMins += 24 * 60`.

**Local-timezone date keys.** Use a local formatter (`toLocaleDateString('sv')` or an explicit YYYY-MM-DD builder) for date comparisons rather than slicing an ISO/UTC string, which produces off-by-one errors across the UTC day boundary.

## Testing

**`IntersectionObserver` must be stubbed in Vitest.** jsdom doesn't implement it. The stub lives in `src/test/setup.ts`; anything adding lazy-loading depends on it.

**Do NOT clear localStorage to get rid of a mission overlay in E2E.** A cleared store falls back to the default windows (06:00, 19:00) and *starts* a mission inside them. Every launch goes through `e2e/helpers/launchApp.ts`, which takes the mission clock out of play (see 2026-09-21, "The E2E suite passed or failed by the time of day").

**Deterministic grid tests.** Grids that initialise randomly must have their target cells manually cleared to 0 inside `act()` before asserting on placement, or the test is flaky.

**Reproducing an updater replay.** `renderHook(..., { wrapper: StrictMode })` for the dev double-run; `startTransition(() => otherUpdate())` then the call under test, in one `act`, for the production rebase (a bare call is default-lane and just batches); a timer plus `fireEvent.click` in one `act` for "input before the timer's render". Count what reached *committed* state (a marker the mocked effect writes into the grid), not spy calls — StrictMode's discarded run increments a spy too. **Trap:** after any `fireEvent`, React's dev build writes `window.event` back and jsdom keeps it, so every later update *in that file* reads as sync and can never be replayed — a replay test after a click passes vacuously. `Reflect.deleteProperty(window, 'event')` in that suite's `afterEach`. See `useBlocksGame.line-clear.test.tsx`.

**Assert on visual tokens when counters are removed.** When a text counter (`x / y completed`) is replaced by visual tokens, assert on the count of the emoji element — remembering to account for header icons and button fallbacks in the expected number.

**A test that derives its expectation from `new Date()` can be green by calendar accident.** Three
specs in `e2e/week-navigation.spec.ts` asserted a rolling `today + 7` week start while the app is
Monday-anchored. The two agree on Mondays, so the suite looked green to anyone who happened to run it
on one, and the specs shipped red in 0.0.41 and 0.0.42. If an expectation depends on the current date, either pin
the clock or assert the *rule* (`startOfWeek(today, { weekStartsOn: 1 })`) rather than one day's
arithmetic — and back it with a unit test that loops all seven weekdays, which is the only thing that
makes the run date irrelevant.

**Check that a negated class assertion can fail at all.** The same spec ended with
`not.toHaveClass(/bg-family-cyan/)` on `day-header-number`, an element that never carries a `bg-*`
class — today is marked with `text-family-cyan`. The assertion was vacuously true for its whole life.
A `not.` assertion earns its place only if you have seen it go red.

**Commit tests inside the active worktree.** New test files left untracked in the parent repo while working in a git worktree silently break suite parity.

## Workflow hygiene

**Clean up throwaway scripts.** Temporary scripts written to bulk-edit files must be deleted before committing. Run `git status` and read the exact staged file list.

**Stay in scope.** Fixing unrelated failing tests or type warnings in the same change clutters the diff and introduces unexpected failures. Note them separately.

**Attribute pre-existing failures explicitly.** When a suite has known unrelated failures, name them rather than letting them blur into "some tests fail" — otherwise the next person re-investigates them.

## 2026-08-19 — Shared userData is the hidden global: enforce a single instance

**Learning:** Four unrelated-looking symptoms — bank tokens vanishing and reappearing, activity-log
history missing, missions firing twice, the phone remote showing flapping values — were one bug:
`electron/main.ts` had no `app.requestSingleInstanceLock()`. Two instances share one userData
directory, therefore one renderer `localStorage`, therefore one `mc-state-v5` blob. Both write the
*entire* state on a 500ms debounce, so whichever instance writes last silently reverts the other's
work. The activity log lives inside that same blob, which is why the evidence of the corruption was
destroyed by the corruption. Both instances also join the same Supabase room, so remote actions were
applied twice into two diverging states.
**Action:** The single-instance lock is load-bearing, not hygiene — never remove it. More generally:
in this app userData is a *global mutable singleton* shared by localStorage, `config.json` and
`auth-store`. Any design that assumes "only one writer" needs that assumption enforced, not hoped for.

## 2026-08-19 — Restart-transient state must be reset in `loadPersistedState`, not spread

**Learning:** `loadPersistedState` builds its result with `{...initialState, ...parsed, ...}`. That
spread silently restores *every* field the persisted blob happens to contain, including
`snakeGameActive`. A game only exists while its overlay is mounted, so a crash or quit mid-game — or
a remote `START_GAME` arriving while the Calendar view was showing, where no overlay exists to close
it — left the flag `true` permanently. The phone remote read that flag and kept offering a "remote
game" for a game that was not running.
**Action:** Any state describing a *live, in-memory session* (a game in progress, an open overlay, a
transient animation) must be explicitly reset after the `...parsed` spread. When adding a field to
`MCState`, ask "does this survive a restart?" — if not, pin it in `loadPersistedState`.

## 2026-08-19 — E2E runs against a stale prebuilt bundle

**False positive: `npm run test:run` passing (or failing) tells you nothing about uncommitted work.**
`test:run` is just `npx playwright test`; the specs launch `dist-electron/main.js` directly and
nothing rebuilds it. A suite run can be exercising a build that is months old. Always
`npx tsc && npx vite build` before an E2E run that is meant to verify a change.

Related: the E2E suite runs against the developer's **real** userData directory, so specs that assume
default settings fail on a configured machine. `week-navigation.spec.ts` asserts the first day column
is today, which is only true for `weekStartDay: 'today'`; a machine set to `'monday'` fails 8 specs
across week-navigation, monthly-view, weather-modal and settings-power. These failures are
environmental, not regressions — check `%APPDATA%/gcal-simplified/config.json` before chasing them.

**Follow-up (same day):** the E2E suite is also *non-deterministic* under load. Three full runs on the
same code gave 8, 24 and 8 failures. The 8-failure result is the stable one and matches the
`weekStartDay: 'monday'` explanation; the 24-failure run took 17.7 min against the others' ~11 min
and every spec in it passed when re-run in isolation. Treat a single full-suite run as a weak
signal: before concluding "my change broke E2E", re-run the failing spec file on its own and compare
the *set* of failing specs against a baseline run, not the count.

Electron windows now run offscreen by default (`E2E_HEADLESS` in `electron/main.ts`, set for all
specs by `playwright.config.ts`; `E2E_HEADED=1` to watch). Before this, a suite run threw a
fullscreen window in the developer's face 44 times.

**The real fix, not yet done:** give each E2E launch its own `userData` directory. That would remove
the config pollution, the shared-`localStorage` interference and any single-instance lock contention
in one move. It is deferred because a fresh userData has no Google auth, so specs that expect a
signed-in Dashboard would need a seeded auth fixture first.

## 2026-08-19 — A declared invariant with no test is already broken

**Learning:** CLAUDE.md has declared the Mission Control isolation contract ("never import
from `src/components/`, `src/hooks/`, `src/utils/`") for months, and it was reviewed by hand every
cycle. The first time a guard was written for it
(`src/__tests__/mission-control-isolation.test.ts`), it found two live violations:
`PrivilegeCardButton.tsx` and `PrivilegesPanel.tsx` both imported `src/utils/timeUtils`. Nothing had
caught it because human review checks the code in the diff, not the rule across the whole tree. The
same session found the IPC whitelist (`preload.ts`) at 0% coverage and the single-instance lock
absent entirely — three declared-or-assumed invariants, none enforced.
**Action:** When a rule is important enough to write in CLAUDE.md, write the guard in the same
change. Source-reading structural tests (the `timer-registry.test.ts` shape) are cheap, fast, and
catch the class of bug that unit tests structurally cannot. `timeUtils` now lives in
`src/mission-control/utils/` — the fix was to move the file inside the boundary, not to relax the rule.

## 2026-08-19 — Test *categories*, not test *counts*

**Learning:** Six user-visible bugs shipped with 639 tests green and high line coverage on the very
files involved. The gap was categorical: the suite tested the happy path of each feature in
isolation and had essentially no negative tests (what must be refused), no lifecycle tests (restart,
resume, re-auth, clock jump), and no structural tests (invariants spanning two files). Coverage
percentage is blind to all three — and completely blind to a missing guard, which has no lines to
cover at all.
**Action:** For anything touching state, IPC, credentials or scheduling, cover all four categories:
happy path, negative, lifecycle, structural. The full analysis with the bug→missed-test table lives
in `docs/test-coverage-plan.md`; read it before writing tests for this repo.

## 2026-08-19 — Verify an OS-level guarantee against the real binary

**Learning:** The single-instance lock cannot be truly verified by a unit test — the mocked `app`
returns whatever the test says. A standalone script that launches the built app twice
(`scripts/verify-single-instance.mjs`) is the only real proof. Writing it surfaced two traps: (1) on
Windows, Electron is a GUI-subsystem binary, so main-process `console.log` does NOT reach piped
stdio without `ELECTRON_ENABLE_LOGGING=1` — without it the script sees empty output and cannot tell
a refusal from a crash; (2) if any other copy of the app is running (the user's everyday instance,
or an orphan from a previous run), the *first* spawned instance is the one that loses the lock and
every subsequent assertion is meaningless. The script now aborts with exit code 2 in that case.
**Action:** `node scripts/verify-single-instance.mjs` after any change to `main.ts` bootstrap. Kill
stray `electron.exe` first — `child.kill()` is advisory on Windows and leaves orphans holding the lock.

## 2026-08-19 — Guard the rules with four honest states, and ratchet what is already broken

**Learning:** Writing guards for CLAUDE.md's rules surfaced a problem the "just add a guard"
instinct misses: **two rules were already violated at scale**. Twelve files exceeded the 300-line
limit; raw hex appeared in 34 files across both apps. A hard guard for either would have failed the
build on day one and been deleted within the week. Meanwhile a third rule (reducer purity) turned
out to be violated in five places — the reducer read the wall clock via `new Date()`/`Date.now()`,
so identical input produced different output. That one only surfaced under load, when two calls in
the determinism test straddened a millisecond boundary.
**Action:** Rules now carry one of four states in `src/__tests__/rule-registry.test.ts`:
`guarded` (a test fails), `ratcheted` (already broken; frozen per-file, may improve, never regress),
`manual` (human judgement; an honest `manual` beats a fake guard), `unguardable` (cannot be caught in
principle — a *missing* guard has no lines to cover). The registry itself asserts that every named
guard file exists, that unguarded rules say what defends them instead, and that the unguarded share
cannot grow silently.

Three details that make ratchets work rather than rot:
1. **Per-file baselines, never an aggregate count.** A total-count ratchet lets a new violation hide
   behind an unrelated improvement elsewhere.
2. **Tighten on improvement.** If a file gets better, the guard fails until the baseline is lowered —
   otherwise a file could be split to 200 lines and quietly regrow to its old baseline.
3. **The failure message is the product.** It must say what to do and offer the pasteable baseline
   line. A ratchet that fails cryptically gets deleted.

The file-size ratchet caught its own author within the hour: fixing the reducer's purity added 14
lines to `mcReducer.ts`. The right response was to raise that one baseline entry with a comment
explaining the trade — which is exactly the reviewable act the mechanism is for.

**Also:** record per guard *how it was proven to fail* (`verifiedRedBy`). A guard nobody has watched
fail may not be capable of failing. Do this by hand — a mutation-testing framework is far more
machinery than this project wants.

**Snapshot guards need a freshness check.** `useRemoteControl.drift.test.ts` (split out of
`useRemoteControl.allowlist.test.ts` on 2026-09-28) hardcodes the action
types the separate `mc-remote` repo sends. That snapshot cannot notice the other repo changing, so a
second test re-derives the list from the sibling checkout when it exists and **skips when it does
not** — a guard that fails for environmental reasons (CI, fresh clone) gets deleted. Skip with
`ctx.skip(...)`, never a bare `return`: vitest counts a return as passed, so "never compared" reads
as "compared and matched" (fixed 2026-09-28). The live walk reads the other repo's production
sources only: its test fixtures are not buttons, and one would otherwise be reported as "newly
sent" with advice to allowlist it. A red "no longer sent" can also mean the sibling checkout is
older than the capture commit; fast-forward it before editing the snapshot.

**False positive: `preload.ts` exporting its whitelists.** They are exported purely so
`preload_contract.test.ts` can import real values instead of regex-parsing the file (a reformat or a
switch to double quotes would silently defeat a parser). No runtime effect. Do NOT flag as
unnecessary API surface.

## 2026-08-19 — E2E specs leave a live mission running, blocking every later spec

**Learning:** Two specs failed with `mc-mission-overlay ... subtree intercepts pointer events`. It
was not a regression — proven by reverting the suspect change and reproducing the identical failure.
Reading the live persisted state showed why: `activeMission: 'morning'`, `startedAt` ~11 minutes
earlier, `durationMins: 60`. A spec in `mission-control.spec.ts` activates a mission and never
deactivates it, and because the whole suite shares one userData directory, the resulting overlay
covers the UI for **every spec that runs afterwards — and for the next hour of runs**, since the
mission legitimately stays active for its full duration.

That is why the same spec passed 10/10 earlier in the day and failed 7/10 the same evening, and why
running it "in isolation" did not help: the polluting state was already on disk.

**Action:** When an E2E failure is a pointer-interception or visibility timeout in Mission Control,
check for a live mission before suspecting the diff — the app is behaving correctly, the fixture is
dirty. Any spec that activates a mission must deactivate it in `afterEach`. The durable fix is still
per-launch `userData` isolation.

**Also worth knowing:** the E2E suite mutates the user's REAL Mission Control state — the same
localStorage their child's app uses. A test run can leave a real mission running on the real app.
Do not treat that state as disposable; surface it rather than silently resetting it.

## 2026-09-07 — A window pointer listener with no `pointerId` filter belongs to every finger

**Learning:** The blocks game's drag attached `pointermove`/`pointerup` to `window` and acted on
whichever pointer fired. On the child's Windows touchscreen a second finger or a resting palm could
therefore steer a shape in flight and drop it at *its own* coordinates — the "it landed somewhere I
wasn't aiming" bug, which read as lag and was not. `pointercancel` was not handled at all, so a
cancelled touch (Windows palm rejection fires these constantly) froze the proxy on screen with the
tray slot still blanked. Neither is visible when testing with a mouse, which produces one pointer.
**Action:** Any drag built on window-level pointer listeners must record the `pointerId` from the
initiating `pointerdown` and ignore every event from another pointer, must handle `pointercancel` as
a cancel, and must place on the state the *preview* last showed rather than recomputing from the
lift coordinates (a finger rolls as it releases). If you refuse a second `pointerdown` while a drag
is live, add a way out — window `blur`, `visibilitychange`, or a `pointerdown` reusing the same id —
or a drag stranded by a release outside the window blocks every later grab until remount.

**Amendment (same day, from the review of PR 155): `setPointerCapture` is the primitive, and blocks
does not use it.** Capture gives by contract what the recovery trio above approximates: the element
keeps the pointer until release, and `lostpointercapture` is a single canonical "this gesture is
over" signal. Capture *retargets* rather than stopping propagation, so window listeners and the
`pointerId` filter both keep working unchanged — the filter stays load-bearing either way, because a
second finger still reaches `window`. Two facts that decide the trade: Chromium applies **implicit**
capture for touch, so the child's device is already covered by the platform, and the same-id reclaim
branch is therefore **mouse-only** — Chromium keeps one id for the mouse but issues a fresh id per
touch contact, so that branch can never match on a touchscreen. The reason it was not adopted is
cost, not merit: jsdom 28 implements no `setPointerCapture`, so it needs a stub, and this project
documents `src/test/setup.ts` as having exactly one global mock by design. Treat the trio as a
deliberate deferral, not as the pattern to copy into the next game.

## 2026-09-07 — Measure the browser's layout; do not sum the constants you declared

**Learning:** The blocks board declares `border: 2.5px` and `padding: 8px`, so the drag maths used
`BOARD_CONTENT_INSET = 10.5` against `getBoundingClientRect()`. Rendering the real board in Chromium
showed the border laying out as **2px**: border widths are snapped to whole device pixels, and at the
125%/150% display scaling common on Windows touch hardware it lands somewhere else again. Every
projection was half a pixel out, which is enough to flip the rounding for a shape sitting exactly on
a cell boundary. jsdom cannot see this — it returns whatever the test stubs, so a full green suite
proved nothing about the geometry.
**Action:** Derive layout geometry from the browser (`getComputedStyle` for used border/padding
values), keeping the declared constants only as a fallback for environments that report no layout.
Position a coordinate-critical overlay by reproducing the element's own box model — same border
width, same padding — rather than insetting by their sum, so the browser applies identical snapping
to both. **And prefer computed style to a child's `getBoundingClientRect`:** a rect includes CSS
transforms, so measuring a cell that is mid-animation (the line-clear explosion scales and rotates
cell 0,0 first) returns a box that is tens of pixels wrong, captured once and held for the whole
drag. When a geometry constant matters, verify it against a real browser at least once; a temporary
Vite harness that renders the component alone, with the app's real CSS, does it without touching app
state.

## 2026-09-10 — A grid item outranks an `auto` overlay, so the warning hid behind the problem

**Learning:** The blocks board's landing projection is an absolutely-positioned sibling of the grid
with no `z-index`. Every `GridCell` carries `zIndex: 1`. Because **`z-index` applies to a grid or
flex item without it being positioned**, and because neither the board nor its wrapper opens a
stacking context (both are `position: relative; z-index: auto`), the cells painted *above* the
overlay. This hid nothing in the common case — empty cells are `rgba(255,255,255,0.035)`, so the
ghost showed straight through them and the green preview looked perfect — but a *filled* cell is
opaque, so the red "you cannot place here" warning was invisible behind exactly the block that made
the placement invalid. Ten independent code-review angles missed it because the code is correct; only
the lens that asked "what does the child actually see" found it.
**Action:** an overlay that must read on top of a grid needs an explicit `z-index` above the highest
its items can take — and the guard should compare the two *rendered* values, not hardcode one side.
More generally: when a review's lenses all check correctness, at least one must check perception. A
warning that is computed correctly and never seen is not a warning.

**False positive: `ProjectionOverlay` reproducing the board's border and padding rather than
insetting by their sum.** Deliberate. A fractional border does not survive device-pixel snapping, and
only an identical border gets snapped identically; insetting by the sum drew the ghost half a pixel
out, which flips the rounding for a shape on a cell boundary. Do NOT "simplify" it to `inset:
BOARD_CONTENT_INSET`.

## 2026-09-10 — A shared test helper is a production file to the guards

**Learning:** Consolidating the blocks drag suites onto one shared kit (`blocks/dragTestKit.ts`, later
split to keep a DOM-free `dragFixtures.ts`) hit two traps that neither the rule nor the filename
suggests. First, `productionSources()` in `src/__tests__/helpers/sourceFiles.ts` excludes only
`*.test.ts(x)` and `.d.ts`, so a *helper* under a styled root is scanned by `style-token-ratchet` and
`file-size-ratchet` like any component. Copying the shape fixtures' hex colours into the kit would
have failed the build as a **new** violation, and a baseline entry for a file created that day would
be exactly the lie the ratchet exists to prevent. Second, `react-refresh/only-export-components` lints
`.tsx` only, and there it treats a capitalised export initialised by a call (`DOT = fixture(...)`) as
a component, then flags every lowercase helper beside it. Literal and arithmetic constants are exempt
under this repo's `allowConstantExport`, and an `export *` draws a warning of its own.
**Action:** Keep a test kit `.ts`, render with `createElement`, and derive fixtures from the
production source (`SHAPE_POOL` / `HELP_SHAPES`) instead of retyping literals. That satisfies the
ratchets *and* removes the drift the kit exists to prevent: gesture-defects had been measuring the
board's content box from the 8px padding alone, ignoring the 2.5px border, and nothing failed — **a
stale geometry constant does not break a test, it quietly re-points it at a board that does not
exist.** Split DOM-free fixtures from render helpers, or a pure-maths suite loads the whole
component tree. The same blindness runs the other way: nothing stops production code importing a
kit. A bare `import 'vitest'` in the kit looked like a tripwire, but vitest declares
`"sideEffects": false`, so a build drops it and the fixture ships silently. A bundled package's own
import is never a guard; `src/__tests__/test-kit-boundary.test.ts` reads the imports instead.

## 2026-09-10 — A test on an open board proves nothing about a placement rule

**Learning:** The Space Rescue dealer rewrite shipped 24 green tests, and mutation testing found
three of them vacuous — including the one guarding the exact bug the rewrite existed to fix. All
three shared one cause: the fixture board had 46+ free cells of 64. On a board that open, every
shape fits, every pair co-fits, and the first candidate in the list happens to complete a line, so
deleting the clearing bias, the shuffle and the entire co-placement engine changed nothing any
assertion could observe. A second trap sits one step further in: on a board tight enough to
discriminate, filling the last gap in a row COMPLETES it, the line clears, and the board hands back
eight free cells — so a "full board minus one pocket" fixture silently becomes an open board the
moment the code under test places anything.

**Action:** For any rule about placement, fit or space, build the fixture to make exactly that rule
observable, and give the fixture its own guard test. Two rules to follow concretely:
- Scatter isolated single free cells so **every row and every column has a hole**. They stop lines
  being complete (or completable) without adding placements, since the smallest pool shape is 3
  cells. `dealer.test.ts`'s `horizontalCorridor` / `fourRunAndThreeRun` are the worked examples.
- Assert the discriminating property of the fixture itself (`canBothBePlaced(board, BAR4, BAR4)`
  must be `false`), so loosening the board fails loudly instead of quietly gutting the suite.
Prefer a **frequency** assertion over set membership for anything shuffled or probabilistic: the
shuffle guard passed while slot 0 held the gift in 1672 of 2000 deals, because it only asked whether
the gift ever appeared elsewhere. Measure the mutant, then set the threshold between the two numbers
and write both into the test comment.

## 2026-09-10 — Enumerating orientations silently re-weights a shape pool

**Learning:** Replacing a random `transformShape` with an enumeration of each shape's distinct
orientations fixes a real bug (shapes were verified to fit in one orientation and dealt in another),
but drawing uniformly over the resulting candidate list is NOT the same distribution as drawing
uniformly over shapes. Orientation counts differ by shape: an L tetromino has 8, a T has 4, a bar
has 2, a 2x2 square has 1. At level 0 that turns a flat 14.3% each into L 38% and square 4.8% — a
difficulty increase nobody asked for, in a game for an eight-year-old. It also discards the pool's
own hand-tuning: `SHAPE_POOL` lists the trominoes and bars twice each, which is how the easy shapes
were given double odds.

**Action:** When a set is expanded into variants, draw the **entity first, then the variant**
(`pickCandidate` in `dealer.ts`). Any flat draw over an expanded list inherits the expansion's shape
as a weighting. The same trap bit the pair search: walking a shuffled group list in nested-loop
order always tests `(first, first)` first, which on an open board succeeds immediately and deals two
copies of the same shape every round — shuffle the PAIRS, not the groups. `dealer.test.ts` pins the
distribution at a max/min spread under 1.6 (the flat draw gives 3.5).

**Also worth knowing:** string cell keys (`` `${r},${c}` ``) in a per-anchor hot loop cost ~4.5ms per
deal, on the drop path. Numeric keys (`r * GRID_SIZE + c`) plus a short-circuiting `canCompleteLine`
took it to ~1.1ms p50 / 3.2ms p99 on a real layout.

## 2026-09-10 — Coupling by coincidence: ask who relied on the OLD input

**Learning:** The blocks replenish deal used to plan against `gridCopy`, the grid that still has
`CELL.CLEARING` (4) painted on it for 1200ms. That looked like a bug — it deals around lines that
are about to vanish — so it was changed to deal against `withClearsDrained(gridCopy)`. The fix was
right, and it silently broke something a room away: the game-over effect in `useBlocksGame.ts` reads
`state.grid`, the PAINTED one. While those two were the same object, a dealt shape was guaranteed
placeable on the grid the effect judged, so the effect could not false-fire. Nothing declared that
invariant; it held by coincidence. After the fix, on a board whose only free region is the line just
cleared, the freshly dealt hand does not fit the painted grid, the effect calls game-over mid
explosion, and there is no way back — it early-returns once the phase is no longer `playing`, so the
1200ms timeout that would have opened the board never gets to matter. Measured on a tight fixture:
~88% of such clears ended the game.

**Action:** When a fix changes what a value is computed **from**, the question is not "is the new
input better?" but **"who else was relying on those two things being the same object?"** Grep the
other readers of the old input before shipping. Concretely for this game: nothing may judge the board
while a clear is pending. PR 161 made that explicit — the game-over effect returns early on
`pendingClear`, the clear's own state — which is the right signal. Scanning the grid for exploding
cells is the weaker substitute this entry originally prescribed: it infers the state from paint.

**Also worth knowing:** all five game-over tests of the time set up a pre-jammed board with no clear
in flight, so none of them could see this — CLAUDE.md's "negative" category was missing: the tests
covered *when the game should end* and never *when it must not*. PR 161 fixed the same bug
independently and added that test (`useBlocksGame.line-clear.test.tsx`, "completing lines in the
last free cell is not game over").

**Follow-up (2026-09-21):** the drained-board deal that exposed this coupling was itself replaced —
see "Act on the state change, not on a forecast of it" (2026-09-21). The coupling lesson stands independently of that.

## 2026-09-12 — Converting a drag test to touch: move the finger, not the expectation

**Learning:** Space Rescue floats a touch-dragged shape `TOUCH_LIFT_PX` (1.5 board cells) above the
finger and projects the ghost from the shape. Most drag suites sent no `pointerType`, so forcing
`lift: 0` in `useShapeDrag.ts` left every one of their tests green — the child's only real input
path was invisible to them. The obvious conversion (keep the finger on `cellCentre(r, c)`, shift the
expected row) is a trap: a half-cell lift leaves the shape on an exact `.5` boundary, so the
expectation would pin `Math.round`'s tie rule rather than the gesture. And not every touch test
observes the lift at all — a test that never drops a shape (a foreign pointerup or pointermove, the
owner's own pointercancel) cannot be turned red by a lift mutant, and saying it was would be a false
proof. The same subjects tested *through* a drop (a refused second grab, a foreign pointercancel
mid-drag) do observe it.
**Action:** Convert with `fingerBelow(r, c)` from `dragFixtures` (the finger sits `TOUCH_LIFT_PX`
lower, which cancels the lift whatever it is tuned to, off-centre aims included) and keep every
`expect` byte-identical. Prove the conversion is *selective* with one `lift: 0` run — the RED set
must equal the anchor-bearing conversions exactly — and prove the lift-free ones still bite with a
mutant of the rule they guard (drop the `pointerId` ownership check, no-op the cancel handler), run
before and after so the kill sets can be compared. A colour-only ghost precondition is not a
position check: on an empty board every cell is green, so a lift regression slips past it and fails
later under the wrong message. Convert a test when its defect only exists on touch or its anchor is
reached through the lift; leave pixel-literal geometry and pointer-agnostic refusals on the unlifted
path.

## 2026-09-12 — A brief's "false" premise may be true on a branch you haven't looked at

**Learning:** The dealer brief said `canPlaceShape` had been replaced by `isPlaceable` in
`placement.ts`. Checked against `main` and this branch's ancestry, neither existed, so the session
reported the premise as wrong. It was true — on PR 155's unmerged branch, whose description is where
the brief came from. The miss cost a same-path collision (two incompatible `placement.ts` files) that
surfaced only at code review, instead of shaping the design from the first hour.

**Action:** Before calling a brief's premise false, look beyond the checked-out branch:
`git log --all --oneline --grep=<symbol>`, `git log --all -- <path>`, `gh pr list --state open`, and
the other worktrees under `.claude/worktrees/`. If the premise holds somewhere else, say *where*, and
treat that branch as the base the work will eventually have to land on.

## 2026-09-13 — A rule with two halves was `guarded` on one; a tsconfig `exclude` is inherited

**Learning:** The registry marked "no `any`, no `as unknown as`" as `guarded` by `.eslintrc.cjs`, but
its `verifiedRedBy` only ever proved the `any` half. Nothing in the lint config could see a double
assertion; 38 had accumulated. Checking it turned up a bigger hole: `npm run tsc` type-checks
**no** `src/**/*.test.ts(x)`. tsconfig.json excludes them, and `tsconfig.test.json` overrides
`include` but not `exclude`, so it silently inherits the exclusion (`tsc --listFilesOnly` proves
it). 24 type errors were hiding there, including `vi.Mock` used as a type, which vitest 3 doesn't export.
**Action:** A `verifiedRedBy` must prove *every clause* of the rule it guards, not just one. To ban
syntax, prefer an AST `no-restricted-syntax` selector over a grep ratchet: it ignores prose and
strings. Prove the selector with a probe file of should-flag and must-not-flag shapes. Before
trusting a tsconfig for coverage, run `tsc --listFilesOnly -p <config>`: `extends` carries
`exclude` along even when `include` is overridden.
A config file named as a guard only proves the file exists; the registry cannot tell a deleted
rule from a live one. Guard a lint rule with a test that lints a probe through the real config
(`src/__tests__/type-laundering-guard.test.ts`), with cases that must and must not be flagged —
then sweep every file the linter checks with `calculateConfigForFile` and assert each resolves the
rule exactly as the probe did, and that none is ignored. An eslintrc `overrides` block *replaces* a
rule's options for the files it matches, so a hand-picked set of probe paths only covers the globs
someone thought of: seven paths stayed green while the rule was off for 73 Mission Control tests.

## 2026-09-18 — Correcting a test's input numbers can silently remove what it catches

**Learning:** The kit "corrected" gesture-defects' drifted cell centres from 1.95 cells to exactly
2.0. Every assertion stayed identical and every test stayed green, yet two guard tests stopped
catching a floored snap and a grab offset by a whole cell instead of half: at a whole cell, those
mutations land on the same anchor. The drifted constant had been the stricter one, by accident. No
single aim catches everything either — at 0.75 a floor or an over-subtracted offset moves the shape a
full cell, but a *dropped* offset moves it toward the next cell and still rounds back.
**Action:** When a refactor changes the numbers a test feeds in, even to correct them, identical
assertions are no evidence: run the same mutations against the file before and after. Aim
coordinate tests off-centre on purpose (gesture-defects' `OFF_CENTRE`), and name which suite owns
each mutation that aim cannot see.

## 2026-09-18 — A gesture's window listeners read what changes mid-gesture through a layout-synced ref

**Learning:** The drag's window listeners are subscribed in a passive effect and closed over
`placeShape` and the projection function, both rebuilt on every grid change. They stay stale until
the passive flush, and after a commit from a timer that flush is a separate scheduler callback, so a
render that overruns the ~5ms slice lets a native move run first; the stale ghost it draws stands
until the next move. The gap is narrower than it first looked: a layout-effect `setState` (the
recompute changing the ghost) is synchronous, and it flushes the pending passive effects before the
task ends. So a still finger through a clear was always fine; the real failure was a move onto a
cell that changed while the ghost did not. The first regression tests, and the first write-up,
modelled the still-finger case: when the commit also queued a synchronous update, dispatching from
a parent's layout effect reaches a point no native event can. No test had moved the pointer inside
the gap, and the kit's stable, always-accepting `placeShape` spy hid the `placeShape` half.
**Action:** A listener that spans a gesture (drag, long-press) and consults state that changes
during that gesture reads it through a ref synced in `useLayoutEffect`. A `keydown` handler that is
one flush stale does no harm and needs none of this. Before writing a timing test, check the
scenario can happen with real events: a mid-commit harness proves ordering, not reachability. Test
with a collaborator shaped like production's (new identity per input, real validation).

## 2026-09-20 — A test kit's oracle comes from what is drawn, not from what the code reads

**Learning:** `dragFixtures`' `cellCentre` computed the expected cell with `BOARD_CELL_PITCH` — the
constant `dragGeometry` divides by. Nothing renders with it: `BlocksGrid` lays the board out from
`CELL_DISPLAY_SIZE` and `BOARD_GAP`. So the kit followed the code under test rather than the board
the child sees, and the suites it replaced had been stricter by accident, each with its own literal
`52`. That is a tautological oracle — expected value and code computed the same way, so a wrong
formula agrees with itself — and it is the failure mode a *derived* kit invites, in exchange for the
drift it removes. Mutating the pitch, of 45 drag tests:

| drift | kit shares the constant | kit derives its own |
|---|---|---|
| +1px | 0 red | 0 red |
| half the gap (−2px) | 0 red | 1 red |
| the gap dropped (−4px) | 2 red | 7 red |

**Deriving strictly improves detection, and does not make it complete.** A wrong pitch only shows
once the accumulated error crosses a rounding boundary, so on an 8-cell board a 1px drift is
invisible to both. Whoever wants that caught needs a test that aims far from the board origin (the
lift suite's `BOARD_BOTTOM` aim is the one that does) or one that reads the DOM's own geometry.
**Action:** When consolidating literals into derived constants, ask of each one: does production
*render* with it, or only *compute* with it? Only the first is an honest source for an expected
value; derive the rest from the rendering constants, even when that means restating the arithmetic
the code happens to use. Still open by the same argument:
`useShapeDrag.contract.test.tsx`'s `SNAPPED_FINGER` and `dragGeometry`'s `TOUCH_LIFT_PX` bounds are
both expressed in `BOARD_CELL_PITCH`.

## 2026-09-21 — A synchronous test that times out is slow, not hung, and the first test pays for the file

**Learning:** `RescueSlot.refresh-gate`'s first test (a render and one assertion) timed out at 5s
under CPU contention. It was not a bad test. It was the most expensive *first* test in the suite.
Vitest isolates each file in a fresh worker, so test #0 pays every cold start the file triggers.
Measured with an inspector-profiled probe:
- **The render is dominated by jsdom, not React.** About 60% of rendering `BlocksCanvas` cold is
  jsdom 28's CSS engine (cssstyle, css-tree, @asamuzakjp/css-color) parsing every inline `style`.
  That costs 185ms alone and 680ms in a normal full run, against 60ms / 200ms warm.
- **`getByRole` has a fixed cold start.** Its first call cost ~100ms (370ms in a full run), and
  scoping it to a 6-element subtree cost the same. The price is the role and accessible-name
  machinery warming up, not DOM size.

In a normal run all seven kit suites' #0 sat at 1.1–1.3s. With three runs sharing the machine they
reached 3.3–5.9s, and the one that failed first in the repro was `BlocksCanvas.test.tsx`, which has
no role query at all. Fixing refresh-gate's query alone would only have moved the flake to a
neighbour. Also: Vitest checks a synchronous test's timeout *after* it returns (it cannot interrupt
it), so for sync tests the timeout is a post-hoc speed limit with no hang detection to lose.
**Action:** Remove the avoidable cost: refresh-gate queries `getByText(/refresh/i, { selector:
'button' })` (under 1ms; `selector` keeps the real-`<button>` half of the contract). For the cost
that is inherent (cold canvas render in jsdom), every suite importing `dragTestKit` sets
`vi.setConfig({ testTimeout: CANVAS_SUITE_TIMEOUT_MS })` (15s). `dragTestKit.timeout.test.ts`
enforces it, because a suite that forgets goes green alone and flakes only on a busy machine.
Contended repro (3 concurrent full runs): 9 runs before had 1 kit failure; 12 runs after had 0 kit
failures, and the timeout is what carries that: `useShapeDrag.contract` #0 still took 5836ms, a fail
at the old 5s. The whole run was *not* clean: 2 of the 12 failed in `electron/main_single_instance`
(async `await import('./main')` stalling to exactly 5s, where the timeout really is hang detection;
out of scope, not caused here). Refresh-gate #0 fell from median 3179 to 1449ms, but the after
rounds were lighter (untouched kit suites fell 13-38% too), so not all of that is the query. The
timeout holds only as a top-level `vi.setConfig` declared before the first test: Vitest fixes a
test's timeout when `it()` is collected, so the same line in a `beforeAll`, or below a top-level
`it()`, silently does nothing for that test (the guard checks for both).
To diagnose a timing flake,
rank per-test durations from `--reporter=json` across runs: pass/fail counts at a 1-in-6 flake rate
prove nothing either way. The render cost itself only falls if the inline styles move into CSS
classes, which is the same backlog as the raw-hex ratchet. **Trap when mutation-testing a timeout:**
check the runner's own output, not a hand-rolled JSON filter. Mine reported "0 timed out" while all
45 tests had.

## 2026-09-21 — The E2E suite passed or failed by the time of day

**Learning:** Same commit, same evening: 45 of 45 passed at 18:00, 30 failed from 19:02, 13 at 20:03.
The mission scheduler runs on the wall clock and `MissionOverlay` is mounted on both views, so a
launch inside a mission window (default evening 19:00–20:00) covered the app and every click timed
out. After 20:00 the dev profile still had that mission *running*, resumed from an earlier launch,
so the real-profile specs kept failing. Per-launch profile isolation did not help: a fresh profile
gets the default windows, and `week-display-customization`'s `localStorage.clear()` (added to get rid
of an overlay) put the store back on those defaults, which *started* one. Three non-obvious facts
shaped the fix. (1) Playwright's Electron loader releases the app's `ready` inside
`electron.launch()`, so the first document mounts before any test code. Nothing, not even
`context().clock`, can be installed ahead of it. (2) Writing the blob while the app page is loaded
races the store's debounced 500ms persist. `?lab=1` is store-free but stripped from the production
build E2E runs. Every `file://` document shares one localStorage (verified: a blank page in the
scratchpad read the app's `mc-state-v5`), so a checked-in `blank.html` is a store-free page in the
same window. (3) The scheduler reads `missions[].startsAt/endsAt` and skips a phase whose
`lastCompletedOrFailed*Date` is today. But `SET_SETTINGS` re-derives those windows from
`settings`, and `MCStoreProvider` dispatches it at mount whenever the profile has remote pairing
keys. Seeding only `missions[]` lasts a moment (a review cycle first read that case and missed
it). Moving windows would also have been undone; marking the day concluded is not.
**Action:** Launch only through `e2e/helpers/launchApp.ts` (guarded by
`e2e-launch-chokepoint.test.ts`). It hops to `blank.html`, clears any running mission, and marks
today's missions concluded. That touches 4 fields, needs no HH:MM math, and self-heals at midnight
if a run is killed. On the real profile it puts those fields back on `close()`, and specs take
`test` from `launchApp.ts`, whose teardown closes whatever a failed or timed-out test left open.
A spec that tests missions starts one after launch. To reproduce clock failures on demand, use
`E2E_SIMULATE_MISSION_WINDOW=1`, not the wall clock. It logs one line per launch, because the first
full run with it was indistinguishable, by timing, from a run without it.

## 2026-09-21 — Act on the state change, not on a forecast of it

**Learning:** To stop the Space Rescue refill being planned around lines about to vanish, the deal
was pointed at a forecast of the board with the exploding cells already drained. Two review lenses
independently found what that bought: for up to 1.2s the child held a shape whose only room was the
line still exploding, so it was refused at every position — worst in the last few hundred ms, when
the explode animation had already shrunk those cells to visible holes that still refused. Then the
clear resolved and its meteors could land in the very space the hand was dealt for. The forecast was
right about the lines and wrong about everything the resolution does besides (meteors, satellite
blast, electricity), and the child acted during the gap between promise and reality.

**Action:** when an action depends on a state change that is already scheduled, run it *inside* the
code that performs the change, against the result — not earlier against a prediction. Here: an
emptied slot stays empty while a clear is pending, and the clear's resolve updater deals it against
the board it leaves behind (`refillBank` in `useBlocksGame.ts`). The price is visible and honest (an
empty tray during the explosion); the forecast's price was invisible and felt like the game being
wrong. If that code runs in a state updater, draw its randomness from a seed rolled outside it, the
same way the meteors are.

## 2026-09-21 — A gate is the configs a script *runs*, not the configs that exist

**Learning:** Closing the 2026-09-13 hole took two changes, not one. `tsconfig.test.json` needed its
own `"exclude": []`, and `npm run tsc` had to actually run it: `vitest.config.ts` had pointed its
`typecheck.tsconfig` at that file all along, but only `vitest --typecheck` reads it, and no script
does. A correct config nothing invokes guards nothing. The test config's relaxed
`noUnusedLocals`/`noUnusedParameters` was not load-bearing either: switched back on, it caught five
unused `import React` lines (dead under `jsx: react-jsx`; ESLint misses them because
typescript-eslint counts `React` as used whenever the file has JSX).
**Action:** Guard coverage from both ends: parse the npm script for the configs it runs, then
resolve those configs through `ts.parseJsonConfigFileContent` (handles `extends` exactly as tsc
does, in milliseconds) and assert every `.ts(x)` under the checked roots is in the union
(`src/__tests__/typecheck-coverage.test.ts`). Make the guard fail loudly on a shape it doesn't
model (`tsc -b`), and add a case that fails if the file walk comes back empty, so it can't pass
vacuously. It shares the job with PR 160's `typescript-strict-config.test.ts`, one question each:
that guard *pins* the script and owns strictness and `@ts-nocheck`; this one *parses* the script and
owns coverage. A new tsc step therefore edits the pinned `TSC_SCRIPT` there and nothing here.
The review of that split found the rest, and each one generalises. **Two constants that must agree,
where only one is asserted, is a latent lie**: the pinned script and the hand-written config list
were exactly that, so the list is now derived from the pin by a shared parser
(`helpers/tscScript.ts`). **A coverage guard keyed on a list of source roots cannot see a new
root** — walk the repo and keep an explicit list of what is knowingly unchecked, the way the
ratchets do; a probe `shared/thing.ts` proved the old shape blind. **`skipLibCheck: true` means a
.d.ts is compiled but never checked**, so counting one as covered overstates the gate. And a
source scan must read files the way the compiler does: `readFileSync(f, 'utf8')` decodes neither
a UTF-16 BOM nor strips a UTF-8 one, so a `// @ts-nocheck` in a UTF-16LE file — what Windows
PowerShell 5.1 redirection writes — was honoured by tsc and invisible to the scan until it moved
to `ts.sys.readFile`. Every other source-reading ratchet in `src/__tests__/` still has that blind
spot.

## 2026-09-22 — A stored status with an end time needs a derived "in force now" AND an event at the end

**Learning:** `PrivilegeCard` stores `status: 'suspended'` plus `suspendedUntil`, and nothing in
the app ever flipped the status back. Four readers (`PrivilegeCardButton`, `PrivilegesPanel`,
`GoalPedestal` ×2) trusted the flag, so a 1-day suspension became indefinite and survived every
relaunch. Only `formatSuspendedRemainingTime` read the clock, so the countdown badge disappeared on
time while the red card stayed. The first fix was derivation only ("no new timer"). Review found it
incomplete: a derived value only changes on screen when something re-renders, and nothing did at
the end time. "Use!" stayed locked and a connected phone kept the suspension until an unrelated
dispatch. The same fix also settled lapsed suspensions silently at hydration, which was an
unattributed state change and made a one-off clock jump a permanent lift. And the two readers
parsed the end two ways (`Date.parse(2030)` is a year, `new Date(2030)` is 1970).
**Action:** When state has a time limit: (1) derive "in force now" through ONE predicate that reads
the clock (`isPrivilegeSuspended`), with ONE parser for the end (`parseSuspensionEnd`, string
only); (2) make the end an event: one `setTimeout` to the earliest end (`useSuspensionExpiry`,
armed only while something is pending, clamped to 2^31-1 ms, re-aimed on `system:resume`, and
re-armed rather than dispatched if it fires early) dispatching an attributed action
(`EXPIRE_SUSPENSIONS`, origin `auto`) whose reducer case returns the same state when nothing
lapsed; (3) never rewrite time-derived state at load, let the same event lift it at mount so it
is logged. Pin the raw read structurally (`__tests__/privilege-suspension-boundary.test.ts`). In
a fake-timer test, advance to just before the end in its own `act()`: one big jump lets the
mount's other timers re-render after the end and pass without the fix.

## 2026-09-23 — When the reducer refuses too, the store cannot see an optimistic-UI bug

**Learning:** The rule registry said the locked-drop spring-back was "covered by the component tests
in GlobalBank.test.tsx / GoalPedestal.test.tsx"; neither file performed a drag. A `defence` line is
prose — nothing checks it. And the obvious test would not have caught the bug either: the reducer
refuses `MOVE_TOKEN` while the shield is broken, so with the handler's lock check deleted the store
still reads 3 coins. Only the rendered pile shows the coin that was animated away. Two jsdom traps on
the way: the framer Proxy mock hands Token's `onDragEnd` to React as the DOM `dragend` handler, which
gets no `info`; and jsdom has no `DragEvent`, so `fireEvent.dragEnd(el, { clientX })` loses the point.
**Action:** when a UI guard duplicates a reducer guard, assert what the child sees (rendered count,
spring-back), never only the store, and prove it red by deleting the UI guard alone. Assert on the
release frame as well as after the exit window — "ends up back in the pile" and "never leaves the
pile" are different promises, and only the second is what the child complained about. To drive a
drop, have the mock rebuild `info.point` from the event (`pageX`/`pageY` — that is what Framer's
`extractEventInfo` reports, and jsdom derives them from `clientX`/`clientY`) and dispatch
`new MouseEvent('dragend', …)`; pair every refused drop with an accepted one at the
same point, or a point that misses the target passes the refusal test for the wrong reason. Before
trusting a registry `defence` that names tests, open them — and prefer `guard: [a, b]`, which the
registry asserts exists, over a second file named only in `defence`, which nothing checks.
**What this shape cannot prove:** a mocked gesture supplies the `info` the component reads, so the
suite proves the DECISION given a drop, never that the drop is reachable — deleting `drag` from
`Token.tsx` leaves all 28 green. Reachability of a gesture is E2E's job; say so in the guard's own
`defence` rather than letting the next reader assume the mock covers it.

## 2026-09-23 — A value the reducer can derive must not ride on the action

**Learning:** The reward picker rendered `settings.rewardConfigs[id].targetCount` ("Game 2 ⭐")
while `handleSelectReward` dispatched `REWARD_MAP[id].targetCount` (6), and `SELECT_CASE` stored
whatever cost it was handed. Two reads of "the cost" in one component, and the reducer trusted the
one the child never saw: every parent-set cost was displayed and never charged. The picker also
hid disabled rewards, but the reducer never checked, so the refusal existed only in the UI.
**Action:** When an action carries a number the reducer could compute from state (a cost, a
target, a limit), drop it from the action type and compute it in the reducer through the same
function the UI renders with (`rewardCost` / `canSelectReward` in `rewardCatalogue.ts`). tsc then
flags every caller still sending it. Apply the refusal predicate in `activityLog.ts` too, so a
refused selection writes no log line.

## 2026-09-23 — A capped grant must decide the grant before it spends the progress

**Learning:** At the 5-token cap the mood gauge wrapped from 99.95 % to about 0.1 % with no log
line. `applyBehaviorSync` ran `progress % 100` first and applied `Math.min(MAX_GAME_TOKENS, …)`
second, so the progress paid for a token the cap then refused. The 2026-08-25 review found the mood
half of this (the reset is now gated on a real grant) and missed the progress half in the same
block. Two sibling writers, the mission bonus and `ADJUST_BEHAVIOR_PROGRESS`, had their own copies
of the rule, with the same wrap and an ungated mood reset.
**Action:** A threshold rule with a cap lives in one function (`moveGauge` in `moodGauge.ts`). It
computes `granted` against the cap first and subtracts only `granted × threshold`. Route *every*
writer of the field through it, not just the ones that grant (the first pass missed whining and
the missed-mission penalty), and pin it with a source-reading guard, since a new writer is never
covered by an existing behavioural test. "Room under the cap" must count what can come back: a
Quick-Game goal holds a token that a trash refunds, and ignoring it let a held gauge pay into that
gap and the refund get clamped away. And a function that now does arithmetic on a value it used to
only compare must refuse NaN: `NaN >= 100` is false, but `5 + NaN` is a corrupted balance. The same "room" must be the one check for *every* adder: the gauge got the Quick-Game
reservation first and the parent's grant kept a raw `gameTokens >= 5`, so pick → grant → trash still
lost the coin (`gameTokenRoom`, pinned by the same guard). And every "cannot move" state needs its
own same-object early return ahead of the gap re-anchor: held full at the cap, and its mirror, empty
under a negative mood, which had churned a new state every minute on `main`. A state that is "full and waiting" must also
be an early return that keeps the anchor. If it isn't, the 3-minute gap re-anchor allocates a new
state every few minutes, all day. Test that by ticking past that horizon and asserting the same
reference.

## 2026-09-23 — A pinned command sees a flag removed, never one added; and `it.runIf` reads its condition too early

**Learning:** Closing the last hole in the tsc gate (the root `*.config.ts` files, PR 176) produced
two guards that read stronger than they were. First, `typescript-strict-config` pins the command as
a string, so any edit must touch two lines — but equality only catches a flag being *taken away*.
Appending `--noCheck` to both `scripts.tsc` and `TSC_SCRIPT` left every guard green while
`npm run tsc` exited 0 on a real TS2322: the whole gate off, nothing red. The fix was not another
pin but reading each step's *effective* options — the config file's options with the step's flags
over the top, which is the precedence tsc itself applies — and asserting on those. Second, the new
walk test gated its central case with `it.runIf(linkable)`, where `linkable` is set in `beforeAll`.
Vitest evaluates a `runIf`/`skipIf` condition while it *collects* the file, which is before any
hook has run, so the case always ran; on a machine that refuses symlinks it would have passed with
no link present. A warning printed "SKIPPED" next to a green check. Third, the first spelling of
"the root configs are typed against Node" read `options.lib ?? []` and `.not.toContain('lib.dom')`
— which passes when `lib` is *deleted*, the exact mutation it existed to catch, because an absent
`lib` is `undefined` rather than the materialised default.
**Action:** When a guard models a command, assert on the options the command resolves to, not on
its spelling. When a case must be conditional, skip at run time (`ctx.skip()`), never with
`it.runIf` on a value a hook assigns. And when an assertion means "this setting is present and
says X", make absence fail first (`expect(value).toBeDefined()`), because `?? []` turns a deleted
setting into a pass. Every one of these was found by running the mutation, not by reading: an
assertion nobody has watched fail is a guess about what it checks.

## 2026-09-23 — `git add -A` after `reset --soft origin/main` reverts whatever landed in between

**Learning:** Squashing PR 176 with `git reset --soft origin/main && git add -A && git commit`
silently reverted five commits that were already on main (the Monday-anchor tests, the locked-coin
-drop tests in GlobalBank and GoalPedestal, a Settings hint, a spec, changelog and journal
entries). All 1413 tests stayed green, because deleting somebody else's tests removes the very
things that would have failed, and the ratchets only object to files getting *worse*. The mechanism
is worktree-specific and easy to miss: every worktree of this repo shares one `.git`, so
`origin/main` moves under you whenever any other session fetches. The reset moved HEAD and the
index to that newer main while the working tree still held the older one, and `add -A` faithfully
recorded the difference — a revert — as if it were my change. It survived my own gates, a
three-lens review and a PR write-up, and was caught only by an independent reviewer diffing the
branch against main. The rebuild hit the same trap a second time: `origin/main` advanced again
*during* the rebuild, so the tree briefly mixed two mains.
**Action:** Never build a commit from a base you read more than once. Pin it — `MAIN=$(git rev-parse
origin/main)` — and use `$MAIN` for the reset, the diff and the proof. Prefer `git rebase
origin/main` (which replays diffs) over reset+`add -A` (which replays a tree). Before pushing a
squash, run `git diff --stat <base>...HEAD` and read the file list: it must contain only files you
meant to touch, and a deletion count in someone else's file is the signature of this bug. A green
suite is not evidence here — that is exactly what makes it dangerous.

## 2026-09-27 — A forgiving API's swallowed failure looks like an answer to its next consumer

**Learning:** The School Bag reads school days through `data:events`, which was built for the
Calendar view and forgives everything: a failing calendar becomes `[]`, the holiday feed down becomes
`[]`, signed out becomes `[]`, and the statutory holidays come from an in-memory cache. For a view
that is fine — it redraws in five minutes. For a consumer that *persists* the answer it is not: offline,
the answer was "holidays only", non-empty, and it overwrote the stored Pro-D days. Three independent
review lenses found it; the first implementation had guarded only the fully-empty case. The fix was
at the source — an opt-in `{ strict: true }` third argument on the same channel, under which every
forgiven failure throws (and a paged answer is followed to its last page, at most 10, never cut at
the first) — not a renderer-side guess about
which lists "look" failed. Two siblings from the same change: hydration rebuilt each checklist from
the defaults, so an injected task (Cream, and now School Bag) vanished on a restart mid-mission; and a
weekday-dependent feature made every test that starts a mission on the real clock weekday-dependent
(a fixed task-id list passed on Saturday and failed on Monday).
**Action:** When a second consumer reuses an API, ask what the API does on failure and whether the
new consumer can tell failure from an answer. When a feature depends on the date, grep the suite for
tests that act on the real clock and assert on what the feature changes. Verify a layout claim in the
built app at the real widths (1366/1280): the bag pushed "Whining?" off a 1366 screen and no unit test
can see that.

## 2026-09-28 — A fallback is for reading; never write it back

**Learning:** `store.get()` answered "config.json is missing" and "config.json is there but I could
not read it" with the same defaults. Harmless for a reader (the calendar shows `primary` for a
moment), destructive for every read-modify-write: at startup the remote bridge saw "no pairing" in
the defaults and saved defaults + a new pairing over the real file, wiping the calendar selection,
the settings and the phone pairing (reproduced against the built app with a half-written file). The
same defaults turned an authorization check into `undefined === undefined`, so a remote action sent
without a key matched while the read was failing. Three details carry the fix. Classify "absent" by
`ENOENT` from the read itself: `existsSync` also answers false for a file it may not access, which
would call a present file absent. Re-read at write time and refuse there, in the one writer, not in
each caller: the lock can appear between a caller's read and its write (a case in
`remote-bridge.config-read.test.ts`). Log the errno code, never the error: the `JSON.parse` message
quotes about ten characters around the bad token, and this file holds the pairing key. One surprise
from the real binary: on Windows an exclusive lock blocked the write as well, so the locked case lost
no data, but the bridge then joined a room it had never saved, which leaves the phone just as
unpaired. A write that fails has to count as a failure for whatever the caller does next.
**Action:** A read that can fall back to defaults says so in its return type
(`loaded | absent | unreadable`), and the single writer is the thing that refuses. Never write back a
value that a fallback may have produced. Guarded by `src/__tests__/config-writer-boundary.test.ts`.

**Follow-up the same day (code review of PR 182):** the first fix refused *every* unreadable file,
which traded one failure for another: a crash mid-write (plain `writeFileSync` truncates first), an
empty file, or a UTF-8 BOM from a PowerShell 5.1 hand repair left the app on defaults for good, with
the remote offline and Settings unable to save. The distinction that settles it is the error's
*kind*, not "readable or not": a read that throws with an errno is transient (someone holds the
file) — refuse and retry; content that read fine but will never parse is permanent — move it aside
(`config.json.corrupt-<time>`, bytes kept) and carry on as absent. Write through a temp file +
rename so the app cannot produce a half-written file itself; the rename retry is synchronous
(`Atomics.wait`) because it runs on the main thread, so it is bounded at ~140 ms. Two more lessons:
a component that re-reads a secret per message turns any mid-session read failure into a silent
outage while its status still says "connected" — keep what you joined with; and a dialog that edits
a stored object must not offer Save until *that object* has loaded — `Promise.all` let a failing
calendar list leave the dialog on its placeholder, and Save wiped the saved selections.

## 2026-09-29 — A focus ring needs room, and Framer repaints only the values it animates

**Learning:** Traps from making every Mission Control Settings field show keyboard focus (`.mc-field`
in `mc.css`). (1) An inline `outline` (or any `outline*` property) beats any stylesheet rule,
`:focus-visible` included, so it has to be removed, not overridden. (2) A ring drawn outside the
field (2px offset + 2px width) is cut by an `overflow: hidden` ancestor sitting flush with it: the
cream-task section in `MCSettingsOverlay.tsx` kept `overflow: hidden` after its height animation.
jsdom and a computed-style check both said "solid violet"; only a screenshot showed the cut.
(3) Framer Motion 12 repaints only values it animates: with `overflow` in `initial` and
`transitionEnd` but not in `animate`, the end value was stored and never painted, so the section
stayed `hidden` in most opens. I first blamed the hidden E2E window ("headless never runs Framer
animations"). That was wrong: the Cancel/Save specs pass only because exit animations finish
headless, and the fixed build passes the clip check headless. A stale inline style misled me.
(4) Chromium matches `:focus-visible` on a click for typing fields and `<select>`, and its own ring
is drawn only on `:focus-visible`, so `:focus:not(:focus-visible) { outline: none }` does nothing.
(5) A regex CSS reader that splits on `{}` takes the `/* */` comment above a rule into its selector.
**Action:** For a value set at the end of a Framer animation, put it in `animate` too
(`animate={{ ..., overflow: 'hidden', transitionEnd: { overflow: 'visible' } }}`), and test it
with the real framer-motion in jsdom (no Proxy mock): read the element's style ~1 s after opening.
Check a ring has room with the `clippedBy` helper in `e2e/mc-settings.spec.ts`, not only the
computed outline. Post-animation E2E checks run in the default headless run; when one fails only
there, suspect the code before the window.

## 2026-10-02 — A screen-sized panel that clips hides a layout bug from every jsdom test

**Learning:** Space Rescue's panel is `calc(100vh - 16px)` with `overflow: hidden`, and `.mc-root`
is `100vh` with `overflow: hidden`. Neither ever scrolls, so content that does not fit is simply
cut, silently. On the child's real screen (1920x1080 at 150 % = 1280x720 CSS px) the tray showed
13–41 % of each shape and Phone Games was off screen, since at least v0.0.42, with every unit test
green: jsdom has no layout. Three traps found while fixing it. (1) The privilege row was
`flexWrap: 'wrap'`, so a width problem (5 cards need 335 px, the column had 323) became a height
problem in another place. (2) The E2E window is never shown, and a hidden Electron window draws
about **2 frames a second** whatever you pass (`setBackgroundThrottling(false)`,
`--disable-renderer-backgrounding`, `--disable-backgrounding-occluded-windows`: all 2 fps, measured).
Every Playwright actionability wait and every `mouse.move` step waits for a frame, so a spec with
five clicks and a 12-step drag took 47–60 s per test and timed out. (3) In that window a Framer
entrance holds its first frame for about 2 s, then jumps to the end: the column-3 cards sat at
`translateY(10px)` and measured 55 % visible where the settled card is 72 %. A "has it stopped
moving" poll passes during the hold, and comparing `getBoundingClientRect().width` with
`offsetWidth` (my first fix) cannot see a translate at all, so the Settings Save button was being
measured ~41 px above where it rests.
**Action:** Check a fit at the real target sizes in the built app: `launchMC(dir, { args:
['--force-device-scale-factor=…'], contentSize })`, and a "visible fraction" clipped by the
viewport and every non-`visible` overflow ancestor (`e2e/mc-layout-fit.spec.ts`). Switch layouts
with a CSS media query (`styles/mc-short-screens.css`, thresholds measured and stated there once),
not a resize listener, and put both the base and the short-screen rules of a switched element in
classes: an inline style beats the media query. In a hidden-window spec whose subject is layout,
`dispatchEvent('click')` and use few pointer steps, and before measuring wait until **no ancestor
of the element has a computed `transform` other than `none`** (the spec's `settled`).

## 2026-10-04 — Keep display settings out of the data layer; "empty while loading" is not "first load"

**Learning:** The events request was shaped by the week start, a display setting: its range and cache
key followed it. The Dashboard asked before it had read the settings, with the hook's `'sunday'`
default while the week on screen used `'today'` (two defaults for the same `undefined`); the
settings then changed the key, the miss emptied the event list, and the full-screen spinner, keyed on
`loading && events.length === 0`, covered the week twice per launch and on Next Week into a new
month. The same coupling hid two older gaps: the request ended at the start of its last day (Google's
`timeMax` is exclusive), and in 'today' mode it was aligned on another weekday than the month grid.
The settings were also read last, in one `try` with tasks and weather (S1). A review then found that
the in-flight de-dup silently dropped the refetch Save and reconnect relied on.
**Action:** Request data by a key the display cannot change (a month with margins), and prove
coverage with a sweep through the same functions the view calls (`useCalendarData.range.test.ts`).
Resolve an optional setting in one place and take it without defaults downstream. Read the
configuration before any request it shapes, gate on "answered", not "succeeded", and after Save use
what was saved instead of reading the file again. Key a full-screen loader on "nothing shown yet",
never on an empty list. A forced refetch needs its own identity (a generation) in the de-dup and in
which answer may win; overlapping loads need the same. The caller states the visible period; a hook
that infers it from the last call lets any other call take over the screen.

## 2026-10-05 — "Which day is done" comes from the occurrence, not the clock at the outcome

**Learning:** `lastCompletedOrFailedEveningDate` was `getLocalDateString(outcome instant)`, and the
scheduler compared it with *today*. Both halves agree on every daytime window, so the suite never saw
that they answer different questions: an evening 23:30–00:30 that ended at 00:30 marked the next
day's evening done, and it never started, silently (requirements had listed it as an "open
follow-up" for weeks). The run's start had a trap of its own: `startedAt` moves with a full Reset (a
second attempt at the *same* occurrence), so the start that names the occurrence is `lastActiveAt`,
which during a run still holds its start stamp. The same review found a refusal predicate that left an
action out on a premise ("the phone only sends plain Reset for the running mission") that the phone's
own code contradicts: it picks the phase from a broadcast that may be stale.
**Action:** A date that identifies an occurrence is decided when the run STARTS and stored on it
(`occurrenceDate`), never re-derived at the outcome: the first fix re-derived it from the window at
the outcome, and review found three ways the window or the start moved under it (a Settings save
mid-run, the scheduler's 5 min late-fire tolerance, a DST night). Every reader compares against the
*occurrence's* day, not `today` (`outcome-date-boundary.test.ts`). Likewise a limit measured "from
the run" (the +/- cap) takes the run's own stored length, not the current Settings. And an end that
was only noticed late (the app closed) is stamped at its due end, or the next window reads as run.
When a refusal excludes an action "because the client never sends it that way", read the client's
code for where it gets the target, and assume it can be stale.

## 2026-10-06 — A cached view needs "could not answer" kept apart from "answered nothing"

**Learning:** The second time a forgiving read's swallowed failure looked like an answer (after
2026-09-27). The Calendar's per-month cache stored whatever `data:events` returned, and the
forgiving read returned `[]` per failed calendar, so one offline 5-minute refresh blanked the week
until a later one worked. The renderer already kept its data on a *thrown* read; the fault was at the
source. Not every failure can throw, though: a calendar the user can no longer see would then freeze
the whole view for good. The split is the error's kind, as for `config.json`: no HTTP answer (gaxios
error with `config` and no `response`; a timeout has no `code` at all, so an errno allowlist misses
it), 408/429/5xx and a 403 rate-limit reason are transient and fail the read; any other status is
permanent and is skipped (`electron/google-unreachable.ts`). An error that is not a request (the auth
library's "No refresh token is set.") keeps the old path, so signed-out stays `[]`.
**Action:** Before a reader caches or persists an answer, ask what the source returns when it could
not answer. Classify by kind at the source, with real error shapes in the tests (authTestKit's
`realGoogleError`), not by guessing which lists "look" empty in the consumer. Check which *other*
inputs ride the same answer (here the holiday feed): an outage of a third-party extra should not
freeze the primary data, and a per-process cache may already make it harmless.

## 2026-10-06 — One decision, asked by the reducer and by the log

**Learning:** `createLogEntry` describes an action before the reducer applies it, so every case
that can be refused, clamped or turned into a no-op is a second copy of the reducer's rule. The
copies drifted: a phone ➖ logged "Point earned for Recycling" while the count went down, presses
the reducer ignored still wrote lines, and the Claim paid whatever the count (a double tap on the
fading button paid twice; nothing in the log or the reducer asked whether the task was complete).
**Action:** Put the rule in one pure function beside the reducer, taking `(state, action)` and
returning what really happens (the new value and the line's words) or `null` for a refusal or a
no-op. The reducer case returns `state` itself on `null`; the log case returns `null` on `null`.
Instances: `adjustedMissionEnd` (`missionEndAdjust.ts`), `isStaleMissionAction`,
`responsibilityPointChange` (`responsibilityPoint.ts`), `responsibilityClaim`
(`responsibilityClaim.ts`); `canSelectReward` is the older predicate-only form. Pin it with a
structural check that BOTH files call `fn(state, action)` in code, read by the TypeScript parser
(`store/__tests__/decisionCalls.ts`): a regex over the text was satisfied by the call left in a
comment. A number the decision can read from state (a reward, a cost) stays off the action
(2026-09-23 above). And a UI that hides a button is not a refusal: a button that animates out
keeps its handler until it unmounts, so the decision must refuse the second press itself.

## 2026-10-06 — A view switch unmounts the cache with the view

**Learning:** `App.tsx` swaps the Calendar and Mission Control, so every switch threw away the
Calendar's month cache, tasks and weather, and each return (the 5-minute auto-return makes it many a
day) was a launch: "Loading...", the full-screen spinner, and offline an empty week. Keeping the view
mounted but hidden would have kept its window listeners and 5-minute refresh running under Mission
Control. The fix lifts only the data into an owner above the switch (`features/calendar-session`),
the "global listeners mount at global scope" rule applied to state. A lifted cache outlives the
remount that used to clear it on a sign-in, so it needs its own account boundary: the owner hears
`auth:success` / `auth:signed-out` itself (the view that normally hears them is not mounted on the
other view), and each consumer writes through a ticket taken at mount that a sign-in or sign-out
invalidates, so a Dashboard still mounted from before cannot write the old account back.
**Action:** Before keying a component to "start over", list what lives in the subtree that a view
switch also unmounts. When state must survive the switch, lift the data, not the component; give the
lifted state the same lifetime boundaries the remount gave it (sign-in, sign-out, relaunch) and test
each from both views.

## 2026-10-06 — A stale phone card names its target: refuse by action, not by button

**Learning:** The phone draws each mission card from its last broadcast and names the mission in
every action it sends. `isStaleMissionAction` refused a stale Stop first (commit fe4ca8c,
2026-09-28; the full Reset the same day, 638190c); PR 193 added the plain Reset and +/- but left the same card's "Whining?" and
task taps out as "a product call"; an un-mark behind the Stop then
marked whining (−10 for a +2) and a Cream tap counted twice. The audit that settled it was cheap:
list every sender of the action (desktop UI, scheduler, phone, tests) and when each can fire. None
named a mission that was not running, except a card still animating out.
**Action:** When one action of a card is found stale-prone, audit every action that card sends in the
same change, and refuse through the one predicate. A UI that flashes feedback before dispatching
(TaskCard's burst) asks that predicate first; it reads the last rendered state, so a tap landing
after a Stop but before the next render (a few ms) can still flash. Tests that dispatched the action on an idle state were
fixtures, not flows: start the mission in them rather than exempting the idle case.

## 2026-10-07 — An outcome that is logged before its run ends needs the other outcome to ask

**Learning:** A mission run has two outcomes, a miss and a completion, and two writers decide them
at different moments: the overlay's timer logs the miss the second the run ends (`loggedTimeoutAt`),
but the scheduler ends the run only at its next 15 s tick. The completion path asked only "is the
run active", so a task finished in that gap auto-collected: one run, charged a miss and paid as
completed (PR 197 review). The idempotency guard of each outcome looked at its own stamp, never at
the other's.
**Action:** When an outcome is recorded before the state that hides its run (the overlay, the
`active` flag) catches up, every other outcome of that run must ask the recorded one: put it in the
shared decision (`completableRun`, `store/missionCompletion.ts`), and gate the UI's celebration on
the same decision, not on "every task done", or it celebrates a payout the reducer then refuses.

## 2026-11-08 — A debounced write needs a pagehide flush, and then nothing else may write in the live page

**Learning:** Mission Control's localStorage save (500 ms) and audit lines (1 s) are debounced, and a
window close or a quit (the updater's `quitAndInstall` included) unmounts nothing, so an unmount
flush never runs and the last change was lost on every version (PR 204). Writing on `pagehide` fixed
it, and immediately broke 7 E2E specs: they wrote a seed into the live page's localStorage and then
reloaded, and the old page's pagehide save wrote the store's state over the seed. Two traps hid the
bug from the first E2E attempt: Playwright's `app.close()` with `screenshot: 'on'` keeps the page
alive ~2.8 s (every debounce fires), and a "kill after quit" test passes as a copy of the quit test
whenever the app exits before the kill.
**Action:** Any debounced persist gets a `pagehide` flush through the same function as its timer, with
the latest value recorded at commit (layout effect), not a frame later. Seed storage only from
blank.html (`leaveApp` in `e2e/helpers/mcApp.ts`), never in the running app. A close-timing E2E
stops the app from its main process, asserts the tap-to-quit time, and asserts the kill landed
(exit code), or it proves nothing.

## 2026-11-13 — Removing a manual trigger does not remove the scheduler path a Settings save re-arms

**Learning:** PR 206 removed MC Settings' "▶ Start" so a child could not give themselves a paid retry, and its action-literal boundary pinned every `SET_ACTIVE_MISSION` sender. The abuse review still found a fresh attempt from the desktop. Saving a new start time for the RUNNING mission (`SET_SETTINGS` in `mcReducer.ts`) ends it with no outcome, and `stampMissionActivity` stamps `lastActiveAt` before the new time. `occurrenceHandled` (`useMissionScheduler.ts`) then reads the occurrence at the new time as not run, and the scheduler starts it with a full timer, repeatably. A per-file literal guard cannot see this, because the start is sent by the scheduler, a legitimate sender. After a miss is LOGGED, `lastCompletedOrFailed*Date` holds same-day retimes; the gap is the running mission, plus a new start time just after midnight for an overnight phase.
**Action:** When closing a "child must not start X" path, trace every route into the scheduler's `occurrenceHandled`, not only the files that name the action: Settings saves (time, duration), relaunch, midnight and clock change. Run a throwaway scenario against the real scheduler (`schedulerTestKit.renderLiveScheduler`) for each. Record what stays open in CLAUDE.md as a known gap; do not let the docs claim "only the phone".
Closed the same day: the save is stamped (`startsAtChangedAt`, derived in `stampMissionActivity` from the `startsAt` transition, at the run's own end instant), and the scheduler asks `retimedOntoItsRun` (now `store/occurrenceHandled.ts`). No stamp-free rule could do it: on saved state, a run ended by a retime looks exactly like a phone run stopped before its window, which the 2026-09-22 decision lets the scheduled start follow. Trap hit on the way: giving a raw action a `timestamp` to get "one instant" switches on the reducer's behaviour sync (dozens of same-reference tests went red), so derive both stamps from the one `instant` the wrapper already has.
The review of that fix proved three more holes, and they share one lesson: decide WHAT a save covers when the save happens, because only then is the old start time known. (1) Reading "which occurrence is the run's" with the hand-start rule never looked a day ahead, so a running 23:30 evening moved at 23:50 to 00:10 started again at 00:10; the read is now two-sided, the nearer of the next start and the previous window's end, in real time (`nearerToStartOf`, `missionOccurrence.ts`), covering one occurrence ahead at most. (2) "The run's stored day" covered the whole day after ANY save, even one following a phone run that ended before its window, so the save now stamps only when the run covered its occurrence at the old time (`saveKeepsRun`, asked by the reducer wrapper with the same `occurrenceHandled` the scheduler uses, which is why that function moved out of the hook into the store). (3) A save made with the clock set back was stamped before the run, so the stamp is now max(instant, lastActiveAt). Known gap, not contorted away: a move made hours later to the early hours of the next day is weighed the same way. DST tests far from the middle of a gap pass under wall-clock sums too; put one within an hour of it on each night, or the "real time" claim is unproven.

## 2026-11-15 — A Settings save was also a start on demand; a stamp that records no run must not feed the run question

**Learning:** after PR 207 one desktop start path remained: a mission that had NOT run could be saved to a start time a minute ago (or lengthened so a window closed unseen reopened), and the scheduler, finding the window open and unrun, started it with a full timer. The 2026-11-13 stamp could not cover it: `startsAtChangedAt` is stamped only when the run covered its occurrence at the old time, and its reader covers the run's whole day, so a never-run mission fits none of it. `savedIntoWindows` (one entry per window a save opened, by its start: `{ savedAt, windowStart }`) is written by the same one writer (`stampMissionActivity`) from the `missions` transition, only when the save OPENS a window that was not open at that start before (`openedWindow`, so a window already open and pending behind another running mission, merely lengthened, still starts), and `occurrenceHandled` covers exactly the window that starts there (`savedIntoItsWindow`; an earlier closed window keeps its "skipped" line).
**Trap:** `saveKeepsRun` asks "did a run cover this occurrence", and it called `occurrenceHandled`. The new clause fed it: a phone run, a save into an open window, then a second save moving the start ahead was stamped as a kept run and `retimedOntoItsRun` then suppressed the future start for the whole day. A stamp that records no run must stay out of every "did a run happen" read: the run-based clauses are `ranOrConcluded`, and `occurrenceHandled` is that plus the stamps.
**Action:** test fixtures that set a window up by dispatching SET_SETTINGS at the test's own clock count as a save made inside the window (4 overnight/DST tests went red for that reason, not a regression), and a timestamp-less fixture is wall-clock dependent: `schedulerTestKit` saves at `SAVED_LONG_AGO`. When a rule keys on "when the save was made", every fixture that saves has a clock.
**The log line (owner: "add the line", 2026-11-16).** The covered window was a silent skip (no start, no miss, no "skipped" line, nothing at the save), found by two review lenses independently. The save writes one attributed line (`store/savedIntoWindowLog.ts`, asked by `createLogEntry`), worded "its 19:00 window was open when Settings was saved": the save is what opened the window, so "was already open" was false. Four lessons from its reviews. (1) When a rule turns an action into a refusal, decide the log line from the SAME question the state change asks (`openedWindow`, shared with the stamp writer), never from the stored list (a save that covers a window again leaves the list unchanged: 06:59, 07:01, 06:59 at one instant wrote no line) and never from a second derivation. A fuzz that compared the line with the stamp could not see that the line and the scheduler disagreed; compare with what the scheduler decides. (2) A derived log line states a fact, so it needs the fact's own condition ("did not run", `ranOrConcluded`), not only the state change's condition ("was stamped"): a completed evening that was only lengthened was logged "not started". (3) Decide the fact from the state the reducer produces, not the state before the save (a start moved onto a phone-stopped run was logged "not started" though the retime rule counted that run), with a cheap superset check first so a save that cannot open a window costs no reducer pass; the "costs no reducer pass" tests, with a window open, hold that. Every log test that saves passes an explicit `timestamp`, since a save whose instant falls in a default window writes the line. (4) Write a known gap's condition from the smallest case that reproduces it: the docs said "overlapping windows only" for a gap that needs only a running mission started by the phone outside its own window.
**Decide at the save, store the decision.** Two decisions, the retime rule's occurrence ahead (`nearerToStartOf` weighs the window behind) and "was the save made before this window closed", were once re-derived at READ time from the CURRENT length, so any later length-only save flipped them: it released a start held back after a miss (a fresh full-timer attempt), held back a start that was due, and made a wake report a covered window as skipped. A patch for one direction of that fault (an extra clause that uncovered windows) hid the deeper one. They are now decided at the save and stored (`retimeCoversDay`, written with every `startsAtChangedAt`; `savedIntoWindows`), and `occurrenceHandled` reads no length. A stored decision is only as stable as its inputs: the window behind is as long as the run was (`baseDurationMins`), and a later move for the same run that leaves the occurrence ahead at the same instant keeps the decision (`aheadDecision`; on the spring-forward night 02:40 does not exist and reads as 03:40). Lesson: a rule whose answer depends on a setting stores the answer made with the setting of that moment, or every later edit of the setting reopens it; prove it with a property over random histories through the real reducer (`occurrenceHandled.duration-property.test.ts`), which a fuzz of one action against one predicate cannot see.
**Storing and loading it.** A field added without a version bump needs a hydration rule for the profiles that lack it (PR 207's stamp had no decision: an absent one is decided once at load as PR 207 read it, a damaged one reads as none and the scheduled start goes ahead). Keep a stamp only in the form the writer produces (`isPastInstant`: `Date.parse` rolls '2026-02-30' over to 2 March; a stored day is checked by round trip, a run's `occurrenceDate` only by its shape, or a phone start at 00:30 marked that day's evening done before it ran). Prune by what is still looked at, never by a count or by an age measured with a clock that can be wrong: a mission keeps the windows of its four latest local days, 64 at most, the one just opened always, and hydration applies the same rule. Keep the earliest save of a window, and a later start move made with the clock ahead must not write a stamp in the future over the first save's. A run's length is any real length of at least one second in whole seconds (above zero let 5e-324 through the +/- cap). Time a load test on the real clock: the faked `performance.now` measured a 2.1 s load as 0 ms.
**Guards.** A guard that trusts a name (`timestamp: SAVED_LONG_AGO`) needs the value behind the name pinned, and a classifier that accepts "anything but the bad text" passes `undefined` and a `const` of the bad value: accept only the good forms (`chosenInstant` in `settings-fixture-clock-boundary.test.ts`, which also refuses a spread after the `timestamp`, since the spread can set it back to undefined). A hydration test with two bad fields in one entry hides a weakened check on either, and a bad entry that shares a good entry's start is hidden by the writer's one-entry-per-start rule: pin one bad field per entry and give each bad entry a start of its own.

## 2026-11-29 — A rule that suppresses a future automatic action must leave a trace; a guard on who writes a field reads the syntax tree

**Learning:** the review of the final head of PR 209 found the retime rule (2026-11-13) skips the next occurrence silently: an evening completed at 19:30 and moved at 20:00 to 06:00 never starts at 06:00 the next day, with no start, no miss, no "skipped" line and nothing at the save. Every earlier round had added a trace for the window a save OPENED; the occurrence a save HOLDS BACK was the same kind of skip and had none. Owner decision 2026-11-29: the rule stays and the save says so (`store/retimeCoverLog.ts`: the covered day the save leaves in force is new, its occurrence has not closed, and no run handled it, `runHandled`). Lesson: when a rule stores a decision that suppresses a future automatic action, the same change writes the human-visible trace (a log line). "Silent by design" needs an owner decision; it is not a default. When one such rule gets its trace, list every other place the same stamps suppress something and ask the same question.
**Trap:** a mutation of the "no run handled" clause was red in 0 cases at first: the occurrence the stored day names starts after the run's last activity, and a save that moves the running mission's start ends it, so only an outcome dated on that day (made under a clock running ahead) handles it, and no case built that. A clause no case reaches needs a case made for it, found by mutating the clause. Structure: `retime-cover-log-boundary.test.ts` pins that no reducer case but `SET_SETTINGS` moves a start time, because a phone "move start" action would stamp a covered day the log never reports with every behavioural test green; `retimeCoverLog.property.test.ts` compares the line with the scheduler's own answer (put the stamps back as they were before the save and ask whether the occurrence would start), not with the stamp.
**Guard lesson:** `activity-stamp-boundary.test.ts` matched write syntax with a regexp that read only `f:`, `.f =`, `['f'] =`, `delete` and `f, ...`, and four edits to `freshAttempt` stayed green: a shorthand property, a bare field name, `??=` and `splice` on the array. A guard on who writes a field reads the syntax tree (shorthand, any assignment operator, `delete`, destructuring, array mutators) and records in its header the forms it does not follow (aliases, `Object.assign`, `Object.defineProperty`).

**A gate checked only when something opens does not end what is already open (2026-11-26).** The quick-game window was judged in `handleQuickGameOpen` and in `START_GAME`; nothing ended a game that was open when a mission started, and every game overlay (`z-[1000]`, a Tailwind class, so a grep for `zIndex` misses Snake and Fruit Merge) covers the mission banner (`z-100`). Fix: derive a `gameShowing` flag in `useQuickGameSession` (open AND no mission) that every overlay's `open` is built from, plus one idempotent effect that ends the session; `game-under-mission-boundary.test.ts` reads `MissionControl.tsx` so a new game copying a neighbour's `open={state.snakeGameActive && ...}` fails. When a rule is a window, ask who closes what is already open inside it.
Review of that fix (2026-11-29): (1) an announcement card must not cover what it announces: the first version was full-screen, opaque and z 1200, over the mission banner (z 100) it was there to reveal; it is now translucent at z 90, bottom-aligned, with a 0.7 s tap grace so the child's next game tap does not dismiss it unread. (2) A test that mounts with the trigger already true never sees the transition, and `rerender()` does not re-run an effect whose deps did not change, so an "idempotent" test there proved nothing; drive the real store (`useQuickGameSession.lifecycle.test.tsx`) and put the double-run under `StrictMode` (only a MOUNT runs an effect twice). (3) Considered and not taken: clearing `snakeGameActive` in the reducer's `SET_ACTIVE_MISSION` would make the invalid state unrepresentable and retire `gameShowing` and its regex guard, but the hook would still need to see the transition for its log line and card; worth doing if a second path ever starts a mission while `MCLayout` is unmounted.
