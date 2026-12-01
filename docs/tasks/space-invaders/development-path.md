# Microbe Patrol: the development path, L1-L20

Generated from the game's real config by `devPathTestKit.ts` and `devPath.test.ts`; do not edit by hand.
To regenerate (the bot takes about a minute):

    DEV_PATH_WRITE=1 npx vitest run src/mission-control/games/invaders/devPath.test.ts

Without `DEV_PATH_WRITE` the test checks that the plan tables and the level sections below still match the config,
so a retune that changes them fails until this file is regenerated.

## How to read it

- One capsule a level (`CARRIERS_EARLY` and `CARRIERS_LATE` are 1), always caught. Its upgrade counts from the next
  level's start, when the game plans the rung: L1 is the base cannon for every profile.
- The reward rule is the owner's of 2026-12-01 (`upgradeRules.ts`): all 4 questions are asked; 0 right earns
  nothing, 1 or 2 right the base step (the Power Cannon +1, then the next step of the path), 3 or 4 right the base
  step and then a pick of the path's next 2 cards.
- **max**: every capsule answered 3 or 4 right: the base step, then the first card. All 26 steps by the start of L14.
- **half**: every capsule answered 1 or 2 right: the base step only, one step a level (max takes two).
- Until 2026-12-01, max was 4 of 4 and half 3 of 4 (a wrong first answer ended the quiz). The profiles take the same
  steps as then, so no number below moved.
