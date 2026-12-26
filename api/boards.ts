/// <reference types="node" />
import { createHmac } from 'node:crypto';
import { neon } from '@neondatabase/serverless';
import { Limit } from '../server/boards/limit.js';
import { BoardService } from '../server/boards/service.js';

/** Many phones share one address on a mobile network, so this is generous */
const limit = new Limit(180);
const MOST_BYTES = 2000;

function connect(): BoardService | null {
  const url = process.env.DATABASE_URL;
  if (!url) return null;
  const sql = neon(url);
  // The tickets are signed with a key made from the database's own address, so there is no second secret to look after
  return new BoardService((text, params) => sql.query(text, params), createHmac('sha256', url).update('run tickets').digest('hex'));
}
let service: BoardService | null | undefined;

const answer = (status: number, body: unknown): Response => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

export async function POST(request: Request): Promise<Response> {
  if (!limit.allow(request.headers.get('x-real-ip') ?? '')) return answer(429, { error: 'busy' });
  service ??= connect();
  if (!service) return answer(503, { error: 'off' });
  let body: unknown;
  try {
    const text = await request.text();
    if (text.length > MOST_BYTES) return answer(413, { error: 'long' });
    body = JSON.parse(text);
  } catch { return answer(400, { error: 'json' }); }
  try {
    const r = await service.handle(body);
    return answer(r.status, r.body);
  } catch (e) {
    // The message only: a driver's error can hold the address it called
    console.error('boards', (e as { code?: string }).code ?? (e as Error).name);
    return answer(500, { error: 'failed' });
  }
}
