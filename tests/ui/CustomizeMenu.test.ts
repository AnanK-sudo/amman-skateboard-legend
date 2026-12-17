import { describe, it, expect, beforeEach } from 'vitest';
import { CustomizeMenu } from '@/ui/CustomizeMenu';
import { Customization } from '@/player/Customization';
import { DECKS } from '@/world/decks';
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
      menu.addSkinRow(skins, 'teta', (id) => picks.push(id));
      expect(pressed('[data-skin]').map((b) => b.dataset.skin)).toEqual(['teta']);
      get('[data-skin=alien]').click();
      expect(picks).toEqual(['alien']);
      expect(pressed('[data-skin]').map((b) => b.dataset.skin)).toEqual(['alien']);
    });

    it('shows a portrait once it arrives', () => {
      menu.addSkinRow(skins, 'teta', () => {});
      menu.setSkinPortrait('alien', 'data:image/png;base64,AAAA');
      const img = get<HTMLImageElement>('[data-skin=alien] img');
      expect(img.getAttribute('src')).toBe('data:image/png;base64,AAAA');
      expect(img.style.visibility).toBe('visible');
      expect(img.alt).toBe('Alien');
    });

    it('offers outfits only for the original skater', () => {
      menu.addSkinRow(skins, 'teta', () => {});
      expect(get('[data-presets]').hidden).toBe(true);
      get('[data-skin=original]').click();
      expect(get('[data-presets]').hidden).toBe(false);
    });
  });
});
