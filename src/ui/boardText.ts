import { el } from './dom';
import { MEDAL_NAMES, type Medal, type MedalStanding } from '@/progression/boards/medals';
import type { DailyPlan } from '@/progression/boards/daily';
import type { RunPlace, ZoneRecord } from '@/progression/boards/RunBoards';
import type { Period } from '@/progression/boards/types';

export const num = (v: number): string => Math.round(v).toLocaleString('en');
const PERIOD_WORDS: Record<Period, string> = { day: 'today', week: 'this week', all: 'all time' };
const TIME_WORDS = { day: 'by day', sunset: 'at sunset', night: 'at night' };

export function ordinal(n: number): string {
  const teen = n % 100 > 10 && n % 100 < 14;
  return `${n}${(teen ? '' : ['', 'st', 'nd', 'rd'][n % 10]) || 'th'}`;
}

export function toNextMedal(s: MedalStanding): string {
  return s.next ? `${num(s.next.points)} to ${s.next.medal === 'legend' ? 'Legend' : s.next.medal}` : 'Nothing above it';
}

export const medalBadge = (medal: Medal): HTMLElement => el(`span.medal.${medal}` as 'span', null, MEDAL_NAMES[medal]);

export function recordText(zone: string, r: ZoneRecord): string {
  if (!r.run && !r.combo) return `No scores in ${zone} yet. ${toNextMedal(r)}.`;
  const run = r.run ? `Run ${num(r.run)}${r.medal ? `, ${MEDAL_NAMES[r.medal].toLowerCase()}` : ''}. ${toNextMedal(r)}.` : `No run yet. ${toNextMedal(r)}.`;
  return r.combo ? `${run} Combo ${num(r.combo)}.` : run;
}

export const dailyText = (zone: string, plan: DailyPlan): string => `${zone} ${TIME_WORDS[plan.time]}. ${plan.twist.rule}.`;

export function placeText(p: RunPlace): string {
  if (!p.made) return 'No new place on the board.';
  const place = `${ordinal(p.made.rank)} ${PERIOD_WORDS[p.made.period]}.`;
  if (!p.ahead) return place;
  const by = num(p.ahead.points);
  return p.ahead.points === 0 ? `${place} Level with ${p.ahead.mine ? 'your best' : p.ahead.name}.` : `${place} ${p.ahead.mine ? `${by} behind your own` : `${p.ahead.name} is ${by} ahead`}.`;
}

/** What the run beat, in one line */
export function beatText(score: number, combo: number, before: RunPlace['before'], daily: boolean): string {
  const where = daily ? 'today' : 'here';
  if (score <= 0 && before.run <= 0) return 'Nothing banked.';
  if (score <= before.run) return `Your best ${where} is ${num(before.run)}.`;
  const run = before.run > 0 ? `New best ${where}, up from ${num(before.run)}.` : `Your first score ${where}.`;
  return !daily && before.combo > 0 && combo > before.combo ? `${run} Best combo too, up from ${num(before.combo)}.` : run;
}
