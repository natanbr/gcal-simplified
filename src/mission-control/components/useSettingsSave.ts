// ============================================================
// Mission Control — MC Settings' Save, which asks the reducer's refusal first
// ------------------------------------------------------------
// A save that would open a window for a mission that has not run is refused by
// the reducer (settingsSaveRefusal.ts). Dispatched anyway, the panel closed as if
// it had saved. Save asks the same question at the same instant first: refused,
// the panel stays open and says why until the draft changes.
// ============================================================

import { useState } from 'react';
import { useMCDispatch, useMCState } from '../store/useMCStore';
import { refusedSettingsSave } from '../store/mcReducer';
import { refusedSaveHint } from '../store/settingsSaveRefusal';
import type { MCAction, MCSettings } from '../types';

export function useSettingsSave(draft: MCSettings, onClose: () => void) {
    const state = useMCState();
    const dispatch = useMCDispatch();
    const [refused, setRefused] = useState<{ draft: MCSettings; hint: string } | null>(null);

    const save = () => {
        // One action, one instant: the reducer judges the timestamp this check used.
        const action: MCAction = { type: 'SET_SETTINGS', settings: draft, timestamp: new Date().toISOString() };
        const phases = refusedSettingsSave(state, action);
        if (phases.length > 0) {
            setRefused({ draft, hint: refusedSaveHint(phases) });
            return;
        }
        dispatch(action);
        onClose();
    };

    // Shown for the draft it was refused for only: any edit makes a new draft object.
    return { save, refusedHint: refused?.draft === draft ? refused.hint : null };
}
