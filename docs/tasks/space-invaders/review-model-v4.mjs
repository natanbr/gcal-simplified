// Microbe Patrol: review-brief-v2 PROPOSAL model (v4) — throwaway, NOT repo code. Built from design-v2-weapons.md
// Appendix A (v3 + WP5 H_SCALE): same geometry, flight sim and h; new weapon numbers, reward rule, ladder waves.
//   node model-v4.mjs        (env: V4_SPLIT_GAP=20, V4_WAVES=v3, V4_ORDER=rockets-first, V4_ALPHA=0.5, V4_MAX_SURCHARGE=4, V4_LATE=grow, V4_CARRIERS=1)
// v3 (2026-11-28) builds in the owner's answers: 1-2 right earns nothing; split = +0.25x per part up to
// 2.5x, every pellet at the cannon's full power and the volley slower; pierce has 3 levels; a mild
// discount for a weak loadout; a star capsule once everything is maxed. And from L3 the rows fly
// predefined paths (entry loops, a hook along the ship's row), so the hit rate on moving rows is
// measured here on moving geometry and folded into the ladder.
// Geometry is the real game's: 600x800 field, 5 columns at pitch 85 from x 130, rows from y 170
// (4 rows) or y 100 (5 rows), sway +-60, ship at y 700, nose at y 660, ship speed 6 px/f.

