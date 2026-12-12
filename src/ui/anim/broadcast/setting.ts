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
      venue, roof, turf: /turf|synthetic|artificial/i.test(surface), night: g.timeET >= "18:00", fill: 0.96,
    };
  } catch {
    return null;
  }
}
