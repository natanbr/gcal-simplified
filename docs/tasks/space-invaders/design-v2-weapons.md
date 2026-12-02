# Microbe Patrol — weapons v2 and flight paths: drops, reward rule, tech tree, firepower balance, moving formations

Design v3, 2026-11-28 (v2 was 2026-11-27). Built in WP1-WP5 on 2026-11-28; WP5 measured the real game and
recalibrated section 4 (4.10 has the results and the claims that did not hold). It covers two parts of `brief.md`: the
section "Owner feedback after the first play test (2026-11-27)" and the section "Owner answers and new requirement
(2026-11-28)". Where `design.md` and this document disagree, this document wins. It supersedes these parts of
`design.md`: the timed capsule, the upgrade quiz's +2 choice, the five old weapons and their tables, HP that grows
each level, the static formation from L3, and the balance test.

**What changed in v3 (2026-11-28)**
- The owner's answers are built in (section 10):
  - 1-2 right earns nothing (superseded by 4.12, the 2026-12-01 rule: 1-2 right now earn the base step).
  - Split = +0.25x per part (1.5x at 2 parts, 2.5x at 6). Every pellet does the cannon's full power and the volley
    is slower.
  - Pierce has 3 levels, so there are 39 upgrades.
  - A mild discount for a weak loadout: up to 2 rungs down when FP < 0.6 × `FP_REF`.
  - Once every weapon is maxed, a carrier drops a gold **star capsule** (bonus score).
- New section 5: **flight paths from L3**. It covers the entry loops, the hook along the ship's row, dives, the
  safe-lane guarantee, telegraphing and every interaction. Section 4.3 adds the moving hit rate, measured on the
  path geometry.
- Every number was rerun through the v3 model (Appendix A). The raw output is Appendix B. The ladder now has 1-6
  waves per rung, and rung 3 has a single wave.
- **Section numbers from 5 on moved by one:** drop rules are now 6, the reward rule 7, UI 8, the plan 9 (with the
  new WP3b) and the questions 10.

How to read it:
- Sections 2, 3, 5, 6 and 7 are the spec: exact types, numbers and rules. Build them as written. The reward rule in them
  (D7, D9, 2.1, 2.2, section 7, Q1) is superseded by 4.12 (the 2026-12-01 rule): build and test the reward rule against
  4.12.
- Section 4 is the expected outcome. It is what the balance test in WP5 checks.
- Section 10 lists the owner decisions: the answered ones and the new open ones. Each open one has a default, and
  the default is what you build.
- Every number comes from the model in Appendix A. It is a seeded Monte Carlo run plus a frame-stepped flight
  simulation on the real geometry. Never edit a number by hand: change the model, rerun it, and paste the new output.

---

## 1. Decisions

