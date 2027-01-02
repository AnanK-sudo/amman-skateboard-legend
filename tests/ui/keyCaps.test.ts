import { afterEach, expect, it } from 'vitest';
import { nameKeys, withKeys } from '@/ui/dom';

afterEach(() => { nameKeys(null); document.body.replaceChildren(); });

it('renames key caps already on the page, and gives them their own names back', () => {
  document.body.append(...withKeys('Press [J] for a kickflip, without [W]'));
  nameKeys({ J: 'X' });
  expect(document.body.textContent).toBe('Press X for a kickflip, without W');
  nameKeys(null);
  expect(document.body.textContent).toBe('Press J for a kickflip, without W');
});
