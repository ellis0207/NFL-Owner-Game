// The game clock: starting a new game and moving the league forward one day.
import { applyPackMoney } from "./packcap";
import { fillHistoricCamps } from "./campfill";
import { causesDaily } from "./causes";
import { archiveDaily } from "./archive";
import { constructionDaily } from "./construction";
import { politicsDaily } from "./politics";
import { relocationDaily } from "./relocation";
import { expansionDaily } from "./expansion";
import { clearPathway, globalDaily } from "./global";
import { laborDaily, lockedOut } from "./labor";
import { leagueMoneyDaily } from "./leaguemoney";
import { complianceDaily } from "./compliance";
import { crisisDaily } from "./crisis";
import { legalDaily } from "./legal";
import { economyDaily } from "./economy";
import { shocksDaily } from "./shocks";
import { leagueOfficeDaily } from "./leagueoffice";
import { contractExtrasDaily } from "./contractextras";
import { coachRoomDaily, ownerKeeps } from "./coachroom";
import { scoutOpsDaily } from "./scoutops";
import { hindsightDaily } from "./hindsight";
import { careDaily } from "./playercare";
import { analystsDaily } from "./analysts";
import { approvePlan, books, booksDaily } from "./books";
import { debt, debtDaily } from "./debt";
import { ensureOffice } from "./delegation";
import { ensureCulture } from "./culture";
import { ensureExecs } from "./executives";
import { officeDaily } from "./memos";
import { ownerCallsDaily } from "./ownercalls";
import { crossroadsDaily } from "./crossroads";
import { boardroomDaily } from "./boardroom";
import { achievementsDaily } from "./achievements";
import { problemsDaily } from "./problems";
import { leagueYear } from "./contracts";
import { DEFAULT_SETUP, setupOwner, type OwnerSetup } from "./ownership";
import { bindLeases, ensureLeases, leasesDaily } from "./leases";
import { ensurePositionCoaches, positionCoachesDaily } from "./positionCoaches";
import { capSummary } from "./cap";
import { addDays, daysBetween, kickoff, shortDate, weekday } from "./dates";
import { BASE_SEASON, GAME_BY_ID, GAMES_BY_DATE, onSeasonChange, PLAYER_BY_ID, PLAYERS, RULES, SCHEDULE, TEAMS, TEAM_BY_ID, teamLabel } from "./league";
import { superBowlName } from "./calendar";
import { applySeason, recordCredits, scheduleReleaseDate, scheduleReleased, startNewSeason } from "./seasons";
import { weeklyDevelopment } from "./development";
import { healInjuries, injure, injuryRisk } from "./injuries";
import { applyCutdown, fillEmergencies, fillPracticeSquad, formPracticeSquads, manageInjuredReserve, practiceSquad, proposeFinal53, protectPracticeSquads, rosterCount, trimPlan, type RosterMove } from "./roster";
import { processWaivers } from "./waivers";
import { applyTerminationPay } from "./roster";
import { rngFor } from "./rng";
import { gameOpsDaily } from "./gameops";
import { DAY, DEADLINE, DEADLINE_MARK, minuteOf, nowMinute } from "./clock";
import { finishGame, gameTypeLabel, kickoffGame, outLabel, playGame } from "./gametime";
import { analyticsDaily, ensureAnalytics } from "./strategy";
import { ensureClubhouse, lockerDaily } from "./clubhouse";
import { lockerRoomDaily } from "./lockerroom";
import { knownReturn, medicalDaily } from "./medical";
import { gameWeekDaily } from "./gameweek";
import { honorsDaily } from "./honors";
import { hallOfFameDaily } from "./halloffame";
import { recordsDaily } from "./records";
import { bonusesDaily } from "./bonuses";
import { ensureScouts } from "./scouts";
import { trainingDaily } from "./training";
import { stat } from "./stats";
import { DEFENSE_LABEL, OFFENSE_LABEL } from "./schemes";
import { playCaller, teamSchemes, teamStaff } from "./staff";

import { fillConference, fillDivisional, fillSuperBowl, fillWildCard, matchup, standings } from "./standings";
import { commerceDaily } from "./commerce";
import { fansDaily } from "./fans";
import { bindBrand, merchDaily } from "./merch";
import { teamMediaDaily } from "./teammedia";
import { facilitiesDaily } from "./facilities";
import { communityDaily } from "./community";
import { departmentsDaily } from "./departments";
import { sponsorsDaily } from "./sponsors";
import { projectsDaily } from "./projects";
import { stadiumLabDaily } from "./stadiumlab";
import { groundsDaily } from "./grounds";
import { reviewDaily } from "./review";
import type { GameState, ScheduledGame, Settings } from "./types";
import { payWeek } from "./finance";
import { business, businessDaily } from "./business";
import { carouselDaily } from "./carousel";
import { formerPlayersDaily } from "./formerplayers";
import { capMovesDaily } from "./capmoves";
import { campDaily } from "./camp";
import { ownersDaily } from "./owners";
import { disciplineDaily } from "./discipline";
import { springDaily, springItem, springPracticeOutcome } from "./spring";
import { proDayDaily } from "./prodays";
import { visitsDaily } from "./visits";
import { ensureStaff } from "./coaches";
import { contractsDaily, startHoldouts } from "./negotiation";
import { incentivesDaily } from "./incentives";
import { hostingDaily } from "./hosting";
import { faDaily, stillPlaying } from "./freeagency";
import { isOffseason, offseasonDaily, CAP_SET_DATE } from "./offseason";
import { digest, money, news, send, takeDigest } from "./inbox";
import { tradesDaily } from "./trades";
import { mediaDaily } from "./media";
import { pressDaily } from "./press";
import { collegeDaily, newCollege } from "./college";
import { cfbDaily, ensureCfb } from "./cfbworld";
import { scoutingDaily } from "./scouting";
import { treasuryDaily } from "./treasury";
import { investorsDaily } from "./investors";
import { wealthDaily } from "./wealth";
import { franchiseDaily } from "./franchisemarket";
import { eraStartControl, erasDaily } from "./eraevents";
import { PACK } from "./pack";
import { startAsBuyer, startAsMinority, takeoverDaily } from "./takeover";
import { alertsSince, spectatorDaily, startAsSpectator, stopLevel } from "./spectator";
import { ensureSuccession, isOver, startAsHeir, successionDaily } from "./succession";
import { rivalsDaily } from "./rivals";
import { peopleDaily } from "./people";
import { standingDaily } from "./standing";
import { advanceToEndOfDay, clearDraftees, dayDone, dayLabel, draftDaily, draftDayOf, DRAFT_DAYS, DRAFT_OVER, FIRST_MOCK } from "./draft";

const KEY = RULES.keyDates;

export { gameTypeLabel, outLabel } from "./gametime";
export let SEASON_OVER_DATE = "";


