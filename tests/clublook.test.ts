// Every club's building must stay readable: the accent on light and dark
// panels, the glint on the club's dark walls (src/ui/clubLook.ts).
import { describe, expect, it } from "vitest";
import { TEAM_COLORS } from "../src/engine/teamColors";
import { CLUB_LOOK, clubTheme, contrast } from "../src/ui/clubLook";

describe("club themes", () => {
  const clubs = [...Object.keys(TEAM_COLORS), "XPA"];
  it("has a look for every club", () => {
    for (const t of Object.keys(TEAM_COLORS)) expect(CLUB_LOOK[t], t).toBeTruthy();
  });
  it("keeps the accent and glint readable", () => {
    for (const t of clubs) {
      const v = clubTheme(t).vars;
      expect(contrast(v["--club-accent-l"], "#ffffff"), `${t} accent on light`).toBeGreaterThanOrEqual(3);
      expect(contrast(v["--club-accent-d"], "#161d23"), `${t} accent on dark`).toBeGreaterThanOrEqual(3);
      expect(contrast(v["--club-glint"], v["--club-deep"]), `${t} glint on walls`).toBeGreaterThanOrEqual(4.5);
      expect(contrast("#ffffff", v["--club-deep"]), `${t} white on walls`).toBeGreaterThanOrEqual(10);
    }
  });
  it("gives clubs different walls", () => {
    const walls = new Set(Object.keys(TEAM_COLORS).map((t) => clubTheme(t).vars["--club-deep"]));
    expect(walls.size).toBeGreaterThan(20);
  });
});
