/// <reference types="node" />
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Mode } from '../../src/progression/boards/types.js';

/** Handed out when a run, a shift or a sitting starts, and needed to put a score up */
export interface Ticket {
  id: string;
  /** The hashed player it was made for */
  player: string;
  mode: Mode;
  zone: string;
  /** When, by the server's clock */
  at: number;
}

const mac = (body: string, key: string): Buffer => createHmac('sha256', key).update(body).digest();

export function seal(ticket: Ticket, key: string): string {
  const body = Buffer.from(JSON.stringify(ticket)).toString('base64url');
  return `${body}.${mac(body, key).toString('base64url')}`;
}

/** null for anything this server did not hand out itself */
export function unseal(text: unknown, key: string): Ticket | null {
  if (typeof text !== 'string') return null;
  const [body, sign] = text.split('.');
  if (!body || !sign) return null;
  const given = Buffer.from(sign, 'base64url'), right = mac(body, key);
  if (given.length !== right.length || !timingSafeEqual(given, right)) return null;
  return JSON.parse(Buffer.from(body, 'base64url').toString()) as Ticket;
}
