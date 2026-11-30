// Every alert the league has thrown up since the spectator started watching,
// filtered by kind and by how big it is.
import { useState } from "react";
import type { AlertKind } from "../../engine/spectator";
import type { GameState } from "../../engine/types";
import { EmptyState } from "../kit";
import { KIND, StoryList } from "../Spectate";

const SIZES = [
  { level: 3, label: "Big moments" },
  { level: 2, label: "Notable" },
  { level: 1, label: "Everything" },
];

export function SpectatorStories({ game }: { game: GameState }) {
  const alerts = game.spectator?.alerts ?? [];
  const [level, setLevel] = useState(2);
  const [kind, setKind] = useState<AlertKind | null>(null);
  const kinds = (Object.keys(KIND) as AlertKind[]).filter((k) => alerts.some((a) => a.kind === k));
  const shown = alerts.filter((a) => a.level >= level && (!kind || a.kind === kind)).slice(0, 250);
  return (
    <section className="stack">
      <div className="bt-filters" role="group" aria-label="How big">
        {SIZES.map((s) => <button key={s.level} aria-pressed={level === s.level} onClick={() => setLevel(s.level)}>{s.label}</button>)}
      </div>
      <div className="bt-filters" role="group" aria-label="Kind">
        <button aria-pressed={!kind} onClick={() => setKind(null)}>All kinds</button>
        {kinds.map((k) => <button key={k} aria-pressed={kind === k} onClick={() => setKind(k)}>{KIND[k].label}</button>)}
      </div>
      {shown.length ? <StoryList alerts={shown} days /> : <EmptyState title="Nothing yet">Let the league play on: stories land here as they happen, and auto-play can stop for them (the stop setting beside Watch).</EmptyState>}
    </section>
  );
}