/** A team's first regular-season game (for a new club before its first schedule, the league's opener). */
export function openingGame(team: string): ScheduledGame {
  return SCHEDULE.find((g) => g.type === "REG" && (g.away === team || g.home === team)) ?? SCHEDULE.find((g) => g.type === "REG")!;
}

/** Veterans report 47 days before a team's opener (48 before a Monday opener). */
export function veteranReportDate(team: string): string {
  const opener = openingGame(team);
  const days = opener.weekday === "Monday" ? RULES.veteranReportDaysBeforeMondayOpener : RULES.veteranReportDaysBeforeOpener;
  return addDays(opener.date, -days);
}

export function newGame(userTeam: string, ownerName: string, settings: Settings, seed = Date.now() % 2 ** 31, profile: OwnerSetup = DEFAULT_SETUP): GameState {
  clearDraftees();
  clearPathway();
  applySeason({ season: BASE_SEASON } as GameState);
  const players: GameState["players"] = {};
  for (const p of PLAYERS) {
    players[p.id] = p.team ? { team: p.team, status: "camp" } : { team: null, status: "fa", ...(p.lastTeam ? { lastTeam: p.lastTeam } : {}) };
  }
  const date = veteranReportDate(userTeam);
  const state: GameState = {
    version: 3,
    id: `${userTeam}-${seed.toString(36)}`,
    createdAt: new Date().toISOString(),
    ownerName,
    userTeam,
    settings,
    date,
    seed,
    players,
    deadMoney: {},
    results: {},
    box: {},
    contracts: {},
    negotiations: {},
    trust: {},
    signings: [],
    finance: {},
    pressure: { fans: 50, media: 50 },
    playoffTeams: {},
    inbox: [],
    news: [],
    draft: { made: [], mocks: [], daysDone: [], nextMock: FIRST_MOCK },
    season: BASE_SEASON,
    draftModelFrom: BASE_SEASON + 1,
    draftTierFrom: BASE_SEASON + 1,
    // The first draft plays its own year's real class unless the owner picks another (classpick.ts).
    draftClasses: { from: BASE_SEASON + 1, picks: {} },
    league: { caps: {} },
    history: { seasons: [], drafts: [], stats: {}, snaps: {}, retired: {} },
    // A historical start (eras.ts): the season it began, and whether history is left to the save.
    ...(PACK ? { era: { start: BASE_SEASON, alt: !!settings.altHistory } } : {}),
  };
  applySeason(state);
  applyPackMoney(state);
  eraStartControl(state);
  ensureStaff(state);
  ensureLeases(state);
  bindLeases(state);
  bindBrand(state);
  ensurePositionCoaches(state);
  state.college = newCollege(state);
  ensureCfb(state);
  business(state);
  debt(state);
  books(state);
  ensureExecs(state);
  ensureOffice(state);
  ensureCulture(state);
  ensureAnalytics(state);
  ensureClubhouse(state);
  ensureScouts(state);
  setupOwner(state, profile);
  approvePlan(state, leagueYear(state.date));
  fillHistoricCamps(state);
  const team = TEAM_BY_ID[userTeam];
  startHoldouts(state);
  const cap = capSummary(state, userTeam);
  const { roster } = rosterCount(state, userTeam);
  const opener = openingGame(userTeam);
  const oppId = opener.home === userTeam ? opener.away! : opener.home!;
  const staff = teamStaff(userTeam);
  const gm = staff.GM ? `${staff.GM.name}, general manager` : "General Manager";
  const hc = staff.HC ? `${staff.HC.name}, head coach` : "Head Coach";
  send(state, "staff", gm, `Welcome to ${team.city}`,
    `Veterans report to training camp today. We have ${roster} players in camp and have to be at 53 by ` +
    `${shortDate(KEY.rosterCutdown)}. Under the Top 51 rule we're using ${money(cap.used)} of our ` +
    `${money(cap.limit)} adjusted cap, which leaves ${money(cap.space)} in space. ` +
    `Our opener is ${opener.home === userTeam ? "at home against" : "on the road at"} ${teamLabel(oppId)} on ` +
    `${weekday(opener.date)}, ${shortDate(opener.date)}. I'll bring you a cut plan before the deadline.`);
  const schemes = teamSchemes(userTeam);
  const off = playCaller(userTeam, "offense");
  const def = playCaller(userTeam, "defense");
  send(state, "staff", hc,
    "Camp starts today",
    `We'll practice most days and take a day off every so often to keep the legs fresh. On offense we run ${OFFENSE_LABEL[schemes.offense].toLowerCase()}` +
    ` (${off.name} calls the plays); on defense, ${DEFENSE_LABEL[schemes.defense].toLowerCase()} (${def.name} calls it). ` +
    "Players who fit what we do will get every chance to win jobs. You'll hear from me after every game, and my read on any player is on their page.");
  const col = teamStaff(userTeam).COL;
  send(state, "staff", `${col?.name ?? "Director of college scouting"}, director of college scouting`, "Setting up our draft scouting",
    `The college season kicks off at the end of August, and the ${BASE_SEASON + 1} draft class is out there now.` + " Tell us where to look on the " +
    "Scouting page: a region, a conference, a school, positions, a college system, or specific players. Narrow assignments get you " +
    "the full picture on a few players; broad ones get a little on a lot of them. Every trip comes out of our scouting budget, and " +
    "campuses far from here cost more to reach. I'll file a report every Sunday.");
  if (profile.entry === "spectator") startAsSpectator(state, profile.follow !== false);
  else if (profile.entry === "buyer") startAsBuyer(state);
  else if (profile.entry === "minority") startAsMinority(state, 0.1);
  else if (profile.entry === "heir") startAsHeir(state);
  else ensureSuccession(state);
  return state;
}

// ---- What happens on a given day ----

export interface AgendaItem {
  /** Stable within a day: "game", "practice", "meeting:weekly", "league:tradeDeadline"... */
  id: string;
  kind: "game" | "practice" | "meeting" | "off" | "league" | "travel" | "draft";
  title: string;
  detail?: string;
  gameId?: string;
  /** Something the owner plays out today, rather than something that happens when the day ends. */
  action?: "game" | "practice" | "meeting" | "review" | "draft";
}

