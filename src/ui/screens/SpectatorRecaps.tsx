// Spectator mode's look back: each finished season in one page, and the
// league's seasons set against the real NFL's (1980-2025). Seasons past the
// last real one are the future; they're set against that last real season.
import { useState } from "react";
import { AWARD_NAME, honors } from "../../engine/honors";
import { PLAYER_BY_ID, TEAM_BY_ID } from "../../engine/league";
import { REAL_LAST, realSeason, seasonDiff, seasonsWatched, titleCounts } from "../../engine/spectator";
import { TEAM_COLORS } from "../../engine/teamColors";
import type { GameState, SeasonRecord } from "../../engine/types";
import { Card, EmptyState, StatRow, StatTile } from "../kit";
import { Bars, TeamBadge } from "../gfx";
import { FINISH } from "../Spectate";

const name = (t?: string) => (t ? TEAM_BY_ID[t]?.name ?? t : "—");
const rec = (r?: number[]) => (r ? `${r[0]}-${r[1]}${r[2] ? `-${r[2]}` : ""}` : "—");

const LEADERS: [string, string][] = [
  ["passYds", "Passing yards"], ["passTd", "Touchdown passes"], ["rushYds", "Rushing yards"], ["rec", "Catches"],
  ["recYds", "Receiving yards"], ["sacks", "Sacks"], ["defInt", "Interceptions"],
];

function SeasonPicker({ seasons, at, set }: { seasons: SeasonRecord[]; at: number; set: (n: number) => void }) {
  return (
    <div className="tabs lg-weeks" role="group" aria-label="Season">
      {seasons.map((s) => <button key={s.season} aria-pressed={s.season === at} onClick={() => set(s.season)}>{s.season}</button>)}
    </div>
  );
}

const watched = seasonsWatched;

export function SpectatorRecaps({ game }: { game: GameState }) {
  const seasons = watched(game);
  const [at, setAt] = useState(seasons.at(-1)?.season ?? 0);
  const s = seasons.find((x) => x.season === at) ?? seasons.at(-1);
  if (!s) return <EmptyState title="No finished season yet">A season's recap appears here the day after its Super Bowl. Press Watch or jump to the Super Bowl to get there.</EmptyState>;
  const prev = (game.history?.seasons ?? []).find((x) => x.season === s.season - 1);
  const champ = s.champion;
  const colors = champ ? TEAM_COLORS[champ] : ["#071225", "#1d3b6b"];
  const ranked = Object.entries(s.records).sort((a, b) => (b[1][0] + b[1][2] / 2) - (a[1][0] + a[1][2] / 2) || (b[1][3] - b[1][4]) - (a[1][3] - a[1][4]));
  const climbs = prev ? Object.entries(s.records).filter(([t]) => prev.records[t]).map(([t, r]) => ({ t, d: r[0] - prev.records[t][0] })).sort((a, b) => b.d - a.d) : [];
  const awards = honors(game).awards[s.season] ?? [];
  const winners = Object.entries(s.place).filter(([, p]) => p === 1).map(([t]) => t);
  return (
    <section className="stack">
      <SeasonPicker seasons={seasons} at={s.season} set={setAt} />
      <div className="bt-banner" style={{ ["--bt-c1" as string]: colors[0], ["--bt-c2" as string]: colors[1] ?? colors[0] }}>
        {champ && <TeamBadge team={champ} size={64} noTip />}
        <div>
          <small>The {s.season} season</small>
          <h2>{champ ? `${TEAM_BY_ID[champ]?.city} ${name(champ)}, champions` : "No champion"}</h2>
          {s.runnerUp && <small>Beat the {name(s.runnerUp)} in the Super Bowl</small>}
        </div>
      </div>
      <StatRow>
        <StatTile label="Best record" value={`${name(ranked[0]?.[0])} ${rec(ranked[0]?.[1])}`} />
        <StatTile label="Worst record" value={`${name(ranked.at(-1)?.[0])} ${rec(ranked.at(-1)?.[1])}`} note="On the clock first in the draft" />
        {climbs[0] && <StatTile label="Biggest climb" value={`${name(climbs[0].t)} +${climbs[0].d}`} note="Wins over the season before" tone="good" />}
        {climbs.at(-1) && climbs.at(-1)!.d < 0 && <StatTile label="Biggest fall" value={`${name(climbs.at(-1)!.t)} ${climbs.at(-1)!.d}`} note="Wins" tone="bad" />}
      </StatRow>
      <div className="split">
        <Card title="Awards">
          {awards.length ? (
            <ul className="bt-results">
              {awards.map((a) => <li key={a.award}><span className="muted">{a.award}</span><TeamBadge team={a.team} size={18} /><span title={AWARD_NAME[a.award]}>{a.name}</span><span /></li>)}
            </ul>
          ) : <p className="muted">No awards on file for this season.</p>}
        </Card>
        <Card title="League leaders">
          <ul className="bt-results">
            {LEADERS.map(([k, label]) => {
              const l = s.leaders[k];
              return l ? <li key={k}><span className="muted">{label}</span><TeamBadge team={l[1]} size={18} /><span>{PLAYER_BY_ID[l[0]]?.name ?? l[0]}</span><b>{Math.round(l[2]).toLocaleString()}</b></li> : null;
            })}
          </ul>
        </Card>
        <Card title="The playoff field">
          <ul className="bt-results">
            {Object.entries(s.playoffs).sort((a, b) => ["CHAMP", "SB", "CONF", "DIV", "WC"].indexOf(a[1]) - ["CHAMP", "SB", "CONF", "DIV", "WC"].indexOf(b[1])).map(([t, how]) => (
              <li key={t}><span className="muted">{rec(s.records[t])}</span><TeamBadge team={t} size={18} /><span>{name(t)}{winners.includes(t) ? " (division)" : ""}</span><span className="muted">{FINISH[how] ?? how}</span></li>
            ))}
          </ul>
        </Card>
      </div>
    </section>
  );
}

