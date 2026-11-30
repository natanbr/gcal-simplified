// ============================================================
// Mission Control — the quick-game selector reaches Microbe Patrol.
//
// The game's overlay is replaced by a probe: this file proves the WIRING
// (selector → activeGameType → the overlay's props → handleQuickGameClose),
// not the game, which has its own suites under games/invaders/.
//
// verifiedRedBy (2026-11-26): with the <InvadersGameOverlay> line removed
// from MissionControl.tsx, the probe never mounts and all three cases go red.
//
// Since 2026-11-30 the card also pays Microbe Patrol's coin (PAY_GAME_PRICE),
// which the game window gates, so the store sits at noon on a day whose
// morning is done; a bank with no coin keeps the game closed.
// ============================================================

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import type { QuizEngineApi } from './games/quiz/types';
import type { MCAction, MCState } from './types';
import { initialState } from './store/mcReducer';
import { MCContext } from './store/useMCStore';
import { DragLayer } from './components/DragLayer';
import { MissionControl } from './MissionControl';

interface ProbeProps { open: boolean; onClose: (score: number) => void; engine: QuizEngineApi }

vi.mock('./games/invaders', () => ({
    InvadersGameOverlay: ({ open, onClose, engine }: ProbeProps) => (
        <div data-testid="invaders-probe" data-open={String(open)} data-engine={typeof engine.generator}>
            <button onClick={() => onClose(42)}>probe close</button>
        </div>
    ),
}));

function todayStr(): string {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** The goal redeemed between the missions: the picker is up, 3 coins in the bank. */
function renderWithQuickGamePaid(patch: Partial<MCState> = {}) {
    const dispatch = vi.fn<(action: MCAction) => void>();
    const state: MCState = {
        ...initialState, snakeGameActive: true, bankCount: 3, lastCompletedOrFailedMorningDate: todayStr(), ...patch,
    };
    render(
        <MCContext.Provider value={{ state, dispatch }}>
            <DragLayer>
                <MissionControl onBackToCalendar={() => {}} />
            </DragLayer>
        </MCContext.Provider>,
    );
    return { dispatch };
}

describe('MissionControl — Microbe Patrol wiring', () => {
    beforeEach(() => {
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(new Date(new Date().setHours(12, 0, 0, 0)));
        window.ipcRenderer = {
            invoke: vi.fn(async () => null),
            on: vi.fn(() => () => {}),
        };
    });
    afterEach(() => { vi.useRealTimers(); });

    it('keeps the game closed while the selector is up', () => {
        renderWithQuickGamePaid();
        expect(screen.getByText('Choose Quick Game 🕹️')).toBeInTheDocument();
        expect(screen.getByTestId('invaders-probe')).toHaveAttribute('data-open', 'false');
    });

    it('opens it, with the session quiz engine, when the child taps its card, after paying its coin', () => {
        const { dispatch } = renderWithQuickGamePaid();
        fireEvent.click(screen.getByTestId('game-card-invaders'));

        const payments = dispatch.mock.calls.map(([action]) => action).filter(action => action.type === 'PAY_GAME_PRICE');
        expect(payments).toEqual([expect.objectContaining({ game: 'invaders', origin: 'local' })]);

        expect(screen.queryByText('Choose Quick Game 🕹️')).not.toBeInTheDocument();
        const probe = screen.getByTestId('invaders-probe');
        expect(probe).toHaveAttribute('data-open', 'true');
        expect(probe).toHaveAttribute('data-engine', 'function');
    });

    it('keeps it closed, and pays nothing, when the bank has no coin: the card says why', () => {
        const { dispatch } = renderWithQuickGamePaid({ bankCount: 0 });
        const card = screen.getByTestId('game-card-invaders');
        expect(card).toBeDisabled();
        expect(card).toHaveTextContent('Not enough coins in the bank');

        fireEvent.click(card);

        expect(screen.getByText('Choose Quick Game 🕹️')).toBeInTheDocument();
        expect(screen.getByTestId('invaders-probe')).toHaveAttribute('data-open', 'false');
        expect(dispatch.mock.calls.map(([action]) => action.type)).not.toContain('PAY_GAME_PRICE');
    });

    it('ends the session through the shared close: END_GAME and one 🏁 line with the score', () => {
        const { dispatch } = renderWithQuickGamePaid();
        fireEvent.click(screen.getByTestId('game-card-invaders'));
        fireEvent.click(screen.getByText('probe close'));

        const actions = dispatch.mock.calls.map(([action]) => action);
        expect(actions.map(action => action.type)).toContain('END_GAME');
        const endLines = actions.flatMap(action =>
            action.type === 'ADD_LOG' && action.log.icon === '🏁' ? [action.log] : []);
        expect(endLines).toHaveLength(1);
        expect(endLines[0].message).toMatch(/Score: 42/);
        expect(endLines[0].source).toBe('local');
    });
});
