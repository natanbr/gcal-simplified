import { describe, it, expect } from 'vitest';
import { initialState, mcReducer } from './mcReducer';
import type { MCState } from '../types';

// activity-stamp-boundary reads the source for writes of the two stamps. A case
// that rebuilds a mission field by field and leaves them out writes nothing, so
// only the result shows that they are gone.

const STAMPED_AT = '2026-10-01T05:00:00.000Z';
const running: MCState = {
    ...initialState,
    activeMission: 'morning',
    missions: initialState.missions.map(m => m.phase === 'morning'
        ? { ...m, active: true, startedAt: STAMPED_AT, lastActiveAt: STAMPED_AT, startsAtChangedAt: STAMPED_AT }
        : m),
};

describe('mcReducer — a Reset or a Stop of the running mission keeps its stamps', () => {
    it.each(['RESET_MISSION', 'RESET_MISSION_WITH_TIMER', 'CANCEL_MISSION'] as const)('%s', type => {
        const after = mcReducer(running, { type, missionPhase: 'morning', timestamp: '2026-10-01T05:10:00.000Z' });
        const morning = after.missions.find(m => m.phase === 'morning');
        expect(after, 'the action was not refused').not.toBe(running);
        expect(morning?.lastActiveAt).toBeDefined();
        expect(morning?.startsAtChangedAt).toBe(STAMPED_AT);
    });
});