export const KEY_DATE_LABELS: Record<string, string> = {
  otasStart: "Voluntary OTA practices begin",
  minicampStart: "Mandatory minicamp opens",
  hallOfFameGame: "Hall of Fame Game in Canton",
  rosterCutdown: "Roster cutdown: every team must be at 53 by 4 PM ET",
  cutdownWaiversExpire: "Waiver claims on cut players are awarded",
  practiceSquadSigningOpens: "Practice squads can be formed",
  regularSeasonStart: "Regular season kicks off",
  waiverOrderByStandings: "Waiver order now follows the standings",
  tradeDeadline: "Trade deadline, 4 PM ET",
  veteranWaiversBegin: "Veterans are now subject to waivers",
  unsignedTenderDeadline: "Deadline to sign tendered players",
  regularSeasonEnd: "Final day of the regular season",
  reserveFutureSigningsOpen: "Reserve/future contracts can be signed",
  postseasonRosterFreeze: "Playoff rosters freeze",
  wildCardWeekend: "Wild Card Weekend begins",
  divisionalRound: "Divisional Round begins",
  conferenceChampionships: "Conference Championship Sunday",
  superBowl: "Super Bowl LXI at SoFi Stadium",
  franchiseTagExtensionDeadline: "Deadline for tagged players to sign long-term deals",
  franchiseTagWindowOpens: "Teams can use franchise and transition tags",
  scoutingCombineStart: "The scouting combine opens in Indianapolis",
  franchiseTagDeadline: "Tag deadline, 4 PM ET",
  negotiatingWindowOpens: "Negotiating window: teams can talk to other teams' free agents",
  newLeagueYear: "New league year, 4 PM ET: free agency opens, expiring deals end, tender deadline",
  annualLeagueMeeting: "Annual league meeting",
  draftStart: "The 2027 NFL Draft",
};

onSeasonChange(() => {
  SEASON_OVER_DATE = addDays(KEY.superBowl, 1);
  const sb = SCHEDULE.find((g) => g.round === "SB");
  KEY_DATE_LABELS.superBowl = `${superBowlName(RULES.season)}${sb?.stadium ? ` at ${sb.stadium}` : ""}`;
  KEY_DATE_LABELS.draftStart = `The ${RULES.season + 1} NFL Draft`;
});

function nextTeamGame(team: string, date: string, state: GameState): ScheduledGame | undefined {
  return SCHEDULE.find((g) => g.date >= date && (() => {
    const m = matchup(state, g);
    return !!m && (m.away === team || m.home === team);
  })());
}

function lastTeamGame(team: string, date: string, state: GameState): ScheduledGame | undefined {
  for (let i = SCHEDULE.length - 1; i >= 0; i--) {
    const g = SCHEDULE[i];
    if (g.date >= date) continue;
    const m = matchup(state, g);
    if (m && (m.away === team || m.home === team)) return g;
  }
  return undefined;
}

export function agenda(state: GameState, date = state.date): AgendaItem[] {
  const items: AgendaItem[] = [];
  const team = state.userTeam;
  for (const [key, label] of Object.entries(KEY_DATE_LABELS)) {
    if (KEY[key] === date && key !== "draftStart") items.push({ id: `league:${key}`, kind: "league", title: label });
  }
  const draftDay = draftDayOf(date);
  if (draftDay) {
    items.push({
      id: "draft", kind: "draft", action: "draft", title: `The ${RULES.season + 1} NFL Draft, ${dayLabel(draftDay)}`,
      detail: "No clock: the draft moves when you move it. Skipped picks of ours are made by the GM.",
    });
    return items;
  }
  const mine = (GAMES_BY_DATE[date] ?? []).find((g) => {
    const m = matchup(state, g);
    return m && (m.away === team || m.home === team);
  });
  if (mine) {
    const m = matchup(state, mine)!;
    const home = m.home === team;
    const opp = home ? m.away : m.home;
    items.push({
      id: "game", kind: "game", gameId: mine.id, action: "game",
      title: `${mine.label ?? gameTypeLabel(mine)}: ${home ? "vs" : "at"} ${teamLabel(opp)}`,
      detail: `${kickoff(mine.timeET)} · ${mine.stadium ?? TEAM_BY_ID[m.home].stadium}${mine.city ? `, ${mine.city}` : ""}`,
    });
    return items;
  }
  if (date === CAP_SET_DATE) items.push({ id: "league:cap", kind: "league", title: `The league announces the ${RULES.season + 1} salary cap` });
  if (date === scheduleReleaseDate()) items.push({ id: "league:schedule", kind: "league", title: `The league releases the ${RULES.season} schedule` });
  if (date >= SEASON_OVER_DATE) {
    if (!items.length) items.push(offseasonItem(date));
    return items;
  }
  if (date < veteranReportDate(team)) {
    const summer = summerItem(state, date);
    if (!items.length || summer.kind === "practice") items.push(summer);
    return items;
  }

  const wd = weekday(date);
  const next = nextTeamGame(team, date, state);
  const last = lastTeamGame(team, date, state);
  const sinceLast = last ? daysBetween(last.date, date) : 99;
  const untilNext = next ? daysBetween(date, next.date) : 99;
  const inCamp = date < KEY.regularSeasonStart;

  if (!next && date > KEY.regularSeasonEnd) {
    items.push({ id: "off", kind: "off", title: "Season over for us", detail: "The staff is starting end-of-season evaluations." });
    return items;
  }
  if (wd === "Monday" && sinceLast > 1) items.push({ id: "meeting:weekly", kind: "meeting", action: "meeting", title: "Weekly front office meeting", detail: "GM and head coach brief you on the roster and the cap." });
  const practice = (title: string, detail?: string) => items.push({ id: "practice", kind: "practice", action: "practice", title, detail });
  if (inCamp) {
    if (date === veteranReportDate(team)) items.push({ id: "meeting:report", kind: "meeting", action: "meeting", title: "Veterans report to camp", detail: "Physicals, conditioning tests and the team meeting." });
    else if (untilNext === 1) practice("Walkthrough and travel prep");
    else if (sinceLast === 1) practice("Film review and recovery");
    else if (daysBetween(veteranReportDate(team), date) % 6 === 5) items.push({ id: "off", kind: "off", title: "Day off" });
    else practice("Training camp practice", "Full pads.");
    if (date === addDays(KEY.rosterCutdown, -3)) items.push({ id: "meeting:cutdown", kind: "meeting", action: "review", title: "Cutdown meeting", detail: "The GM's proposed 53 is ready for your review." });
    return items;
  }
  if (untilNext > 9) items.push({ id: "off", kind: "off", title: "Bye week", detail: "Players are off; coaches self-scout." });
  else if (untilNext === 1) practice("Walkthrough", next?.away === team ? "Team flies out this afternoon." : undefined);
  else if (sinceLast === 1) practice("Film review and recovery");
  else if (sinceLast === 2 && untilNext > 4) items.push({ id: "off", kind: "off", title: "Players' day off", detail: "Coaches start the game plan." });
  else practice("Practice", untilNext <= 3 ? "Situational work: red zone and third down." : "Game plan install.");
  return items;
}

