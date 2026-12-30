// The club's own building around every page. Each room keeps its material
// (the desk's walnut, the film room's chalkboard, the war room's cork) but is
// built in the owner's club colors: the sidebar is the club's locker-room
// wall, the masthead pictures take the club's color grade, and the club's
// name is painted big behind each page's title in the club's lettering.
//
// The looks are made up for the game: a lettering family and a stripe
// pattern per club, loosely after each club's uniform tradition, and a third
// color where the club wears one. No logos or wordmarks.
import { TEAM_COLORS } from "../engine/teamColors";

/** The lettering painted on the club's walls: block (varsity), classic (serif) or modern (condensed). */
export type Lettering = "block" | "classic" | "modern";
/** The stripe the club wears on its walls, after its sleeves and helmet. */
export type Stripe = "sleeve" | "triple" | "helmet" | "slash" | "chevron" | "panel";

interface Look { lettering: Lettering; stripe: Stripe; third?: string }

export const CLUB_LOOK: Record<string, Look> = {
  ARI: { lettering: "modern", stripe: "slash", third: "#000000" },
  ATL: { lettering: "modern", stripe: "slash", third: "#A5ACAF" },
  BAL: { lettering: "modern", stripe: "chevron", third: "#000000" },
  BUF: { lettering: "modern", stripe: "helmet", third: "#FFFFFF" },
  CAR: { lettering: "modern", stripe: "slash", third: "#BFC0BF" },
  CHI: { lettering: "block", stripe: "sleeve", third: "#FFFFFF" },
  CIN: { lettering: "block", stripe: "slash", third: "#FFFFFF" },
  CLE: { lettering: "block", stripe: "triple", third: "#FFFFFF" },
  DAL: { lettering: "classic", stripe: "helmet", third: "#FFFFFF" },
  DEN: { lettering: "modern", stripe: "slash", third: "#FFFFFF" },
  DET: { lettering: "modern", stripe: "sleeve", third: "#000000" },
  GB: { lettering: "classic", stripe: "triple", third: "#FFFFFF" },
  HOU: { lettering: "modern", stripe: "panel", third: "#FFFFFF" },
  IND: { lettering: "classic", stripe: "sleeve", third: "#FFFFFF" },
  JAX: { lettering: "modern", stripe: "slash", third: "#101820" },
  KC: { lettering: "block", stripe: "sleeve", third: "#FFFFFF" },
  LA: { lettering: "modern", stripe: "chevron", third: "#FFFFFF" },
  LAC: { lettering: "modern", stripe: "chevron", third: "#FFFFFF" },
  LV: { lettering: "block", stripe: "helmet", third: "#FFFFFF" },
  MIA: { lettering: "modern", stripe: "sleeve", third: "#005778" },
  MIN: { lettering: "block", stripe: "chevron", third: "#FFFFFF" },
  NE: { lettering: "modern", stripe: "helmet", third: "#B0B7BC" },
  NO: { lettering: "classic", stripe: "panel", third: "#FFFFFF" },
  NYG: { lettering: "classic", stripe: "helmet", third: "#A5ACAF" },
  NYJ: { lettering: "classic", stripe: "sleeve", third: "#000000" },
  PHI: { lettering: "modern", stripe: "panel", third: "#000000" },
  PIT: { lettering: "block", stripe: "triple", third: "#FFFFFF" },
  SEA: { lettering: "modern", stripe: "panel", third: "#A5ACAF" },
  SF: { lettering: "classic", stripe: "triple", third: "#FFFFFF" },
  TB: { lettering: "modern", stripe: "slash", third: "#FF7900" },
  TEN: { lettering: "modern", stripe: "chevron", third: "#C8102E" },
  WAS: { lettering: "classic", stripe: "triple", third: "#FFFFFF" },
};

/** A club the table doesn't know (expansion, a custom pack) gets a steady look from its id. */
function lookOf(team: string): Look {
  if (CLUB_LOOK[team]) return CLUB_LOOK[team];
  let h = 0;
  for (const ch of team) h = (h * 31 + ch.charCodeAt(0)) % 997;
  const letterings: Lettering[] = ["block", "classic", "modern"];
  const stripes: Stripe[] = ["sleeve", "triple", "helmet", "slash", "chevron", "panel"];
  return { lettering: letterings[h % 3], stripe: stripes[h % 6], third: "#FFFFFF" };
}

type RGB = [number, number, number];

