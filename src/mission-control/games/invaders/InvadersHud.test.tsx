// The HUD weapon strip (design-v2-weapons.md section 8): owned weapons only, in WEAPON_IDS order,
// one pip per track level (3, 5, 7 or 10), a round dot for a main step and a diamond for a sub step.
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { WEAPON_IDS, type WeaponId, type WeaponLevels } from './types';
import { Pips, WeaponStrip } from './InvadersHud';

const BASE: WeaponLevels = { cannon: 1, split: 0, pierce: 0, missile: 0, electric: 0, laser: 0 };

/** Table 2.5 written out: M = main step, S = sub step, level 1 first. */
const TABLE_2_5: Readonly<Record<WeaponId, string>> = {
    cannon: 'MMMMM',
    split: 'MMMMM',
    pierce: 'MMM',
    missile: 'MMSMSMM',
    electric: 'MSMSMSMSMS',
    laser: 'MMSMSMSMSS',
};

function pipsOf(item: HTMLElement): HTMLElement[] {
    return [...item.querySelectorAll<HTMLElement>('[data-step]')];
}

describe('WeaponStrip', () => {
    it('lists the owned weapons only, in WEAPON_IDS order (the cannon always)', () => {
        render(<WeaponStrip weapons={{ ...BASE, laser: 2, pierce: 1 }} />);
        const items = screen.getAllByRole('listitem');
        expect(items.map(li => li.dataset.weapon)).toEqual(['cannon', 'pierce', 'laser']);
        render(<WeaponStrip weapons={{ ...BASE, cannon: 0 }} />); // a bad level is repaired: the cannon stays
        expect(screen.getAllByRole('list', { name: 'Weapons' })[1].querySelectorAll('li')).toHaveLength(1);
    });

    it('draws 5 / 5 / 3 / 7 / 10 / 10 pips, with a diamond exactly at the sub positions of table 2.5', () => {
        render(<WeaponStrip weapons={{ cannon: 2, split: 1, pierce: 3, missile: 4, electric: 9, laser: 3 }} />);
        for (const item of screen.getAllByRole('listitem')) {
            const id = WEAPON_IDS.find(w => w === item.dataset.weapon);
            if (id === undefined) throw new Error(`not a weapon: ${item.dataset.weapon}`);
            const shape = pipsOf(item).map(p => (p.dataset.step === 'sub' ? 'S' : 'M')).join('');
            expect(shape, id).toBe(TABLE_2_5[id]);
        }
        expect(screen.getAllByRole('listitem')).toHaveLength(WEAPON_IDS.length);
    });

    it('fills the pips reached and outlines the rest; the strip never highlights a next pip', () => {
        render(<WeaponStrip weapons={{ ...BASE, missile: 3 }} />);
        const missile = screen.getAllByRole('listitem').find(li => li.dataset.weapon === 'missile');
        if (!missile) throw new Error('no missile in the strip');
        expect(pipsOf(missile).map(p => p.dataset.state)).toEqual(['on', 'on', 'on', 'off', 'off', 'off', 'off']);
        expect(missile.getAttribute('aria-label')).toBe('Rockets level 3');
    });

    it('a level past the max fills the whole row, never more pips', () => {
        render(<WeaponStrip weapons={{ ...BASE, pierce: 9 }} />);
        const pierce = screen.getAllByRole('listitem').find(li => li.dataset.weapon === 'pierce');
        expect(pierce && pipsOf(pierce).map(p => p.dataset.state)).toEqual(['on', 'on', 'on']);
    });
});

describe('Pips', () => {
    it('marks the next pip when asked, and none at the max', () => {
        const { container, rerender } = render(<Pips weapon="electric" level={4} next />);
        const states = () => [...container.querySelectorAll<HTMLElement>('[data-step]')].map(p => p.dataset.state);
        expect(states()).toEqual(['on', 'on', 'on', 'on', 'next', 'off', 'off', 'off', 'off', 'off']);
        rerender(<Pips weapon="pierce" level={3} next />);
        expect(states()).toEqual(['on', 'on', 'on']);
        rerender(<Pips weapon="pierce" level={0} next />);
        expect(states()).toEqual(['next', 'off', 'off']);
    });
});
