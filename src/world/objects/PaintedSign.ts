import * as THREE from 'three';

const PIXELS = 160;

type Ink = CanvasRenderingContext2D;

/** Lettering in the game's Arabic face, centred on x, y. All in metres */
export function lettering(c: Ink, text: string, x: number, y: number, size: number, color: string, widest?: number): void {
  c.font = `${size}px Lalezar, sans-serif`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.direction = 'rtl';
  c.fillStyle = color;
  c.fillText(text, x, y, widest);
}

/** A flat panel facing +Z painted in metres from its top left. What is left bare shows what is behind it */
export function paintedPanel(width: number, height: number, letters: string, paint: (c: Ink) => void, lit = false): THREE.Mesh {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * PIXELS);
  canvas.height = Math.round(height * PIXELS);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const draw = () => {
    const c = canvas.getContext('2d');
    if (!c) return;
    c.setTransform(PIXELS, 0, 0, PIXELS, 0, 0);
    c.clearRect(0, 0, width, height);
    paint(c);
    map.needsUpdate = true;
  };
  draw();
  // The Arabic letters sit in their own font file, fetched only when asked for
  void document.fonts?.load('40px Lalezar', letters).then(draw, () => undefined);
  const look = { map, transparent: true, depthWrite: false };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), lit ? new THREE.MeshBasicMaterial(look) : new THREE.MeshStandardMaterial({ ...look, roughness: 0.5 }));
  mesh.name = 'sign';
  mesh.receiveShadow = !lit;
  return mesh;
}

export interface SignStyle { back: string; ink: string; /** Lit from inside, so it reads the same day and night */ lit?: boolean; /** Letter height as a share of the sign */ size?: number }

/** Boards of one size painted on one sheet, so a street full of them is one draw. Returns the nth, again from the start after the last */
export function signSheet(boards: { text: string; back: string; ink: string }[], width: number, height: number): (n: number) => THREE.Mesh {
  const sheet = paintedPanel(width, height * boards.length, boards.map((b) => b.text).join(''), (c) => boards.forEach(({ text, back, ink }, i) => {
    c.fillStyle = ink;
    c.fillRect(0, i * height, width, height);
    c.fillStyle = back;
    c.fillRect(0.04, i * height + 0.04, width - 0.08, height - 0.08);
    lettering(c, text, width / 2, (i + 0.54) * height, height * 0.74, ink, width * 0.86);
  }));
  const material = sheet.material as THREE.Material;
  material.transparent = false;
  material.depthWrite = true;
  return (n) => {
    const geo = new THREE.PlaneGeometry(width, height), uv = geo.attributes.uv, row = n % boards.length;
    for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - (row + 1 - uv.getY(i)) / boards.length);
    const mesh = new THREE.Mesh(geo, material);
    mesh.name = 'sign';
    return mesh;
  };
}

/** A board with one line of lettering */
export function paintedSign(text: string, width: number, height: number, { back, ink, lit = false, size = 0.78 }: SignStyle): THREE.Mesh {
  return paintedPanel(width, height, text, (c) => {
    c.fillStyle = back;
    c.fillRect(0, 0, width, height);
    lettering(c, text, width / 2, height * 0.54, height * size, ink, width * 0.94);
  }, lit);
}
