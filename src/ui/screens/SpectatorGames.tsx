// Every game of the season for a spectator: pick a week, then watch any game
// live, replay one whose plays are still kept, or read the box score.
import { useState } from "react";
import { SCHEDULE } from "../../engine/league";
import { gameTypeLabel } from "../../engine/season";
import { shortDate } from "../../engine/dates";
import type { GameState, ScheduledGame } from "../../engine/types";
import { GameTile } from "../Spectate";

const groupKey = (g: ScheduledGame) => (g.type === "POST" ? `POST-${g.round}` : `${g.type}-${g.week}`);

export function SpectatorGames({ game }: { game: GameState }) {
  const groups: { key: string; label: string; games: ScheduledGame[] }[] = [];
  for (const g of SCHEDULE) {
    const key = groupKey(g);
    let group = groups.find((x) => x.key === key);
    if (!group) groups.push((group = { key, label: g.type === "PRE" && g.week === 0 ? "HOF" : g.type === "PRE" ? `P${g.week}` : g.type === "REG" ? `${g.week}` : g.round!, games: [] }));
    group.games.push(g);
  }
  const current = groups.find((gr) => gr.games.some((g) => g.date >= game.date)) ?? groups[groups.length - 1];
  const [key, setKey] = useState(current.key);
  const shown = groups.find((g) => g.key === key) ?? current;
  const days = [...new Set(shown.games.map((g) => g.date))];
  const kept = shown.games.filter((g) => game.pbp?.[g.id]).length;
  return (
    <section className="stack lg-scoreboard">
      <div className="tabs lg-weeks" role="group" aria-label="Week">
        {groups.map((g) => <button key={g.key} aria-pressed={g.key === shown.key} onClick={() => setKey(g.key)}>{g.label}</button>)}
      </div>
      <h3>{gameTypeLabel(shown.games[0])}</h3>
      <p className="muted">Games under way can be watched live from the kickoff or where they stand. Finished games keep their plays for about a week, so they can be replayed play by play with the field view; every game keeps its box score.{kept ? ` ${kept} of these can be replayed.` : ""}</p>
      {days.map((d) => (
        <div key={d} className="stack tight">
          <h4>{shortDate(d)}</h4>
          <div className="bt-games">{shown.games.filter((g) => g.date === d).map((g) => <GameTile key={g.id} game={game} id={g.id} />)}</div>
        </div>
      ))}
      {shown.games.every((g) => !g.away && !game.playoffTeams[g.id]) && <p className="muted">Matchups are set when the previous round ends.</p>}
    </section>
  );
}
