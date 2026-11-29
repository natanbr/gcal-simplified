# Phone-only manual mission starts

Requested by the owner on 2026-11-10. Automatic scheduled starts remain enabled
(confirmed in chat). Implementation branch in both repositories:
`codex/phone-mission-starts`.

## Problem and required behavior

The child can use MC Settings' Start buttons after a failed mission ends to create
a fresh paid attempt. The parent must decide when another attempt is available.

- Remove manual Morning and Evening Start controls from desktop MC Settings.
- Keep morning/evening scheduled starts, including the existing occurrence,
  resume, missed-window and one-running-mission protections.
- Keep manual starts on the paired phone, outside scheduled windows as well as
  inside them. A completed, failed or stopped attempt must not impose a daily
  limit: the parent can start another session of either phase the same day.
- Only one mission can run at a time. A new start must not replace a running one.
- The phone can reset only the checklist or deliberately restart the running
  session with a fresh checklist and timer. Restart requires confirmation.
- A retry preserves the miss already charged. It resets attempt-specific state;
  completion follows the existing bonus and one-step shield recovery rules.
- Controls must explain repeat starts and unavailable actions. Session start,
  stop, reset and restart
  controls send no actions while the phone is disconnected or waiting on a
  session command; existing task, timer and whining controls keep their behavior.
- Desktop gestures must not start, stop or reset a mission. Extend the existing
  action-literal structural guard rather than adding a new authorization protocol.

## Architecture decision

The desktop reducer already permits repeated phone starts without a per-day gate.
The phone's prior Done Today badge described failed attempts as done too, which
made the available repeat start unclear. Reuse SET_ACTIVE_MISSION for idle starts,
RESET_MISSION for checklist resets and RESET_MISSION_WITH_TIMER for running
restarts. Preserve the signed transport and the existing remote action allowlist.
No new persistent state, timers, IPC channels or scheduler changes were needed for this first change (the follow-ups below added three fields, `startsAtChangedAt`, `retimeCoversDay` and `savedIntoWindows`, and a read in `occurrenceHandled`).

Desktop start-time editing remains in MC Settings. Changing a running mission's
start time can end it, as specified before this feature; this change removes the
manual restart path, not all access to scheduling settings.

## Status of the two repositories

- Desktop (this change): the Settings Start buttons are removed, the structural
  guard pins every sender of SET_ACTIVE_MISSION, and phone starts keep working
  with the phone on mc-remote main.
