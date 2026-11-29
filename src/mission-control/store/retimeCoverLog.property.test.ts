// ============================================================
// No Settings save holds an occurrence back silently: the property, over
// random histories (owner decision 2026-11-29)
// ------------------------------------------------------------
// A save holds back an occurrence when the scheduler counts it as handled only
// because of what the save stamped: put the mission's stamps back as they were
// before the save (startsAtChangedAt, retimeCoversDay, savedIntoWindows) and it
// would start. Each seed builds a history through the real reducer: scheduler
// starts (at an open, unhandled window), phone starts and stops, completions,
// misses, start-time moves and length saves. At every save, for each phase and
// each occurrence that has not closed at the save, the line createLogEntry
// writes for it must name every phase the save holds back (and the window and
// day, when the covered day is what holds it), and must name no covered window
// the save does not hold back. Two exceptions, each by design: the run's own
// day (it ran that day: a move later the same day starts nothing, and says
// nothing), and the known gap pinned in settings-covers-window-log.test.tsx (a
// save that ends the running mission writes only its "ended" line for the other
// phase's window it opened). Deterministic (seeded).
// ============================================================

import { describe, it, expect } from 'vitest';
import { initialState, mcReducer } from './mcReducer';
import { createLogEntry } from './activityLog';
import { hasClosed, occurrenceOn, openOccurrence, type Occurrence } from './missionOccurrence';
import { occurrenceHandled, type Phase } from './occurrenceHandled';
import { formatLogDay } from '../utils/timeUtils';
import type { MCAction, MCSettings, MCState, Mission } from '../types';

const PHASES: Phase[] = ['morning', 'evening'];
const LABEL: Record<Phase, string> = { morning: 'Morning', evening: 'Evening' };
const DURATIONS = [5, 30, 60, 90, 240];
const BASES = [new Date(2026, 10, 10), new Date(2026, 2, 7)];
/** Kept small: a property run is part of every unit run, and must stay cheap under load. */
const SEEDS = 150;
const EVENTS = 18;
const MIN = 60_000;
const HOUR = 60 * MIN;

