"""The real NFL seasons 1980-2025, for spectator mode's "real history" comparisons.

Each season's regular-season record by club (wins, losses, ties, points for
and against), how far each playoff club went, and the Super Bowl's winner and
loser, in the same shape the game keeps its own seasons in (SeasonRecord in
src/engine/types-business.ts). Club ids are the game's: the Oilers are
Tennessee's club, the 1980-1995 Browns Baltimore's, the Los Angeles and St.
Louis Rams "LA", the Raiders "LV", the Chargers "LAC" (sources.TEAM_CODE_FIX).

Sources: FiveThirtyEight's NFL game file for 1980-1998 (sources.fte_games) and
nflverse's schedule file (games.csv) from 1999.

Run: python pipeline/real_history.py  ->  data/real-history/seasons.json
"""

import json
from pathlib import Path

import pandas as pd

from constants import TEAM_CODE_FIX
from sources import _fetch, fte_games

FIRST, LAST = 1980, 2025
OUT = Path(__file__).parent.parent / "data" / "real-history" / "seasons.json"
# The round a club went out in, deepest last; the Super Bowl winner is CHAMP.
ROUNDS = ["WC", "DIV", "CONF", "SB"]


def frame(season: int, games: pd.DataFrame) -> pd.DataFrame:
    """One season's games: home/away, scores and the round (REG, WC, DIV, CONF, SB)."""
    if season < 1999:
        df = fte_games(season)
        df["game_type"] = df.game_type.replace({"CON": "CONF"})
        return df
    df = games[games.season == season].copy()
    for col in ("home_team", "away_team"):
        df[col] = df[col].replace(TEAM_CODE_FIX)
    df["game_type"] = df.game_type.replace({"CON": "CONF"})
    return df[["season", "home_team", "away_team", "home_score", "away_score", "game_type"]]


def season_record(season: int, df: pd.DataFrame) -> dict:
    df = df.dropna(subset=["home_score", "away_score"])
    records: dict[str, list[int]] = {}
    for g in df[df.game_type == "REG"].itertuples():
        h, a, hs, as_ = g.home_team, g.away_team, int(g.home_score), int(g.away_score)
        for t, us, them in ((h, hs, as_), (a, as_, hs)):
            r = records.setdefault(t, [0, 0, 0, 0, 0])
            r[0 if us > them else 1 if us < them else 2] += 1
            r[3] += us
            r[4] += them
    playoffs: dict[str, str] = {}
    champion = runner_up = None
    for g in df[df.game_type.isin(ROUNDS)].itertuples():
        hs, as_ = int(g.home_score), int(g.away_score)
        win, lose = (g.home_team, g.away_team) if hs > as_ else (g.away_team, g.home_team)
        playoffs[lose] = g.game_type
        playoffs.setdefault(win, g.game_type)
        if g.game_type == "SB":
            champion, runner_up = win, lose
    # A club that won a round and lost a later one is marked by the later round.
    for g in df[df.game_type.isin(ROUNDS)].itertuples():
        for t in (g.home_team, g.away_team):
            if t in playoffs and t != champion and ROUNDS.index(g.game_type) > ROUNDS.index(playoffs[t]):
                playoffs[t] = g.game_type
    if champion:
        playoffs[champion] = "CHAMP"
    return {"records": records, "playoffs": playoffs, "champion": champion, "runnerUp": runner_up}


def main() -> None:
    games = pd.read_csv(_fetch("schedules/games.csv", False), low_memory=False)
    out = {}
    for season in range(FIRST, LAST + 1):
        rec = season_record(season, frame(season, games))
        if not rec["champion"]:
            print(f"  {season}: no Super Bowl in the data, skipped")
            continue
        out[str(season)] = rec
        print(f"  {season}: {len(rec['records'])} clubs, champion {rec['champion']}")
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(out, separators=(",", ":")))
    print(f"wrote {OUT} ({OUT.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()