/** What the calendar shows for a day: the agenda, plus waiver deadlines that involve us. */
export function calendarItems(state: GameState, date: string): AgendaItem[] {
  let items = agenda(state, date);
  // Until the league releases the schedule, nobody knows the games: only the league calendar shows.
  if (!scheduleReleased(state) && date >= veteranReportDate(state.userTeam)) items = items.filter((a) => a.kind === "league" || a.kind === "draft");
  if (date >= state.date) {
    for (const w of Object.values(state.waivers ?? {})) {
      if (w.clears !== date) continue;
      const ours = w.from === state.userTeam;
      const claimed = w.claims.some((c) => c.team === state.userTeam);
      if (!ours && !claimed) continue;
      const p = PLAYER_BY_ID[w.player];
      items.push({
        id: `waiver:${w.player}`, kind: "league",
        title: `Waiver claims on ${p.position} ${p.name} are awarded`,
        detail: ours ? "We released this player." : "We put in a claim.",
      });
    }
  }
  return items;
}

/** Between the draft and training camp. */
function summerItem(state: GameState, date: string): AgendaItem {
  const camp = veteranReportDate(state.userTeam);
  const spring = springItem(date);
  if (spring) return spring;
  return { id: "off", kind: "off", title: "Summer break", detail: `Players and coaches are off until camp opens on ${shortDate(camp)}.` };
}

function offseasonItem(date: string): AgendaItem {
  const item = (title: string, detail: string): AgendaItem => ({ id: "meeting:offseason", kind: "meeting", title, detail });
  if (date < KEY.franchiseTagWindowOpens) return item("Season review", "Exit interviews and end-of-season evaluations.");
  if (date < KEY.scoutingCombineStart) return item("Free agency planning", "The GM and cap staff work through our expiring contracts.");
  if (date < KEY.negotiatingWindowOpens) return item("Combine and free agency prep", "Scouts are in Indianapolis; the front office works on re-signings.");
  if (date < addDays(KEY.newLeagueYear, 7)) return item("Free agency", "The front office is on the phones with agents all day.");
  return item("Offseason work", "Free agency continues while the scouts finish the draft board.");
}

// ---- Advancing ----

/** League dates still to come, soonest first. */
export function upcomingKeyDates(state: GameState, limit = 4): { date: string; label: string }[] {
  return Object.entries(KEY_DATE_LABELS)
    .filter(([key]) => KEY[key] && KEY[key] > state.date)
    .map(([key, label]) => ({ date: KEY[key], label }))
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, limit);
}

export function isSeasonOver(state: GameState): boolean {
  return state.date >= SEASON_OVER_DATE;
}

/** Between the draft and training camp: no games, so the clock moves from event to event. */
export function isSummer(state: GameState): boolean {
  return state.date < veteranReportDate(state.userTeam);
}

/** The game never ends: after each draft the league moves on to the next season. */
export function isGameOver(state: GameState): boolean {
  return isOver(state);
}

/** The start of the day, before any event: injuries heal, waiver claims are awarded, Week 1 moves. Runs once a day. */
export function startDay(state: GameState): void {
  if (state.day?.date === state.date) return;
  const date = state.date;
  state.day = { date, done: {} };
  healInjuries(state);
  // Waiver claims are awarded first thing; practice squads form once the cutdown claims are in.
  processWaivers(state);
  if (date === KEY.practiceSquadSigningOpens) formPracticeSquads(state);
  if (date === KEY.regularSeasonStart) applyTerminationPay(state);
}

/** Today's events the owner still has to play out. */
export function pendingEvents(state: GameState): AgendaItem[] {
  if (isGameOver(state)) return [];
  const done = state.day?.date === state.date ? state.day.done : {};
  return agenda(state).filter((a) => a.action && !(a.action === "draft" ? dayDone(state) : a.id in done));
}

/** What came of an event the owner already handled today, if they did. */
export function eventOutcome(state: GameState, id: string): string | undefined {
  if (id === "draft" && dayDone(state)) return (state.day?.date === state.date ? state.day.done.draft : undefined) ?? "Day complete.";
  return state.day?.date === state.date ? state.day.done[id] : undefined;
}

/**
 * Plays out one of today's events: simulates our game, runs practice, or holds a meeting.
 * `byOwner` is false when the day is ending and the staff handle whatever the owner skipped.
 */
export function playEvent(state: GameState, id: string, byOwner = true): string | undefined {
  const item = agenda(state).find((a) => a.id === id);
  if (!item?.action || isGameOver(state)) return undefined;
  startDay(state);
  if (item.action === "draft") {
    // The owner runs the draft from the draft room; when the day ends, the GM finishes it.
    if (!byOwner) advanceToEndOfDay(state);
    return state.day!.done.draft;
  }
  const done = state.day!.done;
  if (id in done) return done[id];
  let outcome = "";
  const us = state.userTeam;
  if (item.action === "game") {
    const g = SCHEDULE.find((x) => x.id === item.gameId)!;
    // The owner moves the clock to kickoff and watches it live; at the day's end anything left is played whole.
    if (byOwner) {
      advanceTo(state, Math.max(nowMinute(state), minuteOf(g.timeET)));
      if (id in done) return done[id];
    }
    const r = playGame(state, g);
    outcome = r ? gameOutcome(state, r) : "";
  } else if (item.action === "practice" && id.startsWith("practice:")) {
    outcome = springPracticeOutcome(state);
  } else if (item.action === "practice") {
    const hurt = practiceInjuries(state, new Set(), [us]);
    outcome = !practices(state, us, new Set()) ? "Light day: no contact work."
      : hurt.length ? hurt.map((h) => `${PLAYER_BY_ID[h.id].position} ${PLAYER_BY_ID[h.id].name} hurt: ${h.type.toLowerCase()}, ${h.out}.`).join(" ")
      : "Good work, everyone came out healthy.";
  } else if (item.action === "meeting") {
    if (id === "meeting:weekly") {
      if (byOwner) {
        briefing(state);
        outcome = BRIEFED;
      } else outcome = "The GM and head coach met without you.";
    } else outcome = byOwner ? "You addressed the team." : "The head coach ran the meeting.";
  } else if (item.action === "review") {
    outcome = byOwner ? "You went over the GM's plan." : "The GM will submit the plan unless you change it.";
  }
  done[id] = outcome;
  return outcome;
}

/** "W 24-17", "L 10-13 (OT)": how our game came out. */
function gameOutcome(state: GameState, r: { away: string; home: string; awayScore: number; homeScore: number; overtime?: boolean }): string {
  const us = state.userTeam;
  const ours = r.home === us ? r.homeScore : r.awayScore;
  const theirs = r.home === us ? r.awayScore : r.homeScore;
  return `${ours > theirs ? "W" : ours < theirs ? "L" : "T"} ${ours}-${theirs}${r.overtime ? " (OT)" : ""}`;
}

/** The league deadlines that fall at 4 PM Eastern rather than when the day ends. */
export const DEADLINE_KEYS = ["rosterCutdown", "tradeDeadline", "franchiseTagDeadline", "newLeagueYear"] as const;

/** Whether today has a 4 PM deadline. */
export function deadlineToday(date: string): boolean {
  return DEADLINE_KEYS.some((k) => KEY[k] === date);
}

