// Spectator mode: the player owns no club and watches the league run itself.
//
// Every club is run by its own people. The engine still needs one club in
// view (state.userTeam, the club the spectator follows), so that club is run
// the way a buyer's club is: its owner's staff make every call (all decision
// areas delegated), each memo is settled the day it arrives as the staff
// recommend, press questions lapse, and the GM makes every draft pick. The
// player has no money in the game, no succession and no achievements.
//
// On top of that sit the things a spectator watches for: alerts (upsets,
// playoff results, champions, records and milestones, big trades, coaching
// changes, star injuries, league business) kept in `state.spectator.alerts`,
// and the stops an auto-play run makes (`spectatorStop`). Season recaps and
// the comparison with real history are worked out from the save's own
// history (`history.seasons`) and the real seasons in data/real-history
// (pipeline/real_history.py), so nothing extra is stored for them.
import realJson from "../../data/real-history/seasons.json";
import { salaryCap } from "./contracts";
import { DAY, minuteOf, nowMinute } from "./clock";
import { addDays } from "./dates";
import { advanceTo } from "./season";
import { AREA_KEYS, openMemos, setMode } from "./delegation";
import { draftState } from "./draft";
import { controller } from "./franchisemarket";
import { GAME_BY_ID, GAMES_BY_DATE, RULES, TEAM_BY_ID } from "./league";
import { seasonRecord } from "./seasons";
import { decideMemo } from "./memos";
import { nextId } from "./ids";
import { draftClass } from "./prospects";
import { openQuestions } from "./press";
import { gameTypeLabel } from "./gametime";
import { standings } from "./standings";
import { tenure } from "./takeover";
import type { GameState, ScheduledGame, SeasonRecord } from "./types";

export type AlertKind =
  | "game" | "upset" | "playoffs" | "champion" | "record" | "milestone" | "honors" | "trade" | "coaching"
  | "injury" | "contract" | "draft" | "league" | "ownership" | "discipline" | "retirement";

/** Something worth a spectator's attention. Level 3 stops an auto-play run on "big moments", 2 on "every story". */
export interface SpectatorAlert {
  id: string;
  date: string;
  kind: AlertKind;
  level: 1 | 2 | 3;
  text: string;
  teams?: string[];
  gameId?: string;
}

/** When an auto-play run stops for an alert: never, at the biggest moments, or at every notable story. */
export type StopOn = "never" | "big" | "stories";

export interface SpectatorState {
  since: string;
  /** The season the save started watching in. */
  from: number;
  stopOn: StopOn;
  /** Whether the player picked a club to follow; without one the club in view is only the engine's and the pages stay neutral. */
  follow: boolean;
  alerts: SpectatorAlert[];
  /** How many of today's wire lines were already read into alerts. */
  wire?: { date: string; n: number };
}

const KEEP_ALERTS = 600;

export function isSpectator(state: GameState): boolean {
  return !!state.spectator;
}

export function spectator(state: GameState): SpectatorState {
  return (state.spectator ??= { since: state.date, from: RULES.season, stopOn: "big", follow: true, alerts: [] });
}

/**
 * Turns a new game into a spectator's. The followed club belongs to its real
 * owner, and its staff decide everything; the player's own money is out of it.
 */
export function startAsSpectator(state: GameState, follow = true): void {
  spectator(state).follow = follow;
  const t = tenure(state);
  t.role = "spectator";
  t.stake = 0;
  t.controller = controller(state, state.userTeam);
  t.clubs = [];
  state.ownerName = "Spectator";
  // Nobody tops up a club from a spectator's pocket: club cash is the club's business.
  state.settings.finances = "relaxed";
  delete state.settings.ironman;
  delete state.settings.pause;
  for (const a of AREA_KEYS) setMode(state, a, "delegate", true);
  draftState(state).gmFrom = 1;
}

