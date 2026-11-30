// ============================================================
// Mission Control — MC Settings' Save judges the save at the instant it dispatches
// ------------------------------------------------------------
// The panel asks refusedSettingsSave before it dispatches. Checked at one instant
// and dispatched without a timestamp, the reducer stamped a later one: a save whose
// window opened between the two passed the panel's check and was refused by the
// reducer, so the panel closed as if it had saved and nothing was stored (PR 213
// review). The check and the dispatch must carry the same action.
// ============================================================

import { renderHook, act } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import type { MCAction } from '../types';

const dispatched: MCAction[] = [];
const checked: MCAction[] = [];

vi.mock('../store/useMCStore', async () => {
    const { initialState: s } = await vi.importActual<typeof import('../store/mcReducer')>('../store/mcReducer');
    return {
    useMCState: () => s,
    useMCDispatch: () => (a: MCAction) => { dispatched.push(a); },
    };
});
vi.mock('../store/mcReducer', async () => ({
    ...await vi.importActual<typeof import('../store/mcReducer')>('../store/mcReducer'),
    refusedSettingsSave: (_s: unknown, a: MCAction) => {
        checked.push(a);
        vi.setSystemTime(Date.now() + 1000); // the clock moves on before the dispatch
        return [];
    },
}));

import { useSettingsSave } from './useSettingsSave';
import { initialState } from '../store/mcReducer';

afterEach(() => { vi.useRealTimers(); dispatched.length = 0; checked.length = 0; });

describe('useSettingsSave', () => {
    it('dispatches the very action it checked, timestamp included', () => {
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(new Date(2026, 10, 18, 18, 59, 59));
        const onClose = vi.fn();
        const { result } = renderHook(() => useSettingsSave(initialState.settings, onClose));
        act(() => { result.current.save(); });

        expect(checked).toHaveLength(1);
        expect(dispatched).toHaveLength(1);
        expect(dispatched[0].timestamp, 'the reducer would judge a later instant than the panel did').toBe(checked[0].timestamp);
        expect(onClose).toHaveBeenCalledOnce();
    });
});