// ---------------- rng ----------------
function mulberry32(seed) {
    let a = seed >>> 0;
    return function next() {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

// ---------------- geometry ----------------
const COLS = 5, PITCH = 85, LEFT_X = 130, NOSE_Y = 660, FIELD_W = 600;
const SHIP_MIN = 44, SHIP_MAX = 556, SWAY = 60, SHIP_SPEED = 6;
const HALF = 23;                 // average enemy half box (A21 B26 C24 D24 E26 G30)
const SHOT_HH = 12;
const MISSILE_HALF = 8;
const DEG = Math.PI / 180;

/**
 * One "typical formation" state: a 5-column formation after K bottom-first kills
 * (K uniform over the wave's life), random sway, the ship lined up (+-10 px) under
 * a random front-line invader (the lowest live one of its column).
 */
function sampleState(rng, rows) {
    const top = rows === 5 ? 100 : 170;
    const alive = new Array(COLS).fill(rows);
    const total = COLS * rows;
    const kills = Math.floor(rng() * total);
    for (let k = 0; k < kills; k++) {
        const nonEmpty = [];
        for (let c = 0; c < COLS; c++) if (alive[c] > 0) nonEmpty.push(c);
        alive[nonEmpty[Math.floor(rng() * nonEmpty.length)]] -= 1;
    }
    const sway = (rng() * 2 - 1) * SWAY;
    const enemies = [];
    for (let c = 0; c < COLS; c++) for (let r = 0; r < alive[c]; r++) enemies.push({ x: LEFT_X + c * PITCH + sway, y: top + r * PITCH, c, r });
    const front = [];
    for (let c = 0; c < COLS; c++) if (alive[c] > 0) front.push(enemies.find(e => e.c === c && e.r === alive[c] - 1));
    const target = front[Math.floor(rng() * front.length)];
    const shipX = Math.min(SHIP_MAX, Math.max(SHIP_MIN, target.x + (rng() * 2 - 1) * 10));
    return { enemies, shipX };
}
const SAMPLES = 5000;
const STATES = [mulberry32(11), mulberry32(12)].flatMap((rng, i) =>
    Array.from({ length: SAMPLES }, () => sampleState(rng, i === 0 ? 4 : 5))); // 50/50 blend of 4- and 5-row waves

/** Enemies a straight shot at angle theta (from vertical) crosses, nearest first. */
function rayHits(s, theta, hw, hh) {
    const t = Math.tan(theta);
    const out = [];
    for (const e of s.enemies) {
        const x = s.shipX + (NOSE_Y - e.y) * t;
        if (x < 0 || x > FIELD_W) continue;
        if (Math.abs(x - e.x) < HALF + hw + (HALF + hh) * Math.abs(t)) out.push(e);
    }
    return out.sort((a, b) => b.y - a.y);
}

// "Unaimed" states: the same formations, but the ship anywhere on its rail (uniform x), not lined up.
// FP on these over FP on the lined-up states = how much a loadout still does when the child does not aim.
const STATES_U = [mulberry32(21), mulberry32(22)].flatMap((rng, i) =>
    Array.from({ length: SAMPLES }, () => {
        const s = sampleState(rng, i === 0 ? 4 : 5);
        s.shipX = SHIP_MIN + rng() * (SHIP_MAX - SHIP_MIN);
        return s;
    }));
const SETS = { aimed: STATES, unaimed: STATES_U };

// ---------------- weapon tables ----------------
const FPS = 60;
// W = the v3 weapons AS BUILT (config.ts). The flight simulation (waveSim) and the geometry read only the
// geometric parts of W (box sizes, laser strip, lightning reach and jump, missile window/blast/speed), and
// the moving hit rate h is a ratio, so the v4 intervals and damages below leave h unchanged.
const W = {
    bullet: { interval: 18, power: [1, 1.5, 2, 3, 4], halfW: 5, fanDeg: 4 },
    missile: { interval: 90, perMissile: [2, 1.9, 1.8, 1.7, 1.6], blast: 90, splash: 0.5, window: 150, spreadVx: 2, speed: 7 },
    electric: { interval: 60, strength: [1, 1.5, 2, 2.5, 3], reachX: 100, chainRange: 130 },
    laser: { interval: 60, ttl: 18, width: [8, 11, 14, 17, 20], pulse: [1, 1.4, 1.8, 2.2, 2.6], fanDeg: 4, hitHalf: 10 },
};
const SPLIT_TARGET = n => (n <= 1 ? 1 : 1.5 + 0.25 * (n - 2));      // v3 (Q2)
const LASER_TARGET = n => (n <= 1 ? 1 : 1 + 0.25 * (n - 1));        // v3 and v4
const PIERCE_MAX = 3;
const TRACKS_V3 = {
    cannon: ['M', 'M', 'M', 'M', 'M'], split: ['M', 'M', 'M', 'M', 'M'], pierce: ['M', 'M', 'M'],
    missile: ['M', 'M', 'S', 'M', 'S', 'M', 'M'], electric: ['M', 'S', 'M', 'S', 'M', 'S', 'M', 'S', 'M', 'S'],
    laser: ['M', 'M', 'S', 'M', 'S', 'M', 'S', 'M', 'S', 'S'],
};

// ---- PROPOSAL v4 (review-brief-v2.md section 7). Every number here is a proposal, not code.
const V4 = {
    // Power Cannon: 6 levels. i = frames between volleys, p = bolt power. Power steps are the ones that change a
    // tier's hit count (1.34: C 4->3, E 8->6; 1.6: D 3->2; 2: B 2->1, C 3->2).
    cannon: [{ i: 18, p: 1 }, { i: 15, p: 1 }, { i: 15, p: 1.34 }, { i: 15, p: 1.6 }, { i: 13, p: 1.6 }, { i: 13, p: 2 }],
    splitGapDeg: Number(process.env.V4_SPLIT_GAP ?? 20),  // degrees between neighbouring bolts (v3: 4)
    splitWorth: [1, 1.2, 1.32, 1.42],                     // parts 1..4: worth x of the unsplit cannon (owner: "about 1.5x")
    drillPeriod: 3,                                       // every 3rd volley is a drill volley (passes = Drill level)
    missile: { interval: 120, perMissile: [1.5, 1.4, 1.3] }, // 1, 2, 3 rockets; blast 90 / splash 0.5 as v3
    electric: { interval: 90, strength: [1, 1.5] },       // jumps 0..3, reach and jump range as v3
    laser: { interval: 120, pulse: [1, 1.3, 1.6] },       // beams 1..3, each extra beam +0.25x (as v3)
};
const TRACKS = {
    cannon: ['M', 'M', 'M', 'M', 'M', 'M'],     // 18f P1, faster, bigger, bigger, faster, mega
    split: Array(Number(process.env.V4_SPLIT_MAX ?? 3)).fill('M'), // 2, 3, 4 bolts (V4_SPLIT_MAX=2: 2 and 3 bolts only)
    pierce: ['M', 'M', 'M'],                    // drill volley passes 1, 2, 3
    missile: ['M', 'M', 'S', 'M', 'S'],         // 1 rocket, 2 rockets, Aim, 3 rockets, Freeze
    electric: ['M', 'S', 'M', 'S', 'S'],        // zap, +1 jump, stronger, +1 jump, +1 jump
    laser: ['M', 'M', 'S', 'M', 'S'],           // beam, thicker, x2, thicker, x3
};
const IDS = Object.keys(TRACKS);
const MAXL = Object.fromEntries(IDS.map(id => [id, TRACKS[id].length]));
const MAXL_V3 = Object.fromEntries(IDS.map(id => [id, TRACKS_V3[id].length]));
function stageOn(tracks, id, level) {
    let main = 0, sub = 0;
    for (let i = 0; i < level; i++) (tracks[id][i] === 'M' ? main++ : sub++);
    return { main, sub };
}
const stage = (id, level) => stageOn(TRACKS, id, level);

// ---------------- hits per firing (Monte Carlo over a state set) ----------------
const memo = new Map();
const cached = (key, f) => (memo.has(key) ? memo.get(key) : (memo.set(key, f()), memo.get(key)));
const avgOn = (set, f) => SETS[set].reduce((a, s) => a + f(s), 0) / SETS[set].length;
const fanAngle = (i, n, gapDeg) => (i - (n - 1) / 2) * gapDeg * DEG;

/** Germs hit per volley of n bolts fanned gapDeg apart, each passing through up to k germs. */
const bulletHitsG = (n, k, gapDeg, set = 'aimed') => cached(`b${n}.${k}.${gapDeg}.${set}`, () => avgOn(set, s => {
    let t = 0;
    for (let i = 0; i < n; i++) t += Math.min(rayHits(s, fanAngle(i, n, gapDeg), W.bullet.halfW, SHOT_HH).length, 1 + k);
    return t;
}));
const bulletHits = (n, k) => bulletHitsG(n, k, W.bullet.fanDeg, 'aimed');
const laserHits = (n, set = 'aimed') => cached(`l${n}.${set}`, () => avgOn(set, s => {
    let t = 0;
    for (let i = 0; i < n; i++) {
        const a = (i - (n - 1) / 2) * W.laser.fanDeg * DEG, dx = Math.sin(a), dy = -Math.cos(a);
        for (const e of s.enemies) {
            const ex = e.x - s.shipX, ey = e.y - NOSE_Y;
            if (ex * dx + ey * dy > 0 && Math.abs(ex * dy - ey * dx) < W.laser.hitHalf + HALF) t += 1;
        }
    }
    return t;
}));
const electricHits = (jumps, set = 'aimed') => cached(`e${jumps}.${set}`, () => avgOn(set, s => {
    let cur = null, best = Infinity;
    for (const e of s.enemies) {
        if (Math.abs(e.x - s.shipX) > W.electric.reachX) continue;
        const d = Math.hypot(e.x - s.shipX, e.y - NOSE_Y);
        if (d < best) { best = d; cur = e; }
    }
    if (!cur) return 0;
    const struck = new Set([cur]);
    for (let j = 0; j < jumps; j++) {
        let nxt = null, nb = W.electric.chainRange;
        for (const e of s.enemies) {
            if (struck.has(e)) continue;
            const d = Math.hypot(e.x - cur.x, e.y - cur.y);
            if (d <= nb) { nb = d; nxt = e; }
        }
        if (!nxt) break;
        struck.add(nxt);
        cur = nxt;
    }
    return struck.size;
}));
/** Damage units per volley for missile damage 1: a direct hit is 1, each invader in the blast 0.5. */
const missileUnits = (m, aim, set = 'aimed') => cached(`m${m}.${aim}.${set}`, () => avgOn(set, s => {
    const { blast, splash, window, spreadVx, speed } = W.missile;
    const targets = aim ? s.enemies.filter(e => Math.abs(e.x - s.shipX) <= window)
        .sort((a, b) => Math.hypot(a.x - s.shipX, a.y - NOSE_Y) - Math.hypot(b.x - s.shipX, b.y - NOSE_Y)) : [];
    let t = 0;
    for (let k = 0; k < m; k++) {
        let struck;
        if (targets.length > 0) struck = targets[k % targets.length];
        else {
            const vx = m === 1 ? 0 : spreadVx * ((2 * k) / (m - 1) - 1);
            struck = rayHits(s, Math.atan2(vx, speed), MISSILE_HALF, MISSILE_HALF)[0];
        }
        if (!struck) continue;
        t += 1;
        for (const e of s.enemies) if (e !== struck && Math.hypot(e.x - struck.x, e.y - struck.y) <= blast) t += splash;
    }
    return t;
}));

// ---- v3 split intervals (as built), for the v3 comparison
const round01 = x => Math.round(x * 100) / 100;
const SPLIT_INTERVAL = [W.bullet.interval];
for (let n = 2; n <= 6; n++) {
    const prevShare = W.bullet.interval / SPLIT_INTERVAL[n - 2];
    const target = (SPLIT_TARGET(n) * bulletHits(1, 0)) / bulletHits(n, 0);
    let floor = 0;
    for (let k = 0; k <= PIERCE_MAX; k++) floor = Math.max(floor, (prevShare * bulletHits(n - 1, k) * 1.01) / bulletHits(n, k));
    let interval = Math.round(W.bullet.interval / Math.max(target, floor));
    while (W.bullet.interval / interval < floor - 1e-12) interval--;
    SPLIT_INTERVAL.push(interval);
}
const laserShare = n => (n <= 1 ? 1 : round01((LASER_TARGET(n) * laserHits(1)) / laserHits(n)));

/** v3 FP (as built), on a state set. */
function fpPartsV3(L, set = 'aimed') {
    const parts = { bullet: 0, missile: 0, electric: 0, laser: 0 };
    const p = Math.max(1, L.cannon), n = 1 + L.split, k = L.pierce;
    parts.bullet = (FPS / SPLIT_INTERVAL[n - 1]) * W.bullet.power[p - 1] * bulletHitsG(n, k, W.bullet.fanDeg, set);
    if (L.missile > 0) {
        const st = stageOn(TRACKS_V3, 'missile', L.missile);
        parts.missile = (FPS / W.missile.interval) * W.missile.perMissile[st.main - 1] * missileUnits(st.main, st.sub >= 1, set);
    }
    if (L.electric > 0) {
        const st = stageOn(TRACKS_V3, 'electric', L.electric);
        parts.electric = (FPS / W.electric.interval) * W.electric.strength[st.main - 1] * electricHits(st.sub, set);
    }
    if (L.laser > 0) {
        const st = stageOn(TRACKS_V3, 'laser', L.laser);
        const beams = 1 + st.sub;
        parts.laser = (FPS / W.laser.interval) * W.laser.pulse[st.main - 1] * laserShare(beams) * laserHits(beams, set);
    }
    return parts;
}

// ---- v4 FP
/** Split share of the volley rate: makes n bolts worth V4.splitWorth[n-1] x the unsplit cannon (lined up, no drill). */
// Split share of the volley rate (as v3 SPLIT_INTERVAL): n bolts are worth V4.splitWorth[n-1] x the unsplit cannon
// (lined up, no drill), raised where needed so that adding a bolt never lowers FP at any Drill level 0..3 (+1 %).
const mixDrill = (n, k) => { const P = V4.drillPeriod, g = V4.splitGapDeg, h0 = bulletHitsG(n, 0, g); return k > 0 ? ((P - 1) * h0 + bulletHitsG(n, k, g)) / P : h0; };
const SPLIT_SHARE_V4 = [1];
for (let n = 2; n <= 4; n++) {
    const target = (V4.splitWorth[n - 1] * bulletHitsG(1, 0, V4.splitGapDeg)) / bulletHitsG(n, 0, V4.splitGapDeg);
    let floor = 0;
    for (let k = 0; k <= 3; k++) floor = Math.max(floor, (SPLIT_SHARE_V4[n - 2] * mixDrill(n - 1, k) * 1.01) / mixDrill(n, k));
    SPLIT_SHARE_V4.push(Math.max(target, floor));
}
const splitShareV4 = n => SPLIT_SHARE_V4[Math.max(1, n) - 1];
function fpParts(L, set = 'aimed') {
    const parts = { bullet: 0, missile: 0, electric: 0, laser: 0 };
    const c = V4.cannon[Math.max(1, L.cannon) - 1], n = 1 + L.split, k = L.pierce, P = V4.drillPeriod, g = V4.splitGapDeg;
    const h0 = bulletHitsG(n, 0, g, set), hk = k > 0 ? bulletHitsG(n, k, g, set) : h0;
    parts.bullet = (FPS / c.i) * c.p * splitShareV4(n) * (((P - 1) * h0 + hk) / P);
    if (L.missile > 0) {
        const st = stage('missile', L.missile);
        parts.missile = (FPS / V4.missile.interval) * V4.missile.perMissile[st.main - 1] * missileUnits(st.main, st.sub >= 1, set);
    }
    if (L.electric > 0) {
        const st = stage('electric', L.electric);
        parts.electric = (FPS / V4.electric.interval) * V4.electric.strength[st.main - 1] * electricHits(st.sub, set);
    }
    if (L.laser > 0) {
        const st = stage('laser', L.laser);
        const beams = 1 + st.sub;
        parts.laser = (FPS / V4.laser.interval) * V4.laser.pulse[st.main - 1] * laserShare(beams) * laserHits(beams, set);
    }
    return parts;
}
const sumParts = p => p.bullet + p.missile + p.electric + p.laser;
const fp = L => sumParts(fpParts(L));
const fpV3 = L => sumParts(fpPartsV3(L));
const BASE = { cannon: 1, split: 0, pierce: 0, missile: 0, electric: 0, laser: 0 };
const MAXED = Object.fromEntries(IDS.map(id => [id, MAXL[id]]));
const MAXED_V3 = Object.fromEntries(IDS.map(id => [id, MAXL_V3[id]]));
const FP_BASE = fp(BASE);
const STEPS_TOTAL = IDS.reduce((a, id) => a + MAXL[id], 0) - 1;

// ---------------- formatting ----------------
const f1 = x => x.toFixed(1), f2 = x => x.toFixed(2);
function table(head, rows) {
    const w = head.map((h, i) => Math.max(h.length, ...rows.map(r => String(r[i]).length)));
    const line = r => '| ' + r.map((c, i) => String(c).padEnd(w[i])).join(' | ') + ' |';
    return [line(head), '|' + w.map(x => '-'.repeat(x + 2)).join('|') + '|', ...rows.map(line)].join('\n');
}

// ---------------- flight paths (sampled by arc length, like the game's tables) ----------------
const PATH_STEP = 2;                       // px of path between two samples
const TRAIN_GAP = 64;                      // px of path between two invaders of one row
const SETTLE_FRAMES = 40, LEAVE_FRAMES = 50, PAIR_LEAD = 40, PAIR_STAGGER = 60;
const BAND_TOP = 700 - 22 - 30;            // SHIP_Y - SHIP_HIT_HALF_H - the biggest ENEMY_HALF: 648
const HOOK_REACH = 330;                    // the hook's farthest invader centre from its wall
const FREE_FROM = HOOK_REACH + 30 + 15 + 15; // + ENEMY_HALF max + SHIP_HIT_HALF_W + margin = 390
const norm = (x, y) => { const d = Math.hypot(x, y); return [x / d, y / d]; };
function seg(f, n = 1500) { const pts = []; for (let i = 0; i <= n; i++) pts.push(f(i / n)); return pts; }
const line = (a, b) => seg(u => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u], 400);
const arc = (cx, cy, r, t0, t1) => seg(u => { const t = t0 + (t1 - t0) * u; return [cx + r * Math.cos(t), cy + r * Math.sin(t)]; }, 600);
const bezier = (p0, p1, p2, p3) => seg(u => { const a = 1 - u; return [0, 1].map(k => a * a * a * p0[k] + 3 * a * a * u * p1[k] + 3 * a * u * u * p2[k] + u * u * u * p3[k]); });
function joinPieces(pieces) { const out = []; for (const p of pieces) out.push(...(out.length ? p.slice(1) : p)); return out; }
function resample(pts) {
    const xs = [pts[0][0]], ys = [pts[0][1]];
    let carry = 0;
    for (let i = 1; i < pts.length; i++) {
        let [ax, ay] = pts[i - 1];
        const [bx, by] = pts[i];
        let len = Math.hypot(bx - ax, by - ay);
        while (carry + len >= PATH_STEP) {
            const t = (PATH_STEP - carry) / len;
            ax += (bx - ax) * t; ay += (by - ay) * t;
            xs.push(ax); ys.push(ay);
            len = Math.hypot(bx - ax, by - ay); carry = 0;
        }
        carry += len;
    }
    return { xs, ys };
}
const lane = (x0, x1, y0) => seg(u => { const x = x0 + (x1 - x0) * u; return [x, y0 + 30 * Math.sin((2 * Math.PI * Math.abs(x - x0)) / 130)]; }, 800);
const LOOP_DEFS = {
    circle: { start: [300, 130], tangent: [1, 0], loop: () => arc(300, 240, 110, -Math.PI / 2, 1.5 * Math.PI) },
    ellipse: { start: [300, 130], tangent: [1, 0], loop: () => seg(u => { const t = -Math.PI / 2 + 2 * Math.PI * u; return [300 + 200 * Math.cos(t), 220 + 90 * Math.sin(t)]; }) },
    snake: { start: [170, 150], tangent: norm(1, (30 * 2 * Math.PI) / 130), loop: () => joinPieces([lane(170, 430, 150), arc(430, 220, 70, -Math.PI / 2, Math.PI / 2), lane(430, 170, 290), arc(170, 220, 70, Math.PI / 2, 1.5 * Math.PI)]) },
    figure8: { start: [300, 230], tangent: norm(200, 160), loop: () => seg(u => { const t = 2 * Math.PI * u; return [300 + 200 * Math.sin(t), 230 + 80 * Math.sin(2 * t)]; }) },
    wide: { start: [300, 130], tangent: [1, 0], loop: () => seg(u => { const t = -Math.PI / 2 + 2 * Math.PI * u; return [300 + 340 * Math.cos(t), 200 + 70 * Math.sin(t)]; }) },
};
const ENTRY_FROM = [-50, 60], ENTRY_DIR = norm(1, 0.25);
function buildLoopPath(id) {
    const d = LOOP_DEFS[id];
    const p1 = [ENTRY_FROM[0] + 160 * ENTRY_DIR[0], ENTRY_FROM[1] + 160 * ENTRY_DIR[1]];
    const p2 = [d.start[0] - 160 * d.tangent[0], d.start[1] - 160 * d.tangent[1]];
    const entry = resample(bezier(ENTRY_FROM, p1, p2, d.start));
    const loop = resample(d.loop());
    return { id, closed: true, xs: [...entry.xs, ...loop.xs.slice(1)], ys: [...entry.ys, ...loop.ys.slice(1)], loopStart: entry.xs.length - 1 };
}
function buildOpen(id, pts) { const r = resample(pts); return { id, closed: false, xs: r.xs, ys: r.ys, loopStart: 0 }; }
const PATHS = {
    circle: buildLoopPath('circle'),
    ellipse: buildLoopPath('ellipse'),
    snake: buildLoopPath('snake'),
    figure8: buildLoopPath('figure8'),
    wide: buildLoopPath('wide'),
    // Loop-de-loops across the field: enters off the left edge, leaves off the right one.
    loops: buildOpen('loops', seg(u => { const w = 4.9 * u; return [-40 + 140 * w - 45 * Math.sin(2 * Math.PI * w), 200 - 45 * Math.cos(2 * Math.PI * w)]; }, 4000)),
    // The hook (left-wall version): down the wall, along the ship's row, a U-turn up, away from the free lane.
    hook: buildOpen('hook', joinPieces([line([50, -60], [50, 640]), arc(110, 640, 60, Math.PI, Math.PI / 2), line([110, 700], [270, 700]),
        arc(270, 640, 60, Math.PI / 2, -Math.PI / 2), arc(270, 480, 100, Math.PI / 2, Math.PI)])),
};
for (const P of Object.values(PATHS)) {
    P.end = P.xs.length - 1;
    P.loopLen = P.end - P.loopStart;
    P.bandIn = P.ys.findIndex(y => y >= BAND_TOP);
    P.bandOut = P.bandIn < 0 ? -1 : P.ys.length - 1 - [...P.ys].reverse().findIndex(y => y >= BAND_TOP);
    P.maxY = Math.max(...P.ys.filter((_, i) => P.xs[i] >= 0 && P.xs[i] <= FIELD_W));
    P.maxX = Math.max(...P.xs);
    let off = 0;
    for (let i = P.loopStart; i <= P.end; i++) if (P.xs[i] < 0 || P.xs[i] > FIELD_W || P.ys[i] < 0) off++;
    P.offShare = off / (P.end - P.loopStart + 1);
}
const LOOP_IDS = ['circle', 'ellipse', 'snake', 'figure8', 'wide', 'loops'];
/** Which loops a level's waves roll from (pressure by LEVEL). */
const LOOPS_OF_LEVEL = L => (L <= 2 ? [] : L === 3 ? ['circle'] : L === 4 ? ['circle', 'ellipse'] : L === 5 ? ['ellipse', 'snake']
    : L === 6 ? ['snake', 'figure8'] : L === 7 ? ['figure8', 'wide'] : L === 8 ? ['wide', 'loops'] : LOOP_IDS);
const LOOP_COUNT = L => (L < 10 ? 1 : 2);
const PATH_SPEED = L => (L < 3 ? 0 : Math.min(4, 2.6 + 0.1 * (Math.min(L, 20) - 3)));
const HOOK_SPEED = L => (L < 3 ? 0 : Math.min(4.5, 3 + 0.1 * (Math.min(L, 20) - 3)));
const DIVE_INTERVAL_S = L => (L < 3 ? Infinity : Math.max(5, 11 - 0.4 * (Math.min(L, 20) - 3)));
const swayOf = L => (L <= 2 ? 0 : L === 3 ? 0.4 : L === 4 ? 0.7 : 0.8 + 0.06 * (Math.min(L, 20) - 5));

function pointAt(P, pos, sign) {
    const idx = pos <= 0 ? 0 : pos / PATH_STEP;
    const i = Math.min(P.end - 1, Math.floor(idx)), f = Math.min(1, idx - i);
    const x = P.xs[i] + (P.xs[i + 1] - P.xs[i]) * f, y = P.ys[i] + (P.ys[i + 1] - P.ys[i]) * f;
    return [sign > 0 ? x : FIELD_W - x, y];
}
const smooth = t => t * t * (3 - 2 * t);
const onScreen = e => e.x >= 0 && e.x <= FIELD_W && e.y >= 0 && e.y <= 800;

/**
 * Plays one wave's flight on the real geometry (invaders never die: only the hit RATE is counted).
 * mode 'entry': the rows fly in (the bottom row by the hook, the others in mirrored pairs along
 * `loopId`), measured until every row has settled. 'static': every row in its slot from the start.
 * 'dives': every row in its slot, and a row dives (leave, hook, settle back) every DIVE_INTERVAL.
 * The bot re-aims every 12 frames at the invader nearest its x (a child aims at where a germ is,
 * not ahead of it) and runs to the free lane while a hook is coming.
 */
function waveSim(o) {
    const rng = mulberry32(o.seed);
    const R = o.rows, top = R === 5 ? 100 : 170;
    const speed = PATH_SPEED(o.L), hookV = HOOK_SPEED(o.L), swayV = swayOf(o.L);
    let swayX = (rng() * 2 - 1) * SWAY, swayDir = rng() < 0.5 ? -1 : 1;
    let shipX = o.stationary ? 300 : SHIP_MIN + rng() * (SHIP_MAX - SHIP_MIN);
    const en = [];
    for (let r = 0; r < R; r++) for (let c = 0; c < COLS; c++) en.push({ r, c, mode: 'hold', x: 0, y: 0, P: null, sign: 1, pos: 0, loops: 0, t: 0, fx: 0, fy: 0, v: 0 });
    const slotX = e => LEFT_X + e.c * PITCH + swayX, slotY = e => top + e.r * PITCH;
    for (const e of en) { e.x = slotX(e); e.y = slotY(e); }
    if (o.mode === 'entry') {
        const side = shipX <= 300 ? 1 : -1;
        for (const e of en) {
            if (e.r === R - 1) Object.assign(e, { mode: 'path', P: PATHS.hook, sign: side, pos: -e.c * TRAIN_GAP, v: hookV });
            else {
                const g = Math.floor(e.r / 2), delay = PAIR_LEAD + PAIR_STAGGER * g;
                Object.assign(e, { mode: 'path', P: PATHS[o.loopId], sign: e.r % 2 === 0 ? 1 : -1, pos: -delay * speed - e.c * TRAIN_GAP, v: speed, loops: LOOP_COUNT(o.L) });
            }
        }
    }
    const diveEvery = Math.round(DIVE_INTERVAL_S(o.L) * FPS);
    let diveTimer = 0;
    const startSettle = e => { e.mode = 'settle'; e.t = 0; e.fx = e.x; e.fy = e.y; };
    const c = { bullets: 0, bulletHits: 0, pulses: 0, beam: 0, shocks: 0, struck: 0, launches: 0, missileHits: 0, settledAt: -1, hookLives: 0 };
    const bullets = [], beams = [], missiles = [];
    let aimX = shipX, invulnerable = 0;
    for (let f = 0; f < o.frames; f++) {
        // formation sway
        if (swayV > 0) { swayX += swayDir * swayV; if (swayX >= SWAY) { swayX = SWAY; swayDir = -1; } else if (swayX <= -SWAY) { swayX = -SWAY; swayDir = 1; } }
        // invaders
        let hookSide = 0, allHold = true, bandBusy = false;
        for (const e of en) {
            if (e.mode === 'path') {
                e.pos += e.v;
                if (e.pos >= e.P.end * PATH_STEP) {
                    if (e.P.closed && e.loops > 1) { e.loops--; e.pos -= e.P.loopLen * PATH_STEP; }
                    else { [e.x, e.y] = pointAt(e.P, e.P.end * PATH_STEP, e.sign); startSettle(e); }
                }
                if (e.mode === 'path') [e.x, e.y] = pointAt(e.P, e.pos, e.sign);
            } else if (e.mode === 'leave') {
                e.t++;
                const s = smooth(Math.min(1, e.t / LEAVE_FRAMES)), hx = e.sign > 0 ? 50 : FIELD_W - 50;
                e.x = e.fx + (hx - e.fx) * s; e.y = e.fy + (-60 - e.fy) * s;
                if (e.t >= LEAVE_FRAMES) Object.assign(e, { mode: 'path', P: PATHS.hook, pos: -e.c * TRAIN_GAP, v: hookV });
            }
            if (e.mode === 'settle') {
                e.t++;
                const s = smooth(Math.min(1, e.t / SETTLE_FRAMES));
                e.x = e.fx + (slotX(e) - e.fx) * s; e.y = e.fy + (slotY(e) - e.fy) * s;
                if (e.t >= SETTLE_FRAMES) e.mode = 'hold';
            }
            if (e.mode === 'hold') { e.x = slotX(e); e.y = slotY(e); } else allHold = false;
            if (e.mode === 'leave' || (e.mode === 'path' && e.P === PATHS.hook && e.pos < PATHS.hook.bandOut * PATH_STEP)) hookSide = e.sign;
            if (e.mode === 'path' && e.y >= BAND_TOP) bandBusy = true;
        }
        if (allHold && c.settledAt < 0) c.settledAt = f;
        // a dive: one row leaves its slots for a hook on the wall nearer the ship (one hook at a time)
        if (o.mode === 'dives' && allHold && ++diveTimer >= diveEvery) {
            diveTimer = 0;
            const r = Math.floor(rng() * R), side = shipX <= 300 ? 1 : -1;
            for (const e of en) if (e.r === r) Object.assign(e, { mode: 'leave', t: 0, fx: e.x, fy: e.y, sign: side });
        }
        // the bot
        if (!o.stationary) {
            let want;
            if (hookSide !== 0) want = hookSide > 0 ? (FREE_FROM + SHIP_MAX) / 2 : FIELD_W - (FREE_FROM + SHIP_MAX) / 2;
            else {
                if (f % 12 === 0) {
                    let best = Infinity;
                    for (const e of en) if (onScreen(e) && e.y < NOSE_Y - 40 && Math.abs(e.x - shipX) < best) { best = Math.abs(e.x - shipX); aimX = e.x; }
                }
                want = aimX;
            }
            const dx = want - shipX;
            shipX = Math.min(SHIP_MAX, Math.max(SHIP_MIN, shipX + Math.max(-SHIP_SPEED, Math.min(SHIP_SPEED, dx))));
        }
        // the hook against the ship (a life, then invulnerable while the band is busy)
        if (invulnerable > 0) { if (!bandBusy) invulnerable--; }
        else for (const e of en) if (e.mode === 'path' && Math.abs(e.x - shipX) < 15 + 30 && Math.abs(e.y - 700) < 22 + 30) { c.hookLives++; invulnerable = 120; break; }
        const measuring = o.mode !== 'entry' || c.settledAt < 0;
        // weapons (counted only)
        if (f % W.bullet.interval === 0) { bullets.push({ x: shipX, y: NOSE_Y, live: measuring }); if (measuring) c.bullets++; }
        for (const b of bullets) {
            if (b.dead) continue;
            b.y -= 12;
            if (b.y < -20) { b.dead = true; continue; }
            for (const e of en) if (onScreen(e) && Math.abs(e.x - b.x) < 5 + HALF && Math.abs(e.y - b.y) < SHOT_HH + HALF) { b.dead = true; if (b.live) c.bulletHits++; break; }
        }
        if (f % W.laser.interval === 9 && measuring) { beams.push({ x: shipX, ttl: W.laser.ttl }); c.pulses++; }
        for (const bm of beams) {
            if (bm.ttl <= 0) continue;
            bm.ttl--;
            for (const e of en) if (onScreen(e) && e.y < NOSE_Y && Math.abs(e.x - bm.x) < W.laser.hitHalf + HALF) c.beam += 1 / W.laser.ttl;
        }
        if (f % W.electric.interval === 13 && measuring) {
            c.shocks++;
            let cur = null, best = Infinity;
            for (const e of en) if (onScreen(e) && e.y < NOSE_Y && Math.abs(e.x - shipX) <= W.electric.reachX) { const d = Math.hypot(e.x - shipX, e.y - NOSE_Y); if (d < best) { best = d; cur = e; } }
            if (cur) {
                const struck = new Set([cur]);
                for (let j = 0; j < 2; j++) {
                    let nxt = null, nb = W.electric.chainRange;
                    for (const e of en) if (!struck.has(e) && onScreen(e) && e.y < NOSE_Y) { const d = Math.hypot(e.x - cur.x, e.y - cur.y); if (d <= nb) { nb = d; nxt = e; } }
                    if (!nxt) break;
                    struck.add(nxt); cur = nxt;
                }
                c.struck += struck.size;
            }
        }
        if (f % W.missile.interval === 3 && measuring) {
            c.launches++;
            let tgt = null, best = Infinity;
            for (const e of en) if (onScreen(e) && e.y < NOSE_Y && Math.abs(e.x - shipX) <= W.missile.window) { const d = Math.hypot(e.x - shipX, e.y - NOSE_Y); if (d < best) { best = d; tgt = e; } }
            if (tgt) missiles.push({ x: shipX, y: NOSE_Y, vx: 0, vy: -W.missile.speed, tgt, life: 150 });
        }
        for (const m of missiles) {
            if (m.life <= 0) continue;
            m.life--;
            if (!onScreen(m.tgt)) { m.life = 0; continue; }
            const dx = m.tgt.x - m.x, dy = m.tgt.y - m.y, d = Math.hypot(dx, dy);
            if (d < MISSILE_HALF + HALF) { c.missileHits++; m.life = 0; continue; }
            const s = W.missile.speed;
            if (d < 60) { m.vx = (dx / d) * s; m.vy = (dy / d) * s; }
            else { m.vx += ((dx / d) * s - m.vx) * 0.12; m.vy += ((dy / d) * s - m.vy) * 0.12; const k = s / Math.hypot(m.vx, m.vy); m.vx *= k; m.vy *= k; }
            m.x += m.vx; m.y += m.vy;
        }
        if (o.mode === 'entry' && c.settledAt >= 0 && f > c.settledAt + 120) break;
    }
    return c;
}

/** Hit-rate factors per level: moving / static, per weapon family; the entry time; the hold-with-dives factor. */
const REPS = 16;
const FLIGHT = {};
function rates(sum) { return { bullet: sum.bulletHits / sum.bullets, laser: sum.beam / sum.pulses, electric: sum.struck / sum.shocks, missile: sum.missileHits / sum.launches }; }
function addInto(a, c) { for (const k of Object.keys(c)) a[k] = (a[k] ?? 0) + c[k]; return a; }
function measureFlight(L) {
    const rows = L <= 8 ? 4 : 5;
    const loops = LOOPS_OF_LEVEL(L);
    const entry = {}, still = {}, dives = {}, hold = {};
    const perLoop = {};
    let settledFrames = 0, runs = 0;
    for (const id of loops) {
        const one = {}, oneStill = {};
        for (let rep = 0; rep < REPS; rep++) {
            const seed = 9000 + L * 100 + LOOP_IDS.indexOf(id) * 10 + rep;
            const m = waveSim({ L, loopId: id, rows, mode: 'entry', frames: 5000, seed });
            const frames = m.settledAt;
            settledFrames += frames; runs++;
            const s = waveSim({ L, loopId: id, rows, mode: 'static', frames, seed });
            addInto(one, m); addInto(oneStill, s);
        }
        addInto(entry, one); addInto(still, oneStill);
        const rm = rates(one), rs = rates(oneStill);
        perLoop[id] = { bullet: Math.min(1, rm.bullet / rs.bullet), laser: Math.min(1, rm.laser / rs.laser), electric: Math.min(1, rm.electric / rs.electric), missile: Math.min(1, rm.missile / rs.missile) };
    }
    for (let rep = 0; rep < REPS; rep++) {
        const seed = 7000 + L * 100 + rep;
        addInto(dives, waveSim({ L, rows, mode: 'dives', frames: 3600, seed }));
        addInto(hold, waveSim({ L, rows, mode: 'static', frames: 3600, seed }));
    }
    const re = rates(entry), rs = rates(still), rd = rates(dives), rh = rates(hold);
    // Capped at 1: a moving row is never easier than a settled one. Above 1 is the bot's 12-frame
    // re-aim lagging a fast-swaying formation (sway 1.3-1.7 px/f from L14), not a real gain.
    const ratio = (a, b) => Object.fromEntries(Object.keys(a).map(k => [k, Math.min(1, a[k] / b[k])]));
    return { entryS: settledFrames / runs / FPS, entry: ratio(re, rs), hold: ratio(rd, rh), perLoop };
}
// PROPOSAL v4 (section 7.5): path pressure stops rising after L16 (V4_LATE=grow keeps the v3 rise to L20).
const LATE_CAP = process.env.V4_LATE !== "grow";
for (let L = 3; L <= 20; L++) FLIGHT[L] = LATE_CAP && L > 16 ? FLIGHT[16] : measureFlight(L);
// WP5 calibration (4.10): the balance bot's effective moving hit rate in the real sim over this model's, per
// level, where the h it implies differs by more than 0.15. It scales every family's entry and hold h. {} gives
// the uncalibrated v3 output.
const H_SCALE = { 7: 0.739, 8: 0.61, 12: 0.825, 17: 0.827, 18: 0.838, 19: 0.719, 20: 0.733 };
for (const [L, m] of Object.entries(H_SCALE)) if (!(LATE_CAP && Number(L) > 16)) for (const k of ['bullet', 'missile', 'electric', 'laser']) { FLIGHT[L].entry[k] *= m; FLIGHT[L].hold[k] *= m; }
const FAMILIES = ['bullet', 'missile', 'electric', 'laser'];
const ONE = { bullet: 1, missile: 1, electric: 1, laser: 1 };
const hEntry = L => (L <= 2 ? ONE : FLIGHT[Math.min(L, 20)].entry);
const hHold = L => (L <= 2 ? ONE : FLIGHT[Math.min(L, 20)].hold);
const entrySeconds = L => (L <= 2 ? 0 : FLIGHT[Math.min(L, 20)].entryS);
const mix = (parts, h) => { let a = 0, b = 0; for (const k of FAMILIES) { a += parts[k] * h[k]; b += parts[k]; } return b > 0 ? a / b : 1; };

// ---------------- the child, v4 reward rule (PROPOSAL) ----------------
/** Carrier germs per level (by LEVEL, never by the surcharged rung). Unchanged from v3. */
const CARRIERS = L => (process.env.V4_CARRIERS === "1" ? 1 : L <= 4 ? 1 : 2); // V4_CARRIERS=1: one carrier every level (variant)
const LEARNERS = {
    typical: { first: 0.8, other: 0.75, catch: 0.85 },
    weak: { first: 0.6, other: 0.55, catch: 0.75 },
    strong: { first: 0.95, other: 0.9, catch: 0.92 },
};
/**
 * The upgrade path: one fixed order of every side-weapon step (PROPOSAL, section 6). The 4/4 pick shows the first
 * TWO entries the child has not taken whose previous step on the same weapon is taken. After the cannon is maxed,
 * the 3/4 +1 takes the first such entry.
 */
const PATH = (process.env.V4_ORDER === 'rockets-first' ? [
    ['missile', 1], ['pierce', 1], ['missile', 2], ['electric', 1], ['pierce', 2], ['laser', 1], ['missile', 3], ['electric', 2],
    ['laser', 2], ['pierce', 3], ['electric', 3], ['split', 1], ['missile', 4], ['laser', 3], ['electric', 4], ['split', 2],
    ['laser', 4], ['missile', 5], ['electric', 5], ['laser', 5], ['split', 3],
] : [
    ['pierce', 1], ['missile', 1], ['electric', 1], ['pierce', 2], ['missile', 2], ['laser', 1], ['electric', 2], ['missile', 3],
    ['laser', 2], ['pierce', 3], ['split', 1], ['electric', 3], ['laser', 3], ['missile', 4], ['electric', 4], ['split', 2],
    ['laser', 4], ['missile', 5], ['electric', 5], ['laser', 5], ['split', 3],
]);
const eligible = (load, [id, lv]) => lv <= MAXL[id] && load[id] === lv - 1;
/** The 4/4 choice: the first two eligible entries, skipping the weapon that got this quiz's main step (one step per weapon per quiz). */
function window2(load, skipId = null) { const out = []; for (const e of PATH) { if (out.length === 2) break; if (e[0] !== skipId && eligible(load, e)) out.push(e); } return out; }
/** What 3 right gives: the cannon's next level, or (cannon maxed) the head of the path; null = everything maxed (star). */
function mainStep(load) { if (load.cannon < MAXL.cannon) return ['cannon', load.cannon + 1]; return window2(load)[0] ?? null; }

const STEP_GAIN = new Map();     // step key -> { n, sumPct, sumFrom, levels: [] }: % FP gain when a typical child takes it
function noteGain(key, before, after, L) {
    const g = STEP_GAIN.get(key) ?? { n: 0, sumPct: 0, sumAbs: 0, levels: [] };
    g.n++; g.sumPct += (after / before - 1) * 100; g.sumAbs += after - before; g.levels.push(L);
    STEP_GAIN.set(key, g);
}
/** The loadout at the START of each level 1..levels, plus per-level quiz counts. */
function childRun(seed, levels, q, record = false) {
    const rng = mulberry32(seed);
    const load = { ...BASE };
    const atStart = [];
    let stars = 0;
    for (let L = 1; L <= levels; L++) {
        const row = { ...load, stars, quizzes: 0, questions: 0, passes: 0, picks: 0 };
        atStart.push(row);
        let caught = 0, spare = 1, todo = CARRIERS(L);
        while (todo-- > 0) {
            if (rng() >= q.catch) { if (caught === 0 && spare > 0) { spare--; todo++; } continue; }
            caught++;
            row.quizzes++;
            const a = [rng() < q.first, rng() < q.other, rng() < q.other, rng() < q.other];
            row.questions += a[0] ? 4 : 1;
            if (!a[0]) continue;
            const right = a.filter(Boolean).length;
            if (right < 3) continue;
            const m = mainStep(load);
            if (!m) { stars++; continue; }
            row.passes++;
            const b = fp(load); load[m[0]] = m[1];
            if (record) noteGain(`${m[0]} ${m[1]}`, b, fp(load), L);
            if (right === 4) {
                const w = window2(load, m[0]);
                if (w.length === 0) continue;
                const pick = w.length === 1 || rng() < 0.5 ? w[0] : w[1];
                row.picks++;
                const b2 = fp(load); load[pick[0]] = pick[1];
                if (record) noteGain(`${pick[0]} ${pick[1]}`, b2, fp(load), L);
            }
        }
    }
    return atStart;
}
const RUNS = 1500;
function profile(q, levels = 20, record = false) {
    const fps = Array.from({ length: levels }, () => []);
    const steps = Array.from({ length: levels }, () => []);
    const parts = Array.from({ length: levels }, () => ({ bullet: 0, missile: 0, electric: 0, laser: 0 }));
    const maxed = Array.from({ length: levels }, () => 0);
    const loads = Array.from({ length: levels }, () => []);
    const quiz = Array.from({ length: levels }, () => ({ quizzes: 0, questions: 0, passes: 0, picks: 0 }));
    for (let s = 0; s < RUNS; s++) {
        childRun(1000 + s, levels, q, record).forEach((load, i) => {
            const f = fp(load);
            fps[i].push(f);
            loads[i].push({ f, load });
            steps[i].push(IDS.reduce((a, id) => a + load[id], 0) - 1);
            addInto(parts[i], fpParts(load));
            for (const k of Object.keys(quiz[i])) quiz[i][k] += load[k] / RUNS;
            if (IDS.every(id => load[id] >= MAXL[id])) maxed[i]++;
        });
    }
    const pct = (xs, p) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length * p)];
    return fps.map((xs, i) => {
        const sorted = [...loads[i]].sort((a, b) => a.f - b.f);
        const tot = sumParts(parts[i]);
        const share = Object.fromEntries(Object.entries(parts[i]).map(([k, v]) => [k, v / tot]));
        return { p10: pct(xs, 0.1), fp: pct(xs, 0.5), p90: pct(xs, 0.9), steps: pct(steps[i], 0.5), parts: parts[i], share,
            maxedShare: maxed[i] / RUNS, medianLoad: sorted[Math.floor(sorted.length / 2)].load, quiz: quiz[i] };
    });
}

