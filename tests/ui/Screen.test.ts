import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Screen } from '@/ui/Screen';
import { TrickList } from '@/ui/TrickList';

const key = (code: string) => document.dispatchEvent(new KeyboardEvent('keydown', { code, cancelable: true }));

describe('Screen', () => {
  beforeEach(() => document.body.replaceChildren());

  it('goes back on Escape, only while it is up', () => {
    const s = new Screen('a', 'A'), back = vi.fn();
    s.setOnBack(back);
    key('Escape');
    expect(back).not.toHaveBeenCalled();
    s.show();
    key('Escape');
    expect(back).toHaveBeenCalledTimes(1);
    s.hide();
    key('Escape');
    expect(back).toHaveBeenCalledTimes(1);
  });

  it('one Escape closes one screen: the one behind it does not close too', () => {
    const under = new Screen('u', 'U'), over = new Screen('o', 'O'), back = vi.fn();
    under.setOnBack(back);
    over.setOnBack(() => { over.hide(); under.show(); });
    over.show();
    key('Escape');
    expect(under.isVisible).toBe(true);
    expect(back).not.toHaveBeenCalled();
  });

  it('T closes the trick list it opened', () => {
    const list: TrickList = new TrickList(() => list.hide());
    list.show();
    key('KeyT');
    expect(list.isVisible).toBe(false);
  });
});
