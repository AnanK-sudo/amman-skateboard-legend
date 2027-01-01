import { beforeEach, describe, expect, it } from 'vitest';
import { Settings } from '@/core/Settings';

describe('Settings', () => {
  beforeEach(() => localStorage.clear());

  it('reads a camera shake saved as on or off as a strength', () => {
    localStorage.setItem('anan_skate_settings', JSON.stringify({ shake: false }));
    expect(new Settings().values.shake).toBe(0);
    localStorage.setItem('anan_skate_settings', JSON.stringify({ shake: true }));
    expect(new Settings().values.shake).toBe(1);
  });

  it('keeps the camera settings between visits', () => {
    const s = new Settings();
    s.set('wide', 8);
    s.set('height', 'high');
    s.set('trickCamera', false);
    expect(new Settings().values).toMatchObject({ wide: 8, height: 'high', trickCamera: false, shake: 1 });
  });
});
