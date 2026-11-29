import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { afterEach, describe, expect, it, vi } from "vitest";

// A historical start's money (pipeline/pack_contracts.py, packcap.ts): clubs open camp
// near the cap the way real ones did, deals the archive cut short run their length, and
// a save started before keeps the books it began with.
const pack = (year: number) => JSON.parse(gunzipSync(readFileSync(new URL(`../data/packs/${year}.json.gz`, import.meta.url))).toString());

async function engineFor(year: number) {
  vi.resetModules();
  (globalThis as { __NFL_PACK__?: unknown }).__NFL_PACK__ = pack(year);
  const season = await import("../src/engine/season");
  const league = await import("../src/engine/league");
  const cap = await import("../src/engine/cap");
  const contracts = await import("../src/engine/contracts");
  return { ...season, ...league, ...cap, ...contracts };
}

afterEach(() => {
  delete (globalThis as { __NFL_PACK__?: unknown }).__NFL_PACK__;
});

const median = (a: number[]) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];

describe("a historical start's money", () => {
  for (const year of [1998, 2012, 2024]) {
    it(`${year}: clubs open camp with about the room real clubs had`, async () => {
      const e = await engineFor(year);
      const s = e.newGame("DAL", "Test", { capRules: "real" }, 3);
      const cap = e.salaryCap(s, year);
      const room = e.TEAMS.map((t) => e.capSummary(s, t.id).space / cap);
      expect(median(room)).toBeGreaterThan(0.02);
      expect(median(room)).toBeLessThan(0.1);
      expect(Math.max(...room)).toBeLessThan(0.16);
    });
  }

  it("a deal the archive lost after the player was cut runs its real length", async () => {
    const e = await engineFor(2020);
    const s = e.newGame("DAL", "Test", { capRules: "real" }, 3);
    const p = e.PLAYERS.find((x) => x.team && x.contract.rest?.length)!;
    const end = p.contract.signedYear! + p.contract.years! - 1;
    expect(e.lastYear(e.dealOf(s, p.id))).toBe(end);
    // The pack's recorded deal is untouched, so a save started before keeps its books.
    expect(e.lastYear(e.originalDeal(p.id))).toBeLessThan(end);
  });
});
