// The sidebar's map of the club: every page, grouped by the part of the job it
// belongs to. Page names are the ones the guide and the Today page use, so a
// page keeps its name wherever it is listed.
export const NAV = [
  { id: "home", label: "Desk", pages: ["Today", "Calendar", "Inbox", "Media"] },
  { id: "team", label: "Team", pages: ["Football", "Roster", "Schedule", "Game week", "Camp", "Clubhouse", "Staff", "Stats", "Analytics"] },
  { id: "moves", label: "Roster building", pages: ["Contracts", "Cap", "Free agents", "Trades"] },
  { id: "draft", label: "Draft", pages: ["College", "Scouting", "Draft"] },
  { id: "office", label: "Owner's office", pages: ["Owner", "Ownership", "Front office", "Business", "Stadium Lab", "Reports", "Agreements", "Legal"] },
  { id: "league", label: "League", pages: ["Standings", "League", "Owners", "History"] },
  { id: "game", label: "Game", pages: ["Settings", "Guide", "Achievements", "Save", "About"] },
] as const;

/**
 * Spectator mode's sidebar: no club of the player's own, so the pages are about
 * watching the league. Owner pages a spectator can still look at (Standings,
 * Stats, Draft, College, Media, Owners, History) come along read-only.
 */
export const SPECTATOR_NAV = [
  { id: "watch", label: "Broadcast", pages: ["Live", "Games", "Storylines", "Media"] },
  { id: "around", label: "Around the league", pages: ["Standings", "Stats", "Clubs", "Draft", "College", "Owners"] },
  { id: "story", label: "History in the making", pages: ["Recaps", "Real vs. ours", "History"] },
  { id: "game", label: "Game", pages: ["Settings", "Guide", "Save", "About"] },
] as const;

export type Screen = (typeof NAV)[number]["pages"][number] | (typeof SPECTATOR_NAV)[number]["pages"][number];
export type NavGroup = { id: string; label: string; pages: readonly Screen[] };

export const SCREENS: readonly Screen[] = NAV.flatMap((g) => g.pages as readonly Screen[]);
export const SPECTATOR_SCREENS: readonly Screen[] = SPECTATOR_NAV.flatMap((g) => g.pages as readonly Screen[]);

// Which sidebar the open game uses; the shell sets it before each render.
let spectating = false;
export function setSpectating(on: boolean): void {
  spectating = on;
}

/** The sidebar groups of the open game. */
export function activeNav(): readonly NavGroup[] {
  return (spectating ? SPECTATOR_NAV : NAV) as readonly NavGroup[];
}

export function activeScreens(): readonly Screen[] {
  return spectating ? SPECTATOR_SCREENS : SCREENS;
}

/** What a page is called in the sidebar when its short name needs help. */
export const PAGE_LABEL: Partial<Record<Screen, string>> = {
  Football: "Overview",
  League: "Scoreboard",
  Live: "Live",
};

