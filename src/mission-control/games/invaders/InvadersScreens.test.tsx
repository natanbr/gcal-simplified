// The screens over the field, alone: what the child reads, and the taps they ignore.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { WeaponLevels } from './types';
import { ContinueOfferScreen, PausedScreen, WaitingScreen } from './InvadersScreens';
import { UpgradePickScreen } from './UpgradePickScreen';
import { TAP_GUARD_MS } from './useTapGuard';

const BASE: WeaponLevels = { cannon: 1, split: 0, pierce: 0, missile: 0, electric: 0, laser: 0 };

beforeEach(() => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }); });
afterEach(() => { vi.useRealTimers(); });

const wait = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });

describe('WaitingScreen', () => {
    it('shows the two controls as big arrows and says how to move', () => {
        render(<WaitingScreen status="ready" onPlay={vi.fn()} onRetry={vi.fn()} />);
        expect(screen.getByText('Touch the left or right side to move!')).toBeDefined();
        expect(screen.getByText('◀')).toBeDefined();
        expect(screen.getByText('▶')).toBeDefined();
        expect(screen.getByRole('button', { name: '▶ Play' })).toBeEnabled();
    });

    it('a field that could not load offers Retry, not only Close', () => {
        const onRetry = vi.fn();
        render(<WaitingScreen status="failed" onPlay={vi.fn()} onRetry={onRetry} />);
        expect(screen.getByRole('alert').textContent).toMatch(/could not load/);
        fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
        expect(onRetry).toHaveBeenCalledTimes(1);
    });
});

describe('ContinueOfferScreen — a finger still mashing from the game is not an answer', () => {
    it(`ignores taps on both buttons for the first ${TAP_GUARD_MS} ms, then takes them`, () => {
        const onAgain = vi.fn();
        const onDone = vi.fn();
        render(<ContinueOfferScreen score={420} retry={false} onAgain={onAgain} onDone={onDone} />);
        fireEvent.click(screen.getByRole('button', { name: 'Another round' }));
        fireEvent.click(screen.getByRole('button', { name: 'Done' }));
        wait(TAP_GUARD_MS - 1);
        fireEvent.click(screen.getByRole('button', { name: 'Done' }));
        expect(onAgain).not.toHaveBeenCalled();
        expect(onDone).not.toHaveBeenCalled();
        wait(1);
        fireEvent.click(screen.getByRole('button', { name: 'Another round' }));
        expect(onAgain).toHaveBeenCalledTimes(1);
    });

    it('leaves no timer behind when it goes away early', () => {
        const { unmount } = render(<ContinueOfferScreen score={0} retry onAgain={vi.fn()} onDone={vi.fn()} />);
        expect(vi.getTimerCount()).toBe(1);
        unmount();
        expect(vi.getTimerCount()).toBe(0);
    });
});

