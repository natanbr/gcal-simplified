# Microbe Patrol: upgrade and balance review brief (v2, 2026-11-28)

Audience: an independent reviewer with no access to the code. Everything needed to judge the proposal is in this file. File names are given for traceability only (paths under `src/mission-control/games/invaders/` unless noted).

Every claim carries one of these tags:

| Tag | Meaning |
|---|---|
| **CURRENT** | Built on the branch today; read from the code or its tests. |
| **MEASURED** | Measured by the balance bot in the real simulation (WP5, `balance.test.ts`, 5 seeds). |
| **MODEL** | Output of the throwaway balance model (Appendix A). Not measured. |
| **PROPOSAL** | Proposed in this brief. Not built. |
| **UNKNOWN** | Not known; says what would settle it. |

## Glossary

| Term | Meaning |
|---|---|
| **Germ** | An enemy ("microbe"). The game is Space Invaders-style; the enemies are germs. |
| **Tier** | A germ type with a fixed HP: A 1, B 2, C 4, D 3 (the bomber row), E 8, G 16. A tier's HP never changes between levels. |
| **Bubble** | A visible shield on a germ: `+1` = 2 extra HP, `+2` (big bubble) = 6 extra HP. Drawn, so the child sees it. |
| **Wave** | One formation of 4 or 5 rows of 5 germs. A level has 1-6 waves, one after another. |
| **Rung** | One step of the difficulty ladder: a fixed list of waves and rows (tiers and bubbles). Level L normally plays rung L; the planner may move it up or down (see surcharge, discount). 26 rungs exist (21-26 are headroom). |
| **FP (firepower)** | A single number for a loadout: expected HP removed per second on a typical static formation with the ship lined up. Defined in 3.2. |
| **FP_REF[L]** | The median FP of a "typical" simulated child at the start of level L. The reference the ladder is fitted to. |
| **Loadout** | The level of each of the 6 weapons, e.g. `{cannon 6, split 0, pierce 2, missile 1, electric 1, laser 0}`. |
| **Step** | One +1 on one weapon. **Main** step: the weapon's main property (power, count, strength). **Sub** step: a side property (Aim, Freeze, lightning jumps, laser beams). |
| **Carrier** | A germ marked to drop a capsule when killed. Always a germ of one of the two toughest tiers in its wave, never A. |
| **Capsule** | The power-up that falls from a killed carrier. Catching it starts a 4-question quiz. |
| **Star capsule** | A gold capsule shown when every weapon is at its maximum. Its quiz gives score points. |
| **Path (flight path)** | From L3 the rows fly predefined trajectories (circle, ellipse, snake, figure 8, wide, loops) on entry and later in dives. |
| **Hook** | A path segment where one row sweeps along the ship's own row (y 700) and leaves a safe lane; the ship must move into the lane or lose a life. No bombs fall during a hook ("hush"). |
| **Surcharge / discount** | The planner's move of a level to a harder rung (FP above FP_REF) or an easier one (FP far below). |
| **T(L)** | The target clear time of level L: `min(40, 12 + 2(L-1))` seconds. |
| **κ (kappa)** | Share of play time the ship is lined up and firing. 0.7. |
| **h** | Moving hit rate: hits on flying rows divided by hits on the same rows standing still. Per weapon family, per level. |
| **Upgrade path (PROPOSAL)** | One fixed order of all side-weapon steps (section 6). |
| **Window (PROPOSAL)** | The first two steps of the upgrade path the child can take now; the 4/4 choice. |

---

## 1. Context

1. A Space Invaders-style learning game in "Mission Control", the child area of a family desktop app (Electron).
2. The player is a child aged about 7-9, on a Windows touchscreen.
3. Controls: left and right only (keyboard arrows or on-screen buttons). The ship fires on its own.
4. Field 600 x 800 logical px; the ship sits at y 700 (nose at y 660) and moves 6 px per frame.
5. Fixed 60 Hz simulation with preallocated pools and no allocation per tick.
6. A killed carrier drops a capsule; catching it starts a 4-question quiz (math or reading, by difficulty).
7. The quiz result decides the upgrade. Every game starts with the base cannon only.
8. 3 lives; to continue after the last one, the child must answer 3 of 4 right.
9. Difficulty rises by level: tougher tiers, bubbles, more waves, bombs from L5, flight paths from L3.
10. The game scores the loadout's FP and moves the next level to a harder or easier rung to match it.
11. A visible rule constrains this: a germ tier never needs more hits of the same weapon at a later level.
12. Built: weapons v2 (6 weapons, 39 steps), flight paths, a balance model, a balance bot (recalibrated once).
13. The owner then play-tested and reported 5 problems (section 5).
14. This brief proposes a revised reward model and a flatter balance, for review before anything is built.
15. Nothing proposed here is implemented; work package WP5 is still adjusting `balance.test.ts` and `ladder.ts`.

---

## 2. Requirements and owner intent

### 2.1 Owner's words, verbatim

**Original request (2026-11-25):**

> "I would like to add another game 'space invaders' style: the starship keeps going FW all the time feeling (background starts moving down); different space invaders with different levels, mostly static at the beginning but then start moving when levels get hard; special upgrades appearing from time to time; we need to integrate our learning questions: the game getting harder (stronger shell invaders -> invaders throwing bombs) as game progresses; without upgrading, powers player will have harder time to win; upgrades: stronger shooting power, shooting in angles, laser, electricity, missiles etc.; each time user gets an upgrade they are asked 4 questions (math, reading, incl. difficulty), each time they get a correct answer it will improve the upgrade; 1st question wrong no upgrade; 3/4 skill +1; 4/4 user can choose current skill power +2 or select a new suggested type at equal power; 3 lives, each time they want another round they must answer 3/4 correct; controls only left and right keyboard or phone; since it runs as part of the MC app it must have good performance and response time."

**Feedback 1 (after the first play test, 2026-11-27):**

> "1. the powerup falls from a killed (hard) enemy. 2. 3/4 is +1 for the current fire power; 4/4 is the same as 3/4 (+1) and another optional (+1 to one of the existing fire powers or introducing a new one at level 1); a new fire type is additional, starts at level 1. 3. create a 'tech' advancement and firepower score map to make sure it is well balanced: straight bullet start; stronger bullet (enlarge) + stronger power (5 levels); split (2,3,4,5,6 bullets; each split reduces the bullet power so the sum is ~1.5x original); go-through (level = number of hits it passes); missile (each level +1 missile, power slightly reduced; sub: aim and freeze bomb-throwing bacteria); electricity (strength; jumps = level); laser (strength = thickness; sub: split into 2,3,4). Fire power must always be balanced with enemy levels: too much fire power makes the game too easy (missile and electricity result in the player not having to move at all, boring game). Keep track of the fire power and increase the enemy difficulty next level accordingly. What is visible to the user is how many hits an enemy receives with each weapon: a level 1 enemy can't suddenly require 2 hits in level 2 if it was killed with the same bullet in a single shot in level 1; but we can increase new types' resistance or add shields."

**Feedback 2 (2026-11-28):**

> "I was just trying to explain the general idea, I'm sure you can combine it with existing knowledge, inspired by existing games, I'm not picky, as long as it achieves the goals of balanced game advancement. Starting around level 3 the enemies start moving in rows around the screen (moving out of the screen, coming back) in predefined trajectory paths (circles, ellipses, snake), forcing the user to move to avoid collision."

He left every open question to the architect.

**Feedback 3 (latest play test, 2026-11-28):**

> "the balance as it is right now is not great, and there are bugs: * the 3/4 will auto select a wrong skill to improve, it should improve the default (power cannon) * the user will choose OUT OF 2 OPTIONS (pre-defined order) what to improve, don't list all skills at once; the drop icon should match * skills improvement is too strong * split shot should start with 2 (add a 70 degree angle between them): yes, it increases complexity (hard to aim) but that is why it shouldn't be the first option to improve in the list; the next level will be 3 shots * 1st level of rocket is 1 rocket!"

### 2.2 Hard requirements and free choices

Later feedback supersedes earlier wording where they conflict (marked "superseded").

**Hard requirements**

| # | Requirement | Source |
|---|---|---|
| H1 | Forward-flight feel (background moves down); germs mostly static early, moving later. | Original |
| H2 | Left/right controls only, keyboard or touch. | Original |
| H3 | Good performance and response time inside the app (60 Hz, no stutter). | Original |
| H4 | Each capsule asks 4 questions (math, reading, with difficulty). | Original |
| H5 | First answer wrong: no upgrade. | Original, Feedback 1 |
| H6 | 3 of 4 right: +1 on the **default weapon, the Power Cannon**. Supersedes "+1 on the current weapon" (Feedback 1) and the original "3/4 skill +1". | Feedback 3 |
| H7 | 4 of 4 right: the same +1, plus one optional +1, chosen from **exactly 2 options in a pre-defined order**. Never all weapons at once. A new weapon is additional and starts at level 1. Supersedes the original "+2 or a new type at equal power". | Feedback 1, 3 |
| H8 | The capsule's icon matches what the player will get. | Feedback 3 |
| H9 | Capsules fall from a killed hard germ. | Feedback 1 |
| H10 | 3 lives; another round needs 3 of 4 right. | Original |
| H11 | Without upgrades the player has a harder time. | Original |
| H12 | Difficulty grows: stronger shells, then bombs; from about L3 rows fly paths, leave the screen and come back, forcing the player to move. L1-L2 static. | Original, Feedback 2 |
| H13 | FP is tracked and the next level's difficulty follows it. Too much FP must not make the game easy or let the player stand still. | Feedback 1 |
| H14 | Hits per enemy are what the child sees: a germ killed by one shot of a weapon at level 1 must not need two hits of the same weapon at level 2. Difficulty comes from new types, their resistance, shields and counts. | Feedback 1 |
| H15 | Split shot starts with 2 bolts at a clearly visible angle; the next level gives 3; split is not the first option offered. | Feedback 3 |
| H16 | Rockets level 1 = 1 rocket. | Feedback 3 |
| H17 | Each upgrade step must be weaker than today ("too strong"). | Feedback 3 |
| H18 | A tech tree and an FP map exist, so the balance can be checked. | Feedback 1 |

**Free choices (owner: "I'm not picky")**

