// Any club's season for a spectator: record and place, results, who runs it,
// its leading players, who's hurt, its money, and its seasons in this league
// beside the real ones.
import { useState } from "react";
import { capSummary } from "../../engine/cap";
import { shortDate } from "../../engine/dates";
import { controller } from "../../engine/franchisemarket";
import { PLAYER_BY_ID, RULES, SCHEDULE, TEAMS, TEAM_BY_ID } from "../../engine/league";
import { liveIds } from "../../engine/live";
import { gameTypeLabel } from "../../engine/season";
import { realSeason, seasonsWatched } from "../../engine/spectator";
import { divisionStandings, matchup, standings } from "../../engine/standings";
import { seasonTotals } from "../../engine/stats";
import { teamStaff } from "../../engine/staff";
import type { GameState } from "../../engine/types";
import { Card, StatRow, StatTile } from "../kit";
import { Leaderboard, TeamBadge } from "../gfx";
import { money } from "../format";
import { useUi } from "../ui";
import { FINISH } from "../Spectate";

const ORD = ["", "1st", "2nd", "3rd", "4th", "5th", "6th"];

export function SpectatorClubs({ game }: { game: GameState }) {
  const ui = useUi();
  const [team, setTeam] = useState(game.spectator?.follow === false ? TEAMS[0].id : game.userTeam);
  const t = TEAM_BY_ID[team] ?? TEAMS[0];
  const rec = standings(game)[t.id];
  const div = divisionStandings(game).find((d) => d.rows.some((r) => r.team === t.id));
  const place = div ? div.rows.findIndex((r) => r.team === t.id) + 1 : 0;
  const staff = teamStaff(t.id);
  const cap = capSummary(game, t.id);
  const games = SCHEDULE.filter((g) => g.type !== "PRE" && (() => { const m = matchup(game, g); return m && (m.away === t.id || m.home === t.id); })());
  const totals = Object.entries(seasonTotals(game, "REG")).filter(([, r]) => r.team === t.id);
  const board = (key: string) => totals
    .map(([id, r]) => ({ id, v: Number((r.line as Record<string, number>)[key] ?? 0) }))
    .filter((r) => r.v > 0).sort((a, b) => b.v - a.v).slice(0, 3)
    .map((r) => ({ key: r.id, who: PLAYER_BY_ID[r.id]?.name ?? r.id, value: r.v, text: r.v.toLocaleString() }));
  const hurt = liveIds(game).filter((id) => game.players[id]?.team === t.id && game.players[id].injury && game.players[id].injury!.returnDate > game.date);
  const watched = seasonsWatched(game);
  const past = [...(game.history?.seasons ?? []).filter((s) => !watched.some((w) => w.season === s.season)), ...watched].slice(-8).reverse();
  const titles = watched.filter((s) => s.champion === t.id).length;

  return (
    <section className="stack">
      <div className="bt-clubs" role="group" aria-label="Club">
        {TEAMS.map((x) => (
          <button key={x.id} aria-pressed={x.id === t.id} onClick={() => setTeam(x.id)}><TeamBadge team={x.id} size={20} noTip />{x.name}</button>
        ))}
      </div>
      <div className="bt-banner" style={{ ["--bt-c1" as string]: "var(--team)", ["--bt-c2" as string]: "#071225" }}>
        <TeamBadge team={t.id} size={56} noTip />
        <div><h2>{t.city} {t.name}</h2><small>{t.conference} {t.division} · {t.stadium} · owned by {controller(game, t.id)}</small></div>
      </div>
      <StatRow>
        <StatTile label={`${RULES.season} record`} value={`${rec.w}-${rec.l}${rec.t ? `-${rec.t}` : ""}`} note={place ? `${ORD[place]} in the ${t.conference} ${t.division}` : undefined} />
        <StatTile label="Points" value={`${rec.pf}-${rec.pa}`} note={`${rec.pf - rec.pa >= 0 ? "+" : ""}${rec.pf - rec.pa} differential`} />
        <StatTile label="Head coach" value={staff.HC?.name ?? "Vacant"} note={staff.GM ? `GM ${staff.GM.name}` : undefined} />
        <StatTile label="Cap space" value={game.settings.capRules === "off" ? "No cap" : money(cap.space)} />
        <StatTile label="Titles since you started" value={String(titles)} />
      </StatRow>
      <div className="split">
        <Card title="Results and schedule">
          <ul className="bt-results">
            {games.map((g) => {
              const m = matchup(game, g)!;
              const home = m.home === t.id;
              const opp = home ? m.away : m.home;
              const r = game.results[g.id];
              const us = r ? (home ? r.homeScore : r.awayScore) : 0;
              const them = r ? (home ? r.awayScore : r.homeScore) : 0;
              return (
                <li key={g.id}>
                  <span className="muted">{g.type === "REG" ? `Wk ${g.week}` : gameTypeLabel(g)}</span>
                  <TeamBadge team={opp} size={18} />
                  <span>{home ? "vs" : "at"} {TEAM_BY_ID[opp]?.name} <span className="muted">· {shortDate(g.date)}</span></span>
                  {r ? <button className="btn small" onClick={() => ui.openBox(g.id)}><span className={us > them ? "w" : us < them ? "l" : ""}>{us > them ? "W" : us < them ? "L" : "T"}</span> {us}-{them}</button> : <span />}
                </li>
              );
            })}
          </ul>
        </Card>
        <Card title="Leading players">
          {totals.length ? (
            <div className="stack tight">
              {([["passYds", "Passing yards"], ["rushYds", "Rushing yards"], ["recYds", "Receiving yards"], ["sacks", "Sacks"], ["defInt", "Interceptions"]] as const).map(([k, label]) => {
                const rows = board(k);
                return rows.length ? <div key={k}><h4>{label}</h4><Leaderboard rows={rows} onPick={ui.openPlayer} /></div> : null;
              })}
            </div>
          ) : <p className="muted">No regular-season games yet.</p>}
          {hurt.length > 0 && (
            <>
              <h4>Hurt</h4>
              <ul className="bt-results">
                {hurt.slice(0, 10).map((id) => <li key={id}><span className="muted">{PLAYER_BY_ID[id]?.position}</span><span /><button className="btn small" onClick={() => ui.openPlayer(id)}>{PLAYER_BY_ID[id]?.name}</button><span className="muted">{game.players[id].injury!.type}</span></li>)}
              </ul>
            </>
          )}
        </Card>
      </div>
      {past.length > 0 && (
        <Card title="Seasons in this league" kicker="Beside the real NFL where there was one">
          <div className="bt-vs">
            <span className="bt-head">Season</span><span className="bt-head">This league</span><span className="bt-head">Real history</span><span />
            {past.map((s) => {
              const ours = s.records[t.id];
              const real = realSeason(s.season);
              const r = real?.records[t.id];
              return ours ? [
                <span key={`${s.season}a`}>{s.season}</span>,
                <span key={`${s.season}b`}>{ours[0]}-{ours[1]}{ours[2] ? `-${ours[2]}` : ""}{s.playoffs[t.id] ? ` · ${FINISH[s.playoffs[t.id]] ?? "Playoffs"}` : ""}</span>,
                <span key={`${s.season}c`} className="bt-diff">{r ? `${r[0]}-${r[1]}${r[2] ? `-${r[2]}` : ""}${real!.playoffs[t.id] ? ` · ${FINISH[real!.playoffs[t.id]] ?? "Playoffs"}` : ""}` : "None (the future)"}</span>,
                <span key={`${s.season}d`} />,
              ] : null;
            })}
          </div>
        </Card>
      )}
    </section>
  );
}