/** mulberry32: a small seeded generator, so a failure names a seed that replays. */
function generator(seed: number): () => number {
    let a = seed;
    return () => {
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

const pad = (n: number) => String(n).padStart(2, '0');
const hhmm = (ms: number) => { const d = new Date(ms); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const when = (ms: number) => new Date(ms).toString().slice(4, 21);
const startOf = (p: Phase, t: string): Partial<MCSettings> => (p === 'morning' ? { morningStartsAt: t } : { eveningStartsAt: t });
const lengthOf = (p: Phase, d: number): Partial<MCSettings> => (p === 'morning' ? { morningDurationMins: d } : { eveningDurationMins: d });
const missionOf = (s: MCState, p: Phase): Mission => {
    const m = s.missions.find(x => x.phase === p);
    if (!m) throw new Error(`no ${p}`);
    return m;
};

/** `next` with `p`'s stamps (`fields`) put back as they were in `prev`. */
function without(prev: MCState, next: MCState, p: Phase, fields: (keyof Mission)[]): MCState {
    const before = missionOf(prev, p);
    return { ...next, missions: next.missions.map(m => (m.phase === p ? { ...m, ...Object.fromEntries(fields.map(f => [f, before[f]])) } : m)) };
}

const WINDOWS: (keyof Mission)[] = ['savedIntoWindows'];
const ALL: (keyof Mission)[] = ['startsAtChangedAt', 'retimeCoversDay', ...WINDOWS];

interface Stats { saves: number; held: number; retimeHeld: number; lines: number }

/** What the save from `prev` to `next` at `t` holds back, against the line it wrote. */
function check(prev: MCState, next: MCState, message: string, t: number, stats: Stats): string[] {
    const found: string[] = [];
    const ended = prev.activeMission !== 'none' && next.activeMission === 'none';
    for (const p of PHASES) {
        const after = missionOf(next, p);
        let retimeHeld = false;
        for (const days of [-1, 0, 1, 2]) {
            const o: Occurrence | null = occurrenceOn(after, next.settings, new Date(t), days);
            if (o === null || hasClosed(o, new Date(t)) || o.day === after.occurrenceDate) continue;
            const readAt = Math.max(t, o.startMs);
            if (!occurrenceHandled(next, p, o, readAt) || occurrenceHandled(without(prev, next, p, ALL), p, o, readAt)) continue;
            // The covered day holds it on its own: still handled with only the window entries put back.
            const byRetime = occurrenceHandled(without(prev, next, p, WINDOWS), p, o, readAt);
            if (ended && p !== prev.activeMission && !byRetime) continue; // the known gap
            stats.held++;
            const window = `${after.startsAt} window on ${formatLogDay(o.startMs)}`;
            const both = `${p} ${after.startsAt} on ${formatLogDay(o.startMs)}`;
            if (byRetime) {
                retimeHeld = true;
                stats.retimeHeld++;
                if (!message.includes(window) && !message.includes(both)) found.push(`${p} ${o.day} ${hhmm(o.startMs)}: held back by the covered day, the line does not name it: "${message}"`);
            } else if (!message.includes(`${LABEL[p]} mission`) && !message.includes('Morning and evening missions')) {
                found.push(`${p} ${o.day} ${hhmm(o.startMs)}: held back by the save, the line does not name it: "${message}"`);
            }
        }
        const claimed = new RegExp(`(${LABEL[p]} mission will not start|missions will not start their windows \\([^)]*\\b${p} )`).test(message);
        if (claimed && !retimeHeld) found.push(`${p}: the line names a covered window the save does not hold back: "${message}"`);
    }
    return found;
}

function history(seed: number, base: Date, stats: Stats): string[] {
    const r = generator(seed);
    const pick = <T,>(xs: T[]): T => xs[Math.floor(r() * xs.length)];
    const trace: string[] = [];
    const fixture: Partial<MCSettings> = {};
    for (const p of PHASES) Object.assign(fixture, startOf(p, r() < 0.5 ? hhmm(base.getTime() + Math.floor(r() * 1440) * MIN) : missionOf(initialState, p).startsAt), lengthOf(p, pick(DURATIONS)));
    let s = mcReducer(initialState, { type: 'SET_SETTINGS', settings: fixture, timestamp: new Date(0).toISOString() });
    const apply = (action: MCAction, t: number, label: string) => { s = mcReducer(s, { ...action, timestamp: new Date(t).toISOString() }); trace.push(`${when(t)} ${label}`); };
    const violations: string[] = [];
    const saveAndCheck = (settings: Partial<MCSettings>, t: number, label: string) => {
        const prev = s;
        const action: MCAction = { type: 'SET_SETTINGS', settings, timestamp: new Date(t).toISOString() };
        const message = createLogEntry(action, prev)?.message ?? '';
        apply(action, t, label);
        stats.saves++;
        if (message !== '') stats.lines++;
        const found = check(prev, s, message, t, stats);
        if (found.length > 0) violations.push(`seed ${seed} from ${base.toDateString()}: ${found.join('; ')}\n    ${trace.slice(-8).join('\n    ')}`);
    };

    let t = base.getTime() + Math.floor(r() * 6 * HOUR);
    for (let i = 0; i < EVENTS; i++) {
        const p = pick(PHASES);
        t += 1_000 + Math.floor(r() * 6 * HOUR);
        if (s.activeMission !== 'none') {
            const running = missionOf(s, s.activeMission);
            const due = Date.parse(running.startedAt ?? '') + (running.durationMins ?? Infinity) * MIN;
            if (due <= t) {
                apply({ type: 'MARK_MISSION_TIMEOUT', missionPhase: s.activeMission, origin: 'scheduler' }, t, `miss ${s.activeMission}`);
                apply({ type: 'SET_ACTIVE_MISSION', phase: 'none', origin: 'scheduler' }, t, 'end');
            }
        }
        const k = r();
        const open = openOccurrence(missionOf(s, p), s.settings, new Date(t));
        if (k < 0.2) {
            if (s.activeMission === 'none' && open && !occurrenceHandled(s, p, open, t)) apply({ type: 'SET_ACTIVE_MISSION', phase: p, origin: 'scheduler', occurrenceDate: open.day }, t, `scheduler start ${p}`);
        } else if (k < 0.28) {
            if (s.activeMission === 'none') apply({ type: 'SET_ACTIVE_MISSION', phase: p, origin: 'remote' }, t, `phone start ${p}`);
        } else if (k < 0.36) {
            if (s.activeMission !== 'none') apply({ type: 'CANCEL_MISSION', missionPhase: s.activeMission, origin: 'remote' }, t, 'phone stop');
        } else if (k < 0.44) {
            if (s.activeMission !== 'none') {
                apply({ type: 'COMPLETE_MISSION_ROUTINE', missionPhase: s.activeMission, bonusTokens: 0, origin: 'auto' }, t, 'complete');
                apply({ type: 'SET_ACTIVE_MISSION', phase: 'none', origin: 'auto' }, t, 'end');
            }
        } else if (k < 0.85) {
            // Most moves land near now, where a save covers a window or the occurrence ahead; some move both phases.
            const to = hhmm(r() < 0.7 ? t + Math.round(r() * 720 - 120) * MIN : t + Math.floor(r() * 1440) * MIN);
            const settings = r() < 0.2 ? { ...startOf('morning', to), ...startOf('evening', hhmm(t + Math.round(r() * 600) * MIN)) } : startOf(p, to);
            saveAndCheck(settings, t, `move ${JSON.stringify(settings)}`);
        } else {
            const d = pick(DURATIONS);
            saveAndCheck(lengthOf(p, d), t, `length ${p} ${d} min`);
        }
    }
    return violations;
}

describe('no Settings save holds an occurrence back silently', () => {
    it(`holds over ${SEEDS * BASES.length} random histories`, () => {
        const stats: Stats = { saves: 0, held: 0, retimeHeld: 0, lines: 0 };
        const violations = BASES.flatMap(base => Array.from({ length: SEEDS }, (_, i) => history(i * 7919 + 3, base, stats)).flat());
        expect(violations.slice(0, 3), `${violations.length} saves broke the rule`).toEqual([]);
        // Not vacuous: the histories reach both kinds of hold-back.
        // Measured 2026-11-29: 3054 saves, 273 held back, 90 of them by the covered day, 296 lines.
        expect(stats.saves, 'saves checked').toBeGreaterThan(2_000);
        expect(stats.held, 'occurrences a save held back').toBeGreaterThan(150);
        expect(stats.retimeHeld, 'held back by the covered day').toBeGreaterThan(50);
        expect(stats.lines, 'saves that wrote a line').toBeGreaterThan(150);
    }, 30_000);
});
