"""Completes the money side of a historical pack: the contract years the
archive lost and each club's dead money when camp opens.

    python pipeline/pack_contracts.py            # every pack in data/packs
    python pipeline/pack_contracts.py 2012       # one

OverTheCap's archive keeps a contract's later years only while the player
stayed on it: when a club cut him, the rest of the deal is gone from the
record. A pack built from it shows those players' deals ending early, so the
league opens its second league year with a third of its money free and the
room carries over and grows every year after. Two additions, both labeled
estimated, and nothing else in the pack changes (rosters, ratings and the deals
as recorded stay as they are, so saves started earlier load as before):

* `contract.rest`: the years from the last one on record to the deal's real
  length (signed year plus years), at its average salary, with the signing
  bonus proration carried on for up to five years. Only deals from the archive
  are completed; modeled deals (contract_model.py) already run their length.
* `contract.revised`: a modeled deal (contract_model.py, as the pre-2011 packs
  use) for a veteran the archive has no deal for at all, who stood at the
  league minimum in packs built before the model existed; the rest get that
  season's own minimum, not the 2026 table's. A club pushed past 97% of the
  cap by them has its modeled deals cut back to it.
* `team.openingDead`: dead money from players released before camp. The open
  data has no per-club figure, so it is modeled: what takes a club's Top 51
  payroll to the room clubs usually opened camp with (about 2 to 11 percent
  of the cap), never more than a third of the cap, and none for a club
  already past that. Only for seasons with a salary cap (1994 on); before it
  each owner set his own payroll under the league's ceiling.

The game applies both when a new game starts from the pack (packcap.ts).
"""

import gzip
import hashlib
import json
import random
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

PACKS = Path(__file__).parent.parent / "data" / "packs"
FROM_ARCHIVE = {"overthecap", "estimated-from-apy"}
CAP_FROM = 1994


def _rng(key: str) -> random.Random:
    return random.Random(int(hashlib.sha256(key.encode()).hexdigest()[:12], 16))


def _minimum(rules: dict, year: int, exp: int) -> int:
    table = (rules.get("minimumByYear") or {}).get(str(year)) or rules["minimumSalary"]
    step = max((int(k) for k in table if int(k) <= exp), default=0)
    return int(table[str(step)])


def rest_of_deal(p: dict, season: int, rules: dict) -> list:
    """The years an archive deal ran past its last recorded one, at its average salary."""
    c = p.get("contract") or {}
    if c.get("source") not in FROM_ARCHIVE or not c.get("seasons") or not c.get("apy"):
        return []
    end = (c.get("signedYear") or season) + (c.get("years") or 1) - 1
    last = max(s["year"] for s in c["seasons"])
    if end <= last or last < season:
        return []
    known = max(c["seasons"], key=lambda s: s["year"])
    # A signing bonus is spread over at most five years of the deal.
    prorate_to = (c.get("signedYear") or season) + min(c.get("years") or 1, 5) - 1
    out = []
    for year in range(last + 1, min(end, season + 6) + 1):
        pro = known["proratedBonus"] if year <= prorate_to else 0
        exp = (p.get("yearsExp") or 0) + year - season
        base = max(_minimum(rules, year, exp), int(c["apy"]) - pro)
        out.append({"year": year, "team": None, "baseSalary": base, "proratedBonus": pro, "rosterBonus": 0,
                    "optionBonus": 0, "workoutBonus": 0, "otherBonus": 0, "guaranteedSalary": 0, "capHit": base + pro})
    return out