| # | Choice | Who decided so far |
|---|---|---|
| F1 | The weapon list, the levels per weapon and all numbers (the tree was "the general idea"). | Architect |
| F2 | The pre-defined order of the 2 options. | Open (section 6) |
| F3 | What 1-2 right earns (today: nothing). | Architect |
| F4 | What happens when the cannon, or everything, is maxed. | Architect (star capsule) |
| F5 | The split angle. The owner wrote 70°; see 5.4. | Open |
| F6 | The FP metric, the surcharge exponent α, its cap, the discount. | Architect |
| F7 | Carriers per level, the pity timer, the spare capsule. | Architect |
| F8 | Path shapes, speeds, hook rules. | Architect |
| F9 | The total number of steps. | Open |

**Contradictions between requirements (for the reviewer to check, question Q18):**

1. "Missile: each level +1 missile, power slightly reduced" against H14. If per-rocket damage drops, a rocket kills fewer germs per hit after its own upgrade. **CURRENT**: damage 2 → 1.9 means a B germ (HP 2) needs 1 rocket at rockets level 1 and 2 at level 2.
2. "Split: each split reduces the bullet power" against H14. Lower power per bolt raises the hits per bolt. **CURRENT** resolves it by keeping full power per bolt and slowing the volley.
3. "Laser sub: split into 2, 3, 4" against H14. **CURRENT** gives each beam 0.58-0.67 of the pulse, so a germ in one beam can need one more pulse after the beam step.
4. H13 ("raise difficulty with FP") against H11 ("without upgrades, a harder time"). If difficulty fully cancels FP, upgrades are worthless. Hence the partial compensation (α = 0.5, a cap).
5. H13 against H14. Difficulty may only grow through composition: tougher tiers, bubbles, waves and pressure.
6. H7 (2 options, fixed order) against Feedback 1 ("+1 to one of the existing fire powers or introducing a new one"). The fixed order decides which of those the child can reach.
7. The original "special upgrades appearing from time to time" against H6+H8. If every 3/4 goes to the cannon and the icon must match, every capsule looks the same until the cannon is maxed.
8. H15's "70 degree" against "hard to aim but usable": see 5.4.

---

## 3. CURRENT state as built (weapons v2, after the WP5 refit)

### 3.1 Tech tree (CURRENT; `types.ts` `WEAPON_TRACK`, `config.ts`)

| Weapon (UI name) | Levels | Track (M = main, S = sub) | What the levels do |
|---|---|---|---|
| Power Cannon | 5 (start at 1) | M M M M M | Bolt power 1 / 1.5 / 2 / 3 / 4, one volley every 18 frames; the bolt sprite grows. |
| Split Shot | 5 | M M M M M | 2-6 bolts fanned 4° apart (`SPLIT_FAN_DEG`). Every bolt at full cannon power; the volley interval becomes 24/24/28/28/31 frames (`SPLIT_INTERVAL`). |
| Drill Shot (pierce) | 3 | M M M | Every bolt passes through 1/2/3 germs. |
| Rockets | 7 | M M S M S M M | 1, 2 rockets, Aim, 3, Freeze, 4, 5 rockets. One volley every 90 frames; damage per rocket 2/1.9/1.8/1.7/1.6; blast radius 90 with 0.5 splash. Aim steers within ±150 px; Freeze stops a bomber for 240 frames. |
| Lightning | 10 | M S M S M S M S M S | Strength 1/1.5/2/2.5/3 (main) and 0-5 jumps (sub). One zap every 60 frames; reach ±100 px above the ship; jump range 130. |
| Laser Beam | 10 | M M S M S M S M S S | Pulse 1/1.4/1.8/2.2/2.6 with width 8-20 (main); beams 1-6 (sub), each beam carrying 1/0.63/0.67/0.64/0.62/0.58 of the pulse (`LASER_SHARE`). One pulse every 60 frames, lasting 18. |

That is 39 steps from the base cannon to everything maxed. Each weapon fires on its own timer (`sim/weapons.ts`). `sim/missiles.test.ts` pins the rockets per level: `[1, 2, 2, 3, 3, 4, 5]`.

### 3.2 FP formula (CURRENT; `firepower.ts`)

`FP = bullet + missile + electric + laser`, where (60 = frames per second):

- `bullet   = 60 / SPLIT_INTERVAL[parts-1] × BULLET_POWER[cannon-1] × BULLET_HITS[parts-1][pierce]`
- `missile  = 60 / 90 × MISSILE_DAMAGE[rockets-1] × MISSILE_UNITS[rockets-1][aim]`
- `electric = 60 / 60 × ELECTRIC_STRENGTH[main-1] × ELECTRIC_STRUCK[jumps]`
- `laser    = 60 / 60 × LASER_PULSE[main-1] × LASER_SHARE[beams-1] × LASER_HITS[beams-1]`

The four hit tables are frozen constants. Each is the expected number of germs struck per volley, sampled over 10,000 states of a "typical static formation": 5 columns at pitch 85 from x 130, sway ±60, and the ship lined up within ±10 px under a front-line germ.

| Table | Values |
|---|---|
| `BULLET_HITS[parts 1-6][pierce 0-3]` | [1, 1.78, 2.33, 2.66] [2, 3.56, 4.66, 5.31] [2.32, 3.97, 4.96, 5.45] [3.12, 5.17, 6.36, 7] [3.56, 6.15, 7.56, 8.09] [4.32, 7.38, 9.29, 10.18] |
| `LASER_HITS[beams 1-6]` | 2.76, 5.52, 6.18, 7.52, 8.87, 10.66 |
| `ELECTRIC_STRUCK[jumps 0-5]` | 1, 1.91, 2.74, 3.49, 4.16, 4.77 |
| `MISSILE_UNITS[rockets 1-5][no aim, aim]` | [1.79, 1.66] [2.35, 3.66] [4.14, 5.77] [4.84, 7.95] [6.9, 10.1] |

The base cannon is FP 3.33 (60/18 × 1 × 1); everything maxed is FP 119.94 (36.0x). Test B7 checks every loadout (116,160) and asserts that no single +1 lowers FP.

### 3.3 Reward rule and pick screen (CURRENT; `upgradeRules.ts`, `useInvadersGame.ts`, `UpgradePickScreen.tsx`)

