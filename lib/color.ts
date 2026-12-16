export type RgbaColor = { r: number; g: number; b: number; a: number };

const HEX6 = /^#([0-9a-fA-F]{6})$/;
const RGBA = /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*(?:,\s*(0|1|0?\.\d+)\s*)?\)$/i;

// Accepts either a 6-digit hex (#RRGGBB) or an rgb()/rgba() string — the two
// formats the accent-colour field and the native/manual swatch inputs can
// both produce. Returns null for anything else so callers can reject it.
export function parseColor(input: string): RgbaColor | null {
  const value = input.trim();

  const hexMatch = value.match(HEX6);
  if (hexMatch) {
    const num = parseInt(hexMatch[1], 16);
    return { r: (num >> 16) & 0xff, g: (num >> 8) & 0xff, b: num & 0xff, a: 1 };
  }

  const rgbaMatch = value.match(RGBA);
  if (rgbaMatch) {
    const r = parseInt(rgbaMatch[1], 10);
    const g = parseInt(rgbaMatch[2], 10);
    const b = parseInt(rgbaMatch[3], 10);
    if (r > 255 || g > 255 || b > 255) return null;
    const a = rgbaMatch[4] !== undefined ? parseFloat(rgbaMatch[4]) : 1;
    return { r, g, b, a };
  }

  return null;
}

export function isValidColor(input: string): boolean {
  return parseColor(input) !== null;
}

export function toRgbaString(color: RgbaColor): string {
  return `rgba(${Math.round(color.r)}, ${Math.round(color.g)}, ${Math.round(color.b)}, ${color.a})`;
}

// Alpha is dropped — native <input type="color"> only understands solid
// #RRGGBB, so this is only used to seed/sync that picker, not for anything
// that needs to preserve a transparent accent colour.
export function toHexString(color: RgbaColor): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return `#${[clamp(color.r), clamp(color.g), clamp(color.b)].map((c) => c.toString(16).padStart(2, "0")).join("")}`;
}

// Multiplies brightness by (1 + percent) — negative percent darkens
// (used for --accent-hover/--accent-text), clamped to a valid channel range.
export function shade(color: RgbaColor, percent: number): RgbaColor {
  const clamp = (v: number) => Math.max(0, Math.min(255, v));
  return {
    r: clamp(color.r * (1 + percent)),
    g: clamp(color.g * (1 + percent)),
    b: clamp(color.b * (1 + percent)),
    a: color.a,
  };
}

// Blends toward white by `percent` (0 = original colour, 1 = white) — used
// for the pale "selected chip" background (--mto-chip-bg).
export function tint(color: RgbaColor, percent: number): RgbaColor {
  const mix = (c: number) => c + (255 - c) * percent;
  return { r: mix(color.r), g: mix(color.g), b: mix(color.b), a: color.a };
}

export function contrastColor(color: RgbaColor): string {
  const brightness = (color.r * 299 + color.g * 587 + color.b * 114) / 1000;
  return brightness < 128 ? "#FFFFFF" : "#111318";
}