/**
 * 4 PM on a deadline day: the front office's business for the day happens
 * now instead of at midnight. The trade deadline's last deals and the tags
 * filed on the final day come before the mark; the new league year opens at
 * the mark, and the free agent market's first hours follow it.
 */
function passDeadline(state: GameState): void {
  const done = state.day!.done;
  if (DEADLINE_MARK in done) return;
  if (state.date === KEY.newLeagueYear) {
    done[DEADLINE_MARK] = "";
    frontOfficeDay(state);
  } else {
    frontOfficeDay(state);
    done[DEADLINE_MARK] = "";
  }
}

/** The football business of a day: the cutdown, roster upkeep, contracts, the market, trades, spring work and camp. */
function frontOfficeDay(state: GameState): void {
  const date = state.date;
  const offseason = isOffseason(date);
  if (date === KEY.rosterCutdown) runCutdown(state);
  if (!offseason) rosterUpkeep(state);
  offseasonDaily(state);
  carouselDaily(state);
  positionCoachesDaily(state);
  formerPlayersDaily(state);
  // A lockout stops signings, trades and every team activity.
  const out = lockedOut(state);
  if (!out) contractsDaily(state);
  contractExtrasDaily(state);
  incentivesDaily(state);
  capMovesDaily(state);
  if (!out) {
    faDaily(state);
    tradesDaily(state);
    springDaily(state);
    campDaily(state);
  }
}

/** A game's kickoff, marked so it is tried once a day (a lockout cancels it instead). */
function startGame(state: GameState, g: ScheduledGame): void {
  const done = state.day!.done;
  if (`@${g.id}` in done) return;
  done[`@${g.id}`] = "";
  if (!kickoffGame(state, g)) return;
  const m = matchup(state, g);
  if (m && (m.away === state.userTeam || m.home === state.userTeam)) done.game = "Under way.";
}

/** The final whistle; our own game's line goes on today's schedule. */
function final(state: GameState, g: ScheduledGame): void {
  const r = finishGame(state, g);
  if (r && (r.away === state.userTeam || r.home === state.userTeam) && state.day?.date === state.date) state.day.done.game = gameOutcome(state, r);
}

/** The next thing on today's clock at or before `target`: a final whistle, the 4 PM deadline or a kickoff. */
function nextMoment(state: GameState, target: number): { at: number; run: () => void } | null {
  let best: { at: number; rank: number; run: () => void } | null = null;
  const consider = (at: number, rank: number, run: () => void) => {
    if (at <= target && (!best || at < best.at || (at === best.at && rank < best.rank))) best = { at, rank, run };
  };
  const date = state.date;
  for (const [id, g] of Object.entries(state.live ?? {})) {
    const sg = GAME_BY_ID[id];
    if (sg) consider(sg.date < date ? 0 : g.end, 0, () => final(state, sg));
  }
  if (deadlineToday(date) && !(DEADLINE_MARK in state.day!.done)) consider(DEADLINE, 1, () => passDeadline(state));
  for (const g of GAMES_BY_DATE[date] ?? []) {
    if (state.results[g.id] || state.live?.[g.id] || `@${g.id}` in state.day!.done) continue;
    consider(minuteOf(g.timeET), 2, () => startGame(state, g));
  }
  return best;
}

/**
 * Runs today's clock forward to `target` minutes past midnight: games kick off
 * and go final in order and the 4 PM deadline passes. Reaching midnight ends
 * the day: every daily system runs and the date turns over.
 */
export function advanceTo(state: GameState, target: number): void {
  if (isGameOver(state)) return;
  target = Math.min(DAY, target);
  startDay(state);
  for (let guard = 0; guard < 200; guard++) {
    const next = nextMoment(state, target);
    if (!next) break;
    state.clock = Math.max(nowMinute(state), next.at);
    next.run();
  }
  state.clock = Math.max(nowMinute(state), target);
  if (state.clock >= DAY) endDay(state);
}

/** Moves the clock forward by hours, through as many midnights as it takes. */
export function advanceHours(state: GameState, hours: number): void {
  let left = Math.round(hours * 60);
  while (left > 0 && !isGameOver(state)) {
    const step = Math.min(DAY - nowMinute(state), left);
    advanceTo(state, nowMinute(state) + step);
    left -= step;
  }
}

/** Plays out the rest of the current day; the clock moves to midnight and the next day begins. Events the owner skipped are simmed. */
export function advanceDay(state: GameState): void {
  if (isGameOver(state)) return;
  advanceTo(state, DAY);
}