- Phone: [mc-remote #6](https://github.com/natanbr/mc-remote/pull/6) is **not yet
  merged**. It adds the confirmed Restart session button, the repeat-start labels
  and the disabled controls. Until it is merged the full Reset
  (RESET_MISSION_WITH_TIMER) stays allowlisted with no sender, and
  `useRemoteControl.drift.test.ts` is unchanged from main (mc-remote 7372b89).
  Update the drift test's captured list in the same change that merges the phone.

## Known gap (closed 2026-11-13)

Closed by the owner's decision of 2026-11-13: a Settings save that moves a phase
which already ran never starts it again as a fresh attempt. The save is stamped
on the mission (`startsAtChangedAt`) when the run covered its occurrence at the
old time (it was running, ran at or after the old start, concluded, or an earlier
save kept it: `saveKeepsRun`). The scheduler then counts as run the occurrence of
the run's day and the next one when the run is nearer its start than the window
before it (`store/occurrenceHandled.ts`): a 23:30 evening moved at 23:50 to 00:10
starts nothing that night. A phone run that ended before the old window covers
nothing, so the moved window still starts. Pinned by the
`useMissionScheduler.settings-retime*` tests and `store/occurrenceHandled.test.ts`.
Known gap: the rule weighs the run's last activity, not when the save was made, so
a move made hours after the run to a time early the next day is weighed the same
way (an evening missed at 00:30, moved at 08:00 to 08:30, skips that 08:30); the
phone can start it. Since 2026-11-29 the save says so in the log (see "A save that
holds back the next occurrence says so", below). The save still ends a running
mission with no miss (PR 170, open). What it was:

Saving a new start time in MC Settings while a mission runs ends the run with no
outcome and stamps `lastActiveAt` before the new time. The scheduler then reads
the occurrence at the new time as not run and starts a fresh attempt with a full
timer. It can be repeated, so a child can dodge a miss. Past midnight, after a
miss in an overnight phase, a save that moves the start time to just after
midnight can pull the next day's occurrence forward the same way. After a miss is logged, a
same-day change of the start time starts nothing, because the scheduler reads
`lastCompletedOrFailed*Date`; `useRemoteControl.start.test.tsx` pins that. So
"only the phone starts a retry" holds for desktop gestures, not for this path.

## A Settings save as a start on demand (closed 2026-11-15)

Owner-approved follow-up. A mission that had not run could be started from MC
Settings: save its start time as a minute ago, or lengthen its duration so a
window that closed unseen opened again. The scheduler found the window open and
its occurrence unrun, and started it with a full timer, a desktop-started mission.

Now a save that moves a start time or changes a length records the window it
opens, one that was not open at that start before, by its start
(`savedIntoWindows`, written only by `stampMissionActivity`), and
`occurrenceHandled` counts exactly the window that starts there as handled (an
entry in the future is ignored until the clock reaches it). The entry records no
run, so `saveKeepsRun` reads `ranOrConcluded`, never `occurrenceHandled`: otherwise
a second save moving the start ahead would count the first as a run and the whole
day would start nothing. The phone start path (SET_ACTIVE_MISSION through
REMOTE_ALLOWED_ACTIONS) is unchanged, and a start still ahead at the save stays
automatic. Nothing else is covered: a later day starts as normal, an earlier closed
window keeps its "skipped" line, and a window already open and pending (behind
another running mission) that is only lengthened still starts.

### How the stamps work (reference)

Three fields on the mission, each written only by `stampMissionActivity`
(`store/missionActivity.ts`) in the save's own reducer pass, at the action's
instant, and never cleared (`freshAttempt`, `store/missionAttempt.ts`, must not
touch them). `activity-stamp-boundary.test.ts` reads the TypeScript parser, so
shorthand, any assignment operator, `delete` and array mutators count as writes;
aliases, `Object.assign` and `Object.defineProperty` are not followed.

- `startsAtChangedAt`: the save's time, or the last activity if that is later (a
  clock set back). A later move for the same run keeps an older stamp of it
  (written over by a move made with the clock ahead, the stamp was in the future
  and the window it covered started once the clock was put right).
- `retimeCoversDay`: the occurrence ahead that the same save covers, a day or null
  for none, decided at the save and stored beside the stamp: the next occurrence
  when the run is nearer its start than the end of the window before it, in real
  time, that window as long as the run was (`baseDurationMins`, which Settings
  never changes), through `retimeAheadDay`. A later move for the same run that
  leaves the occurrence ahead at the same instant keeps that decision
  (`aheadDecision`: on the spring-forward night 02:40, which does not exist, is
  read as 03:40, and deciding again on a move from one to the other uncovered
  it). A stamp saved by PR 207, which stored no decision, is decided once at load
  as PR 207 read it (the window behind as long as the mission is in the loaded
  settings). A run's stored length is read by `isRunLengthMins` (at least one
  second in whole seconds, under a day): a one-second run stores a hair under
  1/60 min, and above zero alone let 5e-324 work the +/- cap from an empty run.
- `savedIntoWindows`: one entry per window a save opened (`{ savedAt, windowStart }`,
  `openedStamp`), and `savedIntoItsWindow` covers exactly the window that starts
  there. Each window keeps its own entry with its earliest save, which no later
  save replaces (taking the later one, a reopening under a clock running ahead put
  the entry in the future). A mission keeps every window of the four latest local
  days that have one (`KEPT_DAYS`, `keptWindows`), 64 at most (`MAX_KEPT_WINDOWS`,
  the latest to start, for a damaged profile), and always the window a save just
  opened. The scheduler's look-back reaches two local days, so a launch or a wake
  writes no "skipped" line for a window a save explained (shortening it after the
  save, covering the next day's window at the same start, or eight saves in one day
  and a ninth window the next, each did). Kept by a count of eight, eight saves in
  a day pushed out a window the look-back asks about; kept by an age, a clock
  running a week ahead measured it wrong.

