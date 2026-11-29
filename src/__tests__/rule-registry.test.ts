// ============================================================
// Rule Registry — the index of every rule CLAUDE.md declares, and whether
// anything actually enforces it.
// ------------------------------------------------------------
// The lesson that produced this file: a rule written in CLAUDE.md and reviewed
// by hand for months (Mission Control isolation) was already broken in two
// places the first time a guard was pointed at it. Prose does not enforce
// anything, and "we all know the rule" is not a mechanism.
//
// This registry does not try to parse CLAUDE.md's prose — curated data beats a
// fragile prose diff. The one exception is `## ` section headings, which the
// suite reads to keep every `source` anchor pointing at a section that still
// exists. What the registry does is make the *enforcement status* of every rule
// explicit, so "nothing is watching this one" is visible rather than assumed.
//
// Four honest states:
//   guarded     — a test fails if the rule is broken. The real thing.
//   ratcheted   — already broken at scale; current state frozen, new violations
//                 blocked. Stops the bleeding without a big-bang cleanup.
//   manual      — needs human judgement; no guard is feasible or worth it.
//                 An honest `manual` is better than a guard that fakes it.
//   unguardable — cannot be caught by a test in principle, usually because it
//                 is about code that does NOT exist. Needs a different defence.
// ============================================================

import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { repoRoot } from './helpers/sourceFiles';

type Status = 'guarded' | 'ratcheted' | 'manual' | 'unguardable';

interface Rule {
    /** The rule, as CLAUDE.md states it. */
    rule: string;
    /** Where it is declared. */
    source: string;
    status: Status;
    /** Repo-relative path(s) to the enforcing test. Required for guarded/ratcheted.
     *  Several are allowed because a rule can need more than one file to be fully
     *  enforced — naming the second one in `defence` instead leaves it unchecked,
     *  since `defence` is prose and only `guard` is asserted to exist. */
    guard?: string | string[];
    /** How the guard was proven to actually fail. Manual recipe, deliberately
     *  not automated — a mutation-testing framework is more machinery than this
     *  project wants. */
    verifiedRedBy?: string;
    /** For manual/unguardable: what defends the rule instead. */
    defence?: string;
}

