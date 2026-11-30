import { motion } from 'framer-motion';
import { GAME_IDS, type GameId } from '../skills/types';
import { gameCoinPrice, type GamePriceRefusal } from '../store/gamePrice';

interface GameSelectorOverlayProps {
    onSelect: (game: GameId) => void;
    onClose: () => void;
    /** Why a priced game cannot be paid for now (store/gamePrice.ts); its card is greyed out and says so. */
    refusals: Partial<Record<GameId, GamePriceRefusal>>;
}

/** What a refused card says: short enough for a child to read at a glance. */
const REFUSAL_TEXT: Record<GamePriceRefusal, string> = {
    'bank-short': 'Not enough coins in the bank',
    locked: '🔒 Bank locked',
    'window-closed': 'Game time is over',
    'no-session': 'Not available now',
};

interface GameCard {
    emoji: string;
    title: string;
    blurb: string;
    titleColor: string;
    background: string;
    border: string;
    /** Same shape as `border` with other numbers, so Framer can tween between them. */
    hoverBorder: string;
}

/** One card per game: a game missing here is a compile error (Record over GameId). */
const GAME_CARDS: Record<GameId, GameCard> = {
    snake: {
        emoji: '🐍',
        title: 'Snake Game',
        blurb: 'Guide the snake, eat healthy food, and dodge obstacles!',
        titleColor: '#4ade80',
        background: 'linear-gradient(135deg, rgba(34, 197, 94, 0.05), rgba(22, 163, 74, 0.1))',
        border: '2px solid rgba(34, 197, 94, 0.15)',
        hoverBorder: '2px solid rgba(74, 222, 128, 0.4)',
    },
    blocks: {
        emoji: '🚀',
        title: 'Space Rescue',
        blurb: 'Drag and drop space debris blocks to clear the rocket path!',
        titleColor: '#38bdf8',
        background: 'linear-gradient(135deg, rgba(56, 189, 248, 0.05), rgba(2, 132, 199, 0.1))',
        border: '2px solid rgba(56, 189, 248, 0.15)',
        hoverBorder: '2px solid rgba(56, 189, 248, 0.4)',
    },
    fruits: {
        emoji: '🍉',
        title: 'Fruit Merge',
        blurb: 'Drop & merge fruits to make the biggest watermelon!',
        titleColor: '#4ade80',
        background: 'linear-gradient(135deg, rgba(34, 197, 94, 0.05), rgba(22, 163, 74, 0.1))',
        border: '2px solid rgba(34, 197, 94, 0.15)',
        hoverBorder: '2px solid rgba(74, 222, 128, 0.4)',
    },
    // Teal and violet, the colours of the game's own play field (mc.css tokens, no raw hex).
    invaders: {
        emoji: '🦠',
        title: 'Microbe Patrol',
        blurb: 'Fly left and right and zap the germs before they reach you!',
        titleColor: 'var(--mc-mint)',
        background: 'linear-gradient(135deg, color-mix(in srgb, var(--mc-chart-teal) 10%, transparent), color-mix(in srgb, var(--mc-chart-violet) 22%, transparent))',
        border: '2px solid color-mix(in srgb, var(--mc-purple) 22%, transparent)',
        hoverBorder: '2px solid color-mix(in srgb, var(--mc-purple) 55%, transparent)',
    },
};

