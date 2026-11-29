// ============================================================
// The retime line — structural boundary pin (source-reading test, the
// activity-stamp-boundary style).
//
// What this protects: a Settings save that keeps a run covering the occurrence
// ahead (retimeCoversDay) writes one line naming it (owner decision 2026-11-29),
// so a Settings skip always has a trace. The covered day has one writer,
// stampMissionActivity, which stamps it from a mission's start-time transition
// (activity-stamp-boundary.test.ts pins the writer). Three changes would bring
// the silent skip back with every behavioural test still green:
//   1. a reducer case other than SET_SETTINGS that moves a start time (a phone
//      "move start" action, say): the stamp follows it, and createLogEntry
//      writes the line only for SET_SETTINGS;
//   2. createLogEntry's SET_SETTINGS case no longer asking for the line;
//   3. the line deciding the covered day again instead of reading the one the
//      reducer stored, so the two can disagree (a later move to the same
//      instant keeps the stored decision: aheadDecision, missionActivity.ts).
// The property in store/retimeCoverLog.property.test.ts checks the line against
// the scheduler's own answer over random histories; this pins the wiring.
//
// verifiedRedBy (proven 2026-11-29): add `startsAt: '07:00',` to the mission
// map of the RESET_MISSION case in mcReducer.ts — the reducer-case test names
// RESET_MISSION; replace the retimeCoverLine call in the SET_SETTINGS case of
// activityLog.ts with null — the createLogEntry test fails; make
// retimeCoverLog.ts import retimeAheadDay and re-export it — the last test fails.
// ============================================================

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const mcRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (path: string) => readFileSync(join(mcRoot, path), 'utf8');
/** Code without comments, so a comment that explains the rule does not count as code. */
const code = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');

/** A write of a mission's start time: the one derivation, or the field in a literal or an assignment. */
const START_WRITE = /deriveMissionWindow\(|\bstartsAt\??\s*:|\.startsAt\s*=(?!=)/;

describe('the retime line', () => {
    it('recognises every form of start-time write, and not a read', () => {
        expect(['...deriveMissionWindow(m, s)', '{ ...m, startsAt: t }', 'm.startsAt = t;'].filter(l => !START_WRITE.test(l))).toEqual([]);
        expect(['const t = m.startsAt;', 'if (m.startsAt === t) return;'].filter(l => START_WRITE.test(l))).toEqual([]);
    });

    it('a start time moves in no reducer case but SET_SETTINGS, the one createLogEntry writes the line for', () => {
        const lines = code(read('store/mcReducer.ts')).split('\n');
        const start = lines.findIndex(l => l.includes('function _mcReducer'));
        expect(start, 'could not locate _mcReducer').toBeGreaterThan(0);
        const moving = new Set<string>();
        let current = '(before any case)';
        for (const line of lines.slice(start)) {
            const match = /^\s*case\s+'([A-Z_]+)'/.exec(line);
            if (match) current = match[1];
            if (START_WRITE.test(line)) moving.add(current);
        }
        expect([...moving], 'a case that moves a start time stamps a covered day createLogEntry never reports').toEqual(['SET_SETTINGS']);
    });

    it("is asked by createLogEntry's SET_SETTINGS case", () => {
        const source = code(read('store/activityLog.ts'));
        const start = source.indexOf("case 'SET_SETTINGS'");
        const end = source.indexOf("case 'MARK_MISSION_TIMEOUT'");
        expect(start, 'the SET_SETTINGS case is found').toBeGreaterThan(-1);
        expect(end, 'the case after it is found').toBeGreaterThan(start);
        expect(source.slice(start, end)).toMatch(/\bretimeCoverLine\(/);
    });

    it('reads the covered day the reducer stored, and never decides it again', () => {
        const source = code(read('store/retimeCoverLog.ts'));
        expect(source, 'reads the stored decision').toMatch(/\.retimeCoversDay\b/);
        expect(source, 'decides nothing itself').not.toMatch(/\b(retimeAheadDay|aheadDecision|nearerToStartOf|movedStamp)\b/);
    });
});
