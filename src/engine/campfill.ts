import { invalidateRosters } from "./cap";
import { registerUndrafted, udfaDeal } from "./draft";
import { payCash } from "./finance";
import { signStreetFreeAgent } from "./freeagency";
import { HIDDEN_RATINGS, PLAYER_BY_ID, RULES, TEAMS } from "./league";
import { ageOn } from "./dates";
import { PACK } from "./pack";
import { draftClass } from "./prospects";
import { rngFor } from "./rng";
import { rosterCount } from "./roster";
import { minimumSalary } from "./contracts";
import { onWaivers } from "./waivers";
import { history } from "./seasons";
import type { GameState, Position } from "./types";

/** How a 2026 camp of 90 splits by position (each club's average on the day veterans report). */
const CAMP_SHARE: Partial<Record<Position, number>> = {
  QB: 3.7, RB: 6.1, FB: 0.5, WR: 11.8, TE: 6.5, OT: 6.8, OG: 5.7, C: 3.2,
  EDGE: 8.8, IDL: 8.2, LB: 9.3, CB: 10.3, S: 7.6, K: 1.3, P: 1.2, LS: 1.1,
};
const SHARE_TOTAL = Object.values(CAMP_SHARE).reduce((a, b) => a + b, 0);

/** Made up: no real ratings exist for these players, so the GM's read is the tape plus a little noise. */
function read(rng: () => number, id: string, tape?: number): number {
  return (tape ?? HIDDEN_RATINGS[id]?.overall ?? 40) + rng() * 6;
}

/**
 * A historical start opens camp with full rosters. A pack lists each club's Week 1 roster (2002 on)
 * or the players it carried that year, so camps would open at 53 to 75; real camps opened at the
 * limit (80 before 2011, 90 since). Each club fills the rest the way clubs did that summer: street
 * free agents the pack knows (the veterans and young players other clubs let go), on minimum deals,
 * and undrafted rookies. The pack has no undrafted rookies, so those are made up: the bottom of a
 * generated class for the start year (and the year before, for players a year out of school, when
 * that runs short). They are archived as that year's undrafted signings, so a reload finds them.
 * New games only.
 */
export function fillHistoricCamps(state: GameState): void {
  if (!PACK || !state.era) return;
  const limit = RULES.rosterLimits.offseason;
  const year = RULES.season;
  const rng = rngFor(state.seed, "campfill");
  // Real street free agents young enough to still be trying out.
  const street = Object.entries(state.players)
    .filter(([id, p]) => p.status === "fa" && !p.team && PLAYER_BY_ID[id] && !onWaivers(state, id) && (ageOn(PLAYER_BY_ID[id].birthDate ?? null, `${year}-08-01`) ?? 30) <= 31)
    .map(([id]) => ({ id, pos: PLAYER_BY_ID[id].position as Position, v: read(rng, id), year: 0 }));
  // Made-up undrafted rookies: everyone in the class who wouldn't have gone in seven rounds.
  const madeUp = (y: number) => {
    const dc = draftClass(state.seed, y);
    const cut = dc.roundCuts[6];
    return dc.prospects.filter((p) => dc.hidden[p.id].value < cut).map((p) => ({ id: p.id, pos: p.position, v: read(rng, p.id, dc.hidden[p.id].overall), year: y }));
  };
  const short = TEAMS.reduce((n, t) => n + Math.max(0, limit - rosterCount(state, t.id).roster), 0);
  let pool = [...street, ...madeUp(year)];
  if (pool.length < short * 1.15) pool = [...pool, ...madeUp(year - 1)];
  const have: Record<string, Partial<Record<Position, number>>> = {};
  const count: Record<string, number> = {};
  for (const t of TEAMS) {
    have[t.id] = {};
    count[t.id] = rosterCount(state, t.id).roster;
  }
  for (const [id, p] of Object.entries(state.players)) {
    if (!p.team || !have[p.team] || (p.status !== "camp" && p.status !== "active")) continue;
    const pos = PLAYER_BY_ID[id]?.position as Position | undefined;
    if (pos) have[p.team][pos] = (have[p.team][pos] ?? 0) + 1;
  }
  const signed: Record<number, [string, string][]> = {};
  // Round by round in a shuffled order, so the best of the street spreads around the league.
  for (let pass = 0; pass < limit; pass++) {
    const order = TEAMS.map((t) => t.id).filter((t) => count[t] < limit).sort(() => rng() - 0.5);
    if (!order.length || !pool.length) break;
    for (const team of order) {
      const gap = (pos: Position) => ((CAMP_SHARE[pos] ?? 0) * limit) / SHARE_TOTAL - (have[team][pos] ?? 0);
      const wanted = (Object.keys(CAMP_SHARE) as Position[]).sort((a, b) => gap(b) - gap(a));
      let pick = -1;
      for (const pos of wanted) {
        for (let i = 0; i < pool.length; i++) if (pool[i].pos === pos && (pick < 0 || pool[i].v > pool[pick].v)) pick = i;
        if (pick >= 0) break;
      }
      if (pick < 0) continue;
      const c = pool.splice(pick, 1)[0];
      if (c.year) {
        if (!registerUndrafted(state, c.id, team, c.year)) continue;
        const bonus = Math.round((5_000 + rng() * 20_000) / 1000) * 1000;
        state.players[c.id] = { team, status: "camp" };
        state.contracts[c.id] = udfaDeal(team, state.date, bonus, year);
        payCash(state, team, bonus);
        (signed[c.year] ??= []).push([c.id, team]);
      } else {
        signStreetFreeAgent(state, team, c.id, { salary: minimumSalary(0, year) });
      }
      have[team][c.pos] = (have[team][c.pos] ?? 0) + 1;
      count[team]++;
    }
  }
  const drafts = history(state).drafts;
  for (const [y, udfa] of Object.entries(signed)) drafts.push({ year: Number(y), picks: [], udfa, returned: [], pickIds: [] });
  drafts.sort((a, b) => a.year - b.year);
  invalidateRosters(state);
}
