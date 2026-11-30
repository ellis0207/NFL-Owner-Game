// The five football engines against the real league, read from season-end
// saves: rosters (age, rookies, players used), trades (count, timing, what
// moves), the draft (who becomes a starter), staff (firings, tenure) and the
// free-agent market (top deals by position, cap room left over).
//
// Make the saves with the balance report, then read them here:
//   SAVE_DIR=<dir> [ERA=<year>] npx vite-node tests/balance-report.ts 5 7
//   [ERA=<year>] npx vite-node tests/engines-report.ts <dir>/seed7-<era>-<season>.txt
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";

const era = process.env.ERA ? Number(process.env.ERA) : null;
if (era) (globalThis as { __NFL_PACK__?: unknown }).__NFL_PACK__ = JSON.parse(gunzipSync(readFileSync(new URL(`../data/packs/${era}.json.gz`, import.meta.url))).toString());

const { decompress } = await import("../src/save/codec");
const { HIDDEN_RATINGS, PLAYER_BY_ID, TEAMS } = await import("../src/engine/league");
const { history } = await import("../src/engine/seasons");
const { capSummary } = await import("../src/engine/cap");
const { dealOf, leagueYear, salaryCap } = await import("../src/engine/contracts");
const { ageOn } = await import("../src/engine/dates");

/**
 * Real benchmarks (2015-2024 unless noted). Rosters: 53-man rosters average about 26.2
 * years, with about 15% at 30 or older and 20-25% first-year players; a club uses 70 to 72
 * players a season (2023-24 snap counts; 67-68 a club league-wide, a player counted once). Trades: 30-50 deals a league year that involve players or picks, about a
 * third during the draft, 8-15 in the deadline's last week. Staff: 4-10 head coach changes a
 * year (mean ~6.5), about one in five head coaches gone after two seasons, median tenure of
 * the coaches in place ~3 seasons; 3-7 GM changes. The market: the top deal at each position
 * as a share of the cap (2024: QB ~22%, EDGE ~14%, WR ~14%, CB ~11%, OT ~11%, IDL ~13%,
 * S ~8%, LB ~8%, RB ~7%, TE ~7%, IOL ~8%); clubs open camp with 2-11% of the cap free.
 */
const TOP_SHARE: Record<string, number> = { QB: 0.22, EDGE: 0.14, DE: 0.14, WR: 0.14, CB: 0.11, OT: 0.11, T: 0.11, DT: 0.13, IDL: 0.13, S: 0.08, LB: 0.08, RB: 0.07, TE: 0.07, G: 0.08, C: 0.07, OG: 0.08 };

const file = process.argv[2];
const state = await decompress(readFileSync(file, "utf8"));
const h = history(state);
const last = Math.max(...h.seasons.map((s) => s.season));
const pct = (x: number) => `${Math.round(x * 100)}%`;
const med = (v: number[]) => { const s = [...v].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : NaN; };

console.log(`${file}: ${state.date}, last season ${last}${era ? `, started ${era}` : ""}`);

// ---- Rosters ----
// Everyone who played a snap last season, at his age that September.
const playedIds = Object.entries(h.snaps).filter(([, by]) => (by[last]?.games ?? 0) > 0).map(([id]) => id);
const ages = playedIds.map((id) => ageOn(PLAYER_BY_ID[id]?.birthDate ?? null, `${last}-09-01`) ?? NaN).filter((a) => !isNaN(a));
const newIds = new Set(h.drafts.filter((d) => d.year === last).flatMap((d) => [...d.picks.map((p) => p[0]), ...d.udfa.map((u) => u[0])]));
const rookies = playedIds.filter((id) => newIds.has(id)).length;
const used = playedIds.length / TEAMS.length;
console.log(`\nRosters (${playedIds.length} played in ${last}): mean age ${(ages.reduce((a, b) => a + b, 0) / ages.length).toFixed(1)} (real ~26.2), 30+ ${pct(ages.filter((a) => a >= 30).length / ages.length)} (real ~15%), rookies ${pct(rookies / playedIds.length)}${newIds.size ? "" : " (no class archived)"} (real ~18%), players with snaps, league-wide per club ${used.toFixed(0)} (real 2023-24: 67-68; counted club by club 70-72)`);
const byAge: Record<number, number> = {};
for (const a of ages) byAge[Math.min(36, Math.max(21, a))] = (byAge[Math.min(36, Math.max(21, a))] ?? 0) + 1;
console.log(`  ages: ${Object.entries(byAge).map(([a, n]) => `${a}:${pct(n / ages.length)}`).join(" ")}`);

