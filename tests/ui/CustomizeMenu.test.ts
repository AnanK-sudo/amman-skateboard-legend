import { describe, it, expect, beforeEach } from 'vitest';
import { CustomizeMenu } from '@/ui/CustomizeMenu';
import { Customization } from '@/player/Customization';
import { DECKS } from '@/world/decks';
import { RIDERS } from '@/player/riderStats';
import type { Stance } from '@/player/anim/mirror';

const pressed = (sel: string) => [...document.querySelectorAll<HTMLElement>(`${sel}[aria-pressed="true"]`)];
const get = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!;

describe('CustomizeMenu', () => {
  let menu: CustomizeMenu;
  beforeEach(() => {
    document.body.replaceChildren();
    menu = new CustomizeMenu(new Customization(), () => {});
  });

  it('shows the stance and changes it', () => {
    const changes: Stance[] = [];
    menu.addStanceToggle('regular', (s) => changes.push(s));
    expect(pressed('[data-stance]').map((b) => b.dataset.stance)).toEqual(['regular']);
    get('[data-stance=goofy]').click();
    expect(pressed('[data-stance]').map((b) => b.dataset.stance)).toEqual(['goofy']);
    get('[data-stance=regular]').click();
    expect(changes).toEqual(['goofy', 'regular']);
  });

  it('lets you pick owned decks, refuses locked ones and says what earns them', () => {
    const picks: string[] = [], owned = ['default', 'citadel'];
    menu.addDeckRow(DECKS, () => owned, 'default', (id) => picks.push(id));
    const locked = DECKS.find((d) => d.unlock.kind === 'combo')!;
    const tile = get<HTMLButtonElement>(`[data-deck=${locked.id}]`);
    get('[data-deck=citadel]').click();
    tile.click();
    expect(picks).toEqual(['citadel']);
    expect(tile.textContent).toContain(locked.hint);
    owned.push(locked.id);
    menu.refreshDecks();
    tile.click();
    expect(picks).toEqual(['citadel', locked.id]);
  });

  describe('riders', () => {
    const skins = [
      { id: 'teta', name: 'Teta', character: 'Character_51_Female' },
      { id: 'alien', name: 'Alien', character: 'Character_Monster' },
      { id: 'original', name: 'Original', character: null },
    ];

    it('marks the equipped rider, picks another and moves the mark', () => {
      const picks: string[] = [];
      menu.addSkinRow(skins, 'teta', async (id) => { picks.push(id); return true; });
      expect(pressed('[data-skin]').map((b) => b.dataset.skin)).toEqual(['teta']);
      get('[data-skin=alien]').click();
      expect(picks).toEqual(['alien']);
      expect(pressed('[data-skin]').map((b) => b.dataset.skin)).toEqual(['alien']);
    });

    it('compares the rider you look at with the one you ride, and after picking still with the one you had', () => {
      menu.addSkinRow(skins, 'teta', async () => true);
      const card = get('.rider-card'), stat = (key: string) => get(`[data-stat=${key}]`);
      expect(card.textContent).toContain('Teta');
      expect(card.querySelectorAll('.up, .down')).toHaveLength(0);
      for (const act of ['focus', 'click'] as const) {
        get('[data-skin=alien]')[act]();
        expect(card.textContent).toContain('Alien');
        expect(card.textContent).toContain('Teta');
        expect(card.textContent).toContain(RIDERS.alien.trait.text);
        expect(stat('pop').className).toBe('up');
        expect(stat('speed').className).toBe('down');
      }
      // Moving on: the new rider is now the one to compare with
      get('[data-skin=original]').focus();
      expect(card.textContent).toContain('Original');
      expect(card.textContent).toContain('Alien');
      expect(stat('pop').className).toBe('down');
      get('[data-skin=original]').blur();
      expect(card.textContent).toContain('Alien');
      expect(card.textContent).not.toContain('Original');
    });

    it('picks once, however often the same rider is pressed, and opens on the rider you have', () => {
      const picks: string[] = [];
      menu.addSkinRow(skins, 'alien', async (id) => { picks.push(id); return true; });
      expect([...document.querySelectorAll<HTMLElement>('[data-first]')].map((b) => b.dataset.skin)).toEqual(['alien']);
      get('[data-skin=teta]').click();
      get('[data-skin=teta]').click();
      expect(picks).toEqual(['teta']);
      expect([...document.querySelectorAll<HTMLElement>('[data-first]')].map((b) => b.dataset.skin)).toEqual(['teta']);
    });

    it('goes back to the rider you have, and says so, when the new one cannot be loaded', async () => {
      menu.addSkinRow(skins, 'teta', async (id) => id === 'original');
      get('[data-skin=alien]').click();
      await new Promise((r) => setTimeout(r));
      expect(pressed('[data-skin]').map((b) => b.dataset.skin)).toEqual(['teta']);
      expect(get('.rider-card').textContent).toContain('Teta');
      expect(get('[role=status]').textContent).toBe('Alien could not be loaded. Try again with internet.');
      get('[data-skin=original]').click();
      await new Promise((r) => setTimeout(r));
      expect(get('[role=status]').hidden).toBe(true);
      get('[data-skin=alien]').click();
      await new Promise((r) => setTimeout(r));
      expect(pressed('[data-skin]').map((b) => b.dataset.skin)).toEqual(['original']);
    });

    it('shows the only rider there is without a row to pick from', () => {
      menu.showRider(skins[2]);
      expect(get('.rider-card').textContent).toContain('Original');
      expect(document.querySelector('.riders')).toBeNull();
    });

    it('shows a portrait once it arrives', () => {
      menu.addSkinRow(skins, 'teta', async () => true);
      menu.setSkinPortrait('alien', 'data:image/png;base64,AAAA');
      const img = get<HTMLImageElement>('[data-skin=alien] img');
      expect(img.getAttribute('src')).toBe('data:image/png;base64,AAAA');
      expect(img.style.visibility).toBe('visible');
      expect(img.alt).toBe('Alien');
    });

    it('offers outfits only for the original skater', () => {
      menu.addSkinRow(skins, 'teta', async () => true);
      expect(get('[data-presets]').hidden).toBe(true);
      get('[data-skin=original]').click();
      expect(get('[data-presets]').hidden).toBe(false);
    });
  });
});
