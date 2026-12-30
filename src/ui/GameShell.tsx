import { setInfoLevel } from "./Help";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { capSummary } from "../engine/cap";
import { addDays, longDate } from "../engine/dates";
import { RULES, SCHEDULE, TEAM_BY_ID } from "../engine/league";
import { rosterCount } from "../engine/roster";
import { advanceHours, draftWaiting, isGameOver, isSeasonOver, isSummer, pendingEvents, playEvent, type SimKind } from "../engine/season";
import { runSim, warmSimWorker } from "../sim/runner";
import { clockLabel, nowMinute } from "../engine/clock";
import { SimOverlay } from "./SimOverlay";
import { SeasonRecap, Toasts, useFeedback } from "./Feedback";
import { SoundSwitch } from "./SoundSwitch";
import { draftDayOf, onTheClock } from "../engine/draft";
import { DraftScreen } from "./screens/DraftScreen";
import { standings } from "../engine/standings";
import type { GameState } from "../engine/types";
import { BoxScore } from "./BoxScore";
import { money } from "./format";
import { PlayerPanel } from "./PlayerPanel";
import { NegotiationPanel } from "./NegotiationPanel";
import { CalendarScreen } from "./screens/CalendarScreen";
import { CampScreen } from "./screens/CampScreen";
import { CollegeScreen } from "./screens/CollegeScreen";
import { ScoutingScreen } from "./screens/ScoutingScreen";
import { ProspectPanel } from "./ProspectPanel";
import { SchoolPanel } from "./SchoolPanel";
import { CapScreen } from "./screens/CapScreen";
import { BusinessScreen } from "./screens/BusinessScreen";
import { ContractsScreen } from "./screens/ContractsScreen";
import { InboxScreen } from "./screens/InboxScreen";
import { MediaScreen } from "./screens/MediaScreen";
import { openQuestions } from "../engine/press";
import { LeagueScreen } from "./screens/LeagueScreen";
import { HistoryScreen } from "./screens/HistoryScreen";
import { OwnersScreen } from "./screens/OwnersScreen";
import { StadiumLabScreen } from "./screens/StadiumLabScreen";
import { OwnerScreen } from "./screens/OwnerScreen";
import { OwnershipScreen } from "./screens/OwnershipScreen";
import { FrontOfficeScreen } from "./screens/FrontOfficeScreen";
import { AnalyticsScreen } from "./screens/AnalyticsScreen";
import { ClubhouseScreen } from "./screens/ClubhouseScreen";
import { GameWeekScreen } from "./screens/GameWeekScreen";
import { SettingsScreen } from "./screens/SettingsScreen";
import { GuideScreen } from "./screens/GuideScreen";
import { AchievementsScreen } from "./screens/AchievementsScreen";
import { AboutScreen } from "./screens/AboutScreen";
import { SearchBox } from "./Search";
import { CountUp } from "./kit";
import { applyPrefs, readPrefs, writePrefs } from "./prefs";
import { RosterScreen } from "./screens/RosterScreen";
import { FreeAgentsScreen } from "./screens/FreeAgentsScreen";
import { SaveScreen } from "./screens/SaveScreen";
import { ScheduleScreen } from "./screens/ScheduleScreen";
import { StaffScreen } from "./screens/StaffScreen";
import { StandingsScreen } from "./screens/StandingsScreen";
import { StatsScreen } from "./screens/StatsScreen";
import { TodayScreen } from "./screens/TodayScreen";
import { TradesScreen, type TradeStart } from "./screens/TradesScreen";
import { FootballScreen } from "./screens/FootballScreen";
import { AgreementsScreen } from "./screens/AgreementsScreen";
import { LegalScreen } from "./screens/LegalScreen";
import { ReportsScreen } from "./screens/ReportsScreen";
import { UiContext, wantTab } from "./ui";
import { TipLayer } from "./TipLayer";
import { FailurePanel, PageBoundary, SaveIndicator, type ActionFailure } from "./SaveGuard";
import { restore } from "../engine/archive";
import { migrate } from "../save/codec";
import { holdAutosave } from "../save/local";
import { decisionQueue } from "../engine/queue";
import { tip } from "./tip";
import { inControl, tenure } from "../engine/takeover";
import { GameOver } from "./screens/OwnershipSuccession";
import { ROOM, SCREENS, activeNav, activeScreens, groupOf, pageLabel, roomOf, setSpectating, type Screen } from "./nav";
import { alertsSince, isSpectator, stopLevel, watchStep, gamesOnToday } from "../engine/spectator";
import { DAY } from "../engine/clock";
import { advanceTo } from "../engine/season";
import { SpectatorRecap, WatchBar, type Speed } from "./Spectate";
import { SpectatorLive } from "./screens/SpectatorLive";
import { SpectatorGames } from "./screens/SpectatorGames";
import { SpectatorStories } from "./screens/SpectatorStories";
import { SpectatorClubs } from "./screens/SpectatorClubs";
import { SpectatorReal, SpectatorRecaps } from "./screens/SpectatorRecaps";
import { Masthead, RoomIcon } from "./Masthead";
import { TutorialCoach } from "./TutorialCoach";
import { DRAFT_YEAR } from "../engine/draft";