export function GameSelectorOverlay({ onSelect, onClose, refusals }: GameSelectorOverlayProps) {
    return (
        <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            style={{
                position: 'fixed', inset: 0, zIndex: 1000,
                background: 'rgba(0, 0, 0, 0.85)', backdropFilter: 'blur(6px)',
                display: 'flex', alignItems: 'center', justifyContent: 'center'
            }}
        >
            <motion.div
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.92, opacity: 0 }}
                transition={{ type: 'spring', stiffness: 300, damping: 24 }}
                style={{
                    background: 'linear-gradient(145deg, #1e293b, #0f172a)',
                    border: '2px solid rgba(255, 255, 255, 0.08)',
                    borderRadius: 28,
                    padding: '32px 36px 36px',
                    width: 'min(580px, 90vw)',
                    boxShadow: '0 25px 80px rgba(0,0,0,0.6), inset 0 1px 0 rgba(255,255,255,0.06)',
                    display: 'flex', flexDirection: 'column', gap: 24,
                    position: 'relative'
                }}
            >
                {/* Close Button */}
                <button
                    onClick={onClose}
                    style={{
                        position: 'absolute', top: 20, right: 20,
                        background: 'rgba(255, 255, 255, 0.06)', border: 'none',
                        borderRadius: '50%', width: 32, height: 32,
                        color: '#94a3b8', cursor: 'pointer', fontSize: 14,
                        display: 'flex', alignItems: 'center', justifyContent: 'center'
                    }}
                >
                    ✕
                </button>

                {/* Title */}
                <div style={{ textAlign: 'center', marginTop: 8 }}>
                    <h2 style={{ fontSize: 22, fontWeight: 900, color: '#f8fafc', margin: '0 0 6px', fontFamily: "'Nunito', sans-serif" }}>
                        Choose Quick Game 🕹️
                    </h2>
                    <p style={{ fontSize: 13, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', margin: 0 }}>
                        Select a game to play and earn your bonus
                    </p>
                </div>

                {/* Game cards: 2x2, so four fit the 580 px panel at a finger-friendly size. */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 18, width: '100%' }}>
                    {GAME_IDS.map(id => {
                        const card = GAME_CARDS[id];
                        const coins = gameCoinPrice(id);
                        const refusal = refusals[id];
                        return (
                            <motion.button
                                key={id}
                                data-testid={`game-card-${id}`}
                                disabled={refusal !== undefined}
                                whileHover={refusal ? undefined : { scale: 1.04, border: card.hoverBorder }}
                                whileTap={refusal ? undefined : { scale: 0.98 }}
                                onClick={() => onSelect(id)}
                                style={{
                                    position: 'relative',
                                    height: 180, borderRadius: 20,
                                    background: card.background,
                                    border: card.border,
                                    padding: 20, cursor: refusal ? 'not-allowed' : 'pointer', display: 'flex',
                                    flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                                    gap: 12, textAlign: 'center', transition: 'border-color 0.2s',
                                    opacity: refusal ? 0.5 : 1,
                                }}
                            >
                                {coins > 0 && (
                                    // Paid on top of the game token the goal already took (owner, 2026-11-30).
                                    <span
                                        data-testid={`game-price-${id}`}
                                        title={`Costs ${coins} ${coins === 1 ? 'coin' : 'coins'} from your bank too`}
                                        style={{
                                            position: 'absolute', top: 10, right: 10,
                                            padding: '3px 10px', borderRadius: 999,
                                            background: 'linear-gradient(180deg, var(--mc-coin-gold-light), var(--mc-coin-gold-mid))',
                                            border: '1.5px solid var(--mc-coin-gold-dark)',
                                            color: 'var(--mc-text)', fontSize: 14, fontWeight: 900,
                                            fontFamily: "'Nunito', sans-serif",
                                        }}
                                    >
                                        +{coins} 🪙
                                    </span>
                                )}
                                <span style={{ fontSize: 48 }}>{card.emoji}</span>
                                <div>
                                    <div style={{ fontSize: 16, fontWeight: 900, color: card.titleColor, fontFamily: "'Nunito', sans-serif" }}>
                                        {card.title}
                                    </div>
                                    {refusal ? (
                                        // Instead of the pitch: a refused payment writes no log line, so the card says why.
                                        <p data-testid={`game-refusal-${id}`} style={{ fontSize: 13, fontWeight: 800, color: 'var(--mc-amber)', margin: '4px 0 0', lineHeight: 1.3 }}>
                                            {REFUSAL_TEXT[refusal]}
                                        </p>
                                    ) : (
                                        <p style={{ fontSize: 11, color: '#94a3b8', margin: '4px 0 0', lineHeight: 1.3 }}>
                                            {card.blurb}
                                        </p>
                                    )}
                                </div>
                            </motion.button>
                        );
                    })}
                </div>
            </motion.div>
        </motion.div>
    );
}