// ---- Trades by league year ----
const log = (state.trades?.log ?? []).filter((t) => t.status === "done");
for (const y of [...new Set(log.map((t) => leagueYear(t.date)))].sort()) {
  const ts = log.filter((t) => leagueYear(t.date) === y);
  const month: Record<string, number> = {};
  for (const t of ts) month[t.date.slice(5, 7)] = (month[t.date.slice(5, 7)] ?? 0) + 1;
  const picksOnly = ts.filter((t) => t.send.every((side) => side.every((a) => a.kind === "pick"))).length;
  const players = ts.flatMap((t) => t.send.flat().filter((a) => a.kind === "player"));
  const user = ts.filter((t) => t.teams.includes(state.userTeam)).length;
  const dl = ts.filter((t) => t.date.slice(5) >= "10-15" && t.date.slice(5) <= "11-10").length;
  const cut = ts.filter((t) => t.date.slice(5) >= "08-15" && t.date.slice(5) <= "09-05").length;
  console.log(`\nTrades ${y}: deadline stretch (Oct 15-Nov 10) ${dl} (real 10-18), cutdown (Aug 15-Sep 5) ${cut} (real 8-15)`);
  console.log(`Trades ${y}: ${ts.length} (${user} ours), picks only ${picksOnly}, players moved ${players.length}; by month ${Object.entries(month).sort().map(([m, n]) => `${m}:${n}`).join(" ")}`);
}

// ---- Staff ----
const slog = state.staff?.log ?? [];
for (let y = Math.min(...h.seasons.map((s) => s.season)); y <= last; y++) {
  const win = slog.filter((l) => l.date >= `${y}-03-01` && l.date < `${y + 1}-03-01`);
  const hc = win.filter((l) => / fire /.test(l.text) && /head coach/.test(l.text)).length;
  const gm = win.filter((l) => / fire /.test(l.text) && /general manager/.test(l.text)).length;
  const hires = win.filter((l) => / hire /.test(l.text) && /as head coach/.test(l.text)).length;
  console.log(`Staff ${y}: HC fired ${hc}, GM fired ${gm}, HC hires ${hires}`);
}
const hcs = Object.values(state.staff?.people ?? {}).filter((c) => c.team && c.role === "HC");
// Seasons each will have coached once the coming one starts (a January hire is in his first).
const tenure = hcs.map((c) => last + 2 - c.hiredYear);
console.log(`Head coaches now ${hcs.length}: tenure median ${med(tenure)} (real ~3), 1st/2nd year ${tenure.filter((t) => t <= 2).length}, 6+ years ${tenure.filter((t) => t >= 6).length} (real ~6-8)`);

// ---- Draft classes ----
const ability = (id: string) => (HIDDEN_RATINGS[id]?.overall ?? NaN) + (state.players[id]?.dev ?? 0);
for (const d of h.drafts) {
  const played = last - d.year + 1;
  if (played < 1) continue;
  const starters = Array.from({ length: 7 }, () => [0, 0]);
  for (const [id, , round] of d.picks) {
    const sn = h.snaps[id]?.[last];
    starters[round - 1][1]++;
    if (sn && Math.max(sn.offShare, sn.defShare) >= 0.5) starters[round - 1][0]++;
  }
  const best = d.picks.filter(([id]) => !isNaN(ability(id))).sort((a, b) => ability(b[0]) - ability(a[0])).slice(0, 32);
  console.log(`Draft ${d.year} (${played} in): starters by round ${starters.map(([s, n]) => (n ? pct(s / n) : "-")).join(" ")}; best 32: R1 ${best.filter((p) => p[2] === 1).length}, R4+ ${best.filter((p) => p[2] >= 4).length}`);
}
console.log("  real starters in year 3: 66% 49% 34% 23% 19% 9% 5%; best 32 by year 3: R1 11-19, R4+ 2-8");

// ---- The market and cap room ----
const year = leagueYear(state.date);
const cap = salaryCap(state, year);
const top: Record<string, number[]> = {};
for (const [id, p] of Object.entries(state.players)) {
  if (!p.team) continue;
  const pos = PLAYER_BY_ID[id]?.position;
  const apy = dealOf(state, id)?.apy ?? 0;
  if (pos && apy) (top[pos] ??= []).push(apy / cap);
}
console.log(`\nTop deal at each position, share of the ${year} cap (real 2024 in brackets):`);
console.log("  " + Object.entries(top).filter(([pos]) => TOP_SHARE[pos]).map(([pos, v]) => { v.sort((a, b) => b - a); return `${pos} ${pct(v[0])} 5th ${pct(v[4] ?? 0)} [${pct(TOP_SHARE[pos])}]`; }).join(", "));
// CPU clubs only: in a report run the owner's club is left alone and banks every dollar.
const room = TEAMS.filter((t) => t.id !== state.userTeam).map((t) => capSummary(state, t.id, year).space / cap).sort((a, b) => a - b);
console.log(`CPU cap room ${year} (top 51): median ${pct(med(room))}, top three ${room.slice(-3).map(pct).join(" ")}, lowest ${pct(room[0])}`);
