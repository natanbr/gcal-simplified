// ============================================================
// Mission Control — "Mission time!" card
// Shown after a quick game was closed because a mission started under it
// (useQuickGameSession). The game is already gone when this appears, so the
// card only explains why; it never holds a game open. One single-shot timer,
// cleared on unmount, and no animation loop (idle budget: docs/performance.md).
// ⚠️  Internal to src/mission-control/ only.
// ============================================================

import { useEffect, useRef } from 'react';

/** How long the card stays if the child does not tap it away. */
export const MISSION_STARTING_CARD_MS = 4000;

/**
 * Taps this soon after the card appears do not dismiss it: the child was
 * tapping a game a moment ago, and that next tap must not close a card it
 * never read.
 */
export const MISSION_STARTING_TAP_GRACE_MS = 700;

/**
 * Below the mission banner (MissionOverlay, z 100) and its pill (z 200), so the
 * mission this card announces stays visible and usable on top of it; above the
 * board, so a stray tap meant for the game lands on the card, not on a token.
 */
export const MISSION_STARTING_CARD_Z = 90;

interface MissionStartingCardProps {
  readonly onDismiss: () => void;
}

export function MissionStartingCard({ onDismiss }: MissionStartingCardProps) {
  const shownAtRef = useRef(0);

  useEffect(() => {
    shownAtRef.current = Date.now();
    const timer = setTimeout(onDismiss, MISSION_STARTING_CARD_MS);
    return () => clearTimeout(timer);
  }, [onDismiss]);

  const handleTap = () => {
    if (Date.now() - shownAtRef.current < MISSION_STARTING_TAP_GRACE_MS) return;
    onDismiss();
  };

  return (
    <div
      data-testid="mc-mission-starting-card"
      role="status"
      onClick={handleTap}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: MISSION_STARTING_CARD_Z,
        display: 'flex',
        // At the bottom: the banner slides in from the top and may be tall.
        alignItems: 'flex-end',
        justifyContent: 'center',
        paddingBottom: 72,
        // Translucent: the board shows through, the banner sits above it.
        background: 'color-mix(in srgb, var(--mc-bg) 70%, transparent)',
        cursor: 'pointer',
      }}
    >
      <div
        className="mc-panel"
        style={{ padding: '32px 48px', textAlign: 'center', color: 'var(--mc-text)' }}
      >
        <div style={{ fontSize: 64, lineHeight: 1 }}>🚀</div>
        <div style={{ fontSize: 28, fontWeight: 900, marginTop: 12 }}>Mission time!</div>
        <div style={{ fontSize: 16, fontWeight: 700, marginTop: 6, color: 'var(--mc-text-muted)' }}>
          Games are closed while your mission runs.
        </div>
      </div>
    </div>
  );
}