export type { Screen } from "./nav";

/** Pages a buyer or minority partner can still act on: their own money, deals and the game itself. */
const FREE_PAGES: Screen[] = ["Today", "Calendar", "Inbox", "Owner", "Ownership", "Guide", "Settings", "Save", "History", "League", "Standings", "Schedule", "Stats"];

/** A spectator's own pages, and the shared ones with nothing on them to act on. The rest are read-only. */
const WATCH_PAGES: Screen[] = ["Live", "Games", "Storylines", "Clubs", "Recaps", "Real vs. ours", "Settings", "Save", "Guide", "About", "History", "Standings", "Stats"];

/** Stop action buttons and form changes on a read-only page; tabs and links still work. */
function blockAction(e: { target: EventTarget; stopPropagation: () => void; preventDefault: () => void }): void {
  const el = e.target as HTMLElement;
  if (el.closest(".tabs, .section-pages, [data-view]")) return;
  if (el.closest("button.btn, input, select, textarea")) { e.stopPropagation(); e.preventDefault(); }
}

export function phaseLabel(state: GameState): string {
  const d = state.date;
  const k = RULES.keyDates;
  if (draftDayOf(d)) return `NFL Draft · Day ${draftDayOf(d)}`;
  if (d >= k.newLeagueYear) return `Free agency · ${d.slice(0, 4)} league year`;
  if (d >= k.negotiatingWindowOpens) return "Negotiating window";
  if (d >= k.franchiseTagWindowOpens && d <= k.franchiseTagDeadline) return "Offseason · tag window";
  if (isSeasonOver(state)) return "Offseason";
  if (isSummer(state)) return d < addDays(k.minicampStart, 3) ? `Offseason program · ${RULES.season}` : "Summer break";
  if (d > k.regularSeasonEnd) return "Playoffs";
  if (d >= k.regularSeasonStart) {
    const next = SCHEDULE.find((g) => g.type === "REG" && g.date >= d);
    return next ? `Regular season · Week ${next.week}` : "Regular season";
  }
  if (d > k.rosterCutdown) return "Final week before the opener";
  const pre = SCHEDULE.find((g) => g.type === "PRE" && g.date >= d);
  if (d >= k.hallOfFameGame && pre) return `Preseason · Week ${pre.week}`;
  return "Training camp";
}

interface Props {
  game: GameState;
  tick: number;
  changed: () => void;
  onLoad: (s: GameState) => void;
  onQuit: () => void;
}

