// The capsule quiz through the real overlay: the hook, the quiz card and the rules wired as the game wires
// them (upgradeVerdict, finishUpgradeQuiz, the hint lines, the last miss's longer reveal). Only the render
// module (jsdom has no canvas), rAF, the clock and setTimeout are fake; the stub engine asks "1 + 1 = ?".
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { stubEngine } from '../quiz/quizTestKit';
import type { Atlas } from './render/atlas';
import { forgetGameAssets } from './render/assets';
import type { Background } from './render/background';
import type { World } from './types';
import { InvadersGameOverlay } from './InvadersGameOverlay';
import { capsuleOnShip, fakeRenderer, installFrameClock, type FakeRenderer, type FrameClock } from './__tests__/gameHarness';

const mocks = vi.hoisted(() => ({ loadAtlas: vi.fn(), createBackground: vi.fn(), createRenderer: vi.fn() }));
vi.mock('./render/atlas', async importOriginal => ({
    ...(await importOriginal<typeof import('./render/atlas')>()),
    loadAtlas: mocks.loadAtlas,
}));
vi.mock('./render/background', () => ({ createBackground: mocks.createBackground }));
vi.mock('./render/renderer', () => ({ createRenderer: mocks.createRenderer }));
vi.mock('../quiz/Fireworks', () => ({ Fireworks: () => null }));

// QuizBatchOverlay.tsx's dwells, and the overlay's LAST_MISS_REVEAL_MS.
const RIGHT_DWELL_MS = 600;
const REVEAL_MS = 1800;
const RESULT_MS = 1200;
const LAST_MISS_REVEAL_MS = 3000;
/** The line under the title while 3 right can still add a card: the base loadout's two path cards. */
const CARDS = '3 right: Drill Shot or Rockets too!';

let clock: FrameClock;
let renderer: FakeRenderer;

beforeEach(() => {
    forgetGameAssets();
    clock = installFrameClock();
    renderer = fakeRenderer();
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(900);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(600);
    const atlas = (scale: number): Atlas => ({ image: document.createElement('canvas'), scale, frames: new Map() });
    const background: Background = { base: { image: document.createElement('canvas'), sw: 2, sh: 800, speed: 0 }, layers: [] };
    mocks.loadAtlas.mockImplementation((scale: number) => Promise.resolve(atlas(scale)));
    mocks.createBackground.mockReturnValue(background);
    mocks.createRenderer.mockReturnValue(renderer);
});
afterEach(() => {
    vi.useRealTimers();
    clock.restore();
    vi.restoreAllMocks();
});

/** The world the overlay is drawing (every draw is handed the live world). */
function drawnWorld(): World {
    const calls = renderer.render.mock.calls;
    if (calls.length === 0) throw new Error('nothing drawn yet');
    return calls[calls.length - 1][0];
}

/** A game at L1 with the base loadout, its first capsule (the Power Cannon +1) just caught: question 1 is up. */
async function catchCapsule() {
    const engine = stubEngine();
    render(<InvadersGameOverlay open onClose={vi.fn()} engine={engine} />);
    await waitFor(() => expect(screen.getByRole('button', { name: '▶ Play' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: '▶ Play' }));
    clock.frame();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    capsuleOnShip(drawnWorld());
    clock.frame();
    return engine;
}

const wait = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });

/** Answers the question on screen at its first try: 2 is right, 3 is wrong. */
function answer(right: boolean): void {
    fireEvent.click(screen.getByRole('button', { name: right ? '2' : '3' }));
    fireEvent.click(screen.getByRole('button', { name: '✓' }));
}

/**
 * Answers the questions in order, each one checked as asked and recorded (a run that ended early leaves the
 * next answer unrecorded, and this fails there), then waits out the last answer's dwell: the result line is up.
 */
function playQuiz(answers: readonly boolean[]): void {
    answers.forEach((right, i) => {
        answer(right);
        expect(screen.getByLabelText(`Question ${i + 1}: ${right ? 'right' : 'wrong'}`)).toBeDefined();
        const last = i === answers.length - 1;
        wait(right ? RIGHT_DWELL_MS : last ? LAST_MISS_REVEAL_MS : REVEAL_MS);
    });
}

const cannonLevel = (level: number) => screen.getByRole('listitem', { name: `Power Cannon level ${level}` });
const quizCard = () => screen.queryByRole('dialog', { name: '🧪 Power-up: Power Cannon +1' });

/** Play goes on: the quiz card is gone and the loop steps the world again. */
function expectPlayResumed(): void {
    expect(quizCard()).toBeNull();
    const world = drawnWorld();
    const before = world.frame;
    clock.frame();
    expect(world.frame).toBe(before + 1);
}

