import { useMemo, useState } from "react";
import { capSummary } from "../engine/cap";
import { longDate, shortDate } from "../engine/dates";
import { bindCustomLeague, checkPack, packTemplate, setCustomLeague } from "../engine/custompack";
import { BASE_SEASON, TEAMS } from "../engine/league";
import { FIRST_PACK, LAST_PACK, PACK_ERROR } from "../engine/pack";
import { newGame, openingGame, veteranReportDate } from "../engine/season";
import { TEAM_COLORS } from "../engine/teamColors";
import { STADIUM_BY_TEAM, STRUCTURE_LABEL } from "../engine/stadiums";
import type { GameState, Settings } from "../engine/types";
import { BACKGROUNDS, DEFAULT_SETUP, GOAL_KEYS, GOALS, SCENARIOS, SPENDING, STYLES, WEALTH, DEFAULT_CUSTOM, type CustomStart, type OwnerSetup, type Scenario } from "../engine/ownership";
import { switchEra, WATCH_KEY } from "./App";
import { DIFFICULTY, DIFFICULTY_KEYS, type Difficulty } from "../engine/difficulty";
import { money, onColor } from "./format";
import { TeamBadge } from "./gfx";
import { FileButton } from "./kit";
import { classLabel, REAL_YEARS } from "../engine/realclasses";
import { chooseDraftClass } from "../engine/classpick";
import type { StopOn } from "../engine/spectator";

/** The seasons a game can start in: the 2026 default and every season with a data pack (1980 on). */
const ERAS = [2026, ...Array.from({ length: LAST_PACK - FIRST_PACK + 1 }, (_, i) => LAST_PACK - i)];
/** The seasons grouped by the league's eras, newest first (real: the 2020, 2011 and 1993 labor deals; Houston's 2002 realignment). */
const ERA_GROUPS: { label: string; from: number; to: number }[] = [
  { label: "Today", from: 2026, to: 2026 },
  { label: "The 2020 labor deal (17 games from 2021)", from: 2020, to: 2025 },
  { label: "The 2011 labor deal", from: 2011, to: 2019 },
  { label: "32 clubs, before the rookie wage scale", from: 2002, to: 2010 },
  { label: "31 clubs, before Houston", from: 1999, to: 2001 },
  { label: "The first years of the cap", from: 1994, to: 1998 },
  { label: "Before the cap: Plan B free agency", from: 1989, to: 1993 },
  { label: "The 1980s: strikes and the USFL", from: 1980, to: 1988 },
];