- **The capsule's weapon.** Rolled at drop time with the world's rng (`sim/drops.ts` `rollCapsule`): weight 3 for a weapon not owned, 1 below its max, 0 at its max; all weights 0 → the star capsule. The capsule shows that weapon's icon (`pickup-{id}`, a 44 px box), so today the icon does match the roll.
- **Quiz.** 4 questions; it stops at the first wrong answer. Title "Power-up: {weapon name}" (`weaponInfo.ts`).
- **Score.** `scoreUpgradeQuiz(results, weapon, owned)`:

  | Result | Outcome |
  |---|---|
  | First wrong | none |
  | 1-2 right | none |
  | 3 right | +1 on the **capsule's weapon** (0 → 1) |
  | 4 right | +1, then a pick (`choices` = every weapon below its max, **the capsule's own weapon included**) |

- **Pick screen.** A 3×2 grid of fixed slots in weapon order, every eligible weapon shown at once, plus "No thanks". It has a tap guard and arrow-key focus.
- **Star capsule.** `scoreStarQuiz`: 3 right → 500 × level points, 4 right → 1000 × level (level capped).

### 3.4 Drops and carriers (CURRENT; `sim/drops.ts`, `config.ts`)

- Carriers per level: 1 at L1-L4, 2 from L5, at most one per wave. The carrier is picked uniformly among the live hard germs of its wave.
- Pity timer: after 1,200 targetable frames (20 s) the carrier loses its mark, and the next hard kill drops instead.
- Spare: if a capsule falls past the bottom while nothing was caught this level, the next hard kill drops one, once per level.

### 3.5 Tiers, bubbles and hits (CURRENT)

Tier HP is fixed (A 1, B 2, C 4, D 3, E 8, G 16) and so are the bubbles (+2, +6). Test B6 asserts for every level and rung that each spawned germ has `maxHp === ENEMY_HP[tier]` and a shield of 0, 2 or 6. Hits to kill with the CURRENT cannon:

| Tier (HP) | Cannon 1 (P1) | 2 (P1.5) | 3 (P2) | 4 (P3) | 5 (P4) |
|---|---|---|---|---|---|
| A (1) | 1 | 1 | 1 | 1 | 1 |
| B (2) | 2 | 2 | 1 | 1 | 1 |
| C (4) | 4 | 3 | 2 | 2 | 1 |
| D (3) | 3 | 2 | 2 | 1 | 1 |
| E (8) | 8 | 6 | 4 | 3 | 2 |
| G (16) | 16 | 11 | 8 | 6 | 4 |

### 3.6 Ladder and `planRung` (CURRENT; `ladder.ts`, `levelPlan.ts`, `levels.ts`)

- **26 rungs.** Rung HP (MEASURED-calibrated, WP5): 30, 50, 60, 75, 130, 190, 205, 215, 395, 535, 675, 720, 1060, 1320, 1660, 1820, 1905, 1985, 2070, 2190 for rungs 1-20, then headroom to 2910.
- **Waves per rung.** 1, 2, 1; 2 at rungs 4-6; 3 at 7-11; 4 at 12-16; 5 at 17-18; 6 at 19+.
- **Fitter rule** (balance model, Appendix A of `design-v2-weapons.md`):
  - target HP(r) = waves × FP_REF[r] × κ × (h_entry × min(τ, E) + h_hold × max(0, τ − E));
  - τ = (T − 1.5 s × (waves − 1)) / waves, and E = the entry flight seconds.
  - Each rung is at least +4 % over the one before ("MIN"); tiers and bubbles are added cheapest first.
- **FP_REF.** 3.3, 5.2, 6.9, 8.8, 10.8, 14.5, 18.5, 23, 27.7, 32.4, 37.6, 43.6, 51.1, 59.1, 69.8, 77, 85.5, 93.6, 100.1, 104.5.
- **`planRung(L, FP)`**, with ratio = FP / FP_REF[L]:
  - **Surcharge.** If ratio > 1, the budget is rungHP(L) × ratio^0.5 (`SURCHARGE_ALPHA`). The planner climbs rungs while the next rung's HP ≤ budget, at most 6 rungs up (`MAX_SURCHARGE`).
  - **Discount.** If ratio < 0.6 (`WEAK_RATIO`), the budget is rungHP(L) × (ratio / 0.6)^0.5. The planner steps down while rung HP > budget, at most 2 rungs (`MAX_DISCOUNT`).
  - **Pressure.** Bombs, sway, descent and paths always follow the level, never the rung.

### 3.7 Pressure (CURRENT; `levels.ts`, `config.ts`, `sim/flight.ts`)

| From | What |
|---|---|
| L3 | Sway 0.40 px/f (rising to 1.70 at L20), sway range ±60. Flight paths: entry loops (circle L3, ellipse L4, snake L5, figure 8 L6, wide L7, loops L8), hooks with a safe lane, dives. Path speed 2.6 → 4.0 px/f, hook 3.0 → 4.5 px/f (both below the ship's 6), a dive every 11 s → 5 s. |
| L5 | Row 0 throws toxin: interval 240-420 frames, shrinking 15 % a level to a floor of 60; speed 2.2 px/f, +0.15 a level. |
| L6 | Descent 16 px per sway turn, up to 20 px; the reach rule costs a life when the formation reaches the ship. |
| L7 | Row 1 drops bombs too. |
| L10 | Drops are aimed at the ship. |

No bomb is in the air while a germ is in the ship's band (B9). Rows never overlap on a hook (B9).

### 3.8 Learner profiles (CURRENT model assumption)

| Profile | P(first right) | P(each other right) | P(catch a capsule) |
|---|---|---|---|
| typical | 0.80 | 0.75 | 0.85 |
| weak | 0.60 | 0.55 | 0.75 |
| strong | 0.95 | 0.90 | 0.92 |

Answers are independent draws. FP_REF is the median of 1,500 seeded typical runs at level start.

### 3.9 Balance tests and what WP5 measured (MEASURED, `balance.test.ts`, seeds 1-5)

| # | Assertion | Result |
|---|---|---|
| B1 | The base cannon clears L1-L3 with no life lost. | Holds: 13.5 / 21.9 / 33.6 s. |
| B2 | The base cannon fails L8. | **Does not hold**: it clears L8 (discounted to rung 6) on 4 of 5 seeds in 78-91 s, losing 1-2 lives. It fails L9-L12 on every seed. Pressure, not HP, stops it. |
| B3 | Typical L8 loadout `{cannon 2, pierce 3, electric 6, laser 1}` clears L8 losing ≤ 1 life within 2 × T. | Holds: 31.8-35.8 s. |
| B4 | Maxed clears L8 losing ≤ 1 life. | Holds: 23.4-24.8 s. |
| B5 | A parked ship (no input) reaches lives-out at L3 or L4. | Holds: L3 on every seed, all 3 lives to hooks. |
| B6 | Hits invariance (3.5). | Holds (structural and per tick). |
| B7 | FP never drops on a +1. | Holds (exhaustive). |
| B8 | Report only: clear times, κ, lives by cause, h per family. | Built. |
| B9 | Safe band and hook rules. | Holds. |

Measured typical clear times (25 runs per level, v3 ladder after the WP5 refit), in seconds:

| L | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 | 16 | 17 | 18 | 19 | 20 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| T | 12 | 14 | 16 | 18 | 20 | 22 | 24 | 26 | 28 | 30 | 32 | 34 | 36 | 38 | 40 | 40 | 40 | 40 | 40 | 40 |
| typical | 13.5 | 15.4 | 15.6 | 20.4 | 22.8 | 26.3 | 30.9 | 35.8 | 33.8 | 34.8 | 35.5 | 40.7 | 39.9 | 43.5 | 43.6 | 41.9 | 46.3 | 45.3 | 52.7 | 52.7 |
| × T | 1.13 | 1.10 | 0.98 | 1.13 | 1.14 | 1.20 | **1.29** | **1.38** | 1.21 | 1.16 | 1.11 | **1.20** | 1.11 | 1.14 | 1.09 | 1.05 | 1.16 | 1.13 | **1.32** | **1.32** |

Further measured findings:
- **κ** measured 0.67-0.73 at L1-L2.
- **Calibration of h.** The bot's effective h was 0.15-0.30 under the model at L7, L8, L12 and L17-L20; those levels were scaled by the measured ratio.
- **Hook bound.** A wave cannot end before its hook row has come round (about 7 s). So the maxed loadout is slower than the typical one at L3-L5 (L3: 25.3 s against 15.6 s).
- **h by family.** Electric's measured h (0.55-0.76) is clearly below the model's 0.8. Split does better than one bolt on moving rows, and pierce does worse.
- **Lives.** The typical loadout loses lives to bombs from L8; nothing lost a life to a hook while dodging.

### 3.10 Measured against only modelled

| Quantity | Status |
|---|---|
| Hit tables, FP formula | MODEL (sampled geometry), frozen in code; monotonicity MEASURED by B7. |
| κ | MEASURED at L1-L2 only (bot). |
| h per family | MEASURED by the bot at each loop's first level; scaled at L7, L8, L12, L17-L20. |
| Clear times, lives by cause | MEASURED for the v3 ladder and 5 named loadouts. |
| Learner probabilities, catch rate, the 4/4 pick behaviour | Assumption. |
| Seconds per question | UNKNOWN (the model assumes 10 s). |
| A child's aiming and tracking against the bot's 12-frame re-aim | UNKNOWN. |
| Feel, touchscreen, real Electron frame times | UNKNOWN (the owner's play test). |
| Every v4 number in sections 6-7 | MODEL only. |

---

## 4. The balancing strategy (method)

### 4.1 The loop

1. **Define FP** as a static, loadout-only number (3.2), so it can be computed at the start of a level in constant time.
2. **Simulate children.** Thousands of seeded children (3.8) earn upgrades under the reward rule; FP_REF[L] is the median FP at the start of level L.
3. **Set the target.** T(L) = min(40, 12 + 2(L − 1)) s: short early levels, 40 s from L15.
4. **Fit the ladder.** Rung L must hold the HP that FP_REF[L] removes in T(L), at the moving hit rate h of level L:
   - target HP(r) = waves × FP_REF[r] × κ × (h_entry × min(τ, E) + h_hold × max(0, τ − E));
   - tiers and bubbles are added cheapest first, and never by raising a tier's HP;
   - each rung is at least the minimum step above the one before.
5. **Plan the level** with `planRung` (3.6). It is evaluated once at level start; pressure follows the level only.
6. **Check** three profiles (none, typical, maxed) plus the weak and strong learners against T, then measure with the bot (B1-B9). Recalibrate h or κ once if the measured times differ by more than 25 %.

### 4.2 Targets

| Profile | Target |
|---|---|
| none (base cannon only) | Clears L1-L3; clearly slower from L5; cannot hold L8+ in practice (H11). |
| typical | Within +10 % of T at every level (design claim C11). |
| maxed | Not slower than T; never trivially fast (the surcharge). |
| weak | Below 2 × T, so the child still progresses. |
| strong | Faster than typical, never more than 2 rungs harder than the level. |

### 4.3 Worked example (PROPOSAL numbers, MODEL)

Typical child at the start of L8.
- **FP.** FP_REF[8] = 15.35; the median loadout is `{cannon 6, pierce 2, missile 1, electric 1}`. The FP mix is bullet 82 %, missile 10 %, electric 4 %, laser 3 %.
- **Rung 8** (v4 ladder): 2 waves of 4 rows. Wave 1: D E B B = 5 × (3 + 8 + 2 + 2) = 75 HP. Wave 2: D+1 C+1 B B = 5 × (5 + 6 + 2 + 2) = 75 HP. Total 150 HP.
- **Target.** τ = (26 − 1.5) / 2 = 12.25 s is below the entry time E = 12.48 s, so all of it counts at h_entry = 0.50: target = 2 × 15.35 × 0.7 × 0.50 × 12.25 = 131 HP. The +4 % minimum step over rung 7 (140) raises the rung to 150 ("MIN").
- **Clear time, per wave.** The entry removes 15.35 × 0.7 × 0.50 × 12.48 = 67 HP. The other 8 HP go at h_hold = 0.54, which takes 1.4 s. So a wave takes 13.9 s.
- **Level.** 2 × 13.9 + 1.5 = 29.3 s, which is 1.13 × T (26 s). The floor causes the 13 % excess.
- **Surcharge example (strong learner, L10).** FP 28.1 against FP_REF 18.6: ratio 1.51. Budget = 315 × 1.51^0.5 = 387 HP; rung 11 (365) and rung 12 (385) fit, rung 13 (555) does not. The child plays rung 12: 25.4 s against T 30.
- **Discount example (weak learner, L8).** FP 7.4 against 15.35: ratio 0.48, below 0.6. Budget = 150 × (0.48 / 0.6)^0.5 = 134 HP; rungs 8 (150) and 7 (140) are over it, and the discount stops at 2 rungs down. The child plays rung 6 (130 HP): 49.6 s against T 26.

### 4.4 Rules and the failure mode each one guards against

| Rule | Failure mode it prevents |
|---|---|
| Fixed tier HP, visible bubbles (B6) | A known germ silently needing more hits (H14). |
| FP from the loadout only, at level start | Difficulty changing mid-level; difficulty reacting to quiz answers directly. |
| FP never drops on a +1 (B7) | An "upgrade" that makes the child weaker (seen in the v4 draft at a 10° split gap: 5,184 drops, fixed in 7.2). |
| Ladder fitted to the **median** child | Tuning to the best player, which would make the game too hard for most. |
| α = 0.5 (partial compensation) | Upgrades becoming worthless (α = 1) or the game becoming trivial (α = 0). |
| Surcharge cap | A strong child jumping into late-game compositions at L3. |
| Discount (≤ 2 rungs, ratio < 0.6) | A weak learner stuck on a level forever. |
| Pressure by level, not rung | A surcharged child also getting faster bombs, which would double the penalty. |
| Minimum step per rung | A surcharge moving to a rung that is no harder. |
| Hooks with a safe lane | Standing still (B5): a parked ship loses all lives by L3-L4. |
| Pity timer and spare | A child who never sees a capsule in a level. |

---

## 5. Play-test feedback, item by item

### 5.1 "the 3/4 will auto select a wrong skill to improve, it should improve the default (power cannon)"

- **Interpretation.** 3 right must always improve the Power Cannon. Unambiguous.
- **What the code does (CURRENT).** 3 right gives +1 on the capsule's rolled weapon, and the roll weighs unowned weapons 3 and owned ones 1. So the first capsule of a game is the cannon with probability 1/16 (6 %): the child almost always sees a side weapon improve.
- **Classification.** Design interpretation, not a code bug. The design read "current weapon" (Feedback 1) as "the weapon in the capsule"; the code does exactly that.
- **Fix (PROPOSAL, section 6).** 3 right gives +1 to the cannon until it is maxed, then the next step of the upgrade path.
- **Alternatives.** (a) The cannon only, and points once it is maxed: this wastes every 3/4 from about L6. (b) The weapon the child last chose: contradicts H6.

### 5.2 "the user will choose OUT OF 2 OPTIONS (pre-defined order) what to improve, don't list all skills at once; the drop icon should match"

- **Interpretation.** The 4/4 bonus is one of exactly 2 cards, taken from a fixed sequence, not from a roll.
- **Ambiguities.** (i) One global order of steps, or an order of weapons? (ii) Does the icon show the 3/4 reward, the 4/4 options, or both? (iii) Is "No thanks" still allowed?
- **CURRENT.** All eligible weapons in a 3×2 grid (up to 6 cards); the icon shows the rolled weapon, which is what 3 right improves today.
- **Classification.** Design flaw against a new requirement.
- **Fix (PROPOSAL).** (i) One global upgrade path of single steps (6.2), with a window of its first 2 eligible entries. (ii) The icon shows what 3 right gives (6.5). (iii) "No thanks" stays.
- **Alternatives.** A per-weapon order with one "new weapon" card and one "improve" card. Or a path in fixed pairs: simpler to explain, but a card not chosen is lost.

### 5.3 "skills improvement is too strong"

- **Interpretation.** Each upgrade feels too big. The likely visible signs (UNKNOWN which one the owner saw): hits per germ halving after 2 cannon steps (cannon 3 kills B in 1 hit and C in 2); a new weapon at level 1 adding up to 83 % to the base cannon (laser 83 %, drill 78 %, rockets 72 %); the 4/4 double step on one weapon.
- **CURRENT, MODEL.** Maxed is 36x the base. The mean gain per step a typical child takes is +11.8 % (+51 % at L1, +38 % at L2), and 16 % of all steps add ≥ 25 %.
- **Classification.** Design flaw (balance).
- **Fix (PROPOSAL).** Section 7: a 9.1x curve, slower changes to the hit counts, and side weapons at a quarter of their current FP.
- **Alternative.** Keep the 39 steps and only divide each step's numbers. Rejected: it keeps the multiplicative stacking (7.1).

### 5.4 "split shot should start with 2 (add a 70 degree angle between them) … the next level will be 3 shots"

- **Interpretation.** 2 bolts at a clearly visible angle; 3 bolts next; split late in the order.
- **Ambiguities.** "70 degree" can mean (i) literally 70° between the 2 bolts (±35° each), (ii) the fan's full width at its last level, or (iii) "clearly visible", the number not meant literally.
- **CURRENT.** The split already starts at 2 bolts and its next level is 3. The fan is 4° (`SPLIT_FAN_DEG`): the bolts are 4 px apart just above the nose and 16 px apart mid-field, while a drawn bolt is 11-22 px wide, so **it reads as one bolt.** The bolt sprites exist pre-turned in 10° steps up to ±30°.
- **Classification.** A design flaw (the angle) plus an order question (H7, H15).
- **Geometry** (MODEL). Columns are 85 px apart. d = px above the nose; the formation's rows sit at d ≈ 235-560.

| Gap between bolts | Each bolt off vertical | Apart at d60 | d235 | d400 | d560 | A dead-ahead germ is hit by the pair up to d | Outer bolt x at d560 (ship x 300) | Sideways speed px/f | H2 lined up | H2 not lined up | H3 lined up | H3 not lined up |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 4° (CURRENT) | ±2° | 4 | 16 | 28 | 39 | all rows | 320 | 0.4 | 2.00 | 0.99 | 2.32 | 1.55 |
| 8° | ±4° | 8 | 33 | 56 | 78 | 435 | 339 | 0.8 | 1.32 | 1.11 | 2.24 | 1.64 |
| 12° | ±6° | 13 | 49 | 84 | 118 | 301 | 359 | 1.3 | 1.12 | 1.17 | 2.15 | 1.63 |
| 16° | ±8° | 17 | 66 | 112 | 157 | 234 | 379 | 1.7 | 1.24 | 1.20 | 2.17 | 1.58 |
| **20° (PROPOSAL)** | ±10° | 21 | **83** | 141 | 197 | 194 | 399 | 2.1 | 1.21 | 1.20 | 2.08 | 1.52 |
| 70° (literal) | ±35° | 84 | 329 | 560 | 784 | **75** | **692 (off the 600 px field)** | **6.9** | **0.71** | 0.77 | 1.00 | 0.44 |

H = germs hit per volley. One straight bolt: 1.00 lined up, 0.44 not lined up.

**At 70°** a dead-ahead germ is hit only within 75 px of the nose (never in a settled formation), the outer bolt leaves the field before the top rows, the bolts move sideways faster than the ship (6.9 against 6 px/f), and a 2-bolt volley removes less HP than one straight bolt (0.71 against 1.00). The "upgrade" would be a downgrade, which B7 forbids.

**At 20°** the pair is 83 px apart in the lower formation, about one column pitch, so it hits two adjacent columns. 3 bolts (0°, ±20°) keep a straight centre bolt; 4 bolts (±10°, ±30°) span 60°, close to the owner's 70° under reading (ii). All these angles exist as pre-turned sprites: no new art.

- **Fix (PROPOSAL).** A 20° gap; split levels 2, 3 and 4 bolts at positions 11, 16 and 21 of the upgrade path (6.2). Every bolt at full cannon power (H14); the volley rate balances it, so 2/3/4 bolts are worth 1.20/1.32/1.42x one bolt.
- **Alternatives.** 16° (66 px apart mid-field; 7.6). Parallel twin bolts 40 px apart, as Galaga's dual fighter: visible and easy to aim, but not "an angle". Literal 70°: rejected, see above.

### 5.5 "1st level of rocket is 1 rocket!"

- **Interpretation.** The owner saw more than one rocket per volley right after getting Rockets.
- **CURRENT.** Rockets level 1 fires 1 rocket per volley. `fireMissiles(world, count = STAGE_MAIN.missile[level])`; `sim/missiles.test.ts` asserts `[1, 2, 2, 3, 3, 4, 5]`.
- **The bug is NOT reproduced.** Neither the code nor its tests show 2 rockets at level 1. Likely causes, most likely first:
  1. **Two steps in one quiz.** A 4/4 on a Rockets capsule gives +1 (Rockets 1). The pick screen then offers Rockets again, because the choices include the capsule's own weapon. Tapping it gives Rockets 2, which is 2 rockets, seconds after first getting Rockets. The balance model itself assumed a 50 % re-pick of the capsule's weapon.
  2. **Overlap.** A rocket that hits nothing flies about 680 px (to 20 px above the field) at 7 px/f, which is about 97 frames. The volley interval is 90 frames, so for about 7 frames two rockets are on screen. Aimed rockets that steer fly longer.
  3. A second Rockets capsule caught later (2 carriers from L5).
  4. A build older than weapons v2. The v1 rule gave +2 on 4/4.
  5. The blast effect read as a second rocket (UNKNOWN; would need a screenshot).
- **Ask before fixing.** Which level? Was it right after the pick screen? Were the rockets side by side (one volley) or one after another? A screenshot or a short recording?
- **Regression tests (PROPOSAL).** (a) `upgradeRules`: no quiz gives one weapon two steps; the 4/4 window skips the weapon that just got the main step. (b) Sim: at rockets level 1, over 60 s of firing at an empty field, never more than 1 active rocket (needs the PROPOSAL interval of 120 frames, above the 97-frame flight). (c) Session: catching the first Rockets capsule and answering 4/4 leaves Rockets at level 1.

---

## 6. PROPOSED reward and upgrade model (v4)

### 6.1 The rule

| Quiz result | CURRENT | PROPOSAL |
|---|---|---|
| First answer wrong | Quiz stops, nothing. | Same (H5). |
| 1-2 right | Nothing. | No weapon step. Optional: 50 × level points, as encouragement (F3). |
| 3 right | +1 on the capsule's rolled weapon. | **+1 on the Power Cannon.** Cannon maxed → the **head** of the upgrade path (its first eligible entry). Everything maxed → the capsule was a star (6.7). |
| 4 right | +1, then pick any weapon below max (up to 6 cards) or "No thanks". | **The same +1, then 1 of 2 cards**: the first two eligible path entries, skipping the weapon that just got its +1 (one step per weapon per quiz), or "No thanks". One eligible entry → 1 card; none → no pick screen. |

**Eligible**: a path entry not yet taken whose previous step on the same weapon is taken. A card that is not chosen stays at the front of the window. Once the cannon is maxed, every 3/4 takes the head of the path, so a step the child keeps passing over is taken by the next 3/4.

### 6.2 The upgrade path (PROPOSAL, "drill first")

The cannon has 6 levels (5 steps). It is not in the path: 3/4 feeds it first. The path holds the other 21 steps.

| # | Step | Main/sub | What the child sees | FP alone with cannon 1 (+ over the previous level) | Typical: mean FP gain when taken | Typical: median level taken |
|---|---|---|---|---|---|---|
| 1 | Drill 1 | M | Every 3rd volley is a drill bolt that passes 1 germ | 4.20 (+0.87) | +23.8 % | L4 |
| 2 | Rockets 1 | M | 1 rocket every 2 s | 4.68 (+1.34) | +20.6 % | L4 |
| 3 | Lightning 1 | M | A zap to the germ just above (reach ±100 px) | 4.00 (+0.67) | +6.4 % | L6 |
| 4 | Drill 2 | M | Drill bolt passes 2 | 4.82 (+0.61) | +12.4 % | L7 |
| 5 | Rockets 2 | M | 2 rockets | 4.98 (+0.30) | +2.0 % | L8 |
| 6 | Laser 1 | M | 1 beam pulse every 2 s | 4.71 (+1.38) | +8.9 % | L8 |
| 7 | Lightning 2 | S | +1 jump | 4.61 (+0.61) | +3.6 % | L9 |
| 8 | Rockets 3 | S | Aim: rockets steer to germs | 5.90 (+0.92) | +5.2 % | L9 |
| 9 | Laser 2 | M | Thicker beam (pulse 1.3) | 5.13 (+0.41) | +2.2 % | L10 |
| 10 | Drill 3 | M | Drill bolt passes 3 | 5.18 (+0.36) | +5.0 % | L10 |
| 11 | Split 1 | M | 2 bolts, 20° apart | 4.00 (+0.67) | +14.2 % | L11 |
| 12 | Lightning 3 | M | Stronger zap (1.5) | 5.25 (+0.64) | +2.9 % | L11 |
| 13 | Laser 3 | S | 2 beams | 5.59 (+0.47) | +2.0 % | L12 |
| 14 | Rockets 4 | M | 3 rockets | 7.08 (+1.19) | +5.0 % | L12 |
| 15 | Lightning 4 | S | 2 jumps | 6.08 (+0.83) | +3.3 % | L13 |
| 16 | Split 2 | M | 3 bolts | 4.40 (+0.40) | +6.5 % | L13 |
| 17 | Laser 4 | M | Thicker beam (pulse 1.6) | 6.11 (+0.52) | +1.9 % | L14 |
| 18 | Rockets 5 | S | Freeze: a hit bomber stops throwing for 4 s | 7.08 (+0.00) | +0.0 % (utility) | L15 |
| 19 | Lightning 5 | S | 3 jumps | 6.82 (+0.75) | +2.7 % | L15 |
| 20 | Laser 5 | S | 3 beams | 6.65 (+0.53) | +1.8 % | L16 |
| 21 | Split 3 | M | 4 bolts | 4.73 (+0.33) | +3.7 % | L16 |

Cannon steps: 2 = every 15 frames (+20.0 %, L1); 3 = power 1.34 (+31.9 %, L3); 4 = power 1.6 (+17.6 %, L4); 5 = every 13 frames (+13.7 %, L5); 6 = power 2 (+22.0 %, L6).

**Why this order.** The first options keep the cannon's way of aiming: Drill aims like the cannon, and Rockets 1 flies straight and needs no new skill. Rockets are an early "special upgrade" the child can see. Drill, Rockets, Lightning and Laser all arrive (positions 1-6) before the first sub step (7). Split comes at position 11 because it changes aiming (H15). Steps of one weapon are at least 3 positions apart. (By the eligibility rule a window never holds two steps of one weapon; the skip rule of 6.1 covers a 3/4 step and a 4/4 card in the same quiz.) The weak late steps (+2-4 %) come last.

### 6.3 Window examples

| Taken so far (path) | Window shown on a 4/4 |
|---|---|
| nothing | Drill 1 · Rockets 1 |
| Rockets 1 | Drill 1 · Lightning 1 |
| Rockets 1, Drill 1 | Lightning 1 · Drill 2 |
| Drill 1-2, Rockets 1-2, Lightning 1, Laser 1 | Lightning 2 · Rockets 3 (Aim) |
| Cannon maxed, the same state: 3 right takes the head, Lightning 2; then on 4/4 | Rockets 3 · Laser 2 |
| Rockets-first order (6.4), cannon maxed, nothing taken: 3 right takes Rockets 1; then on 4/4 | Drill 1 · Lightning 1, **not** Drill 1 · Rockets 2: the skip rule stops 2 rockets in one quiz (5.5) |

### 6.4 Alternative order ("rockets first", MODEL)

Rockets 1, Drill 1, Rockets 2, Lightning 1, Drill 2, Laser 1, Rockets 3, Lightning 2, Laser 2, Drill 3, Lightning 3, Split 1, Rockets 4, Laser 3, Lightning 4, Split 2, Laser 4, Rockets 5, Lightning 5, Laser 5, Split 3.

- **Model result.** Nearly identical: FP_REF L8 15.0 (drill first: 15.3), typical 1.01-1.15 × T, the same quiz load.
- **The difference is experience.** Rockets come one card earlier and the second rocket arrives sooner.
- **Also rejected: the owner's original tree order.** Cannon, split, drill, rockets, lightning, laser puts split second, which Feedback 3 rules out.

### 6.5 The capsule icon (H8)

The capsule kind must be recomputed whenever the loadout changes while capsules are falling. Two capsules can be on screen, and the first quiz can max the cannon or take the path head.

| Option | Shows | For | Against |
|---|---|---|---|
| **A (PROPOSAL)** | What 3 right gives: the cannon icon with its next level number; after the cannon is maxed, the path head's weapon icon; the star when everything is maxed. | Exactly H8; one icon; readable at capsule size (a 44 px box) on a touchscreen. | At L1-L6 every capsule looks the same (contradiction 7). The 4/4 bonus is not on the capsule. |
| B | A plus two small badges for the 4/4 window. | Complete. | Badges of about 10 px are unreadable while falling; more reading load. |
| C | Only the 4/4 window icons. | Shows the variety. | Does not match the 3/4 result (breaks H8). |
| D | A generic power-up icon; the quiz title says the reward. | Never wrong. | Fails H8 as written. |

With A, the quiz title carries the bonus: "Power-up: Power Cannon +1 · all 4 right: choose Drill Shot or Rockets".

### 6.6 Totals and cadence (MODEL, typical child, 2 carriers from L5)

| | L1-L4 | L5-L12 | L13-L20 |
|---|---|---|---|
| Quizzes per level (capsules caught) | 0.97-0.98 | 1.81-1.84 | 1.81-1.84 |
| Questions per level | 3.2-3.4 | 6.1-6.3 | 6.1-6.3 |
| 3+ right per level | 0.63-0.67 | 1.19-1.29 | 1.18 → 0.11 (nothing left) |
| 4/4 picks per level | 0.32-0.34 | 0.58-0.65 | 0.56 → 0.04 |
| Steps at level start | 0, 1, 2, 3 | 4 → 17 | 19 → 26 |
| Everything maxed | 0 % | 0 % | 4 % (L13), 54 % (L17), 90 % (L20) |

Steps total: 26 (CURRENT 39). The cannon is maxed by L6 for a typical child.

### 6.7 Star capsule, and what "maxed" means

- **Cannon maxed.** 3/4 moves to the path head (6.1). The icon follows (6.5 A).
- **Everything maxed.** The capsule is a gold star. The quiz is the same and the rule is CURRENT: 3 right → 500 × level points, 4 right → 1000 × level.
- **Optional (F4).** 4 right on a star also gives +1 life, up to a cap. It is not modelled.
- **The learning continues.** A typical child reaches this from about L17, and 1.8 quizzes per level remain.

### 6.8 Code touched by the proposal (for scope, not for review)

`upgradeRules.ts` (the rule and the window), a new `upgradePath.ts` (the order), `sim/drops.ts` (the capsule kind from the loadout, recomputed), `UpgradePickScreen.tsx` (2 cards), `weaponInfo.ts` (texts), `types.ts`/`config.ts` (tracks and numbers), `firepower.ts` (new tables), `ladder.ts`/`levelPlan.ts`/`levels.ts` (section 7), and tests B3/B4/B7 plus the new ones from 5.5 and 7.4.

---

## 7. PROPOSED rebalancing

### 7.1 Diagnosis (CURRENT, MODEL)

- **Maxed against base: 119.94 / 3.33 = 36.0x.** The bullet family supplies 78.79 (66 %), then laser 16.07, lightning 14.3, rockets 10.78. The bullet family multiplies three factors: cannon power 4x, split 2.5x (6 bolts at full power, slower volley) and pierce 2.4x (on a 6-bolt volley): 4 × 2.5 × 2.4 = 23.7x on the bullet alone. Stacking, not any single step, makes the curve steep.
- **Largest steps inside the maxed loadout:** pierce 1 +23.68; cannon 4 and 5 +19.70 each; split 1 +17.61; pierce 2 +14.82; cannon 2 and 3 +9.85 each; split 4 and 5 +9.30 and +9.45.
- **Largest steps from the base cannon:** cannon 4 and 5 +3.33 each (+50 %, +33 %); laser 1 +2.76 (+83 %); pierce 1 +2.60 (+78 %); rockets 1 +2.39 (+72 %).
- **Per step a typical child takes** (1,500 runs):

  | | Mean gain | L1 | L2 | L3 | L8 | L12 | L20 | Steps ≥ +25 % | New weapon at level 1 |
  |---|---|---|---|---|---|---|---|---|---|
  | CURRENT v3 | +11.8 % | +51 % | +38 % | +30 % | +11 % | +7.9 % | +3.5 % | 16 % | +33.9 % |
  | PROPOSAL v4 | +9.2 % | +23 % | +27 % | +22.5 % | +7.5 % | +4.4 % | +2.7 % | 8 % | +14.8 % |

- **FP_REF growth.** L1 → L8: v3 7.0x, v4 4.6x. L1 → L20: v3 31.4x, v4 9.1x.
- **Hit counts.** In v3, cannon 3 (two steps, about L3) already kills B in 1 hit and C in 2. In v4 that happens at cannon 6 (about L6-L7).

### 7.2 Flatter numbers per weapon (PROPOSAL)

| Weapon | CURRENT (v3) | PROPOSAL (v4) | Family FP maxed v3 → v4 |
|---|---|---|---|
| Power Cannon | 5 levels: power 1/1.5/2/3/4, every 18 f | 6 levels: 18 f P1 → 15 f → P1.34 → P1.6 → 13 f → P2 (FP 3.33 / 4.00 / 5.36 / 6.40 / 7.38 / 9.23) | bullet family 78.79 → 19.85 |
| Split Shot | 5 levels, 2-6 bolts at 4° | 3 levels, 2/3/4 bolts at a 20° gap, full power per bolt. The volley interval is 1.01/1.58/1.44 × the cannon's (at 13 f: 13/21/19 f), so 2/3/4 bolts are worth 1.20/1.32/1.42x | (in bullet) |
| Drill Shot | 3 levels, every bolt passes 1/2/3 | 3 levels; every 3rd volley is a drill volley whose bolts pass 1/2/3 (a distinct sprite) | (in bullet) |
| Rockets | 7 levels, every 90 f, damage 2 → 1.6 | 5 levels: 1, 2 rockets, Aim, 3 rockets, Freeze. Damage 1.5 per rocket at every level; volley every 120/129/138 f for 1/2/3 rockets (the model's 1.5/1.4/1.3 at 120 f is FP-identical) | 10.78 → 3.75 |
| Lightning | 10 levels, every 60 f, strength 1-3, jumps 0-5 | 5 levels: zap, +1 jump, strength 1.5, +1 jump, +1 jump; every 90 f | 14.30 → 3.49 |
| Laser Beam | 10 levels, every 60 f, pulse 1-2.6, beams 1-6 | 5 levels: beam, pulse 1.3, 2 beams, pulse 1.6, 3 beams; every 120 f | 16.07 → 3.31 |
| **Total maxed** | 119.94 (36.0x), 39 steps | **30.40 (9.1x), 26 steps** | |

- **Monotonicity (MODEL).** All 20,736 v4 loadouts were checked: no single +1 lowers FP. A first draft at a 10° gap had 5,184 such drops (2 or 4 bolts have no centre bolt, so with drill they could hit less than fewer bolts); the split share now has v3's no-loss floor, so each extra bolt adds ≥ 1 % at every Drill level 0-3.
- **"Not lined up / lined up" FP ratio** (standing still against aiming; MODEL):

  | Loadout | v3 | v4 |
  |---|---|---|
  | base | 0.44 | 0.44 |
  | typical L8 | 0.61 | 0.47 |
  | typical L12 (v4 has 2 bolts) | - | 0.90 |
  | maxed | 0.84 | 0.95 |

- **Aim-free share of FP** (rockets + lightning): typical L8 is 0.30 in v3 and 0.13 in v4; maxed is 0.21 in v3 and 0.24 in v4.

### 7.3 Difficulty rule (PROPOSAL)

| Knob | CURRENT | PROPOSAL | Why |
|---|---|---|---|
| α (surcharge exponent) | 0.5 | 0.5 | With the flatter curve the strong learner's ratio is 1.26-1.51, so +0 to +2 rungs. At α 0.75 or 1 only L3-L5 and L8-L12 move (Appendix A, section 10). |
| Surcharge cap | 6 rungs | 4 rungs | A safety limit only: with α 0.5 the cap binds nowhere in the v4 model (4 and 6 give identical results); it limits the jump if α is raised. |
| Discount | ratio < 0.6, ≤ 2 rungs | same | Weak learner at 1.4-1.9 × T (7.5). |
| Waves per rung | 1, 2, 1, then 2 at 4-6, 3 at 7-11, 4 at 12-16, 5 at 17-18, 6 at 19+ | 1 at rungs 1-3, 2 at 4-8, 3 at 9-14, 4 at 15+ | Each wave lasts at least its hook (about 7 s, MEASURED); fewer, fuller waves. v3's rung 2 (2 waves, 50 HP) is 1.4x over the v4 target. |
| Minimum step per rung | +4 % | +4 % to rung 16, +2 % after | FP stops rising at about L17. |
| Pressure after L16 | keeps rising to L20 (path 4.0, hook 4.5, dives 5 s, bomb speed 4.5) | **frozen at L16's values** | With FP flat and pressure rising, typical L17-L20 would take 1.24-1.56 × T (`V4_LATE=grow`). Cost: L16-L20 differ in layout and paths, not in difficulty. |
| T(L) | min(40, 12 + 2(L − 1)) | same | |

### 7.4 Keeping the hits-per-enemy rule (H14)

1. **Unchanged.** Tier HP and bubble sizes stay fixed, and B6 stays as it is. Difficulty comes from the tier mix, bubbles, waves and pressure.
2. **v4 cannon hits to kill** (bolts and split bolts alike). The hit count of a tier changes only at cannon 3, 4 and 6:

| Tier (HP) | Cannon 1 (P1) | 2 (P1) | 3 (P1.34) | 4 (P1.6) | 5 (P1.6) | 6 (P2) |
|---|---|---|---|---|---|---|
| A (1) | 1 | 1 | 1 | 1 | 1 | 1 |
| B (2) | 2 | 2 | 2 | 2 | 2 | 1 |
| C (4) | 4 | 4 | 3 | 3 | 3 | 2 |
| D (3) | 3 | 3 | 3 | 2 | 2 | 2 |
| E (8) | 8 | 8 | 6 | 5 | 5 | 4 |
| G (16) | 16 | 16 | 12 | 10 | 10 | 8 |

   The odd power 1.34 is chosen for the hits: 4/1.34 = 2.99 makes C a 3-hit germ, and 8/1.34 makes E a 6-hit germ. The child sees hits, never the power.
3. **New invariant (PROPOSAL, test B10).** A weapon's damage per hit never falls when that weapon is upgraded. Rockets keep 1.5 per rocket and laser beams keep the full pulse per beam; the volley rate absorbs the share, so FP is unchanged by construction. CURRENT breaks this twice: rocket damage 2 → 1.9 (B needs 2 rockets instead of 1), and a second laser beam carries 0.63 of the pulse. The price: the laser pulses every 190 frames with 2 beams and every 179 with 3, which is slow (Q10). Option B: accept the CURRENT reduction, at the cost of a visible "my rockets got weaker".

### 7.5 Model tables (MODEL, v4 defaults: gap 20°, drill first, α 0.5, cap 4, late cap, 2 carriers from L5)

**L1-L20: three profiles against T** (clear seconds, × T). Rung L composition per wave: see Appendix A.

| L | T | Rung L: germs / waves / rows · tiers · HP | Typical: FP_REF · clear (× T) | None: rung · clear (× T) | Maxed (FP 30.4): rung · clear (× T) | v3 typical MEASURED (× T) |
|---|---|---|---|---|---|---|
| 1 | 12 | 20/1/4 · AB · 30 | 3.3 · 12.9 (1.07) | r1 · 12.9 (1.1) | r4 · 4.3 (0.36) | 13.5 (1.13) |
| 2 | 14 | 20/1/4 · B · 40 | 4.0 · 14.3 (1.02) | r2 · 17.1 (1.2) | r5 · 6.0 (0.43) | 15.4 (1.10) |
| 3 | 16 | 20/1/4 · ABC · 45 | 5.3 · 17.3 (1.08) | r3 · 26.6 (1.7) | r5 · 8.6 (0.54) | 15.6 (0.98) |
| 4 | 18 | 40/2/4 · ABC · 60 | 6.7 · 18.5 (1.03) | r3 · 24.3 (1.4) | r5 · 7.5 (0.42) | 20.4 (1.13) |
| 5 | 20 | 40/2/4 · ABCD · 95 | 7.7 · 20.5 (1.02) | r4 · 29.7 (1.5) | r8 · 9.5 (0.48) | 22.8 (1.14) |
| 6 | 22 | 40/2/4 · BCDE · 130 | 9.4 · 23.3 (1.06) | r5 · 47.3 (2.1) | r8 · 9.7 (0.44) | 26.3 (1.20) |
| 7 | 24 | 40/2/4 · BCDE · 140 | 13.0 · 25.2 (1.05) | r5 · 63.7 (2.7) | r8 · 12.9 (0.54) | 30.9 (1.29) |
| 8 | 26 | 40/2/4 · BCDE · 150 | 15.3 · 29.3 (1.13) | r6 · 107.0 (4.1) | r8 · 16.2 (0.62) | 35.8 (1.38) |
| 9 | 28 | 75/3/5 · BCDE · 255 | 17.0 · 28.6 (1.02) | r7 · 68.8 (2.5) | r10 · 21.2 (0.76) | 33.8 (1.21) |
| 10 | 30 | 75/3/5 · BCDG · 315 | 18.6 · 30.4 (1.01) | r8 · 71.8 (2.4) | r12 · 23.9 (0.80) | 34.8 (1.16) |
| 11 | 32 | 75/3/5 · BCDG · 365 | 20.0 · 32.7 (1.02) | r9 · 122.9 (3.8) | r12 · 23.9 (0.75) | 35.5 (1.11) |
| 12 | 34 | 75/3/5 · BCDG · 385 | 23.2 · 36.0 (1.06) | r10 · 182.7 (5.4) | r12 · 28.5 (0.84) | 40.7 (1.20) |
| 13 | 36 | 75/3/5 · CDEG · 555 | 24.7 · 37.2 (1.03) | r11 · 166.5 (4.6) | r14 · 34.2 (0.95) | 39.9 (1.11) |
| 14 | 38 | 75/3/5 · CDEG · 615 | 26.4 · 38.6 (1.01) | r12 · 178.7 (4.7) | r15 · 37.9 (1.00) | 43.5 (1.14) |
| 15 | 40 | 100/4/5 · CDG · 660 | 28.1 · 40.6 (1.02) | r13 · 240.9 (6.0) | r15 · 38.1 (0.95) | 43.6 (1.09) |
| 16 | 40 | 100/4/5 · CDG · 700 | 28.8 · 41.8 (1.04) | r14 · 270.7 (6.8) | r16 · 40.0 (1.00) | 41.9 (1.05) |
| 17 | 40 | 100/4/5 · CDEG · 720 | 30.4 · 40.9 (1.02) | r15 · 291.6 (7.3) | r17 · 41.0 (1.02) | 46.3 (1.16) |
| 18 | 40 | 100/4/5 · CDEG · 740 | 30.4 · 41.9 (1.05) | r16 · 309.1 (7.7) | r18 · 42.0 (1.05) | 45.3 (1.13) |
| 19 | 40 | 100/4/5 · CDEG · 760 | 30.4 · 43.0 (1.07) | r17 · 317.8 (7.9) | r19 · 43.0 (1.07) | 52.7 (1.32) |
| 20 | 40 | 100/4/5 · CDEG · 780 | 30.4 · 44.0 (1.10) | r18 · 326.5 (8.2) | r20 · 44.0 (1.10) | 52.7 (1.32) |

Reading the table:
- **Typical** is 1.01-1.13 × T. The worst is L8, caused by the +4 % floor.
- **None** is 1.1-1.7 × T at L1-L4 and 2.1-8.2 × T from L6.
- **Maxed (L1-L8).** The model puts maxed at 0.36-0.62 × T, but the real game bounds each wave at about 7 s by its hook. Expect maxed at L3-L8 to be near the typical time, not below it (3.9).
- **Maxed (L13+).** Maxed approaches typical from L15 and equals it from L17, where the median child is maxed.

**Weak and strong learners** (FP · rung · clear s; × T):

| L | Weak FP (× typical) | Weak rung · clear (× T) | Strong FP (× typical) | Strong rung · clear (× T) | Strong all maxed |
|---|---|---|---|---|---|
| 3 | 4.0 (0.75) | r3 · 22.5 (1.41) | 6.8 (1.26) | r3 · 14.1 (0.88) | 0 % |
| 5 | 5.0 (0.65) | r5 · 31.0 (1.55) | 10.7 (1.38) | r5 · 15.4 (0.77) | 0 % |
| 8 | 7.4 (0.48) | r6 · 49.6 (1.91) | 22.0 (1.43) | r8 · 21.6 (0.83) | 0 % |
| 10 | 9.3 (0.50) | r9 · 45.9 (1.53) | 28.1 (1.51) | r12 · 25.4 (0.85) | 7 % |
| 12 | 12.3 (0.53) | r10 · 52.1 (1.53) | 30.4 (1.31) | r12 · 28.4 (0.84) | 82 % |
| 15 | 15.3 (0.55) | r14 · 61.7 (1.54) | 30.4 (1.08) | r15 · 38.1 (0.95) | 100 % |
| 20 | 18.6 (0.61) | r20 · 67.3 (1.68) | 30.4 (1.00) | r20 · 44.0 (1.10) | 100 % |

The weak learner has 13 steps at L20 (typical 26).

**Ladder v4 (rungs 1-20, HP):** 30, 40, 45, 60, 95, 130, 140, 150, 255, 315, 365, 385, 555, 615, 660, 700, 720, 740, 760, 780. The headroom rungs 21-26 run 860 to 1320. These rungs sit on the minimum step: 3, 7, 8, 12, 16-20.

### 7.6 Variants (MODEL; each changes one knob from the defaults)

| Variant | FP maxed | FP_REF L8 / L12 / L20 | Typical × T (worst) | None × T at L8 / L20 | Quiz : play | Session to end of L20 | Typical all maxed at L20 |
|---|---|---|---|---|---|---|---|
| **Defaults** | 30.4 | 15.3 / 23.2 / 30.4 | 1.01-1.13 (L8) | 4.1 / 8.2 | 1.43-3.01 | 29.5 min | 90 % |
| 1 carrier every level (`V4_CARRIERS=1`) | 30.4 | 11.5 / 16.7 / 24.7 | 1.00-1.27 (L8) | 3.7 / 6.2 | **0.80-2.60** | **21.8 min** | **3 %** |
| Rockets-first order | 30.4 | 15.0 / 22.7 / 30.4 | 1.01-1.15 (L8) | 4.1 / 8.2 | 1.43-3.01 | 29.5 min | 90 % |
| Pressure keeps rising after L16 | 30.4 | 15.3 / 23.2 / 30.4 | 1.01-**1.56** (L20) | 4.1 / 11.5 | 1.00-3.01 | 30.4 min | 90 % |
| v3 waves per rung | 30.4 | 15.3 / 23.2 / 30.4 | 1.00-**1.38** (L2) | 4.1 / 8.1 | 1.35-3.01 | 29.9 min | 90 % |
| Split 2 levels only (2, 3 bolts; 25 steps) | 29.3 | 15.3 / 23.2 / 29.3 | 1.01-1.14 (L20) | 4.1 / 8.2 | 1.38-3.01 | 29.6 min | 93 % |
| α = 1 | 30.4 | 15.3 / 23.2 / 30.4 | 1.01-1.13 (L8) | 4.1 / 8.2 | 1.43-3.01 | 29.5 min | 90 % |
| Split gap 16° | 29.3 | 15.3 / 21.3 / 29.3 | 1.00-1.15 (L12) | 4.1 / 8.2 | 1.38-3.01 | 29.7 min | 90 % |

- **Split 2 levels only.** Maxed "not lined up / lined up" drops from 0.95 to 0.77.
- **1 carrier every level.** Halves the quiz time from L5 and keeps upgrades meaningful to L20. The price: fewer upgrades per level (about 1 instead of 1.85) and the L8 time at 1.27 × T.

### 7.7 Every assumption in the model

1. **Learners.** The probabilities of 3.8, with answers independent and no fatigue or learning during a session.
2. **The 4/4 pick** is a coin flip between the 2 cards. Real children may prefer the more visible weapon.
3. **κ = 0.7** for every weapon, including the ones that do not need aiming.
4. **h.** The v3 flight measurement with WP5's `H_SCALE` (L7 0.739, L8 0.61, L12 0.825). L17-L20 reuse L16's h (the late cap is a proposal, not measured).
5. **Hit tables** for the 20° gap, the drill period and the rocket and laser rates are computed from the model's geometry. None of them is measured in the simulation.
6. **Clear times** ignore bombs, lives, the reach rule, overkill, bubble overflow, missile flight time and the hook bound per wave.
7. **Quiz time.** 10 s per question, a 1.5 s level banner, a quiz that ends at the first wrong answer.
8. **FP_REF** is the median of 1,500 runs (seeds 1000-2499); FP is taken at level start.
9. **Utility steps.** Freeze and Aim's dodging value are not counted, except Aim's hits.

---

## 8. Risks and unknowns

### 8.1 Model weaknesses

1. **The aiming is a bot's.** The bot re-aims every 12 frames and always finds the lowest targetable germ. A child tracks moving rows worse, so every flying level takes longer than modelled, L3-L8 most.
2. **"Lined up" is a bolt-centric definition** (the ship's centre under a germ). With 2 or 4 bolts the best aim is between two germs, so the model under-rates even splits for a skilled child and over-rates "standing still".
3. **No pressure in the clear time.** Bombs, lives and the reach rule are absent. B2 shows that pressure, not HP, decides whether the base cannon survives L8. The v4 rung 6 has 130 HP against v3's 190, so the base cannon will clear L8 more easily than today (UNKNOWN by how much).
4. **No hook bound.** The maxed times at L1-L8 (0.36-0.62 × T) are optimistic.
5. **One κ.** Aim-free weapons have a higher real κ, but their measured h is lower (electric 0.55-0.76).
6. **The calibration was made on v3 loadouts** (bullet share about 0.6-0.7). v4's mix is bullet-heavier (0.65-1.00), so `H_SCALE` may not carry over.
7. **FP has no value for utilities** (Freeze, Aim's dodge relief) and no value for safety (killing bombers first).
8. **One seed set and medians.** The tails (p10, p90) are reported only for FP, not for clear times.
9. **The fitter is greedy.** It adds the cheapest HP, so rung compositions are arithmetic, not designed for fun or for variety.
10. **Quiz time is a guess.** At 5 s per question the quiz : play ratio halves; at 20 s it doubles.

### 8.2 The child's experience

| Concern | Evidence | Mitigation in the proposal | Open |
|---|---|---|---|
| **Quiz fatigue / quizzes per game minute** | Typical (MODEL): 0.98 quizzes per level at L1-L4 (about 4.6 per minute of play at L1), 1.84 per level from L5 (5.4 per play minute at L5, 3.8 at L8, 2.5 at L20). That is 6.2 questions per level from L5. At 10 s per question, quiz : play = 2.6 at L1, **3.0 at L5**, 2.2 at L8, 1.4 at L20. | None by default. Variant: 1 carrier per level (0.8-2.6). | The real seconds per question; whether the owner wants learning to dominate the time. |
| **Frustration (weak learner)** | 1.4-1.9 × T, so more time under bombs and more lives lost (lives are not modelled). | The discount, at most 2 rungs. | A stronger discount, or a "help" capsule? |
| **Tedium late** | Steps after L12 add +2-4 % FP. L16-L20 have the same difficulty (late cap). Everything is maxed for 54 % of typical children at L17. | Visible changes (extra beams, jumps, bolts) instead of FP; the star capsule. | Is a session that long realistic? Typical cumulative time: L8 9.2 min, L12 15.6 min, L20 29.5 min. |
| **Reading load** | Pick screen: 2 cards, each with an icon, a name (Drill Shot, Rockets, …) and one short line. Quiz title: 1 line. Reading questions themselves. | 2 cards instead of 6. | Should the cards show the effect as a picture (2 bolts, 3 bolts) rather than text? |
| **Touchscreen** | Left/right on-screen buttons. The cards are tapped right after a quiz. | Tap guard (CURRENT); 2 large cards. | A mis-tap on "No thanks"? Card size at the touchscreen's resolution: UNKNOWN. |
| **Every early capsule looks the same** | Option A icons: the cannon at L1-L6. | The quiz title names the 4/4 options. | Does this lose the "special upgrade" excitement of the original request? |

### 8.3 Standing still (H13)

- **What forces movement.** The hooks do, not FP. MEASURED (B5): a parked ship loses all 3 lives by L3 with any loadout.
- **What the proposal does to it.** Aim-free weapons stay small: rockets and lightning are 13 % of typical FP at L8 (v3: 30 %). But split weakens aiming: the "not lined up / lined up" ratio is 1.00 for cannon 6 with 2 bolts and 1.02 with 4 bolts; typical L12 has 0.90, maxed 0.95.
- **Consequence.** From about L11 a typical child loses little FP by not aiming. They still dodge hooks and bombs, but the aiming skill matters less.
- **Options.** (a) Split 2 levels only (maxed 0.77). (b) A gap of 16° (no change in the ratio). (c) Accept it: dodging is the late-game skill.

### 8.4 Dynamic difficulty punishing good answers

- **The mechanism.** More right answers → more FP → a surcharge. At α = 0.5, a child with 1.5 × FP_REF gets a rung with about 1.22 × the HP and clears it in about 0.82 × the time: still faster, but not 1.5x faster. The strong learner is at 0.77-0.88 × T up to L12, then equal to typical once maxed.
- **The risk.** A child or a parent notices "the better I answer, the harder it gets".
- **Mitigations.** The surcharge is invisible (no tier gets more HP, only more tough germs and bubbles), reads FP and never answers, is capped at 4 rungs and changes only at level start.
- **UNKNOWN.** Whether children notice it. The play test can ask.

### 8.5 Worst-case performance (H3)

| | CURRENT maxed | PROPOSAL maxed |
|---|---|---|
| Bolts per volley | 6 | 4 |
| Rockets per volley / interval | 5 / 90 f | 3 / 138 f |
| Laser beams per pulse / interval | 6 / 60 f | 3 / 179 f (with B10) or 120 f |
| Lightning jumps / interval | 5 / 60 f | 3 / 90 f |
| Germs on screen (one wave) | up to 25 | up to 25 |
| Waves per rung at L19-L20 | 6 | 4 |

All entities come from preallocated pools, so the proposal lowers the worst case. Real frame times on the touchscreen device under a maxed loadout, a hook, a dive and 10 bombers are UNKNOWN: measure in the play test.

---

## 9. Questions for the reviewer

1. **Is FP the right single metric?** It is static, loadout-only and measured lined up. Alternatives: a metric with an "unaimed" share, or two numbers (aimed FP, unaimed FP).
2. **Is α = 0.5 justified?** Literature on dynamic difficulty adjustment (DDA, e.g. Hunicke 2005; flow-channel models) and on rubber-banding (racing games) suggests partial compensation. Is there a better-founded value, or should the surcharge apply only to strong deviation (ratio > 1.3)?
3. **Is the ladder too steep or too flat?** T rises 2 s a level to 40 s at L15, and the waves per rung are 1/2/3/4. Are 40-second levels with 4 waves right for ages 7-9?
4. **The late cap.** Is freezing pressure at L16 acceptable, or should T rise (to about 50 s at L20) or the game end at L16-L18 with a final level?
5. **The order for ages 7-9.** Is drill first, then rockets, lightning and laser right? Or should the most visible weapon (rockets) always come first? Is split at position 11 too late for the owner's intent?
6. **Step count.** Are 26 steps (CURRENT 39) right? Or too few, given that the typical child is maxed at L17, which leaves 3+ levels with nothing to earn?
7. **Quiz cadence against drop cadence.** The default has 1 capsule per level to L4 and 2 from L5; quiz : play is 1.4-3.0 at 10 s per question. Is that acceptable in a learning game, or should it be 1 carrier per level, or fewer questions (3) on the second capsule of a level?
8. **The window rule.** Galaga's dual fighter and Chicken Invaders' typed power-ups use no choice; Vampire Survivors and other roguelites offer 3-4 random options. Is "2 options from a fixed order" a known pattern with known pitfalls (choice paralysis, dominated options)? Should one card always be "+1 on a weapon you have" and the other "a new weapon"?
9. **"No thanks".** Keep it? It lets a child refuse split; it also lets the window stall.
10. **The new invariant B10.** Should a weapon's per-hit damage never fall with its own upgrades, at the cost of slower rocket and laser volleys? Or is the CURRENT per-rocket and per-beam reduction acceptable?
11. **The split angle.** Is 20° visibly "an angle" on a touchscreen at the game's scale? Should 70° be read as the last level's full fan (60° proposed)?
12. **The capsule icon.** Is option A, where every capsule is the cannon until about L6, enough "special upgrades from time to time"?
13. **1-2 right.** Should it earn points (proposed as optional) or nothing? Is the first-wrong stop too harsh for ages 7-9?
14. **The rocket report.** Do you agree with the likely cause (two steps in one quiz) and the three regression tests?
15. **Simulation and telemetry plan.** What should the balance bot or a local, opt-in session log record? Proposed: clear time per level, lives lost by cause, seconds per question, capsules seen and caught, 4/4 card chosen (first or second), time on the pick screen, level reached per session, session length.
16. **Play-test measures.** What should the owner observe, beyond "feels balanced"? Proposed: does the child move between hooks; can the child tell what a capsule will give; which card does the child choose, and why; does the child read the card text; frustration during quizzes; the first level where a life is lost.
17. **The weak learner.** At 1.4-1.9 × T, is a discount of at most 2 rungs enough? Or should the discount also soften pressure (fewer bombs) for a weak loadout, which today is never done?
18. **Contradictions.** Which requirements in 2.2 contradict each other beyond the eight listed, and how would you resolve each?
19. **The none profile.** B2 ("the base cannon fails L8") did not hold in v3 and will hold less in v4 (a lower rung 6). Should H11 ("a harder time") be read as "slower" rather than "fails"?
20. **What would you cut?** If one rule of section 6 or 7 had to go to keep the game simple for the child, which?

---

## 10. Status

- **Built (CURRENT, on the branch, uncommitted):**
  - weapons v2 (WP1-WP5): 6 weapons, 39 steps, the FP tables, the reward rule and pick screen of 3.3, carriers, pity and spare, the star capsule;
  - flight paths from L3 with hooks, dives and hush;
  - the balance bot (B1-B9) and the WP5 ladder refit.
- **WP5 is finished (2026-11-28).** The CURRENT numbers in this document are the final v3 ladder after its refit.
- **Built on 2026-11-30, after this review.** The reward model (section 6: the rule, the drill-first path, capsule option A), the rebalancing (section 7, with one carrier a level), the regression tests of 5.5 and the invariant B10 (7.4). The owner also removed chance from the drops. One departure: the 4-right bonus is not in the quiz title (6.5) but on the line under it, because the title has room for one line. Section 3 and the rest of this status describe the build before v4; what v4 measured is in `design-v2-weapons.md` 4.11.
- **Not done.** The owner's play test of a v4 build; real seconds per question; frame times on the touchscreen.

### MEASURED BALANCE

The final WP5 measurements (5 seeds; typical loadout 25 runs per level) are in section 3.9. Summary: the base cannon clears L1-L6 with no life lost, clears L7 only after losing lives, clears L8 on 4 of 5 seeds in 78-91 s with 1-2 lives lost, and fails L9-L12; the typical loadout clears L1-L12 in 13.5-40.7 s (L7 +29 %, L8 +38 %, L12 +20 % over the target time, because of the ladder minimum step and the roughly 7 s hook floor per wave); the maxed loadout clears in 5.7-32.8 s with no life lost; a parked ship loses all 3 lives at L3-L12 (all by hooks until L6). Four design claims did not hold (B2 as written, typical within +10 % of target, maxed always faster than target, clears every wave during its entry); they are listed in `design-v2-weapons.md` section 4.10.

---

## Appendix A. The model script

**Where.** `review-model-v4.mjs`, a throwaway Node script saved next to this document (not game code). Only its proposal-specific part is excerpted below; the rest is the v3 model of `design-v2-weapons.md` Appendix A, so send the .mjs file together with this document if the reviewer should re-run it.

**How it was built.**
- Start from the balance model in Appendix A of `docs/tasks/space-invaders/design-v2-weapons.md`, including the WP5 `H_SCALE` calibration.
- Its v3 output was checked line for line against that document's Appendix B: identical.
- Then: v4 weapon numbers, the v4 reward rule and path, v4 waves, the minimum step, the late cap and the variants. Geometry, the flight simulation and h are unchanged.

**Run.** `node review-model-v4.mjs`. It needs Node 18+ and no packages, takes about 8 s, and writes 11 markdown sections to stdout. Environment variables, one knob each:

| Variable | Default | Effect |
|---|---|---|
| `V4_SPLIT_GAP` | 20 | Degrees between neighbouring split bolts. |
| `V4_SPLIT_MAX` | 3 | Split levels (2 = 2 and 3 bolts only). |
| `V4_ORDER` | drill first | `rockets-first` uses the alternative of 6.4. |
| `V4_WAVES` | v4 | `v3` restores the CURRENT waves per rung. |
| `V4_ALPHA` | 0.5 | Surcharge exponent. |
| `V4_MAX_SURCHARGE` | 4 | Surcharge cap in rungs. |
| `V4_LATE` | cap | `grow` keeps pressure rising after L16. |
| `V4_CARRIERS` | 1 to L4, then 2 | `1` = one carrier every level. |

**Output sections.** (1) split geometry · (2) v3 against v4 · (3) steps with gains · (4) the typical child per level · (5) ladder · (6) L1-L20 · (7) weak and strong learners · (8) hits to kill · (9) FP monotonicity (exhaustive) · (10) surcharge sensitivity · (11) quiz time against play time.

**The proposal-specific code** (everything else is the documented v3 model):

```js
const V4 = {
    cannon: [{ i: 18, p: 1 }, { i: 15, p: 1 }, { i: 15, p: 1.34 }, { i: 15, p: 1.6 }, { i: 13, p: 1.6 }, { i: 13, p: 2 }],
    splitGapDeg: 20,                      // degrees between neighbouring bolts (v3: 4)
    splitWorth: [1, 1.2, 1.32, 1.42],     // parts 1..4: worth x of the unsplit cannon, lined up, no drill
    drillPeriod: 3,                       // every 3rd volley is a drill volley (passes = Drill level)
    missile: { interval: 120, perMissile: [1.5, 1.4, 1.3] }, // FP-identical to 1.5 at 120/129/138 f
    electric: { interval: 90, strength: [1, 1.5] },
    laser: { interval: 120, pulse: [1, 1.3, 1.6] },
};
const TRACKS = { cannon: 6 x 'M', split: ['M','M','M'], pierce: ['M','M','M'],
    missile: ['M','M','S','M','S'], electric: ['M','S','M','S','S'], laser: ['M','M','S','M','S'] };

// Split share of the volley rate, raised so that adding a bolt never lowers FP at any Drill level 0..3 (+1 %).
const mixDrill = (n, k) => k > 0 ? ((P - 1) * H(n, 0) + H(n, k)) / P : H(n, 0);
SHARE[1] = 1;
for (n = 2..4) SHARE[n] = max(worth[n] * H(1, 0) / H(n, 0),
                              max over k of SHARE[n-1] * mixDrill(n-1, k) * 1.01 / mixDrill(n, k));
bullet = (60 / cannon.i) * cannon.p * SHARE[n] * mixDrill(n, drill);

// Reward rule: 3 right -> mainStep; 4 right -> mainStep, then one of window2(load, mainStep's weapon).
const eligible = (load, [id, lv]) => lv <= MAXL[id] && load[id] === lv - 1;
function window2(load, skipId) { /* first two eligible PATH entries whose weapon is not skipId */ }
function mainStep(load) { return load.cannon < 6 ? ['cannon', load.cannon + 1] : window2(load)[0] ?? null; } // null: star

// Ladder: waves per rung, minimum step, late cap.
const WAVES_V4 = r => (r <= 3 ? 1 : r <= 8 ? 2 : r <= 14 ? 3 : 4);
const RUNG_MIN_GROWTH_OF = r => (r > 16 ? 1.02 : 1.04);
for (L = 17..20) FLIGHT[L] = FLIGHT[16];   // pressure frozen after L16 (no H_SCALE above 16)

// planRung is unchanged from CURRENT except MAX_SURCHARGE 4.
```

**Re-running after a change.**
- Edit `V4` or `PATH` and rerun. Check that section 9 still reports 0 drops.
- Read the typical column of section 6 against T: the claim is within +10 %, worst L8 at +13 % (floor-bound).
- Compare a variant against the defaults with the 7.6 metrics: FP maxed, FP_REF L8/L12/L20, typical × T (worst), quiz : play, session minutes, share all maxed.