describe('UpgradePickScreen — 3 or 4 right: the +1 is in, pick 1 of 2 cards (owner\'s rule, 2026-12-01)', () => {
    // Cannon maxed, Drill 1-2 and Lightning 1 owned: the base step took Rockets 1 (missile 0 → 1), and the window,
    // which skips Rockets, is Laser 1 · Lightning 2. The cards show the levels as they are now.
    const AFTER: WeaponLevels = { ...BASE, cannon: 6, pierce: 2, electric: 1, missile: 1 };
    const CHOICES = ['laser', 'electric'] as const;
    const cards = () => screen.getAllByRole('button').filter(b => b.dataset.weapon !== undefined);

    it('says what happened in words, with no sums: the title and the +1', () => {
        render(<UpgradePickScreen weapon="missile" choices={CHOICES} weapons={AFTER} onPick={vi.fn()} />);
        expect(screen.getByRole('heading', { name: 'Great job!' })).toBeDefined(); // 3 right opens it too, not only 4
        expect(screen.getByText('Rockets +1. Pick one more:')).toBeDefined();
        expect(screen.getByRole('button', { name: 'No thanks' })).toBeDefined();
    });

    it('shows the cards in the order given (the path\'s), one card when only one is left', () => {
        render(<UpgradePickScreen weapon="missile" choices={CHOICES} weapons={AFTER} onPick={vi.fn()} />);
        expect(cards().map(c => c.dataset.weapon)).toEqual(['laser', 'electric']);
        cleanup();
        render(<UpgradePickScreen weapon="cannon" choices={['laser']} weapons={{ ...AFTER, laser: 4 }} onPick={vi.fn()} />);
        expect(cards().map(c => c.dataset.weapon)).toEqual(['laser']);
    });

    it('never more than 2 cards, never the weapon that just got its +1, never a maxed weapon (negative)', () => {
        render(<UpgradePickScreen weapon="missile" choices={['missile', 'pierce', 'laser', 'electric', 'split']} weapons={{ ...AFTER, pierce: 3 }} onPick={vi.fn()} />);
        expect(cards().map(c => c.dataset.weapon)).toEqual(['laser', 'electric']);
    });

    it('a weapon not owned wears the NEW ribbon and says "New! Level 1"; an owned one names its next step', () => {
        render(<UpgradePickScreen weapon="missile" choices={CHOICES} weapons={AFTER} onPick={vi.fn()} />);
        const laser = screen.getByRole('button', { name: /Laser Beam/ });
        expect(within(laser).getByText('NEW')).toBeDefined();
        expect(laser.textContent).toContain('New! Level 1');
        const electric = screen.getByRole('button', { name: /Lightning/ });
        expect(within(electric).queryByText('NEW')).toBeNull();
        expect(electric.textContent).toContain('Jump +1'); // Lightning level 2's tile text
    });

    it('each card shows its pip row with the next pip highlighted', () => {
        render(<UpgradePickScreen weapon="missile" choices={CHOICES} weapons={AFTER} onPick={vi.fn()} />);
        const electric = screen.getByRole('button', { name: /Lightning/ });
        const pips = [...electric.querySelectorAll<HTMLElement>('[data-step]')];
        expect(pips).toHaveLength(5);
        expect(pips.map(p => p.dataset.state)).toEqual(['on', 'next', 'off', 'off', 'off']);
    });

    it('every card is at least 180 x 180 CSS px: two large targets for a finger on the touch display', () => {
        render(<UpgradePickScreen weapon="missile" choices={CHOICES} weapons={AFTER} onPick={vi.fn()} />);
        expect(cards()).toHaveLength(2);
        for (const card of cards()) {
            const px = (prefix: string) => Number(new RegExp(`(?:^|\\s)${prefix}-\\[(\\d+)px\\]`).exec(card.className)?.[1] ?? 0);
            expect(px('w'), card.dataset.weapon).toBeGreaterThanOrEqual(180);
            expect(px('min-h'), card.dataset.weapon).toBeGreaterThanOrEqual(180);
        }
    });

    it(`ignores taps on the cards and on "No thanks" for the first ${TAP_GUARD_MS} ms, then takes them`, () => {
        const onPick = vi.fn();
        render(<UpgradePickScreen weapon="missile" choices={CHOICES} weapons={AFTER} onPick={onPick} />);
        fireEvent.click(screen.getByRole('button', { name: /Laser Beam/ }));
        fireEvent.click(screen.getByRole('button', { name: 'No thanks' }));
        wait(TAP_GUARD_MS - 1);
        fireEvent.click(screen.getByRole('button', { name: /Laser Beam/ }));
        expect(onPick).not.toHaveBeenCalled();
        wait(1);
        fireEvent.click(screen.getByRole('button', { name: /Laser Beam/ }));
        expect(onPick).toHaveBeenLastCalledWith('laser');
        fireEvent.click(screen.getByRole('button', { name: 'No thanks' }));
        expect(onPick).toHaveBeenLastCalledWith(null);
    });

    it('the left and right arrows move the focus between the cards (Enter on a focused button picks, as any button)', () => {
        render(<UpgradePickScreen weapon="missile" choices={CHOICES} weapons={AFTER} onPick={vi.fn()} />);
        const [laser, electric] = cards();
        expect(document.activeElement).toBe(laser);
        fireEvent.keyDown(laser, { key: 'ArrowLeft' }); // the first card: the focus stays
        expect(document.activeElement).toBe(laser);
        fireEvent.keyDown(laser, { key: 'ArrowRight' });
        expect(document.activeElement).toBe(electric);
        fireEvent.keyDown(electric, { key: 'ArrowRight' }); // the last card: the focus stays
        expect(document.activeElement).toBe(electric);
        fireEvent.keyDown(electric, { key: 'ArrowLeft' });
        expect(document.activeElement).toBe(laser);
    });

    it('leaves no timer behind when it goes away early', () => {
        const { unmount } = render(<UpgradePickScreen weapon="missile" choices={CHOICES} weapons={AFTER} onPick={vi.fn()} />);
        wait(0); // jsdom's focus() (the first card's autoFocus) queues a 0 ms timer of its own (Selection-impl.js)
        expect(vi.getTimerCount()).toBe(1); // the tap guard's, and nothing else
        unmount();
        expect(vi.getTimerCount()).toBe(0);
    });
});

describe('PausedScreen', () => {
    it('says the game is paused, and a touch carries on', () => {
        const onResume = vi.fn();
        render(<PausedScreen onResume={onResume} />);
        fireEvent.click(screen.getByRole('button', { name: 'Paused — touch to continue' }));
        expect(onResume).toHaveBeenCalledTimes(1);
    });
});