`occurrenceHandled` reads no window's length, only where occurrences start: read
with the length of the moment, a length save the minute before a start the retime
rule held back released it (a fresh full-timer attempt after a miss), and one that
shortened a window held back a start that was due.

Hydration keeps each stamp only in the form the writer produces. Every instant
(`lastActiveAt`, `startsAtChangedAt`, both instants of an entry) is kept only in
the exact form `toISOString` writes (`isPastInstant`, `useMCStore.tsx`):
`Date.parse` rolls '2026-02-30' over to 2 March and reads other shapes too. An
entry is kept only when both instants are past and the window starts at or before
the save, then as the writer keeps them (`keptWindows`: a profile of 10,000
entries loads as 64). `baseDurationMins` is kept as a run length
(`isRunLengthMins`). The run's day (`occurrenceDate`) is kept by its shape
(`isDateKey`): dropped, a damaged day dated the outcome by the calendar, and a
phone start at 00:30 for the 19:00 evening marked that day's evening done before
it ran. `retimeCoversDay` is kept only beside a stamp: a real day (`isCalendarDay`,
by round trip) or null; an absent one (PR 207 stored none) is decided once as PR
207 read it, so a relaunch inside the window starts nothing after the upgrade too;
anything else is damage and reads as null, no day ahead (the scheduled start goes
ahead).

### A skip through Settings costs the child nothing

The covered window, or the occurrence the retime rule holds back, starts nothing,
charges no miss, moves no shield and gets no "skipped" line. The save's own log
line is its trace (below), with the exceptions listed in the known gaps.

### Known gaps, each an owner decision

The rule is no start into the past, not no start from Settings. Most were found
reviewing PR 209.

- A start saved one minute ahead still starts a minute later, with a full timer
  (a time still ahead stays automatic by design).
- Moving an open window that waits behind another running mission to a different
  open start is recorded, so the scheduler never starts it (the phone can).
- A save that ends the RUNNING mission (a new start time for it) lets the other
  phase's window, open and waiting behind it, start at once (pinned in
  `useMissionScheduler.no-start-on-demand.coverage.test.tsx`). It writes only the
  "ended" line (with the retime line folded in for that mission), so a window the
  same save opened for the other phase has no line of its own (the running mission
  can be a phone start outside its own window, so the windows need not overlap).
- A clock moved backward past a save's time releases the window it covered (an
  entry in the future is ignored until the clock reaches it), and a restart while
  the clock is still behind makes that permanent: hydration drops an entry in the
  future, so the window stays released once the clock is put right. Only the save
  made under the wrong clock: a later save made with the clock ahead keeps an
  earlier save's coverage. The retime line inherits this.
- The first start move on the spring-forward night onto another name of the same
  instant (03:40 to 02:40) can change whether that occurrence is handled, as the
  same-instant keep needs a decision to keep (PR 207 did the same).
- After the clock is set back, a new run whose activity is older than an earlier
  save's stamp is read as the run that save kept and inherits its covered day.
- A mission whose last run predates `baseDurationMins` (v0.0.45) and has not run
  since weighs the window behind with the length of the moment, so a length save
  between two moves can still change what the second decides.
- A covered window pushed out of the kept days (four local days, 64 entries) is
  covered no more: 64 distinct starts saved in one day and a length-only save the
  next day push out a window the look-back still asks about, and a launch writes
  its "skipped" line (a log line only); saves that open windows on four or more
  later days under a clock days ahead push out an earlier covered window that is
  still valid, as the four days are those in the list, not the real clock's
  (Monday 07:00 covered, saves on the 17th to the 20th under a clock ahead, the
  clock put back at Monday 07:01, a relaunch: a scheduler start).
- A save made once the clock is right does not always replace a stamp left in the
  future, as `saveKeepsRun` refuses before `movedStamp` compares them (the 06:00
  morning stopped at 06:10, moved to 07:00 under a clock reading tomorrow 06:15,
  then today at 06:20 to 07:10: 07:10 reads unhandled despite the run).
