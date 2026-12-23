/**
 * Text colour for a filled chip: white or near-black, whichever contrasts
 * more with the fill (WCAG relative luminance). Activity types carry
 * org-chosen colours, so a light one would otherwise put white text below AA.
 * Non-hex fills (theme var() accents) keep white: the theme picks those for it.
 */
const DARK = '#111827';
const LIGHT = '#ffffff';

function channel(v: number): number {
  const c = v / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

export function luminance(hex: string): number | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = Number.parseInt(m[1]!, 16);
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
}

export function readableTextOn(fill: string): string {
  const l = luminance(fill);
  if (l === null) return LIGHT;
  const onWhite = 1.05 / (l + 0.05);
  const onDark = (l + 0.05) / (luminance(DARK)! + 0.05);
  return onDark > onWhite ? DARK : LIGHT;
}