export function SpectatorReal({ game }: { game: GameState }) {
  const seasons = watched(game);
  const [at, setAt] = useState(seasons.at(-1)?.season ?? 0);
  const s = seasons.find((x) => x.season === at) ?? seasons.at(-1);
  const titles = titleCounts(game);
  const real = seasons.filter((x) => realSeason(x.season)).length;
  if (!s) {
    return (
      <EmptyState title="Nothing to compare yet">
        Once a season is played, this page sets it beside the real one: champion, every club's record and the playoff field.
        {game.spectator && game.spectator.from > REAL_LAST ? ` Seasons after ${REAL_LAST} are the future, so they're set beside the real ${REAL_LAST} season to show how far the league has moved.` : " Start in an earlier season to rewrite real history; seasons past the last real one are the future."}
      </EmptyState>
    );
  }
  const d = seasonDiff(s);
  const base = d.real ? null : realSeason(REAL_LAST);
  const vs = d.real ?? base;
  const swings = vs ? Object.entries(s.records).filter(([t]) => vs.records[t]).map(([team, r]) => ({ team, d: (r[0] + r[2] / 2) - (vs.records[team][0] + vs.records[team][2] / 2) })).sort((a, b) => Math.abs(b.d) - Math.abs(a.d)).slice(0, 12) : [];
  const same = seasons.filter((x) => realSeason(x.season)?.champion && realSeason(x.season)!.champion === x.champion).length;
  return (
    <section className="stack">
      <StatRow>
        <StatTile label="Seasons watched" value={String(seasons.length)} note={real ? `${real} with a real season to compare` : "All of them past real history"} />
        <StatTile label="Champions history kept" value={real ? `${same} of ${real}` : "—"} note="Same Super Bowl winner as the real season" />
        <StatTile label="Most titles here" value={titles[0] && titles[0].ours ? `${name(titles[0].team)} ${titles[0].ours}` : "—"} />
      </StatRow>
      <Card title="Champions: real history and this league">
        <div className="bt-vs">
          <span className="bt-head">Season</span><span className="bt-head">Real champion</span><span className="bt-head">This league</span><span />
          {seasons.map((x, i) => {
            const r = realSeason(x.season);
            const future = !r && (i === 0 || realSeason(seasons[i - 1].season));
            return [
              future ? <span key={`f${x.season}`} className="bt-future">Beyond real history: the future</span> : null,
              <span key={`a${x.season}`}>{x.season}</span>,
              <span key={`b${x.season}`} className="bt-diff">{r?.champion ? name(r.champion) : "—"}</span>,
              <span key={`c${x.season}`} style={{ display: "flex", gap: "0.35rem", alignItems: "center" }}>{x.champion && <TeamBadge team={x.champion} size={18} />}{name(x.champion)}</span>,
              <span key={`d${x.season}`} className={r?.champion === x.champion ? "bt-same" : "bt-diff"}>{r ? (r.champion === x.champion ? "Same" : "Changed") : ""}</span>,
            ];
          })}
        </div>
      </Card>
      {titles.some((t) => t.real) && (
        <Card title="Titles over these seasons" kicker="This league against real history">
          <Bars signed rows={titles.slice(0, 12).map((t) => ({ label: name(t.team), value: t.ours - t.real, text: `${t.ours} here, ${t.real} real` }))} />
        </Card>
      )}
      <SeasonPicker seasons={seasons} at={s.season} set={setAt} />
      <Card title={d.real ? `${s.season}: what changed` : `${s.season} against the real ${REAL_LAST} season`} kicker={d.real ? "Wins against the real season" : "The future: how far each club has moved from today"}>
        {swings.length ? <Bars signed rows={swings.map((x) => ({ label: name(x.team), value: x.d, text: `${rec(s.records[x.team])} vs ${rec(vs!.records[x.team])}` }))} /> : <p className="muted">No real season to set this one against.</p>}
        {d.real && (
          <div className="split" style={{ marginTop: "0.8rem" }}>
            <div><h4>Made the playoffs here, not in reality</h4><p>{d.newIn.length ? d.newIn.map(name).join(", ") : "None: the same field."}</p></div>
            <div><h4>Real playoff clubs who missed here</h4><p>{d.missed.length ? d.missed.map(name).join(", ") : "None."}</p></div>
          </div>
        )}
      </Card>
    </section>
  );
}