/** Saves a text file through the browser. */
export function download(name: string, text: string): void {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function withLeague(state: GameState, pack: ReturnType<typeof checkPack>["pack"]): GameState {
  if (!pack) return state;
  setCustomLeague(state, pack);
  bindCustomLeague(state);
  return state;
}

export function NewGame({ onStart, onBack, spectate = false }: { onStart: (s: GameState) => void; onBack: () => void; spectate?: boolean }) {
  const [watch, setWatch] = useState(spectate);
  const [team, setTeam] = useState("DET");
  // Spectator mode: the club to follow, or none.
  const [follow, setFollow] = useState<string | null>(null);
  const [stopOn, setStopOn] = useState<StopOn>("big");
  const [owner, setOwner] = useState("");
  const [capRules, setCapRules] = useState<Settings["capRules"]>("real");
  const [finances, setFinances] = useState<NonNullable<Settings["finances"]>>("real");
  const [profile, setProfile] = useState<OwnerSetup>(DEFAULT_SETUP);
  const [scouting, setScouting] = useState<NonNullable<Settings["scouting"]>>("real");
  const [level, setLevel] = useState<Difficulty>("standard");
  const [ironman, setIronman] = useState(false);
  const [altHistory, setAltHistory] = useState(false);
  // The first draft's class: its own year's real class, a generated one, or another year's (realclasses.ts).
  const firstDraft = BASE_SEASON + 1;
  const [draftSrc, setDraftSrc] = useState<number>(REAL_YEARS.includes(firstDraft) ? firstDraft : 0);
  const [league, setLeague] = useState<{ name: string; pack?: ReturnType<typeof checkPack>["pack"]; note: string } | null>(null);
  const custom = profile.custom ?? DEFAULT_CUSTOM;
  const setCustom = (c: Partial<CustomStart>) => setProfile({ ...profile, custom: { ...custom, ...c } });
  const set = (p: Partial<OwnerSetup>) => setProfile({ ...profile, ...p });

  const preview = useMemo(() => {
    const s = newGame(team, "preview", { capRules }, 1);
    const opener = openingGame(team);
    return { cap: capSummary(s, team), opener, report: veteranReportDate(team) };
  }, [team, capRules]);

  const selected = TEAMS.find((t) => t.id === team)!;
  const opp = preview.opener.home === team ? preview.opener.away : preview.opener.home;

  const step = (n: number, text: string) => <h2 className="fd-step"><span className="fd-step-num">{n}</span>{text}</h2>;

  const modeSwitch = (
    <div className="bt-speeds" role="group" aria-label="How you play">
      <button aria-pressed={!watch} onClick={() => setWatch(false)}>Own a club</button>
      <button aria-pressed={watch} onClick={() => setWatch(true)}>Watch the league</button>
    </div>
  );

  const when = (
        <div className="panel stack tight">
          {step(1, watch ? "Where history starts" : "When you start")}
          <label className="field"><span className="label">Starting season</span>
            <select value={BASE_SEASON} onChange={(e) => {
              try { if (watch) sessionStorage.setItem(WATCH_KEY, "1"); } catch { /* storage blocked */ }
              void switchEra(Number(e.target.value), undefined, true);
            }}>
              {ERA_GROUPS.map((g) => {
                const years = ERAS.filter((y) => y >= g.from && y <= g.to);
                return years.length ? (
                  <optgroup key={g.label} label={g.label}>
                    {years.map((y) => <option key={y} value={y}>{y === 2026 ? "2026 (today)" : `${y} season`}</option>)}
                  </optgroup>
                ) : null;
              })}
            </select>
          </label>
          {PACK_ERROR && <span className="bad">{PACK_ERROR}</span>}
          <span className="muted">{BASE_SEASON === 2026
            ? "The league as it stands in summer 2026. Pick an earlier season to start from that year's real rosters, contracts, schedule, stadiums, head coaches and salary cap."
            : `The league as camps opened in ${BASE_SEASON}: real rosters, contracts signed by then, the schedule, stadiums and city names, head coaches, the cap and that season's rules${BASE_SEASON < 2021 ? " (16 games" + (BASE_SEASON < 2020 ? ", a 12-team playoff field" : "") + ")" : ""}. Coordinators, general managers and the preseason schedule are made up, and money is scaled to the era.`}</span>
          {BASE_SEASON !== 2026 && (
            <label className="toggle">
              <input id="alt-history" type="checkbox" checked={altHistory} onChange={(e) => setAltHistory(e.target.checked)} />
              <span><strong>Alternate history</strong><br /><span className="muted">Off: the real timeline plays out after {BASE_SEASON} (rule changes, the 2020 labor deal, the caps, the Rams', Chargers' and Raiders' moves, club sales). On: none of it happens on its own; only your league's votes, moves and sales change things.</span></span>
            </label>
          )}
          <label className="field"><span className="label">First draft class ({firstDraft} draft)</span>
            <select value={draftSrc} onChange={(e) => setDraftSrc(Number(e.target.value))}>
              {REAL_YEARS.includes(firstDraft) && <option value={firstDraft}>{classLabel(firstDraft, firstDraft)}</option>}
              <option value={0}>{classLabel(0, firstDraft)}</option>
              {REAL_YEARS.filter((y) => y !== firstDraft).map((y) => <option key={y} value={y}>{classLabel(y, firstDraft)}</option>)}
            </select>
          </label>
          <span className="muted">{draftSrc
            ? `Every real prospect${draftSrc > 2026 ? " on the early board" : ""}, seen by everyone about where ${draftSrc > 2026 ? "the board has him" : "he was really drafted"}. What he becomes ${draftSrc > 2026 ? "is unknown, like any class's" : "follows his real career, so deep scouting can find the late-round stars"}.${draftSrc <= BASE_SEASON ? " Players from it already in the league appear twice." : ""} After each draft you pick the next class.`
            : "A made-up class, different in every game. After each draft you pick the next class."}</span>
          <div className="field"><span className="label">Custom league pack (optional)</span>
            <div className="btn-row">
              <FileButton label={league ? `Pack: ${league.name}` : "Choose a league pack"} onFile={async (f) => {
                const c = checkPack(await f.text());
                setLeague({ name: f.name, pack: c.pack, note: c.ok ? `"${c.pack!.name}" renames ${Object.keys(c.pack!.teams).length} clubs.${c.warnings.length ? " " + c.warnings.join(" ") : ""}` : c.errors.join(" ") });
              }} />
              {league && <button className="btn" onClick={() => setLeague(null)}>Clear</button>}
            </div>
          </div>
          {league && <span className={league.pack ? "muted" : "bad"}>{league.note}</span>}
          <span className="muted">Rename and repaint the clubs: city, name and colors. <button className="btn small" onClick={() => download("league-pack.json", packTemplate())}>Download a template</button></span>
        </div>
  );

  const picks = (selected: string | null, pick: (t: string) => void) => (
        <div className="fd-picks">
          {(["AFC", "NFC"] as const).flatMap((conf) =>
            (["East", "North", "Central", "South", "West"] as const).filter((div) => TEAMS.some((t) => t.conference === conf && t.division === div)).map((div) => (
              <div key={conf + div} className="division">
                <h3>{conf} {div}</h3>
                {TEAMS.filter((t) => t.conference === conf && t.division === div).map((t) => (
                  <button key={t.id} className="fd-pick" aria-pressed={selected === t.id} onClick={() => pick(t.id)}>
                    <TeamBadge team={t.id} size={30} noTip />
                    <span>{t.city} {t.name}</span>
                  </button>
                ))}
              </div>
            )),
          )}
        </div>
  );

  if (watch) {
    const seen = follow ? TEAMS.find((t) => t.id === follow) : undefined;
    return (
      <div className="title-page">
        <div className="title-card">
          <div className="btn-row"><button className="btn small" onClick={onBack}>Back</button>{modeSwitch}</div>
          <h1>Watch the league</h1>
          <p className="muted">Spectator mode: you own no club. Every club is run by its own owner, front office and coaches, and the league plays on by itself while you watch: any game live, the stories as they break, each season's recap, and {BASE_SEASON < 2026 ? `how this league's history drifts from the real one after ${BASE_SEASON}` : "the seasons after today, the league's future"}.</p>
          {when}
          {step(2, "A club to follow (optional)")}
          <span className="muted">Pick a club to keep an eye on: its colors dress the pages and the Clubs page opens on it. It's run by its own people like every other club.</span>
          <div className="btn-row"><button className="fd-pick" aria-pressed={!follow} onClick={() => setFollow(null)}><span>No favorite: the whole league</span></button></div>
          {picks(follow, (t) => setFollow(follow === t ? null : t))}
          <div className="panel stack">
            {step(3, "How you watch")}
            <label className="field"><span className="label">When auto-play stops</span>
              <select value={stopOn} onChange={(e) => setStopOn(e.target.value as StopOn)}>
                <option value="big">For big moments: championships, records, blockbuster trades, the No. 1 pick</option>
                <option value="stories">For every notable story: upsets, playoff results, coaching changes, trades</option>
                <option value="never">Never: the league plays on until you pause</option>
              </select>
            </label>
            <label className="toggle">
              <input id="cap-rules" type="checkbox" checked={capRules === "real"} onChange={(e) => setCapRules(e.target.checked ? "real" : "off")} />
              <span><strong>Real salary cap rules</strong><br /><span className="muted">Off: clubs spend without a cap, and the rich ones stack their rosters.</span></span>
            </label>
            <button className="fd-start" style={seen ? { background: TEAM_COLORS[seen.id][0], color: onColor(TEAM_COLORS[seen.id][0]) } : undefined} onClick={() => {
              const seed = Date.now() % 2 ** 31;
              // The engine keeps one club in view; without a favorite the seed picks it.
              const club = follow ?? TEAMS[seed % TEAMS.length].id;
              const s = withLeague(newGame(club, "Spectator", { capRules, scouting: "real", difficulty: "standard", ...(BASE_SEASON !== 2026 && altHistory ? { altHistory } : {}) }, seed, { ...DEFAULT_SETUP, entry: "spectator", follow: !!follow }), league?.pack);
              s.spectator!.stopOn = stopOn;
              chooseDraftClass(s, draftSrc);
              onStart(s);
            }}>
              Start watching{BASE_SEASON < 2026 ? ` from ${BASE_SEASON}` : ""}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="title-page">
      <div className="title-card">
        <div className="btn-row"><button className="btn small" onClick={onBack}>Back</button>{modeSwitch}</div>
        <h1>Pick your franchise</h1>
        {when}
        {step(2, "Pick your club")}
        {picks(team, setTeam)}
        <div className="split">
          <div className="panel stack">
            {step(3, "Who you are")}
            <label className="field"><span className="label">Background</span>
              <select value={profile.background} onChange={(e) => set({ background: e.target.value as OwnerSetup["background"] })}>
                {Object.entries(BACKGROUNDS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </select>
            </label>
            <span className="muted">{BACKGROUNDS[profile.background].what}</span>
            <label className="field"><span className="label">Your money outside the team</span>
              <select value={profile.wealth} onChange={(e) => set({ wealth: Number(e.target.value) as OwnerSetup["wealth"] })}>
                {WEALTH.map((w, i) => <option key={w.label} value={i}>{w.label}: {w.what}</option>)}
              </select>
            </label>
            <label className="field"><span className="label">How involved you'll be</span>
              <select value={profile.style} onChange={(e) => set({ style: e.target.value as OwnerSetup["style"] })}>
                {Object.entries(STYLES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </label>
            <label className="field"><span className="label">Spending</span>
              <select value={profile.spending} onChange={(e) => set({ spending: e.target.value as OwnerSetup["spending"] })}>
                {Object.entries(SPENDING).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </label>
            <label className="field"><span className="label">Patience for a rebuild</span>
              <select value={profile.patience} onChange={(e) => set({ patience: Number(e.target.value) })}>
                {[1, 2, 3, 4, 5, 6].map((y) => <option key={y} value={y}>{y} season{y > 1 ? "s" : ""}</option>)}
              </select>
            </label>
            <label className="field"><span className="label">How you come in</span>
              <select value={profile.entry ?? "owner"} onChange={(e) => set({ entry: e.target.value as OwnerSetup["entry"] })}>
                <option value="owner">Controlling owner: you bought the club and run it</option>
                <option value="buyer">Buyer: the club is for sale, and you watch while you bid for it or another</option>
                <option value="minority">Minority partner: you own 10% and get distributions, and can buy more</option>
                <option value="heir">Heir: you just inherited the club, with siblings as partners and estate tax to pay</option>
              </select>
            </label>
            <label className="field"><span className="label">The club's finances when you take over</span>
              <select value={profile.scenario} onChange={(e) => set({ scenario: e.target.value as Scenario })}>
                {Object.entries(SCENARIOS).map(([k, v]) => <option key={k} value={k}>{v.label}: {v.what}</option>)}
              </select>
            </label>
            {profile.scenario === "custom" && (
              <div className="stack tight">
                <label className="field"><span className="label">The club's cash</span>
                  <select value={custom.cash} onChange={(e) => setCustom({ cash: Number(e.target.value) })}>
                    {[0, 15, 50, 100, 250, 500].map((m) => <option key={m} value={m * 1_000_000}>${m}M</option>)}
                  </select>
                </label>
                <label className="field"><span className="label">Acquisition debt (floating, seven years)</span>
                  <select value={custom.debt} onChange={(e) => setCustom({ debt: Number(e.target.value) })}>
                    {[0, 150, 300, 450, 700, 1000].map((m) => <option key={m} value={m * 1_000_000}>${m}M</option>)}
                  </select>
                </label>
                <label className="field"><span className="label">Your own cash</span>
                  <select value={custom.liquid} onChange={(e) => setCustom({ liquid: Number(e.target.value) })}>
                    {[25, 100, 300, 800, 3000].map((m) => <option key={m} value={m * 1_000_000}>${m}M</option>)}
                  </select>
                </label>
                <label className="field"><span className="label">The front office you inherit</span>
                  <select value={custom.staff} onChange={(e) => setCustom({ staff: e.target.value as CustomStart["staff"] })}>
                    <option value="weak">Weak: below-average executives</option>
                    <option value="average">Ordinary</option>
                    <option value="strong">Strong: one of the best-run clubs</option>
                  </select>
                </label>
              </div>
            )}
          </div>
          <div className="panel stack">
            {step(4, "What you want")}
            <span className="muted">How much each matters to you, 0 to 5. Every season is scored on all six; these weights make your overall grade. You can change them later.</span>
            {GOAL_KEYS.map((g) => (
              <div key={g} className="fd-goal">
                <span title={GOALS[g].what}>{GOALS[g].label}</span>
                <div className="fd-scale" role="group" aria-label={GOALS[g].label}>
                  {[0, 1, 2, 3, 4, 5].map((v) => <button key={v} aria-pressed={profile.weights[g] === v} onClick={() => set({ weights: { ...profile.weights, [g]: v } })}>{v}</button>)}
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="split">
          <div className="panel fd-club">
            <span className="fd-club-band" style={{ background: `linear-gradient(90deg, ${TEAM_COLORS[team][0]}, ${TEAM_COLORS[team][1] ?? TEAM_COLORS[team][0]})` }} />
            <div className="fd-club-head"><TeamBadge team={team} size={56} noTip /><div><h2>{selected.city} {selected.name}</h2><small>{selected.conference} {selected.division}</small></div></div>
            <dl className="kv">
              <dt>Stadium</dt><dd>{selected.stadium}</dd>
              <dt>Stadium control</dt><dd>{STRUCTURE_LABEL[STADIUM_BY_TEAM[team].structure]}</dd>
              <dt>Camp opens</dt><dd>{longDate(preview.report)}</dd>
              <dt>Opener</dt><dd>{shortDate(preview.opener.date)} {preview.opener.home === team ? "vs" : "at"} {opp}</dd>
              <dt>Cap space</dt><dd>{capRules === "off" ? "No cap" : money(preview.cap.space)}</dd>
              <dt>Dead money</dt><dd>{money(preview.cap.dead)}</dd>
            </dl>
            <span className="muted">{STADIUM_BY_TEAM[team].note}</span>
          </div>
          <div className="panel stack">
            {step(5, "The rules")}
            <label className="field">
              <span className="label">Owner name</span>
              <input id="owner-name" type="text" value={owner} placeholder="Your name" maxLength={40} onChange={(e) => setOwner(e.target.value)} />
            </label>
            <label className="toggle">
              <input id="cap-rules" type="checkbox" checked={capRules === "real"} onChange={(e) => setCapRules(e.target.checked ? "real" : "off")} />
              <span><strong>Real salary cap rules</strong><br /><span className="muted">Turn off to play without a salary cap. More realism settings come after playtesting.</span></span>
            </label>
            <label className="toggle">
              <input id="finances" type="checkbox" checked={finances === "real"} onChange={(e) => setFinances(e.target.checked ? "real" : "relaxed")} />
              <span><strong>Real owner finances</strong><br /><span className="muted">The team can run short of cash, and you cover it from your own pocket. Turn off to have the team's cash topped up automatically.</span></span>
            </label>
            <label className="field"><span className="label">Difficulty</span>
              <select id="difficulty" value={level} onChange={(e) => { const l = e.target.value as Difficulty; setLevel(l); setScouting(DIFFICULTY[l].scouting ?? "real"); }}>
                {DIFFICULTY_KEYS.map((k) => <option key={k} value={k}>{DIFFICULTY[k].label}</option>)}
              </select>
              <span className="muted">{DIFFICULTY[level].what}</span>
            </label>
            <label className="field"><span className="label">Scouting precision</span>
              <select value={scouting} onChange={(e) => setScouting(e.target.value as typeof scouting)}>
                <option value="sharp">Sharper reads (easier)</option>
                <option value="real">Realistic</option>
                <option value="foggy">Foggier reads (harder)</option>
              </select>
            </label>
            <label className="toggle">
              <input id="ironman" type="checkbox" checked={ironman} onChange={(e) => setIronman(e.target.checked)} />
              <span><strong>Ironman</strong><br /><span className="muted">One continuing save: no loading an earlier save to undo a decision.</span></span>
            </label>
            <button className="fd-start" style={{ background: TEAM_COLORS[team][0], color: onColor(TEAM_COLORS[team][0]) }} onClick={() => {
              const s = withLeague(newGame(team, owner.trim() || "Owner", { capRules, finances, scouting, difficulty: level, economy: DIFFICULTY[level].economy, ...(ironman ? { ironman } : {}), ...(BASE_SEASON !== 2026 && altHistory ? { altHistory } : {}) }, undefined, profile), league?.pack);
              chooseDraftClass(s, draftSrc);
              onStart(s);
            }}>
              Take over the {selected.name}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
