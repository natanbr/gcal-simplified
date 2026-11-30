// ============================================================
// Skill Progress — every game's per-game counters survive a load.
//
// The sanitizer rebuilds `byGame` over GAME_IDS (skills/types.ts) and drops
// every other key, so a game missing from that list loses its counters on
// every launch, silently: the parent's "Where practice happens" bar for it
// reads 0 however much the child played. That is how a game shipped before
// GAME_IDS was a value (a bare type union) and why this file walks the list
// itself instead of naming games one by one.
//
// verifiedRedBy (2026-11-26): run before 'invaders' was added to GAME_IDS —
// the Microbe Patrol case and both load cases went red (byGame came back
// without `invaders`); the per-game loop stayed green for the three listed.
// ============================================================

import { afterEach, describe, it, expect } from 'vitest';
import { GAME_IDS } from '../skills/types';
import { sanitizeSkillProgress } from './skillProgress';
import { loadPersistedState, STORAGE_KEY } from './useMCStore';

/** A saved day bucket naming `games`, as it sits in the persisted blob. */
function savedBlob(games: readonly string[]) {
    const byGame = Object.fromEntries(games.map((game, i) => [game, { a: 3 + i, c: 1 + i }]));
    return {
        days: {
            'math-add': [{ date: '2026-11-25', attempts: 4, firstTry: 3, offAttempts: 0, offFirstTry: 0, byGame }],
        },
    };
}

describe('per-game counters through the sanitizer', () => {
    for (const game of GAME_IDS) {
        it(`keeps the counters of ${game}`, () => {
            const repaired = sanitizeSkillProgress(savedBlob([game]));
            expect(repaired.days['math-add'][0].byGame).toEqual({ [game]: { a: 3, c: 1 } });
        });
    }

    it('keeps Microbe Patrol (invaders) beside the other games', () => {
        const repaired = sanitizeSkillProgress(savedBlob(['snake', 'invaders']));
        expect(repaired.days['math-add'][0].byGame).toEqual({
            snake: { a: 3, c: 1 },
            invaders: { a: 4, c: 2 },
        });
    });
});

describe('per-game counters through a real load (localStorage → loadPersistedState)', () => {
    afterEach(() => localStorage.removeItem(STORAGE_KEY));

    it('a saved blob with invaders counters keeps them after a relaunch', () => {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ skillProgress: savedBlob(['invaders', 'fruits']) }));

        const loaded = loadPersistedState();

        expect(loaded.skillProgress.days['math-add'][0].byGame).toEqual({
            invaders: { a: 3, c: 1 },
            fruits: { a: 4, c: 2 },
        });
    });

    it('still drops a key that names no game', () => {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ skillProgress: savedBlob(['invaders', 'not-a-game']) }));

        const loaded = loadPersistedState();

        expect(loaded.skillProgress.days['math-add'][0].byGame).toEqual({ invaders: { a: 3, c: 1 } });
    });
});
