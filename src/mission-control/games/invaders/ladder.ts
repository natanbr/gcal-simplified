// ============================================================
// Microbe Patrol (invaders) — the difficulty ladder (data only).
// 26 rungs, table 4.5 of docs/tasks/space-invaders/design-v2-weapons.md.
// A rung is its waves; a wave is its rows, top first, one string; each
// row is 5 invaders alike. A token is a tier letter, then "+1" for a
// bubble or "+2" for a big bubble: "E+1" = tier E in a bubble.
// levels.ts parses this once, at import, and throws on a bad token.
// Like config.ts this file declares no function (sim-boundary.test.ts).
// ⚠️  Internal to src/mission-control/games/invaders/ only.
// ============================================================

const R10 = 'D+1 G+1 C+1 C+1 C+1';
const R10a = 'D+1 E+1 C+1 C+1 C+1';
const R11 = 'D+1 E+1 E+1 E+1 E+1';
const R12 = 'D+2 C+1 C+1 C+1 C+1';
const R13 = 'D+2 E+2 E+2 E+1 C+1';
const R14 = 'D+2 E+2 E+2 E+2 E+2';
const R15 = 'D+2 G+2 G+2 G+2 E+2';
const R15a = 'D+2 G+2 G+2 E+2 E+2';
const R17 = 'D+2 G+2 E+2 E+2 E+2';
const FULL = 'D+2 G+2 G+2 G+2 G+2';

export const LADDER_SOURCE: readonly (readonly string[])[] = [
    ['B B A A'],                                                                     // rung 1
    ['B A A A', 'B A A A'],                                                          // rung 2
    ['C C B B'],                                                                     // rung 3 (the first flying level)
    ['C B A A', 'B B B A'],                                                          // rung 4
    ['D C C B', 'D C C B'],                                                          // rung 5
    ['D E C C', 'D E C C'],                                                          // rung 6
    ['D E B B', 'D+1 C B B', 'D+1 C B B'],                                           // rung 7
    ['D E B B', 'D+1 C+1 B B', 'D+1 C B B'],                                         // rung 8
    ['D+1 E+1 C+1 C B', 'D+1 C+1 C+1 C+1 C', 'D+1 C+1 C+1 C+1 B'],                   // rung 9
    [R10, R10a, R10a],                                                               // rung 10
    ['D+1 G+1 E+1 C+1 C+1', R11, R11],                                               // rung 11
    [R10, 'D+2 E+1 C+1 C+1 C+1', R12, R12],                                          // rung 12
    ['D+2 G+2 E+1 C+1 C+1', R13, R13, R13],                                          // rung 13
    ['D+2 G+2 E+2 E+2 E+1', R14, R14, R14],                                          // rung 14
    [R15, R15a, R15a, R15a],                                                         // rung 15
    [FULL, R15, R15, R15],                                                           // rung 16
    [R15a, R15a, R17, R17, R17],                                                     // rung 17
    [R15a, R15a, R15a, R15a, R17],                                                   // rung 18
    [R17, R17, R17, R14, R14, R14],                                                  // rung 19
    [R17, R17, R17, R17, R17, R17],                                                  // rung 20
    [R15a, R15a, R15a, R15a, R15a, R17],                                             // rung 21
    [R15, R15, R15, R15, R15a, R15a],                                                // rung 22
    [FULL, FULL, FULL, FULL, R15, R15],                                              // rung 23
    [FULL, FULL, FULL, FULL, FULL, FULL],                                            // rung 24
    [FULL, FULL, FULL, FULL, FULL, FULL],                                            // rung 25
    [FULL, FULL, FULL, FULL, FULL, FULL],                                            // rung 26
];
