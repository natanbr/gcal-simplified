// The screens over the field, alone: what the child reads, and the taps they ignore.
import { act, fireEvent, render, screen, within } from '@testing-library/react';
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

describe('UpgradePickScreen — 4 of 4: the +1 is in, pick one more', () => {
    // Opened after the capsule's +1 (here missile 0 → 1): the tiles show the levels as they are now.
    const AFTER: WeaponLevels = { ...BASE, missile: 1, laser: 2 };
    const CHOICES = ['cannon', 'split', 'pierce', 'missile', 'electric', 'laser'] as const;
    const tiles = () => screen.getAllByRole('button').filter(b => b.dataset.weapon !== undefined);

    it('says what happened in words, with no sums: the title and the capsule\'s +1', () => {
        render(<UpgradePickScreen weapon="missile" choices={CHOICES} weapons={AFTER} onPick={vi.fn()} />);
        expect(screen.getByRole('heading', { name: 'All 4 right!' })).toBeDefined();
        expect(screen.getByText('Rockets +1. Pick one more:')).toBeDefined();
        expect(screen.getByRole('button', { name: 'No thanks' })).toBeDefined();
    });

    it('shows exactly the choices, in WEAPON_IDS order: a weapon that is not a choice has no tile', () => {
        render(<UpgradePickScreen weapon="split" choices={['split', 'missile', 'laser']} weapons={AFTER} onPick={vi.fn()} />);
        expect(tiles().map(t => t.dataset.weapon)).toEqual(['split', 'missile', 'laser']);
        expect(screen.queryByRole('button', { name: /Power Cannon/ })).toBeNull();
    });

    it('a maxed weapon is never a tile, even if it reaches the screen as a choice', () => {
        render(<UpgradePickScreen weapon="split" choices={CHOICES} weapons={{ ...AFTER, pierce: 3, cannon: 5 }} onPick={vi.fn()} />);
        expect(tiles().map(t => t.dataset.weapon)).toEqual(['split', 'missile', 'electric', 'laser']);
    });

    it('a weapon not owned wears the NEW ribbon and says "New! Level 1"; an owned one names its next step', () => {
        render(<UpgradePickScreen weapon="missile" choices={CHOICES} weapons={AFTER} onPick={vi.fn()} />);
        const electric = screen.getByRole('button', { name: /Lightning/ });
        expect(within(electric).getByText('NEW')).toBeDefined();
        expect(electric.textContent).toContain('New! Level 1');
        const missile = screen.getByRole('button', { name: /Rockets/ });
        expect(within(missile).queryByText('NEW')).toBeNull();
        expect(missile.textContent).toContain('Rockets ×2'); // missile level 2's tile text
        expect(screen.getByRole('button', { name: /Laser Beam/ }).textContent).toContain('Beam ×2'); // laser level 3 is a sub step
        expect(screen.getByRole('button', { name: /Power Cannon/ }).textContent).toContain('Bigger bolt');
    });

    it('each tile shows its pip row with the next pip highlighted', () => {
        render(<UpgradePickScreen weapon="missile" choices={CHOICES} weapons={AFTER} onPick={vi.fn()} />);
        const laser = screen.getByRole('button', { name: /Laser Beam/ });
        const pips = [...laser.querySelectorAll<HTMLElement>('[data-step]')];
        expect(pips).toHaveLength(10);
        expect(pips.map(p => p.dataset.state)).toEqual(['on', 'on', 'next', 'off', 'off', 'off', 'off', 'off', 'off', 'off']);
    });

    it('every tile is at least 120 x 120 CSS px (the child plays on a touch display)', () => {
        render(<UpgradePickScreen weapon="missile" choices={CHOICES} weapons={AFTER} onPick={vi.fn()} />);
        expect(tiles()).toHaveLength(6);
        for (const tile of tiles()) {
            const px = (prefix: string) => Number(new RegExp(`(?:^|\\s)${prefix}-\\[(\\d+)px\\]`).exec(tile.className)?.[1] ?? 0);
            expect(px('w'), tile.dataset.weapon).toBeGreaterThanOrEqual(120);
            expect(px('min-h'), tile.dataset.weapon).toBeGreaterThanOrEqual(120);
        }
    });

    it(`ignores taps on the tiles and on "No thanks" for the first ${TAP_GUARD_MS} ms, then takes them`, () => {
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

    it('arrow keys move the focus over the tiles (Enter on a focused button picks, as any button)', () => {
        render(<UpgradePickScreen weapon="missile" choices={['cannon', 'pierce', 'missile', 'laser']} weapons={AFTER} onPick={vi.fn()} />);
        const [cannon, pierce, missile, laser] = tiles();
        expect(document.activeElement).toBe(cannon);
        fireEvent.keyDown(cannon, { key: 'ArrowRight' });
        expect(document.activeElement).toBe(pierce);
        fireEvent.keyDown(pierce, { key: 'ArrowDown' }); // pierce sits above laser in the 3 x 2 grid
        expect(document.activeElement).toBe(laser);
        fireEvent.keyDown(laser, { key: 'ArrowLeft' }); // electric between them is not a choice
        expect(document.activeElement).toBe(missile);
        fireEvent.keyDown(missile, { key: 'ArrowDown' }); // the bottom row: nothing below, the focus stays
        expect(document.activeElement).toBe(missile);
        fireEvent.keyDown(missile, { key: 'ArrowUp' });
        expect(document.activeElement).toBe(cannon);
        fireEvent.keyDown(cannon, { key: 'ArrowRight' });
        fireEvent.keyDown(pierce, { key: 'ArrowDown' });
        fireEvent.keyDown(laser, { key: 'ArrowRight' }); // the last tile: the focus stays
        expect(document.activeElement).toBe(laser);
    });

    it('leaves no timer behind when it goes away early', () => {
        const { unmount } = render(<UpgradePickScreen weapon="missile" choices={CHOICES} weapons={AFTER} onPick={vi.fn()} />);
        wait(0); // jsdom's focus() (the first tile's autoFocus) queues a 0 ms timer of its own (Selection-impl.js)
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