def revise_minimums(pack: dict) -> int:
    """Modeled deals for rostered veterans the archive has no deal for (the older builds left them at the 2026 minimum)."""
    from contract_model import model_contract
    season, cap, rules = pack["season"], pack["rules"]["salaryCap"], pack["rules"]
    minimum = lambda exp, year: _minimum(rules, year, exp)
    modeled = 0
    for p in pack["players"]:
        c = p.get("contract") or {}
        if not p.get("team") or c.get("source") != "estimated-minimum" or p["id"] not in pack["ratings"]:
            continue
        deal = model_contract(p, pack["ratings"][p["id"]]["overall"], season, cap, minimum)
        if deal:
            modeled += 1
        else:
            seasons = [{**s, "baseSalary": minimum((p.get("yearsExp") or 0) + s["year"] - season, s["year"])} for s in c["seasons"]]
            for s in seasons:
                s["capHit"] = s["baseSalary"]
            if all(a["capHit"] == b["capHit"] for a, b in zip(seasons, c["seasons"])):
                continue
            deal = {**c, "seasons": seasons, "apy": seasons[0]["baseSalary"], "totalValue": sum(s["baseSalary"] for s in seasons)}
        c["revised"] = deal
    # Clubs ran close to the cap, not past it: modeled deals give way at 97%.
    by_team: dict = {}
    for p in pack["players"]:
        if p.get("team"):
            by_team.setdefault(p["team"], []).append(p)
    for mine in by_team.values():
        deal = lambda p: p["contract"].get("revised") or p["contract"]
        hit = lambda p: next((s["capHit"] for s in deal(p).get("seasons", []) if s["year"] == season), 0)
        top51 = sum(sorted((hit(p) for p in mine), reverse=True)[:51])
        flex = [p for p in mine if (p["contract"].get("revised") or {}).get("source") == "modeled"]
        room = sum(hit(p) for p in flex)
        if top51 <= 0.97 * cap or not room:
            continue
        k = max(0.2, 1 - (top51 - 0.97 * cap) / room)
        for p in flex:
            d = p["contract"]["revised"]
            for s in d["seasons"]:
                floor = minimum((p.get("yearsExp") or 0) + s["year"] - season, s["year"])
                s["baseSalary"] = s["capHit"] = int(max(floor, round(s["capHit"] * k, -3)))
            d["apy"] = d["seasons"][0]["baseSalary"]
            d["totalValue"] = sum(s["baseSalary"] for s in d["seasons"])
            d["apyCapPct"] = round(d["apy"] / cap, 4)
    return modeled


def opening_dead(pack: dict) -> dict:
    """Modeled dead money per club: what brings its Top 51 payroll to a usual camp-opening room."""
    season, cap = pack["season"], pack["rules"]["salaryCap"]
    hits: dict = {}
    for p in pack["players"]:
        if not p.get("team"):
            continue
        c = p.get("contract") or {}
        hit = next((s["capHit"] for s in (c.get("revised") or c).get("seasons", []) if s["year"] == season), 0)
        hits.setdefault(p["team"], []).append(hit)
    out = {}
    for team, h in hits.items():
        top51 = sum(sorted(h, reverse=True)[:51])
        room = _rng(f"opening-room:{season}:{team}").uniform(0.02, 0.11) * cap
        out[team] = int(round(max(0, min(cap / 3, cap - top51 - room)), -4))
    return out


def complete(season: int) -> None:
    path = PACKS / f"{season}.json.gz"
    pack = json.loads(gzip.decompress(path.read_bytes()))
    rules = pack["rules"]
    filled = years = 0
    for p in pack["players"]:
        c = p.get("contract")
        if not c:
            continue
        c.pop("rest", None)
        c.pop("revised", None)
        if not p.get("team"):
            continue
        rest = rest_of_deal(p, season, rules)
        if rest:
            c["rest"] = rest
            filled += 1
            years += len(rest)
    modeled = revise_minimums(pack)
    dead = opening_dead(pack) if season >= CAP_FROM else {}
    for t in pack["teams"]:
        t.pop("openingDead", None)
        if dead.get(t["id"]):
            t["openingDead"] = dead[t["id"]]
    raw = json.dumps(pack, separators=(",", ":"), ensure_ascii=False, allow_nan=False).encode()
    path.write_bytes(gzip.compress(raw, 9, mtime=0))
    cap = rules["salaryCap"]
    share = sorted(v / cap for v in dead.values())
    mid = f"{share[len(share) // 2]:.3f}" if share else "-"
    print(f"{season}: {filled} deals completed ({years} years), {modeled} modeled, opening dead money median {mid} of the cap")


if __name__ == "__main__":
    for y in [int(a) for a in sys.argv[1:]] or sorted(int(p.name[:4]) for p in PACKS.glob("*.json.gz")):
        complete(y)
