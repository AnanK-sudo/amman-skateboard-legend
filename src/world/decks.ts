export type DeckUnlock =
  | { kind: 'owned' }
  | { kind: 'challenges'; prefix: string; count: number }
  | { kind: 'combo'; points: number }
  | { kind: 'zoneComplete' }
  /** Bought in the shop, for so many dinars */
  | { kind: 'price'; jd: number };

export interface DeckDef {
  id: string;
  name: string;
  wheelColor: number;
  /** Paints the underside graphic; the canvas is long (nose on the left) and short */
  paint(ctx: CanvasRenderingContext2D, w: number, h: number): void;
  unlock: DeckUnlock;
  /** Shown on a locked deck in Customize */
  hint: string;
}

const band = (ctx: CanvasRenderingContext2D, colors: string[], w: number, h: number): void => {
  const step = h / colors.length;
  colors.forEach((c, i) => { ctx.fillStyle = c; ctx.fillRect(0, i * step, w, step + 1); });
};

const label = (ctx: CanvasRenderingContext2D, text: string, x: number, y: number, color: string, size: number): void => {
  ctx.fillStyle = color;
  ctx.font = `bold ${size}px Impact, Arial Black, sans-serif`;
  ctx.fillText(text, x, y);
};

export const DECKS: DeckDef[] = [
  {
    id: 'default', name: 'Starter', wheelColor: 0xf2efe6, unlock: { kind: 'owned' }, hint: '',
    paint(ctx, w, h) {
      ctx.fillStyle = '#7d4fc4'; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#9b72dd'; ctx.fillRect(0, h * 0.42, w, h * 0.16);
      label(ctx, 'AMMAN', w * 0.36, h * 0.62, '#f4e9ff', h * 0.34);
    },
  },
  {
    id: 'citadel', name: 'Citadel', wheelColor: 0xe9c46a, unlock: { kind: 'challenges', prefix: 'park_', count: 3 }, hint: '3 Skate Park challenges',
    paint(ctx, w, h) {
      band(ctx, ['#e8a850', '#e99a4a', '#d9844a', '#c86f45'], w, h);
      ctx.fillStyle = '#f3e6c8';
      // Temple of Hercules columns on a base
      ctx.fillRect(w * 0.25, h * 0.78, w * 0.5, h * 0.08);
      for (let i = 0; i < 6; i++) ctx.fillRect(w * (0.28 + i * 0.08), h * 0.2, w * 0.035, h * 0.58);
      ctx.fillRect(w * 0.26, h * 0.14, w * 0.48, h * 0.07);
    },
  },
  {
    id: 'rainbow', name: 'Rainbow Street', wheelColor: 0x2a9d8f, unlock: { kind: 'challenges', prefix: 'street_', count: 3 }, hint: '3 Street Spot challenges',
    paint(ctx, w, h) {
      ctx.fillStyle = '#1d3557'; ctx.fillRect(0, 0, w, h);
      const colors = ['#e9c46a', '#f4a261', '#e76f51', '#2a9d8f', '#a8dadc', '#f1faee'];
      for (let i = 0; i < 18; i++) {
        const bw = w / 18;
        const bh = h * (0.3 + ((i * 37) % 50) / 100);
        ctx.fillStyle = colors[i % colors.length];
        ctx.fillRect(i * bw, h - bh, bw - 2, bh);
        ctx.fillStyle = '#1d3557';
        ctx.fillRect(i * bw + bw * 0.3, h - bh + bh * 0.2, bw * 0.3, bh * 0.15);
      }
    },
  },
  {
    id: 'jasmine', name: 'Jasmine', wheelColor: 0xffffff, unlock: { kind: 'combo', points: 1500 }, hint: 'Cash a 1500-point combo',
    paint(ctx, w, h) {
      ctx.fillStyle = '#2d6a4f'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#95d5b2'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(0, h / 2);
      for (let x = 0; x <= w; x += 8) ctx.lineTo(x, h / 2 + Math.sin(x / 28) * h * 0.25);
      ctx.stroke();
      ctx.fillStyle = '#fefae0';
      for (let x = 20; x < w; x += 46) {
        const y = h / 2 + Math.sin(x / 28) * h * 0.25;
        for (let p = 0; p < 5; p++) {
          const a = (p / 5) * Math.PI * 2;
          ctx.beginPath(); ctx.arc(x + Math.cos(a) * 6, y + Math.sin(a) * 6, 5, 0, Math.PI * 2); ctx.fill();
        }
      }
    },
  },
  {
    id: 'desert', name: 'Desert Sun', wheelColor: 0xe76f51, unlock: { kind: 'challenges', prefix: 'amman_', count: 5 }, hint: '5 Old Amman challenges',
    paint(ctx, w, h) {
      band(ctx, ['#3d1f4a', '#7a2e4f', '#c4534a', '#ee964b'], w, h * 0.7);
      ctx.fillStyle = '#ffd166';
      ctx.beginPath(); ctx.arc(w * 0.5, h * 0.62, h * 0.22, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#b5562f';
      ctx.beginPath(); ctx.moveTo(0, h);
      for (let x = 0; x <= w; x += 10) ctx.lineTo(x, h * 0.7 - Math.sin(x / 70) * h * 0.12);
      ctx.lineTo(w, h); ctx.closePath(); ctx.fill();
    },
  },
  {
    id: 'qahwa', name: 'Qahwa', wheelColor: 0xc79a3f, unlock: { kind: 'challenges', prefix: 'town_', count: 3 }, hint: '3 goals around town',
    paint(ctx, w, h) {
      ctx.fillStyle = '#3a221a'; ctx.fillRect(0, 0, w, h);
      // Beans in rows, and a brass band with the pot on it
      for (let i = 0; i < 26; i++) {
        const x = ((i * 0.618) % 1) * w, y = h * (0.12 + ((i * 0.37) % 1) * 0.76);
        ctx.save(); ctx.translate(x, y); ctx.rotate(i * 1.3);
        ctx.fillStyle = i % 3 ? '#5e3826' : '#714630';
        ctx.beginPath(); ctx.arc(-h * 0.03, 0, h * 0.066, 0, Math.PI * 2); ctx.arc(h * 0.03, 0, h * 0.066, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#2a1711'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(-h * 0.09, 0); ctx.lineTo(0, h * 0.02); ctx.lineTo(h * 0.09, 0); ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = '#c79a3f'; ctx.fillRect(w * 0.33, 0, w * 0.34, h);
      ctx.fillStyle = '#3a221a';
      ctx.beginPath(); ctx.moveTo(w * 0.455, h * 0.24); ctx.lineTo(w * 0.545, h * 0.24); ctx.lineTo(w * 0.53, h * 0.42); ctx.lineTo(w * 0.57, h * 0.8); ctx.lineTo(w * 0.43, h * 0.8); ctx.lineTo(w * 0.47, h * 0.42); ctx.closePath(); ctx.fill();
      ctx.fillRect(w * 0.54, h * 0.3, w * 0.09, h * 0.09);
    },
  },
  {
    id: 'graffiti', name: 'Graffiti', wheelColor: 0x06d6a0, unlock: { kind: 'zoneComplete' }, hint: 'Every challenge in one zone',
    paint(ctx, w, h) {
      ctx.fillStyle = '#111'; ctx.fillRect(0, 0, w, h);
      const colors = ['#ff006e', '#fb5607', '#ffbe0b', '#3a86ff', '#8338ec', '#06d6a0'];
      for (let i = 0; i < 40; i++) {
        ctx.fillStyle = colors[i % colors.length];
        ctx.beginPath(); ctx.arc((i * 97) % w, (i * 53) % h, 4 + (i % 5) * 3, 0, Math.PI * 2); ctx.fill();
      }
      label(ctx, 'WALLAH', w * 0.3, h * 0.66, '#ffbe0b', h * 0.42);
    },
  },
  {
    id: 'olive', name: 'Zaytoun', wheelColor: 0xb9c46a, unlock: { kind: 'price', jd: 25 }, hint: 'JD 25 in the shop',
    paint(ctx, w, h) {
      ctx.fillStyle = '#e9e2c4'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#6b5a33'; ctx.lineWidth = h * 0.05;
      ctx.beginPath(); ctx.moveTo(w * 0.04, h * 0.62); ctx.quadraticCurveTo(w * 0.5, h * 0.2, w * 0.96, h * 0.5); ctx.stroke();
      for (let i = 0; i < 22; i++) {
        const t = 0.05 + (i / 22) * 0.9, up = i % 2 ? 1 : -1, x = w * t, y = h * (0.62 - Math.sin(t * Math.PI) * 0.24 - (t - 0.05) * 0.1) + up * h * 0.16;
        ctx.save(); ctx.translate(x, y); ctx.rotate(up * 0.7 + 0.2);
        ctx.fillStyle = i % 3 ? '#5d7a3a' : '#7f9a55'; ctx.beginPath(); ctx.ellipse(0, 0, h * 0.2, h * 0.06, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
        if (i % 4 === 1) { ctx.fillStyle = '#3f2f3f'; ctx.beginPath(); ctx.arc(x + h * 0.14, y - up * h * 0.02, h * 0.075, 0, Math.PI * 2); ctx.fill(); }
      }
    },
  },
  {
    id: 'keffiyeh', name: 'Shemagh', wheelColor: 0xc21f2b, unlock: { kind: 'price', jd: 30 }, hint: 'JD 30 in the shop',
    paint(ctx, w, h) {
      ctx.fillStyle = '#f6f1ea'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#c21f2b'; ctx.lineWidth = h * 0.035;
      const s = h * 0.17;
      for (let y = 0, r = 0; y < h; y += s, r++) for (let x = (r % 2) * s * 0.5; x < w + s; x += s) {
        ctx.beginPath(); ctx.moveTo(x - s * 0.3, y + s * 0.2); ctx.lineTo(x + s * 0.3, y + s * 0.8); ctx.moveTo(x + s * 0.3, y + s * 0.2); ctx.lineTo(x - s * 0.3, y + s * 0.8); ctx.stroke();
      }
      ctx.fillStyle = '#c21f2b'; ctx.fillRect(w * 0.12, 0, w * 0.02, h); ctx.fillRect(w * 0.86, 0, w * 0.02, h);
    },
  },
  {
    id: 'deadsea', name: 'Dead Sea', wheelColor: 0xffffff, unlock: { kind: 'price', jd: 40 }, hint: 'JD 40 in the shop',
    paint(ctx, w, h) {
      band(ctx, ['#0d4f6c', '#1a7f9c', '#39abb8', '#8fd6cf'], w, h);
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      for (let i = 0; i < 70; i++) { const x = ((i * 0.618) % 1) * w, y = h * (1 - ((i * 0.37) % 1) ** 2 * 0.55), r = h * (0.02 + ((i * 0.23) % 1) * 0.05); ctx.beginPath(); for (let k = 0; k < 6; k++) ctx.lineTo(x + Math.cos(k * 1.047) * r, y + Math.sin(k * 1.047) * r); ctx.fill(); }
      ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2;
      for (let k = 0; k < 3; k++) { ctx.beginPath(); for (let x = 0; x <= w; x += 8) ctx.lineTo(x, h * (0.16 + k * 0.15) + Math.sin(x / 26 + k) * h * 0.03); ctx.stroke(); }
    },
  },
  {
    id: 'petra', name: 'Petra', wheelColor: 0xe2a07a, unlock: { kind: 'price', jd: 50 }, hint: 'JD 50 in the shop',
    paint(ctx, w, h) {
      const rock = ['#8f3f33', '#b4553f', '#cf7a55', '#e2a07a', '#c4644a', '#9c4838'];
      for (let i = 0; i < 24; i++) {
        ctx.fillStyle = rock[i % rock.length]; ctx.beginPath(); ctx.moveTo(0, h);
        for (let x = 0; x <= w; x += 10) ctx.lineTo(x, h * (i / 22 - 0.06) + Math.sin(x / 60 + i * 0.5) * h * 0.07);
        ctx.lineTo(w, h); ctx.fill();
      }
      // The Treasury, lying along the board
      ctx.fillStyle = '#5b231d'; ctx.fillRect(w * 0.4, h * 0.1, w * 0.2, h * 0.86);
      ctx.fillStyle = '#efbd97';
      for (let i = 0; i < 5; i++) { ctx.fillRect(w * (0.412 + i * 0.041), h * 0.58, w * 0.013, h * 0.36); if (i !== 2) ctx.fillRect(w * (0.412 + i * 0.041), h * 0.24, w * 0.013, h * 0.22); }
      ctx.fillRect(w * 0.4, h * 0.48, w * 0.2, h * 0.07); ctx.fillRect(w * 0.4, h * 0.17, w * 0.2, h * 0.05);
      ctx.beginPath(); ctx.arc(w * 0.5, h * 0.3, h * 0.1, Math.PI, 0); ctx.fill();
    },
  },
  {
    id: 'taxi', name: 'Taxi', wheelColor: 0x15110f, unlock: { kind: 'price', jd: 60 }, hint: 'JD 60 in the shop',
    paint(ctx, w, h) {
      ctx.fillStyle = '#f2b51d'; ctx.fillRect(0, 0, w, h);
      const s = h * 0.12;
      ctx.fillStyle = '#15110f';
      for (let r = 0; r < 2; r++) for (let x = r * s; x < w; x += s * 2) { ctx.fillRect(x, h * 0.06 + r * s, s, s); ctx.fillRect(x, h * 0.7 + r * s, s, s); }
      ctx.save(); ctx.textAlign = 'center'; ctx.font = `bold ${h * 0.38}px Arial, sans-serif`; ctx.fillText('تكسي', w / 2, h * 0.6); ctx.restore();
    },
  },
  {
    id: 'nights', name: 'Amman Nights', wheelColor: 0x6a5cff, unlock: { kind: 'price', jd: 90 }, hint: 'JD 90 in the shop',
    paint(ctx, w, h) {
      band(ctx, ['#0b1030', '#141a48', '#232463', '#3a2f78'], w, h);
      ctx.fillStyle = '#f7eedc'; ctx.beginPath(); ctx.arc(w * 0.8, h * 0.26, h * 0.13, 0, Math.PI * 2); ctx.fill();
      // Houses up the hill, each with its lights
      for (let i = 0; i < 44; i++) {
        const x = ((i * 0.618) % 1) * w, y = h * (0.42 + ((i * 0.29) % 1) * 0.5), s = h * (0.14 + ((i * 0.41) % 1) * 0.1);
        ctx.fillStyle = i % 2 ? '#1a1b3a' : '#24244c'; ctx.fillRect(x, y, s * 1.2, s * 2);
        ctx.fillStyle = i % 5 ? '#ffd166' : '#2fffb0';
        for (let k = 0; k < 4; k++) if ((i + k) % 3) ctx.fillRect(x + s * (0.2 + (k % 2) * 0.5), y + s * (0.2 + (k >> 1) * 0.5), s * 0.2, s * 0.24);
      }
    },
  },
  {
    id: 'gold', name: 'Dahab', wheelColor: 0xffd76a, unlock: { kind: 'price', jd: 400 }, hint: 'JD 400 in the shop',
    paint(ctx, w, h) {
      const g = ctx.createLinearGradient(0, 0, w, h);
      if (g) { for (const [at, c] of [[0, '#8a5a12'], [0.2, '#f6cf63'], [0.35, '#fff3b8'], [0.5, '#d99a26'], [0.7, '#ffe38a'], [1, '#8a5a12']] as const) g.addColorStop(at, c); ctx.fillStyle = g; } else ctx.fillStyle = '#e0ae3c';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(90,54,8,0.7)'; ctx.lineWidth = 3;
      // Eight-pointed stars, as on a brass tray
      for (let i = 0; i < 9; i++) { const x = w * (0.06 + i * 0.11), r = h * 0.3; for (const t of [0, Math.PI / 4]) { ctx.beginPath(); for (let k = 0; k <= 4; k++) ctx.lineTo(x + Math.cos(t + (k * Math.PI) / 2) * r, h / 2 + Math.sin(t + (k * Math.PI) / 2) * r); ctx.stroke(); } }
    },
  },
];

export function deckById(id: string): DeckDef {
  return DECKS.find(d => d.id === id) ?? DECKS[0];
}