// ---------------- enemies and the ladder ----------------
const HP = { A: 1, B: 2, C: 4, D: 3, E: 8, G: 16 };
const BUBBLE = { 0: 0, 1: 2, 2: 6 }; // "+1" bubble (2), "+2" big bubble (6)
let LADDER = [];
const rowHp = row => { const [t, s] = row.split('+'); return 5 * (HP[t] + BUBBLE[s ?? 0]); };
function rungStats(r) {
    const waves = LADDER[r - 1];
    let hp = 0, count = 0, shielded = 0;
    const types = new Set();
    const waveHp = [];
    for (const w of waves) {
        let wh = 0;
        for (const row of w) {
            wh += rowHp(row); count += 5;
            const [t, s] = row.split('+');
            types.add(t);
            if (s) shielded += 5;
        }
        waveHp.push(wh); hp += wh;
    }
    return { hp, count, shielded, waves: waves.length, waveHp, rows: Math.max(...waves.map(w => w.length)), types: [...types].sort().join('') };
}

const DESCEND_CAP = 20;
/** Seconds of HOLD until a settled wave's bottom row reaches the ship (FORMATION_REACH_Y 638). */
function reachSeconds(L, rows) {
    const p = pressure(L);
    if (!(p.descend > 0)) return Infinity;
    const bottom = (rows === 5 ? 100 : 170) + (rows - 1) * PITCH;
    const turnFrames = (2 * p.swayRange) / Number(p.sway);
    return (Math.ceil((638 - bottom) / p.descend) * turnFrames) / FPS;
}
/** Pressure by LEVEL only: today's bomb table; row 0 throws toxin from L5, row 1 drops from L7, drops aimed at the ship from L10. */
function pressure(L) {
    const lv = Math.min(L, 20);
    const bombs = lv >= 5;
    const shrink = x => Math.max(60, Math.round(x * 0.85 ** (lv - 5)));
    const min = bombs ? shrink(240) : 0, max = bombs ? Math.max(shrink(420), min + 30) : 0;
    const descend = lv < 6 ? 0 : Math.min(DESCEND_CAP, 16 + 4 * (lv - 6));
    return { bombs: bombs ? `${min}-${max}` : '-', speed: bombs ? f1(2.2 + 0.15 * (lv - 5)) : '-', sway: f2(swayOf(lv)), swayRange: 60, descend };
}

