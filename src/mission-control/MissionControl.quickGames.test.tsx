// ============================================================
// Mission Control — the quick-game selector reaches Microbe Patrol.
//
// The game's overlay is replaced by a probe: this file proves the WIRING
// (selector → activeGameType → the overlay's props → handleQuickGameClose),
// not the game, which has its own suites under games/invaders/.
//
// verifiedRedBy (2026-11-26): with the <InvadersGameOverlay> line removed
// from MissionControl.tsx, the probe never mounts and all three cases go red.
// ============================================================

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import type { QuizEngineApi } from './games/quiz/types';
import type { MCAction } from './types';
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

function renderWithQuickGamePaid() {
    const dispatch = vi.fn<(action: MCAction) => void>();
    render(
        <MCContext.Provider value={{ state: { ...initialState, snakeGameActive: true }, dispatch }}>
            <DragLayer>
                <MissionControl onBackToCalendar={() => {}} />
            </DragLayer>
        </MCContext.Provider>,
    );
    return { dispatch };
}

describe('MissionControl — Microbe Patrol wiring', () => {
    beforeEach(() => {
        window.ipcRenderer = {
            invoke: vi.fn(async () => null),
            on: vi.fn(() => () => {}),
        };
    });

    it('keeps the game closed while the selector is up', () => {
        renderWithQuickGamePaid();
        expect(screen.getByText('Choose Quick Game 🕹️')).toBeInTheDocument();
        expect(screen.getByTestId('invaders-probe')).toHaveAttribute('data-open', 'false');
    });

    it('opens it, with the session quiz engine, when the child taps its card', () => {
        renderWithQuickGamePaid();
        fireEvent.click(screen.getByTestId('game-card-invaders'));

        expect(screen.queryByText('Choose Quick Game 🕹️')).not.toBeInTheDocument();
        const probe = screen.getByTestId('invaders-probe');
        expect(probe).toHaveAttribute('data-open', 'true');
        expect(probe).toHaveAttribute('data-engine', 'function');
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
