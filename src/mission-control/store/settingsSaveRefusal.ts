// ============================================================
// Mission Control — a Settings save is no start on demand
// ------------------------------------------------------------
// Only the phone manually starts a mission (owner rule 2026-11-10). The
// scheduler starts a mission whose window is open and whose occurrence has not
// run, so a save that OPENS such a window is a start from the desktop: a
// never-run evening saved to start a minute ago, or a window that closed unseen
// lengthened until it is open again, started at once with a full timer.
//
// Such a save is refused whole, by the reducer and the log alike (mcReducer.ts,
// activityLog.ts), and MC Settings says why. Refusing at the save stores
// nothing, so no clock change, reload or later save can release it.
//
// Not refused: a save that leaves every open window as it was (a window the
// scheduler would start anyway, only lengthened, or a save that changes no
// time), a window the mission already ran in (occurrenceHandled), a start
// still ahead, and a running mission given a new start (it ends, logged,
// missionReschedule.ts, and that end covers its own new window).
// ⚠️  Internal to src/mission-control/ only.
// ============================================================

import type { MCState } from '../types';
import { openOccurrence } from './missionOccurrence';
import { occurrenceHandled, type Phase } from './occurrenceHandled';

const PHASES: readonly Phase[] = ['morning', 'evening'];

/** `phase`'s open occurrence at `nowMs` in `s`, when it still needs a start; else null. */
function unrunOpenWindow(s: MCState, phase: Phase, nowMs: number) {
    const m = s.missions.find(x => x.phase === phase);
    const o = m === undefined ? null : openOccurrence(m, s.settings, new Date(nowMs));
    return o !== null && !occurrenceHandled(s, phase, o, nowMs) ? o : null;
}

/**
 * The phases whose window the save from `prev` to `next` at `nowMs` opens for
 * a mission that has not run in it: open and unrun after the save, and not
 * open and unrun at that same start before it. Empty when the save is allowed.
 */
export function windowsASaveOpens(prev: MCState, next: MCState, nowMs: number): Phase[] {
    if (!Number.isFinite(nowMs)) return [];
    return PHASES.filter(phase => {
        const after = unrunOpenWindow(next, phase, nowMs);
        if (after === null) return false;
        const before = unrunOpenWindow(prev, phase, nowMs);
        return before === null || before.startMs !== after.startMs;
    });
}

/** What MC Settings shows for a refused save: which window, and the two ways forward. */
export function refusedSaveHint(phases: readonly Phase[]): string {
    const both = phases.length > 1;
    const name = both ? 'Morning and evening windows are' : `${phases[0] === 'morning' ? 'Morning' : 'Evening'} window is`;
    return `${name} already open and ${both ? 'they have' : 'it has'} not run yet. Pick a time still ahead or a shorter duration, or start ${both ? 'them' : 'it'} from the phone.`;
}
