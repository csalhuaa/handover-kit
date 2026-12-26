function hexToRgb(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  const v = m ? m[1] : '1F3A5F';
  return [0, 2, 4].map((i) => Number.parseInt(v.slice(i, i + 2), 16)) as [number, number, number];
}

/** Mixes `hex` with white; `amount` 0 = white, 1 = the colour itself. */
export function tint(hex: string, amount: number): string {
  const rgb = hexToRgb(hex).map((c) => Math.round(255 - (255 - c) * amount));
  return `#${rgb.map((c) => c.toString(16).padStart(2, '0')).join('')}`;
}