const KAPPA = 0.7;       // share of play the ship is lined up and firing (today's bot: 0.68 at L1-L2)
const GAP_S = 1.5;       // between a cleared wave and the next one flying in
const T_TARGET = L => Math.min(40, 12 + 2 * (Math.min(L, 20) - 1));
/** Seconds one wave takes: the entry flight at the moving hit rate, then the hold at the hold rate. */
function waveSeconds(hp, f, L, parts) {
    const E = entrySeconds(L), he = mix(parts, hEntry(L)), hh = mix(parts, hHold(L));
    const inEntry = f * KAPPA * he * E;
    return hp <= inEntry ? hp / (f * KAPPA * he) : E + (hp - inEntry) / (f * KAPPA * hh);
}
function clearTime(L, rung, load) {
    const s = rungStats(rung), f = fp(load), parts = fpParts(load);
    return s.waveHp.reduce((a, hp) => a + waveSeconds(hp, f, L, parts), 0) + GAP_S * (s.waves - 1);
}
/** HP the typical loadout removes on rung r's level in its target time, with the moving hit rate (the ladder's target). */
function hpTarget(r, ref, refParts) {
    const waves = WAVES_OF_RUNG(r), T = T_TARGET(r);
    const tau = Math.max(1, (T - GAP_S * (waves - 1)) / waves);
    const E = entrySeconds(r), he = mix(refParts, hEntry(r)), hh = mix(refParts, hHold(r));
    return waves * ref * KAPPA * (he * Math.min(tau, E) + hh * Math.max(0, tau - E));
}