/** Midnight: whatever is left of the day is played out, then every daily system runs and the date turns over. */
function endDay(state: GameState): void {
  const date = state.date;
  startDay(state);
  // Saves from before the clock ran by the hour can still have a game to finish or one to play.
  for (const id of Object.keys(state.live ?? {})) if (GAME_BY_ID[id]) final(state, GAME_BY_ID[id]);
  for (const g of GAMES_BY_DATE[date] ?? []) {
    if (state.results[g.id]) continue;
    startGame(state, g);
    if (state.live?.[g.id]) final(state, g);
  }
  for (const a of pendingEvents(state)) playEvent(state, a.id, false);

  const playedToday = new Set<string>();
  for (const g of GAMES_BY_DATE[date] ?? []) {
    const r = state.results[g.id];
    if (r) playedToday.add(r.away).add(r.home);
  }

  const offseason = isOffseason(date);
  // Our practice, if there was one, was an event of its own.
  if (!offseason) practiceInjuries(state, playedToday, Object.keys(TEAM_BY_ID).filter((t) => t !== state.userTeam));
  // On a deadline day the front office's business happened at 4 PM.
  if (!(DEADLINE_MARK in state.day!.done)) frontOfficeDay(state);
  coachRoomDaily(state);
  ownersDaily(state);
  leagueOfficeDaily(state);
  laborDaily(state);
  leagueMoneyDaily(state);
  complianceDaily(state);
  crisisDaily(state);
  legalDaily(state);
  hostingDaily(state);
  disciplineDaily(state);
  draftDaily(state);
  visitsDaily(state);
  proDayDaily(state);
  collegeDaily(state);
  cfbDaily(state);
  scoutingDaily(state);
  scoutOpsDaily(state);
  if (weekday(date) === "Tuesday" && !offseason && date > KEY.rosterCutdown) {
    protectPracticeSquads(state);
    for (const t of Object.keys(TEAM_BY_ID)) {
      if (stillPlaying(state, t) && practiceSquad(state, t).length < RULES.rosterLimits.practiceSquad - 2) fillPracticeSquad(state, t);
    }
  }
  if (weekday(date) === "Tuesday" && !offseason) {
    weeklyDevelopment(state, playedLastWeek(state));
    if (date > KEY.regularSeasonStart && date <= addDays(KEY.regularSeasonEnd, 2) && !lockedOut(state)) payWeek(state);
  }
  if (date === KEY.regularSeasonEnd) {
    recordCredits(state);
    fillWildCard(state);
    const seeds = state.seeds!;
    const conf = TEAM_BY_ID[state.userTeam].conference;
    const seed = seeds[conf].indexOf(state.userTeam);
    send(state, "league", "League Office", "Playoff field set",
      `AFC: ${seeds.AFC.map((t, i) => `${i + 1}. ${t}`).join(", ")}\nNFC: ${seeds.NFC.map((t, i) => `${i + 1}. ${t}`).join(", ")}\n\n` +
      (seed >= 0 ? `We're the ${conf}'s ${seed + 1} seed.` : "We missed the playoffs."));
  }
  if (date === addDays(KEY.wildCardWeekend, 2)) fillDivisional(state);
  if (date === addDays(KEY.divisionalRound, 1)) fillConference(state);
  if (date === KEY.conferenceChampionships) fillSuperBowl(state);
  if (date === KEY.superBowl) {
    const sb = SCHEDULE.find((g) => g.round === "SB")!;
    const r = state.results[sb.id];
    if (r) {
      state.champion = r.homeScore > r.awayScore ? r.home : r.away;
      send(state, "league", "League Office", `${teamLabel(state.champion)} win ${superBowlName(RULES.season)}`,
        state.champion === state.userTeam
          ? "You're a Super Bowl champion. The parade route is being planned."
          : `The ${RULES.season} season is complete. The offseason starts tomorrow.`);
    }
  }
  if (date === addDays(KEY.rosterCutdown, -3)) {
    send(state, "staff", `${teamStaff(state.userTeam).GM?.name ?? "General Manager"}, general manager`, "Proposed 53-man roster",
      "My cut plan is on the Roster page under Cutdown. Look it over and swap anyone you feel strongly about. " +
      `If you change nothing, I'll submit it on ${shortDate(KEY.rosterCutdown)}.`);
  }
  const briefed = state.day?.done["meeting:weekly"] === BRIEFED;
  if (weekday(date) === "Monday" && date >= KEY.regularSeasonStart && date <= KEY.regularSeasonEnd && !briefed) weeklyReport(state);
  if (weekday(date) === "Monday") weeklyNotes(state);
  economyDaily(state);
  businessDaily(state);
  shocksDaily(state);
  commerceDaily(state);
  fansDaily(state);
  sponsorsDaily(state);
  merchDaily(state);
  teamMediaDaily(state);
  facilitiesDaily(state);
  communityDaily(state);
  departmentsDaily(state);
  projectsDaily(state);
  stadiumLabDaily(state);
  groundsDaily(state);
  constructionDaily(state);
  politicsDaily(state);
  relocationDaily(state);
  expansionDaily(state);
  globalDaily(state);
  leasesDaily(state);
  debtDaily(state);
  booksDaily(state);
  treasuryDaily(state);
  investorsDaily(state);
  wealthDaily(state);
  franchiseDaily(state);
  erasDaily(state);
  takeoverDaily(state);
  successionDaily(state);
  rivalsDaily(state);
  causesDaily(state);
  archiveDaily(state);
  officeDaily(state);
  ownerCallsDaily(state);
  crossroadsDaily(state);
  boardroomDaily(state);
  problemsDaily(state);
  peopleDaily(state);
  standingDaily(state);
  gameOpsDaily(state);
  analyticsDaily(state);
  analystsDaily(state);
  lockerDaily(state);
  lockerRoomDaily(state);
  trainingDaily(state);
  medicalDaily(state);
  careDaily(state);
  gameWeekDaily(state);
  bonusesDaily(state);
  honorsDaily(state);
  hallOfFameDaily(state);
  hindsightDaily(state);
  recordsDaily(state);
  // The press files on everything that happened today, then asks the owner about it.
  mediaDaily(state);
  reviewDaily(state);
  pressDaily(state);
  achievementsDaily(state);
  spectatorDaily(state);

  state.date = addDays(date, 1);
  state.clock = 0;
  // The day after the draft the league moves on to the next season.
  if (state.date === DRAFT_OVER) startNewSeason(state);
  if (state.date === veteranReportDate(state.userTeam) && (state.season ?? BASE_SEASON) > BASE_SEASON) openCamp(state);
}

/** Training camp opens (for seasons after the first, which starts in camp). */
function openCamp(state: GameState): void {
  startHoldouts(state);
  const us = state.userTeam;
  const cap = capSummary(state, us);
  const { roster } = rosterCount(state, us);
  const opener = openingGame(us);
  const oppId = opener.home === us ? opener.away! : opener.home!;
  const staff = teamStaff(us);
  send(state, "staff", staff.GM ? `${staff.GM.name}, general manager` : "General Manager", `${RULES.season} training camp opens`,
    `Veterans report today. We have ${roster} players in camp and have to be at 53 by ${shortDate(KEY.rosterCutdown)}. ` +
    `Under the Top 51 rule we're using ${money(cap.used)} of our ${money(cap.limit)} adjusted cap, which leaves ${money(cap.space)} in space. ` +
    `Our opener is ${opener.home === us ? "at home against" : "on the road at"} ${teamLabel(oppId)} on ${weekday(opener.date)}, ${shortDate(opener.date)}.`);
}

function runCutdown(state: GameState): void {
  for (const team of Object.keys(TEAM_BY_ID)) {
    const keep = team === state.userTeam && state.cutPlan?.length
      ? trimPlan(state, team, state.cutPlan.filter((id) => state.players[id]?.team === team && ["camp", "active"].includes(state.players[id].status)))
      : proposeFinal53(state, team, team === state.userTeam ? ownerKeeps(state) : []);
    const { cut, ps } = applyCutdown(state, team, keep);
    if (team === state.userTeam) {
      const cap = capSummary(state, team);
      send(state, "transaction", `${teamStaff(team).GM?.name ?? "General Manager"}, general manager`, "We're at 53",
        `We released ${cut.length + ps.length} players and brought ${ps.length} of them back on the practice squad. ` +
        `Cap space is now ${money(cap.space)}. The full roster is on the Roster page.`);
    }
  }
  state.cutPlan = undefined;
  news(state, "games", `All ${TEAMS.length} teams trimmed their rosters to 53.`);
}


/** Days a team practices: not game day or the day after, with a day off every so often in camp. */
function practices(state: GameState, team: string, playedToday: Set<string>): boolean {
  if (playedToday.has(team)) return false;
  const date = state.date;
  if (date < veteranReportDate(team)) return false;
  const prev = addDays(date, -1);
  if ((GAMES_BY_DATE[prev] ?? []).some((g) => { const m = matchup(state, g); return m && (m.away === team || m.home === team); })) return false;
  if (date < KEY.regularSeasonStart) return daysBetween(veteranReportDate(team), date) % 6 !== 5;
  return ["Wednesday", "Thursday", "Friday"].includes(weekday(date));
}

