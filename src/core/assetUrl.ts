import versions from 'virtual:versions';

/** Where a file from public/ is. Its version goes along, so the copy kept on the device (public/sw.js) is always the right one */
export function assetUrl(path: string): string {
  const file = path.replace(/^\//, ''), v = versions[file];
  return import.meta.env.BASE_URL + file + (v ? `?v=${v}` : '');
}

/** Every versioned file of this build */
export function allAssets(): string[] { return Object.keys(versions).map(assetUrl); }