/** A line on what each page holds, for page search and the page header. */
export const PAGE_HINT: Record<Screen, string> = {
  Today: "What needs you today",
  Calendar: "The league calendar, month by month",
  Inbox: "Messages from your staff and the league",
  Media: "Coverage of the club and press questions",
  Football: "The roster's outlook, health and next opponents",
  Roster: "The depth chart board, the 53, practice squad and reserve lists",
  Schedule: "This season's games",
  "Game week": "Practice reports and the game plan",
  Camp: "Training camp battles and reps",
  Clubhouse: "Chemistry, leaders, development and medical",
  Staff: "Coaches, scouts and searches",
  Stats: "Player and team statistics",
  Analytics: "The analytics department, our numbers and league trends",
  Contracts: "Talks, extensions and the market",
  Cap: "Cap space, the five-year plan and cash",
  "Free agents": "The open market and street free agents",
  Trades: "Offers, the trade block and picks",
  College: "College football, teams and polls",
  Scouting: "Assignments and scouting reports",
  Draft: "The draft room and boards",
  Owner: "Your goals, standing, and your own money: investments, debt, family trust, foundation and public profile",
  Ownership: "Partners, the board, stake sales, returns, succession, and buying or selling a club",
  "Front office": "Executives, memos, meetings and culture",
  Business: "Books, tickets, sponsors, stadium, parking and markets",
  "Stadium Lab": "Your stadium in 3D: design and price a renovation, or look at any club's building",
  Reports: "Saved reports and briefings, cause and effect, year records",
  Agreements: "Agreements and the archive",
  Legal: "Compliance and legal matters",
  Standings: "Division standings and playoff seeds",
  League: "Scores around the league",
  Owners: "Fellow owners, votes, labor, club profiles and realignment",
  History: "Seasons, records, the Hall of Fame, the club's owners and the rule archive",
  Settings: "Play and display settings, alternate history and league packs",
  Guide: "How the rules and the money work",
  Achievements: "Milestones earned in this save",
  About: "Version, what's new, credits and data sources",
  Save: "Save, load and quit",
  Live: "What's on now around the league, the latest stories and the auto-play controls",
  Games: "Every game of the season: watch any of them live or play by play, or read the box score",
  Storylines: "Alerts for upsets, records, milestones, trades, coaching changes and the playoffs",
  Clubs: "Any club's season: record, results, staff, owner and leading players",
  Recaps: "Each finished season in one page: champion, awards, leaders and surprises",
  "Real vs. ours": "This league's seasons beside the real NFL's: champions, records and playoff fields",
};

export function groupOf(s: Screen): NavGroup {
  return activeNav().find((g) => g.pages.includes(s)) ?? (NAV as readonly NavGroup[]).find((g) => g.pages.includes(s)) ?? (SPECTATOR_NAV as readonly NavGroup[]).find((g) => g.pages.includes(s))!;
}

export function pageLabel(s: Screen): string {
  return PAGE_LABEL[s] ?? s;
}

// ---- Rooms: each sidebar group has a look of its own ----

/** The room a sidebar group is drawn as: its palette, type and header picture (styles/rooms/*.css, assets/art). */
export type Room = "desk" | "team" | "building" | "draft" | "office" | "league" | "game" | "booth";

export const ROOM: Record<string, Room> = {
  watch: "booth",
  around: "league",
  story: "league",
  home: "desk",
  team: "team",
  moves: "building",
  draft: "draft",
  office: "office",
  league: "league",
  game: "game",
};

/** The place each room stands for, shown small above a page's title. */
export const ROOM_PLACE: Record<Room, string> = {
  desk: "The owner's desk",
  team: "The film room",
  building: "The cap office",
  draft: "The war room",
  office: "The boardroom",
  league: "Around the league",
  game: "The manual",
  booth: "The broadcast booth",
};

export function roomOf(s: Screen): Room {
  return ROOM[groupOf(s).id];
}

/** Pages with a header picture of their own instead of their room's (assets/art/<name>.webp). */
export const PAGE_ART: Partial<Record<Screen, string>> = {
  Media: "press",
  History: "archive",
  Owners: "chamber",
  // The broadcast booth looks out over the stadium on the title screen.
  Live: "title",
  Games: "league",
  Storylines: "press",
  Clubs: "chamber",
  Recaps: "archive",
  "Real vs. ours": "archive",
};

/** A page's title in its header, where it says more than the sidebar name. */
export const PAGE_TITLE: Partial<Record<Screen, string>> = {
  Football: "Football overview",
  Cap: "Salary cap",
  College: "College football",
  Scouting: "College scouting",
  Owner: "Owner's office",
  Agreements: "Agreements and archive",
  Legal: "Compliance and legal",
  League: "League scoreboard",
  Guide: "Owner's guide",
  About: "About the game",
  Live: "Live around the league",
  Games: "Every game",
  "Real vs. ours": "This league against real history",
};
