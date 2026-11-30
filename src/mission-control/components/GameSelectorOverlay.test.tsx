// ============================================================
// Quick-game selector — one card per game, each opening its own game.
//
// The selector used to be three hand-copied cards in a flex row. A fourth
// game in that row left each card about 110 px wide on the child's
// 1280x720 screen (the panel is 580 px), so the cards now sit in a 2x2 grid.
// jsdom does no layout: the grid case below checks the declared columns
// and card height, not what a browser draws. Seen in Chromium on 2026-11-26
// (the real component in .mc-root, no Electron): at 1280x720 four 281x180
// cards, the panel from y 91 to 629, nothing cut; the same at 1536x864.
// ============================================================

import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { GameSelectorOverlay } from './GameSelectorOverlay';
import { GAME_IDS, type GameId } from '../skills/types';

const TITLES: Record<GameId, string> = {
    snake: 'Snake Game',
    blocks: 'Space Rescue',
    fruits: 'Fruit Merge',
    invaders: 'Microbe Patrol',
};

function renderSelector() {
    const onSelect = vi.fn<(game: GameId) => void>();
    const onClose = vi.fn();
    render(<GameSelectorOverlay onSelect={onSelect} onClose={onClose} />);
    return { onSelect, onClose };
}

describe('GameSelectorOverlay', () => {
    it('shows one card per game, in GAME_IDS order', () => {
        renderSelector();
        const cards = screen.getAllByTestId(/^game-card-/);
        expect(cards.map(card => card.getAttribute('data-testid'))).toEqual(GAME_IDS.map(id => `game-card-${id}`));
        for (const id of GAME_IDS) {
            // Exact text: e2e/mc-layout-fit.spec.ts finds Space Rescue by it.
            expect(screen.getByText(TITLES[id], { exact: true })).toBeInTheDocument();
        }
    });

    it('opens Microbe Patrol with the invaders id', () => {
        const { onSelect } = renderSelector();
        fireEvent.click(screen.getByRole('button', { name: /Microbe Patrol/ }));
        expect(onSelect).toHaveBeenCalledTimes(1);
        expect(onSelect).toHaveBeenCalledWith('invaders');
    });

    it('opens every other game with its own id', () => {
        const { onSelect } = renderSelector();
        for (const id of GAME_IDS) fireEvent.click(screen.getByTestId(`game-card-${id}`));
        expect(onSelect.mock.calls.map(([game]) => game)).toEqual([...GAME_IDS]);
    });

    it('shows the Microbe Patrol card with its microbe and a one-line pitch', () => {
        renderSelector();
        const card = screen.getByTestId('game-card-invaders');
        expect(card).toHaveTextContent('🦠');
        expect(card).toHaveTextContent(/germs/);
    });

    it('lays the four cards out as a 2x2 grid of finger-sized cards (declared, not measured)', () => {
        renderSelector();
        const grid = screen.getByTestId('game-card-invaders').parentElement as HTMLElement;
        expect(grid.style.display).toBe('grid');
        expect(grid.style.gridTemplateColumns).toBe('repeat(2, minmax(0, 1fr))');
        for (const card of screen.getAllByTestId(/^game-card-/)) {
            expect(Number.parseFloat(card.style.height)).toBeGreaterThanOrEqual(150);
        }
    });

    it('the ✕ closes the selector without picking a game', () => {
        const { onSelect, onClose } = renderSelector();
        fireEvent.click(screen.getByRole('button', { name: '✕' }));
        expect(onClose).toHaveBeenCalledTimes(1);
        expect(onSelect).not.toHaveBeenCalled();
    });
});