/** A color as numbers: #rgb, #rrggbb or hsl(h s% l%). */
function rgbOf(c: string): RGB {
  const s = c.trim();
  const hsl = /^hsl\(\s*([\d.]+)\s+([\d.]+)%\s+([\d.]+)%\s*\)$/i.exec(s);
  if (hsl) return fromHsl(+hsl[1], +hsl[2] / 100, +hsl[3] / 100);
  let hex = s.replace("#", "");
  if (hex.length === 3) hex = hex.split("").map((x) => x + x).join("");
  const n = parseInt(hex.padEnd(6, "0").slice(0, 6), 16) || 0;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function hex([r, g, b]: RGB): string {
  return "#" + [r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("");
}

function toHsl([r, g, b]: RGB): [number, number, number] {
  const R = r / 255, G = g / 255, B = b / 255;
  const max = Math.max(R, G, B), min = Math.min(R, G, B), l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === R ? (G - B) / d + (G < B ? 6 : 0) : max === G ? (B - R) / d + 2 : (R - G) / d + 4;
  return [h * 60, s, l];
}

function fromHsl(h: number, s: number, l: number): RGB {
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [f(0) * 255, f(8) * 255, f(4) * 255];
}

/** Relative luminance, as the contrast rules count it. */
function lum(c: RGB): number {
  const ch = c.map((v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}

export function contrast(a: string, b: string): number {
  const [x, y] = [lum(rgbOf(a)), lum(rgbOf(b))].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

/** The same hue at another lightness (saturation kept, capped for very loud colors). */
function atLightness(c: string, l: number, maxSat = 1): string {
  const [h, s] = toHsl(rgbOf(c));
  return hex(fromHsl(h, Math.min(s, maxSat), l));
}

/** Walks a color's lightness until it reads at `ratio` against `ground`. */
function readable(c: string, ground: string, ratio: number): string {
  if (contrast(c, ground) >= ratio) return hex(rgbOf(c));
  const [h, s, l0] = toHsl(rgbOf(c));
  const darker = lum(rgbOf(ground)) > 0.4;
  for (let i = 1; i <= 40; i++) {
    const l = darker ? l0 - i * 0.02 : l0 + i * 0.02;
    if (l < 0 || l > 1) break;
    const out = hex(fromHsl(h, s, l));
    if (contrast(out, ground) >= ratio) return out;
  }
  return darker ? "#10161d" : "#f2f5f7";
}

/** A gray-ish color: black, white, silver. */
function neutral(c: string): boolean {
  const [, s, l] = toHsl(rgbOf(c));
  return s < 0.15 || l < 0.08 || l > 0.94;
}

export interface ClubTheme {
  /** CSS custom properties laid on the page root. */
  vars: Record<string, string>;
  lettering: Lettering;
  stripe: Stripe;
}

/**
 * The club's palette worked out for the page:
 * - `--club-1/2/3` its colors as worn (stripes, the nameplate);
 * - `--club-deep` a near-black of its main hue, the walls of every room;
 * - `--club-glint` its brightest color made to read on those walls;
 * - `--club-accent-l`/`-d` an accent that reads on light and dark panels;
 * - `--club-hue` the wash over the page.
 * A club whose main color is black or silver (Las Vegas) builds from its
 * second color's hue instead, so its rooms stay silver and black.
 */
export function clubTheme(team: string): ClubTheme {
  const [a, b] = TEAM_COLORS[team] ?? fallbackColors(team);
  const look = lookOf(team);
  const third = look.third ?? "#FFFFFF";
  const main = neutral(a) && !neutral(b) ? b : a;
  const [, sMain] = toHsl(rgbOf(main));
  const deep = neutral(main) ? "#0b0c0e" : atLightness(main, 0.1, Math.max(0.35, Math.min(0.75, sMain)));
  // The glint: the most colorful of the club's colors, lifted until it shows on the walls.
  const vivid = [a, b, third].filter((c) => !neutral(c)).sort((x, y) => toHsl(rgbOf(y))[1] - toHsl(rgbOf(x))[1]);
  const glintFrom = vivid.find((c) => c !== main) ?? vivid[0] ?? "#c9d1d8";
  const glint = readable(glintFrom, deep, 6.5);
  // The accent stays the club's main color when it reads; else the second.
  const pick = (ground: string) => {
    const options = [main, b, a].filter((c) => !neutral(c));
    const fine = options.find((c) => contrast(c, ground) >= 3.2);
    return fine ? hex(rgbOf(fine)) : readable(options[0] ?? "#5b6671", ground, 3.2);
  };
  const vars: Record<string, string> = {
    "--club-1": hex(rgbOf(a)),
    "--club-2": hex(rgbOf(b)),
    "--club-3": hex(rgbOf(third)),
    "--club-deep": deep,
    "--club-glint": glint,
    "--club-accent-l": pick("#ffffff"),
    "--club-accent-d": pick("#161d23"),
    "--club-hue": neutral(main) ? "#6f767c" : hex(rgbOf(main)),
    "--club-on-1": contrast(a, "#ffffff") >= contrast(a, "#10161d") ? "#ffffff" : "#10161d",
  };
  return { vars, lettering: look.lettering, stripe: look.stripe };
}

/** The made-up pair `colorsOf` gives a club the table doesn't know, as hex. */
function fallbackColors(team: string): [string, string] {
  let h = 0;
  for (const ch of team) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return [hex(fromHsl(h, 0.55, 0.32)), hex(fromHsl((h + 150) % 360, 0.6, 0.55))];
}

const ALL_VARS = Object.keys(clubTheme("DET").vars);

/** Puts the club's building around the page, or takes it down (title screen, the league-wide spectator). */
export function applyClubTheme(team: string | null): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  if (!team) {
    for (const k of ALL_VARS) root.style.removeProperty(k);
    delete root.dataset.club;
    delete root.dataset.lettering;
    delete root.dataset.stripe;
    return;
  }
  const t = clubTheme(team);
  for (const [k, v] of Object.entries(t.vars)) root.style.setProperty(k, v);
  root.dataset.club = team;
  root.dataset.lettering = t.lettering;
  root.dataset.stripe = t.stripe;
}