/** The followed club's decisions, made as its staff recommend: what an owner who backs their people would do. */
function staffRun(state: GameState): void {
  for (const m of openMemos(state)) {
    if (m.status !== "open") continue;
    decideMemo(state, m.id, m.recommend ?? 0, "staff");
  }
  for (const q of openQuestions(state)) q.answer = -1;
  if (state.draft) state.draft.gmFrom = 1;
  if (state.trades) for (const o of state.trades.offers) if (o.status === "open") o.status = "declined";
}

function alert(state: GameState, a: Omit<SpectatorAlert, "id" | "date">): void {
  const s = spectator(state);
  s.alerts.unshift({ id: nextId(state, "alert"), date: state.date, ...a });
  if (s.alerts.length > KEEP_ALERTS) s.alerts.length = KEEP_ALERTS;
}

const name = (t: string) => TEAM_BY_ID[t]?.name ?? t;
const full = (t: string) => (TEAM_BY_ID[t] ? `${TEAM_BY_ID[t].city} ${TEAM_BY_ID[t].name}` : t);

/** Today's finished games: playoff results, champions, upsets, shutouts and shootouts. */
function gameAlerts(state: GameState): void {
  const today: ScheduledGame[] = GAMES_BY_DATE[state.date] ?? [];
  if (!today.length) return;
  const table = standings(state);
  for (const g of today) {
    const r = state.results[g.id];
    if (!r || g.type === "PRE") continue;
    const homeWon = r.homeScore > r.awayScore;
    const tie = r.homeScore === r.awayScore;
    const [w, l] = homeWon ? [r.home, r.away] : [r.away, r.home];
    const [ws, ls] = [Math.max(r.homeScore, r.awayScore), Math.min(r.homeScore, r.awayScore)];
    const score = `${ws}-${ls}${r.overtime ? " in overtime" : ""}`;
    const teams = [r.away, r.home];
    if (g.type === "POST") {
      if (g.round === "SB") {
        alert(state, { kind: "champion", level: 3, text: `The ${full(w)} win ${gameTypeLabel(g)}, beating the ${name(l)} ${score}.`, teams, gameId: g.id });
      } else {
        const round = gameTypeLabel(g);
        const next = g.round === "CONF" ? "go to the Super Bowl" : "advance";
        alert(state, { kind: "playoffs", level: g.round === "CONF" ? 3 : 2, text: `${round}: the ${name(w)} beat the ${name(l)} ${score} and ${next}.`, teams, gameId: g.id });
      }
      continue;
    }
    if (tie) {
      alert(state, { kind: "game", level: 1, text: `${gameTypeLabel(g)}: the ${name(r.away)} and ${name(r.home)} tie ${r.awayScore}-${r.homeScore}.`, teams, gameId: g.id });
      continue;
    }
    // An upset: the loser had a far better record going in (records before this game).
    const before = (t: string, won: boolean) => {
      const x = table[t];
      const wins = x.w - (won ? 1 : 0), losses = x.l - (won ? 0 : 1);
      return { wins, losses, games: wins + losses + x.t, pct: (wins + x.t / 2) / Math.max(1, wins + losses + x.t) };
    };
    const bw = before(w, true), bl = before(l, false);
    if (bl.games >= 4 && bl.pct - bw.pct >= 0.4) {
      alert(state, { kind: "upset", level: 2, text: `Upset: the ${bw.wins}-${bw.losses} ${name(w)} beat the ${bl.wins}-${bl.losses} ${name(l)} ${score}.`, teams, gameId: g.id });
    } else if (ls === 0) {
      alert(state, { kind: "game", level: 1, text: `${gameTypeLabel(g)}: the ${name(w)} shut out the ${name(l)} ${score}.`, teams, gameId: g.id });
    } else if (ws >= 45) {
      alert(state, { kind: "game", level: 1, text: `${gameTypeLabel(g)}: the ${name(w)} put up ${ws} on the ${name(l)} (${score}).`, teams, gameId: g.id });
    }
    // Unbeaten deep into the season, or still winless.
    const x = table[w];
    if (g.type === "REG" && x.l === 0 && x.t === 0 && x.w >= 8) alert(state, { kind: "game", level: 2, text: `The ${full(w)} are ${x.w}-0.`, teams: [w], gameId: g.id });
    const y = table[l];
    if (g.type === "REG" && y.w === 0 && y.t === 0 && y.l >= 10) alert(state, { kind: "game", level: 1, text: `The ${full(l)} fall to 0-${y.l}.`, teams: [l], gameId: g.id });
  }
}

