// ============================================================
// Mission Control — MC Settings refuses a save that would start a mission on demand
// ------------------------------------------------------------
// Only the phone manually starts a mission. A save that moves a mission that has
// not run into a window that is already open would have the scheduler start it at
// once, so the reducer refuses it (settingsSaveRefusal.ts). The panel asks the
// same question first, stays open and says why, rather than closing as if saved.
// ============================================================

import React, { useState } from 'react';
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import '@testing-library/jest-dom';
import { MCStoreProvider } from '../store/MCStoreProvider';
import { useMCState } from '../store/useMCStore.tsx';
import { MCSettingsOverlay } from './MCSettingsOverlay';
import type { MCSettings } from '../types';

// Same Framer Motion mock as MCSettingsOverlay.test.tsx (vi.mock is per file).
vi.mock('framer-motion', async () => {
    const actual = await vi.importActual<typeof import('framer-motion')>('framer-motion');
    return {
        ...actual,
        AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
        motion: new Proxy({} as Record<string, unknown>, {
            get: (_target, prop: string) => {
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                return React.forwardRef(({ children: c, ...props }: any, ref: any) =>
                    React.createElement(prop as string, { ...props, ref }, c)
                );
            },
        }),
    };
});

const stored: { settings: MCSettings | null } = { settings: null };

function StateReader() {
    const state = useMCState();
    React.useEffect(() => { stored.settings = state.settings; }, [state]);
    return null;
}

function TestRig() {
    const [open, setOpen] = useState(false);
    return (
        <MCStoreProvider>
            <StateReader />
            <button data-testid="open-btn" onClick={() => setOpen(true)}>Open</button>
            <MCSettingsOverlay open={open} onClose={() => setOpen(false)} />
        </MCStoreProvider>
    );
}

async function renderAndOpen() {
    render(<TestRig />);
    await act(async () => { fireEvent.click(screen.getByTestId('open-btn')); });
}

/** The "Auto-trigger at" time input currently showing `value` (Missions Time tab, the default). */
async function typeTime(currentValue: string, next: string) {
    const input = screen.getAllByDisplayValue(currentValue).find(el => el.getAttribute('type') === 'time');
    if (!input) throw new Error(`no time input showing ${currentValue}`);
    await act(async () => { fireEvent.change(input, { target: { value: next } }); });
}

async function clickSave() {
    await act(async () => { fireEvent.click(screen.getByTestId('mc-settings-save')); });
}

beforeEach(() => {
    localStorage.clear(); stored.settings = null;
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 10, 18, 19, 10)); // inside the default 19:00 evening, which has not run
});
afterEach(() => { cleanup(); vi.useRealTimers(); localStorage.clear(); });

describe('MCSettingsOverlay — a save into an open window for a mission that has not run', () => {
    it('is refused: the panel stays open, says why, and the store keeps the old time', async () => {
        await renderAndOpen();
        await typeTime('19:00', '19:05');
        await clickSave();

        const hint = screen.getByTestId('mc-settings-save-refused');
        expect(hint).toHaveTextContent('Evening window is already open and it has not run yet. Pick a time still ahead or a shorter duration, or start it from the phone.');
        expect(stored.settings?.eveningStartsAt, 'the store took the refused time').toBe('19:00');
        expect(screen.getByText('Settings'), 'the panel closed as if it saved').toBeInTheDocument();
    });

    it('changing the time again hides the hint, and a time still ahead saves and closes', async () => {
        await renderAndOpen();
        await typeTime('19:00', '19:05');
        await clickSave();
        expect(screen.getByTestId('mc-settings-save-refused'), 'precondition').toBeInTheDocument();

        await typeTime('19:05', '19:30');
        expect(screen.queryByTestId('mc-settings-save-refused')).not.toBeInTheDocument();
        await clickSave();

        expect(stored.settings?.eveningStartsAt).toBe('19:30');
        expect(screen.queryByTestId('mc-settings-panel'), 'the panel stays open after a save').not.toBeInTheDocument();
    });
});
