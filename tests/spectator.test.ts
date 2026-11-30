import { describe, expect, it } from "vitest";
import { newGame, simDays } from "../src/engine/season";
import { DEFAULT_SETUP } from "../src/engine/ownership";
import { GAMES_BY_DATE, RULES } from "../src/engine/league";
import { minuteOf, nowMinute } from "../src/engine/clock";
import { AREA_KEYS, openMemos } from "../src/engine/delegation";
import { openQuestions } from "../src/engine/press";
import { inControl } from "../src/engine/takeover";
import { REAL_FIRST, REAL_LAST, realSeason, seasonDiff, targetDate, titleCounts, watchStep } from "../src/engine/spectator";
import { checkAchievements } from "../src/engine/achievements";
import type { SeasonRecord } from "../src/engine/types";

// Spectator mode (spectator.ts): no club of the player's own, every club run by its people.
describe("spectator mode", () => {
  const s = newGame("DET", "x", { capRules: "real" }, 7, { ...DEFAULT_SETUP, entry: "spectator", follow: false });

  it("starts with no club, no money and every call delegated", () => {
    expect(s.tenure?.role).toBe("spectator");
    expect(inControl(s)).toBe(false);
    expect(s.spectator?.follow).toBe(false);
    expect(s.settings.finances).toBe("relaxed");
    expect(AREA_KEYS.every((a) => s.office?.modes[a] === "delegate")).toBe(true);
    expect(checkAchievements(s)).toEqual([]);
  });

  it("runs to opening day with the staff settling every memo, and stops at the first kickoff", () => {
    s.spectator!.stopOn = "never";
    const to = targetDate(s, "opener")!;
    expect(to).toBe(RULES.keyDates.regularSeasonStart);
    for (const _ of simDays(s, `to:${to}`)) { /* a day at a time */ }
    expect(s.date).toBe(to);
    const first = Math.min(...GAMES_BY_DATE[to].map((g) => minuteOf(g.timeET)));
    expect(nowMinute(s)).toBe(first);
    expect(openMemos(s).filter((m) => m.status === "open")).toHaveLength(0);
    expect(openQuestions(s)).toHaveLength(0);
    // The opener goes live, then the day ends after the last game.
    const g = GAMES_BY_DATE[to][0];
    expect(s.live?.[g.id]).toBeTruthy();
    for (let i = 0; i < 80 && s.date === to; i++) watchStep(s, 20);
    expect(s.date > to).toBe(true);
    expect(s.results[g.id]).toBeTruthy();
  }, 120_000);

  it("stops a run early for an alert at the spectator's stop level", () => {
    s.spectator!.stopOn = "stories";
    const start = s.date;
    for (const _ of simDays(s, `to:${RULES.keyDates.regularSeasonEnd}`)) { /* */ }
    expect(s.date < RULES.keyDates.regularSeasonEnd).toBe(true);
    expect(s.date > start).toBe(true);
    expect(s.spectator!.alerts.some((a) => a.level >= 2)).toBe(true);
  }, 120_000);
});

describe("real history", () => {
  it("has every season 1980-2025 with its champion and records", () => {
    expect(REAL_FIRST).toBe(1980);
    expect(REAL_LAST).toBe(2025);
    expect(realSeason(1985)!.champion).toBe("CHI");
    expect(realSeason(1985)!.records.CHI.slice(0, 3)).toEqual([15, 1, 0]);
    expect(realSeason(2007)!.records.NE.slice(0, 3)).toEqual([16, 0, 0]);
    expect(realSeason(2007)!.playoffs.NE).toBe("SB");
    expect(Object.keys(realSeason(1982)!.playoffs)).toHaveLength(16);
    for (let y = 1980; y <= 2025; y++) {
      const r = realSeason(y)!;
      expect(r.champion, String(y)).toBeTruthy();
      expect(Object.keys(r.records).length, String(y)).toBe(y < 1995 ? 28 : y < 1999 ? 30 : y < 2002 ? 31 : 32);
    }
  });

  it("sets a league season against the real one", () => {
    const real = realSeason(2010)!;
    const ours: SeasonRecord = { season: 2010, records: { ...real.records, GB: [4, 12, 0, 200, 400] }, place: {}, playoffs: { ...real.playoffs, DET: "WC" }, leaders: {}, champion: "DET" };
    delete ours.playoffs.GB;
    const d = seasonDiff(ours);
    expect(d.swings[0].team).toBe("GB");
    expect(d.swings[0].diff).toBe(-6);
    expect(d.newIn).toEqual(["DET"]);
    expect(d.missed).toEqual(["GB"]);
    const fake = { history: { seasons: [ours] }, spectator: { from: 2010 }, results: {} } as never;
    expect(titleCounts(fake)).toEqual([{ team: "DET", ours: 1, real: 0 }, { team: "GB", ours: 0, real: 1 }]);
  });
});