const ROUND_LINE = /^(Week|Preseason|Hall of Fame|Wild Card|Divisional|AFC|NFC|Super Bowl)/;
const HUGE_DEAL = /\$(\d+(?:\.\d)?)M/;

/** Who a wire line is about: every club named in it. */
function teamsIn(text: string): string[] {
  const out: string[] = [];
  for (const t of Object.values(TEAM_BY_ID)) if (text.includes(t.name)) out.push(t.id);
  return out;
}

/** What the league wire says that a spectator would want to know, by topic and wording. */
function wireAlert(text: string, topic: string | undefined, cap: number): Omit<SpectatorAlert, "id" | "date"> | null {
  const teams = teamsIn(text);
  switch (topic) {
    case "games":
      // Game lines are covered from the results; the rest are starters hurt for a while.
      if (ROUND_LINE.test(text)) return null;
      return { kind: "injury", level: / QB /.test(text) && /season|weeks/.test(text) ? 2 : 1, text, teams };
    case "honors":
      if (/career record|Hall of Fame class|NFL Honors/.test(text)) return { kind: /career record/.test(text) ? "record" : "honors", level: 3, text, teams };
      if (/reached .* career/.test(text)) return { kind: "milestone", level: 1, text, teams };
      return { kind: "honors", level: 1, text, teams };
    case "coaching":
      if (/head coach/.test(text) && /\b(hire|fire|fires|hires|out)\b/.test(text)) return { kind: "coaching", level: 2, text, teams };
      if (/general manager/.test(text)) return { kind: "coaching", level: 1, text, teams };
      return null;
    case "trades":
      if (/trade deadline/.test(text)) return { kind: "trade", level: 1, text, teams };
      return { kind: "trade", level: 2, text, teams };
    case "log": {
      if (/^Blockbuster:/.test(text)) return { kind: "trade", level: 3, text: text.replace(/^Blockbuster: /, "Blockbuster trade: "), teams };
      if (/^Trade:/.test(text)) return { kind: "trade", level: 2, text, teams };
      // A deal worth a lot of the cap is news on its own.
      const m = HUGE_DEAL.exec(text);
      if (m && Number(m[1]) * 1e6 >= cap * 0.4 && !/^Report:/.test(text)) return { kind: "contract", level: 2, text, teams };
      return null;
    }
    case "contracts":
    case "freeagency": {
      const m = HUGE_DEAL.exec(text);
      if (m && Number(m[1]) * 1e6 >= cap * 0.4) return { kind: "contract", level: 2, text, teams };
      return null;
    }
    case "ownership":
    case "relocation":
      return { kind: "ownership", level: /sold|sale|approve|move|relocat/i.test(text) ? 3 : 2, text, teams };
    case "labor":
      if (/grievance/.test(text)) return null;
      return { kind: "league", level: /lockout|agreement|ratif|strike/i.test(text) ? 3 : 2, text, teams };
    case "league":
      return { kind: "league", level: /expansion|vote|adopt|approve/i.test(text) ? 2 : 1, text, teams };
    case "stadiums":
      return { kind: "league", level: 1, text, teams };
    case "discipline":
      return /suspend/.test(text) ? { kind: "discipline", level: 1, text, teams } : null;
    case "retirement":
      return { kind: "retirement", level: 1, text, teams };
    case "draft":
      if (/mock draft/.test(text)) return null;
      return { kind: "draft", level: /first overall|No\. 1 pick|first pick/i.test(text) ? 3 : 1, text, teams };
    default:
      return null;
  }
}

