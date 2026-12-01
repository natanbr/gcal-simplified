# Microbe Patrol — design (2026-11-26)

Theme chosen by the owner: **Microbe Patrol** (art: `docs/tasks/space-invaders/mockups/theme-microbe-patrol.svg`).
Requirements: `brief.md`. Shared data contract: `src/mission-control/games/invaders/types.ts`.
Game id `invaders`, folder `src/mission-control/games/invaders/`, selector title "🦠 Microbe Patrol".

**Partly superseded (2026-11-28)** by [design-v2-weapons.md](design-v2-weapons.md) (weapons v2 and flight paths,
built in WP1-WP5). Where the two disagree, that document wins. The rows marked *Superseded* below say where to look.

## Decisions made by the architect (owner delegated "the rest")

| Topic | Decision |
|---|---|
| Play field | Portrait 600×800 logical px, centred in the game window, scaled to fit. Fixed 60 Hz simulation step, rendering once per animation frame. |
| Controls | Left/right only. Keyboard ←/→ and A/D (held). Touch display: hold the left or right half of the play field. No fire button: every weapon auto-fires. "Phone" over the remote channel is **not** built (latency and dropped presses); see Open points. |
| Lives | 3. A life is lost when a bomb or an invader touches the ship, or the formation reaches the ship's row. 2 s of invulnerability after a hit. |
| Another round | When the last life is lost the game stops on a "Another round?" screen. A continue quiz of up to 4 questions: 3 right on the first try buys another round (3 lives, same level, upgrades and score kept). 2 wrong ends the quiz early as failed; the player can try again (new questions) or press Done. |
| Upgrade pickup | *Superseded: carriers drop capsules (design-v2-weapons.md section 6); there is no timed capsule.* ~~A capsule falls from the top every 15 to 25 s of play (random lane, weapon type random, unowned types weighted higher). Touching it pauses the game and opens the 4-question upgrade quiz. A missed capsule is gone.~~ |
| Upgrade quiz | *Superseded: now the owner's rule of 2026-12-01, design-v2-weapons.md 4.12 (all 4 asked; 1 right the base step, 3 right a pick; no +2 choice). Section 7 and 4.11 hold the rules in between.* ~~Rules in `upgradeRules.ts` (pure, one function, tested): first question wrong -> none (the quiz stops there and shows the answer); first right and fewer than 3 right -> base (weapon kept, new weapon at level 1); 3 right -> +1; 4 right -> choose: +2 on this weapon, or the same +2 on a suggested other weapon. Max weapon level 5.~~ |
| Weapons | *Superseded: six weapons in a tech tree, 39 upgrades (design-v2-weapons.md section 3).* ~~`cannon` (base gun: shots per second, damage), `spread` (angled extra shots), `laser` (short piercing beam), `electric` (chain arcs to nearby invaders), `missile` (homing, small blast). All auto-fire; levels 1 to 5.~~ |
| Levels | *Superseded: fixed HP per tier, a 26-rung ladder planned from the loadout's firepower, waves, and flight paths from L3 (design-v2-weapons.md sections 4 and 5).* ~~Endless. L1 to L2: static formation, tiers A and B, no bombs. L3: slow sideways sway. L4: tier C joins, faster sway. L5: tier D bomb throwers (bombs fall slowly). L6+: the formation steps down; more bombs, faster bombs, more HP. HP and bomb pressure keep growing and cap at L20.~~ Tunables all live in `config.ts` (the ladder in `ladder.ts`). |
| "Hard without upgrades" | Proven, not assumed: `balance.test.ts` runs a headless bot on a seeded RNG. *Superseded: the cases are B1-B9 of design-v2-weapons.md 4.9, and what the bot measured is 4.10 (the base cannon clears L8 on 4 of 5 seeds, but only after losing lives and in over 3 × the target time; it fails L9-L12).* ~~A base-cannon-only bot must clear L1 to L3 and must fail to clear L8 within the 3 lives; a bot with a fully upgraded loadout must clear L8.~~ |
| Questions | Through `QuizEngineApi` only (`engine.setDifficulty(level, stage)`, `engine.generator()`, `engine.onAnswered(q, firstTry)`). Difficulty follows the game level. New shared component `QuizBatchOverlay` (in `games/quiz/`) asks N questions and reports per-question first-try results; both quizzes are not cancellable (the engine's pending-question pin makes a back-out a non-reroll anyway). |
| Remote / phone | Not built. The game holds no state in the store; `onClose(score)` like every game. |

## Architecture (files, all under `src/mission-control/games/invaders/`, each < 300 lines)

*The v1 list below. Weapons v2 added `ladder.ts`, `levelPlan.ts`, `firepower.ts`, `pathLibrary.ts`, `weaponTree.ts`,
`weaponInfo.ts` and `sim/paths.ts`, among others: the current map is `ai-index.md`.*

```
types.ts            shared contract (done)
config.ts           ALL tunables: speeds, damage, HP by tier and level, weapon tables, pickup interval, bomb rates
levels.ts           levelSpec(level): formation layout, tiers per row, sway/descend speeds, bomb rate
rng.ts              seeded rng (mulberry32) for tests
sim/                pure simulation, NO React, NO DOM, NO allocation in step():
  world.ts          createWorld(level, weapons, lives, score), pools, resetShip
  step.ts           step(world, input, rng): one 1/60 s tick; calls the modules below
  ship.ts, formation.ts, weapons.ts, bombs.ts, collisions.ts, pickups.ts
upgradeRules.ts    scoreUpgradeQuiz(results, pickedWeapon, owned, rng) -> UpgradeOutcome; applyUpgrade(...); continueVerdict(results)
render/             canvas renderer: sprites (SVG strings -> Image -> atlas), background layers, draw
useInvadersGame.ts  phase state machine + the rAF loop owner (React only for phases and HUD numbers)
InvadersCanvas.tsx  <canvas>, pointer/keyboard input, calls the renderer
InvadersGameOverlay.tsx  modal shell, HUD, start / level-clear / game-over screens, mounts the two quizzes
index.ts
../quiz/QuizBatchOverlay.tsx + quizRun.ts   N-question first-try quiz (shared module)
```

Phases: `waiting -> playing <-> upgrade-quiz`, `playing -> level-clear -> playing`, `playing -> continue-offer -> continue-quiz -> playing | continue-offer`, any -> closed.

## Performance contract (the owner's explicit worry)

1. One `requestAnimationFrame` loop, owned by the hook; it runs only while the overlay is open **and** phase is `playing`. Every other phase draws one static frame and stops. Closing the overlay cancels the frame. No `setInterval`, no `repeat: Infinity`, no CSS `infinite` anywhere (registries in `src/__tests__/`).
2. Fixed-step accumulator, capped at 5 steps per frame (a long stall must not spiral), timed by the timestamp rAF hands the frame; a gap within 2 ms of whole steps counts as exactly those steps (vsync jitter), and a frame that ran no step draws nothing. Pause on `visibilitychange` hidden and on window blur; play resumes only on a touch on the "Paused" card, never on focus alone.
3. The world is mutated in place; entities are preallocated pools (`active` flag). **No object, array, closure or string allocation inside `step()` or the per-frame draw path.**
4. React is not in the loop. HUD numbers (score, lives, level, weapon levels) reach React only when they changed and at most every 6th frame.
5. Sprites are rasterised once into offscreen canvases (an atlas) at `devicePixelRatio`-scaled size (the ratio capped at 2), kept for the next game at the latest scale only (`render/assets.ts`; nothing is built before the game first opens); per frame only `drawImage` with integer-rounded destinations. The background is three pre-rendered tiles scrolled by offset. **No `filter`, `shadowBlur`, `globalCompositeOperation` tricks, per-frame gradients or `save/restore` pairs per entity.** `alpha: false` canvas context.
6. Input: keydown/keyup and pointer events only set two booleans.
7. Guard tests: a source scan of `sim/` and `render/` for forbidden APIs, and a step-allocation test (run 600 steps, heap-free is not provable in jsdom, so the guard scans for `new `, `[`...`]` literals, `.map(`, `.filter(`, spread in `sim/`).

## Open points for the owner

- Remote "phone" control (hold left/right over Supabase): not built; touch display covered. A clock-independent remote design is already parked (memory: remote clock independence).
- ~~First-right-but-under-3 tier of the upgrade rule: base grant (architect's proposal).~~ Answered 2026-11-28 (Q1 of
  design-v2-weapons.md): it earns nothing.
- Boss every 5th level (giant fungus): not in v1.
