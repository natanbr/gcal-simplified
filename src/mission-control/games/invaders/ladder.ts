// ============================================================
// Microbe Patrol (invaders) — the difficulty ladder (data only).
// 26 rungs, v4 (design-v2-weapons.md 4.11). A rung is its waves; a wave
// is its rows, top first, one string; each row is 5 invaders alike. A
// token is a tier letter, then "+1" for a bubble or "+2" for a big
// bubble: "E+1" = tier E in a bubble.
// Waves per rung: 1 at rungs 1-3, 2 at 4-8, 3 at 9-14, 4 from 15. The
// HP grows at least 4 % a rung to rung 16 and 2 % after (the flatter v4
// firepower needs less HP than v3's six-wave rungs). Fitted with one
// carrier a level (config.ts CARRIERS_*), against FP_REF (levelPlan.ts),
// by the model calibrated once on the balance bot where the bot's typical
// clear time was more than 25 % off the model's (L4-6, 9-11, 13, 14, 16).
// levels.ts parses this once, at import, and throws on a bad token.
// Like config.ts this file declares no function (sim-boundary.test.ts).
// ⚠️  Internal to src/mission-control/games/invaders/ only.
// ============================================================

// W<n>: a wave first used at rung n, repeated after.
const W13 = 'D+1 C+1 C+1 C+1 C';
const W14 = 'D+1 C+1 C+1 C+1 C+1';
const W15 = 'D+1 C+1 C+1 C B';
const W21 = 'D+2 C+1 C+1 C+1 C+1';
const W22 = 'D+2 E+1 C+1 C+1 C+1';
const W23 = 'D+2 E+2 C+1 C+1 C+1';
const W24 = 'D+2 E+2 E+1 C+1 C+1';
const W25 = 'D+2 E+2 E+2 C+1 C+1';

export const LADDER_SOURCE: readonly (readonly string[])[] = [
    ['B B A A'],                                                                     // rung 1
    ['B B B B'],                                                                     // rung 2
    ['C B B A'],                                                                     // rung 3 (the first flying level)
    ['C A A A', 'B A A A'],                                                          // rung 4
    ['D C A A', 'D A A A'],                                                          // rung 5
    ['D E A A', 'D A A A'],                                                          // rung 6
    ['D E A A', 'D B B A'],                                                          // rung 7
    ['D E A A', 'D B B B'],                                                          // rung 8
    ['D E A A A', 'D B A A A', 'D A A A A'],                                        // rung 9
    ['D G A A A', 'D A A A A', 'D A A A A'],                                        // rung 10
    ['D G A A A', 'D B B B B', 'D B B B B'],                                        // rung 11
    ['D G B B B', 'D+1 C B B B', 'D+1 C B B B'],                                    // rung 12
    ['D G B B B', 'D+1 C+1 B B B', 'D+1 C+1 B B B'],                                // rung 13
    ['D G B B B', 'D+1 C+1 C+1 B B', 'D+1 C+1 C+1 B B'],                          // rung 14
    ['D G B B B', W15, 'D+1 C+1 C+1 B B', 'D+1 C+1 C+1 B B'],                        // rung 15
    ['D G B B B', W15, W15, W15],                                                    // rung 16
    ['D+1 G B B B', W13, W13, W13],                                                  // rung 17
    ['D+1 G+1 B B B', W14, W13, W13],                                                // rung 18
    ['D+1 G+1 B B B', W14, W14, W14],                                                // rung 19
    ['D+1 G+1 C+1 B B', W14, W14, W14],                                              // rung 20
    ['D+1 G+1 C+1 C+1 C+1', W21, W14, W14],                                          // rung 21
    ['D+1 G+1 C+1 C+1 C+1', W22, W21, W21],                                          // rung 22
    ['D+1 G+1 C+1 C+1 C+1', W23, W22, W22],                                          // rung 23
    ['D+2 G+1 C+1 C+1 C+1', W24, W23, W23],                                          // rung 24
    ['D+2 G+2 C+1 C+1 C+1', W25, W24, W24],                                          // rung 25
    ['D+2 G+2 E+1 C+1 C+1', 'D+2 E+2 E+2 E+1 C+1', W25, W25],                        // rung 26
];
