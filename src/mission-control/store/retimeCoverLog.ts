// ============================================================
// Mission Control — the log line for a save that keeps a run covering the occurrence ahead
// ------------------------------------------------------------
// A Settings save that moves a start time after the mission ran keeps that run
// covering the occurrence ahead when the run is nearer the new start than the
// window behind it (retimeCoversDay, decided at the save: retimeAheadDay,
// occurrenceHandled.ts). That occurrence then starts nothing, charges no miss
// and gets no "skipped" line: an evening run at 19:00 and moved at 20:00 to
// 06:00 never started the next day's 06:00 evening, with no trace (independent
// review of PR 209). Owner decision 2026-11-29: the rule stays, and the save
// says so in one line, naming each mission and its window.
// Written when the save leaves a covered day in force that was not in force
// before it (a save that stores the same day again writes nothing), whose
// occurrence has not closed at the save (one that closed could not have
// started at its new time) and that no run handled (the run's own day, which a
// move later the same day covers, or an outcome or a run in it: runHandled, the
// scheduler's own answer without the save). Read from the state the reducer produces,
// never decided again here, so the line and the scheduler cannot disagree.
// createLogEntry returns ONE entry per action, so this line is folded into the
// "ended" or "not started" line the same save writes (withRetimeCover).
// A cheap check comes first: a save that moves no start time of a mission that
// has run costs no reducer pass.
// ⚠️  Internal to src/mission-control/ only.
// ============================================================

import type { MCAction, MCState, Mission } from '../types';
import { deriveMissionWindow, withoutInvalidMissionTimes } from './hhmm';
import { hasClosed, nextOccurrence } from './missionOccurrence';
import { runHandled, type Phase } from './occurrenceHandled';
import type { SettingsLine } from './savedIntoWindowLog';
import { formatLogDay } from '../utils/timeUtils';

const LABEL: Record<Phase, string> = { morning: 'Morning', evening: 'Evening' };
const PHASES: readonly Phase[] = ['morning', 'evening'];

/** The covered day in force on `m`: the decision of a save stamped at or after the run's last activity (retimedOntoItsRun's gate); else null. */
function coveredDay(m: Mission | undefined): string | null {
    if (m === undefined || typeof m.retimeCoversDay !== 'string') return null;
    return Date.parse(m.lastActiveAt ?? '') <= Date.parse(m.startsAtChangedAt ?? '') ? m.retimeCoversDay : null;
}

/** The window (its start and day) of `phase` that the save from `prev` to `next` at `atMs` newly holds back for the run it had; else null. */
function heldBack(prev: MCState, next: MCState, phase: Phase, atMs: number): { phase: Phase; startsAt: string; day: string } | null {
    const after = next.missions.find(m => m.phase === phase);
    const day = coveredDay(after);
    if (after === undefined || day === null || day === coveredDay(prev.missions.find(m => m.phase === phase))) return null;
    // The occurrence the stored day names: the first after the run's last activity (as retimeAheadDay finds it).
    const o = nextOccurrence(after, next.settings, new Date(Date.parse(after.lastActiveAt ?? '')));
    if (o === null || o.day !== day || hasClosed(o, new Date(atMs))) return null;
    // Ran: the run's own day (a move later the same day), or an outcome or a run in `o` itself (runHandled,
    // ranOrConcluded's half). `o` starts after the run's last activity, so only an outcome dated on its day,
    // made under a clock running ahead, reaches that half: the occurrence is handled without the save.
    if (day === after.occurrenceDate || runHandled(next, phase, after, o, atMs)) return null;
    return { phase, startsAt: after.startsAt, day: formatLogDay(o.startMs) };
}

/**
 * The line for a SET_SETTINGS `action` made at `instant`, or null when the save
 * holds back no occurrence for the run it had. `reduced` is the save applied at
 * `instant`, shared with the "not started" line so one pass decides both.
 */
export function retimeCoverLine(state: MCState, action: Extract<MCAction, { type: 'SET_SETTINGS' }>, instant: string, reduced: () => MCState): SettingsLine | null {
    const nextSettings = { ...state.settings, ...withoutInvalidMissionTimes(action.settings) };
    // A superset of what the stamp needs: a start time that moves, of a mission that has run.
    const moved = PHASES.filter(phase => {
        const m = state.missions.find(x => x.phase === phase);
        return m?.lastActiveAt !== undefined && deriveMissionWindow(m, nextSettings).startsAt !== m.startsAt;
    });
    if (moved.length === 0) return null;
    const next = reduced();
    const held = moved.flatMap(phase => heldBack(state, next, phase, Date.parse(instant)) ?? []);
    if (held.length === 0) return null;
    if (held.length === 1) {
        const { phase, startsAt, day } = held[0];
        return {
            icon: '⏭️',
            message: `${LABEL[phase]} mission will not start its ${startsAt} window on ${day}: Settings moved its start after it ran (start it from the phone)`,
            colorKey: phase,
        };
    }
    const windows = held.map(({ phase, startsAt, day }) => `${phase} ${startsAt} on ${day}`).join(', ');
    return {
        icon: '⏭️',
        message: `Morning and evening missions will not start their windows (${windows}): Settings moved their starts after they ran (start them from the phone)`,
        colorKey: undefined,
    };
}

/** `base` (the "ended" or "not started" line the save writes, or null) with `cover` folded in after " — ": one entry per save. */
export function withRetimeCover(base: SettingsLine | null, cover: SettingsLine | null): SettingsLine | null {
    if (base === null || cover === null) return base ?? cover;
    return { icon: base.icon, message: `${base.message} — ${cover.message}`, colorKey: base.colorKey === cover.colorKey ? base.colorKey : undefined };
}