describe('InvadersGameOverlay — the capsule quiz (owner\'s rule, 2026-12-01)', () => {
    it('a caught capsule opens the power-up quiz, at the level difficulty, over the stopped field', async () => {
        const engine = await catchCapsule();
        expect(screen.getByRole('list', { name: 'Weapons' }).textContent).toBe('Power Cannon');
        expect(quizCard()).not.toBeNull(); // the base step
        expect(screen.getByText('1 right: power-up! 3 right: one more!')).toBeDefined(); // what 1 and 3 right earn
        expect(engine.setDifficulty).toHaveBeenCalledWith(0, 0);
        expect(screen.getByText('1 + 1 =')).toBeDefined(); // the stub engine's question, served by our generator
    });

    it('after the first answer, the hint\'s line names the cards 3 right adds: the path\'s next two', async () => {
        await catchCapsule();
        expect(screen.queryByText(CARDS)).toBeNull();
        answer(true);
        expect(screen.queryByText('1 right: power-up! 3 right: one more!')).toBeNull();
        expect(screen.getByText(CARDS)).toBeDefined();
    });

    it('a wrong first answer does not end the quiz: the right answer shows, then the second question, the cards still named', async () => {
        await catchCapsule();
        answer(false); // 1 + 1 is 2
        expect(screen.getByText('The answer is 2')).toBeDefined();
        expect(screen.getByText(CARDS)).toBeDefined(); // 3 of the 3 left can still be right
        wait(REVEAL_MS);
        expect(screen.getByLabelText('Question 2: not answered yet')).toBeDefined();
        expect(screen.queryByRole('status')).toBeNull(); // no result line: the quiz goes on
        expect(screen.getByRole('button', { name: '✓' })).toBeDefined();
    });

    // The reviewer's two blank lines: after two misses 1 right still pays, and after right, wrong, wrong it is won.
    it.each([
        ['wrong, wrong, right', [false, false, true], [CARDS, '1 right: power-up!', 'Power-up won!']],
        ['right, wrong, wrong', [true, false, false], [CARDS, CARDS, 'Power-up won!']],
    ])('the line under the title is never blank while the quiz goes on: %s', async (_, answers, lines) => {
        await catchCapsule();
        answers.forEach((right, i) => {
            answer(right);
            wait(right ? RIGHT_DWELL_MS : REVEAL_MS);
            expect(screen.getByLabelText(`Question ${i + 2}: not answered yet`)).toBeDefined();
            expect(screen.getByText(lines[i])).toBeDefined();
        });
        answer(true);
        wait(RIGHT_DWELL_MS);
        expect(screen.queryByText(lines[lines.length - 1])).toBeNull(); // the run is over: the result line stands alone
        expect(screen.getByText('Power Cannon +1: Faster bolt!')).toBeDefined();
    });

    it('wrong, right, right, right: all 4 are asked; the Power Cannon +1, then the pick screen with the path\'s two cards', async () => {
        const engine = await catchCapsule();
        playQuiz([false, true, true, true]);
        expect(engine.onAnswered).toHaveBeenCalledTimes(4);
        expect(screen.getByText('Great job! Power Cannon +1, and pick one more!')).toBeDefined();
        expect(cannonLevel(1)).toBeDefined(); // the HUD waits for the quiz to finish
        wait(RESULT_MS);
        expect(quizCard()).toBeNull();
        expect(cannonLevel(2)).toBeDefined();
        expect(screen.getByRole('heading', { name: 'Great job!' })).toBeDefined();
        expect(screen.getByText('Power Cannon +1. Pick one more:')).toBeDefined();
        expect(screen.getByRole('button', { name: 'Drill Shot: New! Level 1' })).toBeDefined();
        expect(screen.getByRole('button', { name: 'Rockets: New! Level 1' })).toBeDefined();
    });

    it.each([
        ['right, wrong, wrong, wrong', [true, false, false, false]],
        ['wrong, wrong, right, right', [false, false, true, true]],
    ])('%s: all 4 are asked; the Power Cannon +1 and play goes on, no pick screen', async (_, answers) => {
        const engine = await catchCapsule();
        playQuiz(answers);
        expect(engine.onAnswered).toHaveBeenCalledTimes(4);
        expect(screen.getByText('Power Cannon +1: Faster bolt!')).toBeDefined();
        wait(RESULT_MS);
        expect(cannonLevel(2)).toBeDefined();
        expect(screen.queryByRole('heading', { name: 'Great job!' })).toBeNull();
        expectPlayResumed();
    });

    it('0 right: all 4 are asked; nothing changes and play goes on', async () => {
        const engine = await catchCapsule();
        playQuiz([false, false, false, false]);
        expect(engine.onAnswered).toHaveBeenCalledTimes(4);
        expect(screen.getByText('Oh no, the capsule fizzled! Catch the next one!')).toBeDefined();
        wait(RESULT_MS);
        expect(cannonLevel(1)).toBeDefined();
        expect(screen.queryByRole('listitem', { name: /^(Drill Shot|Rockets) level/ })).toBeNull();
        expectPlayResumed();
    });

    it(`a miss on the last question keeps its answer up ${LAST_MISS_REVEAL_MS} ms (any other miss ${REVEAL_MS}), then the result line`, async () => {
        await catchCapsule();
        playQuiz([true, true, true]);
        answer(false);
        expect(screen.getByText('The answer is 2')).toBeDefined();
        wait(REVEAL_MS);
        expect(screen.getByText('The answer is 2')).toBeDefined();
        expect(screen.queryByText('Great job! Power Cannon +1, and pick one more!')).toBeNull();
        wait(LAST_MISS_REVEAL_MS - REVEAL_MS - 1);
        expect(screen.getByText('The answer is 2')).toBeDefined();
        wait(1);
        expect(screen.queryByText('The answer is 2')).toBeNull();
        expect(screen.getByText('Great job! Power Cannon +1, and pick one more!')).toBeDefined();
    });
});
