// Pieces of spectator mode shared by its pages: the watch bar in the header
// (play, speed, jump-to, when to stop), game tiles with a Watch button, the
// list of story alerts and the end-of-season card.
import { useEffect } from "react";
import { GAME_BY_ID, RULES, TEAM_BY_ID, PLAYER_BY_ID } from "../engine/league";
import { liveGame } from "../engine/clock";
import { gamesOnToday, realSeason, targetDate, type AlertKind, type SpectatorAlert, type StopOn, type WatchTarget } from "../engine/spectator";
import { seasonRecord } from "../engine/seasons";
import type { GameState } from "../engine/types";
import { TEAM_COLORS } from "../engine/teamColors";
import { shortDate } from "../engine/dates";
import { Score } from "./Score";
import { TeamBadge } from "./gfx";
import { useUi } from "./ui";
import { cue } from "./sound";
import { CountUp } from "./kit";
import type { Screen } from "./nav";

/** How fast auto-play runs: live by the game clock, quicker live, a day a beat, or a week a beat. */
export type Speed = "live" | "quick" | "days" | "weeks";

export const SPEEDS: { id: Speed; label: string; what: string }[] = [
  { id: "live", label: "Live", what: "Games play out on the clock, a few minutes a beat; quiet days pass in a blink." },
  { id: "quick", label: "Fast", what: "Games in about ten seconds each; quiet days pass in a blink." },
  { id: "days", label: "Days", what: "A whole day a beat: every game settles at once." },
  { id: "weeks", label: "Weeks", what: "A week at a time, as fast as the league can be played." },
];

const TARGETS: { id: WatchTarget; label: string }[] = [
  { id: "week", label: "A week on" },
  { id: "opener", label: "Opening day" },
  { id: "playoffs", label: "The playoffs" },
  { id: "superBowl", label: "The Super Bowl" },
  { id: "draft", label: "The draft" },
  { id: "season", label: "A year on" },
];

const STOPS: { id: StopOn; label: string }[] = [
  { id: "big", label: "Stop for big moments" },
  { id: "stories", label: "Stop for every story" },
  { id: "never", label: "Never stop" },
];