export function GameShell({ game, tick, changed, onLoad, onQuit }: Props) {
  setInfoLevel(game.settings.info);
  const watching = isSpectator(game);
  setSpectating(watching);
  const [screen, setScreen] = useState<Screen>(watching ? "Live" : "Today");
  const [menuOpen, setMenuOpen] = useState(false);
  const [closed, setClosed] = useState<string[]>(() => readPrefs().navClosed);
  const [pinned, setPinned] = useState<Screen[]>(() => readPrefs().pinned.filter((p): p is Screen => (SCREENS as readonly string[]).includes(p) || p === "Live"));
  const togglePin = (s: Screen) => {
    const next = pinned.includes(s) ? pinned.filter((p) => p !== s) : [...pinned, s];
    setPinned(next);
    writePrefs({ ...readPrefs(), pinned: next });
  };
  const toggleGroup = (id: string) => {
    const next = closed.includes(id) ? closed.filter((c) => c !== id) : [...closed, id];
    setClosed(next);
    writePrefs({ ...readPrefs(), navClosed: next });
  };
  // Changing pages closes the phone menu and starts the new page at the top.
  const [visit, setVisit] = useState(0);
  const go = useCallback((s: Screen, tab?: string) => {
    wantTab(s, tab);
    setVisit((v) => v + 1);
    setScreen(s);
    setMenuOpen(false);
    window.scrollTo?.(0, 0);
  }, []);
  // Text size and contrast are this browser's preferences.
  useEffect(() => applyPrefs(), []);
  const [busy, setBusy] = useState(false);
  const [box, setBox] = useState<string | null>(null);
  const [follow, setFollow] = useState(false);
  const [player, setPlayer] = useState<string | null>(null);
  const openBox = useCallback((id: string, live = false) => { setPlayer(null); setFollow(live); setBox(id); }, []);
  const [talks, setTalks] = useState<string | null>(null);
  const openPlayer = useCallback((id: string) => { setTalks(null); setPlayer(id); }, []);
  const openTalks = useCallback((id: string) => { setPlayer(null); setTalks(id); }, []);
  const [tradeStart, setTradeStart] = useState<TradeStart | null>(null);
  const openTrade = useCallback((id: string) => { setPlayer(null); setTradeStart({ player: id }); go("Trades"); }, []);
  const [prospect, setProspect] = useState<string | null>(null);
  const [school, setSchool] = useState<string | null>(null);
  const openProspect = useCallback((id: string) => { setSchool(null); setProspect(id); }, []);
  const openSchool = useCallback((id: string) => { setProspect(null); setSchool(id); }, []);
  const ui = useMemo(() => ({ openBox, openPlayer, openTalks, openTrade, openProspect, openSchool }), [openBox, openPlayer, openTalks, openTrade, openProspect, openSchool]);
  const team = TEAM_BY_ID[game.userTeam];
  // After the Super Bowl the cap that matters is next year's.
  const capYear = isSeasonOver(game) ? RULES.season + 1 : undefined;
  const cap = capSummary(game, game.userTeam, capYear);
  const summer = isSummer(game);
  // In the summer the record that means anything is last season's.
  const last = summer ? game.history?.seasons.at(-1) : undefined;
  const now = standings(game)[game.userTeam];
  const rec = last ? { w: last.records[game.userTeam][0], l: last.records[game.userTeam][1], t: last.records[game.userTeam][2] } : now;
  const counts = rosterCount(game, game.userTeam);
  // The inbox badge counts only the past week's unread mail, and stays quiet unless something is flagged
  // as needing the owner: routine reports pile up and shouldn't read as alarms.
  const weekAgo = addDays(game.date, -7);
  const unread = game.inbox.filter((i) => !i.read && i.date >= weekAgo).length;
  const urgentMail = game.inbox.filter((i) => !i.read && (i.priority ?? 1) >= 2).length;
  const pressAsks = openQuestions(game).length;
  const tradeOffers = game.trades?.offers.filter((o) => o.status === "open").length ?? 0;
  const bookings = game.business?.events.filter((e) => e.status === "offered").length ?? 0;
  const memos = game.office?.memos.filter((m) => m.status === "open").length ?? 0;
  const over = isGameOver(game);
  const offseason = isSeasonOver(game) || summer;
  const left = pendingEvents(game).length;
  const waiting = draftWaiting(game);
  // Counts beside page names: things that are waiting on the owner.
  const badges: Partial<Record<Screen, number | string>> = {};
  const queued = watching ? 0 : decisionQueue(game).length;
  if (queued) badges.Today = queued;
  if (urgentMail || unread) badges.Inbox = urgentMail || unread;
  const quiet: Partial<Record<Screen, boolean>> = { Inbox: !urgentMail };
  if (pressAsks) badges.Media = pressAsks;
  if (tradeOffers) badges.Trades = tradeOffers;
  if (bookings) badges.Business = bookings;
  if (memos) badges["Front office"] = memos;
  if (onTheClock(game)) badges.Draft = "On the clock";
  const attention = urgentMail + pressAsks + tradeOffers + bookings + memos + (badges.Draft ? 1 : 0);
  const group = groupOf(screen);
  // A buyer or minority partner can look at every page but act only on their own.
  const locked = watching ? !WATCH_PAGES.includes(screen) : !inControl(game) && !FREE_PAGES.includes(screen);
  // A save from the other mode opened: start on that mode's front page.
  useEffect(() => { if (!activeScreens().includes(screen)) go(watching ? "Live" : "Today"); }, [watching]); // eslint-disable-line react-hooks/exhaustive-deps

  const [failure, setFailure] = useState<ActionFailure | null>(null);
  const running = useRef(false);

  /**
   * Run a simulation step. Whatever happens the controls come back. The step
   * either finishes or is undone: if it throws, a copy of the game taken
   * before it is put back and run through the save loader. Only when no copy could be taken is autosave held, so the
   * last good save is kept, and the owner picks what happens next.
   */
  function step(fn: (s: GameState) => void) {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    // Let the button state paint before the simulation runs.
    window.setTimeout(() => {
      let before: GameState | null = null;
      try {
        before = structuredClone(game);
      } catch {
        before = null;
      }
      try {
        fn(game);
      } catch (e) {
        console.error(e);
        const date = longDate((before ?? game).date);
        let undone = false;
        if (before) {
          try {
            // Back into the same object, then through the save loader so every season binding is redone.
            restore(game, before);
            migrate(game);
            undone = true;
          } catch (e2) {
            console.error(e2);
          }
        }
        if (!undone) holdAutosave("A simulation step failed; the last good save is kept until you choose what to do.");
        setFailure({ message: e instanceof Error ? e.message : String(e), date, undone });
      } finally {
        running.current = false;
        changed();
        setBusy(false);
      }
    }, 0);
  }

  // A multi-day sim runs off the click: in the worker when it's up, else a day at a time on the page.
  // The page is covered while it runs, so nothing changes the game the sim is playing.
  const [sim, setSim] = useState<{ kind: SimKind; date: string; days: number; stop: () => void; stopping: boolean } | null>(null);
  useEffect(() => { const t = window.setTimeout(warmSimWorker, 1500); return () => window.clearTimeout(t); }, []);
  function longStep(kind: SimKind, after?: (s: GameState, cancelled: boolean) => void) {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    const run = runSim(game, kind, (p) => setSim((x) => (x ? { ...x, date: p.date, days: p.days } : x)));
    setSim({ kind, date: game.date, days: 0, stop: () => { run.cancel(); setSim((x) => (x ? { ...x, stopping: true } : x)); }, stopping: false });
    run.done.then((r) => {
      after?.(r.state, r.cancelled);
      if (r.state !== game) onLoad(r.state);
    }).catch((e) => {
      console.error(e);
      holdAutosave("A simulation step failed; the last good save is kept until you choose what to do.");
      setFailure({ message: e instanceof Error ? e.message : String(e), date: longDate(game.date) });
    }).finally(() => {
      running.current = false;
      setSim(null);
      changed();
      setBusy(false);
    });
  }

  const feedback = useFeedback(game);

  // Spectator auto-play: a beat at a time until paused, or until an alert at the spectator's stop level.
  const [speed, setSpeed] = useState<Speed>("live");
  const [playing, setPlaying] = useState(false);
  useEffect(() => { if (!watching) setPlaying(false); }, [watching]);
  useEffect(() => {
    if (!watching || !playing || busy || sim || over) return;
    // Quiet days go by quickly even at the live speeds.
    const delay = speed === "weeks" ? 60 : speed === "days" ? 450 : !gamesOnToday(game) ? 250 : speed === "live" ? 900 : 550;
    const t = window.setTimeout(() => {
      const since = game.spectator?.alerts[0]?.id;
      const level = stopLevel(game);
      if (speed === "weeks") {
        longStep(`to:${addDays(game.date, 7)}`, (s, cancelled) => { if (cancelled || alertsSince(s, since, level).length) setPlaying(false); });
        return;
      }
      step((s) => {
        if (speed === "days") advanceTo(s, DAY);
        else watchStep(s, speed === "live" ? 6 : 20);
        if (alertsSince(s, since, level).length) setPlaying(false);
      });
    }, delay);
    return () => window.clearTimeout(t);
  }, [watching, playing, speed, busy, sim, over, tick]); // eslint-disable-line react-hooks/exhaustive-deps
  // Opening a game to watch pauses the league, so the game's own clock is the one moving.
  useEffect(() => { if (box || feedback.recap) setPlaying(false); }, [box, feedback.recap]);
  const runTo = (date: string) => longStep(`to:${date}`);

  return (
    <UiContext.Provider value={ui}>
    <Toasts toasts={feedback.toasts} dismiss={feedback.dismiss} go={go} />
    {feedback.recap && !sim && (watching ? <SpectatorRecap game={game} onClose={feedback.closeRecap} go={go} /> : <SeasonRecap game={game} onClose={feedback.closeRecap} go={go} />)}
    {sim && <SimOverlay kind={sim.kind} date={sim.date} days={sim.days} stopping={sim.stopping} onStop={sim.stop} />}
    <div className="shell">
      <aside className={`side${menuOpen ? " open" : ""}`}>
        <div className="side-team">
          {watching ? (
            <div>
              <div className="team-city">Spectator mode</div>
              <div className="team-name">{game.spectator?.follow ? `Following the ${team.name}` : "The whole league"}</div>
            </div>
          ) : (
            <div>
              <div className="team-city" {...tip("team", game.userTeam)}>{team.city}</div>
              <div className="team-name">{team.name}</div>
            </div>
          )}
          <button className="menu-toggle" aria-expanded={menuOpen} aria-controls="main-nav" onClick={() => setMenuOpen((o) => !o)}>
            {menuOpen ? "Close" : "Menu"}{!menuOpen && attention > 0 && <span className="badge">{attention}</span>}
          </button>
        </div>
        <div className="side-body" id="main-nav">
          <SearchBox game={game} go={go} />
          <nav aria-label="Front office">
            {pinned.length > 0 && (
              <div className="nav-group nav-pinned" data-room="desk">
                <div className="nav-head"><span className="nav-head-label">Pinned</span></div>
                {pinned.map((s) => (
                  <button key={s} className="nav-item" aria-current={screen === s ? "page" : undefined} onClick={() => go(s)}>
                    <span>{pageLabel(s)}</span>
                    {badges[s] !== undefined && <span className={`badge${quiet[s] ? " quiet" : ""}`}>{badges[s]}</span>}
                  </button>
                ))}
              </div>
            )}
            {activeNav().map((g) => {
              const shut = closed.includes(g.id) && !(g.pages as readonly Screen[]).includes(screen);
              const waiting = (g.pages as readonly Screen[]).reduce((n, p) => n + (quiet[p] ? 0 : typeof badges[p] === "number" ? (badges[p] as number) : badges[p] ? 1 : 0), 0);
              return (
                <div key={g.id} className="nav-group" data-room={ROOM[g.id]}>
                  <button className="nav-head" aria-expanded={!shut} onClick={() => toggleGroup(g.id)}>
                    <span className="nav-head-label"><RoomIcon group={g.id} />{g.label}</span>
                    {shut && waiting > 0 ? <span className="badge">{waiting}</span> : <span className="chev" aria-hidden="true" />}
                  </button>
                  {!shut && (g.pages as readonly Screen[]).map((s) => (
                    <button key={s} className="nav-item" aria-current={screen === s ? "page" : undefined} onClick={() => go(s)}>
                      <span>{pageLabel(s)}</span>
                      {badges[s] !== undefined && <span className={`badge${quiet[s] ? " quiet" : ""}`}>{badges[s]}</span>}
                    </button>
                  ))}
                </div>
              );
            })}
          </nav>
          <div className="owner">{watching ? `Watching since ${game.spectator?.from ?? ""}: every club runs itself` : `Owner: ${game.ownerName}`}</div>
        </div>
      </aside>
      <div className="main" data-room={roomOf(screen)}>
        {game.sandbox && <div className="sandbox-banner" role="note">Sandbox game: unlimited money and no cap; results here are kept apart from realism games.</div>}
        <header className="scoreboard">
          <div className="clock">
            <span className="day">{longDate(game.date).replace(/, \d{4}$/, "")} · {clockLabel(nowMinute(game))}</span>
            <span className="phase">{phaseLabel(game)}</span>
          </div>
          {watching ? (
            <WatchBar game={game} speed={speed} setSpeed={setSpeed} playing={playing} setPlaying={setPlaying} busy={busy} run={runTo} changed={changed} />
          ) : (<>
          <div className="figures">
            <div className="figure" {...tip("team", game.userTeam)}><span className="label">{last ? `${last.season} record` : isSeasonOver(game) ? `${RULES.season} record` : "Record"}</span><strong>{rec.w}-{rec.l}{rec.t ? `-${rec.t}` : ""}</strong></div>
            <div className="figure"><span className="label">Roster</span><strong>{counts.roster}{counts.ps ? ` + ${counts.ps} PS` : ""}{counts.ir ? ` · ${counts.ir} IR` : ""}</strong></div>
            <div className="figure" {...(game.settings.capRules === "off" ? {} : tip("cap", game.userTeam, capYear))}>
              <span className="label">{capYear ? `${capYear} cap space` : "Cap space"}</span>
              <strong className={cap.space < 0 && game.settings.capRules === "real" ? "bad" : undefined}>
                {game.settings.capRules === "off" ? "No cap" : <CountUp text={money(cap.space)} />}
              </strong>
            </div>
          </div>
          </>)}
          <SaveIndicator game={game} />
          <SoundSwitch />
          {watching ? (
            <div className="btn-row">
              <span className="label sim-label">Step</span>
              <button className="btn" disabled={busy || over || playing} onClick={() => step((s) => advanceHours(s, 1))} title="Moves the clock an hour: games kick off and play out in order.">1 hour</button>
              <button className="btn" disabled={busy || over || playing} onClick={() => step((s) => advanceHours(s, 24))} title="To this time tomorrow.">1 day</button>
            </div>
          ) : (
          <div className="btn-row">
            <span className="label sim-label">Sim</span>
            {([1, 4, 8] as const).map((h) => (
              <button key={h} className="btn" disabled={busy || over} onClick={() => step((s) => advanceHours(s, h))}
                title={`Moves the clock ${h} hour${h === 1 ? "" : "s"}: games kick off and play out in order${h >= 4 ? ", and at midnight the day's business runs" : ""}.`}>
                {h} hour{h === 1 ? "" : "s"}
              </button>
            ))}
            <button className="btn primary" disabled={busy || over} onClick={() => step((s) => advanceHours(s, 24))}
              title={left ? `Your staff handles whatever is left today (${left}) at midnight; the clock stops at this time tomorrow.` : "To this time tomorrow."}>
              1 day
            </button>
            <button className="btn" disabled={busy || over || waiting} onClick={() => longStep("week")} title="Seven days, to this time next week, stopping for the draft or (if you turned pauses on in Settings) anything urgent.">1 week</button>
            {offseason
              ? <button className="btn" disabled={busy || over || waiting} onClick={() => longStep("nextEvent")}
                title={waiting ? "The draft is on: run it from the draft room, or sim past midnight to let the GM finish today's rounds." : "No games until camp: moves to the next key date on the calendar."}>Next game</button>
              : <button className="btn" disabled={busy || over} onClick={() => longStep("nextGame")} title="To our next kickoff, so you can watch it live.">Next game</button>}
          </div>
          )}
        </header>
        <main className="content">
          <Masthead key={screen} screen={screen} club={watching && !game.spectator?.follow ? undefined : team} pinned={pinned.includes(screen)} onPin={() => togglePin(screen)} title={screen === "Draft" ? `The ${DRAFT_YEAR} NFL Draft` : screen === "Schedule" ? `${team.name} ${RULES.season} schedule` : undefined} />
          {game.tutorial && <TutorialCoach game={game} act={step} go={go} onLeave={onQuit} />}
          {group.pages.length > 1 && (
            <div className="section-pages" role="group" aria-label={group.label}>
              {(group.pages as readonly Screen[]).map((s) => (
                <button key={s} aria-pressed={screen === s} onClick={() => go(s)}>
                  {pageLabel(s)}{badges[s] !== undefined && <span className={`badge${quiet[s] ? " quiet" : ""}`}>{badges[s]}</span>}
                </button>
              ))}
            </div>
          )}
          {failure && <FailurePanel failure={failure} game={game} onLoad={onLoad} onClose={() => { setFailure(null); changed(); }} />}
          {over && screen === "Today" && <GameOver game={game} />}
          {locked && watching && <p className="notice">You're watching: every club's people make the calls, so this page is read-only.</p>}
          {locked && !watching && <p className="notice">You don't control this club: {tenure(game).role === "buyer" ? `you're a buyer watching it while ${tenure(game).controller} sells` : `${tenure(game).controller} runs it and you hold ${Math.round((tenure(game).stake ?? 0) * 100)}%`}. Its staff make the calls; this page is read-only. Deals are on the Ownership page.</p>}
          <PageBoundary key={`${screen}:${visit}`} onHome={() => go("Today")}>
          <div className={locked ? "page-body readonly" : "page-body"} onClickCapture={locked ? blockAction : undefined} onChangeCapture={locked ? blockAction : undefined}>
          {screen === "Today" && <TodayScreen game={game} go={go} changed={changed} busy={busy} play={(id, gameId) => step((s) => {
            playEvent(s, id);
            // Your own game can come in a play at a time.
            if (gameId && s.pbp?.[gameId] && readPrefs().followGames) openBox(gameId, true);
          })} />}
          {screen === "Calendar" && <CalendarScreen game={game} />}
          {screen === "Live" && <SpectatorLive game={game} go={go} run={runTo} />}
          {screen === "Games" && <SpectatorGames game={game} />}
          {screen === "Storylines" && <SpectatorStories game={game} />}
          {screen === "Clubs" && <SpectatorClubs game={game} />}
          {screen === "Recaps" && <SpectatorRecaps game={game} />}
          {screen === "Real vs. ours" && <SpectatorReal game={game} />}
          {screen === "College" && <CollegeScreen game={game} />}
          {screen === "Scouting" && <ScoutingScreen game={game} changed={changed} />}
          {screen === "Draft" && <DraftScreen game={game} changed={changed} />}
          {screen === "Stats" && <StatsScreen game={game} />}
          {screen === "Contracts" && <ContractsScreen game={game} changed={changed} />}
          {screen === "Staff" && <StaffScreen game={game} changed={changed} />}
          {screen === "Inbox" && <InboxScreen game={game} changed={changed} />}
          {screen === "Media" && <MediaScreen game={game} changed={changed} />}
          {screen === "Schedule" && <ScheduleScreen game={game} />}
          {screen === "Standings" && <StandingsScreen game={game} />}
          {screen === "Roster" && <RosterScreen game={game} changed={changed} />}
          {screen === "Camp" && <CampScreen game={game} changed={changed} />}
          {screen === "Free agents" && <FreeAgentsScreen game={game} changed={changed} />}
          {screen === "Trades" && <TradesScreen key={tradeStart?.player ?? "trades"} game={game} changed={changed} start={tradeStart} />}
          {screen === "Cap" && <CapScreen game={game} changed={changed} />}
          {screen === "Business" && <BusinessScreen game={game} changed={changed} />}
          {screen === "Stadium Lab" && <StadiumLabScreen game={game} changed={changed} />}
          {screen === "League" && <LeagueScreen game={game} />}
          {screen === "History" && <HistoryScreen game={game} />}
          {screen === "Owners" && <OwnersScreen game={game} changed={changed} />}
          {screen === "Owner" && <OwnerScreen game={game} changed={changed} />}
          {screen === "Ownership" && <OwnershipScreen game={game} changed={changed} />}
          {screen === "Front office" && <FrontOfficeScreen game={game} changed={changed} />}
          {screen === "Football" && <FootballScreen game={game} />}
          {screen === "Agreements" && <AgreementsScreen game={game} />}
          {screen === "Legal" && <LegalScreen game={game} changed={changed} />}
          {screen === "Reports" && <ReportsScreen game={game} changed={changed} />}
          {screen === "Analytics" && <AnalyticsScreen game={game} changed={changed} />}
          {screen === "Clubhouse" && <ClubhouseScreen game={game} changed={changed} />}
          {screen === "Game week" && <GameWeekScreen game={game} changed={changed} />}
          {screen === "Settings" && <SettingsScreen game={game} changed={changed} />}
          {screen === "Guide" && <GuideScreen />}
          {screen === "Achievements" && <AchievementsScreen game={game} />}
          {screen === "About" && <AboutScreen />}
          {screen === "Save" && <SaveScreen game={game} onLoad={onLoad} onQuit={onQuit} />}
          </div>
          </PageBoundary>
        </main>
      </div>
      {box && <BoxScore key={`${box}-${follow}`} game={game} id={box} follow={follow} changed={changed} onClock={(h) => step((s) => advanceHours(s, h))} onClose={() => setBox(null)} />}
      {player && <PlayerPanel game={game} id={player} onClose={() => setPlayer(null)} changed={changed} />}
      {prospect && <ProspectPanel game={game} id={prospect} onClose={() => setProspect(null)} changed={changed} />}
      {school && <SchoolPanel game={game} id={school} onClose={() => setSchool(null)} />}
      {talks && <NegotiationPanel game={game} id={talks} onClose={() => setTalks(null)} changed={changed} />}
      <TipLayer game={game} />
    </div>
    </UiContext.Provider>
  );
}
