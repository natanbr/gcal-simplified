import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import {
  MissionStartingCard, MISSION_STARTING_CARD_MS, MISSION_STARTING_TAP_GRACE_MS, MISSION_STARTING_CARD_Z,
} from './MissionStartingCard';

describe('MissionStartingCard', () => {
  afterEach(() => { vi.useRealTimers(); });

  it('says it is mission time, true for a game and for the picker alike', () => {
    render(<MissionStartingCard onDismiss={() => {}} />);
    expect(screen.getByText('Mission time!')).toBeTruthy();
    expect(screen.getByText('Games are closed while your mission runs.')).toBeTruthy();
  });

  it('sits under the mission banner (z 100), so the mission it announces stays visible', () => {
    render(<MissionStartingCard onDismiss={() => {}} />);
    expect(MISSION_STARTING_CARD_Z).toBeLessThan(100);
    expect(screen.getByTestId('mc-mission-starting-card').style.zIndex).toBe(String(MISSION_STARTING_CARD_Z));
  });

  it('dismisses itself once, after its time', () => {
    vi.useFakeTimers();
    const onDismiss = vi.fn();
    render(<MissionStartingCard onDismiss={onDismiss} />);
    act(() => { vi.advanceTimersByTime(MISSION_STARTING_CARD_MS - 1); });
    expect(onDismiss).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(1); });
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('ignores the tap the child was already making on the game, then can be tapped away', () => {
    vi.useFakeTimers();
    const onDismiss = vi.fn();
    render(<MissionStartingCard onDismiss={onDismiss} />);
    fireEvent.click(screen.getByTestId('mc-mission-starting-card'));
    expect(onDismiss).not.toHaveBeenCalled();

    act(() => { vi.advanceTimersByTime(MISSION_STARTING_TAP_GRACE_MS); });
    fireEvent.click(screen.getByTestId('mc-mission-starting-card'));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('clears its timer when it unmounts', () => {
    vi.useFakeTimers();
    const onDismiss = vi.fn();
    const { unmount } = render(<MissionStartingCard onDismiss={onDismiss} />);
    unmount();
    act(() => { vi.advanceTimersByTime(MISSION_STARTING_CARD_MS * 2); });
    expect(onDismiss).not.toHaveBeenCalled();
  });
});