function wireAlerts(state: GameState): void {
  const s = spectator(state);
  const today = state.news.filter((n) => n.date === state.date);
  const start = s.wire?.date === state.date ? s.wire.n : 0;
  // Newest first on the wire, so today's earliest lines are at the end of the slice.
  const fresh = today.slice(0, Math.max(0, today.length - start)).reverse();
  const cap = salaryCap(state, RULES.season);
  for (const n of fresh) {
    const a = wireAlert(n.text, n.topic, cap);
    if (a) alert(state, a);
  }
  s.wire = { date: state.date, n: today.length };
}

/** The first pick of each draft, called out on its own. */
function draftAlerts(state: GameState): void {
  const first = state.draft?.made.find((m) => m.overall === 1);
  if (!first) return;
  const s = spectator(state);
  const year = state.date.slice(0, 4);
  if (s.alerts.some((a) => a.kind === "draft" && a.level === 3 && a.date.slice(0, 4) === year)) return;
  const p = draftClass(state.seed).byId[first.player];
  if (!p) return;
  alert(state, { kind: "draft", level: 3, text: `With the first pick of the ${year} draft, the ${full(first.team)} take ${p.position} ${p.name} (${p.school}).`, teams: [first.team] });
}

/** End of each day: the followed club's staff settle the day, then today's alerts are written. */
export function spectatorDaily(state: GameState): void {
  if (!state.spectator) return;
  staffRun(state);
  gameAlerts(state);
  wireAlerts(state);
  draftAlerts(state);
}

/** Fresh alerts at or above a level since an alert id (the newest when a run began). */
export function alertsSince(state: GameState, sinceId: string | undefined, level: number): SpectatorAlert[] {
  const all = state.spectator?.alerts ?? [];
  const out: SpectatorAlert[] = [];
  for (const a of all) {
    if (a.id === sinceId) break;
    if (a.level >= level) out.push(a);
  }
  return out;
}

/** The level an auto-play run stops at, for the spectator's setting. */
export function stopLevel(state: GameState): number {
  const on = state.spectator?.stopOn ?? "big";
  return on === "never" ? 99 : on === "big" ? 3 : 2;
}

// ---- Auto-play ----

/**
 * One beat of watching live: while games are on, the clock moves `minutes`
 * so scores tick; between games it jumps to the next kickoff; after the last
 * game of the day (or on a day without games) it runs to midnight.
 */
export function watchStep(state: GameState, minutes: number): void {
  const now = nowMinute(state);
  const live = !!state.live && Object.keys(state.live).length > 0;
  const next = (GAMES_BY_DATE[state.date] ?? []).filter((g) => !state.results[g.id] && !state.live?.[g.id]).map((g) => minuteOf(g.timeET)).filter((m) => m >= now).sort((a, b) => a - b)[0];
  if (live) advanceTo(state, Math.min(DAY, now + minutes));
  else if (next !== undefined) advanceTo(state, next);
  else advanceTo(state, DAY);
}

/** True while any game is being played or another kicks off later today. */
export function gamesOnToday(state: GameState): boolean {
  if (state.live && Object.keys(state.live).length) return true;
  return (GAMES_BY_DATE[state.date] ?? []).some((g) => !state.results[g.id]);
}

// ---- Where an auto-play run can head ----

export type WatchTarget = "week" | "playoffs" | "superBowl" | "draft" | "opener" | "season";

