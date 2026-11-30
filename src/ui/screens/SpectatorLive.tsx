// Spectator mode's front page: what's on now, the latest stories, the
// standings as they stand, the stat races and the national press.
import { GAMES_BY_DATE, PLAYER_BY_ID, RULES, SCHEDULE, TEAM_BY_ID } from "../../engine/league";
import { kickoff, longDate, shortDate } from "../../engine/dates";
import { seedConference, standings } from "../../engine/standings";
import { seasonTotals } from "../../engine/stats";
import { gameTypeLabel, isSeasonOver } from "../../engine/season";
import { NATIONAL } from "../../engine/outlets";
import type { GameState } from "../../engine/types";
import { Card, EmptyState } from "../kit";
import { Leaderboard, TeamBadge } from "../gfx";
import { GameTile, StoryList } from "../Spectate";
import type { Screen } from "../nav";

const NATIONAL_IDS = new Set(NATIONAL.map((o) => o.id));

export function SpectatorLive({ game, go, run }: { game: GameState; go: (s: Screen) => void; run: (date: string) => void }) {
  const today = GAMES_BY_DATE[game.date] ?? [];
  const next = today.length ? null : SCHEDULE.find((g) => g.date > game.date);
  const nextDay = next ? SCHEDULE.filter((g) => g.date === next.date) : [];
  const alerts = game.spectator?.alerts ?? [];
  const latest = alerts.find((a) => a.level >= 2);
  const big = alerts.filter((a) => a.level >= 2).slice(0, 8);
  const table = standings(game);
  const inSeason = game.date >= RULES.keyDates.regularSeasonStart && !isSeasonOver(game);
  const last = game.history?.seasons.at(-1);
  const totals = Object.entries(seasonTotals(game, "REG"));
  const board = (key: string) => totals
    .map(([id, row]) => ({ id, team: row.team, v: Number((row.line as Record<string, number>)[key] ?? 0) }))
    .filter((r) => r.v > 0).sort((a, b) => b.v - a.v).slice(0, 5)
    .map((r) => ({ key: r.id, who: PLAYER_BY_ID[r.id]?.name ?? r.id, team: r.team, value: r.v, text: r.v.toLocaleString() }));
  const stories = (game.media?.stories ?? []).filter((s) => NATIONAL_IDS.has(s.outlet) && !s.college && s.kind !== "owner").slice(0, 6);

  return (
    <div className="bt-live">
      {latest && (
        <div className="bt-ticker bt-wide" role="status">
          <span className="bt-ticker-label">Latest</span>
          <span className="bt-ticker-text">{latest.text}</span>
        </div>
      )}
      <Card className="bt-wide" kicker={longDate(game.date)} title={today.length ? `Today: ${gameTypeLabel(today[0])}` : next ? `Next up: ${gameTypeLabel(next)}, ${shortDate(next.date)}` : "No games scheduled"}
        actions={next && <button className="btn primary" onClick={() => run(next.date)}>Jump to kickoff</button>}>
        {today.length > 0 && <div className="bt-games lg-scoreboard">{today.map((g) => <GameTile key={g.id} game={game} id={g.id} />)}</div>}
        {!today.length && nextDay.length > 0 && (
          <ul className="bt-results">
            {nextDay.slice(0, 16).map((g) => (
              <li key={g.id}><span className="muted">{kickoff(g.timeET)}</span>{g.away && <TeamBadge team={g.away} size={18} />}<span>{g.away && g.home ? `${TEAM_BY_ID[g.away]?.name} at ${TEAM_BY_ID[g.home]?.name}` : g.label ?? "Matchup to be set"}</span><span /></li>
            ))}
          </ul>
        )}
        {!today.length && !nextDay.length && <p className="muted">The schedule picks up with the next season's release.</p>}
      </Card>
      <Card title="The big stories" actions={<button className="btn small" onClick={() => go("Storylines")}>All storylines</button>}>
        {big.length ? <StoryList alerts={big} /> : <EmptyState title="Quiet so far">Upsets, records, trades, firings and the playoffs show up here as they happen.</EmptyState>}
      </Card>
      <Card title={inSeason ? "Playoff picture" : last?.champion ? `${last.season} champions` : "The standings"} actions={<button className="btn small" onClick={() => go("Standings")}>Standings</button>}>
        {inSeason ? (
          (["AFC", "NFC"] as const).map((c) => (
            <div key={c}>
              <h4>{c}</h4>
              <ol className="lg-seeds">
                {seedConference(game, c).map((t, i) => (
                  <li key={t} style={{ ["--sw" as string]: "var(--rule)" }}>
                    <span className="lg-seed">{i + 1}</span><TeamBadge team={t} size={20} /><span>{TEAM_BY_ID[t]?.name}</span>
                    <span className="pill">{table[t].w}-{table[t].l}{table[t].t ? `-${table[t].t}` : ""}</span>
                  </li>
                ))}
              </ol>
            </div>
          ))
        ) : last?.champion ? (
          <div className="stack tight">
            <p style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}><TeamBadge team={last.champion} size={44} /><strong>The {TEAM_BY_ID[last.champion]?.city} {TEAM_BY_ID[last.champion]?.name}</strong></p>
            {last.runnerUp && <p className="muted">Beat the {TEAM_BY_ID[last.runnerUp]?.name} in the Super Bowl.</p>}
            <button className="btn small" onClick={() => go("Recaps")}>Season recap</button>
          </div>
        ) : <p className="muted">The season opens {shortDate(RULES.keyDates.regularSeasonStart)}.</p>}
      </Card>
      {totals.length > 0 && (
        <Card className="bt-wide" title="Stat races" actions={<button className="btn small" onClick={() => go("Stats")}>All stats</button>}>
          <div className="split">
            <div><h4>Passing yards</h4><Leaderboard rows={board("passYds")} /></div>
            <div><h4>Rushing yards</h4><Leaderboard rows={board("rushYds")} /></div>
            <div><h4>Receiving yards</h4><Leaderboard rows={board("recYds")} /></div>
            <div><h4>Sacks</h4><Leaderboard rows={board("sacks")} /></div>
            <div><h4>Touchdown passes</h4><Leaderboard rows={board("passTd")} /></div>
            <div><h4>Interceptions</h4><Leaderboard rows={board("defInt")} /></div>
          </div>
        </Card>
      )}
      {stories.length > 0 && (
        <Card className="bt-wide" title="From the national press" actions={<button className="btn small" onClick={() => go("Media")}>All coverage</button>}>
          <ul className="bt-stories">
            {stories.map((s) => <li key={s.id} className="bt-story"><span className="bt-story-meta">{shortDate(s.date)}</span><span className="bt-story-text"><strong>{s.headline}</strong> <span className="muted">· {NATIONAL.find((o) => o.id === s.outlet)?.name}</span></span></li>)}
          </ul>
        </Card>
      )}
    </div>
  );
}