| # | Decision | Choice | Reason |
|---|---|---|---|
| D1 | Where capsules come from | A **carrier** germ in a wave holds the capsule and drops it where it dies. No timed capsules (`pickupCountdown` is removed). | Owner: "Power-ups drop from a killed hard enemy". A visible carrier gives a 7-9 year old a target to aim for ("shoot the shiny one"). |
| D2 | Which enemies are "hard" | In each wave: the enemies of the **two toughest tiers present** (by `ENEMY_HP`), never tier A. At L1-L2 the only hard tier is B. | Fits every level: at L1-L2 the waves hold only A and B, and later waves hold no A at all. |
| D3 | Carriers per level | 1 at L1-L4, 2 from L5. Counted by **level**, never by the surcharged rung. Carrier *i* sits in wave `floor(i × waves / carriers)`. | The first upgrade arrives in L1. A stronger loadout gets a harder level but not more capsules. |
| D4 | Drop rate | A carrier drops 100 %, every other germ 0 %. On the typical rung, per kill: 1/20 at L1 and L3, 1/40 at L2 and L4, 2/40 at L5-L6, 2/60 at L7-L8, 2/75 at L9-L11, 2/100 at L12-L16, 2/125 at L17-L18, 2/150 at L19-L20. | Deterministic and testable. A level never yields zero (the carrier's wave must be cleared) and never a flood (at most carriers + 1). |
| D5 | Pity timer | When a carrier is still alive 20 s (`PITY_FRAMES`) after its wave arrived, its mark moves on: the next hard germ killed drops the capsule. The timer runs only while the carrier is **targetable** (D31). | Covers a carrier hiding in the back rows of a slow level. It never runs while the carrier is off the field and cannot be shot. |
| D6 | A missed capsule | It is lost. **Once per level, and only while nothing was caught this level**, the next hard kill drops a replacement with a new roll. | No level ends with zero catches just because one capsule was missed. Missing on purpose cannot farm capsules. |
| D7 | What a capsule holds | Rolled when the capsule drops, with the world's seeded rng. Weights: not owned 3, owned below max 1, at max 0. **When every weight is 0 (everything maxed), the capsule is a gold star** (Q8). It asks the same 4-question quiz: 3 right = 500 × level bonus points, 4 right = 1000 × level (level capped at 20). *Superseded by 4.12, the 2026-12-01 rule: 1-2 right 500 × level, 3-4 right 1000 × level.* | The learning continues after the tree is full. Bonus score is the cleaner reward (section 7). |
| D8 | "Current weapon" (owner: "+1 on the current weapon") | **The capsule's weapon.** | The game has no selected weapon: every owned weapon fires at the same time. The capsule is the only weapon in play at that moment. |
| D9 | Reward rule | First answer wrong → `none`. First right but fewer than 3 right → `none` (Q1). 3 right → `plus1`. 4 right → `plus1-pick`: the +1, then one optional +1 on any weapon below its max (an owned one, or a new one starting at level 1), or "No thanks". A star capsule: 3 or 4 right → `star` with its points. *Superseded by 4.12, the 2026-12-01 rule: all 4 asked; 0 right `none`, 1-2 right `plus1`, 3-4 right `plus1-pick`.* | Owner rule, 2026-11-27, and the answer to Q1. "Optional" is honoured literally with the "No thanks" button. |
| D10 | Weapon ids | `cannon`, `split`, `pierce`, `missile`, `electric`, `laser`. `spread` is removed. | Owner's tech tree. `split` and `pierce` change the cannon's bullets; the other three fire on their own. Nothing replaces anything else. |
| D11 | Main and sub steps | One level number per weapon. A fixed track (`WEAPON_TRACK`) says whether each level is a **main** or a **sub** step. A +1 is always the next step on the track. | For ages 7-9 the rule stays "+1 = one more pip". The owner's sub-upgrades still exist. |
| D12 | Max levels | cannon 5, split 5, **pierce 3** (Q4), missile 7 (5 main + Aim + Freeze), electric 10 (5 strength + 5 jumps), laser 10 (5 thickness + 5 extra beams). That is 40 levels in all: **39 upgrades** from the start loadout. | Pierce 4 and 5 added +0.33 and +0.00 FP: a column holds at most 5 germs. |
| D13 | The split rule | n parts are worth **1.5x at 2 parts, +0.25x for each part after, 2.5x at 6** (Q2). **Every pellet does the cannon's full power; the volley fires slower** (Q3): `SPLIT_INTERVAL` = 18, 24, 24, 28, 28, 31 frames for 1-6 parts. | Hits per tier stay the same whichever bullet the child fires. Every split step adds firepower at every pierce level; the no-loss floor never binds. |
| D14 | Laser split | Each extra beam adds a quarter of one beam's firepower (1.26x ... 2.24x). Each beam is **drawn** at its share of the thickness. | The owner set no total. Thickness stands for strength, so thinner split beams also look weaker. |
| D15 | "Bigger bullet" | Size is **drawing only**: drawn scale `0.8 + 0.2 × damage`, clamped to 0.8-1.6. The hit box stays `SHOT_HALF_W` 5 at every level. Split pellets are drawn as big as the bolt (same power). | The hit tables do not depend on the cannon level (one 6×4 table). |
| D16 | Missiles | They fly **straight** in a fan until **Aim** (missile level 3). Aim homes only on targetable germs within ±150 px of the ship's x (`MISSILE_AIM_WINDOW_X`); each rocket of a volley takes a different germ. **Freeze** (missile level 5): a hit on a bomb-throwing germ stops its bombs for 4 s. | Today's missiles home on any germ anywhere, so a child can stand still. |
| D17 | Lightning | The first strike reaches only targetable germs within ±100 px of the ship's x (`ELECTRIC_REACH_X`). Each jump reaches 130 px. Jumps = the sub level (0-5). | Today the first strike reaches anything, which also lets a child stand still. |
| D18 | Enemy HP | **Fixed per tier at every level:** A 1, B 2, C 4, D 3, E 8, G 16. `HP_GROWTH_PER_LEVEL` and `hpScale` are removed. Two new tiers: E (spiked phage) and G (giant colony). Shields are visible **bubbles**: a bubble adds 2 HP, a big bubble adds 6. Flying never changes HP. | Owner's hard rule: what the child sees is hits per enemy. |
| D19 | Difficulty from firepower | FP is taken at level start. **Above** the reference (`FP_REF[L]`): the highest rung whose HP fits `HP(L) × (FP/FP_REF)^0.5`, at most 6 rungs up. **Below 0.6 × the reference:** the highest rung whose HP fits `HP(L) × (FP/(0.6 × FP_REF))^0.5`, at most 2 rungs down (Q7). Between 0.6 and 1: rung L. **Pressure** (bombs, sway, descent, paths, hooks, dives) follows the level only. | α = 0.5 keeps a reward for answering well: twice the firepower still clears faster. The discount keeps a weak learner's later levels from running away. |
| D20 | Bomb throwers | Bombs come from **rows**, not tiers. Row 0 throws toxin from L5, row 1 throws drops from L7, and from L10 the drops aim at the ship's x (`vx` clamped to ±1.5 px per frame). An invader throws only while it is **targetable**, never from the hook, and never during a **hush** (D32). | The new ladder has no C in its late rungs, so tier-based drops would *drop* the bomb pressure. |
| D21 | Waves | A rung has 1-6 waves of 4 or 5 rows (5 columns each). Rung 3 has **one** wave. The next wave flies in 1.5 s after one is cleared. One wave is on screen at a time. 5-row waves start at y 100. | Fixed HP means difficulty can only grow by counts, types and bubbles. A single wave at rung 3 keeps the first flying level near its target time (two 11 s entries made it 43 % too long). |
| D22 | Descent | Today's +4 px per level is capped at 20 px from L7 (`DESCEND_STEP_MAX`). It steps only while no wave is flying in (`entering`), moves only holding slots, and **carries across waves**: a new wave settles at the level's current offset. | Uncapped, a 5-row wave reached the ship sooner than the wave was meant to last. Carrying the offset keeps the pressure on slow play (C10). |
| D23 | Firepower formula | Computed from **frozen hit tables** (Appendix A, typical static formation) at level start. It is not measured live, and it ignores paths. | Cheap, deterministic, testable. The moving hit rate is a property of the level, not of the loadout (D34). |
| D24 | Balance test | Base clears L1-L3 with no life lost (paths at L3), base fails L8, typical-L8 and maxed loadouts clear L8, a **parked** ship (base or maxed) loses all lives by L4, hits per tier never change, every +1 raises FP or keeps it equal, and no bomb is ever in the band during a hook. | Section 4.9. |
| D25 | Performance | No new timers, no allocation in step or render. Pools: beams 4 → 8, everything else unchanged. Path tables are built once at import. New per-tick files are scanned by `sim-boundary.test.ts`, the new per-frame file by `render-boundary.test.ts`. | Sections 2.6 and 5.9. |
| D26 | Flight from L3 | From `FLIGHT_FIRST_LEVEL` (3) every wave **flies in** along paths, and its held rows later **dive**. L1-L2 stay static, as today. | Owner, 2026-11-28. |
| D27 | Path library | 7 fixed shapes (`circle`, `ellipse`, `snake`, `figure8`, `wide`, `loops`, and the `hook`), sampled into `Float32Array` tables every 2 px of arc length **at import** (`pathLibrary.ts`). Per tick: one index and one lerp. A mirrored row reads `x` as `600 − x`. | Allocation-free and the same shapes the model measured. |
| D28 | Entry | Each row is a **train** of 5, 64 px of path apart. Rows fly in **mirrored pairs** on the wave's loop: row 2k as built, row 2k+1 mirrored. Pair g starts `40 + 60 × g` frames after the spawn. A train flies 1 lap (L3-L9) or 2 (L10+), then each invader eases into its slot in 40 frames. The loop is rolled per wave from the level's list: circle at L3, two shapes a level at L4-L8, all six from L9. | Galaga / Chicken Invaders entrances, with one new shape at a time while the child learns them. |
| D29 | The hook | The **bottom row** of every flying wave enters by the hook. While a wave holds, one row **dives** into a hook every 11 s (L3) down to 5 s (L18+). The hook comes down the wall **nearer the ship** (chosen when it starts), runs along the ship's row, then U-turns up and back to its slot. It is the only path that enters the ship's band. On contact it costs a life. Below the nose it cannot be hit. | It forces the child to move: "go to the other side". It is the owner's "the player must move to avoid collision". |
| D30 | Safe lane | One hook at a time. Its germs never reach past x 360 (a left hook; mirrored for a right one), so the far lane (ship centre at x 390-556, 166 px wide) is always free. Notice of at least 2.6 s, a 1 s final warning, hook ≤ 4.5 px/f and loops ≤ 4.0 px/f (both slower than the ship's 6), no bombs during a hook, and at most one life per hook. | A 7-9 year old on a touchscreen needs a fixed, learnable rule and time. Section 5.5. |
| D31 | Targetable | Only an invader whose centre is **inside the field and above the ship's nose** (`0 ≤ x ≤ 600`, `0 ≤ y < 660`) can be hit, aimed at, chained to, throw, or run its carrier's pity timer. One field, `targetable`, written by the path code alone. | One predicate for every weapon, so nothing is shot off the field and a sweeping hook is dodge-only. |
| D32 | Bombs and the hook | **Hush:** from a flying wave spawning, or a dive being due, until its hook leaves the ship's band, nobody throws and bomb timers wait. A dive starts, and a new wave spawns, only when no bomb is alive. | No bomb ever falls into the band while a hook is in it (B9). The child dodges one thing at a time. |
| D33 | Sway, descent and reach | Sway and descent move only the **holding** slots. A settling invader eases into its moving slot. The reach rule ("the formation reached the ship") counts only holding invaders. | A sweeping hook at y 700 must never trigger the reach rule. The hold behaves as today. |
| D34 | Moving hit rate | The model measures `h`, the hit rate on moving rows over the rate on the same rows standing still, per weapon family and level, for the entry and for the hold with dives. It is folded into the ladder's HP targets (4.3, 4.5). FP stays the static score of a loadout. The game holds **no** `h` table. | Moving targets are harder to hit, so the same HP would take longer. The ladder pays for that once, offline. |
| D35 | Telegraphing | Each wave's loop is shown as dots for its first second. The hook's path is shown as dots, with chevrons on its wall, from the moment it starts. From 1 s before the first hook germ reaches the ship's row: a red danger strip over the sweep and a green safe-lane strip with an arrow. | A shape cue (the arrow) as well as a colour cue, and 2.6-3.9 s of warning before the 1 s final one. |

### 1.1 Conflicts between requirements (honest list)

| # | Conflict | What this design does |
|---|---|---|
| C1 | **"The split sum is about 1.5x" against "an upgrade makes you stronger".** | Resolved by Q2: 1.5x at 2 parts, then +0.25x per part. Every split step now adds FP: +0.73 to +0.96 from base, +1.44 to +9.45 inside the maxed loadout. |
| C2 | **Split pellets below power 1** made an A germ need 2-3 pellets. | Resolved by Q3: full-power pellets, slower volley, same FP. Split no longer changes any hit count. |
| C3 | **Pierce 4 and 5 were dead steps.** | Resolved by Q4: 3 levels. |
| C4 | **`base` equalled `plus1` for a new weapon.** | Resolved by Q1: 1-2 right earns nothing (superseded by 4.12, the 2026-12-01 rule). Cost: a weak learner gets fewer upgrades (weak FP at L20 is 32.1, against 35.1 in v2). The discount partly makes up for it. |
| C5 | **Raising difficulty with firepower can punish learning.** | Only HP and count follow FP, with α = 0.5. Pressure follows the level. Twice the firepower still clears about 1.4x faster. The discount is the same rule mirrored, so a weak loadout is not left behind. **WP5 measured:** not at every level. Every wave lasts at least its entry hook (about 7 s), and the surcharge adds waves, so the maxed loadout is slower than the typical one at L3-L5 (4.10, item 3). Open for the owner. |
| C6 | **FP is a model, not the truth.** It ignores overkill, bubble overflow, beams leaving their strip and missile flight time. The moving hit rate `h` is measured with a model bot, not a child. | The balance bot (WP5) measures the real game. If measured times differ from table 4.6 by more than 25 %, refit (4.9). |
| C7 | **All weapons maxed meant no more quizzes.** | Resolved by Q8: the star capsule keeps the quiz going. 1 % of typical children are maxed at L18, 4 % at L19 and 8 % at L20; strong learners reach it from about L15. |
| C8 | **The ladder's top is capacity-bound.** | Rungs 17-18 now have 5 waves and rungs 19-26 have 6. Since the WP5 refit rungs 7, 8, 12 and 17-20 are set by the +4 % minimum step ("MIN"), so the model's typical child clears L19-L20 in 50.9 and 50.4 s against 40 (measured 52.7 s). Rungs 24-26 are full (2910 HP, "CAP"). |
| C9 | **"Force the player to move" against "a 7-9 year old on a touchscreen".** A child who does not move loses a life to every hook (B5 proves it). | The hook always has a free lane on the far side, at least 2.6 s of notice (3.9 s at L3), a 1 s final warning, comes one at a time, never while bombs fall, and costs at most one life. The continue quiz is the way on. Q14 offers a softer first contact. |
| C10 | **The discount against "without upgrades the player has a hard time winning".** The base cannon now plays rung 6 at L8 (190 HP, not 215), and the no-upgrade times at L5-L8 drop to 37-155 s (v2: 66-177 s). Without bombs, the reach arithmetic says a base bot could clear a fresh rung 6 losing 2 lives. | Three things keep B2 ("base fails L8"): the bomb pressure, the hooks, and the descent offset carrying across waves (D22), so each later wave of a slow player settles lower. B2's "HP left" margin drops from 30 % to 20 %. If B2 still breaks, the lever is `MAX_DISCOUNT` 2 → 1. **WP5 measured: B2 breaks, and the lever does not fix it** (rung 7 and rung 8 at L8 are cleared on 3 of 5 seeds too). The base cannon clears L8 only after losing 1-2 lives, in 78-91 s (3-3.5 × T), and fails L9-L12 on every seed (4.10, item 1). Open for the owner. |
| C11 | **Moving rows lower the hit rate.** The model bot's L3 bullet rate is 0.57 of the static one (the circle), and the laser's is 0.36. | The ladder pays for it with less HP (rung 3: 60 HP, one wave), so a typical child's level time stays within +10 % of target. The child still sees fewer hits per shot fired. Hits per enemy are unchanged. **WP5 measured:** within +10 % up to L6 and at L9-L11 and L13-L16; L7 +29 %, L8 +38 %, L12 +20 %, L19-L20 +32 %, even after the refit (4.10, item 2). |
| C12 | **Waves now die during their entry.** A typical child kills each wave before its rows settle (L8: 7.9 s against a 12.5 s entry). With bombs only from held rows they would almost never meet a bomb, which breaks requirement 6 ("invaders that throw bombs"). | Default: looping rows throw too (outside a hush, D20 and D32). Q15 asks the owner. |

---

## 2. Data model

### 2.1 `types.ts`: exact changes

Only the changed or new declarations are shown. Everything else stays as it is.

```ts
export const START_LIVES = 3;
// REMOVED: MAX_WEAPON_LEVEL. A weapon's max level is WEAPON_TRACK[id].length.

/**
 * Invader tiers. The hits to kill a tier never change across levels (owner rule, 2026-11-27):
 * its HP is ENEMY_HP[tier] at every level, and difficulty comes from new tiers, bubbles and counts.
 * A plain coccus, B shelled rod, C armoured virus, D toxin amoeba (the bomber row),
 * E spiked phage (new), G giant colony (new).
 */
export type EnemyTier = 'A' | 'B' | 'C' | 'D' | 'E' | 'G';
export const ENEMY_TIERS: readonly EnemyTier[] = ['A', 'B', 'C', 'D', 'E', 'G'];

/** Bubble shield: 0 none, 1 bubble, 2 big bubble. Its HP is BUBBLE_HP[size]. */
export type BubbleSize = 0 | 1 | 2;

/**
 * Weapons. `cannon` is the straight bullet a game starts with. `split` and `pierce` change the
 * cannon's bullets and never fire on their own. `missile`, `electric` and `laser` fire on their
 * own. Every owned weapon fires at the same time: there is no selected weapon.
 */
export type WeaponId = 'cannon' | 'split' | 'pierce' | 'missile' | 'electric' | 'laser';
export const WEAPON_IDS: readonly WeaponId[] = ['cannon', 'split', 'pierce', 'missile', 'electric', 'laser'];
/** The weapons that fire on their own (one firing phase each). */
export type FiringWeaponId = Exclude<WeaponId, 'split' | 'pierce'>;
/** What a capsule holds: one weapon's +1, or (every weapon maxed) a gold star for bonus points. */
export type CapsuleKind = WeaponId | 'star';

/** One level of a weapon: a main step (its own strength) or a sub step (its add-on). */
export type TrackStep = 'main' | 'sub';

/**
 * Every weapon's levels, level 1 first. The length is the weapon's max level. A +1 is always
 * the next entry, so the child never chooses between main and sub.
 *   missile: sub 1 = Aim, sub 2 = Freeze; electric: sub n = n jumps; laser: sub n = n + 1 beams.
 */
export const WEAPON_TRACK = {
    cannon: ['main', 'main', 'main', 'main', 'main'],
    split: ['main', 'main', 'main', 'main', 'main'],
    pierce: ['main', 'main', 'main'],
    missile: ['main', 'main', 'sub', 'main', 'sub', 'main', 'main'],
    electric: ['main', 'sub', 'main', 'sub', 'main', 'sub', 'main', 'sub', 'main', 'sub'],
    laser: ['main', 'main', 'sub', 'main', 'sub', 'main', 'sub', 'main', 'sub', 'sub'],
} as const satisfies Readonly<Record<WeaponId, readonly TrackStep[]>>;

/** Levels per weapon: 0 = not owned, else 1 .. WEAPON_TRACK[id].length. `cannon` is never below 1. */
export type WeaponLevels = Record<WeaponId, number>;

/** The flight paths (section 5). Loops bring a wave in; the hook sweeps the ship's row. */
export type LoopPathId = 'circle' | 'ellipse' | 'snake' | 'figure8' | 'wide' | 'loops';
export type PathId = LoopPathId | 'hook';
/** hold = in its formation slot; path = flying a path table; settle = easing into its slot; leave = easing out to dive. */
export type FlightMode = 'hold' | 'path' | 'settle' | 'leave';

export interface Enemy {
    active: boolean;
    tier: EnemyTier;
    col: number;
    row: number;
    x: number;
    y: number;
    hp: number;
    /** Always ENEMY_HP[tier]: no level scaling (the hits rule). */
    maxHp: number;
    /** Bubble HP left. Damage drains it before hp. 0 = no bubble, or popped. */
    shield: number;
    /** The bubble it spawned with: the drawn size while shield > 0. */
    bubble: BubbleSize;
    hitFlash: number;
    bombCooldown: number;
    /** Frames its bomb timer stays stopped (a missile with Freeze hit it). Drawn iced while > 0. */
    frozen: number;
    /** Carries a capsule: the capsule drops where this enemy dies. */
    carrier: boolean;
    /** How it moves this tick. Spawned 'hold' at L1-L2, 'path' from FLIGHT_FIRST_LEVEL. */
    flight: FlightMode;
    /** The table it flies while flight === 'path'. */
    path: PathId;
    /** px along the path. Negative = still queued at sample 0, off the field. */
    pathPos: number;
    /** px of path per frame. */
    pathSpeed: number;
    /** 1 = the table as built (left-handed), -1 = mirrored: x is read as WORLD_W - x. */
    pathSign: 1 | -1;
    /** Laps of a closed loop still to fly before it settles. */
    loopsLeft: number;
    /** Frames into a settle or a leave. */
    flightT: number;
    /** Where the settle or the leave started. */
    fromX: number;
    fromY: number;
    /**
     * Centre inside the field and above the ship's nose (0 <= x <= WORLD_W, 0 <= y < SHIP_Y + SHIP_NOSE_DY).
     * Only then can a shot, beam, lightning or missile hit it, aim at it or chain to it, can it throw,
     * and does a carrier's pity timer run. Written by spawnWave and movePaths alone.
     */
    targetable: boolean;
}

export interface Shot {
    active: boolean;
    kind: ShotKind;
    x: number;
    y: number;
    vx: number;
    vy: number;
    damage: number;
    /** Bullets: enemies it may still pass through (the Pierce level when fired, 0-3). 0 = stops at its next hit. */
    pierce: number;
    /** Bullets: index of the enemy it hit last, which this shot never hits again. -1 = none. */
    lastHit: number;
    /** Missiles: index into `enemies` it homes on. -1 = flies straight. */
    target: number;
    /** Missiles: fired with Aim. When its target dies or stops being targetable it may take a new one inside MISSILE_AIM_WINDOW_X. */
    aimed: boolean;
    /** Missiles: fired with Freeze. A bomb thrower it hits stops throwing for MISSILE_FREEZE_FRAMES. */
    freezes: boolean;
}

export interface Bomb {
    active: boolean;
    kind: BombKind;
    x: number;
    y: number;
    /** Sideways px per frame. 0 = straight down; aimed drops from AIMED_DROP_FIRST_LEVEL. */
    vx: number;
    vy: number;
}

/** A laser beam: a strip from the ship's nose to the top of the field, tilted by `slope`. */
export interface Beam {
    active: boolean;
    /** x at the ship's nose when fired. */
    x: number;
    /** Sideways px per px of height: the tan of its fan angle. 0 = straight up. */
    slope: number;
    /** Frames left. */
    ttl: number;
    /** Drawn thickness, px: LASER_WIDTH[main - 1] × LASER_SHARE[beams - 1]. Drawing only: every beam hits LASER_HIT_HALF either side. */
    width: number;
    /** Damage per frame to each targetable invader in its strip. */
    damage: number;
}

export interface Pickup {
    active: boolean;
    x: number;
    y: number;
    /** REPLACES `weapon: WeaponId`. */
    capsule: CapsuleKind;
}

/** Where a capsule is due this tick. damageEnemy writes it and drops.ts spawns the capsule with the rng. */
export interface DropSlot {
    x: number;
    y: number;
}

/** The one hook in play (an entry or a dive). Preallocated in World by createWorld, never replaced. */
export interface HookState {
    active: boolean;
    /** The wall it comes down: 1 = left (x 50, the table as built), -1 = right (x 550, mirrored). Locked when it starts. */
    side: 1 | -1;
    /** The formation row flying it. */
    row: number;
}

export type WorldSignal =
    | { type: 'pickup'; capsule: CapsuleKind }      // was `weapon: WeaponId`; preallocated for all 7 kinds
    | { type: 'level-clear' }
    | { type: 'life-lost'; livesLeft: number }
    | { type: 'lives-out' };

export interface World {
    level: number;
    /** The ladder rung this level is played at (levelPlan.planRung): level - MAX_DISCOUNT ... level + MAX_SURCHARGE. */
    rung: number;
    /** The wave on screen, 0-based. The rung's wave count is rungSpec(rung).waves.length. */
    wave: number;
    /** Frames until the next wave flies in (WAVE_ENTRY_FRAMES after a wave is cleared). 0 = none pending. */
    waveDelay: number;
    frame: number;
    lives: number;
    score: number;
    weapons: WeaponLevels;
    ship: Ship;
    formation: Formation;
    enemies: Enemy[];
    shots: Shot[];
    bombs: Bomb[];
    pickups: Pickup[];
    beams: Beam[];
    arcs: Arc[];
    pops: Pop[];
    signal: WorldSignal | null;
    /** Frames the live carrier has been targetable since its wave arrived (the pity timer). */
    carrierWait: number;
    /** The next hard kill drops a capsule: pity reached, or a replacement is due. */
    dropArmed: boolean;
    /** Replacements left this level (SPARE_DROPS_PER_LEVEL). Used when a capsule is missed and none was caught. */
    spareDrops: number;
    /** Capsules caught this level. */
    caught: number;
    /** Capsules due this tick (MAX_DROPS_PER_TICK slots, preallocated), and how many are in use. */
    dropQueue: DropSlot[];
    dropCount: number;
    scroll: number;
    /** The wave on screen is still flying in: from its spawn until every live invader of it has settled once. No descent meanwhile. */
    entering: boolean;
    /** Frames since the wave on screen spawned (the loop preview). */
    waveAge: number;
    /** The loop the wave on screen flies in on; null at L1-L2. */
    waveLoop: LoopPathId | null;
    hook: HookState;
    /** Frames the held wave has waited for its next dive. Counts only while every live invader holds and no hook is in play. */
    diveTimer: number;
    /** From a flying wave spawning, or a dive being due, until its hook leaves the ship's band: nobody throws and bomb timers wait. */
    hush: boolean;
    /** A flying invader is inside the ship's band (y >= BAND_TOP): invulnerability does not count down. Written by movePaths. */
    bandBusy: boolean;
}
// REMOVED from World: pickupCountdown (no timed capsules). REMOVED from WorldCarry: pickupCountdown.

// Superseded by 4.12, the 2026-12-01 rule: 0 right none, 1-2 right plus1, 3-4 right plus1-pick (v3 and v4 used the thresholds below).
export type UpgradeOutcome =
    /** First answer wrong, or fewer than 3 right (Q1): nothing. */
    | { kind: 'none' }
    /** 3 right: the capsule's weapon +1 (a new one starts at level 1). */
    | { kind: 'plus1' }
    /** 4 right: the same +1, then one optional +1 the child picks from `choices` (never empty). */
    | { kind: 'plus1-pick'; choices: readonly WeaponId[] }
    /** A star capsule, 3 or 4 right: bonus points (STAR_POINTS_3 or STAR_POINTS_4 × capped level). */
    | { kind: 'star'; points: number };
```

`invadersSession.ts`:
- The screen `{ phase: 'upgrade-quiz'; weapon }` becomes `{ readonly phase: 'upgrade-quiz'; readonly capsule: CapsuleKind }`.
- The screen `{ phase: 'upgrade-choose'; weapon; suggested }` becomes `{ readonly phase: 'upgrade-pick'; readonly weapon: WeaponId; readonly choices: readonly WeaponId[] }`.
- `BASE_WEAPONS` becomes `{ cannon: 1, split: 0, pierce: 0, missile: 0, electric: 0, laser: 0 }`.

Size budget: `types.ts` is 192 lines today and lands near 280. If it would pass 300, move `TrackStep` and
`WEAPON_TRACK` into a new `weaponTrack.ts`. Add that file to `ALLOWED_OUTSIDE` in `sim-boundary.test.ts`.

### 2.2 `config.ts`: tables

**Removed:**
- `ENEMY_BASE_HP`, `HP_GROWTH_PER_LEVEL`
- `CANNON`, `SPREAD`, `SPREAD_ANGLE_STEP_DEG`
- the arrays `LASER`, `ELECTRIC` and `MISSILE` (WP2 removes them; WP1 keeps them as a stop-gap, see 9)
- `PICKUP_INTERVAL_MIN`, `PICKUP_INTERVAL_MAX`, `PICKUP_SPAWN_Y`, `PICKUP_MIN_X`, `PICKUP_MAX_X`

**Unchanged:**
- the ship, the sway speeds, and the bomb interval and speed tables
- `SHOT_SPEED`, `SHOT_HALF_W`, `SHOT_HALF_H`
- `MISSILE_SPEED`, `MISSILE_TURN`, `MISSILE_LOCK_DIST`, `MISSILE_HALF`, `MISSILE_SPLASH`, `MISSILE_SPREAD_VX`
- `ELECTRIC_CHAIN_RANGE`, `MAX_CHAIN` (6 = 1 strike + 5 jumps), `ARC_TTL`
- `PICKUP_SPEED`, `PICKUP_HALF`, `PICKUP_POINTS` and both pickup weights

```ts
// ---- Invaders
export const ENEMY_HALF: Readonly<Record<EnemyTier, number>> = { A: 21, B: 26, C: 24, D: 24, E: 26, G: 30 };
/** HP of each tier at EVERY level: the hits per enemy never change (owner rule, 2026-11-27). */
export const ENEMY_HP: Readonly<Record<EnemyTier, number>> = { A: 1, B: 2, C: 4, D: 3, E: 8, G: 16 };
/** Bubble HP by BubbleSize: none, bubble, big bubble. */
export const BUBBLE_HP: readonly [0, number, number] = [0, 2, 6];
export const TIER_POINTS: Readonly<Record<EnemyTier, number>> = { A: 10, B: 20, C: 40, D: 50, E: 80, G: 160 };
/** Top row of a 5-row wave (rows at 100 ... 440). A 4-row wave keeps FORMATION_TOP_Y 170. */
export const FORMATION_TOP_Y_5 = 100;
export const MAX_FORMATION_ROWS = 5;
/** Frames between a cleared wave and the next one flying in. */
export const WAVE_ENTRY_FRAMES = 90;
/** Descent per sway turn: today's 16 + 4 px a level, never more than this. */
export const DESCEND_STEP_MAX = 20;
/** Row 0 throws toxin from BOMB_FIRST_LEVEL (5) and row 1 drops from DROP_FIRST_LEVEL (7). Drops aim at the ship from: */
export const AIMED_DROP_FIRST_LEVEL = 10;
/** An aimed drop's sideways speed, px per frame, at most this either way. */
export const BOMB_AIM_MAX_VX = 1.5;

// ---- Weapons. A table indexed "main - 1" is read with STAGE_MAIN (sim) or stageOf (UI).
/** Bullet power by cannon level. Every split pellet does this full power (Q3). */
export const BULLET_POWER: readonly number[] = [1, 1.5, 2, 3, 4];
/** Frames between two volleys by parts - 1 (index 0 = the unsplit cannon). Makes n parts worth 1.5x + 0.25x per part after 2 (Q2). */
export const SPLIT_INTERVAL: readonly number[] = [18, 24, 24, 28, 28, 31];
/** Drawn bullet scale: 0.8 + 0.2 × damage, clamped (renderer only; the hit box never grows). */
export const BULLET_SCALE_MIN = 0.8;
export const BULLET_SCALE_MAX = 1.6;
/** Split: parts = 1 + split level, fanned SPLIT_FAN_DEG apart. */
export const SPLIT_FAN_DEG = 4;
export const MAX_SPLIT_PARTS = 6;
/** Missiles: count = the main step (1..5), damage per missile MISSILE_DAMAGE[count - 1]. Aim = sub 1, Freeze = sub 2. */
export const MISSILE_INTERVAL = 90;
export const MISSILE_DAMAGE: readonly number[] = [2, 1.9, 1.8, 1.7, 1.6];
export const MISSILE_BLAST = 90;
export const MISSILE_AIM_WINDOW_X = 150;
export const MISSILE_FREEZE_FRAMES = 240;
export const MAX_MISSILES = 5;
/** Lightning: strength = ELECTRIC_STRENGTH[main - 1] per invader struck, jumps = the sub step (0..5). */
export const ELECTRIC_INTERVAL = 60;
export const ELECTRIC_STRENGTH: readonly number[] = [1, 1.5, 2, 2.5, 3];
export const ELECTRIC_REACH_X = 100;
/** Laser: one pulse every LASER_INTERVAL; beams = 1 + the sub step (1..6). */
export const LASER_INTERVAL = 60;
export const LASER_TTL = 18;
/** Drawn thickness by main step. 20 = today's level-3 width (owner: it becomes the last level). */
export const LASER_WIDTH: readonly number[] = [8, 11, 14, 17, 20];
/** Damage per pulse to each invader in the strip, by main step. Per frame: pulse × LASER_SHARE / LASER_TTL. */
export const LASER_PULSE: readonly number[] = [1, 1.4, 1.8, 2.2, 2.6];
export const LASER_FAN_DEG = 4;
export const LASER_HIT_HALF = 10;
export const LASER_SHARE: readonly number[] = [1, 0.63, 0.67, 0.64, 0.62, 0.58];
export const MAX_BEAMS = 6;
export const FIRE_PHASE: Readonly<Record<FiringWeaponId, number>> = { cannon: 0, missile: 3, laser: 9, electric: 13 };

// ---- Capsules
export const CARRIERS_EARLY = 1;
export const CARRIERS_LATE = 2;
export const CARRIERS_LATE_FROM_LEVEL = 5;
/** A carrier targetable this long since its wave arrived hands its capsule to the next hard kill. */
export const PITY_FRAMES = 20 * FRAMES_PER_SECOND;
export const SPARE_DROPS_PER_LEVEL = 1;
/** Capsules one tick can queue (two kills in the same tick: a carrier plus an armed drop). */
export const MAX_DROPS_PER_TICK = 2;
/** Star capsule bonus (Q8), multiplied by the capped level: 3 right, 4 right. */
// Superseded by 4.12, the 2026-12-01 rule: renamed STAR_POINTS_BASE (1-2 right) and STAR_POINTS_BONUS (3-4 right).
export const STAR_POINTS_3 = 500;
export const STAR_POINTS_4 = 1000;

// ---- Flight paths (section 5; the shapes and their tables live in pathLibrary.ts)
export const FLIGHT_FIRST_LEVEL = 3;
/** The loops a wave may fly in on. Index = min(level, 9) - FLIGHT_FIRST_LEVEL. */
export const FLIGHT_LOOPS: readonly (readonly LoopPathId[])[] = [
    ['circle'], ['circle', 'ellipse'], ['ellipse', 'snake'], ['snake', 'figure8'], ['figure8', 'wide'], ['wide', 'loops'],
    ['circle', 'ellipse', 'snake', 'figure8', 'wide', 'loops'],
];
/** Laps of an entry loop: 1 before this level, 2 from it. */
export const TWO_LAPS_FROM_LEVEL = 10;
/** Loop speed, px of path per frame: 2.6 at L3, +0.1 a level, at most 4.0 (L17+). */
export const PATH_SPEED_START = 2.6;
export const PATH_SPEED_GROWTH = 0.1;
export const PATH_SPEED_MAX = 4;
/** Hook speed: 3.0 at L3, +0.1 a level, at most 4.5 (L18+). config.test.ts: both maxima < SHIP_SPEED. */
export const HOOK_SPEED_START = 3;
export const HOOK_SPEED_GROWTH = 0.1;
export const HOOK_SPEED_MAX = 4.5;
/** Frames of hold between two dives: 660 (11 s) at L3, -24 a level, at least 300 (5 s, L18+). */
export const DIVE_FRAMES_START = 660;
export const DIVE_FRAMES_SHRINK = 24;
export const DIVE_FRAMES_MIN = 300;
/** px of path between two invaders of one row (the train). */
export const TRAIN_GAP = 64;
/** Frames before entry pair g starts: PAIR_LEAD + PAIR_STAGGER × g. */
export const PAIR_LEAD = 40;
export const PAIR_STAGGER = 60;
/** Frames to ease into the slot after a path, and out of it before a dive's hook. */
export const SETTLE_FRAMES = 40;
export const LEAVE_FRAMES = 50;
/** Frames a wave's loop preview shows after its spawn; the hook's final warning starts this long before the band. */
export const PREVIEW_FRAMES = 60;
export const HOOK_WARN_FRAMES = 60;

export const POOL_SIZES = { enemies: 40, shots: 128, bombs: 64, pickups: 4, beams: 8, arcs: 16, pops: 32 } as const;
```

Size budget: `config.ts` is 231 lines today and lands near 280.

### 2.3 `levels.ts` and the new `ladder.ts`

`ladder.ts` is new and holds data only. Like `config.ts` it declares no functions. `sim-boundary.test.ts` adds it
to `ALLOWED_OUTSIDE`, so its purity is scanned, and extends the "config.ts declares no function" test to it. It holds
the 26 rungs of table 4.5 as strings. A wave is its rows, top first, and each row is 5 invaders alike. `"E+1"` is
tier E in a bubble and `"E+2"` is tier E in a big bubble:

```ts
export const LADDER_SOURCE: readonly (readonly string[])[] = [
    ['B B A A'],                                        // rung 1
    ['B A A A', 'B A A A'],                             // rung 2
    ['C C B B'],                                        // rung 3 (one wave: the first flying level)
    // ... rungs 4-26 exactly as the "rows top first, per wave" column of table 4.5
];
```

`levels.ts` parses it once, at import, into frozen specs. Building tables at import is what `levels.ts` already does.
A bad token throws at import:

```ts
export interface WaveRow { readonly tier: EnemyTier; readonly bubble: BubbleSize }
export interface RungSpec {
    readonly rung: number;
    /** Each wave's rows, top first (4 or 5). Every row is 5 invaders alike. 1-6 waves. */
    readonly waves: readonly (readonly WaveRow[])[];
    /** Total HP of the rung, bubbles included: what planRung compares. */
    readonly hp: number;
}
export const LADDER_LENGTH = 26;
/** The rung's spec. Clamped to 1..LADDER_LENGTH. Always the same frozen object: no allocation (scanned per tick). */
export function rungSpec(rung: number): RungSpec;

/** How a flying level's waves move (section 5.3). Built for levels 3-20 at import. */
export interface FlightSpec {
    /** The loops a wave may fly in on: FLIGHT_LOOPS for this level. One is rolled per wave. */
    readonly loops: readonly LoopPathId[];
    /** Laps of an entry loop: 1, or 2 from TWO_LAPS_FROM_LEVEL. */
    readonly laps: number;
    readonly pathSpeed: number;
    readonly hookSpeed: number;
    /** Frames of hold between two dives. */
    readonly diveFrames: number;
}

export interface LevelSpec {           // REMOVED: rows, hpScale, bombers (by tier)
    readonly level: number;
    readonly swaySpeed: number;
    /** min(DESCEND_STEP_MAX, today's formula); 0 before DESCEND_FIRST_LEVEL. */
    readonly descendStep: number;
    /** The bomb each formation row throws (index = row, top first, length MAX_FORMATION_ROWS), or null. */
    readonly bomberRows: readonly (BombKind | null)[];
    /** Row-1 drops are thrown towards the ship's x (from AIMED_DROP_FIRST_LEVEL). */
    readonly aimedDrops: boolean;
    readonly bombIntervalMin: number;
    readonly bombIntervalMax: number;
    readonly bombSpeed: number;
    /** null at L1-L2 (static formation, as today). */
    readonly flight: FlightSpec | null;
}
```

### 2.4 New pure modules (game root, no React, no DOM, never called per tick)

| File | Exports | Called by |
|---|---|---|
| `weaponTree.ts` | `weaponMax(id): number` (= `WEAPON_TRACK[id].length`), `interface WeaponStage { main: number; sub: number }`, `stageOf(id, level): WeaponStage` (level clamped to 0..max), `nextStep(id, level): TrackStep \| null` | UI (HUD pips, pick tiles), `firepower.ts`, `weaponInfo.ts` |
| `firepower.ts` | `firepower(weapons): number`, `firepowerParts(weapons): { bullet; missile; electric; laser }`, and the frozen hit tables of 4.1 (literals) | `levelPlan.ts` via the session, tests |
| `levelPlan.ts` | `FP_REF` (20 numbers, 4.2), `SURCHARGE_ALPHA = 0.5`, `MAX_SURCHARGE = 6`, `WEAK_RATIO = 0.6`, `MAX_DISCOUNT = 2`, `planRung(level, fp): number` (rule 4.4) | `invadersSession.ts` at level start |
| `pathLibrary.ts` | Data only, built at import: `PATHS: Readonly<Record<PathId, PathTable>>`, `PATH_STEP` (2), `BAND_TOP` (648), `HOOK_REACH` (330), `FREE_LANE_FROM` (390). It **exports no function** (a test asserts it). | `sim/paths.ts`, `sim/dives.ts`, `render/drawPaths.ts`, tests |

The sim never imports the first three files. `ALLOWED_OUTSIDE` in `sim-boundary.test.ts` becomes `types`, `config`,
`levels`, `rng`, `ladder` and `pathLibrary`. The sim reads its stages from two typed arrays that `sim/preallocated.ts`
builds at import from `WEAPON_TRACK`: `STAGE_MAIN` and `STAGE_SUB`, of type `Readonly<Record<WeaponId, Int8Array>>`.
Index = level, and value = the main (or sub) steps reached. Build them with a top-level `for` loop, because
`sim-boundary.test.ts` forbids any function declaration in `preallocated.ts`. A test asserts that they equal `stageOf`
for every weapon and level, so the two derivations cannot drift.

Flow: session → `planRung(level, firepower(weapons))` → `createWorld(level, rung, weapons, lives, score, rng, carry?)`.
Every caller does this: `newGameWorld`, `nextLevelWorld` and `anotherRoundWorld`. Another round replans with the
loadout it has at that moment.

### 2.5 Main and sub mapping (what one +1 does)

| Weapon | Lv 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
|---|---|---|---|---|---|---|---|---|---|---|
| cannon | M1 | M2 | M3 | M4 | M5 | | | | | |
| split | M1 (2 parts) | M2 (3) | M3 (4) | M4 (5) | M5 (6) | | | | | |
| pierce | M1 (1 pass) | M2 (2) | M3 (3) | | | | | | | |
| missile | M1 (1 rocket) | M2 (2) | **S1 Aim** | M3 (3) | **S2 Freeze** | M4 (4) | M5 (5) | | | |
| electric | M1 | **S1 (1 jump)** | M2 | **S2** | M3 | **S3** | M4 | **S4** | M5 | **S5** |
| laser | M1 | M2 | **S1 (2 beams)** | M3 | **S2 (3)** | M4 | **S3 (4)** | M5 | **S4 (5)** | **S5 (6)** |

### 2.6 Performance contract

1. **No allocation per tick or per frame.**
   - The new per-tick files are `sim/waves.ts`, `sim/drops.ts` (it replaces `pickups.ts`), `sim/paths.ts` and
     `sim/dives.ts`. None is in `BUILD_FILES`, so `sim-boundary.test.ts` scans all four.
   - Add `rungSpec` (`levels.ts`) to `PER_TICK_HELPERS`.
   - A capsule due in a tick goes into the preallocated `world.dropQueue` (2 slots). `world.hook` is one object
     built by `createWorld`.
   - `AIM_SCRATCH = new Int16Array(MAX_MISSILES)` joins `CHAIN_SCRATCH` in `preallocated.ts`.
2. **Render.**
   - Split `render/drawEntities.ts` (219 lines; it gains bubbles, the ring, the iced variant, scaled bullets and angled
     beams) by moving the enemy drawing into a new `render/drawEnemies.ts`.
   - The path telegraphing is the new `render/drawPaths.ts`. Add both files to `PER_FRAME_FILES`.
   - The iced sprites, the path dot, the chevron and the arrow are baked once at atlas build: add the bake functions
     to `PRE_RENDER['atlas.ts']`.
   - Beams become strokes: `lineWidth` set per pass, one path per pass, so 3 strokes a frame as today.
3. **Pools and caps.** Live worst cases, maxed loadout at L20:

   | Pool | Size | Worst live | Why |
   |---|---|---|---|
   | enemies | 40 | 25 | One wave on screen: 5 × 5. A flying wave is the same 25. |
   | shots | 128 | 25 | Bullets ≤ 15 (5 parts × ceil(57 f life / 28 f)), plus 5 missiles × 2 volleys = 10. |
   | bombs | 64 | 40 | 10 throwers × ceil(225 f / 60 f). 225 f is a bomb falling the whole field at L14's 3.55 px/f, thrown by a looping row near the top. |
   | pickups | 4 | 4 | Capsules per level ≤ carriers + 1 = 3, all still falling, plus 1 carried in from the last level. Assert `POOL_SIZES.pickups >= CARRIERS_LATE + SPARE_DROPS_PER_LEVEL + 1`. |
   | beams | **8** (was 4) | 6 | 6 beams, ttl 18 < interval 60. |
   | arcs | 16 | 6 | 1 strike + 5 jumps, ttl 8 < interval 60. |
   | pops | 32 | 25 | One wave dying at once. |

   **Hard caps**, asserted in `config.test.ts`:
   - parts ≤ 6, pierce ≤ 3, missiles ≤ 5, chain ≤ `MAX_CHAIN` 6, beams ≤ 6
   - rows ≤ 5, waves per rung ≤ 6, capsules per level ≤ carriers + 1
   - `PATH_SPEED_MAX` and `HOOK_SPEED_MAX` both below `SHIP_SPEED`
4. **Worst-case work per tick** (25 live enemies):

   | Work | Cost |
   |---|---|
   | shot against enemy box tests | ≤ 25 × 25 = 625 |
   | beam tests | 6 × 25 = 150 |
   | one lightning discharge per second | 6 × `nearestEnemy` (25 × an exclude list of ≤ 6) = 900 |
   | missile aim at launch | 5 × 25 |
   | `movePaths` | 25 table lookups and lerps |
   | `updateDives` | ≤ 25 + 5 row checks |
   | ship contact | ≤ 25 + 40 box tests |
   | drop roll | at most twice a tick |

   **Per frame:**
   - about 135 `drawImage`: 25 enemies + 25 bubbles + 1 ring + 25 shots + 30 bombs + 2 capsules + 25 pops + the ship
   - during a telegraph, at most 153 dots + 3 (section 5.9)
   - 3 beam strokes, 2 arc strokes, 3 bar fills and 2 strip fills

   All well inside 60 Hz.
5. **No new timers or loops.** The timer registry and the infinite-animation registry do not change. The chevron
   blink is a per-frame draw decision inside the game's one loop, which stops when the overlay closes. The pick screen
   uses `useTapGuard` like the other screens, so `glue-boundary.test.ts` does not change.
6. **Tables at import.**
   - 7 path tables: 4,927 samples, two `Float32Array`s each, about 39 KB, built once by `pathLibrary.ts`.
   - The ladder and level specs, as today.

---

## 3. Tech tree

Column meanings:
- "FP alone" = the weapon at that level plus the base cannon (cannon 1).
- "+ from base" = this one step taken on the base loadout.
- "+ in maxed" = this one step taken when everything else is at its max.

FP is in damage per second (section 4.1). Base cannon = **3.33**, everything maxed = **119.94** (36.0x).

| Weapon | Lv | Track | What this level changes | Tile text (child) | FP alone | + from base | + in maxed |
|---|---|---|---|---|---|---|---|
| cannon | 1 | M1 | power 1, one bolt every 18 f | Bolt | 3.33 | start | start |
| cannon | 2 | M2 | power 1.5, drawn bigger | Bigger bolt | 5.00 | +1.67 | +9.85 |
| cannon | 3 | M3 | power 2 | Bigger bolt | 6.67 | +1.67 | +9.85 |
| cannon | 4 | M4 | power 3 | Bigger bolt | 10.00 | +3.33 | +19.70 |
| cannon | 5 | M5 | power 4 | Mega bolt | 13.33 | +3.33 | +19.70 |
| split | 1 | M1 | 2 bolts at full power, 4° apart, a volley every 24 f | Split ×2 | 4.99 | +1.66 | +17.61 |
| split | 2 | M2 | 3 bolts, every 24 f | Split ×3 | 5.79 | +0.80 | +1.44 |
| split | 3 | M3 | 4 bolts, every 28 f | Split ×4 | 6.67 | +0.88 | +5.52 |
| split | 4 | M4 | 5 bolts, every 28 f | Split ×5 | 7.63 | +0.96 | +9.30 |
| split | 5 | M5 | 6 bolts, every 31 f | Split ×6 | 8.36 | +0.73 | +9.45 |
| pierce | 1 | M1 | passes through 1 germ | Drill 1 | 5.94 | +2.60 | +23.68 |
| pierce | 2 | M2 | passes 2 | Drill 2 | 7.78 | +1.84 | +14.82 |
| pierce | 3 | M3 | passes 3 | Drill 3 | 8.87 | +1.08 | +6.84 |
| missile | 1 | M1 | 1 rocket, damage 2, blast 90, flies straight | Rocket | 5.72 | +2.39 | +2.39 |
| missile | 2 | M2 | 2 rockets × 1.9 | Rockets ×2 | 6.31 | +0.58 | +0.58 |
| missile | 3 | S1 | **Aim**: homing inside ±150 px, one germ per rocket | Aim | 7.97 | +1.66 | +1.66 |
| missile | 4 | M3 | 3 rockets × 1.8 | Rockets ×3 | 10.26 | +2.29 | +2.29 |
| missile | 5 | S2 | **Freeze**: a hit bomb thrower stops throwing for 4 s | Freeze | 10.26 | +0.00 | +0.00 |
| missile | 6 | M4 | 4 rockets × 1.7 | Rockets ×4 | 12.34 | +2.08 | +2.08 |
| missile | 7 | M5 | 5 rockets × 1.6 | Rockets ×5 | 14.11 | +1.77 | +1.77 |
| electric | 1 | M1 | strength 1, one strike within ±100 px, no jump | Zap | 4.33 | +1.00 | +1.00 |
| electric | 2 | S1 | 1 jump | Jump +1 | 5.25 | +0.91 | +0.91 |
| electric | 3 | M2 | strength 1.5 | Stronger zap | 6.20 | +0.96 | +0.96 |
| electric | 4 | S2 | 2 jumps | Jump +1 | 7.45 | +1.25 | +1.25 |
| electric | 5 | M3 | strength 2 | Stronger zap | 8.82 | +1.37 | +1.37 |
| electric | 6 | S3 | 3 jumps | Jump +1 | 10.31 | +1.49 | +1.49 |
| electric | 7 | M4 | strength 2.5 | Stronger zap | 12.06 | +1.74 | +1.74 |
| electric | 8 | S4 | 4 jumps | Jump +1 | 13.74 | +1.69 | +1.69 |
| electric | 9 | M5 | strength 3 | Mega zap | 15.82 | +2.08 | +2.08 |
| electric | 10 | S5 | 5 jumps | Jump +1 | 17.63 | +1.81 | +1.81 |
| laser | 1 | M1 | width 8, pulse 1, one pulse a second | Laser | 6.09 | +2.76 | +2.76 |
| laser | 2 | M2 | width 11, pulse 1.4 | Thicker beam | 7.20 | +1.10 | +1.10 |
| laser | 3 | S1 | 2 beams 4° apart, each × 0.63 | Beam ×2 | 8.20 | +1.00 | +1.00 |
| laser | 4 | M3 | width 14, pulse 1.8 | Thicker beam | 9.59 | +1.39 | +1.39 |
| laser | 5 | S2 | 3 beams × 0.67 | Beam ×3 | 10.79 | +1.20 | +1.20 |
| laser | 6 | M4 | width 17, pulse 2.2 | Thicker beam | 12.45 | +1.66 | +1.66 |
| laser | 7 | S3 | 4 beams × 0.64 | Beam ×4 | 13.93 | +1.48 | +1.48 |
| laser | 8 | M5 | width 20, pulse 2.6 | Mega beam | 15.85 | +1.93 | +1.93 |
| laser | 9 | S4 | 5 beams × 0.62 | Beam ×5 | 17.63 | +1.78 | +1.78 |
| laser | 10 | S5 | 6 beams × 0.58 | Beam ×6 | 19.40 | +1.77 | +1.77 |

The maxed loadout's FP by weapon family:

| Family | FP |
|---|---|
| bullets (cannon, split and pierce) | 78.8 |
| missiles | 10.8 |
| electric | 14.3 |
| laser | 16.1 |

The bullet family multiplies (power × parts × passes), so its steps are worth far more inside a strong loadout:
Pierce 1 is +2.60 on the base cannon and +23.68 inside the maxed loadout. This is why difficulty follows the FP of
the whole loadout and not a count of steps. Freeze adds 0 on purpose: it is defensive.

### 3.1 Hits to kill (fixed per tier at every level)

| Tier | HP | cannon 1 | cannon 2 | cannon 3 | cannon 4 | cannon 5 |
|---|---|---|---|---|---|---|
| A | 1 | 1 | 1 | 1 | 1 | 1 |
| B | 2 | 2 | 2 | 1 | 1 | 1 |
| C | 4 | 4 | 3 | 2 | 2 | 1 |
| D | 3 | 3 | 2 | 2 | 1 | 1 |
| E | 8 | 8 | 6 | 4 | 3 | 2 |
| G | 16 | 16 | 11 | 8 | 6 | 4 |

A bolt and a split pellet hit with the same power (Q3), so split never changes a count. A bubble adds 2 HP, and a
big bubble adds 6, in front of the germ. Damage drains the bubble first, and a hit's leftover goes into the germ.
Every cannon step lowers at least one tier's hit count. Flying never changes a count.

---

## 4. Firepower score, difficulty rule, numbers

### 4.1 The formula

FP = expected damage per second on the **typical static formation**. That is 10,000 sampled moments (5,000 from 4-row
waves and 5,000 from 5-row waves). Each moment has:
- 5 columns at pitch 85 from x 130, with a random sway of ±60;
- a random number of germs already killed, bottom-first;
- the ship lined up within ±10 px under a random front-line germ.

The sampling is in Appendix A. Paths do not enter FP; they enter the ladder through `h` (4.3).

```
FP(weapons) = bullet + missile + electric + laser
bullet   = (60 / SPLIT_INTERVAL[n-1]) × BULLET_POWER[c-1] × BULLET_HITS[n-1][k]
           c = cannon level, n = 1 + split level, k = pierce level (0..3)
missile  = (60 / MISSILE_INTERVAL) × MISSILE_DAMAGE[m-1] × MISSILE_UNITS[m-1][aim]      (0 if not owned)
           m = main step, aim = 1 if sub step >= 1 (Freeze adds 0: it is defensive)
electric = (60 / ELECTRIC_INTERVAL) × ELECTRIC_STRENGTH[m-1] × ELECTRIC_STRUCK[j]       (0 if not owned)
           m = main step, j = sub step (jumps)
laser    = (60 / LASER_INTERVAL) × LASER_PULSE[m-1] × LASER_SHARE[b-1] × LASER_HITS[b-1] (0 if not owned)
           m = main step, b = 1 + sub step (beams)
```

The frozen hit tables (literals in `firepower.ts`, copied from Appendix B):

```ts
/** Germs hit per bullet volley: [parts - 1][pierce 0..3]. */
const BULLET_HITS = [
    [1, 1.78, 2.33, 2.66], [2, 3.56, 4.66, 5.31], [2.32, 3.97, 4.96, 5.45],
    [3.12, 5.17, 6.36, 7], [3.56, 6.15, 7.56, 8.09], [4.32, 7.38, 9.29, 10.18],
] as const;
/** Germs inside the laser strips per pulse: [beams - 1]. */
const LASER_HITS = [2.76, 5.52, 6.18, 7.52, 8.87, 10.66] as const;
/** Germs struck by one discharge: [jumps 0..5]. */
const ELECTRIC_STRUCK = [1, 1.91, 2.74, 3.49, 4.16, 4.77] as const;
/** Damage units per volley at damage 1 (a direct hit 1, each germ in the blast 0.5): [missiles - 1][unguided, aim]. */
const MISSILE_UNITS = [[1.79, 1.66], [2.35, 3.66], [4.14, 5.77], [4.84, 7.95], [6.9, 10.1]] as const;
```

Worked example (tested): `{ cannon 3, pierce 2, missile 2, electric 2, laser 2 }`:

| Part | Sum | Value |
|---|---|---|
| bullet | 3.333 × 2 × 2.33 | 15.53 |
| missile | 0.667 × 1.9 × 2.35 | 2.98 |
| electric | 1 × 1 × 1.91 | 1.91 |
| laser | 1 × 1.4 × 1 × 2.76 | 3.86 |
| **FP** | | **24.28** |

The model gives 24.31 with the unrounded tables. The maxed loadout with the rounded tables is 78.81 + 10.77 + 14.31 +
16.08 = 119.97 (model 119.94).

**How `SPLIT_INTERVAL` is derived** (Appendix A):
- The target worth of n parts is `1.5 + 0.25 × (n − 2)` times the unsplit bolt.
- The interval is `round(18 / max(target share, no-loss floor))`. The target share is
  `target × hits(1, 0) / hits(n, 0)`. The no-loss floor is the largest `1.01 × share(n−1) × hits(n−1, k) / hits(n, k)`
  over k = 0..3.
- If the floor is still not met, the interval drops one frame at a time until it is.
- No part count is floor-bound.

The result:

| Parts | Interval f | Worth at pierce 0 | Worth at pierce 3 |
|---|---|---|---|
| 1 | 18 | 1.00x | 1.00x |
| 2 | 24 | 1.50x | 1.50x |
| 3 | 24 | 1.74x | 1.54x |
| 4 | 28 | 2.00x | 1.69x |
| 5 | 28 | 2.29x | 1.96x |
| 6 | 31 | 2.51x | 2.22x |

`LASER_SHARE` = (1 + 0.25 × (b − 1)) × hits(1) / hits(b), rounded. "Bigger" never changes a hit box (D15), so no
table depends on the cannon level.

### 4.2 The reference profile `FP_REF`

`FP_REF[L]` is the **median FP at the start of level L** over 1,500 seeded runs of a "typical child". The typical
child:
- catches 85 % of capsules;
- gets the first answer right 80 % of the time, and each other answer 75 %;
- plays the reward rule of section 7: 1-2 right earns nothing, and the 4/4 extra +1 goes to the same weapon half the
  time, otherwise to a random weapon below its max (superseded by 4.12, the 2026-12-01 rule; `FP_REF` is not refitted to
  it, see 4.12);
- plays the carriers and the replacement rule of section 6.

A star capsule adds no FP. **These probabilities are assumptions, not measurements**: mark them as unknown until a
log of real quiz results exists. A quiz engine that adapts towards about 75-80 % success would make them plausible.

```ts
export const FP_REF: readonly number[] = [3.3, 5.2, 6.9, 8.8, 10.8, 14.5, 18.5, 23, 27.7, 32.4, 37.6, 43.6, 51.1, 59.1, 69.8, 77, 85.5, 93.6, 100.1, 104.5];
```

| L | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 | 16 | 17 | 18 | 19 | 20 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| p10 FP | 3.3 | 3.3 | 3.3 | 5.7 | 6.7 | 9.3 | 12.1 | 14.6 | 17.8 | 21.1 | 24.2 | 27.8 | 31.7 | 36.6 | 40.5 | 45.0 | 50.7 | 56.0 | 62.4 | 70.7 |
| median (`FP_REF`) | 3.3 | 5.2 | 6.9 | 8.8 | 10.8 | 14.5 | 18.5 | 23.0 | 27.7 | 32.4 | 37.6 | 43.6 | 51.1 | 59.1 | 69.8 | 77.0 | 85.5 | 93.6 | 100.1 | 104.5 |
| p90 FP | 3.3 | 7.7 | 10.1 | 13.0 | 15.8 | 21.6 | 27.9 | 35.8 | 45.7 | 54.9 | 65.6 | 72.7 | 83.1 | 92.1 | 96.7 | 101.3 | 105.7 | 110.1 | 114.3 | 118.1 |
| median steps owned | 0 | 1 | 2 | 3 | 4 | 6 | 7 | 9 | 11 | 13 | 15 | 17 | 19 | 21 | 22 | 24 | 26 | 28 | 30 | 32 |
| all maxed % | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1 | 4 | 8 |

The early levels grow more slowly than in v2 (L2 5.2 against 5.7), because 1-2 right no longer gives a weapon. The
late levels grow faster (L20 104.5 against 88), because split and pierce are worth more.

### 4.3 The moving hit rate `h` (new)

`h` = (hits per shot on the moving rows) / (hits per shot on the same rows standing in their slots), per weapon
family. It is measured by the model's frame-stepped wave simulation (`waveSim`, Appendix A) on the real path tables:
16 seeded waves per loop and level, with 4 rows up to L8 and 5 after. It has two phases:
- **entry:** from the spawn until the last row has settled (E seconds);
- **hold with dives:** the wave in its slots, one row diving into a hook every dive interval.

The model's bot re-aims every 12 frames at the targetable invader nearest its x. It aims where a germ is, not ahead
of it, as a child does. It runs to the free lane while a hook is coming. `h` is clamped at 1: above 1 is the bot's
12-frame re-aim lagging a fast-swaying formation, not a real gain.

| L | Entry s | Entry: bullet | missile | electric | laser | Hold + dives: bullet | missile | electric | laser | Typical mix: entry | hold |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 3 | 10.7 | 0.57 | 1.00 | 0.82 | 0.36 | 0.83 | 0.99 | 1.00 | 0.80 | 0.60 | 0.85 |
| 4 | 11.1 | 0.74 | 0.87 | 0.84 | 0.51 | 0.84 | 0.99 | 1.00 | 0.77 | 0.73 | 0.86 |
| 5 | 11.9 | 0.92 | 0.94 | 0.82 | 0.59 | 0.86 | 0.99 | 1.00 | 0.78 | 0.87 | 0.87 |
| 6 | 12.2 | 0.90 | 0.94 | 0.83 | 0.56 | 0.87 | 0.98 | 1.00 | 0.78 | 0.85 | 0.88 |
| 7 | 12.8 | 0.66 | 0.61 | 0.63 | 0.35 | 0.65 | 0.73 | 0.74 | 0.58 | 0.61 | 0.66 |
| 8 | 12.5 | 0.51 | 0.46 | 0.51 | 0.27 | 0.53 | 0.60 | 0.61 | 0.49 | 0.47 | 0.54 |
| 9 | 11.1 | 0.86 | 0.84 | 0.84 | 0.47 | 0.91 | 0.99 | 1.00 | 0.82 | 0.81 | 0.91 |
| 10 | 15.3 | 0.91 | 0.95 | 0.84 | 0.53 | 0.92 | 1.00 | 1.00 | 0.82 | 0.86 | 0.92 |
| 11 | 14.9 | 0.92 | 0.92 | 0.84 | 0.54 | 0.91 | 0.99 | 0.99 | 0.80 | 0.87 | 0.91 |
| 12 | 14.5 | 0.75 | 0.74 | 0.71 | 0.45 | 0.75 | 0.81 | 0.82 | 0.64 | 0.71 | 0.75 |
| 13 | 14.2 | 1.00 | 0.95 | 0.87 | 0.56 | 0.94 | 1.00 | 0.99 | 0.79 | 0.94 | 0.94 |
| 14 | 13.9 | 1.00 | 0.92 | 0.85 | 0.58 | 0.92 | 0.98 | 1.00 | 0.81 | 0.94 | 0.92 |
| 15 | 13.6 | 1.00 | 0.88 | 0.86 | 0.60 | 1.00 | 0.99 | 1.00 | 0.82 | 0.94 | 0.98 |
| 16 | 13.3 | 1.00 | 0.89 | 0.85 | 0.63 | 0.98 | 1.00 | 1.00 | 0.83 | 0.94 | 0.97 |
| 17 | 13.0 | 0.83 | 0.73 | 0.70 | 0.56 | 0.83 | 0.82 | 0.82 | 0.68 | 0.78 | 0.81 |
| 18 | 13.0 | 0.84 | 0.74 | 0.71 | 0.62 | 0.84 | 0.84 | 0.84 | 0.70 | 0.80 | 0.82 |
| 19 | 13.0 | 0.72 | 0.64 | 0.61 | 0.53 | 0.72 | 0.71 | 0.72 | 0.60 | 0.68 | 0.71 |
| 20 | 13.0 | 0.73 | 0.65 | 0.62 | 0.58 | 0.73 | 0.73 | 0.73 | 0.63 | 0.70 | 0.72 |

**WP5:** the rows L7, L8, L12 and L17-L20 are calibrated (4.10). The model's own `h` there was 0.15 or more above
what the balance bot reached in the real game, so every family's `h` at those levels is scaled by the measured ratio
(`H_SCALE` in Appendix A: 0.74, 0.61, 0.83, 0.83, 0.84, 0.72, 0.73). The other rows, and the per-loop table below,
are the model's.

Entry `h` per loop, at the level each loop first appears:

| Loop | Level | bullet | missile | electric | laser |
|---|---|---|---|---|---|
| circle | L3 | 0.57 | 1.00 | 0.82 | 0.36 |
| ellipse | L4 | 0.89 | 0.88 | 0.85 | 0.56 |
| snake | L5 | 0.92 | 1.00 | 0.82 | 0.63 |
| figure8 | L6 | 0.89 | 1.00 | 0.84 | 0.58 |
| wide | L7 | 0.91 | 0.77 | 0.84 | 0.40 |
| loops | L8 | 0.78 | 0.88 | 0.79 | 0.43 |

How to read it:
- **The laser suffers most.** A beam's strip stays where it was fired while a train crosses it.
- **Missiles suffer least**, because they home. The wide ellipse is their worst loop (0.77): its trains leave the
  field and are dropped as targets.
- **Bullets are in between:** 0.57 on L3's circle (a tight circle crosses the bolt's line quickly), about 0.9 on the
  later loops, and clamped to 1 from L13.
- **L3's circle is the hardest path to hit, on the first flying level.** That is why rung 3 has a single wave of
  60 HP.

**How `h` enters the numbers:**
- **FP does not change.** It is the static score of a loadout, it is what `planRung` compares, and a level's paths
  are the same for every loadout.
- `h` for a loadout is its family mix: `Σ part_f × h_f / Σ part_f`, with the parts of 4.1.
- **A wave of H HP** is cleared in `H / (FP × κ × h_e)` if it dies during its entry. Otherwise it takes
  `E + (H − FP × κ × h_e × E) / (FP × κ × h_h)`.
- That clear time drives the ladder's HP targets (4.5) and every clear time in 4.6 and 4.7.
- The game itself holds no `h` table.

### 4.4 The difficulty rule (`planRung`)

```
base  = clamp(floor(level), 1, 20)               // LEVEL_CAP 20: later levels play like 20
ratio = fp / FP_REF[base - 1]
if !(ratio > 0):  return base                    // NaN, 0, negative
if ratio > 1:                                    // the surcharge
    budget = rungSpec(base).hp × ratio ^ SURCHARGE_ALPHA                    // α = 0.5
    return the highest r in base .. min(LADDER_LENGTH, base + MAX_SURCHARGE) with rungSpec(r).hp <= budget
if ratio < WEAK_RATIO:                           // the discount (Q7), WEAK_RATIO = 0.6
    budget = rungSpec(base).hp × (ratio / WEAK_RATIO) ^ SURCHARGE_ALPHA
    lo = max(1, base - MAX_DISCOUNT)                                        // MAX_DISCOUNT = 2
    return the highest r in lo .. base with rungSpec(r).hp <= budget, or lo if there is none
return base                                      // 0.6 <= ratio <= 1
```

- The discount is continuous at 0.6 (the budget is exactly `rungSpec(base).hp` there), and `planRung` never falls as
  `fp` grows.
- **Only HP and count follow FP.** Bombs, sway, descent, paths, hooks and dives come from `levelSpec(level)` alone,
  and so does the score multiplier.
- The plan is fixed at level start: a capsule caught mid-level does not replan the level.
- **Hits per tier are untouched.** A rung changes which tiers come, their bubbles and how many, never a tier's HP.

Examples (from the model):

| Loadout | L | FP / FP_REF | Rung |
|---|---|---|---|
| base cannon | 2 | 0.64 | r2 (no discount) |
| base cannon | 3 | 0.48 | r2 |
| base cannon | 4 | 0.38 | r2 |
| base cannon | 5 | 0.31 | r4 |
| base cannon | 8 | 0.14 | r6 |
| weak learner | 12 | 0.39 | r10 |
| maxed | 1 | 36.0 | r5 |
| maxed | 8 | 5.21 | r9 |
| maxed | 20 | 1.15 | r20 |

### 4.5 The ladder (26 rungs, fitted by Appendix A)

**HP target of rung r** (rungs 1-20):

```
target(r) = waves × FP_REF[r] × κ × (h_e(r) × min(τ, E(r)) + h_h(r) × max(0, τ − E(r)))
τ         = max(1, (T(r) − 1.5 s × (waves − 1)) / waves)
T(L)      = min(40, 12 + 2 × (L − 1)) seconds
```
- κ = 0.7 is the share of play in which the ship is lined up and firing (today's bot measured 0.68 at L1-L2).
- `h_e` and `h_h` are the typical mix of 4.3 (both 1 at L1-L2), and E is the entry time.
- Rungs 21-26 are headroom, reached only through the surcharge: each is +8 %.
- Every rung is at least +4 % on the one below. "MIN" marks a rung set by that minimum.

**The fitter.**
- Each wave starts as a D row on top (from rung 5) over A rows, plus one full row of the newest tier the rung allows.
- Then it makes the cheapest upgrades (A → B → C → E → G, or a bubble) until the HP target is reached.
- Rows are sorted toughest first, under the D row.
- Tiers are first allowed at: B rung 1, C 3, D 5, E 6, G 10. Bubbles from rung 7, big bubbles from rung 12.
- Waves per rung: 1 at rung 1, 2 at rung 2, **1 at rung 3**, 2 at 4-6, 3 at 7-11, 4 at 12-16, 5 at 17-18, 6 at
  19-26.
- Rows per wave: 4 up to rung 8, then 5.
- "CAP" marks a rung that cannot hold more.

| Rung | Waves × rows | Enemies | Bubbled | HP | HP target | Note | Rows top first, per wave (`ladder.ts`) |
|---|---|---|---|---|---|---|---|
| 1 | 1 × 4 | 20 | 0 | 30 | 28 | | B B A A |
| 2 | 2 × 4 | 40 | 0 | 50 | 46 | | B A A A / B A A A |
| 3 | 1 × 4 | 20 | 0 | 60 | 53 | | C C B B |
| 4 | 2 × 4 | 40 | 0 | 75 | 74 | | C B A A / B B B A |
| 5 | 2 × 4 | 40 | 0 | 130 | 122 | | D C C B / D C C B |
| 6 | 2 × 4 | 40 | 0 | 190 | 178 | | D E C C / D E C C |
| 7 | 3 × 4 | 60 | 10 | 205 | 165 | MIN | D E B B / D+1 C B B / D+1 C B B |
| 8 | 3 × 4 | 60 | 15 | 215 | 175 | MIN | D E B B / D+1 C+1 B B / D+1 C B B |
| 9 | 3 × 5 | 75 | 55 | 395 | 391 | | D+1 E+1 C+1 C B / D+1 C+1 C+1 C+1 C / D+1 C+1 C+1 C+1 B |
| 10 | 3 × 5 | 75 | 75 | 535 | 530 | | D+1 G+1 C+1 C+1 C+1 / D+1 E+1 C+1 C+1 C+1 / D+1 E+1 C+1 C+1 C+1 |
| 11 | 3 × 5 | 75 | 75 | 675 | 662 | | D+1 G+1 E+1 C+1 C+1 / D+1 E+1 E+1 E+1 E+1 / D+1 E+1 E+1 E+1 E+1 |
| 12 | 4 × 5 | 100 | 100 | 720 | 641 | MIN | D+1 G+1 C+1 C+1 C+1 / D+2 E+1 C+1 C+1 C+1 / D+2 C+1 C+1 C+1 C+1 / D+2 C+1 C+1 C+1 C+1 |
| 13 | 4 × 5 | 100 | 100 | 1060 | 1055 | | D+2 G+2 E+1 C+1 C+1 / D+2 E+2 E+2 E+1 C+1 / D+2 E+2 E+2 E+1 C+1 / D+2 E+2 E+2 E+1 C+1 |
| 14 | 4 × 5 | 100 | 100 | 1320 | 1301 | | D+2 G+2 E+2 E+2 E+1 / D+2 E+2 E+2 E+2 E+2 / D+2 E+2 E+2 E+2 E+2 / D+2 E+2 E+2 E+2 E+2 |
| 15 | 4 × 5 | 100 | 100 | 1660 | 1625 | | D+2 G+2 G+2 G+2 E+2 / D+2 G+2 G+2 E+2 E+2 / D+2 G+2 G+2 E+2 E+2 / D+2 G+2 G+2 E+2 E+2 |
| 16 | 4 × 5 | 100 | 100 | 1820 | 1798 | | D+2 G+2 G+2 G+2 G+2 / D+2 G+2 G+2 G+2 E+2 / D+2 G+2 G+2 G+2 E+2 / D+2 G+2 G+2 G+2 E+2 |
| 17 | 5 × 5 | 125 | 125 | 1905 | 1590 | MIN | D+2 G+2 G+2 E+2 E+2 / D+2 G+2 G+2 E+2 E+2 / D+2 G+2 E+2 E+2 E+2 / D+2 G+2 E+2 E+2 E+2 / D+2 G+2 E+2 E+2 E+2 |
| 18 | 5 × 5 | 125 | 125 | 1985 | 1772 | MIN | D+2 G+2 G+2 E+2 E+2 / D+2 G+2 G+2 E+2 E+2 / D+2 G+2 G+2 E+2 E+2 / D+2 G+2 G+2 E+2 E+2 / D+2 G+2 E+2 E+2 E+2 |
| 19 | 6 × 5 | 150 | 150 | 2070 | 1552 | MIN | D+2 G+2 E+2 E+2 E+2 / D+2 G+2 E+2 E+2 E+2 / D+2 G+2 E+2 E+2 E+2 / D+2 E+2 E+2 E+2 E+2 / D+2 E+2 E+2 E+2 E+2 / D+2 E+2 E+2 E+2 E+2 |
| 20 | 6 × 5 | 150 | 150 | 2190 | 1659 | MIN | D+2 G+2 E+2 E+2 E+2 (all 6 waves) |
| 21 | 6 × 5 | 150 | 150 | 2390 | headroom | | D+2 G+2 G+2 E+2 E+2 / D+2 G+2 G+2 E+2 E+2 / D+2 G+2 G+2 E+2 E+2 / D+2 G+2 G+2 E+2 E+2 / D+2 G+2 G+2 E+2 E+2 / D+2 G+2 E+2 E+2 E+2 |
| 22 | 6 × 5 | 150 | 150 | 2590 | headroom | | D+2 G+2 G+2 G+2 E+2 / D+2 G+2 G+2 G+2 E+2 / D+2 G+2 G+2 G+2 E+2 / D+2 G+2 G+2 G+2 E+2 / D+2 G+2 G+2 E+2 E+2 / D+2 G+2 G+2 E+2 E+2 |
| 23 | 6 × 5 | 150 | 150 | 2830 | headroom | | D+2 G+2 G+2 G+2 G+2 / D+2 G+2 G+2 G+2 G+2 / D+2 G+2 G+2 G+2 G+2 / D+2 G+2 G+2 G+2 G+2 / D+2 G+2 G+2 G+2 E+2 / D+2 G+2 G+2 G+2 E+2 |
| 24-26 | 6 × 5 | 150 | 150 | 2910 | headroom | CAP | D+2 G+2 G+2 G+2 G+2 (all 6 waves) |

**WP5 refit (4.10).** With the calibrated `h`, rungs 7, 8, 12 and 17-20 lost HP and are now set by the +4 % minimum
("MIN"): their HP target is below the rung under them plus 4 %. Rungs 21-23 moved down with rung 20. Rungs 1-6, 9-11
and 13-16 are unchanged.

### 4.6 L1-L20 for three loadouts

Column meanings:
- **none** = the base cannon only (FP 3.3). It plays its discounted rung.
- **typical** = `FP_REF[L]`. It plays rung L.
- **maxed** = all 39 steps (FP 119.9).
- **Clear s** = the model's clear time: the entry at `h_e`, then the hold at `h_h` (4.3), plus 1.5 s per extra wave.
- **Bombs:** from row 0 (5 throwers per wave) from L5, and from rows 0 and 1 (10 per wave) from L7.
- **Hold reach** = seconds of hold, from a fresh settle at home, until a held wave's bottom row reaches the ship. The
  descent offset carries across waves (D22), so a slow player's later waves reach it sooner.
- **Path** = loop px/f / hook px/f · dive every s (section 5.3).
- **Entry** = seconds · `h` entry · `h` hold, for the typical mix.

| L | T s | Rung L: enemies / waves / rows | Bubbled | Tiers | HP | Bombs: throwers · interval f · px/f | Sway px/f / descent px | Path | Entry | Hold reach s | none: FP · rung · HP · clear s | typical: FP · clear s | maxed: FP · rung · enemies/bubbled · HP · clear s |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 12 | 20 / 1w / 4r | 0 | AB | 30 | - | 0.00 / 0 | static | - | - | 3.3 · r1 · 30 · 12.9 | 3.3 · 12.9 | 119.9 · r5 · 40/0 · 130 · 3.0 |
| 2 | 14 | 40 / 2w / 4r | 0 | AB | 50 | - | 0.00 / 0 | static | - | - | 3.3 · r2 · 50 · 22.9 | 5.2 · 15.1 | 119.9 · r8 · 60/15 · 215 · 5.6 |
| 3 | 16 | 20 / 1w / 4r | 0 | BC | 60 | - | 0.40 / 0 | 2.6 / 3.0 · 11.0 | 10.7 · 0.60 · 0.85 | - | 3.3 · r2 · 50 · 34.1 | 6.9 · 17.6 | 119.9 · r8 · 60/15 · 215 · 7.2 |
| 4 | 18 | 40 / 2w / 4r | 0 | ABC | 75 | - | 0.70 / 0 | 2.7 / 3.1 · 10.6 | 11.1 · 0.73 · 0.86 | - | 3.3 · r2 · 50 · 29.7 | 8.8 · 18.2 | 119.9 · r8 · 60/15 · 215 · 6.5 |
| 5 | 20 | 40 / 2w / 4r | 0 | BCD | 130 | 5/wave · 240-420 · 2.2 | 0.80 / 0 | 2.8 / 3.2 · 10.2 | 11.9 · 0.87 · 0.87 | - | 3.3 · r4 · 75 · 37.1 | 10.8 · 21.2 | 119.9 · r9 · 75/55 · 395 · 8.4 |
| 6 | 22 | 40 / 2w / 4r | 0 | CDE | 190 | 5/wave · 204-357 · 2.4 | 0.86 / 16 | 2.9 / 3.3 · 9.8 | 12.2 · 0.85 · 0.88 | 32.6 | 3.3 · r4 · 75 · 37.4 | 14.5 · 23.4 | 119.9 · r10 · 75/75 · 535 · 10.5 |
| 7 | 24 | 60 / 3w / 4r | 10 | BCDE | 205 | 10/wave · 173-303 · 2.5 | 0.92 / 20 | 3.0 / 3.4 · 9.4 | 12.8 · 0.61 · 0.66 | 23.9 | 3.3 · r5 · 130 · 86.9 | 18.5 · 29.0 | 119.9 · r9 · 75/55 · 395 · 10.7 |
| 8 | 26 | 60 / 3w / 4r | 15 | BCDE | 215 | 10/wave · 147-258 · 2.7 | 0.98 / 20 | 3.1 / 3.5 · 9.0 | 12.5 · 0.47 · 0.54 | 22.4 | 3.3 · r6 · 190 · 155.2 | 23.0 · 31.3 | 119.9 · r9 · 75/55 · 395 · 12.9 |
| 9 | 28 | 75 / 3w / 5r | 55 | BCDE | 395 | 10/wave · 125-219 · 2.8 | 1.04 / 20 | 3.2 / 3.6 · 8.6 | 11.1 · 0.81 · 0.91 | 19.2 | 3.3 · r7 · 205 · 101.6 | 27.7 · 28.3 | 119.9 · r12 · 100/100 · 720 · 15.2 |
| 10 | 30 | 75 / 3w / 5r | 75 | CDEG | 535 | 10/wave · 106-186 · 3.0 · aimed | 1.10 / 20 | 3.3 / 3.7 · 8.2 | 15.3 · 0.86 · 0.92 | 18.2 | 3.3 · r8 · 215 · 103.7 | 32.4 · 30.2 | 119.9 · r12 · 100/100 · 720 · 14.5 |
| 11 | 32 | 75 / 3w / 5r | 75 | CDEG | 675 | 10/wave · 91-158 · 3.1 · aimed | 1.16 / 20 | 3.4 / 3.8 · 7.8 | 14.9 · 0.87 · 0.91 | 17.2 | 3.3 · r9 · 395 · 188.9 | 37.6 · 32.6 | 119.9 · r13 · 100/100 · 1060 · 19.3 |
| 12 | 34 | 100 / 4w / 5r | 100 | CDEG | 720 | 10/wave · 77-135 · 3.3 · aimed | 1.22 / 20 | 3.5 / 3.9 · 7.4 | 14.5 · 0.71 · 0.75 | 16.4 | 3.3 · r10 · 535 · 308.2 | 43.6 · 37.6 | 119.9 · r13 · 100/100 · 1060 · 22.5 |
| 13 | 36 | 100 / 4w / 5r | 100 | CDEG | 1060 | 10/wave · 65-114 · 3.4 · aimed | 1.28 / 20 | 3.6 / 4.0 · 7.0 | 14.2 · 0.94 · 0.94 | 15.6 | 3.3 · r11 · 675 · 307.4 | 51.1 · 36.2 | 119.9 · r14 · 100/100 · 1320 · 21.6 |
| 14 | 38 | 100 / 4w / 5r | 100 | DEG | 1320 | 10/wave · 60-97 · 3.5 · aimed | 1.34 / 20 | 3.7 / 4.1 · 6.6 | 13.9 · 0.94 · 0.92 | 14.9 | 3.3 · r12 · 720 · 335.0 | 59.1 · 38.5 | 119.9 · r16 · 100/100 · 1820 · 28.1 |
| 15 | 40 | 100 / 4w / 5r | 100 | DEG | 1660 | 10/wave · 60-90 · 3.7 · aimed | 1.40 / 20 | 3.8 / 4.2 · 6.2 | 13.6 · 0.94 · 0.98 | 14.3 | 3.3 · r13 · 1060 · 458.8 | 69.8 · 40.8 | 119.9 · r19 · 150/150 · 2070 · 34.4 |
| 16 | 40 | 100 / 4w / 5r | 100 | DEG | 1820 | 10/wave · 60-90 · 3.9 · aimed | 1.46 / 20 | 3.9 / 4.3 · 5.8 | 13.3 · 0.94 · 0.97 | 13.7 | 3.3 · r14 · 1320 · 579.7 | 77.0 · 40.4 | 119.9 · r20 · 150/150 · 2190 · 35.8 |
| 17 | 40 | 125 / 5w / 5r | 125 | DEG | 1905 | 10/wave · 60-90 · 4.0 · aimed | 1.52 / 20 | 4.0 / 4.4 · 5.4 | 13.0 · 0.78 · 0.81 | 13.2 | 3.3 · r15 · 1660 · 864.8 | 85.5 · 46.7 | 119.9 · r20 · 150/150 · 2190 · 41.5 |
| 18 | 40 | 125 / 5w / 5r | 125 | DEG | 1985 | 10/wave · 60-90 · 4.2 · aimed | 1.58 / 20 | 4.0 / 4.5 · 5.0 | 13.0 · 0.80 · 0.82 | 12.7 | 3.3 · r16 · 1820 · 935.3 | 93.6 · 44.1 | 119.9 · r20 · 150/150 · 2190 · 40.7 |
| 19 | 40 | 150 / 6w / 5r | 150 | DEG | 2070 | 10/wave · 60-90 · 4.3 · aimed | 1.64 / 20 | 4.0 / 4.5 · 5.0 | 13.0 · 0.68 · 0.71 | 12.2 | 3.3 · r17 · 1905 · 1141.5 | 100.1 · 50.9 | 119.9 · r20 · 150/150 · 2190 · 46.3 |
| 20 | 40 | 150 / 6w / 5r | 150 | DEG | 2190 | 10/wave · 60-90 · 4.5 · aimed | 1.70 / 20 | 4.0 / 4.5 · 5.0 | 13.0 · 0.70 · 0.72 | 11.8 | 3.3 · r18 · 1985 · 1166.6 | 104.5 · 50.4 | 119.9 · r20 · 150/150 · 2190 · 45.2 |

How to read it:
- **No upgrades:**
  - L1, L2 and L3 clear in 12.9, 22.9 and 34.1 s, and nothing can hurt a ship that moves. There are no bombs before
    L5 and no descent before L6. At L3 the only danger is the hooks, which a moving ship dodges with 3.9 s of notice.
  - L4 takes 29.7 s (rung 2).
  - From L5 the base cannon needs 37-1167 s under bombs, and from L6 a held wave reaches the ship in 12-33 s.
    "Without upgrades the player has a hard time winning" holds from L5.
  - The discount makes L5-L8 shorter than in v2 (37-155 s, against 66-177 s). That is conflict C10.
- **Typical:** at or above T at every level. Up to L6 and at L9-L11 and L13-L16 it is within +10 % (L3 17.6 s against
  16, L1 and L2 +8 %). Since the WP5 refit the MIN-bound rungs are slower: L7 and L8 +20-21 %, L12 +11 %, L17-L20
  +10-27 %. The model's typical child clears most waves **during their entry**, so a typical child's main danger is
  the entry hook (C12).
- **Maxed:** faster than T up to L16 and at L18 (3.0-40.7 s), but not at L17, L19 and L20 (41.5-46.3 s): from L16
  maxed and typical play nearly the same rung (r20), so at L20 the maxed edge is 45.2 s against 50.4 s. It is never
  trivial after L6. The real game is slower still for maxed: see 4.10.

**These are the model's times.** The balance bot's measured times are in 4.10.

### 4.7 Weak and strong learners

| L | Weak: FP (× ref) · rung · HP · clear s | Strong: FP (× ref) · rung · HP · clear s | T s |
|---|---|---|---|
| 1 | 3.3 (1.00) · r1 · 30 · 12.9 | 3.3 (1.00) · r1 · 30 · 12.9 | 12 |
| 3 | 4.3 (0.62) · r3 · 60 · 26.6 | 9.3 (1.34) · r3 · 60 · 13.8 | 16 |
| 5 | 6.0 (0.55) · r4 · 75 · 21.8 | 15.8 (1.46) · r5 · 130 · 15.0 | 20 |
| 8 | 10.6 (0.46) · r6 · 190 · 52.3 | 39.3 (1.71) · r8 · 215 · 19.4 | 26 |
| 10 | 13.8 (0.43) · r9 · 395 · 50.6 | 64.9 (2.00) · r12 · 720 · 22.7 | 30 |
| 12 | 17.1 (0.39) · r10 · 535 · 65.5 | 92.4 (2.12) · r12 · 720 · 20.1 | 34 |
| 15 | 22.4 (0.32) · r13 · 1060 · 76.8 | 116.4 (1.67) · r19 · 2070 · 35.1 | 40 |
| 20 | 32.1 (0.31) · r18 · 1985 · 130.5 | 119.9 (1.15) · r20 · 2190 · 45.2 | 40 |

Weak = catch 75 %, first right 60 %, others 55 %. Strong = 92 %, 95 % and 90 %.
- **Weak learner.**
  - The discount helps from L5: L12 takes 65.5 s on rung 10 (v2: 62.6 s on a static formation).
  - **L3 is their hardest level against its target** (26.6 s against 16). At 0.62 × the reference they sit just
    above the discount line, on the first flying level.
  - From L15 they fall far behind (77-131 s). 1-2 right now earns nothing (Q1), and the discount stops at 2 rungs.
  - The continue quiz (3 of 4) is their way through, which is still learning.
- **Strong learner:** well under T from L3 (13.8 s against 16; 19.4 s against 26 at L8). They are maxed from about
  L15, and star capsules take over. At L20 they play r20 like the typical child, so 45.2 s against 40.

### 4.8 Limits of the model (WP5 measured them: 4.10)

- κ = 0.7 is applied to every weapon. Missiles and lightning fire even when the ship is not lined up, so their true κ
  is probably higher, and their real FP lower than modelled. WP5 measures κ.
- Overkill, bubble overflow, a beam leaving its strip during its 18 frames and missile flight time are all ignored in
  FP. The real clear times will be **longer** than the table.
- Hit geometry uses the average enemy half-box (23). G is 30, so G gets hit slightly more often than modelled.
- The learner probabilities (4.2) are assumptions.
- **`h` is a bot's, not a child's.** A child who tracks moving germs worse than a 12-frame re-aim makes every flying
  level longer than the table, L3-L8 most.
- `h` was measured with one straight bullet. Split fans may do better on crossing trains, and pierce may do worse
  (train members are spread out, not stacked in a column). Both use the bullet `h`. WP5's report (B8) measures them.
- The flight simulation has no bombs and no hush. The entry time is measured with the level's row count (4 rows to
  L8, 5 after), but a surcharged rung may have 5 rows at L7, so its entry is a little longer. A surcharged or
  discounted rung was sized with its own level's `h`, while the clear-time columns use the played level's `h`
  (correct, but the rung's HP is then an approximation).
- The clear times ignore the reach rule and bombs. Lives are the balance bot's job (B1-B5).
- A new wave waits for the last bomb to leave the field (G7). From L5 that can add up to 4.1 s to the 1.5 s gap (a
  bomb thrown at y 60 at 2.2 px/f, minus the 90-frame gap), and less at higher bomb speeds. The clear times do not
  include it; B8 reports the measured gaps.

### 4.9 `balance.test.ts`: assertion changes

The bot stays the same idea: it parks under the lowest **targetable** enemy and dodges. It gains four rules:
1. **Hooks.** While `world.hook.active`, it goes to the free lane's centre and stays there until the hook ends. The
   centre is x 473 for a left hook and x 127 for a right one: `(FREE_LANE_FROM + SHIP_MAX_X) / 2`, mirrored.
2. **Targets.** Only targetable enemies; a sweeping hook at y 700 is never "the lowest".
3. **Bombs.** It predicts where a bomb with `vx` lands: `x + vx × (shipY − y) / vy`.
4. **Between waves** it waits.

It moves into `balanceBotTestKit.ts` (section 9, WP5). Seeds 1-5, as today.

| # | Assertion | Today | New | WP5 result (measured, seeds 1-5) |
|---|---|---|---|---|
| B1 | Base cannon clears L1-L3 with no life lost | kept | Kept, now with paths at L3. The model gives 12.9 / 22.9 / 34.1 s. Nothing hurts before L5 except hooks, and the bot dodges them with margin (5.8). | **Holds.** 13.5 / 21.9 / 33.6 s on every seed, no life lost. |
| B2 | Base cannon fails L8 | kept | Kept. "HP left" counts the waves not yet spawned. **Margin ≥ 20 % HP left** (was 30 %), because the discount lowers L8 to rung 6 (C10). If it fails: `MAX_DISCOUNT` 2 → 1, rerun Appendix A. | **Does not hold**, and the lever does not fix it (4.10). The test asserts what holds: it fails L8 with ≥ 20 % left, or clears it only after losing a life and taking ≥ 2.5 × T; and it fails L10 with ≥ 20 % left. v4 rewrote both again (4.11). |
| B3 | All weapons at 4 clears L8 losing ≤ 1 life | replaced | **Typical-L8 loadout**: the median run's `{cannon 2, pierce 3, electric 6, laser 1}` (FP 23.03, rung 8, model 30.6 s). It clears L8 losing ≤ 1 life, within 2 × T = 52 s. | **Holds.** 31.8-35.8 s, no life lost. |
| B4 | — | new | **Maxed** loadout (FP 119.94, rung 9, model 12.9 s) clears L8 losing ≤ 1 life. | **Holds.** 23.4-24.8 s, no life lost. |
| B5 | — | new | **Parked:** the ship stays at x 300 with no input. With the base loadout and with the maxed one, played from L3 with levels advancing, it reaches lives-out at **L3 or L4** on every seed (never L5). This proves that the hooks force movement and that the reach limits of D16 and D17 hold. | **Holds.** Lives-out at L3 on every seed, all 3 lives to hooks (base 36-47 s, maxed 23 s). v4: not for maxed (4.11). |
| B6 | — | new | **Hits invariance:** for every level 1-20 and every rung it can plan, every spawned enemy has `maxHp === ENEMY_HP[tier]` and `shield ∈ {0, 2, 6}`. HP never changes without damage (flight included). | **Holds.** Structural in `sim/world.test.ts`, `sim/waves.test.ts`, `sim/flight.test.ts`; every bot run also checks it per tick. |
| B7 | — | new | **FP never drops:** for **every** loadout (5 × 6 × 4 × 8 × 11 × 11 = 116,160) and every single +1 from it, `firepower(after) >= firepower(before)`. Exhaustive, under 2 s. | **Holds** (`firepower.test.ts`). |
| B8 | — | new, report only | `INVADERS_BALANCE_REPORT=1` prints, next to tables 4.3 and 4.6: <br>• measured clear time and κ; <br>• lives lost by cause (bomb, hook, reach); <br>• the measured `h` per family per loop, with split and pierce separately. <br>Loadouts: none, typical-L8, the v2 named `{cannon 3, pierce 2, missile 2, electric 2, laser 2}` (FP 24.31, model 30.1 s), strong-L8 `{cannon 4, split 2, pierce 3, missile 3, electric 4, laser 3}` (FP 54.50, rung 8, model 14.6 s) and maxed. | Built; its output is 4.10. |
| B9 | — | new | **Safe band:** in every run of B1-B5, no bomb is active on any tick where `world.bandBusy` is true, and two hooks are never in play at once. | **Holds.** 0 such ticks; at most one row on a hook. |

**Calibration step (WP5).** If the measured typical clear times at L5, L8 and L12 differ from table 4.6 by more than
25 %, rerun Appendix A with the measured κ (`KAPPA`), and with the measured `h` if it differs by more than 0.15.
Replace `ladder.ts` with the new fit and update this section. `FP_REF` depends on neither. Done once (4.10).

### 4.10 WP5: what the real game measured (2026-11-28)

The balance bot (`balanceBotTestKit.ts`, the four rules of 4.9) plays the real simulation on seeds 1-5, each level's
world built as the session builds it. "Typical" is the model's five near-median loadouts at the start of the level
(Appendix A), each on the 5 seeds: 25 runs. A time is the median of the cleared runs. `balance.test.ts` prints all of
this with `INVADERS_BALANCE_REPORT=1` (B8).

**Calibration (one pass).**

| Ladder | Typical L5 | L8 | L12 | What it meant |
|---|---|---|---|---|
| v3 (before WP5) | 22.8 s against 21.2 (+7 %) | 40.9 s against 26.7 (**+53 %**) | 41.4 s against 34.1 (+21 %) | L8 over 25 %: refit. |
| WP5 refit | 22.8 s against 21.2 (+7 %) | 35.8 s against 31.3 (+14 %) | 40.7 s against 37.6 (+8 %) | Within 25 %: stop. |

- κ measured 0.67-0.73 on the static L1-L2 (base and typical), so `KAPPA` stays 0.7.
- The effective `h` the bot reached (its time turned back into `h` through 4.3) was 0.15 or more under the model's at
  L7 (0.21), L8 (0.30), L12 (0.15) and L17-L20 (0.15-0.27). Those levels got the measured ratio (`H_SCALE`,
  Appendix A), the model was rerun, and its ladder replaced `ladder.ts` (4.5). After the refit no level differs by
  more than 0.15, and no typical time by more than 19 % from the new table 4.6.

**Measured, L1-L12** (clear s · lives lost in all runs; "fail" = no run cleared, with the median share of HP left):

| L | T | Base cannon (5 runs) | Typical (25 runs) | Maxed (5 runs) | Parked base / parked maxed |
|---|---|---|---|---|---|
| 1 | 12 | 13.5 · 0 | 13.5 · 0 | 5.7 · 0 | - |
| 2 | 14 | 21.9 · 0 | 15.4 · 0 | 9.4 · 0 | - |
| 3 | 16 | 33.6 · 0 | 15.6 · 0 | 25.3 · 0 | lives out (3 hooks each) |
| 4 | 18 | 26.7 · 0 | 20.4 · 0 | 25.6 · 0 | lives out (hooks) |
| 5 | 20 | 37.5 · 0 | 22.8 · 0 | 25.4 · 0 | lives out (hooks) |
| 6 | 22 | 38.6 · 0 | 26.3 · 0 | 25.8 · 0 | lives out |
| 7 | 24 | 65.5 · 3 | 30.9 · 0 | 23.8 · 0 | lives out |
| 8 | 26 | 90.5 · 10, 4 of 5 cleared | 35.8 · 2 | 24.3 · 0 | lives out |
| 9 | 28 | fail, 23 % left | 33.8 · 1 | 32.8 · 0 | lives out |
| 10 | 30 | fail, 72 % left | 34.8 · 8 | 31.7 · 0 | lives out |
| 11 | 32 | fail, 84 % left | 35.5 · 15, 24 of 25 cleared | 31.7 · 0 | lives out |
| 12 | 34 | fail, 86 % left | 40.7 · 10 | 30.8 · 0 | lives out |

Typical L13-L20 (25 runs each): 39.9, 43.5, 43.6, 41.9, 46.3, 45.3, 52.7 and 52.7 s.

Lives by cause: the base cannon loses them to the reach rule and bombs (L8: 7 reach, 3 bomb), the typical loadout from
L8 to bombs only (aimed drops from L10), and the parked ship mostly to hooks (bombs join from L6). No dodging bot ever
lost a life to a hook. B9's band held in every run: no bomb in the air while a germ was in the ship's band, and never
more than one row on a hook.

Measured `h` per family (B8: a family's loadout moving, over its static twin with every wave put in its slots; whole
waves, entry and hold together; the cannon's share taken out for missile, electric and laser), at the level each loop
first appears:

| Loop | Level | bullet | split 2 | pierce 3 | missile | electric | laser | Model (4.3): bullet · missile · electric · laser |
|---|---|---|---|---|---|---|---|---|
| circle | L3 | 0.60 | 0.82 | 0.56 | 1.00 | 0.56 | 0.48 | 0.57 · 1.00 · 0.82 · 0.36 |
| ellipse | L4 | 0.99 | 0.77 | 0.76 | 0.61 | 0.60 | 0.30 | 0.89 · 0.88 · 0.85 · 0.56 |
| snake | L5 | 0.86 | 1.14 | 0.86 | 0.89 | 0.55 | 0.35 | 0.92 · 1.00 · 0.82 · 0.63 |
| figure8 | L6 | 0.82 | 0.97 | 0.88 | 0.93 | 0.62 | 0.67 | 0.89 · 1.00 · 0.84 · 0.58 |
| wide | L7 | 0.79 | 0.91 | 0.64 | 0.79 | 0.76 | 0.57 | 0.91 · 0.77 · 0.84 · 0.40 |
| loops | L8 | 0.78 | 0.81 | 0.68 | 0.69 | 0.67 | 0.52 | 0.78 · 0.88 · 0.79 · 0.43 |

Split mostly does better than one bolt on moving rows and pierce mostly worse, as 4.8 guessed; electric is clearly
worse than the model's 0.8. One seed set, 5 runs a cell: read the second digit as noise.

**What did not hold** (none of these was changed; each needs an owner decision):
1. **B2, "the base cannon fails L8 on every seed".** It clears L8 (rung 6) on 4 of 5 seeds in 78-91 s, losing 1-2
   lives; seed 5 fails with 41 % left. The lever of 4.9 does not help: at L8 the base cannon also clears rung 7
   (`MAX_DISCOUNT` 1) on 3 of 5 seeds, and rung 8 (no discount; 215 HP since the refit, was 295) on 3 of 5. What
   stops it is pressure (the reach rule and bombs), not HP: it fails L9-L12 on every seed. Making B2 true needs a
   design change, such as more pressure at L8 or a harder rung 8 than the refit gives. The test asserts what holds
   (4.9, B2).
2. **"Typical within +10 % of T" (4.6, C11).** Measured: L7 +29 %, L8 +38 %, L12 +20 %, L19-L20 +32 %. The refit
   cannot close it: rungs 7, 8, 12 and 17-20 now sit on the +4 % minimum step, and every wave lasts at least its
   entry hook (next item). Closing it needs a change to the minimum step, the waves per rung (3 at rungs 7-11), or the
   entry (Q13).
3. **"Maxed always faster than T" and C5's "twice the firepower clears about 1.4x faster".** A wave cannot end before
   its hook row has come round: a germ on the hook is below the ship's nose while the ship holds the far lane. The
   maxed loadout's waves therefore last about 7 s each (L3: 25.3 s for 3 waves), and the surcharge gives it more
   waves. So maxed is slower than the typical loadout at L3-L5, and slower than T at L3-L6 and L9-L10. It never
   loses a life.
4. **C12's "a typical child clears every wave during its entry"** is the model's; in the real game the hook row
   bounds every wave, as in item 3.

The feel, the touchscreen and real Electron were not measured: that is the owner's play test (section 9, WP5).

### 4.11 v4: what was built and what the real game measured (2026-11-30)

The owner's round-2 play test (`review-brief-v2.md` sections 5-7) replaced the v3 numbers and the reward rule. This
section is the record of what was built and measured; where it and the rest of this document disagree
(sections 6 and 7 still describe the v3 drops and reward rule), this one is current. The level-by-level path of
three loadouts, generated from the real config, is [`development-path.md`](development-path.md).

**What v4 changed** (review-brief-v2 7.2-7.4):

- **Weapons.** 26 steps (the Power Cannon 6 levels, Split 3, Drill 3, Rockets 5, Lightning 5, Laser 5; v3: 39). FP
  runs from 3.33 (base cannon) to 30.10 (every step), 9 × the start (v3: 36 ×). No weapon hits softer after its own
  upgrade: B10, pinned in `sim/damagePerHit.test.ts`.
- **Difficulty.** α 0.5, at most 4 rungs of surcharge (v3: 6), 1/2/3/4 waves per rung (rungs 1-3, 4-8, 9-14, 15-26),
  HP at least +4 % a rung to rung 16 and +2 % after, and the pressure (sway, bombs, flight) stops growing at L16
  (`PRESSURE_CAP_LEVEL`).
- **One carrier a level at every level** (owner, 2026-11-30). `CARRIERS_LATE` is the switch to 2 from L5.
- **`FP_REF`** is the v4 model's typical child (`review-model-v4.mjs`, 1,500 seeded runs, one carrier a level). The
  ladder was fitted to it, then refitted once with the model calibrated on the bot where the bot's typical clear time
  was more than 25 % off the model's (L4-L6, L9-L11, L13, L14, L16).

**The reward rule, as built** (`upgradeRules.ts`, `upgradePath.ts`; review-brief-v2 6.1-6.2). *Superseded on
2026-12-01 by the owner's new rule: 4.12.*

| Quiz result | What the child gets |
|---|---|
| First answer wrong | Nothing; the quiz stops. |
| 1-2 right | Nothing. |
| 3 right | +1 on the Power Cannon. Cannon maxed: +1 on the path head (its first eligible step). Everything maxed: the capsule was a star (bonus points). |
| 4 right | The same +1, then 1 of 2 cards: the path's first two eligible steps, never the weapon that just got its +1, or "No thanks". 1 eligible step: 1 card; none: no pick screen. |

- The path is review-brief-v2 6.2's "drill first", 21 steps. A step is eligible when the step before it on the same
  weapon is taken. A card not chosen stays at the front of the window, so the next 3 right after the cannon is
  maxed takes it.
- Regression tests of review-brief-v2 5.5: (a) no quiz gives one weapon two steps, checked over all 20,736
  loadouts and every card (`upgradeRules.test.ts`); (c) with Rockets 1 as the 3-right step, 4 right offers Laser 1 or
  Lightning 1, never Rockets 2, in the rules and in the hook (`useInvadersGame.upgrade.test.tsx`).
- A child who answers every capsule 4 of 4 and takes the first card has all 26 steps after 13 quizzes, at the start
  of L14 with one capsule a level.

**No chance in the drops** (owner, 2026-11-30: "the upgrades plan is pre-defined"):

- A capsule shows what 3 right gives (review-brief-v2 6.5, option A; superseded by 4.12, the 2026-12-01 rule: 1 right
  gives it): the cannon, then the path head, then the star. It is recomputed whenever the loadout changes: after a quiz
  (`setWeapons`), and for a capsule carried into the next level or round (`refreshCapsules`). v3 rolled the capsule's
  weapon with weights 3 and 1.
- The carrier germ is chosen by a fixed order: the toughest hard-tier germ of the wave (by `ENEMY_HP`), then the lower
  row, then the column nearer the middle, then the lower column; never a tier A. v3 rolled it.
- Pity and spare drops were already fixed. `sim/drops.ts` draws no rng at all now, and `sim/drops.test.ts` plays
  L1, L5, L9 and L15 on seeds 1, 2 and 3 and gets the same capsule log from each.
- Side effect: the bombs, dives and loops still draw from the world's rng, and their sequence moved, so every bot
  number moved a little. The tables below are measured after the change.

**The quiz card: decided differently from review-brief-v2 6.5.** 6.5 puts the 4-right bonus in the title ("Power-up:
Power Cannon +1 · all 4 right: choose Drill Shot or Rockets"). Measured in the card's font (Nunito) at its size, that
title is 639 px long on a 365 px line, and the card fits a 1280 × 720 screen only with a one-line title and one hint
line (579 of 580 px). So:

- the title names what 3 right gives (superseded by 4.12, the 2026-12-01 rule: 1 right) ("🧪 Power-up: Power Cannon +1";
  a star: "⭐ Star capsule: bonus points!");
- before the first answer the hint line keeps "Get the first one right!" (until 2026-12-01: 4.12 has the line now);
- from the second question, while every answer so far is right, the hint line names the cards: "All 4 right: Drill Shot
  or Rockets!" (one card: "All 4 right: Rockets too!"; superseded by 4.12, the 2026-12-01 rule, which has the lines
  now). The quiz card takes this as a `runHint` callback (`QuizBatchOverlay.tsx`).
- The pick screen shows up to 2 cards of 200 × 200 px, the "No thanks" button and the tap guard of v3.

**Measured, L1-L12** (bot, seeds 1-5, `INVADERS_BALANCE_REPORT=1`; clear s · lives lost in all runs together; a time
is the median of the cleared runs; "fail" = no run cleared, with the median share of HP left). Typical is
`balance.test.ts` `TYPICAL`, the v4 model's loadouts around the median (5 runs; 10 at L6, where they are two).

| L | T | Base cannon | Typical | Maxed | Parked base / parked maxed |
|---|---|---|---|---|---|
| 1 | 12 | 13.5 · 0 | 13.5 · 0 | 7.3 · 0 | - |
| 2 | 14 | 16.5 · 0 | 11.6 · 0 | 7.0 · 0 | - |
| 3 | 16 | 21.6 · 0 | 18.9 · 0 | 16.3 · 0 | lives out (3 hooks each) / clears, 12.1 |
| 4 | 18 | 17.1 · 0 | 26.1 · 0 | 16.3 · 0 | lives out (hooks) / clears, 12.2 |
| 5 | 20 | 36.1 · 0 | 25.9 · 0 | 24.9 · 0 | lives out (hooks) / clears, 19.8 |
| 6 | 22 | 36.2 · 0 | 26.8 · 0 | 24.7 · 0 | lives out (hooks) / clears, 17.8 |
| 7 | 24 | 38.2 · 0 | 27.9 · 0 | 25.0 · 0 | lives out / clears, 20.4 |
| 8 | 26 | 55.0 · 4 | 27.3 · 0 | 23.3 · 0 | lives out / clears, 19.8 · 3 |
| 9 | 28 | 54.1 · 3 | 36.0 · 0 | 23.8 · 0 | lives out / clears, 19.6 · 2 |
| 10 | 30 | 47.8 · 14, 1 of 5 cleared (27 % left) | 41.9 · 3 | 24.9 · 0 | lives out / 4 of 5 clear |
| 11 | 32 | 84.2 · 14, 1 of 5 cleared (37 % left) | 38.2 · 6 | 23.6 · 0 | lives out / 4 of 5 clear |
| 12 | 34 | fail, 61 % left | 41.9 · 2 | 25.2 · 0 | lives out / 2 of 5 clear |

- Typical against T: L1 +13 %, L2 -17 %, L3 +18 %, L4 +45 %, L5 +30 %, L6 +22 %, L7 +16 %, L8 +5 %, L9 +29 %,
  L10 +40 %, L11 +19 %, L12 +23 %.
- Maxed is faster than typical at every level L1-L12 (v3: slower at L3-L5).
- Lives by cause: the base cannon to the reach rule at L8-L9 and to bombs from L10; the typical and maxed loadouts to
  bombs only; the parked ship to hooks to L6, then hooks and bombs. No dodging bot lost a life to a hook. B6 and B9
  held in every run.

**L13-L20** come from `development-path.md` (each level played on its own, 3 lives, seeds 1-5). The "half" profile
(3 of 4 on every capsule) has almost exactly `FP_REF` (L15: 18.94 against 18.9), so it stands in for the typical
child. Half clears L13-L14 and L17-L20 on every seed in 40.1-44.1 s (T 36-40), but L15 on 2 of 5 seeds and L16 on 4 of
5, and every life lost there is lost to a bomb (L15 is the first four-wave rung). Max (4 of 4, the first card) clears
L13-L20 in 23.8-35.8 s, losing at most 1 life. The base cannon fails L12-L20 on every seed.

**The B cases (balance.test.ts), measured:**

| Case | Status | Measured |
|---|---|---|
| B1 base clears L1-L3 | holds | 13.5, 16.5 and 21.6 s on every seed, no life lost. |
| B2 base clearly slower from L8 | rewritten twice | L8 (rung 6): clears on every seed in 49-58 s, 1.89-2.24 × T and 1.80-2.13 × the typical-L8 loadout's median (27.3 s); the test asks ≥ 1.7 × T and ≥ 1.5 × that median when it clears. L10 (rung 8): ≥ 2 lives lost on every seed; 4 seeds fail with 17-65 % of the HP left, seed 2 clears after losing 2. |
| B3 typical-L8 clears L8 | holds | 26.8-28.8 s, no life lost (the bar: ≤ 1 life, ≤ 52 s). |
| B4 maxed clears L8 | holds | 21.7-23.6 s, no life lost. |
| B5 a parked ship runs out of lives | rewritten (v4 weapons) | Base: every life to a hook at L3. Cannon 6 alone, the typical loadout at the start of L5 (4/0/0/1/0/0) and at the start of L8: clear L3 losing 1-2 lives, the rest to hooks at L4 (cannon 6 with 13 % of the HP left); the test asserts all four. Maxed (report only): clears L3-L6 before a hook comes, then runs out at L8 (seed 2), L9 (5), L10 (1, 3) or L12 (4). |
| B6, B9 | hold | In every bot run, every tick. |
| B7 FP never drops on a +1 | holds | Exhaustive, 20,736 loadouts (`firepower.test.ts`). |
| B8 | report | The tables above. |
| B10 damage per hit never falls | holds | `sim/damagePerHit.test.ts`. |

**What did not hold** (each claim is now asserted only as measured; the decisions are the owner's):

1. **B2 as designed, "the base cannon fails L8".** It clears L8 on every seed, seed 1 without losing a life. The test
   asks what holds: ≥ 1.7 × T (44 s), against the typical loadout's 1.05 × T, and ≥ 1.5 × the typical-L8 loadout's
   median time on the same seeds (a retune that slows every loadout cannot pass behind T).
2. **B2 at L10, "a failed run leaves ≥ 20 % of the HP".** Taking the rng out of the drops moved the bombs' draws, and
   seed 4 now runs out of lives with 17 % left (47.5 s). The bar is now 15 %, and the test adds that every seed loses
   ≥ 2 lives (true on all 5: 3, 2, 3, 3, 3).
3. **B5 for maxed, "lives out at L3 or L4".** The v4 maxed loadout clears a wave before its hook comes until L6.
4. **C11, "typical within +10 % of T".** L4 +45 %, L10 +40 %, L5 +30 %, L9 +29 %; 10 of 12 levels are over +10 %.
5. **"Maxed always faster than T".** Not at L3 (16.3 s against 16) and L5-L7 (24.7-25.0 s against 20-24): a wave
   cannot end before its hook row comes round (4.10, item 3).
6. **New: the reference loadout at L15-L16.** Half clears L15 on 2 of 5 seeds and L16 on 4 of 5 (bombs). Either rung 15
   is too hard for its level, or the bot's dodging is weaker than a child's against L15's bombs; not analysed further.

The feel, the touchscreen and real Electron were not measured: that is the owner's next play test.

### 4.12 The owner's reward rule of 2026-12-01 (built; the ladder not refitted)

The owner (2026-12-01): "Ask all 4 questions anyway. No correct answers: no upgrade. At least 1 correct: the first
(base) upgrade, no selection. At least 3 correct: base upgrade + a second upgrade the child chooses." It replaces the
reward table of 4.11 (and section 7 and Q1 before it).

| Right answers of 4 | What the child gets |
|---|---|
| 0 | Nothing. |
| 1-2 | The base step: +1 on the Power Cannon; cannon maxed: +1 on the path head; everything maxed: the capsule was a star. No pick screen. |
| 3-4 | The base step, then 1 of 2 cards (the path's first two eligible steps, never the weapon that just got its +1), or "No thanks". 1 eligible step: 1 card; none: no pick screen. |
| Star capsule | 1-2 right: `STAR_POINTS_BASE` (500) × level; 3-4 right: `STAR_POINTS_BONUS` (1000) × level (renamed from `STAR_POINTS_3` and `STAR_POINTS_4`). 0 right: nothing. |

- All 4 questions are always asked (`upgradeVerdict` never ends a run early). Which answers were right does not
  matter, only how many. A miss on the last question keeps its answer up 3 s, any other 1.8 s. The path, the cards,
  the capsule's icon (the base step: the step 3 right gave before) and the continue quiz are unchanged. Nothing is
  random.
- The quiz card: "1 right: power-up! 3 right: one more!" under the title on the first question (a star: "1 right:
  points! 3 right: more points!"; "1 right: power-up!" alone when no card is left). From the second question the
  line says what the answers so far still can earn or have won, and is never blank while the quiz goes on
  (`upgradeRunHint`; review fix 2026-12-02, it was blank once 3 right was out of reach):

  | Answers so far | Line (a star) |
  |---|---|
  | 3 right still in reach (`bonusInReach`) | "3 right: Drill Shot or Rockets too!", one card "3 right: Laser Beam too!" ("3 right: more points!") |
  | out of reach, at least 1 right (`baseWon`) | "Power-up won!" ("Points won!") |
  | out of reach, none right yet | "1 right: power-up!" ("1 right: points!") |
  | no card left to offer | "1 right: power-up!" until 1 is right, then "Power-up won!" |

  Measured in the same pane as 4.11 (its reference line re-measures 315.8 px): 311.2 px and 303.4 px for the
  first-question lines, 318.6 px for the longest card line ("3 right: Laser Beam or Split Shot too!"), on the 365 px
  line. "Power-up won! 3 right: Drill Shot or Rockets too!" is 418.5 px, two lines, so the cards and "won" are never
  shown together: the cards come first, as what is still to play for. The pick screen's heading is "Great job!".
- Tests: the 16-pattern table, the no-two-steps sweep over every pattern and all 20,736 loadouts, and the rockets
  regression with Rockets 1 as the base step (`upgradeRules.test.ts`, `useInvadersGame.upgrade.test.tsx`), and whole
  capsule quizzes played through the real overlay, the wiring of `upgradeVerdict` and the finish included
  (`InvadersGameOverlay.quiz.test.tsx`).

**The ladder was fitted to the old rule, and is not refitted now.** `FP_REF` is the v4 model's typical child
(`review-model-v4.mjs`, `childRun`: `if (!a[0]) continue` ends the quiz at a wrong first answer, and `right < 3`
earns nothing). With the same assumed answer rates, each caught capsule now gives (before the tracks are maxed;
"No thanks" not counted):

| Learner (4.2, 4.7) | Steps a capsule, old rule (base + pick) | New rule (base + pick) | × |
|---|---|---|---|
| Typical: first answer 80 %, others 75 % | 1.01 (0.68 + 0.34) | 1.76 (1.00 + 0.76) | 1.73 |
| Weak: 60 %, 55 % | 0.44 (0.34 + 0.10) | 1.37 (0.96 + 0.41) | 3.09 |
| Strong: 95 %, 90 % | 1.62 (0.92 + 0.69) | 1.96 (1.00 + 0.96) | 1.21 |

These are the model's assumptions worked out exactly, not measurements.

- With one carrier a level and the spare (a capsule caught in 97.75 % of levels at the model's 85 % catch rate), the
  typical child now gains about 1.72 steps a level instead of about 0.99. It moves from the "half" profile of
  [`development-path.md`](development-path.md) (1 step a level, which had almost exactly `FP_REF`) to near "max"
  (2 a level). Its FP runs above `FP_REF`, so `planRung` gives it harder rungs (at most `MAX_SURCHARGE`, 4, up). The
  max rows show what that looks like: the model's times are under the target at every level, the bot's at most 21 %
  over it (L4) and under it from L10.
- The weak learner now out-earns the old typical child (1.37 against 1.01 steps a capsule), so the discount
  (`WEAK_RATIO`) will rarely engage. That is the rule's intent (partial knowledge is rewarded); the weak and strong
  cases of `levelPlan.test.ts` are fixed-FP regression pins and do not show it.
- Quiz time: every capsule now asks 4 questions (the typical child averaged 3.4 before: 80 % × 4 + 20 % × 1), about
  18 % more quiz time a capsule.
- **The balance tests still pass, honestly, but their "typical" is the old rule's.** `balance.test.ts` plays fixed
  loadouts (`TYPICAL`, and `TYPICAL_L8` = Cannon 6, Rockets 2, Lightning 1); none is derived from the reward rule, so
  what they assert about those loadouts still holds. What they no longer describe is the typical child under the new
  rule, who owns about 12 steps at the start of L8 against `TYPICAL_L8`'s 8. `levelPlan.test.ts`'s "FP_REF plays
  rung L" holds by construction.
- **After the owner's play test**: if the game feels too easy from about L3 (as the max profile suggests), the refit
  is to change those two lines of `childRun` to the new rule (and `row.questions` to 4 a quiz), rerun the model for a
  new `FP_REF`, refit the ladder as in 4.5 and 4.11, and recalibrate the `TYPICAL` loadouts of `balance.test.ts`. If
  it feels right, record that and keep the ladder.

---

## 5. Flight paths from L3 (new in v3)

### 5.1 What the child sees

L1 and L2 are as today: the germs sit in their grid and sway.

From L3 each wave **flies in**:
- Two rows at a time loop around the field, one the mirror image of the other, and then settle into the grid. L3 has
  a circle; one new shape arrives at each level up to L8, and from L9 every shape appears.
- The **bottom row comes down the side wall nearer the ship**, sweeps along the ship's row, and curls back up into
  its place. This is the **hook**.
- While the wave sits in its grid, a row now and then **dives**: it flies off the top and comes down the wall into
  another hook.

The rule a 7-year-old can learn: **when the arrows flash, go to the other side.**

### 5.2 The path library (`pathLibrary.ts`)

Data, built once at import. Each shape is built from line, arc, ellipse and cubic Bezier pieces, densely sampled (at
least 400 points a piece), then **resampled by arc length every `PATH_STEP` = 2 px**. The tables are left-handed; a
mirrored row reads `x` as `600 − x`.

```ts
export interface PathTable {
    readonly id: PathId;
    /** Closed loops lap from loopStart; open paths (loops, hook) end and the invader settles. */
    readonly closed: boolean;
    readonly xs: Float32Array;
    readonly ys: Float32Array;
    /** First sample of the lap (after the entry curve); 0 for an open path. */
    readonly loopStart: number;
    /** Last sample index. */
    readonly end: number;
    /** First and last sample with y >= BAND_TOP; -1 when the path never enters the band (every loop). */
    readonly bandIn: number;
    readonly bandOut: number;
}
```

**Geometry.** These are exactly the model's shapes, so the measured `h` applies.
- **Entry curve** (closed loops): a cubic Bezier from `(−50, 60)`, off the left edge, heading `(1, 0.25)`, to the
  loop's start, arriving along the loop's tangent. Control points lie 160 px along each end's direction.
- `circle`: centre (300, 240), radius 110, from the top (300, 130), clockwise on screen.
- `ellipse`: centre (300, 220), radii 200 × 90, from the top (300, 130).
- `snake`: a lane from (170, 150) to (430, 150) whose y wobbles by `30 × sin(2π × |x − 170| / 130)`, a half circle of
  radius 70 down the right (centre 430, 220), the lane back at y 290, and a half circle up the left (centre 170, 220).
- `figure8`: `x = 300 + 200 sin t`, `y = 230 + 80 sin 2t`, t from 0 to 2π, from (300, 230).
- `wide`: centre (300, 200), radii 340 × 70, from (300, 130). It leaves the field on both sides and comes back.
- `loops` (open): `x = −40 + 140w − 45 sin 2πw`, `y = 200 − 45 cos 2πw`, w from 0 to 4.9. These are five loop-de-loops
  from off the left edge to off the right edge, after which the train flies back into its slots.
- `hook` (open), five pieces:
  1. down the wall at x 50, from y −60 to 640;
  2. a quarter circle of radius 60 to (110, 700);
  3. along the ship's row (y 700 = `SHIP_Y`) to (270, 700);
  4. a U-turn of radius 60 up through (330, 640) to (270, 580);
  5. a quarter circle of radius 100 to (170, 480).

**Derived constants.** Computed at import from the tables, so they cannot drift:
- `BAND_TOP` = `SHIP_Y − SHIP_HIT_HALF_H − max(ENEMY_HALF)` = 648.
- `HOOK_REACH` = the hook's largest x = 330.
- `FREE_LANE_FROM` = `HOOK_REACH + max(ENEMY_HALF) + SHIP_HIT_HALF_W + 15` = 390.

| Path | Samples | Entry px | Lap px | Max y on the field | Max x | Off the field (share of the lap) | Band in / out px |
|---|---|---|---|---|---|---|---|
| circle | 525 | 358 | 690 | 350 | 410 | 0.00 | - |
| ellipse | 652 | 358 | 944 | 310 | 500 | 0.00 | - |
| snake | 714 | 256 | 1170 | 320 | 500 | 0.00 | - |
| figure8 | 748 | 392 | 1102 | 310 | 500 | 0.00 | - |
| wide | 895 | 358 | 1430 | 270 | 640 | 0.15 | - |
| loops | 743 | 0 | 1484 | 245 | 676 | 0.16 | - |
| hook | 650 | 0 | 1298 | 700 | 330 | 0.05 | 710 / 1040 |

No loop comes below y 350, so nothing but the hook ever enters the ship's band (648-752).

### 5.3 Flight per level (`levels.ts` → `LevelSpec.flight`)

| L | Loops rolled from | Laps | Loop px/f | Hook px/f | Hook notice s | Band busy s | Child margin f | Dive every s | Entry s |
|---|---|---|---|---|---|---|---|---|---|
| 1-2 | static (`flight: null`) | | | | | | | | |
| 3 | circle | 1 | 2.6 | 3.0 | 3.9 | 3.3 | 114 | 11.0 | 10.7 |
| 4 | circle, ellipse | 1 | 2.7 | 3.1 | 3.8 | 3.2 | 106 | 10.6 | 11.1 |
| 5 | ellipse, snake | 1 | 2.8 | 3.2 | 3.7 | 3.1 | 99 | 10.2 | 11.9 |
| 6 | snake, figure8 | 1 | 2.9 | 3.3 | 3.6 | 3.0 | 92 | 9.8 | 12.2 |
| 7 | figure8, wide | 1 | 3.0 | 3.4 | 3.5 | 2.9 | 86 | 9.4 | 12.8 |
| 8 | wide, loops | 1 | 3.1 | 3.5 | 3.4 | 2.8 | 80 | 9.0 | 12.5 |
| 9 | all six | 1 | 3.2 | 3.6 | 3.3 | 2.7 | 74 | 8.6 | 11.1 |
| 10 | all six | 2 | 3.3 | 3.7 | 3.2 | 2.6 | 69 | 8.2 | 15.3 |
| 11 | all six | 2 | 3.4 | 3.8 | 3.1 | 2.6 | 64 | 7.8 | 14.9 |
| 12 | all six | 2 | 3.5 | 3.9 | 3.0 | 2.5 | 59 | 7.4 | 14.5 |
| 13 | all six | 2 | 3.6 | 4.0 | 3.0 | 2.4 | 55 | 7.0 | 14.2 |
| 14 | all six | 2 | 3.7 | 4.1 | 2.9 | 2.4 | 50 | 6.6 | 13.9 |
| 15 | all six | 2 | 3.8 | 4.2 | 2.8 | 2.3 | 46 | 6.2 | 13.6 |
| 16 | all six | 2 | 3.9 | 4.3 | 2.8 | 2.3 | 42 | 5.8 | 13.3 |
| 17 | all six | 2 | 4.0 | 4.4 | 2.7 | 2.2 | 38 | 5.4 | 13.0 |
| 18-20 | all six | 2 | 4.0 | 4.5 | 2.6 | 2.2 | 35 | 5.0 | 13.0 |

Column meanings:
- **Hook notice** = 710 px of hook path / hook speed. It runs from the hook's start (its lead germ at the top of the
  wall, off the field) to that germ entering the band. A dive adds its 50-frame leave on top.
- **Band busy** = how long the train of 5 occupies the band: (1040 − 710 + 4 × 64) px / hook speed.
- **Child margin** = notice − 123 frames. The 123 frames are a child's budget: 45 to react, 58 to cross from the wall
  to the free lane at full speed (346 px at 6 px/f), and 20 to spare.
- **Entry** = seconds from the spawn until the last row has settled (model mean).

Rules:
- Above L20, everything plays like L20.
- Speeds: loop speed = `min(4, 2.6 + 0.1 × (L − 3))` and hook speed = `min(4.5, 3 + 0.1 × (L − 3))`.
- Dive frames = `max(300, 660 − 24 × (L − 3))`.

### 5.4 How a row flies (`sim/paths.ts`)

**Spawn** (`launchEntry(world, rng, flight)`). `spawnWave` calls it for a flying level, after it has placed the wave
in its slots:
1. Roll the wave's loop from `flight.loops` with the world's rng (`randInt`). Set `world.waveLoop` and
   `world.waveAge = 0`.
2. `side = ship.x <= WORLD_W / 2 ? 1 : −1`. This is the wall nearer the ship.
3. Set up each live invader of the wave:

   | Row | flight | path | pathSign | pathPos | pathSpeed | loopsLeft |
   |---|---|---|---|---|---|---|
   | the **bottom row** | `'path'` | `'hook'` | `side` | `−col × TRAIN_GAP` | `flight.hookSpeed` | — |
   | every other row (pair `g = floor(row / 2)`) | `'path'` | the loop | +1 for an even row, −1 for an odd one | `−(PAIR_LEAD + PAIR_STAGGER × g) × pathSpeed − col × TRAIN_GAP` | `flight.pathSpeed` | `flight.laps` |

   Every invader also gets `targetable = false` and its x, y at sample 0. Sample 0 is off the field: a loop's entry
   starts at x −50 (650 mirrored), and the hook's at y −60.
4. `world.hook = { active: true, side, row: bottom }` (fields written into the preallocated object).
5. `world.hush = true`, `world.entering = true`, `world.diveTimer = 0`.

A negative `pathPos` means "queued": the invader waits at sample 0, off the field and untargetable, until its turn.
That is how the 64 px train spacing and the pair delays work, with no timers. The spacing in time is 64 / speed: 25
frames at 2.6 px/f, 16 frames at 4.0.

**Each tick** (`movePaths(world)`, right after `moveFormation`), for each active enemy:

| Flight | What happens |
|---|---|
| `'path'` | `pathPos += pathSpeed`. **Past the end:** a closed loop with `loopsLeft > 1` decrements it and steps back one lap (`pathPos −= (end − loopStart) × PATH_STEP`). Otherwise the invader is put at the last sample and starts to **settle**: `flight = 'settle'`, `flightT = 0`, `fromX/fromY` = where it is. **While still on the path:** x and y are the lerp between samples `floor(pathPos / 2)` and the next, with x mirrored when `pathSign < 0`. A `pathPos <= 0` reads sample 0. |
| `'settle'` | `flightT += 1`, `s = smoothstep(min(1, flightT / SETTLE_FRAMES))`. The position is `from + (slot − from) × s`, where slot = `homeX(col) + offsetX`, `homeY(row) + offsetY` **this tick**, so it eases into a swaying, descending slot. At `SETTLE_FRAMES` it switches to `'hold'`. |
| `'leave'` (a dive) | `flightT += 1`. It eases from its slot to the top of its hook's wall, (50, −60) or (550, −60), in `LEAVE_FRAMES`. Then `flight = 'path'`, `path = 'hook'`, `pathPos = −col × TRAIN_GAP`, `pathSpeed = hookSpeed`. |
| `'hold'` | `placeFormation` put it in its slot (holding invaders only). |

Then, for every active enemy:
- `targetable = (0 <= x <= WORLD_W) && (0 <= y < SHIP_Y + SHIP_NOSE_DY)`.
- `world.bandBusy` = any `'path'` invader with `y >= BAND_TOP`.

At the end of the tick:
- `world.hook.active` stays true while any live invader of the hook row is `'leave'`, or `'path'` on the hook with
  `pathPos < bandOut × PATH_STEP`. When it turns false, `world.hush = false`.
- `world.entering` turns false the first tick every live invader of the wave holds.
- `waveAge += 1`.

**No invader leaves for good.** Every flight ends in its slot. The wave must be killed to clear it, and a germ that
exited for good would make that impossible.

**Dives** (`updateDives(world, rng, spec)`, `sim/dives.ts`, right after `movePaths`):
1. Nothing at L1-L2 (`spec.flight === null`), or while `world.hook.active`.
2. **A dive is due** (`world.hush` set by step 4): wait until no bomb is active. Then pick a random row that has a
   live invader. Use a row bitmask and `randInt`; there is no array.
3. Start the dive:
   - `side` comes from `ship.x`, as at the spawn.
   - Every live invader of that row: `flight = 'leave'`, `flightT = 0`, `from` = its slot, `pathSign = side`.
   - `world.hook = { active: true, side, row }`.
4. Otherwise, while every live invader holds: `diveTimer += 1`. At `spec.flight.diveFrames`: `diveTimer = 0` and
   `world.hush = true`.

So there are always at least `diveFrames` of calm hold between two hooks of a wave, and never two hooks at once.

### 5.5 The hook and the safe-lane guarantee

| # | Guarantee | How it holds | Checked by |
|---|---|---|---|
| G1 | One hook at a time | A hook starts only from `launchEntry` (a new wave, so no hook alive) or `updateDives` (only when `!hook.active` and every invader holds). | `dives.test.ts`, B9 |
| G2 | A free lane always exists | The hook sweeps from its wall to x 330, plus a germ's 30 px half: 360. A ship centre at x 390-556 (a left hook; 44-210 for a right one) is never touched: 166 px, 5.5 times the ship's 30 px hit box. | `pathLibrary.test.ts`: every band sample against every lane x, largest tier box |
| G3 | The side never changes mid-hook | Locked in `world.hook.side` when the hook starts, from the ship's x at that moment. | `dives.test.ts` |
| G4 | Notice ≥ 2.6 s | 710 px of path / ≤ 4.5 px/f = ≥ 158 frames from the start to the band, 3.9 s at L3. A dive adds its 50-frame leave on top. Child margin ≥ 35 frames at every level (table 5.3). | `levels.test.ts`: notice ≥ 123 frames at L3-L20 |
| G5 | A final warning 1 s before the band | The red and green strips (5.6) from `HOOK_WARN_FRAMES` (60) before the lead germ reaches `bandIn`. | `drawPaths` test |
| G6 | Slower than the ship | Loops ≤ 4.0 and the hook ≤ 4.5 px/f; the ship moves 6 px/f, so the ship always outruns the sweep along its row. | `config.test.ts` |
| G7 | No bombs during a hook | `hush` is on from the spawn (entry) or the due moment (dive) until the hook leaves the band. Nobody throws and bomb timers wait. A dive starts only when no bomb is alive, and so does a new wave (`advanceWaves` holds `waveDelay` at 1 while any bomb is active). Arithmetic alone does not cover the previous wave's bombs: a bomb thrown at y 60 at L5's 2.2 px/f needs 336 frames to leave the field, more than the 90-frame gap plus L5's 222-frame notice. | B9, `bombs.test.ts`, `waves.test.ts` |
| G8 | At most one life per hook | `tickTimers` does not count invulnerability down while `world.bandBusy`, so the rest of the train cannot take a second life. The ship respawns at x 300 inside a left hook's sweep, safe until the band is clear. | `step.test.ts` |
| G9 | Only the hook enters the band | Every loop's max y is ≤ 350 (asserted ≤ 480); settles and leaves run between slots and the top edge. | `pathLibrary.test.ts` |

**Contact.** `resolveShipHazards` checks, in this order:
1. bombs (as today);
2. **every `'path'` invader** whose box overlaps the hull (`|dx| < SHIP_HIT_HALF_W + ENEMY_HALF[tier]` and
   `|dy| < SHIP_HIT_HALF_H + ENEMY_HALF[tier]`): one life, through the same `loseLife(world, false)`;
3. the reach rule.

A touching germ is not hurt and flies on. Still at most one life per step.

### 5.6 Telegraphing (`render/drawPaths.ts`, a per-frame file)

| Cue | When | What |
|---|---|---|
| Loop preview | `waveAge < PREVIEW_FRAMES` (the first second of a wave) | A pre-rendered dot at every 16th sample (32 px apart) of `PATHS[waveLoop]`, both the table and its mirror, at half alpha. |
| Hook preview | `hook.active` and the lead hook germ is not yet in the band | Dots every 16th sample of the hook, on `hook.side`, in the warning colour. |
| Wall chevrons | the same window | 2 chevron sprites at the top of the hook's wall, shown 10 of every 20 frames. |
| Danger strip | from 60 frames before the lead germ reaches `bandIn` until `bandBusy` ends | A red `fillRect` over the band (y 648-752), from the wall to x 360 (mirrored for a right hook), at `globalAlpha` 0.25. |
| Safe lane | the same window | A green `fillRect` over the free lane at `globalAlpha` 0.2, and an arrow sprite above the ship pointing at it, so the cue does not rest on colour alone. |

Details:
- **The lead germ** is the live hook-row invader with the largest `pathPos`. The frames to the band are
  `(bandIn × PATH_STEP − pathPos) / pathSpeed`, read per frame over at most 25 enemies.
- The dot, chevron and arrow sprites are baked at atlas build.
- The colours live in `render/palette.ts` (canvas palette; no new hex in DOM code).
- **No `setLineDash`**: its array argument is an allocation and a per-frame path, which the render boundary bans.
- **Germ sprites are not rotated along the path.** The germs are round; the existing bob is enough.

### 5.7 Interactions with the rest of the game

| Topic | Rule |
|---|---|
| Hits per enemy | Unchanged. Flight moves a germ; it never touches `hp`, `maxHp`, `shield` or `bubble` (B6). |
| Targetable | One predicate (D31) for bullets, pierce, beams, lightning (strike and jumps), missiles (aim and blast) and throwing. Off the field or below the nose: nothing can hit it, so a sweeping hook is dodge-only. |
| Bullets and pierce | `resolveShotHits` skips untargetable enemies. Pierce works the same on a train (`lastHit` stops a double hit). A bullet fired along a train's line passes through the germs one after another. |
| Beams | A beam's strip stays at the x it was fired at. A train crossing it takes damage per frame only while it is inside, which is why the laser's `h` is lowest. |
| Lightning | The first strike only within ±100 px of the ship and targetable; jumps of 130 px. Train members are 64 px of path apart, so jumps along a train come easily. |
| Missiles (Aim ±150) | Aim picks targetable germs inside ±150 px at launch. A target that stops being targetable (flies off the field or below the nose) is dropped: the missile takes the nearest targetable germ inside the window, or flies straight. Without Aim, missiles fly straight as before. |
| Carriers and drops | A carrier may be in any row, the hook row included, and flies like the others. It drops where it dies. Only targetable germs die, so that point is on the field and above the nose. Clamp x to `PICKUP_HALF .. WORLD_W − PICKUP_HALF`. |
| Pity | `carrierWait` counts only while the carrier is targetable. |
| Bombs | A bomber row throws while it is targetable and not on the hook: holding, or flying a loop (Q15). Nobody throws during a hush; timers wait. Freeze still stops a thrower for 4 s. |
| Sway | Unchanged table (0.40 at L3 to 1.70 at L20). It moves the holding slots only; a settling germ eases into its moving slot. |
| Descent | From L6, 16 + 4 px a level, capped at 20. It steps on a sway turn only while `!world.entering`, moves only the slots, and **carries across waves**. Another round rebuilds the level and resets it. |
| Reach rule | `lowestEnemyY` counts only `'hold'` invaders. The retreat (2 pitches, never above home) is unchanged. A diving row returns to its lowered slot. |
| Lives | A hook contact costs a life like a bomb (`life-lost`, cleared at once by the hook, ship reset to x 300 with 2 s of invulnerability, frozen while the band is busy). |
| Score | A kill scores the same flying or holding. |

### 5.8 Can the bot tests pass? (the speeds that make them hold)

**B1, the base cannon clears L1-L3 with no life lost.**
- At L3 only hooks can hurt: there are no bombs before L5, no descent before L6, and loops never come below y 350.
- The bot runs to the lane centre at once when a hook starts: at most 429 px, 72 frames. The notice at L3 is 237
  frames.
- So the bot is safe at any hook speed up to 710 / 72 = **9.8 px/f**. A child's 123-frame budget allows up to
  **5.8 px/f**.
- The chosen 3.0 px/f at L3, rising to 4.5, keeps the child's margin at least 35 frames.
- Loop speed (2.6 at L3) never threatens the ship; it only sets the hit rate.
- The model's base cannon clears L3 (rung 2) in 34.1 s, with the hiding time included in its `h`.

**B5, a parked ship (x 300, no input) reaches lives-out by L4, with the base loadout and with the maxed one.**
- Every hook touches a ship at x 300: the run along y 700 ends at x 270, 30 px away, inside the 45 px contact
  distance.
- No weapon can reach a hook germ from x 300 before it is in the band. The model checks bolts and beams fanned ±10°,
  lightning's ±100, Aim's ±150 and the rockets' fan: 23.4 px of clearance remains. In the band, below the nose, it
  cannot be hit at all.
- Invulnerability is frozen while the band is busy, so each hook takes exactly one life.
- **Parked base cannon:** it reaches only column 2, so it never clears L3's first wave. Its hooks keep coming: the
  entry hook, then a dive after every 11 s of hold. Lives-out in L3 after about 50 s.
- **Parked maxed loadout:** it plays rung 8 at L3 (rung 7 before the WP5 refit; 3 waves either way). Each wave's entry hook takes a life, so the third wave
  takes the third, still in L3. If it stalls on a wave, the dives take the lives instead.

**B3 and B4** clear L8: the bot dodges every hook (notice 203 frames at 3.5 px/f, against its 72). Bombs fall only
outside hushes, at today's L8 rates.

### 5.9 Performance (fields, pools, cost)

**New fields:**
- `Enemy`: `flight`, `path`, `pathPos`, `pathSpeed`, `pathSign`, `loopsLeft`, `flightT`, `fromX`, `fromY`,
  `targetable`.
- `World`: `entering`, `waveAge`, `waveLoop`, `hook` (`active`, `side`, `row`), `diveTimer`, `hush`, `bandBusy`.

**No new pool, no new signal.** A flying wave uses the same 25 enemy slots. A hook contact reuses `LIFE_LOST_SIGNALS`.

**Per tick:**
- `movePaths`: ≤ 25 table reads and lerps, plus the band and hook flags.
- `updateDives`: ≤ 25 hold checks, ≤ 5 row bits and ≤ 64 bomb checks while a dive waits.
- Contact: ≤ 25 boxes.
- Nothing allocates. `PATHS` is a frozen record of typed arrays; reading `PATHS[id].xs[i]` is not a call.

**Per frame (drawPaths):**
- Loop preview ≤ 2 × 56 dots (the `wide` table).
- Hook preview 41 dots.
- 2 chevrons, 1 arrow and 2 strip fills.

That is at most 156 extra `drawImage`, and only while a cue shows: the first second of a wave, and a hook's run to
the band. Typical frames add nothing.

**Memory:** about 39 KB of path tables.

**Guards:**
- `sim-boundary.test.ts` scans `sim/paths.ts` and `sim/dives.ts` as per-tick files. `pathLibrary.ts` is purity-scanned
  through `ALLOWED_OUTSIDE`, and a new case asserts it exports no function.
- `render-boundary.test.ts` lists `drawPaths.ts` in `PER_FRAME_FILES`, and the new bake functions in
  `PRE_RENDER['atlas.ts']`.

### 5.10 Risks (honest)

1. **A 7-9 year old on a touchscreen.**
   - To dodge, a child must hold the far half of the screen for about 1 s, within 2.6-3.9 s of the chevrons.
   - L3 leaves 114 frames (1.9 s) of slack in the budget, and L18+ leaves 35 frames (0.6 s).
   - How a child really reacts is unknown until the play test.
   - Lever, with no ladder change: `HOOK_SPEED_MAX` 4.5 → 4.0, which leaves a 54-frame margin. Rerun Appendix A,
     because the hook speed slightly changes `h`.
2. **Moving germs are harder to hit.** The bot's L3 rates are bullets 0.57 and laser 0.36; a child is likely worse.
   The first flying level is the weakest point: typical 17.6 s against 16, weak learner 26.6 s. If the play test
   shows frustration at L3: slow the L3 circle (`PATH_SPEED_START` 2.6 → 2.2) and rerun.
3. **Spectacle against action.** Each wave spends 11-15 s flying in; at L3 that is most of the level. Q13.
4. **A child who never moves loses all 3 lives in L3** (B5 proves it). That is the requirement, but it will feel
   harsh. The continue quiz lets them on. Q14 offers a softer first contact.
5. **Bombs from looping rows** (Q15) add pressure during entries, outside hushes. Without them, a typical child
   almost never meets a bomb (C12).
6. **Visual clutter.** Mirrored pairs cross each other on the circle and the ellipse, so sprites overlap for a few
   frames. Add 25 germs, up to 40 bombs, preview dots and strips. Judge by eye in the harness at touchscreen sizes.
7. **The model's bot is not a child** (4.8). Every path number is a bot's measurement on the model's geometry. WP5
   measures the real sim with the test bot. Only play-test logs can measure a child.
8. **Performance on the kid's touch PC is unknown.** The cues add at most 156 `drawImage` in a few frames. Check the
   frame time in the harness (WP5).

---

## 6. Drop rules

1. **Hard enemies of a wave:** enemies whose tier is one of the **two toughest tiers present in that wave** (by
   `ENEMY_HP`), never tier A. Examples:
   - rungs 1-2: B
   - rung 3: C and B
   - rung 6: E and C
   - rung 12, wave 1: G and C
   - rung 18: G and E
   - rungs 23-26: G and D
2. **Carriers per level:** `CARRIERS_EARLY` (1) at L1-L4, `CARRIERS_LATE` (2) from L5, by level. Carrier *i*
   (0-based) sits in wave `floor(i × waves / carriers)`:

   | Waves | Carrier waves |
   |---|---|
   | 1 | 0 |
   | 2 or 3 | 0, 1 |
   | 4 or 5 | 0, 2 |
   | 6 | 0, 3 |

   So at most one carrier is ever alive.
3. **Choosing the carrier:** when its wave spawns, the world's rng picks uniformly among that wave's hard enemies and
   sets `carrier = true`. This happens even when every weapon is maxed: its capsule will then be a star.
4. **The drop:** when a carrier dies, damageEnemy queues its position (`dropQueue`). `spawnDrops(world, rng)` runs
   right after the collision phase in the same tick. It rolls the capsule and spawns it at that x (clamped to
   `PICKUP_HALF` .. `WORLD_W − PICKUP_HALF`) and y. Only targetable germs die, so the point is on the field and above
   the nose. The capsule falls at `PICKUP_SPEED`.
5. **The roll:** weight 3 for a weapon not owned, 1 for one owned below its max, 0 at max. **All 0 → a star
   capsule** (Q8).
6. **Pity:** `carrierWait` counts the frames a carrier is alive **and targetable** (paused while the world is
   paused). At `PITY_FRAMES` (20 s) the carrier loses its mark (`carrier = false`) and `dropArmed = true`. The next
   kill of a hard enemy in the current wave, by any weapon, drops the capsule. The old carrier is still hard, so the
   wave cannot be cleared without a drop.
7. **Miss:** a capsule past the bottom (`y > WORLD_H + PICKUP_HALF`) is gone, for no points. If `caught === 0` and
   `spareDrops > 0`: `spareDrops -= 1` and `dropArmed = true`, so the next hard kill drops a replacement with a new
   roll. A capsule carried from the level before (item 10, `Pickup.carried`) arms no spare when it is missed: the
   spare replaces what this level offered (review of 0982653).
8. **Both in one kill:** a carrier killed while `dropArmed` drops one capsule, and `dropArmed` stays set for the next
   hard kill. Two qualifying kills in the same tick use the two queue slots. A third is dropped; it cannot happen
   under these rules.
9. **Catch:** unchanged: catch box 46 × 42, `PICKUP_POINTS`, `caught += 1`, signal `pickup` with the capsule's kind
   (the world pauses for the quiz).
10. **Level change:** a capsule still falling when the last wave is cleared carries into the next level (today's
    `WorldCarry.pickups`). The carrier, pity, spare and caught state never carries: a new world resets them. "Another
    round" rebuilds the level, so it resets them too.
11. **Bounds:** capsules per level ≤ carriers + 1, and ≥ 1 is offered (a star when everything is maxed).

**Expected capsules for the typical child.** These are worked by hand from the model's assumptions, not a script
output.
- At L1, 0.98 capsules are caught (0.85 + 0.15 × 0.85 with the replacement).
- An upgrade needs the first answer right and at least 2 of the other 3: 0.8 × 0.84 = 0.675.
- The L1 capsule is a new weapon 15 times in 16.
- So about **66 %** of children leave L1 with at least one upgrade, and about 62 % with a second weapon. In v2 it was
  77 % and 74 %, when 1-2 right still gave a new weapon.
- From L5: about 1.8 capsules caught and 1.2 upgrades a level.

---

## 7. Reward rule: `upgradeRules.ts` changes and the outcome table

> **Superseded by 4.12 (the owner's rule of 2026-12-01).** All 4 questions are always asked; 0 right earns nothing,
> 1-2 right the base step, 3-4 right the base step and the pick (the path's cards, 4.11). The thresholds, the table
> rows and the result lines below are v3's (v4 kept the thresholds), kept as their record: build and test against 4.12.

Changes (the test still pins the imports to `./types` only):
- Remove `suggestWeapon`, `BONUS`, `PARTIAL_TIER` and the `choose` and `base` outcomes. Remove the `rng` parameter of
  `scoreUpgradeQuiz`, which no longer needs one.
- `levelOf` clamps to `0 .. WEAPON_TRACK[id].length` (the cannon at least 1). `normalised` covers all 6 ids.
- `scoreUpgradeQuiz(results, weapon, owned): UpgradeOutcome`
  - `results[0] !== true` → `none`.
  - Fewer than 3 right → `none` (Q1).
  - 4 right → `after = applyUpgrade(owned, weapon, { kind: 'plus1' })`, then
    `choices = WEAPON_IDS.filter(id => levelOf(after, id) < WEAPON_TRACK[id].length)`.
    - If `choices.length > 0` → `{ kind: 'plus1-pick', choices }`.
    - Otherwise `{ kind: 'plus1' }`.
  - 3 right → `plus1`.
- **New** `scoreStarQuiz(results, level): UpgradeOutcome`.
  - First wrong, or fewer than 3 right → `none`.
  - 3 right → `{ kind: 'star', points: STAR_POINTS_3 × min(level, LEVEL_CAP) }`.
  - 4 right → the same with `STAR_POINTS_4`.
- `applyUpgrade(owned, weapon, outcome)`. **Changed:** `plus1` on a weapon not owned gives level **1**. The old rule,
  `max(1, level) + 1`, started a new weapon at 2; the owner's rule is "a new weapon type introduced at level 1".
  - `none` and `star` → a repaired copy.
  - `plus1` and `plus1-pick` → `level === 0 ? 1 : min(max, level + 1)`.
- **New** `applyPick(owned, pick: WeaponId | null, choices: readonly WeaponId[]): WeaponLevels`. `null`, or a pick
  not in `choices`, → a repaired copy. Otherwise that weapon +1 (0 → 1).
- The session adds a star's `points` to `world.score` before play resumes.
- `continueVerdict` and `upgradeVerdict` do not change.

| # | First-try answers | Capsule before | Outcome | After the quiz | Next |
|---|---|---|---|---|---|
| 1 | first wrong (the quiz stops) | any | `none` | unchanged | play |
| 2 | first right, 1-2 right in all | any weapon or star | `none` | unchanged | play |
| 3 | first right, 3 right in all | weapon not owned | `plus1` | weapon = 1 | play |
| 4 | first right, 3 right in all | weapon owned at n < max | `plus1` | weapon = n + 1 | play |
| 5 | first right, 3 right in all | weapon at max (cannot happen: weight 0) | `plus1` | unchanged | play |
| 6 | 4 right | weapon not owned | `plus1-pick` | weapon = 1 | pick screen: `choices` = every weapon still below its max, the capsule's own included |
| 7 | 4 right | weapon owned at n < max | `plus1-pick` | weapon = n + 1 | pick screen |
| 8 | 4 right, and after the +1 nothing can grow | owned at max − 1, everything else maxed | `plus1` | weapon = max | play (no pick screen) |
| 9 | pick screen: a tile | — | — | that weapon +1 (not owned → 1) | play |
| 10 | pick screen: "No thanks" | — | — | unchanged | play |
| 11 | first right, 3 right in all | star | `star`, 500 × level | score + points | play |
| 12 | 4 right | star | `star`, 1000 × level | score + points | play (no pick screen) |

The quiz is cut short only by a first-answer miss (`upgradeVerdict`), and an unanswered question counts as not
right. Both are unchanged.

**Why bonus score, not an extra life (Q8).**
1. It needs no new state: the score already exists and has no cap.
2. It cannot weaken the continue quiz. Lives are the learning gate there ("answer 3 of 4 to play on"), and free lives
   would let a child skip it.
3. It cannot move the balance: lives drive B1-B5 and the `life-lost` signals preallocated up to `MAX_LIVES`.
4. There is no "up to `START_LIVES + 2`" cap logic to build and test.
5. The score reaches only the HUD, the game-over screen and the log line `Quick Game ended — Score: N`
   (`useQuickGameSession.ts`). It never reaches the token economy.

The downside: a child may value a life more than points. The star is rare (1-8 % of typical children at L18-L20), so
the stakes are small.

`weaponInfo.ts`: `upgradeResultLine` follows the table.

| Rows | Line |
|---|---|
| 1 | "Oh no, the capsule fizzled! Catch the next one!" |
| 2 | "So close! 3 right powers up your ship." |
| 3 and 6 (new weapon) | "{Name} joins your ship!" |
| 4 | "{Name} +1: {step text}!" |
| 6 and 7 | "All 4 right! {Name} +1, and pick one more!" |
| 11 and 12 | "Star power! +{points} points!" |

---

## 8. UI changes

**Pick screen** (`UpgradePickScreen.tsx`, replaces `UpgradeChoiceScreen.tsx`)
- Opens on `plus1-pick`, after the +1 has been applied, so the tiles show the new levels.
- Title: "All 4 right!" (superseded by 4.12, the 2026-12-01 rule: "Great job!", since 3 right opens it too). Subtitle:
  "{Name} +1. Pick one more:".
- Tiles in a grid of 3 × 2, in `WEAPON_IDS` order, so a child learns where each weapon sits. Only `choices` are shown.
  Each tile is at least 120 × 120 CSS px, because the child plays on a Windows touch display. A tile holds:
  - the capsule badge (`hudArt.ts`);
  - the weapon name;
  - the **next step's tile text** from table 3 ("Aim", "Beam ×2", "Jump +1", "Bigger bolt");
  - the weapon's pip row with the next pip highlighted.
  A weapon not owned shows a "NEW" ribbon and the text "New! Level 1".
- A secondary "No thanks" button sits under the grid.
- `useTapGuard` (500 ms) as on the other screens. No timer, no auto-pick. Arrow keys move the focus and Enter picks
  (for an adult with a keyboard).
- Styling: Mission Control tokens (`mc.css`); no raw hex in DOM styles.

**HUD strip** (`InvadersHud.tsx`)
- Owned weapons only, in `WEAPON_IDS` order: badge plus one pip per track level, so 3, 5, 7 or 10 pips. A main step is
  a round dot and a sub step a small diamond; reached = filled, not reached = outlined.
- `PIPS` (built from `MAX_WEAPON_LEVEL`) becomes per weapon from `WEAPON_TRACK`.
- 10 pips at 7 px with a 3 px gap = 100 px. If 6 weapons do not fit in one row, wrap to two.

**Capsule art** (`spritesItems.ts`, `spriteIds.ts`, `hudArt.ts`)
- One capsule per weapon in the existing pearl-badge style. `pickup-split` (one bolt forking into three) replaces
  `pickup-spread`, and `pickup-pierce` (a bolt through a ring) is new. The HUD badges reuse them.
- **`pickup-star`** (new): a gold capsule with a star, for the star capsule. The upgrade quiz screen shows it with the
  line "Star capsule: answer for bonus points!".

**Canvas** (`render/`)
- **Carrier:** a gold ring sprite (`carrier-ring`) drawn over the carrier with the same bob. It vanishes when the mark
  moves on (pity).
- **Bubbles:** `bubble-1` (a thin light ring) and `bubble-2` (a thick double ring), drawn over the enemy while
  `shield > 0`. A small pop when a bubble bursts.
- **Iced:** a baked iced variant of each tier (pre-render, like the flash), drawn while `frozen > 0`.
- **New germs:** E (spiked phage) and G (giant colony) art, with flash and iced variants. Health bars, the existing
  3-segment bar, for C, E and G.
- **Bullets:** drawn at scale `clamp(0.8 + 0.2 × damage, 0.8, 1.6)`. Split pellets are now as big as the bolt. The
  fan angles (±10° at most) use the nearest of the 7 pre-turned bolts.
- **Laser:** each beam is a stroke from the nose (`x`, nose y) to (`x + noseY × slope`, 0), in the 3 passes of today
  (glow, body, core). `lineWidth = width × pass share`.
- **Flight cues:** section 5.6 (`render/drawPaths.ts`).
- **Colours:** new colours go only in `render/palette.ts` and the sprite files. If a new sprite file holds hex
  values, add it to the canvas exemption list in `src/__tests__/style-token-ratchet.test.ts` with the renderer that
  paints it.

---

## 9. Implementation plan

**Run order:**
1. **WP1** first, alone.
2. **WP2, WP3, WP4 and the WP3b build** in parallel, in separate worktrees. They touch different files (see "Owns").
3. **The WP3b wiring**, rebased onto WP3 and WP4.
4. **WP5** last.

Every package ends green on all four Definition of Done items (unit tests, no regressions, `npm run lint`,
`npm run tsc`). This is an unreleased feature branch, so a package may leave a feature inert until a later package
lands, but never broken.

Suggested models, per the owner's rules:
- Implementation: Opus xhigh. WP3b is shared sim code with a fairness risk, so it is Opus xhigh too.
- WP5's test-only parts: Sonnet xhigh.

Where packages touch the same file (the second to merge rebases onto the first):

| File | Who touches what |
|---|---|
| `sim/collisions.ts` | WP2 the shot and beam functions; WP3 the capsule and hazard functions; WP3b the flying contact inside `resolveShipHazards` |
| `invadersSession.ts` | WP1 the world calls; WP4 the screen union |
| `sim/step.ts`, `sim/waves.ts`, `render/renderer.ts` | WP3b's wiring step edits them after WP3 and WP4 have merged |

**Known risk: `balance.test.ts` between WP1 and WP5.**
- The stop-gaps change the game: fixed HP, and until WP3 only wave 0 of a rung spawns. Once WP3b wires paths in, L3
  flies before the WP5 bot knows hooks.
- So today's balance cases may change result before WP5. If one goes red, the package that turned it red changes it
  to `it.todo('… restored by WP5')` and says so in its report.
- WP5 replaces every such case with B1-B9. No other test may be parked this way.
- **Closed by WP5 (2026-11-28):** the one parked case (base fails L8) is back in the form that holds (4.9, B2); no
  `it.todo` is left in `balance.test.ts`.

**File sizes** (all under 300 lines, estimates):

| File | Lines |
|---|---|
| `types.ts` | ~280 (fallback in 2.1) |
| `config.ts` | ~280 |
| `pathLibrary.ts` | ~190 |
| `sim/paths.ts` | ~170 |
| `sim/dives.ts` | ~110 |
| `render/drawPaths.ts` | ~120 |
| `levels.ts` | ~170 |
| `balanceBotTestKit.ts` | ~150 |
| each new test | < 300 |

### WP1: contract, tables and pure rules (first)

- **Owns:**
  - `types.ts` (everything in 2.1 except `UpgradeOutcome`, flight fields included), `config.ts`, new `ladder.ts`.
  - `levels.ts`, with `FlightSpec` built for levels 3-20.
  - New `weaponTree.ts`, new `firepower.ts`, new `levelPlan.ts` (with the discount).
  - `invadersSession.ts`: `BASE_WEAPONS`, and `planRung` at the 3 `createWorld` calls.
  - `sim/world.ts`: the new signature and fields. Spawn wave 0 of the rung with `ENEMY_HP`, shield 0 until WP3,
    `flight 'hold'`, `targetable true`, `hook` inactive, `hush`, `entering` and `bandBusy` false.
  - `sim/preallocated.ts`: `PICKUP_SIGNALS` for the 7 capsule kinds, `STAGE_MAIN`, `STAGE_SUB`.
- **Stop-gaps, compile only, each removed by the named package:**
  - `sim/weapons.ts`: the cannon fires from `SPLIT_INTERVAL[0]` and `BULLET_POWER`, and the spread branch is deleted.
    Missile, electric and laser keep today's mechanics on the old arrays, indexed by `STAGE_MAIN` clamped to 1..5.
    Split and pierce do nothing yet. Removed by WP2.
  - Render records: `PICKUP_SPRITE.split` = the old spread art, `.pierce` = the cannon art, `.star` = the cannon art,
    `ENEMY_SPRITE.E` = C art, `.G` = B art. Removed by WP4.
  - `upgradeRules.ts`: `levelOf` caps at the track length and `normalised` covers 6 ids. The `choose` outcome stays
    until WP4. `WEAPON_INFO` gets 6 entries. `Pips` reads the track length.
  - `pickups.ts`: the timer stays until WP3 replaces it with `drops.ts`. Keep `pickupCountdown` until then; WP3
    deletes it from `World`. Timer capsules roll weapons only.
- **Tests:**
  - Happy:
    - `weaponTree.test.ts`: max levels 5/5/3/7/10/10, and `stageOf` for every level equals table 2.5.
    - `firepower.test.ts`:
      - base 3.33 ± 0.01;
      - maxed 119.94 ± 0.3 (rounded tables);
      - the worked example 24.28 ± 0.05;
      - the named loadouts of 4.9 ± 0.3 (23.03, 24.31, 54.50).
    - `levelPlan.test.ts`:
      - `planRung(L, FP_REF[L]) === L` for every L;
      - maxed: r5 at L1, r9 at L8 (r10 before the WP5 refit), r20 at L18-L20;
      - base: r1 at L1, r2 at L2-L4, r4 at L5, r6 at L8;
      - the weak learner's rungs of table 4.7.
    - `levels.test.ts`:
      - the ladder parses into 26 rungs, every rung's HP, waves and rows equal table 4.5, and every row is 5 enemies;
      - `flight` is null at L1-L2 and equals table 5.3 at L3-L20 (loops, laps, speeds, dive frames);
      - the hook notice (`710 / hookSpeed`) is ≥ 123 frames at every level.
  - Negative:
    - `stageOf` with a level of -1, NaN or max + 3 is clamped.
    - `firepower` with nonsense levels is clamped.
    - `planRung`:
      - with fp NaN, 0 or negative returns the level; with level 0 it returns 1; with level 25 it plans as level 20;
      - never more than 2 rungs down, never below rung 1, never more than 6 up;
      - at ratio 0.6 exactly it returns the level;
      - it never falls as fp grows: for every level, over an fp grid from 0.1 to 200.
    - A bad ladder token throws at import.
  - Lifecycle: `nextLevelWorld` and `anotherRoundWorld` replan from the loadout they have at that moment, so a loadout
    that grew mid-level gets a higher rung next level.
  - Structural:
    - B7, exhaustive FP monotonicity over 116,160 loadouts (in `firepower.test.ts`).
    - `STAGE_MAIN` and `STAGE_SUB` equal `stageOf` for every id and level.
    - No file of the game folder contains `hpScale` or `HP_GROWTH`.
    - Tiers in a rung appear only from their first rung (4.5).
- **Existing tests:** a test that pins removed behaviour is rewritten to the new rule by the package that removes the
  behaviour. Never delete one without a replacement. The ones known today:
  - `hpScale` in `levels.test.ts`;
  - the spread shot in `weapons.test.ts`;
  - `MAX_WEAPON_LEVEL` in `weaponInfo.test.ts` and `upgradeRules.test.ts`;
  - `BASE_WEAPONS` in `invadersSession.test.ts`.
- **Guards:**
  - `sim-boundary.test.ts`:
    - `PER_TICK_HELPERS` += `{ file: 'levels.ts', name: 'rungSpec', start: /\bexport function rungSpec\s*\(/ }`;
    - `ALLOWED_OUTSIDE` += `ladder.ts`;
    - the "config.ts declares no function" test also covers `ladder.ts`.
  - `config.test.ts`: the hard caps of 2.6 item 3, every `ladder.ts` token parses, and both path speed maxima are
    below `SHIP_SPEED`.

### WP2: sim weapons (after WP1; parallel with WP3, WP4 and the WP3b build)

- **Owns:** `sim/weapons.ts`, `sim/missiles.ts`, `sim/electric.ts`, `sim/pools.ts` (`spawnShot`, `spawnBeam`),
  `sim/collisions.ts` (only `resolveShotHits`, `resolveBeamHits` and `blast`), `sim/preallocated.ts` (`AIM_SCRATCH`).
  In `config.ts`: delete the old `MISSILE`, `ELECTRIC` and `LASER` arrays.
- **Behaviour:**
  - **Cannon:** fires every `SPLIT_INTERVAL[n−1]` frames with `n = 1 + split` parts. Part *i* flies at
    `(i − (n−1)/2) × 4°`, with damage `BULLET_POWER[c−1]` (full power), `pierce` = the pierce level (0-3) and
    `lastHit = −1`.
  - **resolveShotHits:** a bullet skips its `lastHit` and **any enemy that is not targetable**. On a hit: damage; then
    if `pierce > 0`, the bullet sets `pierce −= 1` and `lastHit = j` and flies on, else it dies. At most one hit per
    bullet per tick.
  - **Missiles:** `m = STAGE_MAIN`, damage `MISSILE_DAMAGE[m−1]`, today's fan. Without Aim: `target = −1` and the
    missile flies straight; the steering skips it.
  - **Aim** (sub ≥ 1): at launch, the targetable enemies with `|x − ship.x| ≤ 150` are sorted by distance to the nose
    (`AIM_SCRATCH`), and rocket *k* takes target *k* mod count. When a target dies **or stops being targetable**, the
    missile takes the nearest targetable enemy with `|x − s.x| ≤ 150`. If there is none, it flies straight.
  - **Freeze** (sub ≥ 2): a direct hit or blast on an enemy whose row throws (`bomberRows[row] !== null`) sets
    `frozen = MISSILE_FREEZE_FRAMES`.
  - **Lightning:** strength `ELECTRIC_STRENGTH[main−1]`, chain = 1 + sub. The first target is the nearest targetable
    enemy to the nose with `|x − ship.x| ≤ 100`. Each hop reaches ≤ 130 px and only targetable enemies.
  - **Laser:** `b = 1 + sub` beams.
    - Slope `tan((i − (b−1)/2) × 4°)`.
    - Width `LASER_WIDTH[main−1] × LASER_SHARE[b−1]`.
    - Damage per frame `LASER_PULSE[main−1] × LASER_SHARE[b−1] / LASER_TTL`.
    - An enemy is hit when it is targetable and `|x − (beam.x + (noseY − y) × slope)| < LASER_HIT_HALF + ENEMY_HALF[tier]`.
  - `targetable` is always true until WP3b. Writing every check now keeps WP3b out of these files.
- **Tests (`weapons.test.ts`, new `missiles.test.ts` and `electric.test.ts`):**
  - Happy:
    - part count, angles, full-power damage and volley interval for split 0-5;
    - pierce *k* passes *k* enemies in a column and then stops;
    - Aim gives distinct targets;
    - the jump count equals the sub level;
    - beam count and slopes;
    - laser damage over one pulse equals the pulse × share.
  - Negative:
    - A piercing bullet never hits the same enemy twice while inside its box.
    - No weapon ever damages, aims at or chains to an enemy with `targetable = false`.
    - Without Aim a missile never turns.
    - With Aim it never takes a target outside ±150 px.
    - Lightning never strikes an enemy beyond ±100 px.
    - Freeze never freezes a non-throwing row.
    - Level 0 never fires.
    - Levels above max are clamped.
  - Lifecycle:
    - A level-up mid-level takes effect on the next multiple of the interval (today's rule).
    - A missile whose target died, or became untargetable, mid-flight retargets or flies straight.
    - A pause (the quiz) does not advance cooldowns.
  - Structural: `sim-boundary.test.ts` green (no allocation, `AIM_SCRATCH` only in `preallocated.ts`);
    `step-order.test.ts` green.
- **Guards:** none new (`sim-boundary.test.ts` already scans these files).

### WP3: enemies, waves, drops and levels (after WP1; parallel with WP2, WP4 and the WP3b build)

- **Owns:**
  - `sim/world.ts` (wave 0 with bubbles, the carrier for wave 0), new `sim/waves.ts`, `sim/formation.ts`.
  - New `sim/drops.ts`: delete `sim/pickups.ts` and its test, and `pickupCountdown`.
  - `sim/combat.ts` (`damageEnemy`, `lowestEnemyY`), `sim/bombs.ts`.
  - `sim/collisions.ts` (only `catchPickup` and `resolveShipHazards`), `sim/step.ts`.
  - `levels.ts`: `bomberRows`, `aimedDrops`, the descent cap.
- **Behaviour:**
  - **Waves:** `advanceWaves(world, rng)`. When no enemy is active and waves remain: `waveDelay = WAVE_ENTRY_FRAMES`.
    It counts down, but stays at 1 while any bomb is active (G7). Then `spawnWave` fills the pool from `rungSpec(rung).waves[wave]`. The top y is 170 for 4 rows and 100 for 5, plus
    the formation's current offset (the descent carries, D22). It picks a carrier when the wave is a carrier wave
    (6.2). The `level-clear` signal fires only after the last wave.
  - **damageEnemy:** drains the shield first and the leftover goes into hp. A burst bubble pops. A kill of a carrier,
    or of a hard enemy while `dropArmed`, queues a drop (6.4, 6.6, 6.8).
  - **drops.ts:** `tickCarrier` (pity, counting only while the carrier is targetable), `spawnDrops(world, rng)` (the
    roll: a weapon, or `'star'` when every weight is 0), `moveCapsules` (the miss and the spare).
  - **Bombs:**
    - Throwers by row (`bomberRows[e.row]`). A thrower must be targetable and not on the hook
      (`!(flight === 'path' && path === 'hook')`).
    - While `world.hush`, nobody throws and no bomb timer counts down.
    - A frozen enemy counts `frozen` down and does not count down its bomb timer.
    - Aimed drops: `vx = clamp((ship.x − e.x) × vy / (SHIP_Y − e.y), ±BOMB_AIM_MAX_VX)`. `moveBombs` adds `vx`.
  - **Formation:** `placeFormation` places only `'hold'` invaders. `moveFormation` steps down on a sway turn only
    while `!world.entering`. `lowestEnemyY` counts only `'hold'` invaders.
  - Every flight field already exists (WP1) with its static default, so these checks are inert until WP3b.
  - **Step order** (WP3b inserts its two calls, marked ⁺):
    1. `tickTimers`, `moveShip`, `updateBeams`, `advanceWaves`
    2. `moveFormation`, `movePaths`⁺, `updateDives`⁺
    3. `fireWeapons`, `steerMissiles`, `moveShots`, `dropBombs`, `moveBombs`
    4. `tickCarrier`, `moveCapsules`
    5. `resolveShotHits`, `resolveBeamHits`, `spawnDrops`, `catchPickup`
    6. the level-clear check (last wave only), `resolveShipHazards`
- **Tests (new `waves.test.ts`, `drops.test.ts` and `bombs.test.ts`; update `world.test.ts`, `formation.test.ts` and
  `step-order.test.ts`):**
  - Happy:
    - waves spawn in order with the ladder's tiers and bubbles, at the carried offset;
    - carriers land in the waves of 6.2 and only on hard tiers;
    - a carrier's death drops a capsule at its x;
    - the weights, and a star when everything is maxed;
    - bubbles absorb first;
    - aimed drops from L10.
  - Negative:
    - Never an A carrier.
    - No spare once one capsule was caught.
    - Never more than carriers + 1 capsules a level.
    - Before L10 no bomb has `vx ≠ 0`.
    - Non-throwing rows never bomb.
    - No bomb is thrown during a hush, by an untargetable enemy, or from the hook.
    - `level-clear` never fires while waves remain.
    - A new wave never spawns while a bomb is active.
    - The reach rule ignores non-hold enemies.
    - No descent step while `entering`.
  - Lifecycle:
    - The pity timer pauses while the world is paused, and while the carrier is untargetable.
    - Pity hands the capsule to the next hard kill.
    - A missed capsule is replaced once.
    - A falling capsule carries into the next level, and the carrier state resets.
    - "Another round" resets carriers, the spare and the descent.
    - The continue flow keeps the world (today's lives-out signal).
  - Structural: `sim-boundary.test.ts` scans `waves.ts` and `drops.ts`. B6 (hits invariance) runs as a unit test over
    `createWorld` and `advanceWaves`, for every level and every rung it plans.
- **Test harness:** `__tests__/gameHarness.ts` `clearFormation` must now clear the last wave too, or the flow tests
  in `useInvadersGame.flow.test.tsx` never reach `level-clear`. `capsuleOnShip` keeps working on the pickups pool
  (with `capsule`).
- **Guards:** the `sim-boundary.test.ts` file list. The test asserts it reads `pickups.ts`; replace that with
  `drops.ts` and `waves.ts`.

### WP3b: flight paths (build after WP1, in parallel with WP2-WP4; wiring after WP3 and WP4)

- **Owns:**
  - new `pathLibrary.ts` (the data tables, 5.2)
  - new `sim/paths.ts` (`launchEntry`, `movePaths`, 5.4)
  - new `sim/dives.ts` (`updateDives`, 5.4)
  - new `render/drawPaths.ts` (5.6)
  - in `render/`: `spritesFx.ts` (dot, chevron and arrow sprites), `atlas.ts` (their bake) and `palette.ts` (cue
    colours)
  - their tests
- **Build step (parallel).**
  - All new files and their tests run against hand-built `World` objects from `createWorld` (WP1) with fields set by
    the test.
  - No existing file changes, except `sim-boundary.test.ts` and `render-boundary.test.ts`, which gain the guards below.
- **Wiring step (after WP3 and WP4 merge, rebased onto them), five one-place edits:**
  1. `sim/waves.ts` `spawnWave`: calls `launchEntry` when `spec.flight !== null`.
  2. `sim/step.ts`: `movePaths` and `updateDives` in the order of WP3, and in `tickTimers` invulnerability does not
     count down while `world.bandBusy`.
  3. `sim/collisions.ts` `resolveShipHazards`: the flying contact (5.5).
  4. `render/renderer.ts`: calls `drawPaths` before the enemies.
  5. `balance.test.ts`: park any case that turns red, per the known-risk rule.
- **Tests:**
  - `pathLibrary.test.ts` (happy and structural):
    - sample counts equal table 5.2 (± 1), and consecutive samples are 2 px apart (± 0.01);
    - every loop's max y ≤ 480 and its `bandIn === −1`; only the hook enters the band;
    - hook `bandIn` 710 px, `bandOut` 1040 px, `HOOK_REACH` 330, `FREE_LANE_FROM` 390;
    - every loop's first sample is off the field (x < 0), and so is the hook's (y < 0);
    - a closed loop's last sample lies within 2 px of its lap start;
    - G2: no ship centre in the free lane overlaps any band sample of the hook, for the largest tier box;
    - a ship at x 300 overlaps some band sample (the B5 premise);
    - `pathLibrary.ts` exports no function.
  - `paths.test.ts`:
    - Happy:
      - a train keeps its 64 px path gaps;
      - a row with `pathSign −1` is the mirror (x → 600 − x) of the same row with `+1` at the same `pathPos`;
      - `loopsLeft` laps then settles;
      - a settle lands exactly on the slot (with sway) in `SETTLE_FRAMES`;
      - a leave ends on the hook;
      - the pair delays follow `PAIR_LEAD + PAIR_STAGGER × g`.
    - Negative:
      - `targetable` is false while off the field or at y ≥ 660;
      - `bandBusy` comes only from a hook;
      - descent never moves a flying enemy;
      - no invader ever ends a flight anywhere but its slot.
    - Lifecycle:
      - a paused world does not advance any path;
      - a killed train member leaves a gap and the others fly on;
      - a level change resets the hook, hush, dive timer and preview.
  - `dives.test.ts`:
    - G1 one hook at a time;
    - a due dive waits while any bomb is active, and nobody throws while hush;
    - `diveTimer` counts only while every live invader holds;
    - G3 the side follows `ship.x` at the start and never changes;
    - a row with no live invader is never chosen;
    - L1-L2 never dive;
    - the hook ends and hush lifts when the row's last germ passes `bandOut` or dies.
  - `step.test.ts` additions:
    - a hook contact costs one life;
    - invulnerability does not count down while the band is busy (G8);
    - a touching germ keeps its HP.
  - Render: a `drawPaths` test with the mock canvas checks:
    - dot counts per cue;
    - the strips start 60 frames before the band (G5);
    - nothing is drawn at L1-L2 or once a hook has passed.
- **Guards:**
  - `sim-boundary.test.ts`:
    - `ALLOWED_OUTSIDE` += `pathLibrary.ts`;
    - a new case: "pathLibrary.ts exports no function", so per-tick code can only read tables;
    - the file list += `paths.ts` and `dives.ts`.
  - `render-boundary.test.ts`: `PER_FRAME_FILES` += `drawPaths.ts`, and `PRE_RENDER['atlas.ts']` += the dot, chevron
    and arrow bake functions.

### WP4: reward flow, UI and render (after WP1; parallel with WP2, WP3 and the WP3b build)

- **Owns:**
  - `types.ts` (`UpgradeOutcome` only), `upgradeRules.ts` (including `scoreStarQuiz`), `weaponInfo.ts`.
  - `invadersSession.ts` (the screen union, `capsule` on the quiz screen).
  - `useInvadersGame.ts` (`finishUpgradeQuiz` with the star branch; `pickExtra(id | null)` replaces `pickChoice`).
  - `InvadersGameOverlay.tsx`, new `UpgradePickScreen.tsx` (delete `UpgradeChoiceScreen.tsx`), `InvadersHud.tsx`,
    `hudArt.ts`.
  - `render/`: `spriteIds.ts`, `spritesEnemies.ts` (E, G), `spritesItems.ts` (split, pierce and star capsules, ring,
    bubbles), `atlas.ts` (iced bake), `palette.ts`, `drawEntities.ts`, new `drawEnemies.ts`, `renderer.ts`.
- **Tests:**
  - Happy:
    - `upgradeRules.test.ts`: rows 1-12 of section 7 exactly.
    - `useInvadersGame.flow.test.tsx`:
      - 4/4 → pick screen with the exact `choices` → tile → +1;
      - "No thanks";
      - 3/4 → no pick screen;
      - 2/4 → none;
      - first wrong → none;
      - a star capsule with 4/4 adds 1000 × level to the score, with no pick screen.
    - `InvadersScreens.test.tsx`: tiles = `choices`, the NEW ribbon, tile sizes ≥ 120 px.
    - `InvadersHud`: 5/3/7/10 pips per weapon, with diamonds at the sub positions of table 2.5.
  - Negative:
    - A pick outside `choices` is ignored.
    - A tap inside the tap guard is ignored.
    - Maxed weapons are never a tile.
    - Unanswered and over-length results.
    - Levels are repaired.
    - Row 8 (nothing can grow) shows no pick screen.
    - A star never changes `weapons`.
  - Lifecycle: closing the overlay on the pick screen keeps the +1 already applied; reopening shows no stale screen.
  - Structural:
    - `render-boundary.test.ts` green with `PER_FRAME_FILES` += `drawEnemies.ts` and `PRE_RENDER['atlas.ts']` += the
      iced bake function.
    - An atlas test: flash and iced frames for all 6 tiers, and capsules for all 7 kinds.
    - `bulletScale` clamps.
    - The beam end-point maths.
- **Guards:**
  - `render-boundary.test.ts` lists.
  - `style-token-ratchet.test.ts` canvas exemption list, if a new sprite file holds hex.
  - The `upgradeRules.test.ts` import pin stays `./types`.

### WP5: balance, integration and docs (last)

- **Owns:** `balance.test.ts`, and the bot moved into a new `balanceBotTestKit.ts` (add it to `TEST_SUPPORT` in
  `src/__tests__/test-kit-boundary.test.ts`). The calibration in 4.9 may change `ladder.ts` and this document.
  Docs:
  - `design.md`: mark the superseded rows and link here;
  - `brief.md` status;
  - `docs/requirements.md` changelog entries for 2026-11-27 and 2026-11-28;
  - `docs/mission-control.md` (the game section);
  - `ai-index.md`, if the file map changed.
- **Tests:**
  - B1-B9 of 4.9, with the four bot rules of 4.9.
  - Then a play test in the scratch harness at touchscreen sizes (the owner judges by eye). It checks:
    - the L3 circle and hook feel;
    - the chevrons and strips can be read;
    - mirrored trains crossing;
    - frame time with the cues on.
- **Guards:** none in CLAUDE.md, so `rule-registry.test.ts` does not change. If the owner wants "hits per tier never
  change" or "a hook always leaves a free lane" as CLAUDE.md rules, add them with B6 and G2 as their guards and a
  registry entry each.

---

## 10. Owner questions

### 10.1 Answered (2026-11-28; built as written)

| # | Question | Answer (built) |
|---|---|---|
| Q1 | What do **1-2 right** (first right) earn? | **Nothing** (`none`). C4 resolved. *Superseded by 4.12, the 2026-12-01 rule: the base step.* |
| Q2 | The split rule | **+0.25x per part**: 1.5x at 2 parts up to 2.5x at 6 (D13). |
| Q3 | Split pellets below power 1 | **Every pellet at the cannon's full power**, the volley slower (`SPLIT_INTERVAL`, same FP). |
| Q4 | Pierce levels | **3.** 39 upgrades in all. |
| Q5 | "Current weapon" | As recommended: the capsule's weapon. |
| Q6 | "No thanks" on the pick screen | As recommended: shown. |
| Q7 | A discount for a weak loadout | **A mild one:** up to 2 rungs down when FP < 0.6 × `FP_REF` (rule 4.4). |
| Q8 | Everything maxed | **A gold star capsule** with the same quiz. Reward: **bonus score** (500 / 1000 × level), not a life: the cleaner one (section 7). |
| Q9 | Carriers per level | As recommended: 1 at L1-L4, 2 from L5, + 1 replacement. |
| Q10 | Pity time | As recommended: 20 s. Tune it in the play test. |
| Q11 | Phone control (from `design.md`) | Unchanged, out of scope. |

### 10.2 New, open (each default is what gets built)

| # | Question | Default (built) | Recommendation |
|---|---|---|---|
| Q12 | Do **dives** start at L3 together with the entry hooks, or only from L4? | From L3, every 11 s of hold. | Keep L3. A typical child clears each L3 wave during its entry and rarely sees a dive; dives press the slower child and the parked bot (B5). Moving them to L4 needs a model rerun (L3's hold `h` changes). |
| Q13 | How long should a wave's **entrance** be? Each wave spends 11-15 s flying in. | As modelled: pairs 1 s apart (`PAIR_STAGGER` 60), 1 lap to L9, 2 from L10. | Keep it and judge it in the play test. The alternative, 1 lap at every level, is about 4 s shorter from L10 and needs a model rerun. |
| Q14 | What does a **hook contact** cost? | A life, like a bomb. | Keep a life. It is what makes moving necessary (B5), and the notice (≥ 2.6 s, 3.9 s at L3) plus the 1 s warning make it fair. Softer alternative for the youngest: at L3-L4 a contact only knocks the ship to the free lane and costs nothing. |
| Q15 | Do **looping rows throw bombs** during their entrance? | Yes: a bomber row throws while targetable and not on the hook, outside a hush. | Keep yes. Without it a typical child almost never meets a bomb (C12), and requirement 6 ("invaders that throw bombs") would hold only for the slow child. |

---

## Appendix A: the balance model (throwaway, not repo code)

Run it from any folder with Node 22: `node balance-v3.mjs`. It is deterministic (seeded mulberry32) and takes about
3-6 s. Every table above is its output, printed in full in Appendix B. What it does:
- the static Monte Carlo hit tables and the FP formula (4.1), including `SPLIT_INTERVAL`;
- the path tables (5.2), built exactly as `pathLibrary.ts` must build them;
- the frame-stepped wave flights and the moving hit rate `h` (4.3);
- 1,500 seeded typical, weak and strong children (4.2, 4.7);
- the ladder fit (4.5), `planRung` with the surcharge and the discount (4.4), and the clear times (4.6).

WP5 (2026-11-28) added one thing: `H_SCALE`, the calibration of 4.10, right after the flight measurement. It
lowers `h` at L7, L8, L12 and L17-L20 to what the balance bot measured in the real game. With it the model prints
Appendix B and the ladder in `ladder.ts`; with `H_SCALE = {}` it prints the uncalibrated v3 output.

```js
// Microbe Patrol weapons v2 + flight paths — throwaway balance model (NOT repo code).
//   node balance-v3.mjs
// v3 (2026-11-28) builds in the owner's answers: 1-2 right earns nothing; split = +0.25x per part up to
// 2.5x, every pellet at the cannon's full power and the volley slower; pierce has 3 levels; a mild
// discount for a weak loadout; a star capsule once everything is maxed. And from L3 the rows fly
// predefined paths (entry loops, a hook along the ship's row), so the hit rate on moving rows is
// measured here on moving geometry and folded into the ladder.
// Geometry is the real game's: 600x800 field, 5 columns at pitch 85 from x 130, rows from y 170
// (4 rows) or y 100 (5 rows), sway +-60, ship at y 700, nose at y 660, ship speed 6 px/f.

// ---------------- rng ----------------
function mulberry32(seed) {
    let a = seed >>> 0;
    return function next() {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

// ---------------- geometry ----------------
const COLS = 5, PITCH = 85, LEFT_X = 130, NOSE_Y = 660, FIELD_W = 600;
const SHIP_MIN = 44, SHIP_MAX = 556, SWAY = 60, SHIP_SPEED = 6;
const HALF = 23;                 // average enemy half box (A21 B26 C24 D24 E26 G30)
const SHOT_HH = 12;
const MISSILE_HALF = 8;
const DEG = Math.PI / 180;

/**
 * One "typical formation" state: a 5-column formation after K bottom-first kills
 * (K uniform over the wave's life), random sway, the ship lined up (+-10 px) under
 * a random front-line invader (the lowest live one of its column).
 */
function sampleState(rng, rows) {
    const top = rows === 5 ? 100 : 170;
    const alive = new Array(COLS).fill(rows);
    const total = COLS * rows;
    const kills = Math.floor(rng() * total);
    for (let k = 0; k < kills; k++) {
        const nonEmpty = [];
        for (let c = 0; c < COLS; c++) if (alive[c] > 0) nonEmpty.push(c);
        alive[nonEmpty[Math.floor(rng() * nonEmpty.length)]] -= 1;
    }
    const sway = (rng() * 2 - 1) * SWAY;
    const enemies = [];
    for (let c = 0; c < COLS; c++) for (let r = 0; r < alive[c]; r++) enemies.push({ x: LEFT_X + c * PITCH + sway, y: top + r * PITCH, c, r });
    const front = [];
    for (let c = 0; c < COLS; c++) if (alive[c] > 0) front.push(enemies.find(e => e.c === c && e.r === alive[c] - 1));
    const target = front[Math.floor(rng() * front.length)];
    const shipX = Math.min(SHIP_MAX, Math.max(SHIP_MIN, target.x + (rng() * 2 - 1) * 10));
    return { enemies, shipX };
}
const SAMPLES = 5000;
const STATES = [mulberry32(11), mulberry32(12)].flatMap((rng, i) =>
    Array.from({ length: SAMPLES }, () => sampleState(rng, i === 0 ? 4 : 5))); // 50/50 blend of 4- and 5-row waves

/** Enemies a straight shot at angle theta (from vertical) crosses, nearest first. */
function rayHits(s, theta, hw, hh) {
    const t = Math.tan(theta);
    const out = [];
    for (const e of s.enemies) {
        const x = s.shipX + (NOSE_Y - e.y) * t;
        if (x < 0 || x > FIELD_W) continue;
        if (Math.abs(x - e.x) < HALF + hw + (HALF + hh) * Math.abs(t)) out.push(e);
    }
    return out.sort((a, b) => b.y - a.y);
}

// ---------------- weapon tables ----------------
const FPS = 60;
const W = {
    // 'bigger bullet': drawn scale only; the hit box stays SHOT_HALF_W 5 at every level.
    bullet: { interval: 18, power: [1, 1.5, 2, 3, 4], halfW: 5, fanDeg: 4 },
    missile: { interval: 90, perMissile: [2, 1.9, 1.8, 1.7, 1.6], blast: 90, splash: 0.5, window: 150, spreadVx: 2, speed: 7 },
    electric: { interval: 60, strength: [1, 1.5, 2, 2.5, 3], reachX: 100, chainRange: 130 },
    laser: { interval: 60, ttl: 18, width: [8, 11, 14, 17, 20], pulse: [1, 1.4, 1.8, 2.2, 2.6], fanDeg: 4, hitHalf: 10 },
};
/** Q2 (answered): n split parts are worth 1.5x at 2 parts, +0.25x for each part after, so 2.5x at 6. */
const SPLIT_TARGET = n => (n <= 1 ? 1 : 1.5 + 0.25 * (n - 2));
/** The laser split: each extra beam adds a quarter of one beam's firepower. */
const LASER_TARGET = n => (n <= 1 ? 1 : 1 + 0.25 * (n - 1));
const PIERCE_MAX = 3; // Q4 (answered)

const TRACKS = {
    cannon: ['M', 'M', 'M', 'M', 'M'],                           // level 1 owned from the start
    split: ['M', 'M', 'M', 'M', 'M'],                            // 2..6 parts
    pierce: ['M', 'M', 'M'],                                     // passes through 1..3
    missile: ['M', 'M', 'S', 'M', 'S', 'M', 'M'],                // S1 aim, S2 freeze
    electric: ['M', 'S', 'M', 'S', 'M', 'S', 'M', 'S', 'M', 'S'], // S = +1 jump
    laser: ['M', 'M', 'S', 'M', 'S', 'M', 'S', 'M', 'S', 'S'],    // S = +1 beam
};
const IDS = Object.keys(TRACKS);
const MAXL = Object.fromEntries(IDS.map(id => [id, TRACKS[id].length]));
function stage(id, level) {
    let main = 0, sub = 0;
    for (let i = 0; i < level; i++) (TRACKS[id][i] === 'M' ? main++ : sub++);
    return { main, sub };
}

// ---------------- hits per firing (Monte Carlo over STATES, static formation) ----------------
const memo = new Map();
const cached = (key, f) => (memo.has(key) ? memo.get(key) : (memo.set(key, f()), memo.get(key)));
const avg = f => STATES.reduce((a, s) => a + f(s), 0) / STATES.length;

const bulletHits = (n, k) => cached(`b${n}.${k}`, () => avg(s => {
    let t = 0;
    for (let i = 0; i < n; i++) t += Math.min(rayHits(s, (i - (n - 1) / 2) * W.bullet.fanDeg * DEG, W.bullet.halfW, SHOT_HH).length, 1 + k);
    return t;
}));
const laserHits = n => cached(`l${n}`, () => avg(s => {
    let t = 0;
    for (let i = 0; i < n; i++) {
        const a = (i - (n - 1) / 2) * W.laser.fanDeg * DEG, dx = Math.sin(a), dy = -Math.cos(a);
        for (const e of s.enemies) {
            const ex = e.x - s.shipX, ey = e.y - NOSE_Y;
            if (ex * dx + ey * dy > 0 && Math.abs(ex * dy - ey * dx) < W.laser.hitHalf + HALF) t += 1;
        }
    }
    return t;
}));
const electricHits = jumps => cached(`e${jumps}`, () => avg(s => {
    let cur = null, best = Infinity;
    for (const e of s.enemies) {
        if (Math.abs(e.x - s.shipX) > W.electric.reachX) continue;
        const d = Math.hypot(e.x - s.shipX, e.y - NOSE_Y);
        if (d < best) { best = d; cur = e; }
    }
    if (!cur) return 0;
    const struck = new Set([cur]);
    for (let j = 0; j < jumps; j++) {
        let nxt = null, nb = W.electric.chainRange;
        for (const e of s.enemies) {
            if (struck.has(e)) continue;
            const d = Math.hypot(e.x - cur.x, e.y - cur.y);
            if (d <= nb) { nb = d; nxt = e; }
        }
        if (!nxt) break;
        struck.add(nxt);
        cur = nxt;
    }
    return struck.size;
}));
/** Damage units per volley for missile damage 1: a direct hit is 1, each invader in the blast 0.5. */
const missileUnits = (m, aim) => cached(`m${m}.${aim}`, () => avg(s => {
    const { blast, splash, window, spreadVx, speed } = W.missile;
    const targets = aim ? s.enemies.filter(e => Math.abs(e.x - s.shipX) <= window)
        .sort((a, b) => Math.hypot(a.x - s.shipX, a.y - NOSE_Y) - Math.hypot(b.x - s.shipX, b.y - NOSE_Y)) : [];
    let t = 0;
    for (let k = 0; k < m; k++) {
        let struck;
        if (targets.length > 0) struck = targets[k % targets.length]; // each rocket a different germ
        else {
            const vx = m === 1 ? 0 : spreadVx * ((2 * k) / (m - 1) - 1);
            struck = rayHits(s, Math.atan2(vx, speed), MISSILE_HALF, MISSILE_HALF)[0];
        }
        if (!struck) continue;
        t += 1;
        for (const e of s.enemies) if (e !== struck && Math.hypot(e.x - struck.x, e.y - struck.y) <= blast) t += splash;
    }
    return t;
}));

/**
 * Q3 (answered): every split pellet does the cannon's full power; the volley is slower instead.
 * SPLIT_INTERVAL[n-1] (whole frames) makes n parts worth SPLIT_TARGET(n), never less (+1 %) than n-1
 * parts at any pierce level 0..PIERCE_MAX (the no-loss floor).
 */
const round01 = x => Math.round(x * 100) / 100;
const SPLIT_INTERVAL = [W.bullet.interval];
const SPLIT_FLOOR_BOUND = [false];
for (let n = 2; n <= 6; n++) {
    const prevShare = W.bullet.interval / SPLIT_INTERVAL[n - 2];
    const target = (SPLIT_TARGET(n) * bulletHits(1, 0)) / bulletHits(n, 0);
    let floor = 0;
    for (let k = 0; k <= PIERCE_MAX; k++) floor = Math.max(floor, (prevShare * bulletHits(n - 1, k) * 1.01) / bulletHits(n, k));
    let interval = Math.round(W.bullet.interval / Math.max(target, floor));
    while (W.bullet.interval / interval < floor - 1e-12) interval--;
    SPLIT_INTERVAL.push(interval);
    SPLIT_FLOOR_BOUND.push(floor > target);
}
const bulletShare = n => W.bullet.interval / SPLIT_INTERVAL[n - 1];
const laserShare = n => (n <= 1 ? 1 : round01((LASER_TARGET(n) * laserHits(1)) / laserHits(n)));

// ---------------- the firepower score (static formation) ----------------
function fpParts(L) {
    const parts = { bullet: 0, missile: 0, electric: 0, laser: 0 };
    const p = Math.max(1, L.cannon), n = 1 + L.split, k = L.pierce;
    parts.bullet = (FPS / SPLIT_INTERVAL[n - 1]) * W.bullet.power[p - 1] * bulletHits(n, k);
    if (L.missile > 0) {
        const st = stage('missile', L.missile);
        parts.missile = (FPS / W.missile.interval) * W.missile.perMissile[st.main - 1] * missileUnits(st.main, st.sub >= 1);
    }
    if (L.electric > 0) {
        const st = stage('electric', L.electric);
        parts.electric = (FPS / W.electric.interval) * W.electric.strength[st.main - 1] * electricHits(st.sub);
    }
    if (L.laser > 0) {
        const st = stage('laser', L.laser);
        const beams = 1 + st.sub;
        parts.laser = (FPS / W.laser.interval) * W.laser.pulse[st.main - 1] * laserShare(beams) * laserHits(beams);
    }
    return parts;
}
const fp = L => { const p = fpParts(L); return p.bullet + p.missile + p.electric + p.laser; };
const BASE = { cannon: 1, split: 0, pierce: 0, missile: 0, electric: 0, laser: 0 };
const MAXED = Object.fromEntries(IDS.map(id => [id, MAXL[id]]));
const FP_BASE = fp(BASE);
const STEPS_TOTAL = IDS.reduce((a, id) => a + MAXL[id], 0) - 1;

// ---------------- formatting ----------------
const f1 = x => x.toFixed(1), f2 = x => x.toFixed(2);
function table(head, rows) {
    const w = head.map((h, i) => Math.max(h.length, ...rows.map(r => String(r[i]).length)));
    const line = r => '| ' + r.map((c, i) => String(c).padEnd(w[i])).join(' | ') + ' |';
    return [line(head), '|' + w.map(x => '-'.repeat(x + 2)).join('|') + '|', ...rows.map(line)].join('\n');
}

// ---------------- flight paths (sampled by arc length, like the game's tables) ----------------
const PATH_STEP = 2;                       // px of path between two samples
const TRAIN_GAP = 64;                      // px of path between two invaders of one row
const SETTLE_FRAMES = 40, LEAVE_FRAMES = 50, PAIR_LEAD = 40, PAIR_STAGGER = 60;
const BAND_TOP = 700 - 22 - 30;            // SHIP_Y - SHIP_HIT_HALF_H - the biggest ENEMY_HALF: 648
const HOOK_REACH = 330;                    // the hook's farthest invader centre from its wall
const FREE_FROM = HOOK_REACH + 30 + 15 + 15; // + ENEMY_HALF max + SHIP_HIT_HALF_W + margin = 390
const norm = (x, y) => { const d = Math.hypot(x, y); return [x / d, y / d]; };
function seg(f, n = 1500) { const pts = []; for (let i = 0; i <= n; i++) pts.push(f(i / n)); return pts; }
const line = (a, b) => seg(u => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u], 400);
const arc = (cx, cy, r, t0, t1) => seg(u => { const t = t0 + (t1 - t0) * u; return [cx + r * Math.cos(t), cy + r * Math.sin(t)]; }, 600);
const bezier = (p0, p1, p2, p3) => seg(u => { const a = 1 - u; return [0, 1].map(k => a * a * a * p0[k] + 3 * a * a * u * p1[k] + 3 * a * u * u * p2[k] + u * u * u * p3[k]); });
function joinPieces(pieces) { const out = []; for (const p of pieces) out.push(...(out.length ? p.slice(1) : p)); return out; }
function resample(pts) {
    const xs = [pts[0][0]], ys = [pts[0][1]];
    let carry = 0;
    for (let i = 1; i < pts.length; i++) {
        let [ax, ay] = pts[i - 1];
        const [bx, by] = pts[i];
        let len = Math.hypot(bx - ax, by - ay);
        while (carry + len >= PATH_STEP) {
            const t = (PATH_STEP - carry) / len;
            ax += (bx - ax) * t; ay += (by - ay) * t;
            xs.push(ax); ys.push(ay);
            len = Math.hypot(bx - ax, by - ay); carry = 0;
        }
        carry += len;
    }
    return { xs, ys };
}
const lane = (x0, x1, y0) => seg(u => { const x = x0 + (x1 - x0) * u; return [x, y0 + 30 * Math.sin((2 * Math.PI * Math.abs(x - x0)) / 130)]; }, 800);
const LOOP_DEFS = {
    circle: { start: [300, 130], tangent: [1, 0], loop: () => arc(300, 240, 110, -Math.PI / 2, 1.5 * Math.PI) },
    ellipse: { start: [300, 130], tangent: [1, 0], loop: () => seg(u => { const t = -Math.PI / 2 + 2 * Math.PI * u; return [300 + 200 * Math.cos(t), 220 + 90 * Math.sin(t)]; }) },
    snake: { start: [170, 150], tangent: norm(1, (30 * 2 * Math.PI) / 130), loop: () => joinPieces([lane(170, 430, 150), arc(430, 220, 70, -Math.PI / 2, Math.PI / 2), lane(430, 170, 290), arc(170, 220, 70, Math.PI / 2, 1.5 * Math.PI)]) },
    figure8: { start: [300, 230], tangent: norm(200, 160), loop: () => seg(u => { const t = 2 * Math.PI * u; return [300 + 200 * Math.sin(t), 230 + 80 * Math.sin(2 * t)]; }) },
    wide: { start: [300, 130], tangent: [1, 0], loop: () => seg(u => { const t = -Math.PI / 2 + 2 * Math.PI * u; return [300 + 340 * Math.cos(t), 200 + 70 * Math.sin(t)]; }) },
};
const ENTRY_FROM = [-50, 60], ENTRY_DIR = norm(1, 0.25);
function buildLoopPath(id) {
    const d = LOOP_DEFS[id];
    const p1 = [ENTRY_FROM[0] + 160 * ENTRY_DIR[0], ENTRY_FROM[1] + 160 * ENTRY_DIR[1]];
    const p2 = [d.start[0] - 160 * d.tangent[0], d.start[1] - 160 * d.tangent[1]];
    const entry = resample(bezier(ENTRY_FROM, p1, p2, d.start));
    const loop = resample(d.loop());
    return { id, closed: true, xs: [...entry.xs, ...loop.xs.slice(1)], ys: [...entry.ys, ...loop.ys.slice(1)], loopStart: entry.xs.length - 1 };
}
function buildOpen(id, pts) { const r = resample(pts); return { id, closed: false, xs: r.xs, ys: r.ys, loopStart: 0 }; }
const PATHS = {
    circle: buildLoopPath('circle'),
    ellipse: buildLoopPath('ellipse'),
    snake: buildLoopPath('snake'),
    figure8: buildLoopPath('figure8'),
    wide: buildLoopPath('wide'),
    // Loop-de-loops across the field: enters off the left edge, leaves off the right one.
    loops: buildOpen('loops', seg(u => { const w = 4.9 * u; return [-40 + 140 * w - 45 * Math.sin(2 * Math.PI * w), 200 - 45 * Math.cos(2 * Math.PI * w)]; }, 4000)),
    // The hook (left-wall version): down the wall, along the ship's row, a U-turn up, away from the free lane.
    hook: buildOpen('hook', joinPieces([line([50, -60], [50, 640]), arc(110, 640, 60, Math.PI, Math.PI / 2), line([110, 700], [270, 700]),
        arc(270, 640, 60, Math.PI / 2, -Math.PI / 2), arc(270, 480, 100, Math.PI / 2, Math.PI)])),
};
for (const P of Object.values(PATHS)) {
    P.end = P.xs.length - 1;
    P.loopLen = P.end - P.loopStart;
    P.bandIn = P.ys.findIndex(y => y >= BAND_TOP);
    P.bandOut = P.bandIn < 0 ? -1 : P.ys.length - 1 - [...P.ys].reverse().findIndex(y => y >= BAND_TOP);
    P.maxY = Math.max(...P.ys.filter((_, i) => P.xs[i] >= 0 && P.xs[i] <= FIELD_W));
    P.maxX = Math.max(...P.xs);
    let off = 0;
    for (let i = P.loopStart; i <= P.end; i++) if (P.xs[i] < 0 || P.xs[i] > FIELD_W || P.ys[i] < 0) off++;
    P.offShare = off / (P.end - P.loopStart + 1);
}
const LOOP_IDS = ['circle', 'ellipse', 'snake', 'figure8', 'wide', 'loops'];
/** Which loops a level's waves roll from (pressure by LEVEL). */
const LOOPS_OF_LEVEL = L => (L <= 2 ? [] : L === 3 ? ['circle'] : L === 4 ? ['circle', 'ellipse'] : L === 5 ? ['ellipse', 'snake']
    : L === 6 ? ['snake', 'figure8'] : L === 7 ? ['figure8', 'wide'] : L === 8 ? ['wide', 'loops'] : LOOP_IDS);
const LOOP_COUNT = L => (L < 10 ? 1 : 2);
const PATH_SPEED = L => (L < 3 ? 0 : Math.min(4, 2.6 + 0.1 * (Math.min(L, 20) - 3)));
const HOOK_SPEED = L => (L < 3 ? 0 : Math.min(4.5, 3 + 0.1 * (Math.min(L, 20) - 3)));
const DIVE_INTERVAL_S = L => (L < 3 ? Infinity : Math.max(5, 11 - 0.4 * (Math.min(L, 20) - 3)));
const swayOf = L => (L <= 2 ? 0 : L === 3 ? 0.4 : L === 4 ? 0.7 : 0.8 + 0.06 * (Math.min(L, 20) - 5));

function pointAt(P, pos, sign) {
    const idx = pos <= 0 ? 0 : pos / PATH_STEP;
    const i = Math.min(P.end - 1, Math.floor(idx)), f = Math.min(1, idx - i);
    const x = P.xs[i] + (P.xs[i + 1] - P.xs[i]) * f, y = P.ys[i] + (P.ys[i + 1] - P.ys[i]) * f;
    return [sign > 0 ? x : FIELD_W - x, y];
}
const smooth = t => t * t * (3 - 2 * t);
const onScreen = e => e.x >= 0 && e.x <= FIELD_W && e.y >= 0 && e.y <= 800;

/**
 * Plays one wave's flight on the real geometry (invaders never die: only the hit RATE is counted).
 * mode 'entry': the rows fly in (the bottom row by the hook, the others in mirrored pairs along
 * `loopId`), measured until every row has settled. 'static': every row in its slot from the start.
 * 'dives': every row in its slot, and a row dives (leave, hook, settle back) every DIVE_INTERVAL.
 * The bot re-aims every 12 frames at the invader nearest its x (a child aims at where a germ is,
 * not ahead of it) and runs to the free lane while a hook is coming.
 */
function waveSim(o) {
    const rng = mulberry32(o.seed);
    const R = o.rows, top = R === 5 ? 100 : 170;
    const speed = PATH_SPEED(o.L), hookV = HOOK_SPEED(o.L), swayV = swayOf(o.L);
    let swayX = (rng() * 2 - 1) * SWAY, swayDir = rng() < 0.5 ? -1 : 1;
    let shipX = o.stationary ? 300 : SHIP_MIN + rng() * (SHIP_MAX - SHIP_MIN);
    const en = [];
    for (let r = 0; r < R; r++) for (let c = 0; c < COLS; c++) en.push({ r, c, mode: 'hold', x: 0, y: 0, P: null, sign: 1, pos: 0, loops: 0, t: 0, fx: 0, fy: 0, v: 0 });
    const slotX = e => LEFT_X + e.c * PITCH + swayX, slotY = e => top + e.r * PITCH;
    for (const e of en) { e.x = slotX(e); e.y = slotY(e); }
    if (o.mode === 'entry') {
        const side = shipX <= 300 ? 1 : -1;
        for (const e of en) {
            if (e.r === R - 1) Object.assign(e, { mode: 'path', P: PATHS.hook, sign: side, pos: -e.c * TRAIN_GAP, v: hookV });
            else {
                const g = Math.floor(e.r / 2), delay = PAIR_LEAD + PAIR_STAGGER * g;
                Object.assign(e, { mode: 'path', P: PATHS[o.loopId], sign: e.r % 2 === 0 ? 1 : -1, pos: -delay * speed - e.c * TRAIN_GAP, v: speed, loops: LOOP_COUNT(o.L) });
            }
        }
    }
    const diveEvery = Math.round(DIVE_INTERVAL_S(o.L) * FPS);
    let diveTimer = 0;
    const startSettle = e => { e.mode = 'settle'; e.t = 0; e.fx = e.x; e.fy = e.y; };
    const c = { bullets: 0, bulletHits: 0, pulses: 0, beam: 0, shocks: 0, struck: 0, launches: 0, missileHits: 0, settledAt: -1, hookLives: 0 };
    const bullets = [], beams = [], missiles = [];
    let aimX = shipX, invulnerable = 0;
    for (let f = 0; f < o.frames; f++) {
        // formation sway
        if (swayV > 0) { swayX += swayDir * swayV; if (swayX >= SWAY) { swayX = SWAY; swayDir = -1; } else if (swayX <= -SWAY) { swayX = -SWAY; swayDir = 1; } }
        // invaders
        let hookSide = 0, allHold = true, bandBusy = false;
        for (const e of en) {
            if (e.mode === 'path') {
                e.pos += e.v;
                if (e.pos >= e.P.end * PATH_STEP) {
                    if (e.P.closed && e.loops > 1) { e.loops--; e.pos -= e.P.loopLen * PATH_STEP; }
                    else { [e.x, e.y] = pointAt(e.P, e.P.end * PATH_STEP, e.sign); startSettle(e); }
                }
                if (e.mode === 'path') [e.x, e.y] = pointAt(e.P, e.pos, e.sign);
            } else if (e.mode === 'leave') {
                e.t++;
                const s = smooth(Math.min(1, e.t / LEAVE_FRAMES)), hx = e.sign > 0 ? 50 : FIELD_W - 50;
                e.x = e.fx + (hx - e.fx) * s; e.y = e.fy + (-60 - e.fy) * s;
                if (e.t >= LEAVE_FRAMES) Object.assign(e, { mode: 'path', P: PATHS.hook, pos: -e.c * TRAIN_GAP, v: hookV });
            }
            if (e.mode === 'settle') {
                e.t++;
                const s = smooth(Math.min(1, e.t / SETTLE_FRAMES));
                e.x = e.fx + (slotX(e) - e.fx) * s; e.y = e.fy + (slotY(e) - e.fy) * s;
                if (e.t >= SETTLE_FRAMES) e.mode = 'hold';
            }
            if (e.mode === 'hold') { e.x = slotX(e); e.y = slotY(e); } else allHold = false;
            if (e.mode === 'leave' || (e.mode === 'path' && e.P === PATHS.hook && e.pos < PATHS.hook.bandOut * PATH_STEP)) hookSide = e.sign;
            if (e.mode === 'path' && e.y >= BAND_TOP) bandBusy = true;
        }
        if (allHold && c.settledAt < 0) c.settledAt = f;
        // a dive: one row leaves its slots for a hook on the wall nearer the ship (one hook at a time)
        if (o.mode === 'dives' && allHold && ++diveTimer >= diveEvery) {
            diveTimer = 0;
            const r = Math.floor(rng() * R), side = shipX <= 300 ? 1 : -1;
            for (const e of en) if (e.r === r) Object.assign(e, { mode: 'leave', t: 0, fx: e.x, fy: e.y, sign: side });
        }
        // the bot
        if (!o.stationary) {
            let want;
            if (hookSide !== 0) want = hookSide > 0 ? (FREE_FROM + SHIP_MAX) / 2 : FIELD_W - (FREE_FROM + SHIP_MAX) / 2;
            else {
                if (f % 12 === 0) {
                    let best = Infinity;
                    for (const e of en) if (onScreen(e) && e.y < NOSE_Y - 40 && Math.abs(e.x - shipX) < best) { best = Math.abs(e.x - shipX); aimX = e.x; }
                }
                want = aimX;
            }
            const dx = want - shipX;
            shipX = Math.min(SHIP_MAX, Math.max(SHIP_MIN, shipX + Math.max(-SHIP_SPEED, Math.min(SHIP_SPEED, dx))));
        }
        // the hook against the ship (a life, then invulnerable while the band is busy)
        if (invulnerable > 0) { if (!bandBusy) invulnerable--; }
        else for (const e of en) if (e.mode === 'path' && Math.abs(e.x - shipX) < 15 + 30 && Math.abs(e.y - 700) < 22 + 30) { c.hookLives++; invulnerable = 120; break; }
        const measuring = o.mode !== 'entry' || c.settledAt < 0;
        // weapons (counted only)
        if (f % W.bullet.interval === 0) { bullets.push({ x: shipX, y: NOSE_Y, live: measuring }); if (measuring) c.bullets++; }
        for (const b of bullets) {
            if (b.dead) continue;
            b.y -= 12;
            if (b.y < -20) { b.dead = true; continue; }
            for (const e of en) if (onScreen(e) && Math.abs(e.x - b.x) < 5 + HALF && Math.abs(e.y - b.y) < SHOT_HH + HALF) { b.dead = true; if (b.live) c.bulletHits++; break; }
        }
        if (f % W.laser.interval === 9 && measuring) { beams.push({ x: shipX, ttl: W.laser.ttl }); c.pulses++; }
        for (const bm of beams) {
            if (bm.ttl <= 0) continue;
            bm.ttl--;
            for (const e of en) if (onScreen(e) && e.y < NOSE_Y && Math.abs(e.x - bm.x) < W.laser.hitHalf + HALF) c.beam += 1 / W.laser.ttl;
        }
        if (f % W.electric.interval === 13 && measuring) {
            c.shocks++;
            let cur = null, best = Infinity;
            for (const e of en) if (onScreen(e) && e.y < NOSE_Y && Math.abs(e.x - shipX) <= W.electric.reachX) { const d = Math.hypot(e.x - shipX, e.y - NOSE_Y); if (d < best) { best = d; cur = e; } }
            if (cur) {
                const struck = new Set([cur]);
                for (let j = 0; j < 2; j++) {
                    let nxt = null, nb = W.electric.chainRange;
                    for (const e of en) if (!struck.has(e) && onScreen(e) && e.y < NOSE_Y) { const d = Math.hypot(e.x - cur.x, e.y - cur.y); if (d <= nb) { nb = d; nxt = e; } }
                    if (!nxt) break;
                    struck.add(nxt); cur = nxt;
                }
                c.struck += struck.size;
            }
        }
        if (f % W.missile.interval === 3 && measuring) {
            c.launches++;
            let tgt = null, best = Infinity;
            for (const e of en) if (onScreen(e) && e.y < NOSE_Y && Math.abs(e.x - shipX) <= W.missile.window) { const d = Math.hypot(e.x - shipX, e.y - NOSE_Y); if (d < best) { best = d; tgt = e; } }
            if (tgt) missiles.push({ x: shipX, y: NOSE_Y, vx: 0, vy: -W.missile.speed, tgt, life: 150 });
        }
        for (const m of missiles) {
            if (m.life <= 0) continue;
            m.life--;
            if (!onScreen(m.tgt)) { m.life = 0; continue; }
            const dx = m.tgt.x - m.x, dy = m.tgt.y - m.y, d = Math.hypot(dx, dy);
            if (d < MISSILE_HALF + HALF) { c.missileHits++; m.life = 0; continue; }
            const s = W.missile.speed;
            if (d < 60) { m.vx = (dx / d) * s; m.vy = (dy / d) * s; }
            else { m.vx += ((dx / d) * s - m.vx) * 0.12; m.vy += ((dy / d) * s - m.vy) * 0.12; const k = s / Math.hypot(m.vx, m.vy); m.vx *= k; m.vy *= k; }
            m.x += m.vx; m.y += m.vy;
        }
        if (o.mode === 'entry' && c.settledAt >= 0 && f > c.settledAt + 120) break;
    }
    return c;
}

/** Hit-rate factors per level: moving / static, per weapon family; the entry time; the hold-with-dives factor. */
const REPS = 16;
const FLIGHT = {};
function rates(sum) { return { bullet: sum.bulletHits / sum.bullets, laser: sum.beam / sum.pulses, electric: sum.struck / sum.shocks, missile: sum.missileHits / sum.launches }; }
function addInto(a, c) { for (const k of Object.keys(c)) a[k] = (a[k] ?? 0) + c[k]; return a; }
function measureFlight(L) {
    const rows = L <= 8 ? 4 : 5;
    const loops = LOOPS_OF_LEVEL(L);
    const entry = {}, still = {}, dives = {}, hold = {};
    const perLoop = {};
    let settledFrames = 0, runs = 0;
    for (const id of loops) {
        const one = {}, oneStill = {};
        for (let rep = 0; rep < REPS; rep++) {
            const seed = 9000 + L * 100 + LOOP_IDS.indexOf(id) * 10 + rep;
            const m = waveSim({ L, loopId: id, rows, mode: 'entry', frames: 5000, seed });
            const frames = m.settledAt;
            settledFrames += frames; runs++;
            const s = waveSim({ L, loopId: id, rows, mode: 'static', frames, seed });
            addInto(one, m); addInto(oneStill, s);
        }
        addInto(entry, one); addInto(still, oneStill);
        const rm = rates(one), rs = rates(oneStill);
        perLoop[id] = { bullet: Math.min(1, rm.bullet / rs.bullet), laser: Math.min(1, rm.laser / rs.laser), electric: Math.min(1, rm.electric / rs.electric), missile: Math.min(1, rm.missile / rs.missile) };
    }
    for (let rep = 0; rep < REPS; rep++) {
        const seed = 7000 + L * 100 + rep;
        addInto(dives, waveSim({ L, rows, mode: 'dives', frames: 3600, seed }));
        addInto(hold, waveSim({ L, rows, mode: 'static', frames: 3600, seed }));
    }
    const re = rates(entry), rs = rates(still), rd = rates(dives), rh = rates(hold);
    // Capped at 1: a moving row is never easier than a settled one. Above 1 is the bot's 12-frame
    // re-aim lagging a fast-swaying formation (sway 1.3-1.7 px/f from L14), not a real gain.
    const ratio = (a, b) => Object.fromEntries(Object.keys(a).map(k => [k, Math.min(1, a[k] / b[k])]));
    return { entryS: settledFrames / runs / FPS, entry: ratio(re, rs), hold: ratio(rd, rh), perLoop };
}
for (let L = 3; L <= 20; L++) FLIGHT[L] = measureFlight(L);
// WP5 calibration (4.10): the balance bot's effective moving hit rate in the real sim over this model's, per
// level, where the h it implies differs by more than 0.15. It scales every family's entry and hold h. {} gives
// the uncalibrated v3 output.
const H_SCALE = { 7: 0.739, 8: 0.61, 12: 0.825, 17: 0.827, 18: 0.838, 19: 0.719, 20: 0.733 };
for (const [L, m] of Object.entries(H_SCALE)) for (const k of ['bullet', 'missile', 'electric', 'laser']) { FLIGHT[L].entry[k] *= m; FLIGHT[L].hold[k] *= m; }
const FAMILIES = ['bullet', 'missile', 'electric', 'laser'];
const ONE = { bullet: 1, missile: 1, electric: 1, laser: 1 };
const hEntry = L => (L <= 2 ? ONE : FLIGHT[Math.min(L, 20)].entry);
const hHold = L => (L <= 2 ? ONE : FLIGHT[Math.min(L, 20)].hold);
const entrySeconds = L => (L <= 2 ? 0 : FLIGHT[Math.min(L, 20)].entryS);
const mix = (parts, h) => { let a = 0, b = 0; for (const k of FAMILIES) { a += parts[k] * h[k]; b += parts[k]; } return b > 0 ? a / b : 1; };

// ---------------- the typical child ----------------
/** Carrier germs per level (by LEVEL, never by the surcharged rung: a strong loadout does not earn more capsules). */
const CARRIERS = L => (L <= 4 ? 1 : 2);
const LEARNERS = {
    typical: { first: 0.8, other: 0.75, catch: 0.85 },
    weak: { first: 0.6, other: 0.55, catch: 0.75 },
    strong: { first: 0.95, other: 0.9, catch: 0.92 },
};
/** A capsule's weapon: not owned 3, owned below max 1, maxed 0. Everything maxed: the star capsule (Q8). */
function pickCapsule(load, rng) {
    const w = IDS.map(id => (load[id] >= MAXL[id] ? 0 : load[id] === 0 ? 3 : 1));
    const total = w.reduce((a, b) => a + b, 0);
    if (total === 0) return 'star';
    let roll = rng() * total;
    for (let i = 0; i < IDS.length; i++) { if (roll < w[i]) return IDS[i]; roll -= w[i]; }
    return IDS[IDS.length - 1];
}
const plus1 = (load, id) => { if (load[id] < MAXL[id]) load[id] += 1; };
/** The loadout at the START of each level 1..levels (what the level's plan is built from). */
function childRun(seed, levels, q) {
    const rng = mulberry32(seed);
    const load = { ...BASE };
    const atStart = [];
    let stars = 0;
    for (let L = 1; L <= levels; L++) {
        atStart.push({ ...load, stars });
        // A missed capsule is replaced once per level by the next hard kill, only while nothing was caught this level.
        let caught = 0, spare = 1, todo = CARRIERS(L);
        while (todo-- > 0) {
            const weapon = pickCapsule(load, rng);
            if (rng() >= q.catch) { if (caught === 0 && spare > 0) { spare--; todo++; } continue; }
            caught++;
            const a = [rng() < q.first, rng() < q.other, rng() < q.other, rng() < q.other];
            if (!a[0]) continue;
            const right = a.filter(Boolean).length;
            if (right < 3) continue;                      // Q1 (answered): 1-2 right earns nothing
            if (weapon === 'star') { stars++; continue; }
            plus1(load, weapon);
            if (right === 4) {
                const growable = IDS.filter(id => load[id] < MAXL[id]);
                if (growable.length === 0) continue;
                plus1(load, rng() < 0.5 && load[weapon] < MAXL[weapon] ? weapon : growable[Math.floor(rng() * growable.length)]);
            }
        }
    }
    return atStart;
}
const RUNS = 1500;
function profile(q, levels = 20) {
    const fps = Array.from({ length: levels }, () => []);
    const steps = Array.from({ length: levels }, () => []);
    const parts = Array.from({ length: levels }, () => ({ bullet: 0, missile: 0, electric: 0, laser: 0 }));
    const maxed = Array.from({ length: levels }, () => 0);
    const loads = Array.from({ length: levels }, () => []);
    for (let s = 0; s < RUNS; s++) {
        childRun(1000 + s, levels, q).forEach((load, i) => {
            const f = fp(load);
            fps[i].push(f);
            loads[i].push({ f, load });
            steps[i].push(IDS.reduce((a, id) => a + load[id], 0) - 1);
            addInto(parts[i], fpParts(load));
            if (IDS.every(id => load[id] >= MAXL[id])) maxed[i]++;
        });
    }
    const pct = (xs, p) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length * p)];
    return fps.map((xs, i) => {
        const sorted = [...loads[i]].sort((a, b) => a.f - b.f);
        return { p10: pct(xs, 0.1), fp: pct(xs, 0.5), p90: pct(xs, 0.9), steps: pct(steps[i], 0.5), parts: parts[i], maxedShare: maxed[i] / RUNS, medianLoad: sorted[Math.floor(sorted.length / 2)].load };
    });
}

// ---------------- enemies and the ladder ----------------
const HP = { A: 1, B: 2, C: 4, D: 3, E: 8, G: 16 };
const BUBBLE = { 0: 0, 1: 2, 2: 6 }; // "+1" bubble (2), "+2" big bubble (6)
let LADDER = [];
const rowHp = row => { const [t, s] = row.split('+'); return 5 * (HP[t] + BUBBLE[s ?? 0]); };
function rungStats(r) {
    const waves = LADDER[r - 1];
    let hp = 0, count = 0, shielded = 0;
    const types = new Set();
    const waveHp = [];
    for (const w of waves) {
        let wh = 0;
        for (const row of w) {
            wh += rowHp(row); count += 5;
            const [t, s] = row.split('+');
            types.add(t);
            if (s) shielded += 5;
        }
        waveHp.push(wh); hp += wh;
    }
    return { hp, count, shielded, waves: waves.length, waveHp, rows: Math.max(...waves.map(w => w.length)), types: [...types].sort().join('') };
}

const DESCEND_CAP = 20;
/** Seconds of HOLD until a settled wave's bottom row reaches the ship (FORMATION_REACH_Y 638). */
function reachSeconds(L, rows) {
    const p = pressure(L);
    if (!(p.descend > 0)) return Infinity;
    const bottom = (rows === 5 ? 100 : 170) + (rows - 1) * PITCH;
    const turnFrames = (2 * p.swayRange) / Number(p.sway);
    return (Math.ceil((638 - bottom) / p.descend) * turnFrames) / FPS;
}
/** Pressure by LEVEL only: today's bomb table; row 0 throws toxin from L5, row 1 drops from L7, drops aimed at the ship from L10. */
function pressure(L) {
    const lv = Math.min(L, 20);
    const bombs = lv >= 5;
    const shrink = x => Math.max(60, Math.round(x * 0.85 ** (lv - 5)));
    const min = bombs ? shrink(240) : 0, max = bombs ? Math.max(shrink(420), min + 30) : 0;
    const descend = lv < 6 ? 0 : Math.min(DESCEND_CAP, 16 + 4 * (lv - 6));
    return { bombs: bombs ? `${min}-${max}` : '-', speed: bombs ? f1(2.2 + 0.15 * (lv - 5)) : '-', sway: f2(swayOf(lv)), swayRange: 60, descend };
}

const KAPPA = 0.7;       // share of play the ship is lined up and firing (today's bot: 0.68 at L1-L2)
const GAP_S = 1.5;       // between a cleared wave and the next one flying in
const T_TARGET = L => Math.min(40, 12 + 2 * (Math.min(L, 20) - 1));
/** Seconds one wave takes: the entry flight at the moving hit rate, then the hold at the hold rate. */
function waveSeconds(hp, f, L, parts) {
    const E = entrySeconds(L), he = mix(parts, hEntry(L)), hh = mix(parts, hHold(L));
    const inEntry = f * KAPPA * he * E;
    return hp <= inEntry ? hp / (f * KAPPA * he) : E + (hp - inEntry) / (f * KAPPA * hh);
}
function clearTime(L, rung, load) {
    const s = rungStats(rung), f = fp(load), parts = fpParts(load);
    return s.waveHp.reduce((a, hp) => a + waveSeconds(hp, f, L, parts), 0) + GAP_S * (s.waves - 1);
}
/** HP the typical loadout removes on rung r's level in its target time, with the moving hit rate (the ladder's target). */
function hpTarget(r, ref, refParts) {
    const waves = WAVES_OF_RUNG(r), T = T_TARGET(r);
    const tau = Math.max(1, (T - GAP_S * (waves - 1)) / waves);
    const E = entrySeconds(r), he = mix(refParts, hEntry(r)), hh = mix(refParts, hHold(r));
    return waves * ref * KAPPA * (he * Math.min(tau, E) + hh * Math.max(0, tau - E));
}

// ---- the ladder fitter: the cheapest upgrades until a rung holds its HP target ----
const FIRST_RUNG = { A: 1, B: 1, C: 3, D: 5, E: 6, G: 10 };
const BUBBLE_FIRST_RUNG = { 1: 7, 2: 12 };
const TYPE_CHAIN = ['A', 'B', 'C', 'E', 'G']; // D is the bomber row: it only ever gains a bubble
// Rung 3 (the first flying level) has ONE wave: two 11 s entries at the first, lowest hit rate made L3
// 43 % longer than its target. Rungs 17+ get 5 and 6 waves: four capped at 1940 HP, 25 % short of the
// typical child's L20 target.
const WAVES_OF_RUNG = r => (r <= 1 ? 1 : r === 2 ? 2 : r === 3 ? 1 : r <= 6 ? 2 : r <= 11 ? 3 : r <= 16 ? 4 : r <= 18 ? 5 : 6);
const ROWS_OF_RUNG = r => (r <= 8 ? 4 : 5);
const CAPPED = new Set();
const FLOORED = new Set();
const HEADROOM_GROWTH = 1.08;
const RUNG_MIN_GROWTH = 1.04;
const TARGETS = [];
function fitLadder(ref, refParts) {
    const out = [];
    let prevHp = 0;
    for (let r = 1; r <= 26; r++) {
        const waves = WAVES_OF_RUNG(r), rows = ROWS_OF_RUNG(r);
        const raw = r <= 20 ? hpTarget(r, ref[r - 1], refParts[r - 1]) : prevHp * HEADROOM_GROWTH;
        TARGETS.push(r <= 20 ? raw : null);
        const target = Math.max(raw, prevHp * RUNG_MIN_GROWTH);
        if (raw < prevHp * RUNG_MIN_GROWTH) FLOORED.add(r);
        const grid = Array.from({ length: waves }, () => Array.from({ length: rows }, (_, i) =>
            ({ t: i === 0 ? (r >= FIRST_RUNG.D ? 'D' : 'B') : 'A', b: 0 })));
        const newest = TYPE_CHAIN.filter(t => FIRST_RUNG[t] <= r).pop();
        grid[0][r >= FIRST_RUNG.D ? 1 : 0] = { t: newest, b: 0 };
        const cellHp = c => HP[c.t] + BUBBLE[c.b];
        const total = () => grid.reduce((a, w) => a + w.reduce((s, c) => s + 5 * cellHp(c), 0), 0);
        while (total() < target) {
            let best = null;
            grid.forEach((w, wi) => w.forEach((c, i) => {
                const waveHp = w.reduce((s, x) => s + cellHp(x), 0);
                const opts = [];
                const next = TYPE_CHAIN[TYPE_CHAIN.indexOf(c.t) + 1];
                if (c.t !== 'D' && next && FIRST_RUNG[next] <= r) opts.push({ t: next, b: c.b });
                if (c.b < 2 && BUBBLE_FIRST_RUNG[c.b + 1] <= r) opts.push({ t: c.t, b: c.b + 1 });
                for (const o of opts) {
                    const cost = HP[o.t] + BUBBLE[o.b] - cellHp(c);
                    const key = [cost, waveHp, i];
                    if (!best || key[0] < best.key[0] || (key[0] === best.key[0] && (key[1] < best.key[1] || (key[1] === best.key[1] && key[2] < best.key[2])))) best = { key, wi, i, o };
                }
            }));
            if (!best) { CAPPED.add(r); break; }
            grid[best.wi][best.i] = best.o;
        }
        for (const w of grid) { const head = w[0].t === 'D' ? w.shift() : null; w.sort((a, b) => cellHp(b) - cellHp(a)); if (head) w.unshift(head); }
        out.push(grid.map(w => w.map(c => (c.b ? `${c.t}+${c.b}` : c.t))));
        prevHp = total();
    }
    return out;
}
const ALPHA = 0.5;
const MAX_SURCHARGE = 6;
const WEAK_RATIO = 0.6, MAX_DISCOUNT = 2; // Q7 (answered)

/** planRung: a surcharge above the reference, a mild discount below 0.6 x the reference. */
function planRung(L, f, ref) {
    const base = Math.min(L, 20);
    const ratio = f / ref;
    if (!(ratio > 0)) return base;
    if (ratio > 1) {
        const budget = rungStats(base).hp * ratio ** ALPHA;
        let r = base;
        while (r < Math.min(LADDER.length, base + MAX_SURCHARGE) && rungStats(r + 1).hp <= budget) r++;
        return r;
    }
    if (ratio < WEAK_RATIO) {
        const budget = rungStats(base).hp * (ratio / WEAK_RATIO) ** ALPHA;
        let r = base;
        while (r > Math.max(1, base - MAX_DISCOUNT) && rungStats(r).hp > budget) r--;
        return r;
    }
    return base;
}

function main() {
    console.log('MODEL v3: no base tier, split +0.25x per part (full-power pellets, slower volley), pierce 3, weak discount, star capsule, flight paths from L3');
    console.log('\nGeometry (4/5-row blend): bullet hits per volley n parts x pierce k');
    console.log(table(['n\\k', ...[0, 1, 2, 3].map(k => `k${k}`)], [1, 2, 3, 4, 5, 6].map(n => [n, ...[0, 1, 2, 3].map(k => f2(bulletHits(n, k)))])));
    console.log(table(['parts', 'volley interval f', 'floor-bound', 'parts worth x (k0)', 'parts worth x (k3)', 'laser hits/pulse', 'laser share', 'beams worth x', 'laser beam width at W20'], [1, 2, 3, 4, 5, 6].map(n => [n, SPLIT_INTERVAL[n - 1], SPLIT_FLOOR_BOUND[n - 1] ? 'yes' : '', f2(bulletShare(n) * bulletHits(n, 0)), f2(bulletShare(n) * bulletHits(n, 3) / bulletHits(1, 3)), f2(laserHits(n)), f2(laserShare(n)), f2(laserShare(n) * laserHits(n) / laserHits(1)), Math.round(20 * laserShare(n))])));
    console.log(table(['jumps', 'electric struck'], [0, 1, 2, 3, 4, 5].map(j => [j, f2(electricHits(j))])));
    console.log(table(['missiles', 'units unguided', 'units aim'], [1, 2, 3, 4, 5].map(m => [m, f2(missileUnits(m, false)), f2(missileUnits(m, true))])));

    const rows = [];
    for (const id of IDS) {
        for (let lv = (id === 'cannon' ? 2 : 1); lv <= MAXL[id]; lv++) {
            const st = stage(id, lv);
            const prev = { ...BASE, [id]: id === 'cannon' ? Math.max(1, lv - 1) : lv - 1 };
            const now = { ...BASE, [id]: lv };
            const inMax = fp({ ...MAXED, [id]: lv }) - fp({ ...MAXED, [id]: lv - 1 < 1 && id === 'cannon' ? 1 : lv - 1 });
            rows.push([id, lv, TRACKS[id][lv - 1] === 'M' ? `main ${st.main}` : `sub ${st.sub}`, f2(fp(now)), `+${f2(fp(now) - fp(prev))}`, `+${f2(inMax)}`]);
        }
    }
    console.log(`\nStep contributions. ${STEPS_TOTAL} upgrades. FP base ${f2(FP_BASE)}, maxed ${f2(fp(MAXED))} (${f1(fp(MAXED) / FP_BASE)}x)`, JSON.stringify(Object.fromEntries(Object.entries(fpParts(MAXED)).map(([k, v]) => [k, round01(v)]))));
    console.log(table(['weapon', 'level', 'track', 'FP (this + cannon 1)', 'step from base', 'this step inside maxed'], rows));

    // ---- flight paths
    console.log('\nPath library (left-handed tables; the mirrored row uses x -> 600 - x)');
    console.log(table(['path', 'samples', 'entry px', 'loop px', 'max y on screen', 'max x', 'off-screen share of loop', 'band in/out px'], Object.values(PATHS).map(P =>
        [P.id, P.xs.length, P.loopStart * PATH_STEP, P.loopLen * PATH_STEP, Math.round(P.maxY), Math.round(P.maxX), f2(P.offShare), P.bandIn < 0 ? '-' : `${P.bandIn * PATH_STEP}/${P.bandOut * PATH_STEP}`])));
    const hook = PATHS.hook;
    console.log(`Hook: notice from lock to the first invader in the band = ${hook.bandIn * PATH_STEP} px of path; the band is busy until ${hook.bandOut * PATH_STEP + 4 * TRAIN_GAP} px (train of 5, gap ${TRAIN_GAP}).`);
    console.log(`Free lane for the ship centre: ${FREE_FROM}..${SHIP_MAX} px from the hook's wall (${SHIP_MAX - FREE_FROM} px). Worst dodge: from x ${SHIP_MIN} to ${FREE_FROM} = ${FREE_FROM - SHIP_MIN} px = ${Math.ceil((FREE_FROM - SHIP_MIN) / SHIP_SPEED)} frames at ${SHIP_SPEED} px/f.`);
    // Can a ship parked at x 300 with every weapon maxed touch a hook invader before the hook reaches the ship's row?
    let gap = Infinity;
    for (let i = 0; i < hook.bandIn; i++) {
        const x = hook.xs[i], y = hook.ys[i];
        if (y < 0 || y >= NOSE_Y) continue;
        const up = NOSE_Y - y;
        const reach = Math.max(up * Math.tan(10 * DEG) + 5 + 30, up * Math.tan(10 * DEG) + W.laser.hitHalf + 30, W.electric.reachX, W.missile.window, up * Math.tan(Math.atan2(2, 7)) + MISSILE_HALF + 30);
        gap = Math.min(gap, Math.abs(x - 300) - reach);
    }
    console.log(`Parked at x 300, maxed: the closest any weapon gets to a hook invader before the band: ${f1(gap)} px of clearance (> 0: untouchable, so every hook costs a parked ship a life).`);

    console.log('\nPer level: loops, speeds, entry time, dodge margins');
    const dodgeRows = [];
    for (let L = 3; L <= 20; L++) {
        const v = HOOK_SPEED(L), notice = (hook.bandIn * PATH_STEP) / v;
        const busy = (hook.bandOut * PATH_STEP + 4 * TRAIN_GAP - hook.bandIn * PATH_STEP) / v;
        const childNeed = 45 + Math.ceil((FREE_FROM - SHIP_MIN) / SHIP_SPEED) + 20;
        dodgeRows.push([L, LOOPS_OF_LEVEL(L).join(' '), LOOP_COUNT(L), f1(PATH_SPEED(L)), f1(v), f1(notice / FPS), f1(busy / FPS), Math.round(notice - childNeed), f1(DIVE_INTERVAL_S(L)), f1(FLIGHT[L].entryS)]);
    }
    console.log(table(['L', 'loops rolled from', 'loops flown', 'path px/f', 'hook px/f', 'notice s', 'band busy s', 'child margin f (45 react + travel + 20)', 'dive every s', 'entry s (last row settled)'], dodgeRows));

    console.log('\nHit-rate factors, moving / static (1.00 = as good as a settled formation)');
    console.log(table(['L', 'entry bullet', 'entry missile', 'entry electric', 'entry laser', 'hold+dives bullet', 'hold+dives missile', 'hold+dives electric', 'hold+dives laser'], Array.from({ length: 18 }, (_, i) => {
        const L = i + 3, F = FLIGHT[L];
        return [L, ...FAMILIES.map(k => f2(F.entry[k])), ...FAMILIES.map(k => f2(F.hold[k]))];
    })));
    console.log(table(['path', 'bullet', 'missile', 'electric', 'laser', 'at level'], LOOP_IDS.map(id => {
        const L = id === 'circle' ? 3 : id === 'ellipse' ? 4 : id === 'snake' ? 5 : id === 'figure8' ? 6 : id === 'wide' ? 7 : 8;
        const P = FLIGHT[L].perLoop[id];
        return [id, f2(P.bullet), f2(P.missile), f2(P.electric), f2(P.laser), `L${L}`];
    })));

    // ---- the typical child, the ladder
    const typ = profile(LEARNERS.typical);
    const ref = typ.map(t => t.fp);
    const refParts = typ.map(t => t.parts);
    LADDER = fitLadder(ref, refParts);
    console.log('\nTypical child FP at level start (', RUNS, 'seeded runs)');
    console.log(table(['L', 'p10', 'median (FP_REF)', 'p90', 'x base', 'steps', 'all maxed %', 'entry h (typical mix)', 'hold h (typical mix)'], typ.map((t, i) => [i + 1, f1(t.p10), f1(t.fp), f1(t.p90), f1(t.fp / FP_BASE), t.steps, Math.round(100 * t.maxedShare), f2(mix(t.parts, hEntry(i + 1))), f2(mix(t.parts, hHold(i + 1)))])));

    console.log('\nLadder (HP fixed per type: A1 B2 C4 D3 E8 G16; bubble 2, big bubble 6). Target = typical FP x kappa x seconds at the moving hit rate.');
    console.log(table(['rung', 'waves', 'rows', 'enemies', 'types', 'bubbled', 'HP', 'HP target', 'x prev', 'note', 'rows top first, per wave'], LADDER.map((_, i) => {
        const r = i + 1, s = rungStats(r);
        return [r, s.waves, s.rows, s.count, s.types, s.shielded, s.hp, TARGETS[i] === null ? '-' : Math.round(TARGETS[i]), r > 1 ? f2(s.hp / rungStats(r - 1).hp) : '-', CAPPED.has(r) ? 'CAP' : FLOORED.has(r) ? 'MIN' : '', LADDER[i].map(w => w.join(' ')).join(' / ')];
    })));

    const fpMax = fp(MAXED);
    const doc = [];
    for (let L = 1; L <= 20; L++) {
        const pr = pressure(L), base = rungStats(L);
        const throwers = L >= 7 ? 10 : L >= 5 ? 5 : 0;
        const rNone = planRung(L, FP_BASE, ref[L - 1]), sNone = rungStats(rNone);
        const rMax = planRung(L, fpMax, ref[L - 1]), sMax = rungStats(rMax);
        // the typical reference child: FP_REF with the mean family mix of the typical runs
        const tTyp = base.waveHp.reduce((a, hp) => a + waveSeconds(hp, ref[L - 1], L, refParts[L - 1]), 0) + GAP_S * (base.waves - 1);
        doc.push([L, T_TARGET(L), `${base.count} / ${base.waves}w / ${base.rows}r`, base.shielded, base.types, base.hp,
            throwers ? `${throwers}/wave · ${pr.bombs} · ${pr.speed}${L >= 10 ? ' · aimed' : ''}` : '-', `${pr.sway} / ${pr.descend}`,
            L <= 2 ? 'static' : `${f1(PATH_SPEED(L))} / ${f1(HOOK_SPEED(L))} / ${f1(DIVE_INTERVAL_S(L))}`,
            L <= 2 ? '-' : `${f1(entrySeconds(L))} · ${f2(mix(refParts[L - 1], hEntry(L)))} · ${f2(mix(refParts[L - 1], hHold(L)))}`,
            Number.isFinite(reachSeconds(L, base.rows)) ? f1(reachSeconds(L, base.rows)) : '-',
            `${f1(FP_BASE)} · r${rNone} · ${sNone.hp} · ${f1(clearTime(L, rNone, BASE))}`,
            `${f1(ref[L - 1])} · ${f1(tTyp)}`,
            `${f1(fpMax)} · r${rMax} · ${sMax.count}/${sMax.shielded}b · ${sMax.hp} · ${f1(clearTime(L, rMax, MAXED))}`]);
    }
    console.log('\nDOC TABLE');
    console.log(table(['L', 'T s', 'enemies / waves / rows (rung L)', 'bubbled', 'types', 'HP', 'bombs: throwers · interval f · px/f', 'sway px/f / descent px', 'path / hook px/f / dive every s', 'entry s · h entry · h hold (typical)', 'hold s until the formation reaches the ship', 'none: FP · rung · HP · clear s', 'typical: FP · clear s', 'maxed: FP · rung · enemies/bubbled · HP · clear s'], doc));

    for (const name of ['weak', 'strong']) {
        const prof = profile(LEARNERS[name]);
        console.log(`\n${name} learner`, JSON.stringify(LEARNERS[name]));
        console.log(table(['L', 'FP', 'x typical', 'rung', 'HP', 'clear s', 'typical T'], [1, 3, 5, 8, 10, 12, 15, 20].map(L => {
            const p = prof[L - 1], f = p.fp, r = planRung(L, f, ref[L - 1]), s = rungStats(r);
            const t = s.waveHp.reduce((a, hp) => a + waveSeconds(hp, f, L, p.parts), 0) + GAP_S * (s.waves - 1);
            return [L, f1(f), f2(f / ref[L - 1]), `r${r}`, s.hp, f1(t), T_TARGET(L)];
        })));
    }

    const hits = Object.entries(HP).map(([t, hp]) => [t, hp, ...W.bullet.power.map(d => Math.ceil(hp / d - 1e-9))]);
    console.log('\nHits to kill (a bolt or a split pellet: both at the cannon power)');
    console.log(table(['type', 'HP', 'cannon 1', 'cannon 2', 'cannon 3', 'cannon 4', 'cannon 5'], hits));

    const typL8 = typ[7].medianLoad;
    const NAMED = {
        'base (cannon 1)': BASE,
        'typical L8 (median run)': Object.fromEntries(IDS.map(id => [id, typL8[id]])),
        'typical L8 (v2 named)': { cannon: 3, split: 0, pierce: 2, missile: 2, electric: 2, laser: 2 },
        'strong L8 (18 steps)': { cannon: 4, split: 2, pierce: 3, missile: 3, electric: 4, laser: 3 },
        maxed: MAXED,
    };
    console.log('\nNamed loadouts');
    console.log(table(['loadout', 'levels', 'steps', 'FP', 'x FP_REF[8]', 'rung at L8', 'HP', 'clear s at L8'], Object.entries(NAMED).map(([name, Ld]) => {
        const f = fp(Ld), r = planRung(8, f, ref[7]), st = rungStats(r);
        return [name, JSON.stringify(Ld).replace(/"/g, ''), IDS.reduce((a, id) => a + Ld[id], 0) - 1, f2(f), f2(f / ref[7]), 'r' + r, st.hp, f1(clearTime(8, r, Ld))];
    })));
    console.log('Base cannon at L3 (discounted rung):', `r${planRung(3, FP_BASE, ref[2])}`, f1(clearTime(3, planRung(3, FP_BASE, ref[2]), BASE)), 's');
    console.log('FP_REF table (median, 1 decimal):', JSON.stringify(ref.map(x => Math.round(x * 10) / 10)));
    console.log('SPLIT_INTERVAL', JSON.stringify(SPLIT_INTERVAL), 'LASER_SHARES', JSON.stringify([1, 2, 3, 4, 5, 6].map(laserShare)));
    console.log('BULLET_HITS[n][k]', JSON.stringify([1, 2, 3, 4, 5, 6].map(n => [0, 1, 2, 3].map(k => round01(bulletHits(n, k))))));
    console.log('LASER_HITS[n]', JSON.stringify([1, 2, 3, 4, 5, 6].map(n => round01(laserHits(n)))), 'ELECTRIC_STRUCK[j]', JSON.stringify([0, 1, 2, 3, 4, 5].map(j => round01(electricHits(j)))));
    console.log('MISSILE_UNITS[m][aim]', JSON.stringify([1, 2, 3, 4, 5].map(m => [round01(missileUnits(m, false)), round01(missileUnits(m, true))])));
    console.log('HIT_RATE_ENTRY[L3..L20] (typical mix)', JSON.stringify(Array.from({ length: 18 }, (_, i) => round01(mix(refParts[i + 2], hEntry(i + 3))))));
    console.log('HIT_RATE_HOLD[L3..L20] (typical mix)', JSON.stringify(Array.from({ length: 18 }, (_, i) => round01(mix(refParts[i + 2], hHold(i + 3))))));
    console.log('Drop rate per kill (carriers / enemies, typical rung):', Array.from({ length: 20 }, (_, i) => { const L = i + 1, st = rungStats(planRung(L, ref[i], ref[i])); return 'L' + L + ' ' + CARRIERS(L) + '/' + st.count; }).join(', '));

    const bulletLife = Math.ceil((NOSE_Y + 24) / 12);
    const worstBullets = Math.max(...[1, 2, 3, 4, 5, 6].map(n => Math.ceil(bulletLife / SPLIT_INTERVAL[n - 1]) * n));
    console.log(`\nWorst case: bullets in flight <= ${worstBullets} (life ${bulletLife} f),`
        + ` missiles <= ${Math.ceil(Math.ceil(760 / W.missile.speed) / W.missile.interval) * 5}, beams 6 (ttl ${W.laser.ttl} of ${W.laser.interval}), arcs <= 6`);
}
main();
```

## Appendix B: the model's output (`node balance-v3.mjs`)

With the WP5 calibration (`H_SCALE` in Appendix A). The ladder it prints is `ladder.ts`.

```text
MODEL v3: no base tier, split +0.25x per part (full-power pellets, slower volley), pierce 3, weak discount, star capsule, flight paths from L3

Geometry (4/5-row blend): bullet hits per volley n parts x pierce k
| n\k | k0   | k1   | k2   | k3    |
|-----|------|------|------|-------|
| 1   | 1.00 | 1.78 | 2.33 | 2.66  |
| 2   | 2.00 | 3.56 | 4.66 | 5.31  |
| 3   | 2.32 | 3.97 | 4.96 | 5.45  |
| 4   | 3.12 | 5.17 | 6.36 | 7.00  |
| 5   | 3.56 | 6.15 | 7.56 | 8.09  |
| 6   | 4.32 | 7.38 | 9.29 | 10.18 |
| parts | volley interval f | floor-bound | parts worth x (k0) | parts worth x (k3) | laser hits/pulse | laser share | beams worth x | laser beam width at W20 |
|-------|-------------------|-------------|--------------------|--------------------|------------------|-------------|---------------|-------------------------|
| 1     | 18                |             | 1.00               | 1.00               | 2.76             | 1.00        | 1.00          | 20                      |
| 2     | 24                |             | 1.50               | 1.50               | 5.52             | 0.63        | 1.26          | 13                      |
| 3     | 24                |             | 1.74               | 1.54               | 6.18             | 0.67        | 1.50          | 13                      |
| 4     | 28                |             | 2.00               | 1.69               | 7.52             | 0.64        | 1.75          | 13                      |
| 5     | 28                |             | 2.29               | 1.96               | 8.87             | 0.62        | 1.99          | 12                      |
| 6     | 31                |             | 2.51               | 2.22               | 10.66            | 0.58        | 2.24          | 12                      |
| jumps | electric struck |
|-------|-----------------|
| 0     | 1.00            |
| 1     | 1.91            |
| 2     | 2.74            |
| 3     | 3.49            |
| 4     | 4.16            |
| 5     | 4.77            |
| missiles | units unguided | units aim |
|----------|----------------|-----------|
| 1        | 1.79           | 1.66      |
| 2        | 2.35           | 3.66      |
| 3        | 4.14           | 5.77      |
| 4        | 4.84           | 7.95      |
| 5        | 6.90           | 10.10     |

Step contributions. 39 upgrades. FP base 3.33, maxed 119.94 (36.0x) {"bullet":78.79,"missile":10.78,"electric":14.3,"laser":16.07}
| weapon   | level | track  | FP (this + cannon 1) | step from base | this step inside maxed |
|----------|-------|--------|----------------------|----------------|------------------------|
| cannon   | 2     | main 2 | 5.00                 | +1.67          | +9.85                  |
| cannon   | 3     | main 3 | 6.67                 | +1.67          | +9.85                  |
| cannon   | 4     | main 4 | 10.00                | +3.33          | +19.70                 |
| cannon   | 5     | main 5 | 13.33                | +3.33          | +19.70                 |
| split    | 1     | main 1 | 4.99                 | +1.66          | +17.61                 |
| split    | 2     | main 2 | 5.79                 | +0.80          | +1.44                  |
| split    | 3     | main 3 | 6.67                 | +0.88          | +5.52                  |
| split    | 4     | main 4 | 7.63                 | +0.96          | +9.30                  |
| split    | 5     | main 5 | 8.36                 | +0.73          | +9.45                  |
| pierce   | 1     | main 1 | 5.94                 | +2.60          | +23.68                 |
| pierce   | 2     | main 2 | 7.78                 | +1.84          | +14.82                 |
| pierce   | 3     | main 3 | 8.87                 | +1.08          | +6.84                  |
| missile  | 1     | main 1 | 5.72                 | +2.39          | +2.39                  |
| missile  | 2     | main 2 | 6.31                 | +0.58          | +0.58                  |
| missile  | 3     | sub 1  | 7.97                 | +1.66          | +1.66                  |
| missile  | 4     | main 3 | 10.26                | +2.29          | +2.29                  |
| missile  | 5     | sub 2  | 10.26                | +0.00          | +0.00                  |
| missile  | 6     | main 4 | 12.34                | +2.08          | +2.08                  |
| missile  | 7     | main 5 | 14.11                | +1.77          | +1.77                  |
| electric | 1     | main 1 | 4.33                 | +1.00          | +1.00                  |
| electric | 2     | sub 1  | 5.25                 | +0.91          | +0.91                  |
| electric | 3     | main 2 | 6.20                 | +0.96          | +0.96                  |
| electric | 4     | sub 2  | 7.45                 | +1.25          | +1.25                  |
| electric | 5     | main 3 | 8.82                 | +1.37          | +1.37                  |
| electric | 6     | sub 3  | 10.31                | +1.49          | +1.49                  |
| electric | 7     | main 4 | 12.06                | +1.74          | +1.74                  |
| electric | 8     | sub 4  | 13.74                | +1.69          | +1.69                  |
| electric | 9     | main 5 | 15.82                | +2.08          | +2.08                  |
| electric | 10    | sub 5  | 17.63                | +1.81          | +1.81                  |
| laser    | 1     | main 1 | 6.09                 | +2.76          | +2.76                  |
| laser    | 2     | main 2 | 7.20                 | +1.10          | +1.10                  |
| laser    | 3     | sub 1  | 8.20                 | +1.00          | +1.00                  |
| laser    | 4     | main 3 | 9.59                 | +1.39          | +1.39                  |
| laser    | 5     | sub 2  | 10.79                | +1.20          | +1.20                  |
| laser    | 6     | main 4 | 12.45                | +1.66          | +1.66                  |
| laser    | 7     | sub 3  | 13.93                | +1.48          | +1.48                  |
| laser    | 8     | main 5 | 15.85                | +1.93          | +1.93                  |
| laser    | 9     | sub 4  | 17.63                | +1.78          | +1.78                  |
| laser    | 10    | sub 5  | 19.40                | +1.77          | +1.77                  |

Path library (left-handed tables; the mirrored row uses x -> 600 - x)
| path    | samples | entry px | loop px | max y on screen | max x | off-screen share of loop | band in/out px |
|---------|---------|----------|---------|-----------------|-------|--------------------------|----------------|
| circle  | 525     | 358      | 690     | 350             | 410   | 0.00                     | -              |
| ellipse | 652     | 358      | 944     | 310             | 500   | 0.00                     | -              |
| snake   | 714     | 256      | 1170    | 320             | 500   | 0.00                     | -              |
| figure8 | 748     | 392      | 1102    | 310             | 500   | 0.00                     | -              |
| wide    | 895     | 358      | 1430    | 270             | 640   | 0.15                     | -              |
| loops   | 743     | 0        | 1484    | 245             | 676   | 0.16                     | -              |
| hook    | 650     | 0        | 1298    | 700             | 330   | 0.05                     | 710/1040       |
Hook: notice from lock to the first invader in the band = 710 px of path; the band is busy until 1296 px (train of 5, gap 64).
Free lane for the ship centre: 390..556 px from the hook's wall (166 px). Worst dodge: from x 44 to 390 = 346 px = 58 frames at 6 px/f.
Parked at x 300, maxed: the closest any weapon gets to a hook invader before the band: 23.4 px of clearance (> 0: untouchable, so every hook costs a parked ship a life).

Per level: loops, speeds, entry time, dodge margins
| L  | loops rolled from                       | loops flown | path px/f | hook px/f | notice s | band busy s | child margin f (45 react + travel + 20) | dive every s | entry s (last row settled) |
|----|-----------------------------------------|-------------|-----------|-----------|----------|-------------|-----------------------------------------|--------------|----------------------------|
| 3  | circle                                  | 1           | 2.6       | 3.0       | 3.9      | 3.3         | 114                                     | 11.0         | 10.7                       |
| 4  | circle ellipse                          | 1           | 2.7       | 3.1       | 3.8      | 3.2         | 106                                     | 10.6         | 11.1                       |
| 5  | ellipse snake                           | 1           | 2.8       | 3.2       | 3.7      | 3.1         | 99                                      | 10.2         | 11.9                       |
| 6  | snake figure8                           | 1           | 2.9       | 3.3       | 3.6      | 3.0         | 92                                      | 9.8          | 12.2                       |
| 7  | figure8 wide                            | 1           | 3.0       | 3.4       | 3.5      | 2.9         | 86                                      | 9.4          | 12.8                       |
| 8  | wide loops                              | 1           | 3.1       | 3.5       | 3.4      | 2.8         | 80                                      | 9.0          | 12.5                       |
| 9  | circle ellipse snake figure8 wide loops | 1           | 3.2       | 3.6       | 3.3      | 2.7         | 74                                      | 8.6          | 11.1                       |
| 10 | circle ellipse snake figure8 wide loops | 2           | 3.3       | 3.7       | 3.2      | 2.6         | 69                                      | 8.2          | 15.3                       |
| 11 | circle ellipse snake figure8 wide loops | 2           | 3.4       | 3.8       | 3.1      | 2.6         | 64                                      | 7.8          | 14.9                       |
| 12 | circle ellipse snake figure8 wide loops | 2           | 3.5       | 3.9       | 3.0      | 2.5         | 59                                      | 7.4          | 14.5                       |
| 13 | circle ellipse snake figure8 wide loops | 2           | 3.6       | 4.0       | 3.0      | 2.4         | 55                                      | 7.0          | 14.2                       |
| 14 | circle ellipse snake figure8 wide loops | 2           | 3.7       | 4.1       | 2.9      | 2.4         | 50                                      | 6.6          | 13.9                       |
| 15 | circle ellipse snake figure8 wide loops | 2           | 3.8       | 4.2       | 2.8      | 2.3         | 46                                      | 6.2          | 13.6                       |
| 16 | circle ellipse snake figure8 wide loops | 2           | 3.9       | 4.3       | 2.8      | 2.3         | 42                                      | 5.8          | 13.3                       |
| 17 | circle ellipse snake figure8 wide loops | 2           | 4.0       | 4.4       | 2.7      | 2.2         | 38                                      | 5.4          | 13.0                       |
| 18 | circle ellipse snake figure8 wide loops | 2           | 4.0       | 4.5       | 2.6      | 2.2         | 35                                      | 5.0          | 13.0                       |
| 19 | circle ellipse snake figure8 wide loops | 2           | 4.0       | 4.5       | 2.6      | 2.2         | 35                                      | 5.0          | 13.0                       |
| 20 | circle ellipse snake figure8 wide loops | 2           | 4.0       | 4.5       | 2.6      | 2.2         | 35                                      | 5.0          | 13.0                       |

Hit-rate factors, moving / static (1.00 = as good as a settled formation)
| L  | entry bullet | entry missile | entry electric | entry laser | hold+dives bullet | hold+dives missile | hold+dives electric | hold+dives laser |
|----|--------------|---------------|----------------|-------------|-------------------|--------------------|---------------------|------------------|
| 3  | 0.57         | 1.00          | 0.82           | 0.36        | 0.83              | 0.99               | 1.00                | 0.80             |
| 4  | 0.74         | 0.87          | 0.84           | 0.51        | 0.84              | 0.99               | 1.00                | 0.77             |
| 5  | 0.92         | 0.94          | 0.82           | 0.59        | 0.86              | 0.99               | 1.00                | 0.78             |
| 6  | 0.90         | 0.94          | 0.83           | 0.56        | 0.87              | 0.98               | 1.00                | 0.78             |
| 7  | 0.66         | 0.61          | 0.63           | 0.35        | 0.65              | 0.73               | 0.74                | 0.58             |
| 8  | 0.51         | 0.46          | 0.51           | 0.27        | 0.53              | 0.60               | 0.61                | 0.49             |
| 9  | 0.86         | 0.84          | 0.84           | 0.47        | 0.91              | 0.99               | 1.00                | 0.82             |
| 10 | 0.91         | 0.95          | 0.84           | 0.53        | 0.92              | 1.00               | 1.00                | 0.82             |
| 11 | 0.92         | 0.92          | 0.84           | 0.54        | 0.91              | 0.99               | 0.99                | 0.80             |
| 12 | 0.75         | 0.74          | 0.71           | 0.45        | 0.75              | 0.81               | 0.82                | 0.64             |
| 13 | 1.00         | 0.95          | 0.87           | 0.56        | 0.94              | 1.00               | 0.99                | 0.79             |
| 14 | 1.00         | 0.92          | 0.85           | 0.58        | 0.92              | 0.98               | 1.00                | 0.81             |
| 15 | 1.00         | 0.88          | 0.86           | 0.60        | 1.00              | 0.99               | 1.00                | 0.82             |
| 16 | 1.00         | 0.89          | 0.85           | 0.63        | 0.98              | 1.00               | 1.00                | 0.83             |
| 17 | 0.83         | 0.73          | 0.70           | 0.56        | 0.83              | 0.82               | 0.82                | 0.68             |
| 18 | 0.84         | 0.74          | 0.71           | 0.62        | 0.84              | 0.84               | 0.84                | 0.70             |
| 19 | 0.72         | 0.64          | 0.61           | 0.53        | 0.72              | 0.71               | 0.72                | 0.60             |
| 20 | 0.73         | 0.65          | 0.62           | 0.58        | 0.73              | 0.73               | 0.73                | 0.63             |
| path    | bullet | missile | electric | laser | at level |
|---------|--------|---------|----------|-------|----------|
| circle  | 0.57   | 1.00    | 0.82     | 0.36  | L3       |
| ellipse | 0.89   | 0.88    | 0.85     | 0.56  | L4       |
| snake   | 0.92   | 1.00    | 0.82     | 0.63  | L5       |
| figure8 | 0.89   | 1.00    | 0.84     | 0.58  | L6       |
| wide    | 0.91   | 0.77    | 0.84     | 0.40  | L7       |
| loops   | 0.78   | 0.88    | 0.79     | 0.43  | L8       |

Typical child FP at level start ( 1500 seeded runs)
| L  | p10  | median (FP_REF) | p90   | x base | steps | all maxed % | entry h (typical mix) | hold h (typical mix) |
|----|------|-----------------|-------|--------|-------|-------------|-----------------------|----------------------|
| 1  | 3.3  | 3.3             | 3.3   | 1.0    | 0     | 0           | 1.00                  | 1.00                 |
| 2  | 3.3  | 5.2             | 7.7   | 1.6    | 1     | 0           | 1.00                  | 1.00                 |
| 3  | 3.3  | 6.9             | 10.1  | 2.1    | 2     | 0           | 0.60                  | 0.85                 |
| 4  | 5.7  | 8.8             | 13.0  | 2.6    | 3     | 0           | 0.73                  | 0.86                 |
| 5  | 6.7  | 10.8            | 15.8  | 3.2    | 4     | 0           | 0.87                  | 0.87                 |
| 6  | 9.3  | 14.5            | 21.6  | 4.4    | 6     | 0           | 0.85                  | 0.88                 |
| 7  | 12.1 | 18.5            | 27.9  | 5.6    | 7     | 0           | 0.61                  | 0.66                 |
| 8  | 14.6 | 23.0            | 35.8  | 6.9    | 9     | 0           | 0.47                  | 0.54                 |
| 9  | 17.8 | 27.7            | 45.7  | 8.3    | 11    | 0           | 0.81                  | 0.91                 |
| 10 | 21.1 | 32.4            | 54.9  | 9.7    | 13    | 0           | 0.86                  | 0.92                 |
| 11 | 24.2 | 37.6            | 65.6  | 11.3   | 15    | 0           | 0.87                  | 0.91                 |
| 12 | 27.8 | 43.6            | 72.7  | 13.1   | 17    | 0           | 0.71                  | 0.75                 |
| 13 | 31.7 | 51.1            | 83.1  | 15.3   | 19    | 0           | 0.94                  | 0.94                 |
| 14 | 36.6 | 59.1            | 92.1  | 17.7   | 21    | 0           | 0.94                  | 0.92                 |
| 15 | 40.5 | 69.8            | 96.7  | 20.9   | 22    | 0           | 0.94                  | 0.98                 |
| 16 | 45.0 | 77.0            | 101.3 | 23.1   | 24    | 0           | 0.94                  | 0.97                 |
| 17 | 50.7 | 85.5            | 105.7 | 25.7   | 26    | 0           | 0.78                  | 0.81                 |
| 18 | 56.0 | 93.6            | 110.1 | 28.1   | 28    | 1           | 0.80                  | 0.82                 |
| 19 | 62.4 | 100.1           | 114.3 | 30.0   | 30    | 4           | 0.68                  | 0.71                 |
| 20 | 70.7 | 104.5           | 118.1 | 31.4   | 32    | 8           | 0.70                  | 0.72                 |

Ladder (HP fixed per type: A1 B2 C4 D3 E8 G16; bubble 2, big bubble 6). Target = typical FP x kappa x seconds at the moving hit rate.
| rung | waves | rows | enemies | types | bubbled | HP   | HP target | x prev | note | rows top first, per wave                                                                                                          |
|------|-------|------|---------|-------|---------|------|-----------|--------|------|-----------------------------------------------------------------------------------------------------------------------------------|
| 1    | 1     | 4    | 20      | AB    | 0       | 30   | 28        | -      |      | B B A A                                                                                                                           |
| 2    | 2     | 4    | 40      | AB    | 0       | 50   | 46        | 1.67   |      | B A A A / B A A A                                                                                                                 |
| 3    | 1     | 4    | 20      | BC    | 0       | 60   | 53        | 1.20   |      | C C B B                                                                                                                           |
| 4    | 2     | 4    | 40      | ABC   | 0       | 75   | 74        | 1.25   |      | C B A A / B B B A                                                                                                                 |
| 5    | 2     | 4    | 40      | BCD   | 0       | 130  | 122       | 1.73   |      | D C C B / D C C B                                                                                                                 |
| 6    | 2     | 4    | 40      | CDE   | 0       | 190  | 178       | 1.46   |      | D E C C / D E C C                                                                                                                 |
| 7    | 3     | 4    | 60      | BCDE  | 10      | 205  | 165       | 1.08   | MIN  | D E B B / D+1 C B B / D+1 C B B                                                                                                   |
| 8    | 3     | 4    | 60      | BCDE  | 15      | 215  | 175       | 1.05   | MIN  | D E B B / D+1 C+1 B B / D+1 C B B                                                                                                 |
| 9    | 3     | 5    | 75      | BCDE  | 55      | 395  | 391       | 1.84   |      | D+1 E+1 C+1 C B / D+1 C+1 C+1 C+1 C / D+1 C+1 C+1 C+1 B                                                                           |
| 10   | 3     | 5    | 75      | CDEG  | 75      | 535  | 530       | 1.35   |      | D+1 G+1 C+1 C+1 C+1 / D+1 E+1 C+1 C+1 C+1 / D+1 E+1 C+1 C+1 C+1                                                                   |
| 11   | 3     | 5    | 75      | CDEG  | 75      | 675  | 662       | 1.26   |      | D+1 G+1 E+1 C+1 C+1 / D+1 E+1 E+1 E+1 E+1 / D+1 E+1 E+1 E+1 E+1                                                                   |
| 12   | 4     | 5    | 100     | CDEG  | 100     | 720  | 641       | 1.07   | MIN  | D+1 G+1 C+1 C+1 C+1 / D+2 E+1 C+1 C+1 C+1 / D+2 C+1 C+1 C+1 C+1 / D+2 C+1 C+1 C+1 C+1                                             |
| 13   | 4     | 5    | 100     | CDEG  | 100     | 1060 | 1055      | 1.47   |      | D+2 G+2 E+1 C+1 C+1 / D+2 E+2 E+2 E+1 C+1 / D+2 E+2 E+2 E+1 C+1 / D+2 E+2 E+2 E+1 C+1                                             |
| 14   | 4     | 5    | 100     | DEG   | 100     | 1320 | 1301      | 1.25   |      | D+2 G+2 E+2 E+2 E+1 / D+2 E+2 E+2 E+2 E+2 / D+2 E+2 E+2 E+2 E+2 / D+2 E+2 E+2 E+2 E+2                                             |
| 15   | 4     | 5    | 100     | DEG   | 100     | 1660 | 1625      | 1.26   |      | D+2 G+2 G+2 G+2 E+2 / D+2 G+2 G+2 E+2 E+2 / D+2 G+2 G+2 E+2 E+2 / D+2 G+2 G+2 E+2 E+2                                             |
| 16   | 4     | 5    | 100     | DEG   | 100     | 1820 | 1798      | 1.10   |      | D+2 G+2 G+2 G+2 G+2 / D+2 G+2 G+2 G+2 E+2 / D+2 G+2 G+2 G+2 E+2 / D+2 G+2 G+2 G+2 E+2                                             |
| 17   | 5     | 5    | 125     | DEG   | 125     | 1905 | 1590      | 1.05   | MIN  | D+2 G+2 G+2 E+2 E+2 / D+2 G+2 G+2 E+2 E+2 / D+2 G+2 E+2 E+2 E+2 / D+2 G+2 E+2 E+2 E+2 / D+2 G+2 E+2 E+2 E+2                       |
| 18   | 5     | 5    | 125     | DEG   | 125     | 1985 | 1772      | 1.04   | MIN  | D+2 G+2 G+2 E+2 E+2 / D+2 G+2 G+2 E+2 E+2 / D+2 G+2 G+2 E+2 E+2 / D+2 G+2 G+2 E+2 E+2 / D+2 G+2 E+2 E+2 E+2                       |
| 19   | 6     | 5    | 150     | DEG   | 150     | 2070 | 1552      | 1.04   | MIN  | D+2 G+2 E+2 E+2 E+2 / D+2 G+2 E+2 E+2 E+2 / D+2 G+2 E+2 E+2 E+2 / D+2 E+2 E+2 E+2 E+2 / D+2 E+2 E+2 E+2 E+2 / D+2 E+2 E+2 E+2 E+2 |
| 20   | 6     | 5    | 150     | DEG   | 150     | 2190 | 1659      | 1.06   | MIN  | D+2 G+2 E+2 E+2 E+2 / D+2 G+2 E+2 E+2 E+2 / D+2 G+2 E+2 E+2 E+2 / D+2 G+2 E+2 E+2 E+2 / D+2 G+2 E+2 E+2 E+2 / D+2 G+2 E+2 E+2 E+2 |
| 21   | 6     | 5    | 150     | DEG   | 150     | 2390 | -         | 1.09   |      | D+2 G+2 G+2 E+2 E+2 / D+2 G+2 G+2 E+2 E+2 / D+2 G+2 G+2 E+2 E+2 / D+2 G+2 G+2 E+2 E+2 / D+2 G+2 G+2 E+2 E+2 / D+2 G+2 E+2 E+2 E+2 |
| 22   | 6     | 5    | 150     | DEG   | 150     | 2590 | -         | 1.08   |      | D+2 G+2 G+2 G+2 E+2 / D+2 G+2 G+2 G+2 E+2 / D+2 G+2 G+2 G+2 E+2 / D+2 G+2 G+2 G+2 E+2 / D+2 G+2 G+2 E+2 E+2 / D+2 G+2 G+2 E+2 E+2 |
| 23   | 6     | 5    | 150     | DEG   | 150     | 2830 | -         | 1.09   |      | D+2 G+2 G+2 G+2 G+2 / D+2 G+2 G+2 G+2 G+2 / D+2 G+2 G+2 G+2 G+2 / D+2 G+2 G+2 G+2 G+2 / D+2 G+2 G+2 G+2 E+2 / D+2 G+2 G+2 G+2 E+2 |
| 24   | 6     | 5    | 150     | DG    | 150     | 2910 | -         | 1.03   | CAP  | D+2 G+2 G+2 G+2 G+2 / D+2 G+2 G+2 G+2 G+2 / D+2 G+2 G+2 G+2 G+2 / D+2 G+2 G+2 G+2 G+2 / D+2 G+2 G+2 G+2 G+2 / D+2 G+2 G+2 G+2 G+2 |
| 25   | 6     | 5    | 150     | DG    | 150     | 2910 | -         | 1.00   | CAP  | D+2 G+2 G+2 G+2 G+2 / D+2 G+2 G+2 G+2 G+2 / D+2 G+2 G+2 G+2 G+2 / D+2 G+2 G+2 G+2 G+2 / D+2 G+2 G+2 G+2 G+2 / D+2 G+2 G+2 G+2 G+2 |
| 26   | 6     | 5    | 150     | DG    | 150     | 2910 | -         | 1.00   | CAP  | D+2 G+2 G+2 G+2 G+2 / D+2 G+2 G+2 G+2 G+2 / D+2 G+2 G+2 G+2 G+2 / D+2 G+2 G+2 G+2 G+2 / D+2 G+2 G+2 G+2 G+2 / D+2 G+2 G+2 G+2 G+2 |

DOC TABLE
| L  | T s | enemies / waves / rows (rung L) | bubbled | types | HP   | bombs: throwers · interval f · px/f | sway px/f / descent px | path / hook px/f / dive every s | entry s · h entry · h hold (typical) | hold s until the formation reaches the ship | none: FP · rung · HP · clear s | typical: FP · clear s | maxed: FP · rung · enemies/bubbled · HP · clear s |
|----|-----|---------------------------------|---------|-------|------|-------------------------------------|------------------------|---------------------------------|--------------------------------------|---------------------------------------------|--------------------------------|-----------------------|---------------------------------------------------|
| 1  | 12  | 20 / 1w / 4r                    | 0       | AB    | 30   | -                                   | 0.00 / 0               | static                          | -                                    | -                                           | 3.3 · r1 · 30 · 12.9           | 3.3 · 12.9            | 119.9 · r5 · 40/0b · 130 · 3.0                    |
| 2  | 14  | 40 / 2w / 4r                    | 0       | AB    | 50   | -                                   | 0.00 / 0               | static                          | -                                    | -                                           | 3.3 · r2 · 50 · 22.9           | 5.2 · 15.1            | 119.9 · r8 · 60/15b · 215 · 5.6                   |
| 3  | 16  | 20 / 1w / 4r                    | 0       | BC    | 60   | -                                   | 0.40 / 0               | 2.6 / 3.0 / 11.0                | 10.7 · 0.60 · 0.85                   | -                                           | 3.3 · r2 · 50 · 34.1           | 6.9 · 17.6            | 119.9 · r8 · 60/15b · 215 · 7.2                   |
| 4  | 18  | 40 / 2w / 4r                    | 0       | ABC   | 75   | -                                   | 0.70 / 0               | 2.7 / 3.1 / 10.6                | 11.1 · 0.73 · 0.86                   | -                                           | 3.3 · r2 · 50 · 29.7           | 8.8 · 18.2            | 119.9 · r8 · 60/15b · 215 · 6.5                   |
| 5  | 20  | 40 / 2w / 4r                    | 0       | BCD   | 130  | 5/wave · 240-420 · 2.2              | 0.80 / 0               | 2.8 / 3.2 / 10.2                | 11.9 · 0.87 · 0.87                   | -                                           | 3.3 · r4 · 75 · 37.1           | 10.8 · 21.2           | 119.9 · r9 · 75/55b · 395 · 8.4                   |
| 6  | 22  | 40 / 2w / 4r                    | 0       | CDE   | 190  | 5/wave · 204-357 · 2.4              | 0.86 / 16              | 2.9 / 3.3 / 9.8                 | 12.2 · 0.85 · 0.88                   | 32.6                                        | 3.3 · r4 · 75 · 37.4           | 14.5 · 23.4           | 119.9 · r10 · 75/75b · 535 · 10.5                 |
| 7  | 24  | 60 / 3w / 4r                    | 10      | BCDE  | 205  | 10/wave · 173-303 · 2.5             | 0.92 / 20              | 3.0 / 3.4 / 9.4                 | 12.8 · 0.61 · 0.66                   | 23.9                                        | 3.3 · r5 · 130 · 86.9          | 18.5 · 29.0           | 119.9 · r9 · 75/55b · 395 · 10.7                  |
| 8  | 26  | 60 / 3w / 4r                    | 15      | BCDE  | 215  | 10/wave · 147-258 · 2.7             | 0.98 / 20              | 3.1 / 3.5 / 9.0                 | 12.5 · 0.47 · 0.54                   | 22.4                                        | 3.3 · r6 · 190 · 155.2         | 23.0 · 31.3           | 119.9 · r9 · 75/55b · 395 · 12.9                  |
| 9  | 28  | 75 / 3w / 5r                    | 55      | BCDE  | 395  | 10/wave · 125-219 · 2.8             | 1.04 / 20              | 3.2 / 3.6 / 8.6                 | 11.1 · 0.81 · 0.91                   | 19.2                                        | 3.3 · r7 · 205 · 101.6         | 27.7 · 28.3           | 119.9 · r12 · 100/100b · 720 · 15.2               |
| 10 | 30  | 75 / 3w / 5r                    | 75      | CDEG  | 535  | 10/wave · 106-186 · 3.0 · aimed     | 1.10 / 20              | 3.3 / 3.7 / 8.2                 | 15.3 · 0.86 · 0.92                   | 18.2                                        | 3.3 · r8 · 215 · 103.7         | 32.4 · 30.2           | 119.9 · r12 · 100/100b · 720 · 14.5               |
| 11 | 32  | 75 / 3w / 5r                    | 75      | CDEG  | 675  | 10/wave · 91-158 · 3.1 · aimed      | 1.16 / 20              | 3.4 / 3.8 / 7.8                 | 14.9 · 0.87 · 0.91                   | 17.2                                        | 3.3 · r9 · 395 · 188.9         | 37.6 · 32.6           | 119.9 · r13 · 100/100b · 1060 · 19.3              |
| 12 | 34  | 100 / 4w / 5r                   | 100     | CDEG  | 720  | 10/wave · 77-135 · 3.3 · aimed      | 1.22 / 20              | 3.5 / 3.9 / 7.4                 | 14.5 · 0.71 · 0.75                   | 16.4                                        | 3.3 · r10 · 535 · 308.2        | 43.6 · 37.6           | 119.9 · r13 · 100/100b · 1060 · 22.5              |
| 13 | 36  | 100 / 4w / 5r                   | 100     | CDEG  | 1060 | 10/wave · 65-114 · 3.4 · aimed      | 1.28 / 20              | 3.6 / 4.0 / 7.0                 | 14.2 · 0.94 · 0.94                   | 15.6                                        | 3.3 · r11 · 675 · 307.4        | 51.1 · 36.2           | 119.9 · r14 · 100/100b · 1320 · 21.6              |
| 14 | 38  | 100 / 4w / 5r                   | 100     | DEG   | 1320 | 10/wave · 60-97 · 3.5 · aimed       | 1.34 / 20              | 3.7 / 4.1 / 6.6                 | 13.9 · 0.94 · 0.92                   | 14.9                                        | 3.3 · r12 · 720 · 335.0        | 59.1 · 38.5           | 119.9 · r16 · 100/100b · 1820 · 28.1              |
| 15 | 40  | 100 / 4w / 5r                   | 100     | DEG   | 1660 | 10/wave · 60-90 · 3.7 · aimed       | 1.40 / 20              | 3.8 / 4.2 / 6.2                 | 13.6 · 0.94 · 0.98                   | 14.3                                        | 3.3 · r13 · 1060 · 458.8       | 69.8 · 40.8           | 119.9 · r19 · 150/150b · 2070 · 34.4              |
| 16 | 40  | 100 / 4w / 5r                   | 100     | DEG   | 1820 | 10/wave · 60-90 · 3.9 · aimed       | 1.46 / 20              | 3.9 / 4.3 / 5.8                 | 13.3 · 0.94 · 0.97                   | 13.7                                        | 3.3 · r14 · 1320 · 579.7       | 77.0 · 40.4           | 119.9 · r20 · 150/150b · 2190 · 35.8              |
| 17 | 40  | 125 / 5w / 5r                   | 125     | DEG   | 1905 | 10/wave · 60-90 · 4.0 · aimed       | 1.52 / 20              | 4.0 / 4.4 / 5.4                 | 13.0 · 0.78 · 0.81                   | 13.2                                        | 3.3 · r15 · 1660 · 864.8       | 85.5 · 46.7           | 119.9 · r20 · 150/150b · 2190 · 41.5              |
| 18 | 40  | 125 / 5w / 5r                   | 125     | DEG   | 1985 | 10/wave · 60-90 · 4.2 · aimed       | 1.58 / 20              | 4.0 / 4.5 / 5.0                 | 13.0 · 0.80 · 0.82                   | 12.7                                        | 3.3 · r16 · 1820 · 935.3       | 93.6 · 44.1           | 119.9 · r20 · 150/150b · 2190 · 40.7              |
| 19 | 40  | 150 / 6w / 5r                   | 150     | DEG   | 2070 | 10/wave · 60-90 · 4.3 · aimed       | 1.64 / 20              | 4.0 / 4.5 / 5.0                 | 13.0 · 0.68 · 0.71                   | 12.2                                        | 3.3 · r17 · 1905 · 1141.5      | 100.1 · 50.9          | 119.9 · r20 · 150/150b · 2190 · 46.3              |
| 20 | 40  | 150 / 6w / 5r                   | 150     | DEG   | 2190 | 10/wave · 60-90 · 4.5 · aimed       | 1.70 / 20              | 4.0 / 4.5 / 5.0                 | 13.0 · 0.70 · 0.72                   | 11.8                                        | 3.3 · r18 · 1985 · 1166.6      | 104.5 · 50.4          | 119.9 · r20 · 150/150b · 2190 · 45.2              |

weak learner {"first":0.6,"other":0.55,"catch":0.75}
| L  | FP   | x typical | rung | HP   | clear s | typical T |
|----|------|-----------|------|------|---------|-----------|
| 1  | 3.3  | 1.00      | r1   | 30   | 12.9    | 12        |
| 3  | 4.3  | 0.62      | r3   | 60   | 26.6    | 16        |
| 5  | 6.0  | 0.55      | r4   | 75   | 21.8    | 20        |
| 8  | 10.6 | 0.46      | r6   | 190  | 52.3    | 26        |
| 10 | 13.8 | 0.43      | r9   | 395  | 50.6    | 30        |
| 12 | 17.1 | 0.39      | r10  | 535  | 65.5    | 34        |
| 15 | 22.4 | 0.32      | r13  | 1060 | 76.8    | 40        |
| 20 | 32.1 | 0.31      | r18  | 1985 | 130.5   | 40        |

strong learner {"first":0.95,"other":0.9,"catch":0.92}
| L  | FP    | x typical | rung | HP   | clear s | typical T |
|----|-------|-----------|------|------|---------|-----------|
| 1  | 3.3   | 1.00      | r1   | 30   | 12.9    | 12        |
| 3  | 9.3   | 1.34      | r3   | 60   | 13.8    | 16        |
| 5  | 15.8  | 1.46      | r5   | 130  | 15.0    | 20        |
| 8  | 39.3  | 1.71      | r8   | 215  | 19.4    | 26        |
| 10 | 64.9  | 2.00      | r12  | 720  | 22.7    | 30        |
| 12 | 92.4  | 2.12      | r12  | 720  | 20.1    | 34        |
| 15 | 116.4 | 1.67      | r19  | 2070 | 35.1    | 40        |
| 20 | 119.9 | 1.15      | r20  | 2190 | 45.2    | 40        |

Hits to kill (a bolt or a split pellet: both at the cannon power)
| type | HP | cannon 1 | cannon 2 | cannon 3 | cannon 4 | cannon 5 |
|------|----|----------|----------|----------|----------|----------|
| A    | 1  | 1        | 1        | 1        | 1        | 1        |
| B    | 2  | 2        | 2        | 1        | 1        | 1        |
| C    | 4  | 4        | 3        | 2        | 2        | 1        |
| D    | 3  | 3        | 2        | 2        | 1        | 1        |
| E    | 8  | 8        | 6        | 4        | 3        | 2        |
| G    | 16 | 16       | 11       | 8        | 6        | 4        |

Named loadouts
| loadout                 | levels                                                     | steps | FP     | x FP_REF[8] | rung at L8 | HP  | clear s at L8 |
|-------------------------|------------------------------------------------------------|-------|--------|-------------|------------|-----|---------------|
| base (cannon 1)         | {cannon:1,split:0,pierce:0,missile:0,electric:0,laser:0}   | 0     | 3.33   | 0.14        | r6         | 190 | 155.2         |
| typical L8 (median run) | {cannon:2,split:0,pierce:3,missile:0,electric:6,laser:1}   | 11    | 23.03  | 1.00        | r8         | 215 | 30.6          |
| typical L8 (v2 named)   | {cannon:3,split:0,pierce:2,missile:2,electric:2,laser:2}   | 10    | 24.31  | 1.06        | r8         | 215 | 30.1          |
| strong L8 (18 steps)    | {cannon:4,split:2,pierce:3,missile:3,electric:4,laser:3}   | 18    | 54.50  | 2.37        | r8         | 215 | 14.6          |
| maxed                   | {cannon:5,split:5,pierce:3,missile:7,electric:10,laser:10} | 39    | 119.94 | 5.21        | r9         | 395 | 12.9          |
Base cannon at L3 (discounted rung): r2 34.1 s
FP_REF table (median, 1 decimal): [3.3,5.2,6.9,8.8,10.8,14.5,18.5,23,27.7,32.4,37.6,43.6,51.1,59.1,69.8,77,85.5,93.6,100.1,104.5]
SPLIT_INTERVAL [18,24,24,28,28,31] LASER_SHARES [1,0.63,0.67,0.64,0.62,0.58]
BULLET_HITS[n][k] [[1,1.78,2.33,2.66],[2,3.56,4.66,5.31],[2.32,3.97,4.96,5.45],[3.12,5.17,6.36,7],[3.56,6.15,7.56,8.09],[4.32,7.38,9.29,10.18]]
LASER_HITS[n] [2.76,5.52,6.18,7.52,8.87,10.66] ELECTRIC_STRUCK[j] [1,1.91,2.74,3.49,4.16,4.77]
MISSILE_UNITS[m][aim] [[1.79,1.66],[2.35,3.66],[4.14,5.77],[4.84,7.95],[6.9,10.1]]
HIT_RATE_ENTRY[L3..L20] (typical mix) [0.6,0.73,0.87,0.85,0.61,0.47,0.81,0.86,0.87,0.71,0.94,0.94,0.94,0.94,0.78,0.8,0.68,0.7]
HIT_RATE_HOLD[L3..L20] (typical mix) [0.85,0.86,0.87,0.88,0.66,0.54,0.91,0.92,0.91,0.75,0.94,0.92,0.98,0.97,0.81,0.82,0.71,0.72]
Drop rate per kill (carriers / enemies, typical rung): L1 1/20, L2 1/40, L3 1/20, L4 1/40, L5 2/40, L6 2/40, L7 2/60, L8 2/60, L9 2/75, L10 2/75, L11 2/75, L12 2/100, L13 2/100, L14 2/100, L15 2/100, L16 2/100, L17 2/125, L18 2/125, L19 2/150, L20 2/150

Worst case: bullets in flight <= 15 (life 57 f), missiles <= 10, beams 6 (ttl 18 of 60), arcs <= 6
```
