import { completedDeal } from "./contracts";
import { PLAYERS, TEAMS } from "./league";
import { PACK } from "./pack";
import type { GameState } from "./types";

/**
 * A historical start's money as the clubs really carried it when camp opened
 * (pipeline/pack_contracts.py): deals the archive cut short run their real
 * length again, and each club carries the dead money its earlier releases left.
 * Only a new game takes these, so a save started before they existed plays on
 * with the books it began with.
 */
export function applyPackMoney(state: GameState): void {
  if (!PACK) return;
  const dead: Record<string, number> = {};
  for (const t of TEAMS) if (t.openingDead) dead[t.id] = t.openingDead;
  if (Object.keys(dead).length) (state.league ??= { caps: {} }).openingDead = dead;
  for (const p of PLAYERS) {
    if (!p.team || p.id in state.contracts) continue;
    const deal = completedDeal(p.id);
    if (deal) state.contracts[p.id] = deal;
  }
}
