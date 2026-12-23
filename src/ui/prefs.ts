// Per-viewer display preferences (text size, contrast, which Today panels show).
// They live in this browser only; every read and write tolerates blocked storage.
export interface Prefs {
  textSize: number;
  contrast: "normal" | "high";
  hidden: string[];
  /** Step through your own games a drive at a time when you play them from the Today page. */
  followGames: boolean;
  /** Draw the players on the field view and act out the plays it can. */
  animate: boolean;
  /** The field view as a TV broadcast in 3D, in the home club's building (the new view), instead of the drawn field. */
  broadcast: boolean;
  /** Sidebar sections the owner has folded away. */
  navClosed: string[];
  /** Light or dark pages, or follow the device. */
  theme: "auto" | "light" | "dark";
  /** The Roster page as the depth-chart board or the full table. */
  rosterView: "board" | "table";
  /** Pages pinned to the top of the sidebar, in the order they were pinned. */
  pinned: string[];
  /** Sound cues (results, achievements, the crowd on the field view): off, low or full. */
  sound: "off" | "low" | "full";
  /** How much the new view draws: the full broadcast, or lighter for a slower device. */
  quality: "high" | "standard" | "low";
  /** Season recaps already shown, as "seed:season", so each one opens once. */
  recaps: string[];
  /** The last version whose "what's new" notice this viewer has seen. */
  seenVersion: string;
}

const KEY = "nfl-owner-prefs";
const DEFAULTS: Prefs = { textSize: 1, contrast: "normal", hidden: [], followGames: true, animate: true, broadcast: false, navClosed: [], theme: "auto", rosterView: "board", pinned: [], sound: "low", quality: "high", recaps: [], seenVersion: "" };

export function readPrefs(): Prefs {
  try {
    const raw = window.localStorage.getItem(KEY);
    return raw ? { ...DEFAULTS, ...JSON.parse(raw) } : { ...DEFAULTS };
  } catch {
    return { ...DEFAULTS };
  }
}

export function writePrefs(p: Prefs): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    // Storage blocked: the preference lasts for this visit only.
  }
  applyPrefs(p);
  // Controls that show a preference elsewhere on the page (the header's mute button) follow along.
  try {
    window.dispatchEvent(new Event("nfl-prefs"));
  } catch {
    // No window: nothing else to tell.
  }
}

export function applyPrefs(p: Prefs = readPrefs()): void {
  const root = document.documentElement;
  root.style.fontSize = `${Math.round(16 * p.textSize)}px`;
  if (p.contrast === "high") root.setAttribute("data-contrast", "high");
  else root.removeAttribute("data-contrast");
  if (p.theme === "light" || p.theme === "dark") root.setAttribute("data-theme", p.theme);
  else root.removeAttribute("data-theme");
}
