# Space Invaders-style learning game — brief (draft, 2026-11-25)

Status (2026-12-01): **the owner's new reward rule built** (last section): all 4 questions are always asked, 1 right gives the base step, 3 right adds the pick. **Not yet done:** the owner's play test of it, and whether the ladder needs a refit for it (`design-v2-weapons.md` 4.12).
(Status 2026-11-30: **v4 built** on this branch, from the owner's second play test (`review-brief-v2.md`): a fixed upgrade path (3 right feeds the Power Cannon, then the path; 4 right adds a choice of the next 2 steps), capsules without chance (one carrier a level, the icon shows what 3 right gives), 26 weapon steps and a flatter ladder. Measured in `design-v2-weapons.md` 4.11; L1-L20 for three loadouts in `development-path.md`. **Not yet done:** the owner's next play test, and decisions on the claims that did not hold (4.11: the base cannon clears L8 in about 2 × the target time; the typical loadout runs up to +45 % over the target; a loadout at the typical firepower clears L15 on 2 of 5 seeds).)
(Status 2026-11-28: **weapons v2 and flight paths built** on this branch (WP1-WP5 of `design-v2-weapons.md`, uncommitted), with the owner's answers of 2026-11-28 (Q1-Q11). The balance bot measured the real game and the ladder was recalibrated (`design-v2-weapons.md` 4.10). **Not yet done:** the owner's play test in the scratch harness at touchscreen sizes, and a decision on the balance claims that did not hold (4.10: the base cannon clears L8 on 4 of 5 seeds; typical L7-L8 +29-38 % over target; maxed slower than typical at L3-L5). Open questions Q12-Q15 keep their defaults.)
(Status 2026-11-26: **theme chosen — Microbe Patrol** (game id `invaders`); the architect's decisions are in `design.md`, which supersedes the folder and file names under "Constraints" below (`games/invaders/`, not `games/spaceinvaders/`). **Being built** on this branch: the integration into Mission Control is done (selector card, overlay mount in `MissionControl.tsx`, `GAME_IDS` and Learning Progress, the Quiz Lab level map, the quiz level ramp in `quizLevel.ts`, docs); the game's hook, canvas and overlay are being finished alongside. Open owner points: `design.md` → "Open points for the owner" (the 1–2-right upgrade tier, phone control, a boss level).)
(Draft status, 2026-11-25: requirements captured from the owner's chat request; theme not chosen; no code.)
Mockups of three candidate themes: `docs/tasks/space-invaders/mockups/`.

## Owner requirements (verbatim intent)

1. A new Mission Control quick game, Space Invaders style.
2. The starship always flies forward: the background scrolls downward all the time.
3. Several invader types over several levels. Mostly static at the beginning; they start moving as levels get hard.
4. Special upgrades appear from time to time.
5. The learning questions (math, reading, including difficulty levels) are integrated.
6. Difficulty ramp: stronger shell invaders, then invaders that throw bombs, as the game progresses.
7. Without upgrades the player has a hard time winning.
8. Upgrade families: stronger shooting power, angled shots, laser, electricity, missiles, etc.
9. Each time the player takes an upgrade they are asked 4 questions (math and reading, with difficulty). Their answers improve the upgrade:
   - first question wrong: no upgrade
   - 3 of 4 right: that skill +1
   - 4 of 4 right: the player chooses either +2 on the current skill, or a new suggested skill type at equal power
10. 3 lives. Each time the player wants another round (a continue after losing a life) they must answer 3 of 4 questions correctly.
11. Controls: left and right only, keyboard or phone.
12. Runs inside Mission Control: it must be fast and responsive (earlier games had performance trouble).
13. Theme: space invaders LIKE. Owner's ideas: chicken invaders; microbe invaders (slightly educational). Three themes proposed, owner picks.
14. Everything else is the architect's call.

## Open points found while reading the request

- **Upgrade rule gap.** "First question wrong -> nothing" and "3/4" and "4/4" are defined. First question right but only 1/4 or 2/4 total is not. Proposal: 0-2 right = the upgrade is picked up at its base level (power 1), 3/4 = +1, 4/4 = choice. "First wrong = nothing" is read as: a wrong first answer ends the quiz for that pickup.
- **"Phone" control.** Held left/right over the Supabase remote channel adds latency and silently drops presses (see `project-remote-clock-independence`), which conflicts with requirement 12. It also needs `REMOTE_ALLOWED_ACTIONS` plus an `mc-remote` change. To confirm with the owner: does "phone" mean the remote app, or touch on the kid's Windows touch display?

## Constraints from the codebase (apply when building)

- Game structure: `src/mission-control/games/spaceinvaders/` with `types.ts`, `useSpaceInvadersGame.ts`, canvas, overlay, `index.ts`. Local `useState` only, `onClose(score)` to the parent.
- Questions come only through the quiz engine (`QuizEngineApi` / `useQuizEngine`); never import reading internals.
- Quick-game window, token economy and attribution rules apply (see CLAUDE.md).
- Performance: sprites pre-rendered once to offscreen canvases (no per-frame path building, no filters or blur), one `requestAnimationFrame` loop that stops when the overlay closes, fixed timestep, object pools for bullets and bombs, nothing loops when the game is closed. Register any new timer in `timer-registry.test.ts`.
- The kid plays on a touchscreen: design for fingers, verify geometry in a real browser.

## Owner feedback after the first play test (2026-11-27) — requirements, supersede the matching rules above

Source: the owner's chat message after trying the test harness. Not yet built; the design is in `design-v2-weapons.md` once written.

1. **Power-ups drop from a killed hard enemy** (not a timer capsule). The capsule falls from where the enemy died.
2. **Upgrade reward rule (replaces req. 9 and design.md "Upgrade quiz"):**
   - first question wrong: no upgrade (unchanged)
   - 3 of 4 right: +1 on the current weapon
   - 4 of 4 right: the same +1, **plus** one optional extra +1: either one of the existing weapons, or a new weapon type introduced at level 1
   - A new weapon is **additional**, not a replacement, and starts at level 1.
3. **Weapon tech tree** (owner's sketch; levels are 5 unless noted). A power / score map must exist so the tree is balanced:
   - Straight bullet (start): stronger bullet = bigger bullet + more power (5 levels).
   - Split: the bullet splits into 2, 3, 4, 5, 6; each split lowers the power per bullet so the sum is about 1.5x the original firepower.
   - Go-through (pierce): a bullet passes through on a hit; the number of hits it can pass through = the level.
   - Missile: each level adds one missile (power per missile slightly reduced). Sub-upgrade: aim, and freeze the bomb-throwing bacteria.
   - Electricity: strength; sub-upgrade: more jumps between enemies (jumps = level).
   - Laser: strength = drawn thickness (today's level-3 thickness becomes the last level); sub-upgrade: split the laser into 2, 3, 4...
4. **Balance by tracked firepower.** The game keeps a firepower score for the player's loadout and raises the next level's difficulty to match, so a strong loadout does not make the game boring (missiles and electricity must not let the player stand still). Hard rule from the owner: what the child sees is **hits per enemy**. A level-1 enemy killed by one shot of a bullet must not need two hits of the same bullet in level 2. Difficulty rises through new enemy types, higher resistance of new types, shields, and counts, not through more HP on a known type. The owner left the calculation to the architect.

## Owner answers and new requirement (2026-11-28)

The owner said the tech tree was meant as the general idea, to be combined with knowledge of existing games (Galaga, Chicken Invaders, Space Invaders): any design that achieves balanced game advancement is fine. He delegated all open questions (design-v2-weapons.md section 9) to the architect.

**Architect's answers (built as the defaults):** Q1 1-2 right earns nothing; Q2 split = +0.25x firepower per part, up to 2.5x; Q3 every split pellet at the cannon's full power, the volley slower; Q4 pierce has 3 levels; Q5, Q6, Q9, Q10 as recommended; Q7 a mild discount for a weak loadout; Q8 when every weapon is maxed the capsule becomes a gold star capsule with the same quiz (reward: bonus score, or an extra life up to a cap) so the learning continues.

**New requirement (owner, 2026-11-28):** from about level 3 the enemies move in rows around the screen along predefined trajectory paths (circles, ellipses, snake), leaving the screen and coming back, so the player must move to avoid collision. Levels 1-2 stay static. Paths must work with: hits per enemy (unchanged), the firepower balance (moving targets lower hit rates), the carrier/drop rules, the allocation-free simulation and the 60 Hz performance contract.

## Owner play-test feedback, round 2 (2026-11-28) — requirements, not yet built

The owner played the weapons v2 build while it was still being finished and reported:
1. **3/4 right must always improve the default weapon (the power cannon)**, never a random weapon. (Today the capsule's randomly rolled weapon is improved.)
2. **4/4 right: the player chooses between exactly 2 options in a pre-defined order**; the full weapon list must not be shown at once. **The drop icon must match** what the player is about to get.
3. **Skill improvement is too strong** (balance): each step adds too much.
4. **Split shot starts with 2 shots and a clearly visible angle between them** (the owner wrote "70 degree", probably an exaggeration or a typo; today it is 4 degrees, which looks like one bolt). It is harder to aim, so it must not be the first option offered; the next split level gives 3 shots.
5. **Missile level 1 must be 1 rocket.** (The code at level 1 fires one rocket per volley; the owner saw more. Not reproduced yet; see the review brief for the likely cause: a 4/4 on a missile capsule gives +1 and then the optional +1 can pick the same weapon again.)

The owner asked for a written proposal, including the balancing strategy, as input for an independent AI review before these are built: `review-brief-v2.md`. Weapons v2 (WP1-WP5) continues as planned in the meantime.

## Owner's new reward rule (2026-12-01) — supersedes requirement 9 and Q1

The owner's message (verbatim intent): "Ask all 4 questions anyway. No correct answers: no upgrade. At least 1 correct: the first (base) upgrade, no selection. At least 3 correct: base upgrade + a second upgrade the child chooses."

- It supersedes requirement 9 above ("first question wrong: no upgrade"), item 2 of the 2026-11-27 feedback, the architect's answer Q1 of 2026-11-28 ("1-2 right earns nothing") and the v4 rule of `review-brief-v2.md` 6.1 (3 right the +1, 4 right the pick).
- Built 2026-12-01 (`upgradeRules.ts`): all 4 questions are asked; 0 right earns nothing; 1 or 2 right the base step (the Power Cannon +1, then the next step of the upgrade path), no pick; 3 or 4 right the base step and then a pick of the path's next 2 cards, or "No thanks". The continue quiz is unchanged.
- Architect's choice: a star capsule (everything maxed) keeps its bonus on the new thresholds, 1 or 2 right 500 × level and 3 or 4 right 1000 × level.
- Open: the ladder was fitted to the old rule. Whether it needs a refit is for after the owner's play test (`design-v2-weapons.md` 4.12).
