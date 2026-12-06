import { describe, it, expect } from 'vitest';
import { CustomizeMenu } from '@/ui/CustomizeMenu';
import { Customization } from '@/player/Customization';
import type { Stance } from '@/player/anim/mirror';

describe('CustomizeMenu stance toggle', () => {
  it('shows the current stance and flips it on click', () => {
    const menu = new CustomizeMenu(new Customization(), () => {});
    const changes: Stance[] = [];
    menu.addStanceToggle('regular', s => changes.push(s));
    const btn = [...document.querySelectorAll('button')].find(b => b.textContent?.startsWith('STANCE'))!;
    expect(btn.textContent).toBe('STANCE: REGULAR');
    btn.click();
    expect(btn.textContent).toBe('STANCE: GOOFY');
    btn.click();
    expect(changes).toEqual(['goofy', 'regular']);
  });
});

describe('CustomizeMenu deck row', () => {
  it('lets you pick owned decks and refuses locked ones', async () => {
    const { DECKS } = await import('@/world/decks');
    const menu = new CustomizeMenu(new Customization(), () => {});
    const picks: string[] = [];
    menu.addDeckRow(DECKS, () => ['default', 'citadel'], 'default', id => picks.push(id));
    const buttons = [...document.querySelectorAll('button')];
    buttons.find(b => b.textContent === 'CITADEL')!.click();
    buttons.find(b => b.textContent?.startsWith('LOCKED: Cash a 1500'))!.click();
    expect(picks).toEqual(['citadel']);
  });
});

describe('CustomizeMenu rider row', () => {
  const skins = [
    { id: 'teta', name: 'Teta', character: 'Character_51_Female' },
    { id: 'alien', name: 'Alien', character: 'Character_Monster' },
    { id: 'original', name: 'Original', character: null },
  ];
  const riderButtons = () => [...document.querySelectorAll<HTMLButtonElement>('button[data-skin]')];

  it('marks the equipped rider, picks another and moves the mark', () => {
    document.body.replaceChildren();
    const menu = new CustomizeMenu(new Customization(), () => {});
    const picks: string[] = [];
    menu.addSkinRow(skins, 'teta', id => picks.push(id));
    expect(riderButtons().map(b => b.dataset.skin)).toEqual(['teta', 'alien', 'original']);
    expect(riderButtons().filter(b => b.getAttribute('aria-pressed') === 'true').map(b => b.dataset.skin)).toEqual(['teta']);
    riderButtons().find(b => b.dataset.skin === 'alien')!.click();
    expect(picks).toEqual(['alien']);
    expect(riderButtons().filter(b => b.getAttribute('aria-pressed') === 'true').map(b => b.dataset.skin)).toEqual(['alien']);
  });

  it('shows a portrait once it arrives', () => {
    document.body.replaceChildren();
    const menu = new CustomizeMenu(new Customization(), () => {});
    menu.addSkinRow(skins, 'teta', () => {});
    menu.setSkinPortrait('alien', 'data:image/png;base64,AAAA');
    const img = riderButtons().find(b => b.dataset.skin === 'alien')!.querySelector('img')!;
    expect(img.getAttribute('src')).toBe('data:image/png;base64,AAAA');
    expect(img.alt).toBe('Alien');
  });

  it('greys out colour presets unless the original skater is on', () => {
    document.body.replaceChildren();
    const menu = new CustomizeMenu(new Customization(), () => {});
    menu.addSkinRow(skins, 'teta', () => {});
    const presets = document.querySelector<HTMLElement>('[data-presets]')!;
    expect(presets.style.opacity).toBe('0.35');
    riderButtons().find(b => b.dataset.skin === 'original')!.click();
    expect(presets.style.opacity).toBe('1');
  });
});
