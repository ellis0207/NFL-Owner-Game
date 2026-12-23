// What the broadcast view needs to know about a game's setting: whose building, whether
// the roof is shut, the surface, day or night. Read from the save; nothing is changed.
import { drawable, labVenue } from "../../../engine/stadiumlab";
import { TEAM_BY_ID } from "../../../engine/league";
import { STADIUM_BY_TEAM } from "../../../engine/stadiums";
import { TEAM_COLORS } from "../../../engine/teamColors";
import type { GameState, ScheduledGame } from "../../../engine/types";
import type { Weather } from "../../../engine/gameday";
import type { Setting } from "./BroadcastStage";

const colors = (t: string): [string, string] => TEAM_COLORS[t] ?? ["#2b3a4a", "#9aa5b1"];

/**
 * How full the stands are: for our own home games, the people the ticket office counted through the gates (or
 * the tickets sold) over the building's capacity. The game sells tickets only for our club, so other clubs'
 * games, neutral sites and the playoffs (sold out) use a near-sellout house.
 */
function crowdShare(game: GameState, g: ScheduledGame, capacity?: number): number {
  const gate = game.business?.gates.find((x) => x.game === g.id);
  if (gate && gate.capacity > 0) return Math.max(0.05, Math.min(1, (gate.attendance ?? gate.sold) / gate.capacity));
  if (g.type === "POST") return 1;
  return capacity ? 0.95 : 0.9;
}

export function broadcastSetting(game: GameState, g: ScheduledGame, home: string, away: string, weather?: Weather): Setting | null {
  try {
    const stadium = STADIUM_BY_TEAM[home];
    // A neutral site (abroad, the Super Bowl) has no Lab model of its own here: the field stands in an open setting.
    const at = !g.neutral && stadium;
    const view = at ? labVenue(game, home) : null;
    const venue = view ? drawable(view, view.built) : null;
    const built = stadium?.roof ?? "open";
    const roof: Setting["roof"] = built === "dome" || (built !== "open" && weather?.indoor) ? "dome" : built === "open" ? "open" : "retractable";
    const surface = view ? String(view.built.surface) : TEAM_BY_ID[home]?.surface ?? "grass";
    return {
      home, away, homeName: TEAM_BY_ID[home]?.name ?? home, homeColors: colors(home), awayColors: colors(away),
      venue, roof, turf: /turf|synthetic|artificial/i.test(surface), night: g.timeET >= "18:00", fill: crowdShare(game, g, stadium?.capacity),
      precip: roof === "dome" || weather?.indoor ? "none" : weather?.precip ?? "none", wind: weather?.indoor ? 0 : weather?.wind ?? 0,
    };
  } catch {
    return null;
  }
}