- **none**: never upgrades: the base cannon.
- **FP**: the loadout's firepower score (`firepower.ts`). **Rung**: what `planRung` makes of it at that level.
- **Bullets**: the cannon bolts it takes to kill every germ of the rung, one germ a bolt: the sum of
  ceil((HP + bubble) / the bolt's power). Split, drill, rockets, lightning and laser make the real count lower.
- **Time, model**: the ladder's fit. The reference loadout (`FP_REF`) clears rung r in the target time T(r); the
  killing part scales with its FP over this loadout's FP, and the 1.5 s between two waves stays. No bombs, hooks or
  lost lives in it.
- **Time, bot**: the balance bot (`balanceBotTestKit.ts`) on the real simulation, each level played on its own with
  3 lives: the median clear time of the seeds (1-5) that cleared it, how many cleared when not all 5 did, and the most
  lives one seed lost.
- A germ "throws" when it sits in a throwing row: bombs come from rows, not tiers (design D20).

## Times side by side

| L | Target | max, model | max, bot | half, model | half, bot | none, model | none, bot |
|---|---|---|---|---|---|---|---|
| 1 | 12 s | 11.9 s | 13.5 s | 11.9 s | 13.5 s | 11.9 s | 13.5 s |
| 2 | 14 s | 11.1 s | 9.6 s | 14.0 s | 11.6 s | 16.8 s | 16.5 s |
| 3 | 16 s | 10.5 s | 15.4 s | 15.8 s | 18.9 s | 25.4 s | 21.6 s |
| 4 | 18 s | 12.5 s | 21.8 s | 18.8 s | 26.4 s | 25.4 s | 17.1 s |
| 5 | 20 s | 15.6 s | 22.3 s | 20.8 s | 24.6 s | 34.7 s | 36.1 s |
| 6 | 22 s | 19.5 s | 21.8 s | 20.8 s | 26.4 s | 44.2 s | 36.2 s |
| 7 | 24 s | 17.5 s | 22.6 s | 25.7 s | 25.6 s | 44.2 s | 38.2 s |
| 8 | 26 s | 16.4 s | 20.8 s | 23.2 s | 27.7 s | 55.0 s | 55.0 s, up to 1 life lost |
| 9 | 28 s | 20.4 s | 28.6 s | 27.9 s | 36.0 s | 69.0 s | 54.1 s, up to 1 life lost |
| 10 | 30 s | 21.9 s | 27.3 s, up to 1 life lost | 28.9 s | 38.8 s, up to 2 lives lost | 86.0 s | 47.8 s, cleared 1/5, up to 3 lives lost |
| 11 | 32 s | 22.9 s | 28.4 s, up to 1 life lost | 31.9 s | 38.2 s, up to 2 lives lost | 105.0 s | 84.2 s, cleared 1/5, up to 3 lives lost |
| 12 | 34 s | 25.8 s | 30.8 s, up to 1 life lost | 33.4 s | 40.3 s, up to 2 lives lost | 122.1 s | fails on all 5 seeds |
| 13 | 36 s | 25.2 s | 28.4 s | 36.0 s | 41.8 s, up to 2 lives lost | 138.7 s | fails on all 5 seeds |
| 14 | 38 s | 23.9 s | 23.8 s, up to 1 life lost | 37.0 s | 40.1 s, up to 2 lives lost | 158.3 s | fails on all 5 seeds |
| 15 | 40 s | 32.0 s | 35.8 s | 39.9 s | 48.9 s, cleared 2/5, up to 3 lives lost | 177.2 s | fails on all 5 seeds |
| 16 | 40 s | 32.0 s | 34.4 s | 40.1 s | 52.7 s, cleared 4/5, up to 3 lives lost | 192.0 s | fails on all 5 seeds |
| 17 | 40 s | 33.7 s | 35.1 s | 40.0 s | 41.8 s, up to 2 lives lost | 205.8 s | fails on all 5 seeds |
| 18 | 40 s | 33.7 s | 35.1 s | 39.8 s | 42.9 s, up to 1 life lost | 217.5 s | fails on all 5 seeds |
| 19 | 40 s | 33.7 s | 35.1 s | 40.0 s | 44.1 s, up to 1 life lost | 247.3 s | fails on all 5 seeds |
| 20 | 40 s | 36.7 s | 35.0 s, up to 1 life lost | 39.5 s | 43.3 s, up to 1 life lost | 252.6 s | fails on all 5 seeds |

## The profiles, level by level

### max: every capsule 3 or 4 right, the first card

| L | Loadout at the start | FP | Rung | Bullets | Time, model | 1 right gives | 3 right then offers |
|---|---|---|---|---|---|---|---|
| 1 | Cannon 1 | 3.33 | 1 | 30 | 11.9 s | Power Cannon 2 | Drill Shot 1 or Rockets 1 |
| 2 | Cannon 2, Drill 1 | 5.04 | 2 | 40 | 11.1 s | Power Cannon 3 | Rockets 1 or Lightning 1 |
| 3 | Cannon 3, Drill 1, Rockets 1 | 8.10 | 3 | 40 | 10.5 s | Power Cannon 4 | Lightning 1 or Drill Shot 2 |
| 4 | Cannon 4, Drill 1, Rockets 1, Lightning 1 | 10.07 | 4 | 55 | 12.5 s | Power Cannon 5 | Drill Shot 2 or Rockets 2 |
| 5 | Cannon 5, Drill 2, Rockets 1, Lightning 1 | 12.67 | 6 | 70 | 15.6 s | Power Cannon 6 | Rockets 2 or Laser Beam 1 |
| 6 | Cannon 6, Drill 2, Rockets 2, Lightning 1 | 15.63 | 8 | 65 | 19.5 s | Laser Beam 1 | Lightning 2 or Rockets 3 |
| 7 | Cannon 6, Drill 2, Rockets 2, Lightning 2, Laser 1 | 17.62 | 8 | 65 | 17.5 s | Rockets 3 | Laser Beam 2 or Drill Shot 3 |
| 8 | Cannon 6, Drill 2, Rockets 3, Lightning 2, Laser 2 | 18.94 | 8 | 65 | 16.4 s | Drill Shot 3 | Split Shot 1 or Lightning 3 |
| 9 | Cannon 6, Split 1, Drill 3, Rockets 3, Lightning 2, Laser 2 | 22.82 | 10 | 125 | 20.4 s | Lightning 3 | Laser Beam 3 or Rockets 4 |
| 10 | Cannon 6, Split 1, Drill 3, Rockets 3, Lightning 3, Laser 3 | 23.93 | 11 | 125 | 21.9 s | Rockets 4 | Lightning 4 or Split Shot 2 |
| 11 | Cannon 6, Split 1, Drill 3, Rockets 4, Lightning 4, Laser 3 | 25.97 | 12 | 145 | 22.9 s | Split Shot 2 | Laser Beam 4 or Rockets 5 |
| 12 | Cannon 6, Split 2, Drill 3, Rockets 4, Lightning 4, Laser 4 | 27.62 | 14 | 175 | 25.8 s | Rockets 5 | Lightning 5 or Laser Beam 5 |
| 13 | Cannon 6, Split 2, Drill 3, Rockets 5, Lightning 5, Laser 4 | 28.37 | 14 | 175 | 25.2 s | Laser Beam 5 | Split Shot 3 |
| 14 | Cannon 6, Split 3, Drill 3, Rockets 5, Lightning 5, Laser 5 | 30.10 | 14 | 175 | 23.9 s | star (bonus points) | no card |
| 15 | Cannon 6, Split 3, Drill 3, Rockets 5, Lightning 5, Laser 5 | 30.10 | 18 | 290 | 32.0 s | star (bonus points) | no card |
| 16 | Cannon 6, Split 3, Drill 3, Rockets 5, Lightning 5, Laser 5 | 30.10 | 18 | 290 | 32.0 s | star (bonus points) | no card |
| 17 | Cannon 6, Split 3, Drill 3, Rockets 5, Lightning 5, Laser 5 | 30.10 | 20 | 310 | 33.7 s | star (bonus points) | no card |
| 18 | Cannon 6, Split 3, Drill 3, Rockets 5, Lightning 5, Laser 5 | 30.10 | 20 | 310 | 33.7 s | star (bonus points) | no card |
| 19 | Cannon 6, Split 3, Drill 3, Rockets 5, Lightning 5, Laser 5 | 30.10 | 20 | 310 | 33.7 s | star (bonus points) | no card |
| 20 | Cannon 6, Split 3, Drill 3, Rockets 5, Lightning 5, Laser 5 | 30.10 | 21 | 340 | 36.7 s | star (bonus points) | no card |

### half: every capsule 1 or 2 right

| L | Loadout at the start | FP | Rung | Bullets | Time, model | 1 right gives | 3 right then offers |
|---|---|---|---|---|---|---|---|
| 1 | Cannon 1 | 3.33 | 1 | 30 | 11.9 s | Power Cannon 2 | Drill Shot 1 or Rockets 1 |
| 2 | Cannon 2 | 4.00 | 2 | 40 | 14.0 s | Power Cannon 3 | Drill Shot 1 or Rockets 1 |
| 3 | Cannon 3 | 5.36 | 3 | 40 | 15.8 s | Power Cannon 4 | Drill Shot 1 or Rockets 1 |
| 4 | Cannon 4 | 6.40 | 4 | 55 | 18.8 s | Power Cannon 5 | Drill Shot 1 or Rockets 1 |
| 5 | Cannon 5 | 7.38 | 5 | 60 | 20.8 s | Power Cannon 6 | Drill Shot 1 or Rockets 1 |
| 6 | Cannon 6 | 9.23 | 6 | 65 | 20.8 s | Drill Shot 1 | Rockets 1 or Lightning 1 |
| 7 | Cannon 6, Drill 1 | 11.63 | 8 | 65 | 25.7 s | Rockets 1 | Lightning 1 or Drill Shot 2 |
| 8 | Cannon 6, Drill 1, Rockets 1 | 12.97 | 8 | 65 | 23.2 s | Lightning 1 | Drill Shot 2 or Rockets 2 |
| 9 | Cannon 6, Drill 1, Rockets 1, Lightning 1 | 13.64 | 9 | 105 | 27.9 s | Drill Shot 2 | Rockets 2 or Laser Beam 1 |
| 10 | Cannon 6, Drill 2, Rockets 1, Lightning 1 | 15.33 | 10 | 125 | 28.9 s | Rockets 2 | Laser Beam 1 or Lightning 2 |
| 11 | Cannon 6, Drill 2, Rockets 2, Lightning 1 | 15.63 | 11 | 125 | 31.9 s | Laser Beam 1 | Lightning 2 or Rockets 3 |
| 12 | Cannon 6, Drill 2, Rockets 2, Lightning 1, Laser 1 | 17.01 | 12 | 145 | 33.4 s | Lightning 2 | Rockets 3 or Laser Beam 2 |
| 13 | Cannon 6, Drill 2, Rockets 2, Lightning 2, Laser 1 | 17.62 | 13 | 155 | 36.0 s | Rockets 3 | Laser Beam 2 or Drill Shot 3 |
| 14 | Cannon 6, Drill 2, Rockets 3, Lightning 2, Laser 1 | 18.53 | 14 | 175 | 37.0 s | Laser Beam 2 | Drill Shot 3 or Split Shot 1 |
| 15 | Cannon 6, Drill 2, Rockets 3, Lightning 2, Laser 2 | 18.94 | 15 | 235 | 39.9 s | Drill Shot 3 | Split Shot 1 or Lightning 3 |
| 16 | Cannon 6, Drill 3, Rockets 3, Lightning 2, Laser 2 | 19.96 | 16 | 245 | 40.1 s | Split Shot 1 | Lightning 3 or Laser Beam 3 |
| 17 | Cannon 6, Split 1, Drill 3, Rockets 3, Lightning 2, Laser 2 | 22.82 | 17 | 280 | 40.0 s | Lightning 3 | Laser Beam 3 or Rockets 4 |
| 18 | Cannon 6, Split 1, Drill 3, Rockets 3, Lightning 3, Laser 2 | 23.46 | 18 | 290 | 39.8 s | Laser Beam 3 | Rockets 4 or Lightning 4 |
| 19 | Cannon 6, Split 1, Drill 3, Rockets 3, Lightning 3, Laser 3 | 23.93 | 19 | 300 | 40.0 s | Rockets 4 | Lightning 4 or Split Shot 2 |
| 20 | Cannon 6, Split 1, Drill 3, Rockets 4, Lightning 3, Laser 3 | 25.14 | 20 | 310 | 39.5 s | Lightning 4 | Split Shot 2 or Laser Beam 4 |

### none: Cannon 1, FP 3.33 at every level

| L | Rung | Bullets | Time, model |
|---|---|---|---|
| 1 | 1 | 30 | 11.9 s |
| 2 | 2 | 40 | 16.8 s |
| 3 | 3 | 45 | 25.4 s |
| 4 | 3 | 45 | 25.4 s |
| 5 | 4 | 60 | 34.7 s |
| 6 | 5 | 75 | 44.2 s |
| 7 | 5 | 75 | 44.2 s |
| 8 | 6 | 95 | 55.0 s |
| 9 | 7 | 105 | 69.0 s |
| 10 | 8 | 110 | 86.0 s |
| 11 | 9 | 145 | 105.0 s |
| 12 | 10 | 180 | 122.1 s |
| 13 | 11 | 220 | 138.7 s |
| 14 | 12 | 275 | 158.3 s |
| 15 | 13 | 295 | 177.2 s |
| 16 | 14 | 335 | 192.0 s |
| 17 | 15 | 450 | 205.8 s |
| 18 | 16 | 470 | 217.5 s |
| 19 | 17 | 540 | 247.3 s |
| 20 | 18 | 560 | 252.6 s |

## What each level sends

The movement and the attack belong to the level; the germs belong to the rung each profile plays.

### L1 (target 12 s)

- Movement: static: the formation stands still, no flight, no hook.
- Attack: no bombs.

| Germ | HP | Bubble | max, half, none: rung 1 |
|---|---|---|---|
| B | 2 | - | 10 |
| A | 1 | - | 10 |

### L2 (target 14 s)

- Movement: static: the formation stands still, no flight, no hook.
- Attack: no bombs.

| Germ | HP | Bubble | max, half, none: rung 2 |
|---|---|---|---|
| B | 2 | - | 20 |

### L3 (target 16 s)

- Movement: each wave flies in on a loop (circle; 1 lap at 2.6 px/frame), then sways 0.40 px/frame; after each 11.0 s of calm one row dives down a wall on the hook at 3 px/frame.
- Attack: no bombs.

| Germ | HP | Bubble | max, half, none: rung 3 |
|---|---|---|---|
| C | 4 | - | 5 |
| B | 2 | - | 10 |
| A | 1 | - | 5 |

### L4 (target 18 s)

- Movement: each wave flies in on a loop (circle, ellipse; 1 lap at 2.7 px/frame), then sways 0.70 px/frame; after each 10.6 s of calm one row dives down a wall on the hook at 3.1 px/frame.
- Attack: no bombs.

| Germ | HP | Bubble | max, half: rung 4 | none: rung 3 |
|---|---|---|---|---|
| C | 4 | - | 5 | 5 |
| A | 1 | - | 30 | 5 |
| B | 2 | - | 5 | 10 |

### L5 (target 20 s)

- Movement: each wave flies in on a loop (ellipse, snake; 1 lap at 2.8 px/frame), then sways 0.80 px/frame; after each 10.2 s of calm one row dives down a wall on the hook at 3.2 px/frame.
- Attack: the top row throws toxin; each thrower every 4.0-7.0 s, falling 2.2 px/frame.

| Germ | HP | Bubble | max: rung 6 | half: rung 5 | none: rung 4 |
|---|---|---|---|---|---|
| D | 3 | - | 10 (10 throw) | 10 (10 throw) | - |
| E | 8 | - | 5 | - | - |
| A | 1 | - | 25 | 25 | 30 |
| C | 4 | - | - | 5 | 5 (5 throw) |
| B | 2 | - | - | - | 5 (5 throw) |

### L6 (target 22 s)

- Movement: each wave flies in on a loop (snake, figure8; 1 lap at 2.9 px/frame), then sways 0.86 px/frame, steps down 16 px at each turn; after each 9.8 s of calm one row dives down a wall on the hook at 3.3 px/frame.
- Attack: the top row throws toxin; each thrower every 3.4-6.0 s, falling 2.4 px/frame.

| Germ | HP | Bubble | max: rung 8 | half: rung 6 | none: rung 5 |
|---|---|---|---|---|---|
| D | 3 | - | 10 (10 throw) | 10 (10 throw) | 10 (10 throw) |
| E | 8 | - | 5 | 5 | - |
| A | 1 | - | 10 | 25 | 25 |
| B | 2 | - | 15 | - | - |
| C | 4 | - | - | - | 5 |

### L7 (target 24 s)

- Movement: each wave flies in on a loop (figure8, wide; 1 lap at 3 px/frame), then sways 0.92 px/frame, steps down 20 px at each turn; after each 9.4 s of calm one row dives down a wall on the hook at 3.4 px/frame.
- Attack: the top row throws toxin, the second row drops; each thrower every 2.9-5.0 s, falling 2.5 px/frame.

| Germ | HP | Bubble | max, half: rung 8 | none: rung 5 |
|---|---|---|---|---|
| D | 3 | - | 10 (10 throw) | 10 (10 throw) |
| E | 8 | - | 5 (5 throw) | - |
| A | 1 | - | 10 | 25 (5 throw) |
| B | 2 | - | 15 (5 throw) | - |
| C | 4 | - | - | 5 (5 throw) |

### L8 (target 26 s)

- Movement: each wave flies in on a loop (wide, loops; 1 lap at 3.1 px/frame), then sways 0.98 px/frame, steps down 20 px at each turn; after each 9.0 s of calm one row dives down a wall on the hook at 3.5 px/frame.
- Attack: the top row throws toxin, the second row drops; each thrower every 2.5-4.3 s, falling 2.7 px/frame.

| Germ | HP | Bubble | max, half: rung 8 | none: rung 6 |
|---|---|---|---|---|
| D | 3 | - | 10 (10 throw) | 10 (10 throw) |
| E | 8 | - | 5 (5 throw) | 5 (5 throw) |
| A | 1 | - | 10 | 25 (5 throw) |
| B | 2 | - | 15 (5 throw) | - |

### L9 (target 28 s)

- Movement: each wave flies in on a loop (circle, ellipse, snake, figure8, wide, loops; 1 lap at 3.2 px/frame), then sways 1.04 px/frame, steps down 20 px at each turn; after each 8.6 s of calm one row dives down a wall on the hook at 3.6 px/frame.
- Attack: the top row throws toxin, the second row drops; each thrower every 2.1-3.6 s, falling 2.8 px/frame.

| Germ | HP | Bubble | max: rung 10 | half: rung 9 | none: rung 7 |
|---|---|---|---|---|---|
| D | 3 | - | 15 (15 throw) | 15 (15 throw) | 10 (10 throw) |
| G | 16 | - | 5 (5 throw) | - | - |
| A | 1 | - | 55 (10 throw) | 50 (5 throw) | 15 |
| E | 8 | - | - | 5 (5 throw) | 5 (5 throw) |
| B | 2 | - | - | 5 (5 throw) | 10 (5 throw) |

### L10 (target 30 s)

- Movement: each wave flies in on a loop (circle, ellipse, snake, figure8, wide, loops; 2 laps at 3.3 px/frame), then sways 1.10 px/frame, steps down 20 px at each turn; after each 8.2 s of calm one row dives down a wall on the hook at 3.7 px/frame.
- Attack: the top row throws toxin, the second row drops (aimed at the ship); each thrower every 1.8-3.1 s, falling 3.0 px/frame.

| Germ | HP | Bubble | max: rung 11 | half: rung 10 | none: rung 8 |
|---|---|---|---|---|---|
| D | 3 | - | 15 (15 throw) | 15 (15 throw) | 10 (10 throw) |
| G | 16 | - | 5 (5 throw) | 5 (5 throw) | - |
| A | 1 | - | 15 | 55 (10 throw) | 10 |
| B | 2 | - | 40 (10 throw) | - | 15 (5 throw) |
| E | 8 | - | - | - | 5 (5 throw) |

### L11 (target 32 s)

- Movement: each wave flies in on a loop (circle, ellipse, snake, figure8, wide, loops; 2 laps at 3.4 px/frame), then sways 1.16 px/frame, steps down 20 px at each turn; after each 7.8 s of calm one row dives down a wall on the hook at 3.8 px/frame.
- Attack: the top row throws toxin, the second row drops (aimed at the ship); each thrower every 1.5-2.6 s, falling 3.1 px/frame.

| Germ | HP | Bubble | max: rung 12 | half: rung 11 | none: rung 9 |
|---|---|---|---|---|---|
| D | 3 | - | 5 (5 throw) | 15 (15 throw) | 15 (15 throw) |
| G | 16 | - | 5 (5 throw) | 5 (5 throw) | - |
| B | 2 | - | 45 | 40 (10 throw) | 5 (5 throw) |
| D in a bubble | 3 | 2 | 10 (10 throw) | - | - |
| C | 4 | - | 10 (10 throw) | - | - |
| A | 1 | - | - | 15 | 50 (5 throw) |
| E | 8 | - | - | - | 5 (5 throw) |

### L12 (target 34 s)

- Movement: each wave flies in on a loop (circle, ellipse, snake, figure8, wide, loops; 2 laps at 3.5 px/frame), then sways 1.22 px/frame, steps down 20 px at each turn; after each 7.4 s of calm one row dives down a wall on the hook at 3.9 px/frame.
- Attack: the top row throws toxin, the second row drops (aimed at the ship); each thrower every 1.3-2.3 s, falling 3.3 px/frame.

| Germ | HP | Bubble | max: rung 14 | half: rung 12 | none: rung 10 |
|---|---|---|---|---|---|
| D | 3 | - | 5 (5 throw) | 5 (5 throw) | 15 (15 throw) |
| G | 16 | - | 5 (5 throw) | 5 (5 throw) | 5 (5 throw) |
| B | 2 | - | 35 | 45 | - |
| D in a bubble | 3 | 2 | 10 (10 throw) | 10 (10 throw) | - |
| C in a bubble | 4 | 2 | 20 (10 throw) | - | - |
| C | 4 | - | - | 10 (10 throw) | - |
| A | 1 | - | - | - | 55 (10 throw) |

### L13 (target 36 s)

- Movement: each wave flies in on a loop (circle, ellipse, snake, figure8, wide, loops; 2 laps at 3.6 px/frame), then sways 1.28 px/frame, steps down 20 px at each turn; after each 7.0 s of calm one row dives down a wall on the hook at 4 px/frame.
- Attack: the top row throws toxin, the second row drops (aimed at the ship); each thrower every 1.1-1.9 s, falling 3.4 px/frame.

| Germ | HP | Bubble | max: rung 14 | half: rung 13 | none: rung 11 |
|---|---|---|---|---|---|
| D | 3 | - | 5 (5 throw) | 5 (5 throw) | 15 (15 throw) |
| G | 16 | - | 5 (5 throw) | 5 (5 throw) | 5 (5 throw) |
| B | 2 | - | 35 | 45 | 40 (10 throw) |
| D in a bubble | 3 | 2 | 10 (10 throw) | 10 (10 throw) | - |
| C in a bubble | 4 | 2 | 20 (10 throw) | 10 (10 throw) | - |
| A | 1 | - | - | - | 15 |

### L14 (target 38 s)

- Movement: each wave flies in on a loop (circle, ellipse, snake, figure8, wide, loops; 2 laps at 3.7 px/frame), then sways 1.34 px/frame, steps down 20 px at each turn; after each 6.6 s of calm one row dives down a wall on the hook at 4.1 px/frame.
- Attack: the top row throws toxin, the second row drops (aimed at the ship); each thrower every 1.0-1.6 s, falling 3.5 px/frame.

| Germ | HP | Bubble | max, half: rung 14 | none: rung 12 |
|---|---|---|---|---|
| D | 3 | - | 5 (5 throw) | 5 (5 throw) |
| G | 16 | - | 5 (5 throw) | 5 (5 throw) |
| B | 2 | - | 35 | 45 |
| D in a bubble | 3 | 2 | 10 (10 throw) | 10 (10 throw) |
| C in a bubble | 4 | 2 | 20 (10 throw) | - |
| C | 4 | - | - | 10 (10 throw) |

### L15 (target 40 s)

- Movement: each wave flies in on a loop (circle, ellipse, snake, figure8, wide, loops; 2 laps at 3.8 px/frame), then sways 1.40 px/frame, steps down 20 px at each turn; after each 6.2 s of calm one row dives down a wall on the hook at 4.2 px/frame.
- Attack: the top row throws toxin, the second row drops (aimed at the ship); each thrower every 1.0-1.5 s, falling 3.7 px/frame.

| Germ | HP | Bubble | max: rung 18 | half: rung 15 | none: rung 13 |
|---|---|---|---|---|---|
| D in a bubble | 3 | 2 | 20 (20 throw) | 15 (15 throw) | 10 (10 throw) |
| G in a bubble | 16 | 2 | 5 (5 throw) | - | - |
| B | 2 | - | 15 | 40 | 45 |
| C in a bubble | 4 | 2 | 50 (15 throw) | 30 (15 throw) | 10 (10 throw) |
| C | 4 | - | 10 | 5 | - |
| D | 3 | - | - | 5 (5 throw) | 5 (5 throw) |
| G | 16 | - | - | 5 (5 throw) | 5 (5 throw) |

### L16 (target 40 s)

- Movement: each wave flies in on a loop (circle, ellipse, snake, figure8, wide, loops; 2 laps at 3.9 px/frame), then sways 1.46 px/frame, steps down 20 px at each turn; after each 5.8 s of calm one row dives down a wall on the hook at 4.3 px/frame.
- Attack: the top row throws toxin, the second row drops (aimed at the ship); each thrower every 1.0-1.5 s, falling 3.9 px/frame.

| Germ | HP | Bubble | max: rung 18 | half: rung 16 | none: rung 14 |
|---|---|---|---|---|---|
| D in a bubble | 3 | 2 | 20 (20 throw) | 15 (15 throw) | 10 (10 throw) |
| G in a bubble | 16 | 2 | 5 (5 throw) | - | - |
| B | 2 | - | 15 | 30 | 35 |
| C in a bubble | 4 | 2 | 50 (15 throw) | 30 (15 throw) | 20 (10 throw) |
| C | 4 | - | 10 | 15 | - |
| D | 3 | - | - | 5 (5 throw) | 5 (5 throw) |
| G | 16 | - | - | 5 (5 throw) | 5 (5 throw) |

### L17 (target 40 s)

- Movement: each wave flies in on a loop (circle, ellipse, snake, figure8, wide, loops; 2 laps at 3.9 px/frame), then sways 1.46 px/frame, steps down 20 px at each turn; after each 5.8 s of calm one row dives down a wall on the hook at 4.3 px/frame.
- Attack: the top row throws toxin, the second row drops (aimed at the ship); each thrower every 1.0-1.5 s, falling 3.9 px/frame.

| Germ | HP | Bubble | max: rung 20 | half: rung 17 | none: rung 15 |
|---|---|---|---|---|---|
| D in a bubble | 3 | 2 | 20 (20 throw) | 20 (20 throw) | 15 (15 throw) |
| G in a bubble | 16 | 2 | 5 (5 throw) | - | - |
| C in a bubble | 4 | 2 | 65 (15 throw) | 45 (15 throw) | 30 (15 throw) |
| B | 2 | - | 10 | 15 | 40 |
| G | 16 | - | - | 5 (5 throw) | 5 (5 throw) |
| C | 4 | - | - | 15 | 5 |
| D | 3 | - | - | - | 5 (5 throw) |

### L18 (target 40 s)

- Movement: each wave flies in on a loop (circle, ellipse, snake, figure8, wide, loops; 2 laps at 3.9 px/frame), then sways 1.46 px/frame, steps down 20 px at each turn; after each 5.8 s of calm one row dives down a wall on the hook at 4.3 px/frame.
- Attack: the top row throws toxin, the second row drops (aimed at the ship); each thrower every 1.0-1.5 s, falling 3.9 px/frame.

| Germ | HP | Bubble | max: rung 20 | half: rung 18 | none: rung 16 |
|---|---|---|---|---|---|
| D in a bubble | 3 | 2 | 20 (20 throw) | 20 (20 throw) | 15 (15 throw) |
| G in a bubble | 16 | 2 | 5 (5 throw) | 5 (5 throw) | - |
| C in a bubble | 4 | 2 | 65 (15 throw) | 50 (15 throw) | 30 (15 throw) |
| B | 2 | - | 10 | 15 | 30 |
| C | 4 | - | - | 10 | 15 |
| D | 3 | - | - | - | 5 (5 throw) |
| G | 16 | - | - | - | 5 (5 throw) |

### L19 (target 40 s)

- Movement: each wave flies in on a loop (circle, ellipse, snake, figure8, wide, loops; 2 laps at 3.9 px/frame), then sways 1.46 px/frame, steps down 20 px at each turn; after each 5.8 s of calm one row dives down a wall on the hook at 4.3 px/frame.
- Attack: the top row throws toxin, the second row drops (aimed at the ship); each thrower every 1.0-1.5 s, falling 3.9 px/frame.

| Germ | HP | Bubble | max: rung 20 | half: rung 19 | none: rung 17 |
|---|---|---|---|---|---|
| D in a bubble | 3 | 2 | 20 (20 throw) | 20 (20 throw) | 20 (20 throw) |
| G in a bubble | 16 | 2 | 5 (5 throw) | 5 (5 throw) | - |
| C in a bubble | 4 | 2 | 65 (15 throw) | 60 (15 throw) | 45 (15 throw) |
| B | 2 | - | 10 | 15 | 15 |
| G | 16 | - | - | - | 5 (5 throw) |
| C | 4 | - | - | - | 15 |

### L20 (target 40 s)

- Movement: each wave flies in on a loop (circle, ellipse, snake, figure8, wide, loops; 2 laps at 3.9 px/frame), then sways 1.46 px/frame, steps down 20 px at each turn; after each 5.8 s of calm one row dives down a wall on the hook at 4.3 px/frame.
- Attack: the top row throws toxin, the second row drops (aimed at the ship); each thrower every 1.0-1.5 s, falling 3.9 px/frame.

| Germ | HP | Bubble | max: rung 21 | half: rung 20 | none: rung 18 |
|---|---|---|---|---|---|
| D in a bubble | 3 | 2 | 15 (15 throw) | 20 (20 throw) | 20 (20 throw) |
| G in a bubble | 16 | 2 | 5 (5 throw) | 5 (5 throw) | 5 (5 throw) |
| C in a bubble | 4 | 2 | 75 (15 throw) | 65 (15 throw) | 50 (15 throw) |
| D in a big bubble | 3 | 6 | 5 (5 throw) | - | - |
| B | 2 | - | - | 10 | 15 |
| C | 4 | - | - | - | 10 |