- The retime line keeps the first save's start time: a later move to another time
  on the same covered day writes no second line, so the log names the start time of
  the save that decided the day.

### Log lines a save writes

One entry per save: `createLogEntry` returns one entry per action, so a second
line is folded into the first after " — ". Each is built from the state the
reducer produces and never decides again.

- A window the save opened that no run handled (owner decision 2026-11-16,
  `store/savedIntoWindowLog.ts`): "⏭️ Evening mission not started: its 19:00
  window was open when Settings was saved (start it from the phone)", and "Morning
  and evening missions not started: their windows were open when Settings was
  saved (start them from the phone)" when both. It asks the stamp's own question
  (`openedWindow`, `store/missionActivity.ts`, with the same missions, settings and
  instant), never the stored list, which a save covering a window again can leave
  unchanged (06:59, then 07:01, then 06:59 at one instant wrote no line), and it
  leaves out a mission that already ran in that window (`ranOrConcluded`, read
  after the save: a completed or missed evening that is only lengthened, or a start
  moved onto a run the retime rule counts, was not "not started").
- An occurrence the retime rule holds back (owner decision 2026-11-29, below).
- A running mission the save ended (PR 170): "⏹️ Evening mission ended: its start
  time was changed in Settings".

A save that cannot open a window costs no reducer pass. One that may costs one
speculative pass to decide, shared by both lines, and a written line a second for
its balance snapshot.

Pinned by `useMissionScheduler.no-start-on-demand*.test.tsx`,
`useMissionScheduler.saved-window-kept.test.tsx`, `store/saveIntoWindow.test.ts`,
`store/occurrenceHandled.test.ts`, `store/__tests__/settings-covers-window-log*.test.tsx`,
`persistence-time.test.ts`, `persistence-saved-windows.test.ts`,
`activity-stamp-boundary.test.ts` and `src/__tests__/settings-fixture-clock-boundary.test.ts`
(no fixture saves at the test's own clock; a spread after the `timestamp` is
refused, since it can set the timestamp back to undefined).

## A length-only save changed which window starts (fixed 2026-11-27)

Found reviewing PR 209. Two decisions were read with the mission's length at the
time of reading: the retime rule's occurrence ahead (nearer its start than the
end of the window behind it, which is as long as the mission) and whether a save
was made before the window it covered closed. So a later save that changed only
the length changed them: an evening missed at 19:30 and moved at 06:20 to 06:40
(held back, rightly) was released by lengthening it at 06:39, a fresh full-timer
attempt after the miss; and shortening a 120-min evening the phone stopped at
19:01 held back the 06:40 start that was due. Both are now decided at the save
and stored, `retimeCoversDay` beside `startsAtChangedAt` and the opened window's
start in `savedIntoWindows`, and `occurrenceHandled` reads no length. Pinned by
`store/occurrenceHandled.duration-save.test.ts`,
`hooks/useMissionScheduler.duration-save.test.tsx` and the property test
`store/occurrenceHandled.duration-property.test.ts`.

The same review found a covered window reported missed: a wake after a save
that shortened the covered window, or after a save that covered the next day's
window at the same start (the only stamp was overwritten), wrote a "skipped"
line beside the save's "not started" line. Each opened window now keeps its own
entry, with its earliest save, and a mission keeps those of its four latest days;
pinned by `hooks/useMissionScheduler.saved-window-kept.test.tsx` and
`store/saveIntoWindow.test.ts`.

The second review round (2026-11-27) found five more. A later start move onto
the same instant (02:40 and 03:40 on the spring-forward night) cleared what the
first had covered, and a length save between two moves changed what the second
decided: the window behind is now as long as the run was (`baseDurationMins`),
and a move onto the same instant keeps the decision. A profile saved by PR 207
has the stamp and no decision, so load decides it once. Covered windows were
kept by age, from a save a fast clock could misdate: a mission kept the
eight that start latest (by day since the third round), and hydration applies
the same rule. A window opened
again took its later save; it keeps its earliest. And the log line read the
covered window off the list, which a save covering it again leaves unchanged; it
now asks `openedWindow`, as the stamp does.