// ---- the ladder fitter (as v3): the cheapest upgrades until a rung holds its HP target ----
const FIRST_RUNG = { A: 1, B: 1, C: 3, D: 5, E: 6, G: 10 };
const BUBBLE_FIRST_RUNG = { 1: 7, 2: 12 };
const TYPE_CHAIN = ['A', 'B', 'C', 'E', 'G']; // D is the bomber row: it only ever gains a bubble
// PROPOSAL v4: fewer waves per rung than v3 (v3: 1,2,1, 2 at 4-6, 3 at 7-11, 4 at 12-16, 5 at 17-18, 6 at 19+),
// because a flatter FP curve needs less HP; a wave of 20-25 germs has a minimum HP the fitter cannot go under.
const WAVES_V3 = r => (r <= 1 ? 1 : r === 2 ? 2 : r === 3 ? 1 : r <= 6 ? 2 : r <= 11 ? 3 : r <= 16 ? 4 : r <= 18 ? 5 : 6);
const WAVES_V4 = r => (r <= 3 ? 1 : r <= 8 ? 2 : r <= 14 ? 3 : 4);
const WAVES_OF_RUNG = process.env.V4_WAVES === 'v3' ? WAVES_V3 : WAVES_V4;
const ROWS_OF_RUNG = r => (r <= 8 ? 4 : 5);
const CAPPED = new Set();
const FLOORED = new Set();
const OVER = new Set();
const HEADROOM_GROWTH = 1.08;
const RUNG_MIN_GROWTH_OF = r => (LATE_CAP && r > 16 ? 1.02 : 1.04); // PROPOSAL: +2 % per rung once FP and pressure stop rising
const TARGETS = [];
function fitLadder(ref, refParts) {
    const out = [];
    let prevHp = 0;
    for (let r = 1; r <= 26; r++) {
        const waves = WAVES_OF_RUNG(r), rows = ROWS_OF_RUNG(r);
        const raw = r <= 20 ? hpTarget(r, ref[r - 1], refParts[r - 1]) : prevHp * HEADROOM_GROWTH;
        TARGETS.push(r <= 20 ? raw : null);
        const target = Math.max(raw, prevHp * RUNG_MIN_GROWTH_OF(r));
        if (raw < prevHp * RUNG_MIN_GROWTH_OF(r)) FLOORED.add(r);
        const grid = Array.from({ length: waves }, () => Array.from({ length: rows }, (_, i) =>
            ({ t: i === 0 ? (r >= FIRST_RUNG.D ? 'D' : 'B') : 'A', b: 0 })));
        const newest = TYPE_CHAIN.filter(t => FIRST_RUNG[t] <= r).pop();
        grid[0][r >= FIRST_RUNG.D ? 1 : 0] = { t: newest, b: 0 };
        const cellHp = c => HP[c.t] + BUBBLE[c.b];
        const total = () => grid.reduce((a, w) => a + w.reduce((s, c) => s + 5 * cellHp(c), 0), 0);
        if (total() > target * 1.1) OVER.add(r);
        while (total() < target) {
            let best = null;
            grid.forEach((w, wi) => w.forEach((c, i) => {
                const waveHp = w.reduce((s, x) => s + cellHp(x), 0);
                const opts = [];
                const next = TYPE_CHAIN[TYPE_CHAIN.indexOf(c.t) + 1];
                if (c.t !== 'D' && next && FIRST_RUNG[next] <= r) opts.push({ t: next, b: c.b });
                if (c.b < 2 && BUBBLE_FIRST_RUNG[c.b + 1] <= r) opts.push({ t: c.t, b: c.b + 1 });
                for (const o of opts) {
                    const cost = HP[o.t] + BUBBLE[o.b] - cellHp(c);
                    const key = [cost, waveHp, i];
                    if (!best || key[0] < best.key[0] || (key[0] === best.key[0] && (key[1] < best.key[1] || (key[1] === best.key[1] && key[2] < best.key[2])))) best = { key, wi, i, o };
                }
            }));
            if (!best) { CAPPED.add(r); break; }
            grid[best.wi][best.i] = best.o;
        }
        for (const w of grid) { const head = w[0].t === 'D' ? w.shift() : null; w.sort((a, b) => cellHp(b) - cellHp(a)); if (head) w.unshift(head); }
        out.push(grid.map(w => w.map(c => (c.b ? `${c.t}+${c.b}` : c.t))));
        prevHp = total();
    }
    return out;
}
let ALPHA = Number(process.env.V4_ALPHA ?? 0.5);
let MAX_SURCHARGE = Number(process.env.V4_MAX_SURCHARGE ?? 4);
const WEAK_RATIO = 0.6, MAX_DISCOUNT = 2;