/** Practice injuries for the given teams; returns ours. */
function practiceInjuries(state: GameState, playedToday: Set<string>, teams: string[]): { id: string; type: string; out: string }[] {
  const camp = state.date < KEY.regularSeasonStart;
  const ours: { id: string; type: string; out: string }[] = [];
  for (const team of teams) {
    if (!practices(state, team, playedToday)) continue;
    const rng = rngFor(state.seed, `practice:${state.date}:${team}`);
    if (rng() > (camp ? 0.22 : 0.09)) continue;
    const ids = Object.keys(state.players).filter((id) => {
      const p = state.players[id];
      return p.team === team && (p.status === "camp" || p.status === "active") && !p.injury;
    });
    if (!ids.length) continue;
    const id = ids[Math.floor(rng() * ids.length)];
    if (rng() > Math.min(1, 0.7 * injuryRisk(state, id, team, true))) continue;
    const { injury } = injure(state, id, team, rng, true);
    if (team === state.userTeam) {
      ours.push({ id, type: injury.type, out: outLabel(state.date, knownReturn(state, injury), injury.seasonEnding) });
      const trn = teamStaff(team).TRN?.name ?? "Head athletic trainer";
      send(state, "staff", `${trn}, head athletic trainer`, `${PLAYER_BY_ID[id].name} hurt in practice`,
        `${PLAYER_BY_ID[id].name} (${PLAYER_BY_ID[id].position}) came up with a ${injury.type.toLowerCase()} in practice today. ` +
        `We expect ${PLAYER_BY_ID[id].name.split(" ").slice(-1)[0]} to be ${outLabel(state.date, knownReturn(state, injury), injury.seasonEnding)}.`);
    }
  }
  return ours;
}

/** Daily roster upkeep for every team: injured reserve, returns, and emergency signings. */
function rosterUpkeep(state: GameState): void {
  for (const team of Object.keys(TEAM_BY_ID)) {
    const moves: RosterMove[] = [...manageInjuredReserve(state, team), ...fillEmergencies(state, team)];
    if (!moves.length) continue;
    // Our moves go into the GM's weekly report rather than a letter each.
    if (team === state.userTeam) for (const m of moves) digest(state, "roster", `${shortDate(state.date)}: we ${m.text}.`);
  }
}

function playedLastWeek(state: GameState): Set<string> {
  const out = new Set<string>();
  for (let i = 1; i <= 7; i++) {
    for (const g of GAMES_BY_DATE[addDays(state.date, -i)] ?? []) {
      const box = state.box[g.id];
      if (!box) continue;
      for (const side of ["away", "home"] as const) {
        for (const [id, v] of Object.entries(box.players[side])) if (stat(v, "offSnaps") + stat(v, "defSnaps") >= 10) out.add(id);
      }
    }
  }
  return out;
}

const BRIEFED = "The GM's briefing notes are in your inbox.";

/** The owner sat in on the weekly meeting: the GM's notes, which stand in for the weekly report. */
function briefing(state: GameState): void {
  const us = state.userTeam;
  const cap = capSummary(state, us);
  const rec = standings(state)[us];
  const next = nextTeamGame(us, state.date, state);
  const m = next && matchup(state, next);
  const hurt = Object.values(state.players).filter((p) => p.team === us && p.injury && p.status !== "fa").length;
  const talks = Object.values(state.negotiations).filter((n) => n.team === us && n.status === "open").length;
  const inSeason = state.date >= KEY.regularSeasonStart;
  send(state, "staff", `${teamStaff(us).GM?.name ?? "General Manager"}, general manager`, "Notes from the weekly meeting",
    (inSeason ? `Record: ${rec.w}-${rec.l}${rec.t ? `-${rec.t}` : ""}. Points for ${rec.pf}, against ${rec.pa}. ` : "") +
    `Cap space: ${money(cap.space)}. ` +
    (m ? `Next up: ${gameTypeLabel(next!)} ${m.home === us ? "against" : "at"} ${teamLabel(m.home === us ? m.away : m.home)} on ${weekday(next!.date)}, ${shortDate(next!.date)}. ` : "") +
    `${hurt ? `${hurt} player${hurt === 1 ? " is" : "s are"} on the injury report.` : "Nobody is on the injury report."} ` +
    (talks ? `We have ${talks} contract talk${talks === 1 ? "" : "s"} open. ` : "") +
    (state.date < KEY.tradeDeadline ? `Trade deadline: ${shortDate(KEY.tradeDeadline)}.` : "The trade deadline has passed.") +
    takeDigest(state).map((l) => `\n\n${l}`).join(""));
}

/** Out of the regular season there's no Monday report, so the week's held staff notes go out on their own. */
function weeklyNotes(state: GameState): void {
  const lines = takeDigest(state);
  if (!lines.length) return;
  send(state, "staff", `${teamStaff(state.userTeam).GM?.name ?? "General Manager"}, general manager`, "Staff notes for the week", lines.join("\n\n"));
}

/** The GM's Monday digest in season: where we stand, last week, who's hurt, what's next. */
function weeklyReport(state: GameState): void {
  const us = state.userTeam;
  const cap = capSummary(state, us);
  const table = standings(state);
  const rec = table[us];
  const me = TEAM_BY_ID[us];
  const division = Object.keys(table).filter((t) => TEAM_BY_ID[t].conference === me.conference && TEAM_BY_ID[t].division === me.division)
    .sort((a, b) => (table[b].w + table[b].t / 2) - (table[a].w + table[a].t / 2) || (table[b].pf - table[b].pa) - (table[a].pf - table[a].pa));
  const place = division.indexOf(us) + 1;
  const ord = ["first", "second", "third", "fourth"][place - 1] ?? `${place}th`;
  const lines: string[] = [`Record: ${rec.w}-${rec.l}${rec.t ? `-${rec.t}` : ""}, ${ord} in the ${me.conference} ${me.division}. Points for ${rec.pf}, against ${rec.pa}.`];
  const last = [...SCHEDULE].reverse().find((g) => g.date < state.date && state.results[g.id] && (state.results[g.id].home === us || state.results[g.id].away === us));
  if (last) {
    const r = state.results[last.id];
    const ours = r.home === us ? r.homeScore : r.awayScore;
    const theirs = r.home === us ? r.awayScore : r.homeScore;
    lines.push(`Last game: ${ours > theirs ? "won" : ours < theirs ? "lost" : "tied"} ${Math.max(ours, theirs)}-${Math.min(ours, theirs)} ${r.home === us ? "against" : "at"} the ${teamLabel(r.home === us ? r.away : r.home)}.`);
  }
  const hurt = Object.entries(state.players)
    .filter(([, p]) => p.team === us && (p.status === "active" || p.status === "ir") && p.injury && p.injury.returnDate > state.date)
    .sort(([, a], [, b]) => a.injury!.returnDate.localeCompare(b.injury!.returnDate));
  if (hurt.length) {
    const named = hurt.slice(0, 4).map(([id, p]) => `${PLAYER_BY_ID[id].position} ${PLAYER_BY_ID[id].name} (${p.injury!.type.toLowerCase()}, ${outLabel(state.date, knownReturn(state, p.injury!), p.injury!.seasonEnding)})`);
    lines.push(`Injuries: ${named.join("; ")}${hurt.length > 4 ? `; and ${hurt.length - 4} more on the Roster page` : ""}.`);
  } else lines.push("Nobody is hurt.");
  const next = SCHEDULE.find((g) => g.date >= state.date && !state.results[g.id] && (g.home === us || g.away === us));
  const m = next && matchup(state, next);
  if (m) {
    const opp = m.home === us ? m.away : m.home;
    const o = table[opp];
    lines.push(`Next: ${m.home === us ? "the" : "at the"} ${teamLabel(opp)} (${o.w}-${o.l}${o.t ? `-${o.t}` : ""}) on ${weekday(next!.date)}, ${shortDate(next!.date)}.`);
  }
  lines.push(`Cap space: ${money(cap.space)}.${state.date < KEY.tradeDeadline ? ` Trade deadline: ${shortDate(KEY.tradeDeadline)}.` : ""}`);
  lines.push(...takeDigest(state).map((l) => `\n${l}`));
  send(state, "staff", `${teamStaff(us).GM?.name ?? "General Manager"}, general manager`, "Weekly front office report", lines.join("\n"));
}