The third round (2026-11-28) found five more and a weak test. A later start
move made with the clock ahead wrote a stamp in the future over the first
save's, so the covered window started once the clock was put right: the older
stamp of the same run now stays. Kept by a count of eight, eight saves in a day
and a ninth window the next pushed out a window the look-back still asks
about: a mission now keeps every window of its four latest local days, 64 at
most. A PR 207 stamp is decided as PR 207 read it (the length in the profile).
A one-second run's own length read as invalid; a run's length is now any real
length under a day. A stored decision on an impossible day was kept; it must be
a real day beside a stamp. And the property file gained two fixed cases of the
nearness. Pinned by `store/occurrenceHandled.retime-clock-ahead.test.ts`,
`store/saveIntoWindow.test.ts`, `hooks/useMissionScheduler.saved-window-kept.test.tsx`,
`store/persistence-saved-windows.test.ts`, `store/persistence-retime-decision.test.ts`,
`store/occurrenceHandled.duration-save.test.ts` and the property file.

The final round (2026-11-28) fixed four things the third introduced. The round
trip also dropped a damaged run day, and the outcome fell back to the calendar:
a phone start at 00:30 for the 19:00 evening (yesterday's, made up) marked that
day's evening done before it ran; a run's day is kept by its shape again, and
the round trip is for the stored decision only. A decision present but
unreadable was decided again like an absent one, with the length in the
profile, and held back a start that was due; only an absent one is PR 207's,
anything else reads as none. A run's length above zero let 5e-324 work the +/-
cap from an empty run; it must be at least one second. And the 10,000-entry
load was timed with the faked clock; it uses the real one. Pinned by
`store/persistence-run-fields.test.ts`, `store/persistence-retime-decision.test.ts`,
`store/hhmm.test.ts` and `store/persistence-saved-windows.test.ts`.

## A save that holds back the next occurrence says so (owner decision 2026-11-29)

The independent review of the final head of PR 209 found that the retime rule
(2026-11-13) skips the next occurrence silently: the evening runs at 19:00 and is
completed, and at 20:00 the child saves its start as 06:00. The run covers the
next day's 06:00 (it is nearer it than the window before), so that evening starts
nothing, charges no miss and gets no "skipped" line, with no trace of why. The
owner decided (option a) that the rule stays and the save says so.

A Settings save that moves a start time after the mission ran says so when the
retime rule then holds back the occurrence ahead, in one line: "⏭️ Evening mission
will not start its 06:00 window on 2 Dec: Settings moved its start after it ran
(start it from the phone)", attributed 👤. When the save holds back both phases, one
line names each window and day ("Morning and evening missions will not start their
windows (morning 06:15 on 2 Dec, evening 06:00 on 2 Dec): Settings moved their
starts after they ran (start them from the phone)").
`store/retimeCoverLog.ts` writes it when three things hold: the covered day the
save leaves in force (`retimeCoversDay`) was not in force before it; that
occurrence has not closed at the save (one that closed could not have started at
its new time); and no run handled it (not the run's own day, which a move later
the same day covers, and no outcome or run in it: `runHandled`, the scheduler's own
answer without the save). It reads the stored decision from the state the reducer
produces and never decides the day again, so the line and the scheduler cannot
disagree.

- A later move to another time on the same covered day writes nothing more (the
  log keeps the first save's start time, a known gap above); a new run after the
  stamp is a new decision and writes again.
- The same-night move (a 23:30 evening moved at 23:50 to 00:10) names the window by
  the day it starts on, "on 2 Dec".
- A save that also ends the running mission folds this line into the "ended" line
  (`withRetimeCover`); a save that opens a window for the other phase folds it into
  the "not started" line.
- The scheduling rule is unchanged: the held-back occurrence still starts nothing
  and charges no miss; the phone can start it.
- Cost: the retime check takes no reducer pass unless a save moves the start time
  of a mission that has run; the decision pass is shared with the "not started"
  line, so a written line takes two passes. A save that can neither open a window
  nor move such a start time costs none.

Pinned by `store/__tests__/settings-retime-log.test.tsx` (the line, the folds, the
nothing-written rows, reducer-spy pass counts),
`useMissionScheduler.settings-retime-log.test.tsx` (the real scheduler: the line at
the save, the 2nd starts nothing, the 3rd starts, a relaunch),
`store/retimeCoverLog.property.test.ts` (over random histories, no save holds an
occurrence back without a line naming it) and `retime-cover-log-boundary.test.ts`
(no reducer case but `SET_SETTINGS` moves a start time, `createLogEntry` asks for
the line, the line never decides the day again).

## Verification and handoff

Status: development and independent architecture, QA, security and UI review
complete for the desktop change; the review follow-ups of 2026-11-13 and of PR
209 (2026-11-27: the length-only save, a covered window reported missed, two
saves at one instant, strict stamp hydration, the fixture-clock guard's holes,
the log wording and known gaps) are in, and so is its second round (a later
start move onto the same instant, the upgrade from PR 207, the count of covered
windows, the earliest save, the log line's question, the property and the
fixture-clock guard) and its third (a clock-ahead move, covered windows by day,
the upgrade as PR 207 read it, a one-second run's length, an impossible stored
day, the nearness pinned) and its final round (a damaged run day, a damaged
stored decision, a run length under a second, the load timing), and so is the line of 2026-11-29 (a save that
holds back the next occurrence says so; the scheduling rule is unchanged); the PR 209 follow-up awaits its own
review. No merge or production release. The phone change is mc-remote #6, not yet merged.

- Desktop: component and structural tests must fail with the old Start controls;
  remote lifecycle tests must prove repeat starts and overlap refusal, a relaunch
  inside the open window after a logged miss, and a later start time after one,
  each with a control that does start without the logged outcome.
- Phone: test repeat eligibility after outcomes, disconnection/pending state and
  the restart confirmation/action contract.
- Run desktop unit suite, lint, complete typecheck and rebuilt isolated E2E;
  run phone tests, lint and build. Verify the actual UI before handoff.
- Branch in both repositories: `codex/phone-mission-starts`. Desktop base:
  `5686470` (latest main checked again before commit).
- Desktop at the first review: all **2,977 tests in 250 files**, lint and full
  `npm run tsc` passed. All **34 rebuilt isolated Electron E2E tests passed**
  (13.7 minutes). The eight Google-authenticated calendar specs that use the real
  household profile are excluded from that run.
- Desktop after the 2026-11-13 review follow-up: **2,984 tests in 250 files** (2,982
  passed, 2 skipped; three load-sensitive cases failed once in the full run and
  passed when re-run alone), lint and full `npm run tsc` clean, and
  `e2e/mc-settings.spec.ts` passed 5 of 5 on a rebuilt app.
- Desktop after the PR 209 review follow-up (2026-11-27): **3,214 tests in 268
  files** (3,212 passed, 2 skipped), lint and full `npm run tsc` clean. E2E not
  re-run for this follow-up (no Electron or E2E change; QA step 3.5.11b is new).
  The later rounds and the 2026-11-29 line (QA step 3.5.11c is new) are not counted
  here: their unit-suite results are on the PR's checks.
- Phone: **114 tests**, lint and production build/typecheck passed. The final
  diff also passes the whitespace check. Vercel's PR preview check passed.
- Interactive phone review at 390 x 844: repeat morning/evening starts, restart
  Cancel (no action), confirmed restart (one full-reset action), and disconnected
  and pending controls verified on real components with synthetic state only.
  The temporary fixture server was stopped afterwards.
- Review finding fixed: Stop has a separate eligibility rule, preserving its
  supported recovery of an active card when the global phase is none. Reset and
  restart retain their stricter running-phase checks.
- Desktop screenshot: `phone-only-start-settings.png` in the E2E Settings test's
  results. Both sections retain schedule fields without Start controls.
- No production deployment, release or merge was performed. The phone's Vercel
  preview is automatic PR infrastructure. Both PRs are for owner review.
