// Players used: who takes a snap for each club, game by game and over a regular season, against
// real 2023-24 snap counts (nflverse): 46.7 players a game, 70-72 a club a season counted club by
// club, 8-9 of them for only one or two games, 67-68 a club league-wide (a player counted once).
//   [ERA=<year>] npx vite-node tests/players-used-report.ts [seed]
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
const era = process.env.ERA ? Number(process.env.ERA) : null;
if (era) (globalThis as { __NFL_PACK__?: unknown }).__NFL_PACK__ = JSON.parse(gunzipSync(readFileSync(new URL(`../data/packs/${era}.json.gz`, import.meta.url))).toString());
const { GAME_BY_ID, PLAYER_BY_ID, RULES, TEAMS } = await import("../src/engine/league");
const { newGame, advanceDay } = await import("../src/engine/season");
const seed = Number(process.argv[2] ?? 7);
const s = newGame("NYG", "Report", { capRules: "real" }, seed);
const camp = TEAMS.map((t) => Object.values(s.players).filter((p) => p.team === t.id).length).sort((a, b) => a - b);
console.log(`camp rosters ${camp[0]}-${camp[camp.length - 1]} (limit ${RULES.rosterLimits.offseason})`);
const end = RULES.keyDates.regularSeasonEnd;
const seen = new Set<string>();
const byPos: Record<string, number> = {};
const games: Record<string, Record<string, number>> = {};
let teamGames = 0;
while (s.date <= end) {
  advanceDay(s);
  for (const [gid, box] of Object.entries(s.box)) {
    const r = s.results[gid];
    if (seen.has(gid) || !r || GAME_BY_ID[gid]?.type !== "REG") continue;
    seen.add(gid);
    for (const side of ["away", "home"] as const) {
      teamGames++;
      const team = r[side];
      for (const [id, v] of Object.entries(box.players[side] as Record<string, number[]>)) {
        if ((v[0] ?? 0) + (v[1] ?? 0) + (v[2] ?? 0) <= 0) continue;
        const pos = PLAYER_BY_ID[id]?.position ?? "?";
        byPos[pos] = (byPos[pos] ?? 0) + 1;
        (games[team] ??= {})[id] = (games[team][id] ?? 0) + 1;
      }
    }
  }
}
const perGame = Object.values(byPos).reduce((a, b) => a + b, 0) / teamGames;
const clubs = Object.values(games).map((g) => Object.keys(g).length).sort((a, b) => a - b);
const short = Object.values(games).reduce((t, g) => t + Object.values(g).filter((n) => n <= 2).length, 0) / clubs.length;
const league = new Set(Object.values(games).flatMap((g) => Object.keys(g))).size / clubs.length;
console.log(`${teamGames} team-games: ${perGame.toFixed(1)} played a game (real 46.7): ${Object.entries(byPos).map(([k, n]) => `${k} ${(n / teamGames).toFixed(1)}`).join(" ")}`);
console.log(`a club a season: ${(clubs.reduce((a, b) => a + b, 0) / clubs.length).toFixed(1)} (real 70-72), range ${clubs[0]}-${clubs[clubs.length - 1]} (real 58-86), one or two games ${short.toFixed(1)} (real 8-9), league-wide ${league.toFixed(1)} (real 67-68)`);