const REGISTRY: Rule[] = [
    // ── Performance ──────────────────────────────────────────────────────────
    {
        rule: 'Every recurring setInterval must be registered; idle-Calendar timers capped at 4',
        source: 'CLAUDE.md → Performance → 1',
        status: 'guarded',
        guard: 'src/__tests__/timer-registry.test.ts',
        verifiedRedBy: 'add a setInterval to an unregistered file',
    },
    {
        rule: 'Scheduler is gated when idle; the behaviour heartbeat is churn-free on the Calendar view',
        source: 'CLAUDE.md → Performance → 2, 4',
        status: 'guarded',
        guard: 'src/mission-control/__tests__/idle-performance.test.tsx',
        verifiedRedBy: 'make applyBehaviorSync return a new object on a no-op tick',
    },
    {
        rule: 'Nothing loops on an idle view (the Calendar, or a Mission Control screen the display sits on: the main view in any state, a running mission\'s overlay or pill): rendering those screens catches a CSS, Tailwind or inline-style loop; Mission Control\'s stylesheets hold no infinite; every loop in src/ is registered with when it is on screen, its count pinned, idle budget 0. A JavaScript loop (Framer, WAAPI, requestAnimationFrame) is defended only by the hand-set onIdleView of its registry entry, and a custom animate-* utility from tailwind.config.js is not recognised',
        source: 'CLAUDE.md → Performance → 3',
        status: 'guarded',
        guard: ['src/__tests__/infinite-animation-registry.test.ts', 'src/__tests__/idle-calendar-animations.test.tsx', 'src/mission-control/__tests__/idle-animations.test.tsx', 'src/mission-control/components/RemoteIndicator.test.tsx'],
        verifiedRedBy: "proven 2026-10-04, each reverted. Round 1: the Remote dot's rule back to `infinite` in mc.css: the registry (found 1, registered none), RemoteIndicator's finite-count case and the idle render all red; a Tailwind looping class on the Remote chip plus a second `repeat: Infinity` in Altimeter.tsx: the registry red for both (found 2, registered 1) and the render red for the class. Round 2 (review of PR 189): Dashboard's `animate-sync-bar` applied unconditionally: only idle-calendar-animations red (the registry stays green, the count did not change), which is the hole the review found. Each Mission Control idle screen red alone: `.mc-anim-pedestal-complete` looping (a goal ready to redeem, plus the stylesheet case), `.mc-anim-icon-complete` looping (a responsibility DONE, plus the stylesheet case), a Tailwind looping class on the bank-locked row (the shield broken, plus the registry), on a suspended card's hazard stripe (a privilege suspended) and on the mission pill (minimized to the pill, plus the registry). The Logs dot and the finger wag back to `infinite`: the stylesheet case, both 10 s cases and the registry red. The Remote dot keyed by `Math.random()`: the gap, flapping and parent re-render cases red; keyed by its status (round 1): the gap case and the flapping case red, 120 pulses in 120 s against 4. Round 3: the pulse gap read from `Date.now()`: the wall-clock-set-back case red; `CHEAT_TRAP_SHOW_MS` 5000 → 6000: both trap-duration cases red (12 s needed, 10.5 and 10.2 s played). Against cb2d1f2 the finite-count case is red for the right reason; the cases that look the dot up by `data-testid` are red only because it did not exist yet.",
    },
    {
        rule: 'Every setInterval/setTimeout/subscription is cleared in its effect cleanup',
        source: 'CLAUDE.md → Performance → 5',
        status: 'manual',
        defence: 'react-hooks lint rules catch the common shapes; full enforcement needs dataflow analysis. Covered case-by-case in hook unit tests (e.g. the scheduler unsubscribe test).',
    },

    // ── Architecture / boundaries ────────────────────────────────────────────
    {
        rule: 'Audit trail is append-only (no clear/delete IPC channel); renderer payloads are rebuilt field-by-field in the main process, never spread',
        source: 'CLAUDE.md → Architecture → Audit trail',
        status: 'guarded',
        guard: 'electron/audit-log.test.ts',
        verifiedRedBy: 'sanitize() drops unknown fields and clamps types; preload_contract pins the channel list to audit:append/audit:read only',
    },
    {
        rule: 'store.update is the only writer of config.json: it re-reads the file, writes nothing over one another program holds, moves content that can never parse aside instead of refusing it for ever, and writes atomically; the pairing is the main process\'s (the bridge keeps what it joined, settings:save copies an allowlist); the Settings dialog cannot save before the saved settings loaded',
        source: 'CLAUDE.md → Architecture → config.json has one writer',
        status: 'guarded',
        guard: ['src/__tests__/config-writer-boundary.test.ts', 'electron/store.config-read.test.ts', 'electron/store.config-write.test.ts', 'electron/remote-bridge.config-read.test.ts', 'electron/remote-bridge.leave-room.test.ts', 'electron/remote-bridge.memory-pairing.test.ts', 'electron/api.save-settings.test.ts', 'src/features/settings/components/__tests__/SettingsModal.test.tsx'],
        verifiedRedBy: "each proven 2026-09-28, then reverted. Guard (config-writer-boundary): re-add a set() to the store — the surface and pinned-disk-calls cases go red; 'CONFIG.JSON' in an api.ts error message — the mention case; new Store() without a name, or named 'config', in auth.ts — the electron-store case; an extra unlinkSync in store.ts — the pinned-disk-calls case; after the round-2 review the fs-call case collects every fs.<member> and fs import, and goes red for an async fs.writeFile, fs.openSync + fs.writeSync, fs.truncateSync, a named import from node:fs, and destructuring out of fs (each proven 2026-09-29). Behaviour (counted over electron/, src/features/settings and the guard): quarantine() refusing instead of moving the file — 10 cases (store 8, saveSettings 1, bridge 1), or 7 when only the invalid-JSON call site refuses; no BOM strip — the BOM case; no rename retry — 4; the temp file left behind — 3; merge onto the normalized read — the unknown-key case; write config.json in place — 5 (4 atomic-write cases + the fs-call pin); the bridge re-reading the key per message — 3 (lock, deletion, old key after regenerate); regenerate re-reading through init() — the lock-after-save case; saveSettings writing the whole renderer object — 2; getSettings tolerant again — 1; logging every failed read — 1; update() reporting a failed write as written, going offline without leaving the room — proven in the first round. no try/catch around the Atomics.wait sleep — the missing-SharedArrayBuffer case (2026-09-29). Compile time: a field missing from SETTINGS_FIELDS or from readConfig — a tsc error. Settings dialog: Save enabled before settings:get answered, or saving the placeholder when data:calendars failed — the SettingsModal cases went red before the fix; no default branch in saveFailureMessage — the unknown-reason case; every load failure claiming 'in use' — 2; the load banner back to text-red-400 only — 2 (2026-09-29).",
    },
    {
        rule: 'Google credentials load after the app is ready: importing auth.ts touches no safeStorage method and opens no token file, no electron/ file reads authService or safeStorage, or opens a store, on import, getAuthClient() and isAuthenticated() return Promises that load the stored tokens once on first use (concurrent callers share one load, a sign-in or sign-out during it wins) and reject before ready, isAuthenticated() answers from the OAuth client\'s own credentials, safeStorage is used only through its async methods (Electron 46 removes the synchronous ones, and no production electron/ file names them) with saves run one at a time in call order and a sign-out dropping a save still encrypting, a decrypt or an encrypt (with its availability check) timing out after CIPHER_TIMEOUT_MS (a timed-out read rejects and the next call decrypts again, a timed-out save writes nothing, never plain text), a blob from the synchronous encrypt decrypts with the async one, and an unparseable auth-store.json is moved aside on any read or write and read as signed out, its copies deleted on the next save and every sign-out',
        source: 'CLAUDE.md → Architecture → Google credentials load after ready',
        status: 'guarded',
        guard: ['electron/auth_app_ready.test.ts', 'electron/auth_async_store.test.ts', 'electron/auth_store_overtake.test.ts', 'electron/auth_store_timeout.test.ts', 'electron/auth_store_corrupt.test.ts', 'electron/safe-storage-compat.test.ts', 'electron/api_signed_out.test.ts', 'electron/held-file.test.ts', 'src/__tests__/safe-storage-async-boundary.test.ts', 'src/__tests__/auth-ready-boundary.test.ts'],
        verifiedRedBy: 'proven 2026-10-01 against the pre-fix auth.ts, which loaded the tokens in the constructor: 8 of the first 15 cases red, 9 of 16 at 2cde295 (the retry case below also fails against the pre-fix code; re-run 2026-10-01). The import case (isEncryptionAvailable called once while importing), both relaunch cases (the production error "No access, refresh token, API key or refresh handler callback is set"), the one-source case (isAuthenticated() true while the client held no refresh_token), the negatives for a decrypted 42, a decrypted {} and a tokenless plain-text object (isAuthenticated() true), and the before-ready case (a silent false instead of a throw). The sign-in, sign-out, legacy plain-text and undecryptable / non-JSON / null cases were green before the fix and guard the neighbours. Review round, same day: the store-read-throws case red with credentialsLoaded set before loadTokens() returned (the second call answered false). PR 186 review round 1: the three access-token-only negatives (expired, inside the 5-minute refresh margin, no expiry) red while isAuthenticated() counted any access_token (true instead of false). auth-ready-boundary: red with `authService.isAuthenticated();` added at module scope in electron/main.ts (it names electron/main.ts:13), both its cases red with the function-body skip removed. Follow-ups, 2026-10-04 (the suite split into auth_app_ready and auth_session; the token file moved to auth-token-store.ts): auth_store_corrupt (the real electron-store in a throwaway folder) 5 of 6 red against the store opened at import, each with the SyntaxError thrown by `new ElectronStore` at auth-token-store.ts:10 (empty, truncated, NUL-filled, a sign-in after the move, a BOM); the healthy-file case green. The held-at-launch case in auth_app_ready red there too (the import threw EBUSY). auth-ready-boundary, rewritten on the TypeScript parser: red against that code naming "electron/auth-token-store.ts:10 new Store"; the old guard flagged none of the 7 import-time reads in the new probe (renamed import, `* as electron`, IIFE, a helper called at module scope, a static initializer, a constructor reaching safeStorage through `this.load()`, a module-scope `new Store`), the new one all 7; run on the pre-fix auth.ts (b2e31c1) the old guard flagged nothing and the new one flags its `new Store` and the constructor\'s path to safeStorage (lines 90 and 93). PR 191 review round 1 (2026-10-04): auth_store_corrupt red on the moved-aside copies kept after a sign-in and after a sign-out, and on a file damaged after it was opened (the save threw a raw SyntaxError, the next launch read no tokens); its move-aside line is now checked as exactly one fixed phrase, red when the parse message is logged (4 cases). auth_app_ready red on a blob that decrypts to damaged JSON (the log quoted "SEEDED-SEC"). auth-ready-boundary moved to helpers/importTimeReads.ts with one probe per shape (28): the walker at 2b0adf0 fails 12 of them (class-expression singleton, instance field, arrow property and getter through `this.`, inherited constructor, default parameter, template tag, decorator and computed name, alias, namespace alias, electron-store renamed or taken whole, electron-store subclass), and removing any one of ten branches turns its own probe red. Round 2: static methods, object methods and arrows, and inherited methods through this. are followed (3 new probes, red against the previous walker). 2026-11-03, the move to safeStorage\'s async API (Electron 46 removes the synchronous one): auth_async_store red in all 16 cases against the synchronous code (re-run before the implementation): the cipher cases with "safeStorage.isEncryptionAvailable was removed in Electron 46" (authTestKit\'s synchronous fakes throw), the plain-text cases with "expected undefined to be false", the held-read case with EBUSY thrown synchronously instead of a rejection. safe-storage-async-boundary red naming electron/auth-token-store.ts:86, 89, 119, 121 and electron/auth.ts:92 (a comment quoting the old names). safe-storage-compat characterizes the platform and was green before the change; it was proven able to fail by pointing process 2 at another userData folder ("Error while decrypting the ciphertext provided to safeStorage.decryptStringAsync."). Mutants: a reference implementation in the QA phase caught 9 of 10; against the shipped code, each alone over the auth, held-file and main_auth suites (109 cases), red: no generation check or no bump on sign-out (the sign-out-during-a-save case), no write chain (the newer-save case), no shared load (the one-decrypt case), the load never forgotten or loaded set before the read (3 held-file cases), startAuth not waiting for the save (1), the whole during-load guard removed (the sign-in and sign-out during the load), an encrypt failure rethrown (1), a decrypt failure rethrown (5). Survivor: either half of the during-load guard alone (a sign-in and a sign-out both mark the credentials loaded and replace the client, so each half covers both). Two more survivors got a case each in auth_async_store, red against its mutant: the availability check moved out of the decrypt\'s try ("the availability check rejects": isAuthenticated() rejected with the seeded error) and the kept refresh token read after an await ("the kept refresh token is taken when the save is asked for": nothing stored with the refresh token). 2026-11-04, the review\'s follow-up (a timeout on each cipher call, two sign-in races): auth_store_timeout red in 12 cases before the implementation, the reads with "expected \'pending\' to be \'rejected\'", the saves with the missing "Failed to save the Google tokens (SafeStorageTimeout)" log, the timer cases with "expected 0 to be greater than 0". auth_store_overtake is 2 guards, green before, each proven able to fail: the sign-in\'s save written outside the chain (A\'s refreshed tokens overwrote B\'s), no generation check (tokens on disk after the sign-out), a dropped save that throws ("Failed to save" logged). Mutants of the timeout, each alone over the auth, held-file and main_auth suites (125 cases), red: the timer not cleared on success (1, the settle-normally case) or on rejection (1, the rejects case); a timed-out encrypt falling back to plain text (3) and any timed-out save doing so (4); a timed-out read as null (5); no rejection handler on the cipher (6, and unhandled errors); a late rejection left unhandled while early ones are handled (1, the late-reject case); the error without its SafeStorageTimeout name (9); the availability check outside the timeout, on the read (1) or the save (1). That mutant, a save whose availability check REJECTS falling back to plain text (the asked flag removed), survived the first run and now has a case in auth_store_timeout ("an availability check that rejects"), red against it: the plain-text blob was on disk. Round 2 of the review: "a sign-in whose save fails" (auth_store_overtake, 2 cases) red before the fix, the account before still on disk (the store keys tokens and isEncrypted left after the failed save) and no clear attempted (the "Could not clear the saved Google tokens" log missing). Final review 2026-11-05: api_signed_out goes red for each of getCalendars, getTaskLists, getEvents and getTasks with its await dropped (4 of 4); the async round trip in safe-storage-compat goes red when the decrypt runs in another userData folder.',
        defence: 'auth-ready-boundary follows calls only within one file: a function or class imported from another file and called or built at module scope, a callback a module-scope call runs straight away (`[1].forEach(() => authService.x())`), a function held in a let or var that is assigned again, computed access (`x[\'safeStorage\']`, `this[name]()`), reflection (`Reflect.construct`, `.call`), a method reached through super. or an object other than this, and a value reached through what a function returns are not followed; the import case in auth_app_ready covers auth.ts itself whatever the shape.',
    },
    {
        rule: 'Google refusing the refresh token (invalid_grant) signs out: the client and the token file are cleared as logout() does and the window gets auth:signed-out, which shows Sign in; offline, a 5xx or invalid_client do not sign out; a 401 refreshes once and retries once, a 403 never refreshes; one client per sign-in: a sign-in exchanges the code on a new client, a sign-out retires the old one (emptied, a refresh in flight on it dropped), and a client that is no longer current is ignored; an error from Google or the token file is logged by errorSummary, never as the object, and every data:/auth: IPC handler rejects through ipcSafe',
        source: 'CLAUDE.md → Architecture → Google refusing the sign-in is a sign-out',
        status: 'guarded',
        guard: ['electron/auth_session.test.ts', 'electron/auth_unauthorized.test.ts', 'electron/main_auth.test.ts', 'electron/api_error_logging.test.ts', 'electron/auth_logging.test.ts', 'electron/log-safe.test.ts', 'src/components/CalendarApp.test.tsx', 'electron/preload_contract.test.ts'],
        verifiedRedBy: 'proven 2026-10-04 against the code before the fix (same client kept, no refusal hook, no auth:signed-out). auth_session: 6 of 13 red — the mid-session revoke and the relaunch-after-revoke cases (isAuthenticated() true instead of false), both Reconnect race cases (the late refresh saved to the store; the old account\'s "Bearer old-account-access" sent after the new sign-in), and the two listener cases (onSignedOut did not exist). The four negatives (offline, 503, invalid_client, invalid_request) were green there and go red, all four, with every refresh failure treated as a refusal; both race cases go red with the tokens listener ignoring client identity. The held-client case (a read still holding the replaced client) red before the old client was emptied: invalid_grant sent to Google a second time. main_signed_out (now main_auth) red (onSignedOut never registered). CalendarApp.test: the auth:signed-out case red (the week stayed). preload_contract: red while main.ts sent auth:signed-out and preload did not whitelist it. PR 191 review round 1 (2026-10-04): both Reconnect race cases red with the replaced client only emptied (the held read resolved to "Bearer late-access" / "Bearer old-account-access"); the lifecycle sign-out case red with the held client emptied after the store delete; both sign-in race cases red with the code exchanged on the current client (a sign-out notice right after signing in; "Bearer old-account-access"); the 401 case red without forceRefreshOnFailure (still signed in, no token request); api_error_logging red on both cases (the seeded refresh token in api.ts\'s log); main_auth red on a held token file (the EBUSY rejection reached the window). The auth:check retry moved from CalendarApp to main.ts (held-file.ts, held-file.test.ts), so CalendarApp asks once. Round 2: the sign-in race cases red with retire() removed from signedIn (the held client kept the old credentials; the read got "Bearer old-account-access"); main_auth\'s handler case red for all 7 data: and auth: handlers before ipcSafe (Electron\'s log line printed the seeded refresh token); log-safe 8 of 11 red before the reason and name ("status 403 403" for every 403); auth_logging red, one case each, with the error object logged again at any of the four auth.ts sites; the 403 case red with forceRefreshOnFailure (1 token request), and both 401 cases red with the requestAsync override disabled. Round 3 (the 401/403 cases moved to auth_unauthorized.test.ts): the recurring-401 case red with the retry sent through this.requestAsync (it resolved after five more refreshes instead of rejecting after one); the no-expiry_date 403 case red with reAuthRetried passed to the first call (1 token request); the token-endpoint 401 case red without the token-URL check (2 token requests); log-safe\'s parse-error case red without the prototype check in ipcSafeError (the quoted text came back), its dot and digit reason cases red with the reason pattern loosened; main_auth red, with a real gaxios error, for data:calendars without ipcSafe.',
        defence: 'The logging clause is guarded by behaviour at every site that logs or rethrows an error from Google or the token file today: api.ts\'s four reads (api_error_logging), the token store (auth_store_corrupt, auth_app_ready), the four log sites in auth.ts (auth_logging) and every data: and auth: IPC handler (main_auth, which drives each registered one). A new log site outside those needs its own case.',
    },
    {
        rule: 'Google unreachable is a failure, not nothing: the Calendar\'s forgiving reads (data:events without strict, data:tasks) rethrow it (no response, 408, 429, 5xx, a 403 rate limit or quota) and skip only what Google refuses; every catch in ApiService rethrows it first or is a listed exception; the renderer keeps what it shows, a month never loaded shows the events on screen only when their read covers every day drawn, or else an empty grid, and a new sign-in remounts the Dashboard',
        source: 'CLAUDE.md → Architecture → Google unreachable is a failure, not nothing',
        status: 'guarded',
        guard: ['src/__tests__/google-unreachable-boundary.test.ts', 'electron/google-unreachable.test.ts', 'electron/api_unreachable.test.ts', 'electron/api_offline_chain.test.ts', 'src/hooks/useCalendarData.test.ts', 'src/components/__tests__/Dashboard.offline.test.tsx', 'src/components/__tests__/CalendarApp.reconnect.test.tsx'],
        verifiedRedBy: 'proven 2026-10-06 (PR 194). Against the code before the fix: api_unreachable 7 red ("promise resolved instead of rejecting": offline, one calendar at 503, 429, a 403 rate limit, the recovery case, tasks offline, the default list offline); 8 renderer cases red on revert of the renderer change (the count measured in review round 2; the first record said 5, then 6). Mutations, each reverted: a failed read dropping the month\'s events (3 red); any error without a response counted as unreachable (6 red); every 403 counted as unreachable (4 red). Review round 1: the five recipes in google-unreachable-boundary.test.ts\'s header (a rethrow removed, a new forgiving catch in getCalendars, the check negated, an exception deleted, an exception for a catch that rethrows), each red; coverage always true in useCalendarData (the hook case and Next Month red) and always false (the hook case, the midnight roll-over and Next Week red); the notice back in the header\'s right-hand group (2 red); CalendarApp without the sign-in key (the reconnect case red: account A\'s event stayed on screen); auth-client.ts signing out on every failed refresh (api_offline_chain red: 3 sign-outs). Round 2: the lower-bound check removed from covers() (the new from-the-first-day case red); useDashboardLoad\'s own auth:success reload still in place (the reconnect read-count case red: settings, events, tasks, weather read [2, 1, 2, 2] times instead of once each).',
        defence: 'Limits of the structural guard: it sees try/catch statements inside ApiService\'s methods (and functions nested in them) only. A promise .catch(), Promise.allSettled, an arrow-function class property, a function outside the class, or a Google call added inside a listed exception\'s try (the holiday fetch\'s) passes it; review is the defence there, with the behavioural suites for what exists today.',
    },
    {
        rule: 'The Calendar\'s session belongs to one sign-in: what the Calendar keeps above App\'s view switch while Mission Control is shown (each month\'s events and load time, the settings fields it draws with and never the phone pairing, tasks, weather) is emptied by auth:success and auth:signed-out on either view, by the sign-outs CalendarApp finds with no event (auth:check, Settings) and by Reconnect\'s auth:logout; each hook writes only through the ticket it took at mount, and a ticket from before a forget cannot write; a forget heard before CalendarApp subscribes starts it over. Known gap: a sign-out nothing announces or finds shows the kept week of the same account until auth:check answers',
        source: 'CLAUDE.md → Architecture → The Calendar\'s session belongs to one sign-in',
        status: 'guarded',
        guard: ['src/App.returnToCalendar.signIn.test.tsx', 'src/features/calendar-session/calendarSession.test.tsx', 'src/features/calendar-session/sessionHooks.test.tsx', 'src/components/__tests__/CalendarApp.session.test.tsx'],
        verifiedRedBy: 'proven 2026-10-06 (PR 196, review round 1), each mutation reverted. The provider hearing no auth event: 6 red (a sign-in and a sign-out on the Mission Control view, the remount and the commit-gap cases, both provider cases). A ticket from before a forget allowed to write: 3 red (the class case and both real-hook cases). The hooks writing through a fresh ticket: both real-hook cases red. A new ticket at every render: those two and the launch read-count case red (settings read twice once the session turned warm). CalendarApp not forgetting on a sign-out: 3 red (auth:check false, a failed check, Settings). No epoch check: the commit-gap case red. Reconnect not forgetting at auth:logout: the Reconnect case red. The whole settings answer kept: the pairing-by-value case red. The sign-in cases that pass against the code before the session (a sign-in or sign-out on the Mission Control view, an old account\'s answer in flight) were green guards.',
    },
    {
        rule: 'Mission Control never imports from src/components, src/hooks, src/utils',
        source: 'CLAUDE.md → Conventions',
        status: 'guarded',
        guard: 'src/__tests__/mission-control-isolation.test.ts',
        verifiedRedBy: 'found two live violations on its first run (2026-08-19)',
    },
    {
        rule: 'Every ipcMain.handle channel is whitelisted in preload, and vice versa',
        source: 'CLAUDE.md → Architecture → Preload bridge',
        status: 'guarded',
        guard: 'electron/preload_contract.test.ts',
        verifiedRedBy: "remove 'audit:append' from ALLOWED_INVOKE_CHANNELS",
    },
    {
        rule: 'A non-whitelisted IPC channel throws — it does not silently no-op',
        source: 'CLAUDE.md → Architecture → Preload bridge',
        status: 'guarded',
        guard: 'electron/preload.test.ts',
        verifiedRedBy: 'replace the throw with a return in preload.ts',
    },
    {
        rule: 'Only one instance of the app may run',
        source: 'CLAUDE.md → Architecture → Single instance',
        status: 'unguardable',
        defence: 'Enforced by Electron/the OS, not by a code path a unit test can call. Presence is checked structurally in electron/preload_contract.test.ts; real behaviour is proven by launching the built app twice: node scripts/verify-single-instance.mjs',
    },
    {
        rule: 'The remote pairing key is never on the wire: both remote events travel as a signed { v: 2, body, sig } envelope, verified before anything else is read; the key is never sent, logged, or put in a URL query; the main process owns the pairing fields, renews a v1 pairing once (one store.update that must land, a notice until the phone answers), and the phone payload never carries the pairing; Mission Control state keeps no copy of the pairing (hydration drops the one v0.0.43 and earlier saved; in renderer code only the three settings:get / remote:regenerate readers name its fields, they name none of the store\'s dispatch, hooks, SET_SETTINGS or localStorage, and only RemotePairingPanel.tsx imports readPairing / regeneratePairing)',
        source: 'CLAUDE.md → Architecture → Remote pairing key never on the wire',
        status: 'guarded',
        guard: [
            'electron/remote-bridge.protocol.test.ts',
            'electron/remote-auth.test.ts',
            'src/mission-control/utils/pairingUrl.test.ts',
            'src/__tests__/remote-key-boundary.test.ts',
            'electron/remote-bridge.pairing.test.ts',
            'electron/api.save-settings.test.ts',
            'electron/store.test.ts',
            'electron/remote-bridge.replay.test.ts',
            'electron/remote-bridge.real-store.test.ts',
            'src/mission-control/store/useRemoteSync.no-key.test.ts',
            'src/mission-control/store/pairingRenewal.test.tsx',
            'src/mission-control/store/pairingCopy.test.tsx',
            'src/mission-control/components/RemotePairingPanel.test.tsx',
            'electron/remote-auth.vector-drift.test.ts',
        ],
        verifiedRedBy: 'proven 2026-09-28. remote-bridge.protocol.test.ts run against the v1 bridge: 14 of 15 red — the state-update payload contained "key":"<remoteKey>", a v1 { key, action } payload with the correct key was dispatched, signed actions were not, and the init log held the full room id. Its join-error case went red while the subscribe callback still handed the supabase-js Error (message and cause quoting the topic) to console.log. remote-auth.test.ts: drop the event name and "\\n" from the MAC input — 6 red, including both pinned shared-vector cases and the domain-separation case; delete the length check before timingSafeEqual — the wrong-length case goes red (it throws). pairingUrl.test.ts: set url.search instead of url.hash — all 3 red. Review round, same day: remote-key-boundary.test.ts part (i) red with one MCSettingsOverlay call site reverted to the ?room=&key= template literal (names MCSettingsOverlay.tsx:616), part (ii) red with a raw { key, state } broadcast added to remote-bridge.ts (names the line); remote-bridge.pairing.test.ts red before the renewal existed (no store write for an unmarked pairing, no marker on a fresh or regenerated one, ERR_INVALID_ARG_TYPE thrown for a numeric key); the pairing cases now in api.save-settings.test.ts (first written as api.settings.test.ts) red while saveSettings wrote the renderer object whole (attacker-room stored; a stale copy reverted the regenerated room), and again on the config-writer base with remotePairingVersion copied by SETTINGS_FIELDS (the marker the renderer sent was stored); store.test.ts red while get() dropped remotePairingVersion and passed 123 through; remote-bridge.replay.test.ts red with > turned into >= (the exact-60000 case) and with the window widened by 1 ms (the 60001 case); the key-change cases in remote-bridge.protocol.test.ts red with regenerateKeys() not joining the pairing it saved (the revoked key still dispatched) and with the key re-read from the store per message (the key on disk dispatched without a join). Code-review round, same day: remote-bridge.pairing.test.ts red before remote-pairing.ts existed (no remotePairingRenewedAt on a renewal, notice never cleared, a write that did not persist still joined the new room, no offline mode, Regenerate returned unsaved keys); remote-bridge.real-store.test.ts red on the missing notice for a numeric or object key in a real config.json; store.test.ts red with the remotePairingRenewedAt read line removed from readConfig; the notice case in api.save-settings.test.ts red while saveSettings let a stale copy overwrite the notice (first proven as api.settings.test.ts, again with remotePairingRenewedAt copied by SETTINGS_FIELDS); remote-bridge.replay.test.ts red on a replay after a prune plus a backward clock step (2 dispatches) and on stamps [t, t, t-5000]; useRemoteSync.no-key.test.ts red with settings spread into syncData (the payload held the key); pairingRenewal.test.tsx and RemotePairingHeader.test.tsx (now RemotePairingPanel.test.tsx) red before the provider dispatched the line (0 of 1) and before the Remote tab rendered the notice. Rebase onto the config-writer fix (store.read/update, the bridge keeps the pairing it joined): the notice cases in remote-bridge.pairing.test.ts red with the pending flag cleared only after a successful write (a refused clear written on every message) and with regenerateKeys() resetting it (the notice outlived the first message under the new key); the one-update case in remote-bridge.real-store.test.ts red with the notice saved in a second update() call; the settings:get rejection cases in pairingRenewal.test.tsx and RemotePairingHeader.test.tsx (now RemotePairingPanel.test.tsx) red with their .catch removed (an unhandled rejection). Second review round: the fail-closed cases (remote-bridge.pairing.test.ts "never falls back to the v1 pairing" and the permanent-failure retry series in remote-bridge.real-store.test.ts) red with currentPairing falling back to the pairing being replaced (the old room joined, the old key dispatched), the retry series also red with two update attempts per retry; the sender-time case in remote-bridge.replay.test.ts red with the floor taken from the arrival time. Rebase review, 2026-09-29: the seen-id TTL case (two phones 50 s fast and 50 s slow) red with SEEN_ID_TTL_MS = MAX_ACTION_AGE_MS (the next tap of the slow phone refused under the floor of the fast one); every other bridge suite stays green then, because the floor stops the replay the TTL used to; the stamp cases red with the stamp always last + 1 (a clock corrected 5 min back kept the fast time) and with > turned into >= (a stamp exactly 120 s ahead restarted); api.save-settings.test.ts red with settings:get handing out an unmarked pairing; pairingUrl.test.ts and RemotePairingPanel.test.tsx red with readPairing ignoring the v2 marker (the leaked key drawn as a QR code); the overlay cases in MCSettingsOverlay.test.tsx red on the overlay that drew the QR from Mission Control state; pairingRenewal.test.tsx red with the renewal-logged marker ignored (the line back after CLEAR and a restart), with the clear removed (no v2 pairing handed out, the old key kept), and with hydration keeping a garbage marker; remote-auth.test.ts red with the length and body-cap refusals removed (an oversized signed body verified) or moved after the HMAC (the structural case); remote-auth.vector-drift.test.ts red with one pinned signature changed, run against the sibling mc-remote checkout (it skips in a .claude/worktrees checkout, which has no sibling). No pairing copy in Mission Control state, 2026-10-03: pairingCopy.test.tsx 6 of 9 red against the v0.0.43 code (loadPersistedState kept both fields; the saved blob still named remoteRoomId after a start with a v2 settings:get, a rejected one and no bridge, after a renewal, and after Regenerate Keys plus a Settings save); the no-v2 and unmarked cases and the Remote tab case were green there (the old start-up clear, and the QR already read settings:get). remote-key-boundary.test.ts part (iii) red on the same code (types.ts:114-115 and the six pairingRenewal.ts sync lines), then after the fix red again with remoteKey re-added to MCSettings (names types.ts), with the start-up read dispatching SET_SETTINGS { remoteRoomId, remoteKey } from readPairing (names MCStoreProvider.tsx; 3 pairingCopy cases red too), and with useMCDispatch imported into RemotePairingPanel.tsx (the reader reaching the store). Name-based by design: a spread of the whole settings:get answer into SET_SETTINGS names no field and passes (iii), but turned 4 pairingCopy cases red by value. Review round 1 of PR 188 (same day): part (iii) moved from stripComments to the TypeScript parser — a comment naming remoteKey after the JSX apostrophe in MissionOverlay.tsx turned the stripComments version red and leaves the parser version green, while code naming it there is red on the parser version; the new import case red on the v0.0.43 code (pairingRenewal.ts imported readPairing) and with a new settings field filled from readPairing in MCStoreProvider.tsx (names no pairing field, so only the import case catches it). pairingCopy.test.tsx on fake timers and without the framer-motion mock: red (1 case) with the overlay filling its draft from settings:get when it opens, which the mocked overlay never ran (green 9 of 9 with the mock); red (7 cases, "the app saved nothing since it started") with the provider\'s localStorage write removed; still 6 of 9 red against the v0.0.43 code. The renamed overlay cases are red with readPairing ignoring the v2 marker (RemotePairingPanel.test.tsx, 3 cases) and with the Remote tab\'s settings:get .catch removed (MCSettingsOverlay.test.tsx).',
    },
    {
        rule: 'mcReducer.ts is a pure reducer — no side effects, no wall-clock reads',
        source: 'CLAUDE.md → Conventions',
        status: 'guarded',
        guard: 'src/mission-control/store/mcReducer.purity.test.ts',
        verifiedRedBy: 'mutate state.bankCount in place inside any case; or read new Date() directly instead of actionInstant(action) — the determinism test goes red',
        defence: 'behaviorSync.ts is covered transitively: every reducer call runs applyBehaviorSync, so the purity suite exercises both.',
    },

    // ── Token economy / attribution ──────────────────────────────────────────
    {
        rule: 'Game tokens come only from the mood gauge; no calendar-day or on-mount grant',
        source: 'CLAUDE.md → Conventions → Token economy',
        status: 'guarded',
        guard: 'src/mission-control/store/mcReducer.token-generation.test.ts',
        verifiedRedBy: 'restore useGameTokenScheduler.ts and wire it into MCStoreProvider',
    },
    {
        rule: 'Earning a token resets moodWind to 0',
        source: 'CLAUDE.md → Conventions → Token economy',
        status: 'guarded',
        guard: 'src/mission-control/store/mcReducer.token-generation.test.ts',
        verifiedRedBy: 'make moveGauge (store/moodGauge.ts) keep state.moodWind on a grant — the mood-reset cases in mcReducer.token-generation.test.ts go red',
    },
    {
        rule: 'moveGauge is the only in-dispatch writer of behaviorProgress, and the game-token cap is checked only through gameTokenRoom (which counts a Quick-Game goal)',
        source: 'CLAUDE.md → Conventions → Mood gauge writer',
        status: 'guarded',
        guard: 'src/__tests__/gauge-writer-boundary.test.ts',
        verifiedRedBy: "each named by file:line (proven 2026-09-23 in an isolated copy): restore TOGGLE_WHINING's inline `behaviorProgress: Math.max(0, …)` in mcReducer.ts; move that clamp into a helper above _mcReducer; write `return { behaviorProgress }` (shorthand) or a computed key in missionStreak.ts; `nextState.behaviorProgress = 0` in mcReducer.ts; restore `Math.min(5, state.gameTokens + 1)` in REFUND_CASE, swapped, or across lines; a `gameTokens < 5` check.",
    },
    {
        rule: 'The cap decides a gauge grant before the progress is spent: a gauge with no room holds at full',
        source: 'CLAUDE.md → Conventions → Mood gauge writer',
        status: 'guarded',
        guard: 'src/mission-control/store/__tests__/mcReducer.mood-cap.test.ts',
        verifiedRedBy: 'in moveGauge subtract `earned` instead of `granted` tokens of progress — 9 cases go red, the reported-bug case first (proven 2026-09-23 in an isolated copy).',
    },
    {
        rule: 'Every log entry carries a source; a token movement with no attribution is a bug',
        source: 'CLAUDE.md → Conventions → Attribution',
        status: 'guarded',
        guard: 'src/mission-control/store/activityLog.attribution.test.ts',
        verifiedRedBy: 'remove `source` from deriveSnapshots',
        defence: 'Covers only the entries createLogEntry DERIVES. An entry built by hand and dispatched straight as ADD_LOG never reaches it — which is exactly how the two useQuickGameSession entries shipped with source undefined (fixed 2026-08-21). There are now FIVE hand-building sites, as CLAUDE.md lists them: four dispatch a hand-built ADD_LOG (useQuickGameSession, the skipped-mission line, the pairing-renewal line and the mission-time repair line below) and shieldLog in missionStreak.ts builds one inside the reducer (asserted source === auto by mcReducer.streak-lock.test.ts). The skipped-mission line in useMissionScheduler (asserted source === scheduler by useMissionScheduler.resilience.test.tsx), the pairing-renewal line MCStoreProvider dispatches from store/pairingRenewal.ts (asserted source === system by pairingRenewal.test.tsx), and the line MCStoreProvider writes just after a load whose hydration reset a mission time or the length of a running mission, built in store/missionTimeRepair.ts (asserted source === system, in the app and in the audit trail, by missionTimeRepair.test.tsx). The hook carries its own guard: src/mission-control/hooks/useQuickGameSession.test.ts asserts source === local on the start line and the overlay-close line, and source === system on the end line a starting mission forces. A new hand-built entry anywhere else needs its own test; nothing catches one structurally.',
    },
    {
        rule: 'One game close, one 🏁 entry — END_GAME derives nothing because its dispatcher hand-writes the richer entry',
        source: 'Corollary of CLAUDE.md → Conventions → Attribution (a parent cannot see who moved what if one event logs twice, or not at all). Stated in full at UNLOGGED_ACTIONS in src/mission-control/store/activityLog.ts',
        status: 'guarded',
        guard: 'src/mission-control/store/activityLog.attribution.test.ts',
        verifiedRedBy: 'add a SECOND END_GAME dispatcher as a new file under src/mission-control/, written multi-line (the type sits on its own line) — the dispatcher list goes red naming both paths (proven 2026-08-21). Counterpart proof: a file whose only occurrence is inside a line comment stays GREEN. The previous literal-substring matcher failed both ways round — red on the comment, green on the real multi-line dispatch.',
    },
    {
        rule: 'applyStreakChange is the only in-dispatch writer of missedMissionStreak',
        source: 'CLAUDE.md → Conventions → Mission streak shield',
        status: 'guarded',
        guard: 'src/mission-control/__tests__/streak-writer-boundary.test.ts',
        verifiedRedBy: "add `missedMissionStreak: 0` to the SET_MOOD_WIND case in mcReducer.ts — the guard names mcReducer.ts:734 and fails (proven 2026-09-03). A mutation audit showed this exact edit silently unlocked a broken shield with 765 of 766 tests still green, which is why prose was not enough.",
        defence: 'Source-reading, because a NEW reducer case that assigns the field is by definition not covered by any existing behavioural test.',
    },
    {
        rule: 'Each completed mission gives back ONE shield (−1, never below 0) — not a reset to 0',
        source: 'CLAUDE.md → Conventions → Mission streak shield',
        status: 'guarded',
        guard: [
            'src/mission-control/store/missionStreak.test.ts',
            'src/mission-control/store/__tests__/mcReducer.streak-lock.test.ts',
            'src/mission-control/store/__tests__/mcReducer.streak-lifecycle.test.ts',
        ],
        verifiedRedBy: "restore `applyStreakChange(state, 0, nowIso, 'completed')` in applyMissionRoutineComplete — 7 cases red across missionStreak.test.ts, mcReducer.streak-lock.test.ts and mcReducer.streak-lifecycle.test.ts (proven 2026-09-27).",
    },
    {
        rule: 'A run whose timeout is already logged is never also paid: its completion pays no bonus, gives no shield back and writes no line, through completableRun, asked by the reducer, the log, the overlay before it celebrates and the expiry tick of the scheduler before it pays (not a lock: a run finished in time stays the way out)',
        source: 'CLAUDE.md → Conventions → Mission streak shield',
        status: 'guarded',
        guard: [
            'src/mission-control/store/__tests__/mcReducer.completion-after-timeout.test.ts',
            'src/mission-control/components/MissionOverlay.late-finish.test.tsx',
        ],
        verifiedRedBy: "before the fix (a34a492) 17 cases red: 14 reducer cases (the late finish paid by the auto-collect, the Collect button and a remote-shaped dispatch, each in the reducer and the log, ended as expired, at the sixth miss, after a plain Reset, after the phone's ticks, after a relaunch, the next occurrence, both structural cases) and 3 overlay cases (ticked on the desktop, from the phone, a relaunch); the 2 happy cases, the full-Reset case and the overlay's in-time case stayed green. Drop `|| run.loggedTimeoutAt` from completableRun — 15 red (12 reducer, 3 overlay). Mirror the old `!mission.active` guard in createLogEntry instead of asking completableRun — 6 behavioural cases and the log's structural case go red. Keep the old guard in applyMissionRoutineComplete — 9 behavioural cases and its structural case go red. With the reducer and log fixed but the overlay's allDone not asking completableRun, the 3 overlay cases stay red (Mission Complete! and the Collect button shown for a refused payout). Drop `loggedTimeoutAt: undefined` from freshAttempt — the next-occurrence and full-Reset cases go red (all proven 2026-10-07).",
        defence: 'The overlay half is behavioural only: the structural case reads the reducer and the log, which call it with (state, action); the overlay builds its own action. A new desktop or phone path that dispatches COMPLETE_MISSION_ROUTINE is refused by the reducer either way, but could still celebrate first unless it asks completableRun too.',
    },
    {
        rule: 'A refusal writes no log line, and is refused before any optimistic UI commits',
        source: 'CLAUDE.md → Conventions → Refusals must be silent in the log and visible on screen',
        status: 'guarded',
        guard: 'src/mission-control/store/__tests__/mcReducer.streak-lock.test.ts',
        verifiedRedBy: "drop the isRefusedByShieldLock call from createLogEntry — all 5 'writes no activity-log line' cases go red; or remove the window mirror from the log's CONSUME_CASE branch (activityLog.ts then, store/bankLog.ts since 2026-10-06) — the refused-redemption log case goes red (proven 2026-09-03; re-proven in bankLog.ts 2026-10-06, where both refused-redemption cases go red).",
        defence: 'This entry guards the log half only. The drag-handler half is the next entry, guarded since 2026-09-23.',
    },
    {
        rule: 'A locked drop is refused BEFORE the optimistic UI commits, so the coin springs back instead of vanishing',
        source: 'CLAUDE.md → Conventions → Refusals must be silent in the log and visible on screen',
        status: 'guarded',
        guard: [
            'src/mission-control/components/GlobalBank.test.tsx',
            'src/mission-control/components/GoalPedestal.test.tsx',
        ],
        verifiedRedBy: "delete `if (economyLocked) return false` from GlobalBank's handleTokenDrop — the locked case goes red with 2 coins left in a pile of 3; delete it from GoalPedestal's — both locked cases (onto the bank, onto another goal) go red with 1 coin left in 2 slots. Read the lock once at mount (`useRef(isEconomyLocked(state))`) — the six 'while the screen stays open' cases go red and nothing else does. Start GlobalBank's exit animation BEFORE the guard — the vanishing-coin assertion goes red while the coin count alone stays green, because GlobalBank keeps a deposited coin mounted and only shrinks it. Stop Token springing back (`if (false && !consumed)`) — the locked cases go red. Shifting every drop point off the targets reds only the UNLOCKED controls, which is exactly what those controls are for (all proven 2026-09-23 on an isolated copy).",
        defence: "Both files assert the RENDERED pile — on the release frame as well as after the exit window — never only the store: the reducer refuses MOVE_TOKEN too, so a store count stays green over the bug that shipped (the coin animated away and the count kept its old total). Each locked case is paired with an unlocked drop at the same point, so a refusal cannot pass by missing the target, and the lock is moved by ADJUST_SHIELD mid-test so a lock read once at mount cannot pass. KNOWN BLIND SPOT: these tests call the drop handler through a mocked Framer gesture, so they prove the DECISION, not that the gesture is reachable — deleting `drag` from Token.tsx leaves them all green, and no E2E covers the coin (see docs/test-coverage-plan.md).",
    },
    {
        rule: 'The "+ Add goal" button LOOKS frozen while the shield is locked, and an open goal picker closes for good when the lock breaks',
        source: 'CLAUDE.md → Conventions → Refusals must be silent in the log and visible on screen',
        status: 'guarded',
        guard: 'src/mission-control/components/GoalPedestal.test.tsx',
        verifiedRedBy: "run the '+ Add goal' cases against GoalPedestal from main — five of the six go red, only the unlocked case stays green; delete the render-time `if (economyLocked && isSelecting) setIsSelecting(false)` — both open-picker cases go red; ungate `whileTap`, leave the opacity at 1 or the face at '+' — the four locked cases go red (proven 2026-09-23 on an isolated copy).",
        defence: 'Behavioural only: the three Button3D spend controls get the same frozen look from `disabled`, but nothing structural stops a NEW raw button gated on economyLocked from shipping live-looking (see the PR proposing a source-reading guard).',
    },
    {
        rule: 'A mission re-trigger clears loggedTimeoutAt, so consecutive misses actually accumulate',
        source: 'CLAUDE.md → Conventions → Mission streak shield',
        status: 'guarded',
        guard: 'src/mission-control/store/__tests__/mcReducer.streak-lifecycle.test.ts',
        verifiedRedBy: "drop `loggedTimeoutAt: undefined` from the SET_ACTIVE_MISSION fresh-start branch — the streak trace becomes [1,2,2,2,2,2] instead of [1,2,3,4,5,6] and four of the seven cases go red (this was the shipped bug, found 2026-09-02). Since 2026-10-05 the line lives in freshAttempt (store/missionAttempt.ts), which the fresh start and the full Reset share: dropping it there turns the same trace red, 5 cases in all (re-proven 2026-10-05).",
        defence: 'Every OTHER streak test injects the counter by hand, which is why 975 tests were green over a counter that capped at 2. This file may only build state by dispatching real actions.',
    },
    {
        rule: 'stampMissionActivity is the only writer of lastActiveAt (every start and end of a run; an end noticed late is stamped at the run\'s due end) and nothing clears it, so the scheduler never restarts a stopped mission, and never takes the next window\'s occurrence as run',
        source: 'CLAUDE.md → Conventions → A mission re-trigger clears loggedTimeoutAt',
        status: 'guarded',
        guard: [
            'src/mission-control/__tests__/activity-stamp-boundary.test.ts',
            'src/mission-control/hooks/useMissionScheduler.next-window.test.tsx',
        ],
        verifiedRedBy: "add `lastActiveAt: undefined` to CANCEL_MISSION's mission reset in mcReducer.ts — both boundary cases fail, naming the file and the case; stop routing the wrapper through stampMissionActivity — the boundary test and 17 behavioural cases in useMissionScheduler.stop/early-start.test.tsx and mcReducer.mission-stop.test.ts go red (proven 2026-09-23). Stamp every end at the action's instant again (missionActivity.ts endStamp) — 4 cases red: Monday's morning left running and expired by Tuesday's 06:15 tick (Tuesday's morning never starts), its stamp, yesterday's stuck evening ended at a 19:10 launch (tonight's never starts), and persistence-stuck-run's stamp (proven 2026-10-05).",
        defence: 'The behavioural half is useMissionScheduler.stop.test.tsx and useMissionScheduler.early-start.test.tsx, which drive the real reducer through a stop in both windows, a mission started before its window and stopped inside it, a relaunch and a rollover. Their no-timer cases go red on their own if the arm-time checks in schedulePhase are dropped (20 timers in 10 s).',
    },
    {
        rule: 'A mission outcome is dated by the day its occurrence started, never by the clock at the outcome: the day is decided when the run starts and stored on it (the scheduler names its target; a start by hand or from the phone never takes a future day\'s occurrence: today\'s from its window start on, before it the nearer of today\'s start and the previous end, a tie today; a full Reset keeps it), the outcome writes it into lastCompletedOrFailed*Date (its one writer), and only the scheduler (against an occurrence\'s own start day) and the quick-game window compare it',
        source: 'CLAUDE.md → Conventions → A mission re-trigger clears loggedTimeoutAt',
        status: 'guarded',
        guard: [
            'src/mission-control/store/__tests__/mcReducer.occurrence-day.test.ts',
            'src/mission-control/hooks/useMissionScheduler.overnight.test.tsx',
            'src/mission-control/__tests__/outcome-date-boundary.test.ts',
            'src/mission-control/store/persistence-time.test.ts',
            'src/mission-control/store/__tests__/mcReducer.occurrence-dst.test.ts',
        ],
        verifiedRedBy: "date the outcome by the outcome instant again (`new Date(nowIso).toLocaleDateString('sv')` in missionStreak.ts's outcomeDatePatch) — 11 cases red: 8 reducer cases (completion, timeout, a run started after midnight in the window, a full Reset at 00:40, two nights, a daytime evening finished after midnight, the morning twice) and 3 scheduler cases (a timeout at 00:40 then the next 23:30 evening, a relaunch inside the next window, a relaunch at 00:10 mid-run); compare with today in occurrenceHandled — the 2 late-timer cases go red (a second start at 00:25, a \"skipped\" line at 00:35); read only startedAt in occurrenceDay — the full-Reset case goes red; drop the previous-day shift — the run started at 00:10 goes red (all proven 2026-10-05, first version, which re-derived the day at the outcome). Review round 1 moved the decision to the start: ignore the stored day at the outcome — 6 cases red (the default evening at 00:20, a late evening at 00:40, a full Reset after a hand start, a Settings save mid-run, the scheduler's named day, and the 10 s evening started 4 min late after midnight through the real scheduler; re-measured 2026-10-05 after the hand-start rule replaced the nearest-occurrence rule, whose morning-after-18:00 case is gone). The hand-start rule (never a future day): against the nearest-occurrence version, the morning made up at 19:30, the morning at 23:00 and the evening at 07:29 went red, and the spring-forward case in mcReducer.occurrence-dst.test.ts; hand the tie to yesterday — the 07:30 case goes red; ignore the window's length — the 10 s case at 07:01 goes red (all proven 2026-10-05); ignore the scheduler's day — its case goes red; trust a day from any origin — the phone case goes red; let freshAttempt clear the day — the full-Reset case goes red; drop the hydration check — 3 persistence-time cases go red; plant a write in CANCEL_MISSION or a comparison in staleMissionRun.ts — outcome-date-boundary names each (all proven 2026-10-05).",
        defence: 'The stored day replaces a derivation from the window at the outcome, which a duration-only Settings save, the scheduler\'s 5 min late-fire tolerance or a DST night moved (the outcome no longer derives the day from wall-clock arithmetic; the hand-start rule measures real time, pinned on the two 2026 DST nights of America/Los_Angeles by mcReducer.occurrence-dst.test.ts, which sets its own TZ; the Havana midnight jump the review named is not reproduced). A run saved before the field existed is still dated the old way (its start stamp, or the evening before inside an overnight window), tested. A relaunch or resume re-arm after midnight inside an overnight window now starts the open occurrence, dated by it (closed 2026-10-06: the "Mission occurrences" entry).',
    },
    {
        rule: 'Only the phone manually starts, stops or resets a mission: no desktop gesture dispatches SET_ACTIVE_MISSION, CANCEL_MISSION, RESET_MISSION or RESET_MISSION_WITH_TIMER; scheduled starts stay automatic and the phone may start multiple sessions per day after the previous session ends, retaining any charged miss. Minimize only minimizes, a settings save that ends the running mission is logged and no settings save makes the scheduler start a phase again for a run it already had, a Stop, a Reset (plain or full), a time adjustment, a whining toggle or a task tap naming a mission that is not running is refused, and a time adjustment past the run\'s own length + 60 min is refused, all in the reducer and the log alike',
        source: 'CLAUDE.md → Conventions → Only the phone manually starts, stops or resets a mission',
        status: 'guarded',
        guard: [
            'src/__tests__/action-literal-boundary.test.ts',
            'src/mission-control/components/MissionOverlay.test.tsx',
            'src/mission-control/store/__tests__/mcReducer.stale-mission-action.test.ts',
            'src/mission-control/store/__tests__/settings-ends-mission.test.tsx',
            'src/mission-control/components/MissionOverlay.reset-phone-only.test.tsx',
            'src/mission-control/hooks/useRemoteControl.reset.test.tsx',
            'src/mission-control/hooks/useRemoteControl.start.test.tsx',
            'src/mission-control/components/MCSettingsOverlay.phone-start.test.tsx',
            'src/mission-control/hooks/useMissionScheduler.stale-phone.test.tsx',
            'src/mission-control/store/__tests__/mcReducer.mission-end-cap.test.ts',
            'src/mission-control/store/__tests__/mcReducer.stale-whining-task.test.ts',
            'src/mission-control/components/TaskCard/TaskCard.test.tsx',
            'src/mission-control/hooks/useMissionScheduler.settings-retime.test.tsx',
            'src/mission-control/hooks/useMissionScheduler.settings-retime.coverage.test.tsx',
            'src/mission-control/hooks/useMissionScheduler.settings-retime.dst.test.tsx',
            'src/mission-control/hooks/useMissionScheduler.no-start-on-demand.test.tsx',
            'src/mission-control/hooks/useMissionScheduler.no-start-on-demand.dst.test.tsx',
            'src/mission-control/hooks/useMissionScheduler.no-start-on-demand.coverage.test.tsx',
            'src/__tests__/settings-fixture-clock-boundary.test.ts',
            'src/mission-control/store/__tests__/settings-covers-window-log.test.tsx',
            'src/mission-control/store/saveIntoWindow.test.ts',
            'src/mission-control/store/saveIntoWindowTestKit.ts',
            'src/mission-control/store/occurrenceHandled.test.ts',
            'src/mission-control/store/persistence-time.test.ts',
            'src/mission-control/__tests__/activity-stamp-boundary.test.ts',
            'src/mission-control/store/occurrenceHandled.duration-save.test.ts',
            'src/mission-control/store/occurrenceHandled.duration-property.test.ts',
            'src/mission-control/hooks/useMissionScheduler.duration-save.test.tsx',
            'src/mission-control/hooks/useMissionScheduler.saved-window-kept.test.tsx',
            'src/mission-control/store/__tests__/settings-covers-window-log.same-instant.test.tsx',
            'src/mission-control/store/occurrenceHandled.retime-same-start.dst.test.ts',
            'src/mission-control/hooks/useMissionScheduler.settings-retime.same-start.dst.test.tsx',
            'src/mission-control/hooks/useMissionScheduler.settings-retime.upgrade.test.tsx',
            'src/mission-control/store/persistence-retime-decision.test.ts',
            'src/mission-control/store/persistence-saved-windows.test.ts',
            'src/mission-control/store/occurrenceHandled.retime-clock-ahead.test.ts',
            'src/mission-control/store/persistence-run-fields.test.ts',
        ],
        verifiedRedBy: "run both against MissionOverlay.tsx as it stood at 777c53b (the Minimize long-press dispatching CANCEL_MISSION) — the boundary case names components/MissionOverlay.tsx and the 5 s hold case reads activeMission 'none'; add `export const STOP_TYPE = \"CANCEL_MISSION\"` to MissionTimerDisplay.tsx — the boundary case names it, while the same dispatch inside a comment stays green (all proven 2026-09-24, re-proven 2026-09-28 after the boundary moved from stripComments to the TypeScript parser, which reads the same files as before: 0 differences over all 58 action-like literals in 172 files). The parser swap: `{/* never 'CANCEL_MISSION' here */}` above Minimize, after the JSX apostrophe in It's time for your, turned the stripComments version red and stays green now. Drop `|| isStaleMissionAction(state, action)` from createLogEntry — 6 stale-mission cases go red (5 behavioural, 1 structural); drop it from the reducer — the same 5 plus the reducer's structural case (both re-proven after 7761584, 2026-09-28); drop the SET_SETTINGS case from createLogEntry — both 'ends the running mission' cases go red; restore useLongPress.ts without the reset key — the 'reset key changes' case goes red, and with the reducer refusal also absent both overlay 'Reset hold in progress' cases do (all proven 2026-09-28). Take RESET_MISSION out of isStaleMissionAction — 6 cases red (3 plain-Reset reducer cases, the predicate case, and both phone cases in useMissionScheduler.stale-phone.test.tsx: an expired evening brought back by a Reset, and one right behind the phone's Stop); take ADJUST_MISSION_END out — the stuck-active and predicate cases go red; drop the cap line from adjustedMissionDuration (now adjustedMissionEnd) — 7 cap cases red (at the cap, past it, +1e9 by reducer and by the remote channel, over-cap saved run, the 10-second duration, a relaunch at the cap); drop the log's call — 6 behavioural cases and the log's structural case go red (all proven 2026-10-05). Review round 1: drop the refusal of a minus press that lengthens — the 10 s run case goes red; compare the cap in minutes instead of whole seconds — the 10 s evenings at 00:00 and 00:05 go red; log the requested delta instead of the real move — the 3 move cases go red; drop baseDurationMins from freshAttempt — both Settings-save-mid-run cases go red (all proven 2026-10-05). Whining toggle and task taps: before TOGGLE_WHINING and COMPLETE_TASK were in isStaleMissionAction, 15 cases red (10 in mcReducer.stale-whining-task.test.ts: nothing running, the other mission, stuck active, each by the overlay and by the phone, plus an un-mark and a Cream tap right behind the Stop, a tap after an expiry, a tap naming the previous mission while the next runs; the 2 new predicate cases; both new phone cases in useMissionScheduler.stale-phone.test.tsx; the TaskCard case); with the predicate in and TaskCard's check out, the TaskCard case alone stays red (its burst shows for a refused tap). Take TOGGLE_WHINING out again — 12 red; COMPLETE_TASK out — 12 red; drop the phase-'none' exemption — the global-whining case with a mission running goes red (all proven 2026-10-06). The log half cannot be proven red: neither action has ever written a line. Reset is phone-only (2026-10-07): against MissionOverlay.tsx at d477701 (\"↺ Reset\": tap RESET_MISSION, 2 s hold RESET_MISSION_WITH_TIMER) both new boundary cases go red naming components/MissionOverlay.tsx, and all 3 cases of MissionOverlay.reset-phone-only.test.tsx go red: the control is found, a 2 s hold un-ticks a task, and after a logged miss a hold then finishing every task pays bank +2 and gives the shield step back (3 → 2). Take RESET_MISSION and RESET_MISSION_WITH_TIMER off REMOTE_ALLOWED_ACTIONS — both cases of useRemoteControl.reset.test.tsx go red (all proven 2026-10-07). The 'Reset hold in progress' overlay cases and useLongPress.test.ts left this entry with the hold; the reducer's stale-Reset refusal keeps its own cases. Manual starts, 2026-11-13: replace `return concluded` with `return false` in occurrenceHandled (store/occurrenceHandled.ts since the review round) and 2 cases of useRemoteControl.start.test.tsx go red (a relaunch inside the open window after a logged miss, for each phase; the later start time after one is held by the save's stamp since 2026-11-13, not by the outcome date); their controls, which remove the logged outcome date, stay green: the relaunch controls start the mission, the 2 retime controls start nothing. The relaunch case starts the run 30 min before the window opens, so lastActiveAt cannot cover it and only the logged outcome date does. A Settings save gives no fresh attempt, 2026-11-13: against 3c5c63e, useMissionScheduler.settings-retime.test.tsx as committed in e260d77 has 9 of its 14 cases red (a running morning moved 06:00 → 06:10 at 06:08 started again, 'expected morning to be none'; the far same-day move to 23:00; the overnight evening missed at 00:30 and moved to 00:40; the same kept at 00:40; the phone-start case, whose precondition found the scheduler's start; both relaunches; both stamp cases), its 5 happy cases green; the .dst twin 4 of 5 red (both cases on both nights); both updated cases of useMissionScheduler.stop.test.tsx and both updated retime controls of useRemoteControl.start.test.tsx red ('the phone start only: expected 2 to be 1'); persistence-time.test.ts 4 dropped-stamp cases red (counts re-measured in the review round). Review round, same day, against e260d77: useMissionScheduler.settings-retime.coverage.test.tsx 5 red (a running 23:30 evening moved at 23:50 to 00:10, 'a fresh attempt started at 00:10 …: expected evening to be none'; a 19:00 one moved at 19:10 to 00:05; the relaunch inside the moved window; a phone run 17:00–17:15 then a save to 19:30, 'expected none to be evening'; a save with the clock set back, 'the save looks older than the run it follows'), and the .dst twin's spring-forward midpoint case red; the concluded, running-at-save and fall-back midpoint cases are pins, green there. Each clause of the final code by mutation, counted over all 1993 cases under src/mission-control: the outcome date out of occurrenceHandled — 9 red; its running clause out — 4; occurrenceHandled not asking retimedOntoItsRun — 23 over 6 files; the gate (a stamp at or after lastActiveAt) out — 4 of 1994, the scheduler case 'a phone run after a kept save' among them; the future check out — 1 (its unit row); the run's own day out — 3 (the far same-day move and 2 unit rows); the nearness out — 11 (both past-midnight moves and their relaunch, the overnight 00:40 trio, both DST overnight cases, the spring midpoint, 2 unit rows); the stored day looked for on the last activity's own day only — 5; a tie going behind — 1; the 'ahead only' bound out — 1; wall-clock arithmetic in nearerToStartOf — both DST midpoint cases; every save stamped (no saveKeepsRun) — 2 (the 17:00–17:15 phone run, the never-ran stamp case), nothing past midnight; the stamp at the instant instead of max(instant, lastActiveAt) — 1 (the clock set back); no stamp at all — 23 over 5 files; the stamp read from its own clock — both stamp cases; hydration keeping any stamp — 4, dropping every stamp — 5 (the survive case and 4 relaunches). activity-stamp-boundary.test.ts: `startsAtChangedAt: undefined` planted in freshAttempt is named as store/missionAttempt.ts:23 (all proven 2026-11-13). No start on demand, 2026-11-15, each mutation of the final code run against the new and extended files and restored: the stamp clause out of occurrenceHandled — 32 red, 21 of them scheduler cases, plus the unit reader rows and the retime line's property (re-measured 2026-11-29 over all 2275 cases under src/mission-control); the tie excluded — at openOccurrence, which decides the window a save opens (`o.startMs < instant`), 11 red (the 'very instant' rows of saveIntoWindow.test.ts and settings-covers-window-log.test.tsx, 3 missionOccurrence rows, 6 retime scheduler cases), and at hydration (`windowStart < savedAt`) 1 (the persistence-time control row) (both re-measured 2026-11-29 over all 2275 cases under src/mission-control; a review's count of 20 was not reproduced at either site); the not-closed-at-the-stamp clause out — 4 (the earlier window's ⏭️ line, 'saved as it closes', 'an earlier occurrence'); the future-stamp gate out — 2 (the unit rows 'an entry saved in the future at read time' and 'an unreadable entry'; re-measured 2026-11-29 over all 2275 cases under src/mission-control); saveKeepsRun reading the full occurrenceHandled (the trap: phone run to 17:15, a save at 17:18 into the open window, a second save moving to 18:00) — 2 (scheduler and unit trap cases); the writer dropping the 'already open at the same start' check (openedWindow, which the log line asks too) — 5 red (the pending-window duration case at the scheduler, the writer and the log, the log's stamp row, the duration property; re-measured 2026-11-29 over all 2275 cases under src/mission-control); hydration dropping the stamp — 4 (re-measured 2026-11-16; both relaunch cases and the survive-a-restart case); windowChanged ignoring the length — 9 (re-measured 2026-11-29 over all 2275 cases under src/mission-control: the duration reopen at the scheduler, the writer and the log, 5 kept-window cases, the duration property); `savedIntoWindowAt: undefined` planted in freshAttempt — 2, the boundary test names store/missionAttempt.ts:25. Before the code, 33 of 107 cases in the new and extended files were red, the scheduler ones as 'the save started the mission on demand: expected <phase> to be none' (the trap and earlier-window cases on their own precondition messages). Four existing overnight/DST scheduler tests went red only because their fixtures saved at the test's own clock (a save inside the window); the fixtures now save at SAVED_LONG_AGO (schedulerTestKit.ts), the test bodies are unchanged. Review round, same day: a timestamp-less SET_SETTINGS fixture is wall-clock dependent (useMissionScheduler.skipped-window.test.tsx `tenSeconds` failed at a real local 23:58, e2e-mission-clock.test.ts likewise), so those fixtures save at SAVED_LONG_AGO and settings-fixture-clock-boundary.test.ts (TypeScript parser; mutations proven red, recorded in its header) refuses a new one. The coverage twin pins a pending open window moved to another open start (the known gap), two saves in a row (07:00 save to 06:59, 07:05 save to 07:03: red when openedStamp stamps only when nothing was open before), a wake after the covered window closed (red when the stamp counts only while its window is open) and an overnight save at 23:40 relaunched at 00:10 (red when hydration drops the stamp). Proven red 2026-11-16: a duration-only save inside a window the retime rule covered (coverage test: started the evening at once before uncoversWindow); the log line: createLogEntry never calling coveredWindowLine — 19 red (re-measured 2026-11-29 over all 2275 cases under src/mission-control: 12 in settings-covers-window-log.test.tsx, 3 in its same-instant twin, 2 kept-window scheduler cases, the retime line's property and its fold case); the line ignoring ranOrConcluded — 6 red (re-measured 2026-11-29 over all 2275 cases under src/mission-control: completed then lengthened, ran then moved onto an open start, stopped then moved (that one only when ranOrConcluded is read after the save), only the phase that did not run named when both opened, and 2 rows of the retime line's unit file); opensWindow ignoring 'already open at the same start' — now openedWindow, the one check the writer above shares: the same mutation, the same 5 red. Proven red 2026-11-27 (review of PR 209: a length-only save changed which window starts): on the production files of dcac3ee, occurrenceHandled.duration-save.test.ts 5 of 6 red (its control green), useMissionScheduler.duration-save.test.tsx 2 of 4 red (its two controls green) and the property test red (633 length saves changed an occurrence they did not open); with the fix in place, retimeCoversDay re-derived at read time from the current length (retimeAheadDay(m, s.settings)) — the same 7 red and the property (34); a saved window read with the length again (savedAt before the window's end) — the property (566) and occurrenceHandled.test.ts 'reads no length'; freshAttempt clearing retimeCoversDay or savedIntoWindows — activity-stamp-boundary.test.ts names store/missionAttempt.ts. A covered window reported missed (Codex, same review): useMissionScheduler.saved-window-kept.test.tsx 2 of 2 red on the production files of dcac3ee (a wake after the covered window was shortened wrote 1 skipped line; a save covering the next day's window at the same start overwrote the stamp and a wake wrote a 2nd); with the fix in place, a saved window read with the length again — the first red; withSavedWindow keeping only the newest entry — the second red and 3 saveIntoWindow.test.ts rows. Two saves at the same instant (same review): settings-covers-window-log.same-instant.test.tsx 2 of 3 red on dcac3ee (the second save's line missing, at createLogEntry and through the store; the save that covers nothing green), and the same 2 red when the log tells a new entry by its savedAt alone. The fixture-clock guard's two holes (same review): it trusted SAVED_LONG_AGO by name (now pinned before 2000: red when the kit makes it the real clock), and read any timestamp text but the real clock's as chosen (now chosenInstant: red on undefined, a const of the real clock, a parameter, a let, a zero-argument call and a word under the old check), and a computed settings key as no window (red without the computed-key clause); recorded in its header, no current file trips it. Hydration keeping a stamp Date.parse can read but toISOString would not write (same review): persistence-time.test.ts 'kept only in the exact form' 4 of 5 red before isPastInstant required the round trip ('2026-02-30T06:05:00.000Z', no milliseconds, another offset, a date alone, each kept in lastActiveAt, startsAtChangedAt and a savedIntoWindows entry; the control green). Second round (same review), each red before its fix: on the production files of 56c7e84 the same-instant pair (reducer and scheduler) and the 6 length-then-move cases; without the same-instant keep alone the pair, without the run's own length alone the 6 and retimeAheadDay's run-length row; main's 16 retimedOntoItsRun pins green under the new rule through an adapter, with and without baseDurationMins. The upgrade from PR 207: 4 of 5 persistence-retime-decision rows, the scheduler upgrade case and 3 retimeAheadDay rows (none read as null). The count cap: 3 saveIntoWindow rows and 2 persistence-saved-windows rows under the four-day prune. The earliest save: 2 saveIntoWindow rows and 1 hydration row under last-wins. The log line: the 06:59/07:01/06:59 row when it compared entries. The property: recording the window 1 ms off its start (the old property passed it) and a same-instant move deciding again (the sweep, 36 rows; the old property passed it). The fixture-clock guard: the shadowing cases under the file-wide name map. Third round (same review), each red before its fix: the clock-ahead move, 6 of 7 retime-clock-ahead rows (1 h, 1 day, 3 days, each with and without a restart); without the same-run check of the kept stamp, the later phone run's row, and without the not-in-the-future check, the clock-put-right row (both green on the whole suite before those rows were added). The day cap: under the count of eight, 7 rows (the 8+1 case at the reducer, the scheduler and hydration, the fifth day at the writer and at hydration, the 64 cap, the 10,000-entry load); without the 64 cap 2, without the day cut 2, without the opened window kept 2. The PR 207 upgrade: Codex's profiles (a) and (b), built with PR 207's reducer at ab425c2 to confirm its verdicts, both red. The one-second run: the duration-save row and the hydration row. The impossible day: the stamped row (2026-02-30 kept) and the unstamped row (a real day kept with no stamp). The nearness: both fixed rows red when retimeAheadDay covers every next occurrence (19 red over the whole Mission Control suite, none of them in the property file before). The final round: the damaged run day row red under the round-trip isDateKey (Tuesday 19:00 marked done); the damaged-decision rows red when read as absent (06:40 held back), and the absent rows red when absent reads as null; 5e-324 and 1e-10 red under above-zero (the +1 left 60); the 10,000-entry timing red under a 2.1 s Atomics.wait in hydration on the real clock, green on the faked one.",
        defence: 'The exact action-literal lists pin every production sender, with schedulerTestKit explicitly named as test support. Manual-start TDD proof (2026-11-10): before removing Settings Start, the new SET_ACTIVE_MISSION boundary case named MCSettingsOverlay.tsx and the UI case found both Start buttons; both passed after removal. useRemoteControl.start.test.tsx drives the real remote hook, reducer, logging and scheduler through same-day retries after failure, completion and Stop, overlap refusal, a relaunch inside the open window after a logged miss, a later start time after one (the relaunch control starts without the logged outcome; the retime control does not since 2026-11-13) and a scheduled start without a phone. The phone controls live in mc-remote and its signed protocol is unchanged; the full Reset (RESET_MISSION_WITH_TIMER) still has no phone sender (useRemoteControl.drift.test.ts, unchanged) until mc-remote PR 6, not yet merged, adds the confirmed Restart session. The action pin protects desktop gestures, not a compromised renderer that can forge action origins. A Settings save never gives a fresh scheduler attempt (owner decision 2026-11-13): the save is stamped (startsAtChangedAt, by stampMissionActivity, at max(instant, lastActiveAt), or an older stamp of the same run, kept) only when the run covered its occurrence at the old time (saveKeepsRun), and occurrenceHandled (store/occurrenceHandled.ts) asks retimedOntoItsRun: the run\'s own day, and the next occurrence when its last activity is nearer that start than the window behind, in real time (nearerToStartOf, missionOccurrence.ts). Behaviour: the settings-retime test, its .coverage and .dst twins, occurrenceHandled.test.ts and persistence-time.test.ts; structure: activity-stamp-boundary.test.ts gives startsAtChangedAt the one-writer, never-cleared guard lastActiveAt has. Known gap: a move made hours after the run to the early hours of the next day is weighed the same way (an evening missed at 00:30, moved at 08:00 to 08:30, skips that 08:30); the phone can start it. A Settings save is no start on demand either (2026-11-15, owner-approved follow-up): a save that moves a start time or changes a length records the window it opens, one not open at that start before, by its start (savedIntoWindows, one writer, openedStamp in stampMissionActivity), and occurrenceHandled covers exactly the window that starts there (savedIntoItsWindow; an entry in the future is ignored). A covered window stays covered: its entry keeps its earliest save, which no later save replaces, and a mission keeps every window of its four latest local days, 64 at most, the one just opened always among them (one pushed out is covered no more: an older day\'s, or the real open window after saves under a clock running ahead on four later days), so a launch or wake never reports it skipped (useMissionScheduler.saved-window-kept.test.tsx). Nothing in occurrenceHandled reads a window\'s length (2026-11-27, review of PR 209): the retime rule\'s occurrence ahead is decided at the save too (retimeCoversDay, written with every startsAtChangedAt, a day or null, the window behind as long as the run was, kept by a later move for the same run that leaves the occurrence ahead at the same instant, and decided at load as PR 207 read it for a stamp PR 207 saved without one; a run\'s length read by isRunLengthMins, at least one second in whole seconds, a stored day kept only as a real one beside its stamp, one present but unreadable read as null and only an absent one decided as PR 207 read it, and the run day kept by its shape), so a length-only save changes no occurrence\'s handling except the window it opens (occurrenceHandled.duration-save.test.ts, useMissionScheduler.duration-save.test.tsx, and the property over 240 seeded histories of length saves and start moves, and a sweep of the spring-forward eve, in occurrenceHandled.duration-property.test.ts). An entry records no run, so saveKeepsRun reads ranOrConcluded, never occurrenceHandled. Behaviour: useMissionScheduler.no-start-on-demand.test.tsx and its .dst twin, saveIntoWindow.test.ts, occurrenceHandled.test.ts, persistence-time.test.ts; structure: activity-stamp-boundary.test.ts covers both fields. The rule is no start into the past. Known gaps, each an owner decision: a start saved one minute ahead starts a minute later (a time still ahead is automatic by design); moving an open window that waits behind another running mission to a different open start is recorded, so the scheduler never starts it (the phone can); a save that ends the running mission lets the other phase\'s waiting window start at once (pinned in the .coverage twin); a clock moved backward past a save releases the window it covered (for good after a restart while it is behind), though a later save with the clock ahead keeps an earlier save\'s coverage, except that saves opening windows on four or more later days under a clock days ahead push out an earlier valid covered window (the four days are those in the list, not the real clock), and a save once the clock is right does not always replace a stamp left in the future (saveKeepsRun refuses before movedStamp compares); the 64-entry cap can push out a window the look-back asks about (64 starts saved in one day, a length-only save the next: a skipped line, log only); the first spring-forward move onto another name of the same instant can change handledness (PR 207 too); after the clock is set back a new run older than an earlier save\'s stamp inherits its covered day; a mission whose last run predates baseDurationMins weighs with the length of the moment; a skip made through Settings costs the child nothing (no miss, no shield step), the save\'s own log line its only trace (the covered-window line below, and the retime line of the next entry). The save writes one log line, naming each mission it covered (both phases share it), "not started: its HH:MM window was open when Settings was saved" (owner decision 2026-11-16: savedIntoWindowLog.ts, decided by openedWindow, the stamp\'s own question, never the stored list (so a second save in the same millisecond, and a save that covers a window again, get their line; settings-covers-window-log.same-instant.test.tsx), read from the reduced state and less a mission that already ran in the window (ranOrConcluded), no reducer pass for a save that cannot open a window, two for a written line, pinned by reducer-spy counts; settings-covers-window-log.test.tsx). Still open (PR 170): the save ends a running mission with no miss, so a child can end one run that way, once per occurrence, with no new attempt after it.',
    },
    {
        rule: 'A Settings save that keeps a run covering the occurrence ahead says so: one attributed line names each mission whose occurrence it holds back, with that window and day, folded into the "ended" or "not started" line the same save writes (one entry per save); none when the save stores the same covered day again, when that occurrence has closed at the save, or when a run handled it (the run\'s own day, or an outcome or a run in it)',
        source: 'CLAUDE.md → Conventions → Only the phone manually starts, stops or resets a mission',
        status: 'guarded',
        guard: [
            'src/mission-control/store/__tests__/settings-retime-log.test.tsx',
            'src/mission-control/hooks/useMissionScheduler.settings-retime-log.test.tsx',
            'src/mission-control/store/retimeCoverLog.property.test.ts',
            'src/mission-control/__tests__/retime-cover-log-boundary.test.ts',
        ],
        verifiedRedBy: "Owner decision 2026-11-29, option (a): an independent review of PR 209 found the retime rule's silent skip (an evening run at 19:00 and moved at 20:00 to 06:00 never started the next day's 06:00 evening, with no start, no miss and no line); the rule stays, the save says so. Before the code (TDD, 2026-11-29), 17 of the 34 cases then in the four guard files were red on their missing or unfolded line, their preconditions green (the save stores retimeCoversDay '2026-12-02'). Each mutation of the final code, run over all 2275 cases under src/mission-control and restored (all proven 2026-11-29): createLogEntry never asking retimeCoverLine (`withRetimeCover(base, null)`) — 16 red (11 unit rows, the boundary's createLogEntry case, the 3 scheduler cases, the property); no fold (`base ?? retimeCoverLine(…)`) — 4 (both fold rows, the scheduler's ended-and-covered case, the property); the same-decision compare out — 2 (a second move on the covered day, the property); the closed-occurrence check out — 3 (a save after the covered window closed, a save as it closes, the property); the run's own day not excluded — 3 (the property, the covered-window line's 'stopped at 19:10 and moved at 19:30 onto 19:20', settings-ends-mission's one-line case); a stale covered day read as in force (the stamp's gate, at or after lastActiveAt, not read) — 1 (a make-up run after a covered save); the outcome or run in the occurrence not excluded (runHandled) — 0 at first: no case reached it, as the occurrence the stored day names starts after the run's last activity and a save that moves the running mission's start ends it, so only an outcome dated on that day handles it; the clock-ahead row (an outcome made under a clock a day ahead) was added and goes red alone, over 2276 cases. Structure, against retime-cover-log-boundary.test.ts alone: `startsAt: '07:00',` planted in the RESET_MISSION case of mcReducer.ts — the reducer-case test names RESET_MISSION; retimeAheadDay imported into retimeCoverLog.ts and re-exported (so tsc and lint stay clean) — the 'never decides it again' test fails.",
        defence: "The line is a log line only: the held-back occurrence still starts nothing and charges no miss (the retime rule is unchanged). One wording in every case, the same-night move included (a 23:30 evening moved at 23:50 to 00:10 reads 'will not start its 00:10 window on 2 Dec'): the window is named by the day it starts on. A covered occurrence that closed before the save gets no line (it could not have started at its new time). A later move to another time on the same covered day writes no second line, so the log names the start time of the save that decided the day; a new run after the stamp is a new decision and writes again. A save that ends the running mission folds this line into its 'ended' line, while the other phase's window the same save opened keeps the covered-window rule's known gap (no line of its own). The line reads the stored decision and runHandled (ranOrConcluded's half), never decides the day again, so it shares the retime rule's known gaps under a clock moved backward. Cost: no reducer pass for a save that moves no start time of a mission that has run; the decision pass is shared with the 'not started' line, so a written line takes two passes, the 'ended' line included (it took one).",
    },
    {
        rule: 'ADJUST_SHIELD is the parent’s remote shield control, clamped and logged like any other streak move',
        source: 'CLAUDE.md → Conventions → Mission streak shield',
        status: 'guarded',
        guard: 'src/mission-control/store/__tests__/mcReducer.shield-remote.test.ts',
        verifiedRedBy: 'bypass applyStreakChange in the ADJUST_SHIELD case and set missedMissionStreak directly — the unlock/lock transition-log cases go red because no shield line is written.',
    },
    {
        rule: 'A mission that expires unfinished is recorded as a miss wherever it ends, not only when the overlay is on screen',
        source: 'CLAUDE.md → Conventions → Mission streak shield',
        status: 'guarded',
        guard: 'src/mission-control/hooks/useMissionScheduler.resilience.test.tsx',
        verifiedRedBy: "delete the MARK_MISSION_TIMEOUT dispatch from the expiry tick in useMissionScheduler.ts — 'records the miss for a mission that expires with no overlay on screen' goes red (proven 2026-09-02).",
    },
    {
        rule: 'A run finished in time is paid once, with the same bonus, whichever of the overlay\'s auto-collect and the scheduler\'s expiry tick notices its end first',
        source: 'CLAUDE.md → Conventions → Mission streak shield',
        status: 'guarded',
        guard: [
            'src/mission-control/hooks/useMissionScheduler.completion.test.tsx',
            'src/mission-control/components/MissionOverlay.scheduler-race.test.tsx',
            'src/mission-control/store/missionCompletion.test.ts',
        ],
        verifiedRedBy: "against ab425c2 (the tick ended an all-done run with SET_ACTIVE_MISSION 'none' alone): 4 of 6 cases of useMissionScheduler.completion.test.tsx red, 'one completion line: expected [] to have a length of 1 but got +0' (morning, evening, whining, shield broken; the 2 no-payment cases are controls, green), and both tick-first cases of MissionOverlay.scheduler-race.test.tsx red the same way, its 3 overlay-first controls green (both orders of render, and the overlay's whining case). The tick paying `bonusTokens: 2, origin: 'scheduler'` — the morning case ('to match object { delta: 2, source: auto }') and the whining case ('{ delta: 1 }') red (all proven 2026-11-14).",
    },
    {
        rule: 'The shield lock freezes the spend side only, and is derived from missedMissionStreak rather than stored',
        source: 'CLAUDE.md → Conventions → Mission streak shield',
        status: 'guarded',
        guard: 'src/mission-control/store/__tests__/mcReducer.streak-lock.test.ts',
        verifiedRedBy: "add 'ADD_TOKENS' to LOCKED_WHILE_SHIELD_BROKEN in missionStreak.ts — the 'earning is the way out' case goes red; or drop the isRefusedByShieldLock call from createLogEntry and all 5 'writes no activity-log line' cases go red (both proven 2026-09-02).",
    },
    {
        rule: "Quick games open only between the day's missions, enforced in the reducer and not only in the UI",
        source: 'CLAUDE.md → Conventions → Quick-game window',
        status: 'guarded',
        guard: 'src/mission-control/store/gameWindow.test.ts',
        verifiedRedBy: 'replace the body of isQuickGameWindowOpen with the old isWakingHour span (morning start → evening end): 5 cases in gameWindow.test.ts and 2 reducer cases in mcReducer.streak-lock.test.ts go red — a game opens at 06:10 and at 19:30 (proven 2026-09-02).',
    },
    {
        rule: 'A quick game or the game picker never stays open under a running mission: the hook ends it, and every overlay opens from gameShowing, not the raw store flag',
        source: 'CLAUDE.md → Conventions → Quick-game window',
        status: 'guarded',
        guard: [
            'src/__tests__/game-under-mission-boundary.test.ts',
            'src/mission-control/hooks/useQuickGameSession.test.ts',
            'src/mission-control/hooks/useQuickGameSession.lifecycle.test.tsx',
        ],
        verifiedRedBy: "build one overlay's open in MissionControl.tsx from state.snakeGameActive again: 3 cases in game-under-mission-boundary.test.ts go red (all four and the selector gate proven); stop the effect in useQuickGameSession ending the session: 4 cases in useQuickGameSession.test.ts go red (both proven 2026-11-26); drop the endedByMissionRef early return: the StrictMode case goes red; drop its reset: the lifecycle file's second-mission case goes red (both proven 2026-11-29).",
    },
    {
        rule: 'Every HH:MM time is parsed in store/hhmm.ts: one strict rule for an entered time, a separate parser for the derived endsAt, and a duration check in SET_SETTINGS and at load',
        source: 'CLAUDE.md → Conventions → HH:MM times',
        status: 'guarded',
        guard: [
            'src/__tests__/hhmm-parse-boundary.test.ts',
            'src/mission-control/store/hhmm.test.ts',
            'src/mission-control/store/persistence-time.test.ts',
            'src/mission-control/hooks/useMissionScheduler.overnight.test.tsx',
            'src/mission-control/store/__tests__/mcReducer.settings-time.test.ts',
            'src/mission-control/store/persistence-stuck-run.test.ts',
            'src/mission-control/store/useStaleMissionRunEnd.test.tsx',
            'src/mission-control/hooks/useMissionScheduler.invalid-time.test.tsx',
            'src/mission-control/store/schoolDays.test.ts',
        ],
        verifiedRedBy: "append `t.split(':')` to behaviorSync.ts — the boundary case names store/behaviorSync.ts:251; append a `/^(\\d{1,2}):(\\d{2})$/` regex to gameWindow.ts — it names gameWindow.ts:53 (both proven 2026-09-26). Before the change the same case listed all 8 hand parses (scheduler 2, mood gauge 4, quick-game window 2), hhmm.test.ts's \"every reader follows the same rule\" went red for '6:00', '24:00', '06:00:00' and others in the mood gauge and for '9:00' in the quick-game window, and persistence-time.test.ts's 7 duration cases went red with the saved null/0/1440 duration kept. Review round 1 (2026-09-26): reading endsAt with hhmmToMins, or wrapping atMinutesOf at 1440, left all 7 older scheduler suites green; both now fail useMissionScheduler.overnight.test.tsx (2 cases each). `split(':', 2)` and a `[0-9]{2}:` regex got past the guard; both are now in its recognition case, which went red before the pattern was widened. PR 184 review (2026-09-29): changing only the evening arm of withoutInvalidMissionTimes to `!== undefined` left the four guards above green; mcReducer.settings-time.test.ts now has evening cases, and that edit turns 6 of them red. Falling back to windowEndToMins in the scheduler's armableMins, or in schoolDays' morning read, turns the '24:00' and '06:5' rows red (2 each in useMissionScheduler.invalid-time.test.tsx and schoolDays.test.ts). A strict `/^([01]\\d|2[0-3]):([0-5]\\d)$/` regex and `t.split(/\\s*:\\s*/)` planted in gameWindow.ts got past the guard until its patterns were widened; both are now named by file and line. Dropping the earlier-day check at load turns persistence-stuck-run.test.ts red: a miss charged on the launch day, and that night's evening never starts. Round 2: ending that run inside loadPersistedState put its line in the app and 0 in the audit trail (useStaleMissionRunEnd.test.tsx red); dropping `!m.active` from isStaleIncompleteRun ends yesterday's normally ended mission again, and comparing the run's start instead of its window end with midnight ends an overnight run launched at 00:10 (one persistence-stuck-run case red each).",
        defence: 'The boundary test catches a new hand parser by its two usual shapes (a heuristic: a split on a colon in any form and a digit-colon-digit regex, including character classes; slice/indexOf parsing gets past it, none exists today); hhmm.test.ts proves the existing readers agree on the rule behaviourally.',
    },
    {
        rule: 'store/missionOccurrence.ts is the only place a mission\'s time is put on a date (four other date sums are named in the guard with why): openOccurrence is the one answer to which occurrence is open now (today\'s, or last night\'s while its window runs past midnight; a window lasts as long as a run started then, in real time, and at least the 5 min late-start tolerance). The scheduler\'s arm asks lastClosedOccurrence, openOccurrence and nextOccurrence, its fire hasClosed, the hand-start rule occurrenceOn and a legacy run\'s dating openOccurrence. A window that closed without running gets one "skipped" line, written by a launch, a wake or a late timer, or by the next arm when a change to the missions cancelled that report before it fired (never by a re-arm for a change to the missions alone), only with evidence (the mission ran before it, or it began while the app was open), one per mission per day, never twice in a session (the scheduler remembers each line it wrote or found)',
        source: 'CLAUDE.md → Conventions → Mission occurrences',
        status: 'guarded',
        guard: [
            'src/__tests__/occurrence-arithmetic-boundary.test.ts',
            'src/mission-control/store/__tests__/missionOccurrence.test.ts',
            'src/mission-control/hooks/useMissionScheduler.open-occurrence.test.tsx',
            'src/mission-control/hooks/useMissionScheduler.skipped-window.test.tsx',
            'src/mission-control/hooks/useMissionScheduler.skipped-once.test.tsx',
            'src/mission-control/hooks/useMissionScheduler.dst.test.tsx',
            'src/mission-control/__tests__/idle-performance.test.tsx',
            'src/__tests__/e2e-mission-clock.test.ts',
        ],
        verifiedRedBy: "against the scheduler as it stood at 90d7706 (proven 2026-10-06, re-measured after review round 1): the boundary case names 7 sites (useMissionScheduler.ts:28 and :41, occurrenceDay.ts:53, :56, :57, :58 and :102 when that file is also at 90d7706); 20 behavioural cases go red, each with no start or no line: a relaunch and a wake at 00:10 inside a 23:30–00:30 evening, both DST nights, a relaunch at 00:40 and at 07:00 after a closed window, a relaunch repeated, a whole day closed, a slept-through window with no history, a wake then a relaunch, the 10 s evening at 00:02 and 00:05, the idle-performance case, and the 7 skipped-once cases (most through their precondition: a line written at launch). Against the scheduler at d7e272c (review round 1's delta): 3 leak cases red (a line from an earlier launch, a CLEAR, then a Settings save or a wake; a Settings save moving a start into the past) and 2 wording assertions. Mutations of the fix, each reverted: the window's end on the wall clock (`setHours(0, start + duration)`) — both DST cases; openOccurrence without yesterday's tail — 10 (the scheduler at 00:10, the wake, the 10 s relaunch, spring forward, the legacy run started after midnight in mcReducer.occurrence-day.test.ts, and 5 unit cases including the hand-start agreement); hasClosed without the 5 min tolerance — 3, PR 193's late 10 s timer among them; no memory of written lines — idle-performance's mocked-dispatch case reports it again a second later; no memory of lines found in the log — the CLEAR-then-wake case; no check of the log at all — 4 (3 relaunch cases write a second line once another line follows it: ADD_LOG already drops a replay of the NEWEST entry; and the CLEAR-then-wake case); look back at every re-arm — the Settings-save case; no wake clause in looksBack — the wake landing in the same render as a change to the missions; no StrictMode clause — the StrictMode launch writes no line; no evidence clause — 45 cases in 11 files, 3 new and 42 older (a fresh profile's launch writes lines and its starts slip a second); no in-session clause — the slept-through window with no history; the open window aimed at before the passed one — the whole-day case loses yesterday's line. The E2E helper: quietMissionClock without the lastActiveAt stamp — both of its after-midnight cases in e2e-mission-clock.test.ts (the evening at 23:59 starts at 00:30). Review round 2: against the scheduler at 27a1ea4, 3 cases red (a launch that also ends an earlier day's stuck run through the real useStaleMissionRunEnd, a Settings save before a launch's report fires, a sleep with no wake event then a save); looksBack without the cancelled-timer clause — 4 (those 3 and the StrictMode launch), without the wake clause — the window another mission ran through (its line at the next wake), looking back at every re-arm — 2. The guard's pinned moves: a mission start placed on a date in behaviorSync.ts, a fixed 6 h added to a midnight in useQuizEngine.ts, a minute sum in progressSelectors.ts — each turns the pinned-moves case red (all proven 2026-10-06).",
        defence: 'The boundary test reads the TypeScript syntax tree, so comments and strings never match, and sees: set(UTC)Hours/Minutes/Seconds/Milliseconds with anything but zeros, set(UTC)Date/Month/FullYear, `new Date(y, m, d …)`, `Date.UTC(…)`, a day in milliseconds, and minutes in milliseconds added to something named midnight or day. It also sees minutes or hours in milliseconds (a variable count, or a fixed time) added to something named midnight or day, and it pins the exact moves of each of the four allowed files, so a new sum of a seen kind inside one of them fails. Its gaps: setTime(), milliseconds added to a timestamp named otherwise, a unit held in a named constant (`mins * MS_PER_MIN`), a date parsed from a built string, a date library. The "skipped" line is deduplicated in the session by memory and across launches by its id in the log: after a CLEAR, or 200 newer lines, a relaunch before that mission\'s next window closes writes it once more. Kept on purpose: that exposure is under a day and needs a CLEAR, while a persisted marker is a new saved field, hydrated at load, kept off the phone broadcast and written by a new action, which costs more than the duplicate line it prevents.',
    },
    {
        rule: 'REMOTE_ALLOWED_ACTIONS is an allowlist; remote buttons must be added to it',
        source: 'CLAUDE.md → Conventions → Remote actions',
        status: 'guarded',
        guard: [
            'src/mission-control/hooks/useRemoteControl.allowlist.test.ts',
            'src/mission-control/hooks/useRemoteControl.drift.test.ts',
        ],
        verifiedRedBy: "dispatch CLEAR_LOGS over the channel and expect it through; a well-formed remote COMPLETE_MISSION_ROUTINE and a remote ADD_TOKEN were each dispatched once while still allowlisted (allowlist file). Drift file, with a sibling checkout of mc-remote 7372b89: the snapshot without ADJUST_SHIELD reports 'newly sent by the remote: ADJUST_SHIELD'; a production type: \"CONSUME_CASE\" reports it; exempting ADJUST_SHIELD or COMPLETE_MISSION_ROUTINE fails the exemption case (all proven 2026-09-28).",
    },
    {
        rule: 'skillProgress never rides the remote broadcast; reading content stays quiz-internal',
        source: 'CLAUDE.md → Conventions → Skill progress',
        status: 'guarded',
        guard: 'src/mission-control/__tests__/skill-progress-boundaries.test.ts',
        verifiedRedBy: 'caught its own author twice while being written (2026-08-20): a prose "state.skillProgress" mention in useRemoteSync, and useQuizEngine importing reading/ directly',
    },

    // ── Ratcheted: declared, but already broken at scale ──────────────────────
    {
        rule: 'Keep files under 300 lines',
        source: 'CLAUDE.md → Conventions → File size limit',
        status: 'ratcheted',
        guard: 'src/__tests__/file-size-ratchet.test.ts',
        verifiedRedBy: 'append lines to any baselined file',
        defence: '12 files were already over the limit when the guard was written. Frozen at current size; may shrink, never grow. mcReducer.ts (1019) is the top split candidate.',
    },
    {
        rule: 'No raw hex in DOM-styled surfaces — use the owning design system\'s token. Canvas draw palettes are exempt.',
        source: 'CLAUDE.md → Conventions → Styling',
        status: 'ratcheted',
        guard: 'src/__tests__/style-token-ratchet.test.ts',
        verifiedRedBy: 'delete the Token.tsx row from RAW_HEX_BASELINE — the file reappears as un-baselined and "introduces no raw hex in a file that had none" goes red naming it (proven 2026-08-22). Counterpart proof for the exemption: add BlocksCanvas.tsx to CANVAS_PALETTE_EXEMPT — THREE tests go red (proven 2026-08-22, both with drawnBy explicitly itself and with it left implicit), led by "only exempts files that a real canvas renderer paints with" reporting no getContext and no fillStyle in the named renderer, plus "never lets a file be both exempt and baselined" and "tightens the baseline whenever a file improves". Neither recipe edits a component, so the ratchet can be proven honest without touching the code it measures.',
        defence: 'The human decision this entry used to be waiting on was made 2026-08-22 and the rule NARROWED. Canvas half: ctx.fillStyle cannot consume var(--mc-*), so a per-game palette constant is the token source for that surface — 5 files / 54 values moved from "violation" to an explicit exemption list, each one verified to be painted by a real 2D context rather than taken on trust (BlocksCanvas.tsx was wrongly exempted on the first pass purely because of its name). DOM half: still ratcheted, 312 values across 27 files, frozen — may improve, never regress, and a new violation in a non-exempt file fails outright. The cleanup is real work that is still outstanding, not a resolved question.',
    },
    {
        rule: 'The two design systems are disjoint — no cross-contamination of tokens',
        source: 'CLAUDE.md → Conventions → Styling',
        status: 'guarded',
        guard: 'src/__tests__/style-token-ratchet.test.ts',
        verifiedRedBy: 'use bg-family-cyan inside a Mission Control component',
    },

    {
        rule: 'docs/requirements.md is one document — one top-level heading, changelog in date order',
        source: 'CLAUDE.md → Docs',
        status: 'guarded',
        guard: 'src/__tests__/docs-integrity.test.ts',
        verifiedRedBy: 'append a second copy of the file to itself; also verified by duplicating one ### heading, and by adding a backdated changelog entry',
        defence: 'The file was silently triplicated for months and the three copies drifted — a whole feature section survived only in copy 1 while the newest changelog was in copy 3. Nothing about a duplicated markdown file breaks a build, which is why it needs a test.',
    },
    {
        rule: 'E2E specs isolate their userData, or restore what they write to the real one',
        source: 'CLAUDE.md → Testing → userData isolation',
        status: 'guarded',
        guard: 'src/__tests__/e2e-state-isolation.test.ts',
        verifiedRedBy: 'add an un-isolated electron.launch — as a new top-level spec, in a subdirectory, default-importing `test`, alongside the fixture, or with userDataArg computed but never passed; also by restoring config before closing the app. All seven verified red. Re-proven 2026-09-21 after specs moved to launchApp: the same recipes written as un-isolated launchApp calls, plus the old electron.launch shape, all red.',
        defence: 'Enforced per LAUNCH, not per spec subject: every launch (launchApp, or a raw electron.launch) must carry the throwaway-profile switch, or its spec must be named in NEEDS_REAL_PROFILE (8 left, may only shrink). The behavioural half is e2e/global-profile-leak-check.ts, which fails the run if a profile is left on disk — source text cannot prove cleanup ran.',
    },
    {
        rule: 'Every E2E launch goes through launchApp, which takes the wall-clock mission scheduler out of play before any spec code runs; every spec takes the shared test whose teardown closes (and restores) what it launched, one app per test (no beforeAll/afterAll); no E2E file clears localStorage or calls removeItem',
        source: 'CLAUDE.md → Testing → E2E launches go through launchApp',
        status: 'guarded',
        guard: 'src/__tests__/e2e-launch-chokepoint.test.ts',
        verifiedRedBy: 'each red, one at a time (2026-09-21): a new spec importing `_electron` and calling its launch; the same aliased (`_electron as boot`) in a subdirectory; `_electron` imported into mcApp.ts; the quietMissionClock call commented out (first PASSED: the guard read comments), moved below the return, given `.catch(() => {})`, made `void`, put behind `if (...)` on its own line, behind a braceless `if` on the line before, inside `if { }` and inside `try { } catch { }` (the four review-found forms first PASSED); `lastCompletedOrFailedEveningDate` misspelled as a bracket write and as a dot write (the dot form first PASSED); a spec calling `localStorage.clear()`, one removing `mc-state-v5`, mcApp.ts removing STORAGE_KEY, `window.localStorage.clear()` in a subdirectory; a spec importing `{ test }`, `{ test as base }`, default `test` or `* as pw` from @playwright/test; `auto: true` dropped from the shared test. Delta re-review, each first PASSED: `if (isolated) return app;` above the call, the catch returning the app instead of rethrowing, `test.beforeAll` / `mcTest.afterAll` in a spec, `page.evaluate((k) => localStorage.removeItem(k), STORAGE_KEY)`, a helper re-exporting Playwright\'s `test`. Counterpart: a type-only import plus a comment naming localStorage.clear() stays GREEN.',
        defence: 'Source text cannot prove the app is clickable. e2e/mission-clock-independence.spec.ts is the behavioural half: it leaves a throwaway profile with a running mission, or with a mission window containing "now", and requires the next launch to take a click. E2E_SIMULATE_MISSION_WINDOW=1 puts every launch of a full run through the same failure first. The fixture restore was proven by mutation against the dev profile: a real-profile spec that throws mid-test, or hangs to its timeout, leaves the fields identical; the same throw with test from @playwright/test left them quieted. A mission the launch itself started (startedAt at or after launch) is recorded as not running, so it is not put back: proven with a 1.5s delay before the hop inside an open window (without the fix the test-started mission was restored), and pinned by src/__tests__/e2e-mission-clock.test.ts (red on `>=` flipped to `<` or weakened to `>`), which also pins seedFailingState refusing a non-throwaway page (red on the check flipped, removed, or real-profile launches registered as throwaway). Not covered, listed in missionClock.ts: no re-broadcast of the restore to the phone room, one extra SESSION_START per launch, and a killed run keeps "concluded today" until midnight.',
    },
    {
        rule: 'Nothing stops production code importing a test kit or a test library but a guard; a new kit is named *TestKit / *Fixtures and listed in TEST_SUPPORT',
        source: 'CLAUDE.md → Testing → Fixtures',
        status: 'guarded',
        guard: 'src/__tests__/test-kit-boundary.test.ts',
        verifiedRedBy: 'append to placement.ts, one at a time: `import { DOT } from \'./dragFixtures\'`, a re-export from \'../quiz/quizTestKit\', `import(\'./dragTestKit\')`, and `import { vi } from \'vitest\'` — each goes red naming the file and specifier; unlisted blocks/fooFixtures.ts and blocks/snakeFixture.ts go red too (proven 2026-09-18). Counterpart proof: a comment that names dragFixtures.ts without an import-shaped `from \'…\'` stays GREEN.',
        defence: 'Nothing else fails: a kit is not a *.test.* file, so tsc, lint and the build accept the import, and a kit\'s own `vitest` import is tree-shaken when its bindings go unused (vitest declares "sideEffects": false). The kit headers used to claim that import was a tripwire; a Vite build proved it is not. A kit that imports no test library is recognised only by its name or its TEST_SUPPORT entry.',
    },
    {
        rule: 'Every suite importing dragTestKit sets vi.setConfig({ testTimeout: CANVAS_SUITE_TIMEOUT_MS }) — its first test renders BlocksCanvas cold',
        source: 'CANVAS_SUITE_TIMEOUT_MS in src/mission-control/games/blocks/dragTestKit.ts (measurements: project journal, 2026-09-21)',
        status: 'guarded',
        guard: 'src/mission-control/games/blocks/dragTestKit.timeout.test.ts',
        verifiedRedBy: 'delete the vi.setConfig line from BlocksCanvas.lift.test.tsx — red naming that file (proven 2026-09-21); so do a kit suite in a subfolder importing \'../dragTestKit\', one importing it with double quotes, one importing \'./dragTestKit.ts\', a .spec.tsx suite, and a suite whose line sits inside a beforeAll, is commented out, or comes after a top-level it() (the beforeAll and after-it forms were each proven to leave the 5s default in place). The constant itself was proven wired in all seven suites by setting it to 1: all 45 tests timed out.',
        defence: 'Nothing else fails: a suite that forgets goes green alone and flakes only on a busy machine, where its first test pays jsdom\'s cold CSS parsing of the canvas\'s inline styles (up to 5.9s with three runs sharing the machine). Scope gap, by choice: the guard keys on importing the kit, not on rendering BlocksCanvas, so a suite that renders the canvas without the kit is not covered; none does today.',
    },

    // ── Manual ───────────────────────────────────────────────────────────────
    {
        rule: 'Each game directory follows the types/use[Game]Game/[Game]Canvas/[Game]GameOverlay/index shape',
        source: 'CLAUDE.md → Conventions → Game structure pattern',
        status: 'manual',
        defence: 'The four existing games diverge from the template in small, deliberate ways (fruits has fruitPhysics.ts, blocks has a grid split). A guard would mostly generate false positives.',
    },
    {
        rule: 'Game hooks use local useState only; integration via onClose(score)',
        source: 'CLAUDE.md → Conventions → Game state',
        status: 'manual',
        defence: 'Partially implied by the MC isolation guard (games cannot reach the parent app). Store access from a game would need an import-graph rule per game directory — worth adding if a game ever grows a store dependency.',
    },
    {
        rule: "TypeScript: no `any`, no `as unknown as X` laundering",
        source: "CLAUDE.md → Conventions → TypeScript",
        status: "guarded",
        guard: "src/__tests__/type-laundering-guard.test.ts",
        verifiedRedBy: "Two halves; 33 mutations, all proven 2026-09-21 by a harness that runs the guard's own sweep script (helpers/typeLaunderingSweep.cjs). Probes (sample code linted through the real config, as .ts and .tsx): delete the no-restricted-syntax block — the 15 laundering cases go red; narrow its selector to TSUnknownKeyword — the never/any/object cases (6); narrow it by location with `:not(:function *)` — the nested cases (4), or so it skips test callbacks — the `it(...)` case (2); set @typescript-eslint/no-explicit-any off — the `any` case (2); set @typescript-eslint/ban-types off — the `as {} as` case (2). Sweep (each linted file's resolved parser and rules compared with the probe's; the case names the files): an override turning laundering, or ban-types, off for **/*.test.ts(x) names every test file; one giving src/mission-control/**/*.tsx (excluding tests) its own selector names every such component; laundering off for src/mission-control/**/*.test.* names every Mission Control test; parser espree for e2e/** names every e2e file; a new top-level shared/ with the rule off for it names its file; a junction under src, or a link from src into electron, with the rule off under the link names the files seen through it. Ignore routes: e2e in ignorePatterns or src in .eslintignore reports every file under it; a new shared/ in .eslintignore, a top-level .shared/, a shared/.internal/, a src/node_modules/, a dot-folder under src and an ignored vendor/ whose TypeScript sits behind a link are each reported, as is an .mts file — while coverage/.tmp, an empty .vscode/, Playwright's artifacts folder and a dangling link (even one named stale.ts) fail nothing. Directives, read from the parser's own comments: inline rule config (bare, quoted or brace form) and block eslint-disable (bare, naming the rule, quoted, with a `*` or a multi-line reason, or after a glob string) are each reported. A --rule flag added to the lint script fails the pinned-command case. The seven-path version before the sweep stayed green under the two Mission Control overrides. History: the rule's first run on the real tree reported 38 sites in 12 files (2026-09-13).",
        defence: "Until 2026-09-13 this rule was listed as guarded by .eslintrc.cjs while only its `any` half had a rule; the registry only checks that a guard file exists, so even deleting the rule would not have shown. The selector is syntactic, so these slip past it: a value already typed unknown and cast once; `(v as unknown)! as X` (the non-null assertion sits between the casts); an alias for unknown (`type U = unknown; v as U as X`); a single `as never` (skillProgress.test.ts has one); a `launder<T>(v: unknown): T` helper. `v as {} as X` is left to @typescript-eslint/ban-types, which is probed and swept because typescript-eslint v8 removes that rule. The sweep reads directives the way ESLint 8.57 does (its directive pattern and ` -- reason` split, applied to the parser's comments), so an ESLint upgrade that changes directive syntax needs that mirrored again; the sweep script itself is plain CommonJS outside both lint and tsc, and the test shape-checks everything it reports. Nor does any of it make IPC input typed: Electron types ipcMain.handle arguments as `any`, so a single `arg as Foo` there is neither laundering nor explicit any, and validation at the handler is the only defence. Escape hatches, uncapped, as of 2026-09-21: 3 `eslint-disable-next-line no-restricted-syntax -- reason` (negative tests feeding a deliberately ill-typed value to a runtime guard: mcReducer.purity.test.ts, weather_security.test.ts ×2) and 30 no-explicit-any disables, 3 of them in production code (electron/api.ts, UpdateNotification.tsx ×2). A no-restricted-syntax disable silences every selector under that rule, so a restriction later added to it inherits the three exemptions.",
    },
    {
        rule: "TypeScript: strict",
        source: "CLAUDE.md → Conventions → TypeScript",
        status: "guarded",
        guard: "src/__tests__/typescript-strict-config.test.ts",
        verifiedRedBy: "Twelve mutations, each turning exactly one case red (proven 2026-09-21): `\"strictBuiltinIteratorReturn\": false` or `\"noCheck\": true` in tsconfig.json; electron/** or electron's tests added to its exclude, or e2e removed from its include (the compiled-file case names every dropped file); `// @ts-nocheck`, `// @TS-NOCHECK` or one spelled with a Kelvin sign (TypeScript lower-cases pragmas with Unicode rules) at the top of a production file; `\"strict\": true` deleted from tsconfig.node.json; and the tsc script changed to `tsc --strictNullChecks false`, to `npx tsc`, or to also compile a looser config (the pinned-command case). The pinned strict-flag list is compared with the installed compiler's own, so an upgrade that adds a flag fails too.",
        defence: "The tsc command is pinned (`tsc && tsc -p tsconfig.test.json && tsc -p tsconfig.node.json --composite false --noEmit` since 2026-09-23), not parsed: tsc accepts too many spellings to parse safely, so changing it means updating the configs this guard checks. It reads tsconfig.json, tsconfig.test.json and tsconfig.node.json through the compiler's own config parser, fails on noCheck, fails if any production source under src, electron or e2e, or any electron test, drops out of what tsconfig.json (the app config, free of test globals) compiles, and fails on a @ts-nocheck in any TypeScript file under those roots, tests included. tsconfig.node.json is compiled by its own step in the gate since 2026-09-23 (plain `tsc` does not build project references, so before that nothing compiled it); it stays in this guard's config list either way, so removing that step cannot also remove its strict checks. The root-config entry below owns that step.",
    },
    {
        rule: "TypeScript: strict — test files included",
        source: "CLAUDE.md → Conventions → TypeScript",
        status: "guarded",
        guard: "src/__tests__/typecheck-coverage.test.ts",
        verifiedRedBy: "Six mutations, each proven on its own (2026-09-23, re-run after the walk was rewritten): delete `\"exclude\": []` from tsconfig.test.json — typecheck-coverage's \"leaves no other TypeScript file unchecked\" goes red listing 112 files (109 src tests, the two __tests__ helpers and src/test/setup.ts); set scripts.tsc back to bare `tsc` — that case plus \"runs the app config and the test config\" go red, and so does typescript-strict-config's pinned-command case; `\"strict\": false` in tsconfig.test.json — typescript-strict-config's \"tsconfig.test.json turns strict mode on\" goes red; `// @ts-nocheck` atop a src test — its @ts-nocheck case goes red naming the file, and so does the same pragma in a UTF-16LE-with-BOM file, which the scan missed until it read through ts.sys.readFile (both proven 2026-09-23); a new top-level `shared/thing.ts` — the coverage case goes red naming it, which a fixed list of source roots would have missed.",
        defence: "Two guards, one question each. typecheck-coverage.test.ts parses the tsc script for the configs it runs and fails if any .ts(x) anywhere in the repo is outside all of them, with nothing excepted since 2026-09-23; typescript-strict-config.test.ts owns how strict those configs are and the @ts-nocheck scan. Until 2026-09-21 the gate compiled no src test: tsconfig.test.json inherited tsconfig.json's excludes and no script ran it. 22 strict-mode errors had piled up in 9 test files when the gap was found on 2026-09-13; PR 160 fixed 9 of them and PR 162 the other 13. PR 162 fixed 16 more that the count never included: 5 dead `import React` lines the test config's relaxed noUnusedLocals had hidden, 1 in e2e-mission-clock.test.ts (arrived with PR 164) and 10 in dealer.test.ts / placement.test.ts (arrived with the coherent-hand dealer) — both while it was in review, which is the drift rate the gate exists to stop. The two guards model the script differently — pinned there, parsed here — so a new tsc step (the root-config follow-up) must update typescript-strict-config's TSC_SCRIPT, while this one follows the script by itself. Two things it deliberately does not claim: a .d.ts file is in a config's file list but `skipLibCheck: true` means tsc reports nothing from inside it, so declaration files are left out of the walk rather than counted as checked; and UNCHECKED_BY_DESIGN, the list the root-config entry below owns, is empty since 2026-09-23. The coverage walk reads directory entries without following them: a dangling link names no file and is skipped (before that, a `src/stale-probe.ts` pointing nowhere failed two cases with ENOENT — proven 2026-09-23), and a linked directory is never descended into, so a junction back into the tree cannot loop.",
    },
    {
        rule: "TypeScript: strict — root config files included",
        source: "CLAUDE.md → Conventions → TypeScript",
        status: "guarded",
        guard: ["src/__tests__/typecheck-coverage.test.ts", "src/__tests__/typescript-strict-config.test.ts"],
        verifiedRedBy: "Each of these was proven on its own, in an isolated copy of the tree (2026-09-23) — no count here, because a count is one more thing to keep true. Drop the tsconfig.node.json step from scripts.tsc — typecheck-coverage's \"runs the root-config project\" goes red, \"leaves no other TypeScript file unchecked\" reports 3 files, and typescript-strict-config's pinned-command case goes red. Restore tsconfig.node.json's old two-file include — that coverage case reports 1 file, playwright.config.ts. Drop --noEmit or --composite false from scripts.tsc alone — only the pinned-command case goes red, because the per-step cases read TSC_SCRIPT, and the pin is what makes that constant the real command. Drop --noEmit from both the script and TSC_SCRIPT — \"compiles tsconfig.node.json with no emit and no build-info\" goes red on the emit half, and the real run then writes vite.config.js, vitest.config.js and playwright.config.js into the repo root (only .js while --composite false stands; the .d.ts too once it does not). Drop --composite false from both — the same case goes red on the build-info half, and the real run leaves tsconfig.node.tsbuildinfo there. Append --noCheck to both — \"compiles tsconfig.node.json with checking still on\" goes red; before that case existed this two-line edit turned the whole gate off with every guard green and `npm run tsc` exiting 0 on a real TS2322. Add --strict false to the app step in both — the same case goes red for tsconfig.json. Add --listFilesOnly or --showConfig to both — \"passes tsconfig.node.json no flag this guard cannot model\" goes red, and either flag really does make the step exit 0 with a TS2322 planted in playwright.config.ts. Append `|| true` to both — \"chains its steps with && and nothing else\" goes red, and the real gate then exits 0 on that same planted error. Strip target/lib/types from tsconfig.node.json — \"type-checks the root configs against Node, not a browser\" goes red, and `document.querySelector` in playwright.config.ts does compile clean without them (that case's first spelling read options.lib ?? [], which passes on a deleted lib; the mutation is what caught it). Refuse symlink creation in sourceFiles.test.ts while neutering entryResolves — the dangling-link case reports a real skip rather than the vacuous pass it gave under it.runIf, whose condition vitest reads at collection time, before beforeAll has run. The gate itself, end to end: `const mistyped: number = process.env.CI` appended to playwright.config.ts fails `npm run tsc` with TS2322, while the bare `tsc` that ran before this change exits 0 on the same file (first proven 2026-09-13 against the same step, re-proven 2026-09-23 against this script).",
        defence: "Two guards, split by question. typecheck-coverage.test.ts parses scripts.tsc and fails if any .ts(x) in the tree, root configs included, is outside every config it runs — UNCHECKED_BY_DESIGN is empty since 2026-09-23, and a line naming a file that does not exist is rejected too. typescript-strict-config.test.ts pins the command verbatim and checks each STEP's effective options (the config file's, with the step's flags over the top, which is the precedence tsc applies): no emit, no build-info, noCheck off, strict not opted back out of, only flags it can model, steps joined by && alone, and the root configs typed against Node rather than a browser. Both files are named above because a rename in either leaves half this rule unenforced. composite stays on in tsconfig.node.json because tsconfig.json lists the project under `references` — without it the gate's own first step fails with TS6306 — so the step passes --composite false instead, since composite forces incremental mode and would otherwise drop a .tsbuildinfo in the repo root. What this does not cover: nothing in the suite ever executes the gate — the emit and build-info case models tsc's option resolution rather than observing a run, so a future TypeScript that changed emit behaviour under --composite false would slip past until someone re-ran the recipe above. postcss.config.cjs and tailwind.config.js are JavaScript, which tsc reads only with allowJs, and `npm run build` still runs the app config alone."
    },
    {
        rule: "Discriminated unions over boolean-flag soup",
        source: "CLAUDE.md → Conventions → TypeScript",
        status: "manual",
        defence: "A design judgement with no syntactic signature: a guard cannot tell a bag of related booleans from independent ones. Reviewed case by case by the architect lens. Registered 2026-09-21, when the TypeScript line was split into one entry per clause, so that no clause of it goes uncounted.",
    },
    {
        rule: 'Production build injects a strict Content-Security-Policy',
        source: 'CLAUDE.md → Conventions → CSP',
        status: 'guarded',
        guard: 'electron/main_security.test.ts',
        verifiedRedBy: 'loosen the production CSP string in bootstrap()',
    },

    // ── Release ──────────────────────────────────────────────────────────────
    {
        rule: 'No package holds an admin Supabase key: electron-builder\'s beforePack hook (scripts/package-key-guard.js) reads every file it packs from dist/ and dist-electron/ under its appDir and refuses a service_role JWT or an sb_secret_ key (also split across joined literals, with escaped dots, or in UTF-16), printing at most 4 characters of it; it refuses a files list at either level that packs anything else or no folder, !! and .. patterns, extraResources/extraFiles, an empty build and a file too large to read; every packaging command (npm run build, npm run release, /release\'s publish) resolves through electron-builder\'s own parser and Packager to this hook; anything that tags or pushes runs the check first, and /release runs it before the QA pass and requires its success line. The guard is plain JavaScript, neither type-checked nor linted (like scripts/clean-tests.js); only its exports are pinned to its .d.ts',
        source: 'CLAUDE.md → Git & release',
        status: 'guarded',
        guard: ['src/__tests__/package-key-guard.test.ts', 'src/__tests__/package-key-guard-detection.test.ts', 'src/__tests__/package-key-guard-wiring.test.ts'],
        verifiedRedBy: "proven 2026-10-04, each mutation alone, then restored. Round 1: against a stub that detected nothing, with no hook in electron-builder.json5, 18 of 25 red on their own assertions; then the hook line removed, a \"build\" key in package.json (electron-builder reads it before the .json5), --prepackaged on the publish command, --config in npm run build, \"public\" in files, win.extraResources, a non-overlapping or \\b-anchored JWT matcher, sb_secret_ detection dropped, the whole key printed, dist/ not scanned, an empty build passing, the sb_secret_ body rule dropped, the CLI exiting 0 and the hook ignoring files were each red. The pre-flight check moved below ## Release first stayed GREEN (the frontmatter's allowed-tools names both the build and the check), so that case reads the Pre-flight section only. Correction from the PR 190 review: round 1 also recorded -c.beforePack=null as a skip; it is not (electron-builder receives the string \"null\" and fails to load it), and the flag list it was caught by missed the real skips. Round 2 (PR 190 review): 25 of 67 red against the round-1 code with stubbed new exports, each on its own assertion; then 47 mutations, all red: npm run release back to tag-first, version-tag without the check, the check joined with ;, no rebuild after the bump — the order case; --no-c.beforePack, -c.beforePack=0 (both silent skips: false and 0 reach the Packager), -c.beforePack=null (a crash), --prepackaged, -wc other.yml, --projectDir — the positive per-command cases, through electron-builder's parser and Packager; the hook line removed, a package.json build key, public in files, win.extraResources — 4 wiring cases each; the check after the QA pass, below ## Release, or its success line not required — the pre-flight case; the platform level not read — 3; the no-folder rule dropped — the no-list and only-exclusions cases; !! and .. accepted — 2; extraResources/extraFiles unchecked — 4; projectDir scanned instead of appDir — 1; a file root read as absent — 20; the hook ignoring files — 14; joined literals, escaped dots or UTF-16 not read — 3, 3, 2; the size limit ignored — 1; any role counted as admin — 12 (the no-false-positive cases among them); only HS256 headers read — the ES256 and RS256 cases; .map files skipped — 1; the round-1 detection mutations again — 2, 2, 3, 2, 16, 3, 2; the legacy anon key recommended, no revoke/withdraw guidance, only .env named — the message cases; the CLI matched by the path as given — the extensionless case; invokedDirectly without real paths — its case; the CLI exiting 0, or printing no success line — 3 and 1; an export missing from the .d.ts, or added to the .js only — the export-sync case. End to end in a worktree with a scratch .env of synthetic keys: `npx electron-builder --publish never --dir` exits 1 on a service_role build naming dist-electron/main.js, with no 6-character run of the key's secret part in its output; exits 1 on that build after .env was switched to anon without a rebuild; exits 0 and packs win-unpacked on an anon build.",
        defence: 'Not covered: a key encoded beyond these forms (base64 of the whole key, an inline base64 source map, a compressed file); an admin JWT whose role is not service_role; an electron-builder run typed by hand with a flag that unsets the hook, swaps the config or the project, or packs a prepackaged app (only npm scripts and release.md are pinned); files electron-builder adds itself (package.json, production node_modules). It does not read .env by design: what ships is the build. The .js is not type-checked or linted; the behavioural suites are its only check.',
    },
];