/** The date a run toward a target ends on: the morning of that day, before the first kickoff. */
export function targetDate(state: GameState, target: WatchTarget): string | null {
  const k = RULES.keyDates;
  const d = state.date;
  const pick = (...dates: (string | undefined)[]) => dates.filter((x): x is string => !!x && x > d).sort()[0] ?? null;
  switch (target) {
    case "week": return addDays(d, 7);
    case "playoffs": return pick(addDays(k.regularSeasonEnd, 1) > d ? firstPlayoffDay() : undefined);
    case "superBowl": return pick(k.superBowl);
    case "draft": return pick(k.draftStart);
    case "opener": return pick(k.regularSeasonStart);
    // The same date a year on.
    case "season": return addDays(d, 365);
  }
}

function firstPlayoffDay(): string | undefined {
  const dates = Object.keys(GAMES_BY_DATE).filter((x) => x > RULES.keyDates.regularSeasonEnd && GAMES_BY_DATE[x].some((g) => g.type === "POST")).sort();
  return dates[0] ?? addDays(RULES.keyDates.regularSeasonEnd, 6);
}

// ---- Real history ----

type RealSeason = Pick<SeasonRecord, "records" | "playoffs" | "champion" | "runnerUp">;
const REAL = realJson as unknown as Record<string, RealSeason>;

/** The real NFL season, when there is one (1980-2025). */
export function realSeason(season: number): RealSeason | undefined {
  return REAL[String(season)];
}

export const REAL_FIRST = Math.min(...Object.keys(REAL).map(Number));
export const REAL_LAST = Math.max(...Object.keys(REAL).map(Number));

export interface SeasonDiff {
  season: number;
  ours: SeasonRecord;
  real?: RealSeason;
  /** Clubs by how many more games they won than they really did. */
  swings: { team: string; ours: [number, number, number]; real: [number, number, number]; diff: number }[];
  /** Playoff clubs that weren't in the real field, and real ones that missed. */
  newIn: string[];
  missed: string[];
}

/** One season set against the real one: records, the playoff field and the champion. */
export function seasonDiff(ours: SeasonRecord): SeasonDiff {
  const real = realSeason(ours.season);
  const swings: SeasonDiff["swings"] = [];
  if (real) {
    for (const [team, r] of Object.entries(ours.records)) {
      const x = real.records[team];
      if (!x) continue;
      swings.push({ team, ours: [r[0], r[1], r[2]], real: [x[0], x[1], x[2]], diff: (r[0] + r[2] / 2) - (x[0] + x[2] / 2) });
    }
    swings.sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff));
  }
  const field = Object.keys(ours.playoffs);
  const realField = real ? Object.keys(real.playoffs) : [];
  return {
    season: ours.season, ours, real, swings,
    newIn: real ? field.filter((t) => !realField.includes(t)) : [],
    missed: real ? realField.filter((t) => !field.includes(t) && ours.records[t]) : [],
  };
}

/**
 * The seasons played since the spectator started watching, oldest first. The
 * current season counts once its Super Bowl is played, before the rollover
 * files it in the history.
 */
export function seasonsWatched(state: GameState): SeasonRecord[] {
  const from = state.spectator?.from ?? 0;
  const out = (state.history?.seasons ?? []).filter((s) => s.season >= from);
  const done = Object.keys(state.results).some((id) => GAME_BY_ID[id]?.round === "SB");
  if (done && !out.some((s) => s.season === RULES.season)) out.push(seasonRecord(state));
  return out;
}

/** Titles by club over the seasons this save has played, beside the real count over the same years. */
export function titleCounts(state: GameState): { team: string; ours: number; real: number }[] {
  const out: Record<string, { ours: number; real: number }> = {};
  for (const s of seasonsWatched(state)) {
    if (s.champion) (out[s.champion] ??= { ours: 0, real: 0 }).ours++;
    const r = realSeason(s.season)?.champion;
    if (r) (out[r] ??= { ours: 0, real: 0 }).real++;
  }
  return Object.entries(out).map(([team, v]) => ({ team, ...v })).sort((a, b) => b.ours - a.ours || b.real - a.real);
}