/** The header's controls for a spectator. */
export function WatchBar({ game, speed, setSpeed, playing, setPlaying, busy, run, changed }: {
  game: GameState;
  speed: Speed;
  setSpeed: (s: Speed) => void;
  playing: boolean;
  setPlaying: (on: boolean) => void;
  busy: boolean;
  run: (date: string) => void;
  changed: () => void;
}) {
  const on = gamesOnToday(game);
  const live = Object.keys(game.live ?? {}).length;
  return (
    <div className="bt-bar">
      <button className="bt-play" aria-pressed={playing} onClick={() => setPlaying(!playing)} title={playing ? "Pause" : "Let the league play on by itself"}>
        <span className="bt-play-mark" aria-hidden="true" />{playing ? "Pause" : "Watch"}
      </button>
      <div className="bt-speeds" role="group" aria-label="Speed">
        {SPEEDS.map((s) => <button key={s.id} aria-pressed={speed === s.id} title={s.what} onClick={() => setSpeed(s.id)}>{s.label}</button>)}
      </div>
      <select className="bt-select" aria-label="Jump ahead to" value="" disabled={busy && !playing} onChange={(e) => {
        const d = targetDate(game, e.target.value as WatchTarget);
        if (d) { setPlaying(false); run(d); }
      }}>
        <option value="" disabled>Jump to…</option>
        {TARGETS.map((t) => {
          const d = targetDate(game, t.id);
          return <option key={t.id} value={t.id} disabled={!d}>{t.label}{d ? ` (${shortDate(d)})` : ""}</option>;
        })}
      </select>
      <select className="bt-select" aria-label="When auto-play stops" value={game.spectator?.stopOn ?? "big"} onChange={(e) => { if (game.spectator) game.spectator.stopOn = e.target.value as StopOn; changed(); }}>
        {STOPS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
      </select>
      <span className={`bt-onair${live ? " on" : ""}`}><span className="bt-dot" aria-hidden="true" />{live ? `${live} live` : on ? "Games today" : "No games today"}</span>
    </div>
  );
}

/** A score tile with the ways to watch it: live, from the kickoff, or the box score. */
export function GameTile({ game, id }: { game: GameState; id: string }) {
  const ui = useUi();
  const r = game.results[id];
  const live = !!liveGame(game, id);
  const log = game.pbp?.[id];
  return (
    <div className="bt-game">
      <Score game={game} id={id} />
      {(live || (r && log)) && (
        <div className="bt-game-acts">
          {live && <button className="btn small bt-watch" onClick={() => ui.openBox(id, true)}>Watch live</button>}
          {!live && r && log && <button className="btn small" onClick={() => ui.openBox(id, true)}>Replay</button>}
          {r && <button className="btn small" onClick={() => ui.openBox(id)}>Box score</button>}
        </div>
      )}
    </div>
  );
}

export const KIND: Record<AlertKind, { label: string; color: string }> = {
  champion: { label: "Champion", color: "#c98a12" },
  playoffs: { label: "Playoffs", color: "#b0711a" },
  upset: { label: "Upset", color: "#d6283a" },
  game: { label: "Game", color: "#4a6fa5" },
  record: { label: "Record", color: "#8a3ffc" },
  milestone: { label: "Milestone", color: "#7a5bd6" },
  honors: { label: "Honors", color: "#a5832b" },
  trade: { label: "Trade", color: "#1f8a5b" },
  contract: { label: "Contract", color: "#2c7a7b" },
  coaching: { label: "Coaching", color: "#5c6b7a" },
  injury: { label: "Injury", color: "#b5452c" },
  draft: { label: "Draft", color: "#3d6fb6" },
  league: { label: "League", color: "#46607d" },
  ownership: { label: "Ownership", color: "#6b4f2a" },
  discipline: { label: "Discipline", color: "#8b2d2d" },
  retirement: { label: "Retirement", color: "#6f7782" },
};

/** Alerts as a list, newest first, with day headings when asked. */
export function StoryList({ alerts, days = false }: { alerts: SpectatorAlert[]; days?: boolean }) {
  const ui = useUi();
  let day = "";
  return (
    <ul className="bt-stories">
      {alerts.map((a) => {
        const head = days && a.date !== day ? (day = a.date) : null;
        const text = <><span className="bt-kind">{KIND[a.kind].label}</span>{a.text}</>;
        return [
          head && <li key={`d-${a.id}`} className="bt-day" style={{ background: "none", border: 0, padding: 0 }}>{shortDate(head)}</li>,
          <li key={a.id} className={`bt-story${a.level === 3 ? " big" : ""}`} style={{ ["--bt-kind" as string]: KIND[a.kind].color }}>
            {!days && <span className="bt-story-meta">{shortDate(a.date)}</span>}
            {a.gameId && GAME_BY_ID[a.gameId] ? <button className="bt-story-text" onClick={() => ui.openBox(a.gameId!)}>{text}</button> : <span className="bt-story-text">{text}</span>}
            {a.teams?.length ? <span className="bt-story-badges">{a.teams.slice(0, 2).map((t) => TEAM_BY_ID[t] && <TeamBadge key={t} team={t} size={20} />)}</span> : null}
          </li>,
        ];
      })}
    </ul>
  );
}

export const FINISH: Record<string, string> = { CHAMP: "Won the Super Bowl", SB: "Lost the Super Bowl", CONF: "Lost the conference final", DIV: "Lost in the divisional round", WC: "Lost in the wild-card round" };

/** The season's end for a spectator: the champion, the leaders, and what real history did. */
export function SpectatorRecap({ game, onClose, go }: { game: GameState; onClose: () => void; go: (s: Screen) => void }) {
  const rec = seasonRecord(game);
  const champ = rec.champion;
  const real = realSeason(RULES.season);
  const colors = champ ? TEAM_COLORS[champ] : ["#071225", "#1d3b6b"];
  const best = Object.entries(rec.records).sort((a, b) => b[1][0] - a[1][0] || (b[1][3] - b[1][4]) - (a[1][3] - a[1][4]))[0];
  const lead = (k: string, label: string) => {
    const l = rec.leaders[k];
    return l ? <li key={k}><b>{Math.round(l[2]).toLocaleString()}</b> {label}: {PLAYER_BY_ID[l[0]]?.name ?? "?"} ({l[1]})</li> : null;
  };
  useEffect(() => {
    cue("achievement");
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div className="fb-recap-veil" role="dialog" aria-modal="true" aria-labelledby="bt-recap-title" onClick={onClose}>
      <div className="fb-recap" onClick={(e) => e.stopPropagation()} style={{ borderTop: `6px solid ${colors[0]}` }}>
        <span className="fb-recap-kicker">The {RULES.season} season is in the books</span>
        {champ ? (
          <div className="bt-recap-champ">
            <TeamBadge team={champ} size={64} noTip />
            <h2 id="bt-recap-title">{TEAM_BY_ID[champ].city} {TEAM_BY_ID[champ].name}<br /><small className="muted">Super Bowl champions</small></h2>
          </div>
        ) : <h2 id="bt-recap-title">Season over</h2>}
        {best && <p className="fb-recap-finish">Best record: the {TEAM_BY_ID[best[0]]?.name} at <CountUp text={`${best[1][0]}-${best[1][1]}${best[1][2] ? `-${best[1][2]}` : ""}`} />.{rec.runnerUp ? ` The ${TEAM_BY_ID[rec.runnerUp]?.name} lost the Super Bowl.` : ""}</p>}
        <ul className="bt-recap-list">
          {lead("passYds", "passing yards")}
          {lead("rushYds", "rushing yards")}
          {lead("recYds", "receiving yards")}
          {lead("sacks", "sacks")}
        </ul>
        {real?.champion && (
          <p className="fb-recap-medals">
            In real history the {TEAM_BY_ID[real.champion]?.name ?? real.champion} won this season{real.champion === champ ? ", so history held." : `. This league's ${TEAM_BY_ID[champ ?? ""]?.name ?? "champion"} rewrote it.`}
          </p>
        )}
        <div className="btn-row">
          <button className="btn primary" onClick={onClose}>On to the offseason</button>
          <button className="btn" onClick={() => { go("Recaps"); onClose(); }}>Full recap</button>
          {real && <button className="btn" onClick={() => { go("Real vs. ours"); onClose(); }}>Against real history</button>}
        </div>
      </div>
    </div>
  );
}
