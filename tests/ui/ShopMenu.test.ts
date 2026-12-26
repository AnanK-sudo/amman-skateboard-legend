import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ShopMenu } from '@/ui/ShopMenu';
import { Wallet, readPurse } from '@/progression/shop/Wallet';

let menu: ShopMenu;
const open = (dinars: number) => {
  const boards = ['default'], wallet = new Wallet(readPurse({}), boards), show = vi.fn(), changed = vi.fn();
  let board = 'default';
  wallet.earn(dinars);
  menu = new ShopMenu(wallet, { show, board: () => board, ride: (id) => { board = id; }, changed }, () => menu.hide());
  menu.show();
  return { wallet, show, changed, ridden: () => board, press: (id: string) => menu.root.querySelector<HTMLButtonElement>(`[data-item=${id}]`)!.click() };
};

describe('ShopMenu', () => {
  beforeEach(() => { document.body.innerHTML = ''; });
  afterEach(() => menu.hide());

  it('tries on first, buys on the second press and takes off on the third', () => {
    const { wallet, show, changed, press } = open(50);
    press('cap');
    expect(show).toHaveBeenLastCalledWith({ worn: { head: 'cap' }, board: 'default' });
    expect(wallet.balance).toBe(50);
    expect(changed).not.toHaveBeenCalled();
    press('cap');
    expect(wallet.balance).toBe(30);
    expect(wallet.worn).toEqual({ head: 'cap' });
    expect(changed).toHaveBeenLastCalledWith(true);
    press('cap');
    expect(wallet.worn).toEqual({});
    expect(wallet.balance).toBe(30);
  });

  it('puts back what was only tried on when it closes', () => {
    const { show, press } = open(50);
    press('crown');
    menu.hide();
    expect(show).toHaveBeenLastCalledWith({ worn: {}, board: 'default' });
  });

  it('says how much is missing and does not sell', () => {
    const { wallet, press } = open(50);
    press('crown'); press('crown');
    expect(menu.root.textContent).toContain('JD 450.00 short of Crown');
    expect(wallet.has('crown')).toBe(false);
  });

  it('rides a board that is bought', () => {
    const { ridden, press } = open(60);
    press('taxi');
    expect(ridden()).toBe('default');
    press('taxi');
    expect(ridden()).toBe('taxi');
  });
});
