/** What the band plays: pure data, so it can be checked without any sound */

export type Voice = 'oud' | 'bass' | 'pad' | 'doum' | 'tek' | 'ka' | 'kick' | 'snare' | 'hat';

export interface Note {
  /** Sixteenths from the start of the bar */
  step: number;
  voice: Voice;
  /** MIDI pitch; drums have none */
  pitch?: number;
  /** In sixteenths */
  length?: number;
  level: number;
}

export const BPM = 94;
export const STEPS = 16;
/** Seconds per sixteenth; the off ones come a little late */
export const STEP = 60 / BPM / 4;
export const SWING = 0.16;

/** Maqam Hijaz on D, the scale of half the songs on an Amman taxi radio: D Eb F# G A Bb C */
const HIJAZ = [0, 1, 4, 5, 7, 8, 10];
const ROOT = 62;
export const inHijaz = (pitch: number) => HIJAZ.includes((((pitch - ROOT) % 12) + 12) % 12);
/** Scale degree to pitch; degrees run past the octave both ways */
const degree = (d: number) => ROOT + 12 * Math.floor(d / 7) + HIJAZ[((d % 7) + 7) % 7];

/** Four bars of harmony per section: root of the bass and the notes held over it */
const PROGRESSION = [
  { bass: 0, chord: [0, 2, 4] }, { bass: 1, chord: [1, 3, 5] }, { bass: 3, chord: [3, 5, 7] }, { bass: 0, chord: [0, 2, 4] },
  { bass: 5, chord: [5, 7, 9] }, { bass: 6, chord: [6, 8, 10] }, { bass: 1, chord: [1, 3, 5] }, { bass: 0, chord: [0, 2, 4] },
];

/** Melodic cells in steps of the scale from wherever the line stands: [step, move, length] */
const CELLS: [number, number, number][][] = [
  [[0, 0, 3], [3, 1, 1], [4, -1, 2], [6, -1, 2], [10, 1, 2], [12, 0, 4]],
  [[0, 2, 2], [2, -1, 2], [4, -1, 2], [7, 1, 1], [8, -1, 6]],
  [[2, 0, 1], [3, 1, 1], [4, 1, 3], [8, -1, 1], [9, -1, 1], [10, -1, 4]],
  [[0, 0, 6], [8, 1, 1], [9, -1, 1], [10, -1, 1], [11, 1, 1], [12, -1, 4]],
  [[0, 4, 2], [3, -1, 1], [4, -1, 2], [6, -1, 2], [8, -1, 2], [11, 1, 1], [12, -1, 3]],
];

/** Maqsum, the rhythm under most Arabic pop: D T - T D - T - */
const MAQSUM: [number, Voice, number][] = [[0, 'doum', 1], [2, 'tek', 0.8], [6, 'tek', 0.8], [8, 'doum', 0.95], [12, 'tek', 0.85]];
const FILL: [number, Voice, number][] = [[3, 'ka', 0.3], [5, 'ka', 0.35], [10, 'ka', 0.4], [11, 'ka', 0.3], [14, 'ka', 0.45], [15, 'ka', 0.35]];

/** The same bar number always gives the same noise, so a song can be told apart and tested */
function random(seed: number): () => number {
  let a = (seed * 2654435761) | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Intensity each layer needs: the oud every other bar, the oud in all of them, the busy drums, the oud reaching up */
const OUD_IN = 0.2;
const OUD_ON = 0.4;
const BUSY_IN = 0.6;
const HIGH_IN = 0.8;

/**
 * One bar. The song goes round in 32: eight bars of drums and bass, eight with the oud, eight busier, eight that thin out.
 * An intensity, 0 to 1, decides who plays instead. Bass and harmony stay the same whatever it is, so layers come and go in one song.
 */
export function bar(n: number, intensity: number | null = null): Note[] {
  const notes: Note[] = [], rnd = random(n + 1), hats = random(n + 1001);
  const section = Math.floor((n % 32) / 8), inSection = n % 8, { bass, chord } = PROGRESSION[inSection];
  const last = inSection === 7, written = intensity === null, even = inSection % 2 === 0;
  const busy = written ? section === 2 : intensity >= BUSY_IN, thin = written && section === 3;
  // Every other bar answers with silence while the tune thins out, and while the oud is only coming in
  const oud = written ? section > 0 && (even || !thin) : intensity >= OUD_ON || (intensity >= OUD_IN && even);
  const high = written ? busy && inSection % 4 === 2 : intensity >= HIGH_IN && even && inSection !== 4;

  for (const [step, voice, level] of MAQSUM) notes.push({ step, voice, level });
  for (const [step, voice, level] of FILL) if (rnd() < (busy ? 0.85 : 0.5)) notes.push({ step, voice, level });

  if (!(thin && inSection < 4)) {
    for (const step of [0, 7, 10]) if (step !== 7 || rnd() < 0.6) notes.push({ step, voice: 'kick', level: step === 0 ? 1 : 0.8 });
    for (const step of [4, 12]) notes.push({ step, voice: 'snare', level: 0.8 });
    if (last) for (const step of [13, 14, 15]) notes.push({ step, voice: 'snare', level: 0.25 + (step - 13) * 0.15 });
    for (let step = 0; step < STEPS; step += busy ? 1 : 2) notes.push({ step, voice: 'hat', level: step % 4 === 2 ? 0.5 : 0.2 + hats() * 0.12 });
  }

  const low = degree(bass) - 24;
  notes.push({ step: 0, voice: 'bass', pitch: low, length: 5, level: 1 });
  notes.push({ step: 7, voice: 'bass', pitch: low, length: 2, level: 0.8 });
  notes.push({ step: 10, voice: 'bass', pitch: rnd() < 0.4 ? low + 12 : degree(bass + 4) - 24, length: 3, level: 0.85 });
  if (rnd() < 0.5) notes.push({ step: 14, voice: 'bass', pitch: degree(PROGRESSION[(inSection + 1) % 8].bass + 1) - 24, length: 2, level: 0.7 });

  for (const d of chord) notes.push({ step: 0, voice: 'pad', pitch: degree(d) - 12, length: STEPS, level: thin ? 0.8 : 0.55 });

  if (oud) {
    let at = chord[Math.floor(rnd() * 3)] + (high ? 4 : 0);
    const cell = last ? CELLS[3] : CELLS[Math.floor(rnd() * CELLS.length)];
    for (const [step, move, length] of cell) {
      at += move;
      notes.push({ step, voice: 'oud', pitch: degree(at), length, level: step === 0 ? 1 : 0.8 });
      // Long notes shake, the way a plectrum does on an oud
      if (length >= 4 && rnd() < 0.5) for (let s = step + 1; s < step + length; s++) notes.push({ step: s, voice: 'oud', pitch: degree(at), length: 1, level: 0.35 });
    }
  }
  return notes.sort((a, b) => a.step - b.step);
}