/** planRung (unchanged rule; ALPHA and MAX_SURCHARGE are the knobs). */
function planRung(L, f, ref) {
    const base = Math.min(L, 20);
    const ratio = f / ref;
    if (!(ratio > 0)) return base;
    if (ratio > 1) {
        const budget = rungStats(base).hp * ratio ** ALPHA;
        let r = base;
        while (r < Math.min(LADDER.length, base + MAX_SURCHARGE) && rungStats(r + 1).hp <= budget) r++;
        return r;
    }
    if (ratio < WEAK_RATIO) {
        const budget = rungStats(base).hp * (ratio / WEAK_RATIO) ** ALPHA;
        let r = base;
        while (r > Math.max(1, base - MAX_DISCOUNT) && rungStats(r).hp > budget) r--;
        return r;
    }
    return base;
}

function main() {
    console.log(`MODEL v4 PROPOSAL (review-brief-v2.md). split gap ${V4.splitGapDeg} deg, waves ${process.env.V4_WAVES ?? 'v4'}, order ${process.env.V4_ORDER ?? 'drill-first'}, alpha ${ALPHA}, max surcharge ${MAX_SURCHARGE}, late ${LATE_CAP ? "cap at L16" : "grow"}, carriers ${process.env.V4_CARRIERS === "1" ? "1 per level" : "1 to L4, then 2"}`);

    // ---- 1. the split angle
    console.log('\n## 1. Split angle geometry (gap = degrees between neighbouring bolts; d = px above the nose at y 660)');
    const dOf = { 'd60 (just out)': 60, 'd220 (5-row bottom, y440)': 220, 'd290 (4-row bottom, y370... y425 is d235)': 235, 'd400 (mid)': 400, 'd560 (5-row top, y100)': 560 };
    const sep = (g, d) => Math.round(2 * d * Math.tan((g / 2) * DEG));
    console.log(table(['gap deg', 'each bolt off vertical', 'pair apart at d60', 'd235', 'd400', 'd560', 'dead-ahead germ hit by a pair up to d', 'outer bolt x at d560 from ship x 300', 'bolt sideways px/f',
        'H1 aimed', 'H2 aimed', 'H2 unaimed', 'H3 aimed', 'H3 unaimed'],
    [4, 8, 10, 12, 16, 20, 70].map(g => {
        const t = Math.tan((g / 2) * DEG);
        const reach = Math.round(28 / t + 35);
        return [g, `±${g / 2}`, sep(g, 60), sep(g, 235), sep(g, 400), sep(g, 560), reach > 800 ? 'all rows' : reach, Math.round(300 + 560 * t), f1(12 * Math.sin((g / 2) * DEG)),
            f2(bulletHitsG(1, 0, g)), f2(bulletHitsG(2, 0, g)), f2(bulletHitsG(2, 0, g, 'unaimed')), f2(bulletHitsG(3, 0, g)), f2(bulletHitsG(3, 0, g, 'unaimed'))];
    })));
    console.log(`One bolt: H1 aimed ${f2(bulletHitsG(1, 0, 4))}, unaimed ${f2(bulletHitsG(1, 0, 4, 'unaimed'))}. A 3-bolt volley's centre bolt is straight, so a dead-ahead germ is always hit.`);

    // ---- 2. v3 against v4
    console.log('\n## 2. v3 (built) against v4 (proposal)');
    const famRound = p => JSON.stringify(Object.fromEntries(Object.entries(p).map(([k, v]) => [k, round01(v)])));
    const aimFree = p => (p.missile + p.electric) / sumParts(p);
    const unaimedRatio = (partsFn, L) => sumParts(partsFn(L, 'unaimed')) / sumParts(partsFn(L, 'aimed'));
    const typ = profile(LEARNERS.typical, 20, true);
    const ref = typ.map(t => t.fp);
    const refParts = typ.map(t => t.parts);
    LADDER = fitLadder(ref, refParts);
    const V3_TYP_L8 = { cannon: 2, split: 0, pierce: 3, missile: 0, electric: 6, laser: 1 };
    const v4L8 = Object.fromEntries(IDS.map(id => [id, typ[7].medianLoad[id]]));
    console.log(table(['', 'v3 built', 'v4 proposal'], [
        ['upgrade steps from the start', 39, STEPS_TOTAL],
        ['FP base cannon', f2(fpV3(BASE)), f2(FP_BASE)],
        ['FP maxed', f2(fpV3(MAXED_V3)), f2(fp(MAXED))],
        ['maxed / base', f1(fpV3(MAXED_V3) / fpV3(BASE)), f1(fp(MAXED) / FP_BASE)],
        ['maxed by family', famRound(fpPartsV3(MAXED_V3)), famRound(fpParts(MAXED))],
        ['typical L8 loadout', JSON.stringify(V3_TYP_L8).replace(/"/g, ''), JSON.stringify(v4L8).replace(/"/g, '')],
        ['typical L8 FP', f2(fpV3(V3_TYP_L8)), f2(fp(v4L8))],
        ['aim-free share of FP (rockets + lightning), typical L8', f2(aimFree(fpPartsV3(V3_TYP_L8))), f2(aimFree(fpParts(v4L8)))],
        ['aim-free share, maxed', f2(aimFree(fpPartsV3(MAXED_V3))), f2(aimFree(fpParts(MAXED)))],
        ['FP not lined up / lined up: base', f2(unaimedRatio(fpPartsV3, BASE)), f2(unaimedRatio(fpParts, BASE))],
        ['FP not lined up / lined up: typical L8', f2(unaimedRatio(fpPartsV3, V3_TYP_L8)), f2(unaimedRatio(fpParts, v4L8))],
        ['FP not lined up / lined up: maxed', f2(unaimedRatio(fpPartsV3, MAXED_V3)), f2(unaimedRatio(fpParts, MAXED))],
    ]));

    // ---- 3. v4 step table
    console.log(`\n## 3. v4 steps. FP base ${f2(FP_BASE)}, maxed ${f2(fp(MAXED))} (${f1(fp(MAXED) / FP_BASE)}x). Typical: % gain on the loadout of the moment, the median level it is taken, share of typical runs that took it by the start of L20`);
    const what = {
        cannon: ['bolt P1 every 18 f', 'every 15 f', 'power 1.34', 'power 1.6', 'every 13 f', 'power 2'],
        split: ['2 bolts', '3 bolts', '4 bolts'],
        pierce: ['drill volley passes 1', 'passes 2', 'passes 3'],
        missile: ['1 rocket', '2 rockets', 'Aim', '3 rockets', 'Freeze'],
        electric: ['zap 1, 0 jumps', '1 jump', 'strength 1.5', '2 jumps', '3 jumps'],
        laser: ['1 beam pulse 1', 'pulse 1.3', '2 beams', 'pulse 1.6', '3 beams'],
    };
    const stepRows = [];
    for (const id of IDS) {
        for (let lv = (id === 'cannon' ? 2 : 1); lv <= MAXL[id]; lv++) {
            const prev = { ...BASE, [id]: id === 'cannon' ? Math.max(1, lv - 1) : lv - 1 };
            const now = { ...BASE, [id]: lv };
            const inMax = fp({ ...MAXED, [id]: lv }) - fp({ ...MAXED, [id]: lv - 1 < 1 && id === 'cannon' ? 1 : lv - 1 });
            const g = STEP_GAIN.get(`${id} ${lv}`);
            const med = g ? [...g.levels].sort((a, b) => a - b)[Math.floor(g.levels.length / 2)] : '-';
            stepRows.push([id, lv, TRACKS[id][lv - 1] === 'M' ? 'main' : 'sub', what[id][lv - 1], f2(fp(now)), `+${f2(fp(now) - fp(prev))}`, `+${f2(inMax)}`,
                g ? `+${f1(g.sumPct / g.n)} %` : '-', g ? `+${f2(g.sumAbs / g.n)}` : '-', med === '-' ? '-' : `L${med}`, g ? `${Math.round((100 * g.n) / RUNS)} %` : '0 %']);
        }
    }
    console.log(table(['weapon', 'lv', 'track', 'what', 'FP alone (+cannon 1)', '+ from base', '+ in maxed', 'typical: mean % gain', 'typical: mean FP gain', 'median level taken', 'typical runs taking it'], stepRows));
    const gains = [...STEP_GAIN.values()];
    const allPct = gains.reduce((a, g) => a + g.sumPct, 0) / gains.reduce((a, g) => a + g.n, 0);
    console.log(`Mean % gain over every step a typical child takes: +${f1(allPct)} %`);
    console.log('Split volley interval in frames (cannon interval / split share):', JSON.stringify(Object.fromEntries([18, 15, 13].map(ci => [ci, [1, 2, 3, 4].map(n => f1(ci / splitShareV4(n)))]))));

    // ---- 4. the typical child
    console.log('\n## 4. Typical child, v4 (', RUNS, 'seeded runs; FP at level START; quizzes = capsules caught in the level)');
    console.log(table(['L', 'p10', 'median (FP_REF)', 'p90', 'x base', 'growth vs L-1', 'steps', 'quizzes', 'questions', 'upgrades (3+ right)', 'picks (4/4)', 'all maxed %', 'bullet share', 'aim-free share'],
        typ.map((t, i) => [i + 1, f1(t.p10), f1(t.fp), f1(t.p90), f1(t.fp / FP_BASE), i === 0 ? '-' : `${f1((t.fp / typ[i - 1].fp - 1) * 100)} %`, t.steps,
            f2(t.quiz.quizzes), f2(t.quiz.questions), f2(t.quiz.passes), f2(t.quiz.picks), Math.round(100 * t.maxedShare), f2(t.share.bullet), f2(t.share.missile + t.share.electric)])));
    console.log('FP_REF v4:', JSON.stringify(ref.map(x => Math.round(x * 10) / 10)));
    console.log('Median loadouts (typical):', [3, 5, 8, 10, 12, 15, 20].map(L => `L${L} ${JSON.stringify(Object.fromEntries(IDS.map(id => [id, typ[L - 1].medianLoad[id]]))).replace(/"/g, '')}`).join(' · '));

    // ---- 5. the ladder
    console.log('\n## 5. Ladder v4 (HP fixed per tier: A1 B2 C4 D3 E8 G16; bubble 2, big bubble 6)');
    console.log(table(['rung', 'waves', 'rows', 'enemies', 'tiers', 'bubbled', 'HP', 'HP target', 'x prev', 'note', 'rows top first, per wave'], LADDER.map((_, i) => {
        const r = i + 1, s = rungStats(r);
        return [r, s.waves, s.rows, s.count, s.types, s.shielded, s.hp, TARGETS[i] === null ? '-' : Math.round(TARGETS[i]), r > 1 ? f2(s.hp / rungStats(r - 1).hp) : '-',
            [CAPPED.has(r) ? 'CAP' : '', FLOORED.has(r) ? 'MIN' : '', OVER.has(r) ? 'OVER' : ''].filter(Boolean).join(' '), LADDER[i].map(w => w.join(' ')).join(' / ')];
    })));

    // ---- 6. L1-L20 for three loadouts
    const fpMax = fp(MAXED);
    const doc = [];
    for (let L = 1; L <= 20; L++) {
        const base = rungStats(L);
        const rNone = planRung(L, FP_BASE, ref[L - 1]), sNone = rungStats(rNone);
        const rMax = planRung(L, fpMax, ref[L - 1]), sMax = rungStats(rMax);
        const tTyp = base.waveHp.reduce((a, hp) => a + waveSeconds(hp, ref[L - 1], L, refParts[L - 1]), 0) + GAP_S * (base.waves - 1);
        const tNone = clearTime(L, rNone, BASE), tMax = clearTime(L, rMax, MAXED), T = T_TARGET(L);
        doc.push([L, T, `${base.count}/${base.waves}w/${base.rows}r`, base.types, base.hp,
            `${f1(FP_BASE)} · r${rNone} · ${sNone.hp} · ${f1(tNone)} (${f1(tNone / T)}x)`,
            `${f1(ref[L - 1])} · ${f1(tTyp)} (${f2(tTyp / T)}x)`,
            `${f1(fpMax)} · r${rMax} · ${sMax.hp} · ${f1(tMax)} (${f2(tMax / T)}x)`]);
    }
    console.log('\n## 6. L1-L20 (model clear times; T = target)');
    console.log(table(['L', 'T s', 'rung L: enemies/waves/rows', 'tiers', 'HP', 'none: FP · rung · HP · clear s (x T)', 'typical: FP · clear s (x T)', 'maxed: FP · rung · HP · clear s (x T)'], doc));

    // ---- 7. weak and strong
    const profs = { weak: profile(LEARNERS.weak), strong: profile(LEARNERS.strong) };
    for (const name of ['weak', 'strong']) {
        const prof = profs[name];
        console.log(`\n## 7. ${name} learner`, JSON.stringify(LEARNERS[name]));
        console.log(table(['L', 'FP', 'x typical', 'rung', 'HP', 'clear s', 'T', 'steps', 'all maxed %'], [1, 3, 5, 8, 10, 12, 15, 20].map(L => {
            const p = prof[L - 1], f = p.fp, r = planRung(L, f, ref[L - 1]), s = rungStats(r);
            const t = s.waveHp.reduce((a, hp) => a + waveSeconds(hp, f, L, p.parts), 0) + GAP_S * (s.waves - 1);
            return [L, f1(f), f2(f / ref[L - 1]), `r${r}`, s.hp, f1(t), T_TARGET(L), p.steps, Math.round(100 * p.maxedShare)];
        })));
    }

    // ---- 8. hits
    const powers = V4.cannon.map(c => c.p);
    console.log('\n## 8. Hits to kill, v4 cannon power by level (a bolt and a split bolt hit alike)');
    console.log(table(['tier', 'HP', ...powers.map((p, i) => `cannon ${i + 1} (P${p})`)], Object.entries(HP).map(([t, hp]) => [t, hp, ...powers.map(d => Math.ceil(hp / d - 1e-9))])));

    // ---- 9. FP never drops (exhaustive over every v4 loadout and every single +1)
    let loads = 0, drops = 0, worst = 0;
    const ranges = IDS.map(id => Array.from({ length: MAXL[id] + 1 - (id === 'cannon' ? 1 : 0) }, (_, i) => i + (id === 'cannon' ? 1 : 0)));
    const walk = (i, L) => {
        if (i === IDS.length) {
            loads++;
            const f0 = fp(L);
            for (const id of IDS) if (L[id] < MAXL[id]) { const d = fp({ ...L, [id]: L[id] + 1 }) - f0; if (d < -1e-9) { drops++; worst = Math.min(worst, d); } }
            return;
        }
        for (const v of ranges[i]) walk(i + 1, { ...L, [IDS[i]]: v });
    };
    walk(0, {});
    console.log(`\n## 9. FP never drops: ${loads} loadouts, ${drops} single +1 steps that lower FP (worst ${f2(worst)})`);

    // ---- 10. the surcharge knobs
    console.log('\n## 10. Surcharge sensitivity (rung · clear s), strong learner and maxed');
    const knobs = [[0.5, 6], [0.5, 4], [0.75, 4], [1.0, 4]];
    const rowsK = [];
    for (const L of [3, 5, 8, 12, 16, 20]) {
        const cells = [L];
        for (const [a, m] of knobs) {
            ALPHA = a; MAX_SURCHARGE = m;
            const ps = profs.strong[L - 1], rs = planRung(L, ps.fp, ref[L - 1]), ss = rungStats(rs);
            const ts = ss.waveHp.reduce((x, hp) => x + waveSeconds(hp, ps.fp, L, ps.parts), 0) + GAP_S * (ss.waves - 1);
            const rm = planRung(L, fpMax, ref[L - 1]);
            cells.push(`strong r${rs} ${f1(ts)} · maxed r${rm} ${f1(clearTime(L, rm, MAXED))}`);
        }
        rowsK.push(cells);
    }
    ALPHA = Number(process.env.V4_ALPHA ?? 0.5); MAX_SURCHARGE = Number(process.env.V4_MAX_SURCHARGE ?? 4);
    console.log(table(['L', ...knobs.map(([a, m]) => `alpha ${a}, +${m} max`)], rowsK));

    // ---- 11. quiz time against play time (typical)
    console.log('\n## 11. Quiz time against play time, typical child (ASSUMPTION: 10 s per question; play = model clear time of rung L)');
    console.log(table(['L', 'quizzes', 'questions', 'quiz s @10 s/q', 'play s', 'quiz : play'], typ.map((t, i) => {
        const L = i + 1, base = rungStats(L);
        const play = base.waveHp.reduce((a, hp) => a + waveSeconds(hp, ref[L - 1], L, refParts[L - 1]), 0) + GAP_S * (base.waves - 1);
        return [L, f2(t.quiz.quizzes), f2(t.quiz.questions), f1(t.quiz.questions * 10), f1(play), f2((t.quiz.questions * 10) / play)];
    })));
    let cumPlay = 0, cumQuiz = 0;
    const cum = [];
    for (let L = 1; L <= 20; L++) {
        const base = rungStats(L);
        cumPlay += base.waveHp.reduce((a, hp) => a + waveSeconds(hp, ref[L - 1], L, refParts[L - 1]), 0) + GAP_S * (base.waves - 1) + 1.5;
        cumQuiz += typ[L - 1].quiz.questions * 10;
        cum.push(`L${L} ${f1((cumPlay + cumQuiz) / 60)} min`);
    }
    console.log('Cumulative session time at the END of each level (play + 1.5 s banner + quiz at 10 s/q):', cum.join(', '));
}
main();