const GUARDED_STATUSES: Status[] = ['guarded', 'ratcheted'];

/** Normalizes `guard` so both checks below see the same shape. An empty array is
 *  "no guard named" — test the length, never the truthiness of `[]`. */
function guardFiles(rule: Rule): string[] {
    if (!rule.guard) return [];
    return Array.isArray(rule.guard) ? rule.guard : [rule.guard];
}

describe('rule registry', () => {
    it('names a guard file for every guarded or ratcheted rule', () => {
        const missing = REGISTRY
            .filter(r => GUARDED_STATUSES.includes(r.status) && guardFiles(r).length === 0)
            .map(r => r.rule);

        expect(missing, `status says enforced but no guard file is named:\n  ${missing.join('\n  ')}`).toEqual([]);
    });

    it('points every guard at a file that actually exists', () => {
        const broken = REGISTRY
            .flatMap(r => guardFiles(r).map(guard => ({ rule: r.rule, guard })))
            .filter(({ guard }) => !existsSync(join(repoRoot, guard)))
            .map(({ rule, guard }) => `  ${rule}\n    → missing: ${guard}`);

        expect(
            broken,
            `Registry points at guard file(s) that do not exist. A guard that was renamed or\n` +
            `deleted leaves the rule silently unenforced — the exact failure this registry exists\n` +
            `to prevent.\n\n${broken.join('\n')}`
        ).toEqual([]);
    });

    it('explains what defends every rule that has no guard', () => {
        const unexplained = REGISTRY
            .filter(r => !GUARDED_STATUSES.includes(r.status) && !r.defence)
            .map(r => r.rule);

        expect(
            unexplained,
            `manual/unguardable rules must say what defends them instead — otherwise the status\n` +
            `is just a shrug:\n  ${unexplained.join('\n  ')}`
        ).toEqual([]);
    });

    it('records how each guard was proven to fail', () => {
        // A guard nobody has ever seen fail may not be capable of failing.
        const unverified = REGISTRY
            .filter(r => GUARDED_STATUSES.includes(r.status) && !r.verifiedRedBy)
            .map(r => r.rule);

        expect(
            unverified,
            `Guarded rule(s) with no recorded way to make the guard go red.\n` +
            `Break the rule locally, watch the test fail, then record the recipe here:\n  ${unverified.join('\n  ')}`
        ).toEqual([]);
    });

    it('anchors every CLAUDE.md source to a section that still exists', () => {
        // `source` is prose, and a section renamed or moved in CLAUDE.md used to
        // leave its anchors dangling with nothing noticing. Only the `## `
        // section segment is validated — deeper segments name bold labels or
        // checklist numbers, and matching those is exactly the fragile prose
        // diff this registry avoids.
        const sections = new Set(
            readFileSync(join(repoRoot, 'CLAUDE.md'), 'utf8')
                .split('\n')
                .filter(line => line.startsWith('## '))
                .map(line => line.slice(3).trim())
        );

        const dangling = REGISTRY
            .filter(r => r.source.startsWith('CLAUDE.md → '))
            .map(r => ({ rule: r.rule, section: r.source.split(' → ')[1] }))
            .filter(({ section }) => !sections.has(section))
            .map(({ rule, section }) => `  ${rule}\n    → no "## ${section}" in CLAUDE.md`);

        expect(
            dangling,
            `source anchor(s) point at CLAUDE.md sections that do not exist:\n${dangling.join('\n')}`
        ).toEqual([]);
    });

    it('does not let the unenforced share of the rulebook grow silently', () => {
        // Not a quality bar — a tripwire. Adding a rule without a guard is
        // allowed, but it has to be a deliberate edit to this number.
        const unenforced = REGISTRY.filter(r => r.status === 'manual' || r.status === 'unguardable');
        // Cap was 7 from 2026-09-21, when the TypeScript line was split into one
        // entry per clause: the test-files clause closed on 2026-09-22 and its slot
        // was immediately taken by the root-config clause it had been hiding. That
        // clause closed on 2026-09-23 — npm run tsc now compiles vite.config.ts,
        // vitest.config.ts and playwright.config.ts — so the cap is 6.
        // 2026-10-04: the infinite-animation rule (Performance → 3) got a guard,
        // the infinite-animation registry, which leaves 5 unenforced: the cap is 5.

        expect(
            unenforced.length,
            `${unenforced.length} of ${REGISTRY.length} rules have no automated guard:\n  ` +
            unenforced.map(r => r.rule).join('\n  ') +
            `\n\nIf you added a rule without a guard, raise this number deliberately.`
        ).toBeLessThanOrEqual(5);
    });

    it('covers a meaningful share of the rulebook', () => {
        expect(REGISTRY.length).toBeGreaterThanOrEqual(18);
    });
});