/** Offseason and summer days worth stopping on. */
function offseasonStops(state: GameState): string[] {
  return [KEY.franchiseTagWindowOpens, CAP_SET_DATE, KEY.franchiseTagDeadline, addDays(KEY.newLeagueYear, -2), KEY.negotiatingWindowOpens, KEY.newLeagueYear,
    addDays(KEY.newLeagueYear, 1), addDays(KEY.newLeagueYear, 2), ...DRAFT_DAYS, DRAFT_OVER, scheduleReleaseDate(),
    KEY.otasStart, KEY.minicampStart, KEY.franchiseTagExtensionDeadline, veteranReportDate(state.userTeam)];
}

/** A draft day the owner hasn't finished: the clock waits for the owner (or a sim past midnight, when the GM finishes the day). */
export function draftWaiting(state: GameState): boolean {
  return !!draftDayOf(state.date) && !dayDone(state) && !isGameOver(state);
}

/** The multi-day sims the owner can run. */
export type SimKind = "nextEvent" | "nextGame" | "week" | `to:${string}`;

/**
 * One multi-day sim played a day at a time: each step plays a day and yields
 * the new date, so a caller can report progress and stop between days (the
 * sim runner in the page, which may run it in a worker). The plain functions
 * below drain it.
 */
export function* simDays(state: GameState, kind: SimKind): Generator<string, void> {
  if (kind.startsWith("to:")) {
    yield* watchTo(state, kind.slice(3));
    return;
  }
  if (kind === "nextEvent") {
    // In the offseason: advance to the next key date, at most a week.
    if (draftWaiting(state)) return;
    const start = state.date;
    const seen = state.inbox.length;
    for (let i = 0; i < 7; i++) {
      advanceDay(state);
      yield state.date;
      if (shouldPause(state, seen)) return;
      if (offseasonStops(state).includes(state.date) && state.date !== start) return;
      if (!isSeasonOver(state) && !isSummer(state)) return;
    }
    return;
  }
  if (kind === "nextGame") {
    // To our next kickoff; early on the cutdown day (the 53 is due at 4 PM) or anything urgent.
    const start = state.date;
    if (isSeasonOver(state) || isSummer(state)) {
      yield* simDays(state, "nextEvent");
      return;
    }
    const seen = state.inbox.length;
    for (let i = 0; i < 60 && !isSeasonOver(state); i++) {
      // Our game today: the clock runs to kickoff and stops, so the owner can watch it live.
      const mine = pendingEvents(state).find((a) => a.action === "game");
      if (mine) {
        advanceTo(state, Math.max(nowMinute(state), minuteOf(GAME_BY_ID[mine.gameId!].timeET)));
        yield state.date;
        return;
      }
      if (state.date !== start && state.date === KEY.rosterCutdown) return;
      advanceDay(state);
      yield state.date;
      if (shouldPause(state, seen)) return;
    }
    return;
  }
  // A week: seven days to the same hour, or less if the draft is waiting on us or something urgent arrives.
  const seen = state.inbox.length;
  for (let i = 0; i < 7 && !isGameOver(state); i++) {
    if (draftWaiting(state)) return;
    advanceHours(state, 24);
    yield state.date;
    if (shouldPause(state, seen)) return;
  }
}

/**
 * A spectator's run to a date: a day at a time until that morning, stopping
 * early for an alert at the spectator's stop level. On a game day it runs on
 * to the first kickoff, so the day's games can be watched live.
 */
function* watchTo(state: GameState, target: string): Generator<string, void> {
  const level = stopLevel(state);
  const since = state.spectator?.alerts[0]?.id;
  for (let i = 0; i < 400 && state.date < target && !isGameOver(state); i++) {
    advanceDay(state);
    yield state.date;
    if (alertsSince(state, since, level).length) return;
  }
  if (state.date !== target) return;
  const first = (GAMES_BY_DATE[target] ?? []).map((g) => minuteOf(g.timeET)).sort((a, b) => a - b)[0];
  if (first !== undefined && nowMinute(state) < first) {
    advanceTo(state, first);
    yield state.date;
  }
}

function drain(it: Generator<string, void>): void {
  while (!it.next().done) { /* each step plays a day */ }
}

/** In the offseason: advance to the next key date, at most a week. */
export function advanceToNextEvent(state: GameState): void {
  drain(simDays(state, "nextEvent"));
}

/**
 * Advances to the kickoff of the user's next game and stops there, so the owner
 * can watch it live. Stops early on the cutdown day or anything urgent.
 */
export function simToNextGame(state: GameState): void {
  drain(simDays(state, "nextGame"));
}

/** A week at a time: seven days, or less if the draft is waiting on us or something urgent arrives. */
export function simWeek(state: GameState): void {
  drain(simDays(state, "week"));
}

/** With pauses on, a multi-day sim stops the day an urgent message lands (a memo due soon, a resignation, an incident). */
function shouldPause(state: GameState, seen: number): boolean {
  if (state.settings.pause !== "urgent") return false;
  const fresh = state.inbox.length - seen;
  return state.inbox.slice(0, Math.max(0, fresh)).some((m) => !m.read && (m.priority ?? 1) >= 3);
}

export { money } from "./inbox";
