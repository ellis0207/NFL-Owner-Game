// The game's version, what changed in it, and where its facts come from. The
// About page, the title screen and the one-time "what's new" notice read this.

export const VERSION = "1.9";
export const RELEASED = "2026-11-30";

/** What changed in this version, in the words the About page and the title screen show. */
export const WHATS_NEW: { title: string; text: string }[] = [
  { title: "Full camps in every historical start", text: "A historical start now opens training camp with every club at the limit of its day: 80 players before 2011 and 90 since, instead of the 53 on the Week 1 lists. Clubs fill out with that summer's real street free agents on minimum deals, then made-up undrafted rookies, so the cut to 53 is a real cut again and the practice squad and the street have bodies for the season." },
  { title: "Players used like the real league", text: "Practice squad players called up for a game now dress and play, and every special teams unit reaches the bottom of the game-day roster, so about 46 players a side see the field each week and a club uses about 70 players over a season, eight or nine of them for a game or two, as real clubs did in 2023 and 2024." },
  { title: "A real trade deadline", text: "CPU clubs now budget for the whole season: the practice squad, the last spots on the 53 and the players signed when starters go on injured reserve all count once the season starts, so clubs keep room back in the spring and restructure at the cutdown. Before, most clubs ran over the cap all season and nobody could take on a player in October. Contenders now pay for the playoff run, settle for a smaller edge at the deadline and send a backup's salary back when the money doesn't fit, so the last weeks before the deadline bring a run of deals. A club that only just got under the cap on the new league year no longer signs a camp body that puts it back over." },
  { title: "Every player on the field", text: "Special teams now use the whole game-day roster: return units, the field goal and extra point team and the block team each have their own players, so about 45 players a side see the field each week, as in the league, and backups build up snaps you can read on their pages." },
  { title: "Historical clubs spend like real ones", text: "A historical start now opens camp with each club near the cap the way real clubs were: deals the archive cut short after a release run their real length, veterans the archive had no deal for get one priced for their season, and each club carries the dead money it had when camp opened (modeled, since the open data has no per-club figure). Clubs no longer carry a third of the cap into the next league year, free agents cost more in a league with money to spend, and clubs flush with room sign depth and extend their starters earlier. Saves started before keep the books they began with." },
  { title: "Quarterbacks and far-off picks priced like the real market", text: "A good starting quarterback now costs what a top pick does, and a contender won't move one for a future first; a backup is no longer worth a first to a club with a weak starter. Picks two drafts away are worth about a round less than next year's, a player traded in during camp or the season needs time to learn the playbook, and clubs with cap room take on salary more easily. Early historical starts trade at about the modern rate." },
  { title: "Trades front offices would make", text: "CPU clubs no longer offer a starter for one of your backups. In camp and the season a team has to fill a traded starter's snaps from its own bench, so clubs trade from depth; a contract that runs rich later counts only as much as cutting the player would; values follow the era's cap; rookies are judged mostly by where they were drafted until there's tape on them; and nobody misreads a ten-year veteran. Every call to your office has to pass the league's eye test, swaps pair players of about the same standing, and no club swaps away its starting quarterback." },
  { title: "Steadier CPU rosters", text: "Cap casualties cut in February no longer bounce from club to club on waivers, emergency signings stay a couple of weeks instead of being cut when the starter heals, spring rosters stop at four quarterbacks, and every club has a kicker, punter and snapper on its offseason roster." },
  { title: "Start as far back as 1980", text: "The 1980s: the Raiders in Oakland until 1982, the Colts in Baltimore until 1984 and the Cardinals in St. Louis until 1988, with each move played out. Ten clubs make the playoffs, the 1982 strike cuts the season to nine games and a 16-club tournament, and the 1987 strike costs a week before replacement games. The USFL comes and goes on the wire, free agents can't really move until Plan B in 1989, and real draft classes go back to 1981. 1990s starts now use the players' real ids and score like their era." },
  { title: "Start as far back as 1990, before the cap", text: "The last years with no salary cap: each owner sets his own payroll under the league's ceiling, and from 1990 to 1992 Plan B free agency lets every club protect 37 players while the rest whose deals are up sign anywhere. 1993 brings true free agency and the franchise tag, and the cap arrives in 1994, when clubs have to cut down to it. The Cardinals play in Phoenix, there's no two-point try, a replay official watches from the booth in 1990-91, and real draft classes go back to 1991." },
  { title: "Games that score like their era", text: "A historical start now plays like its season: about 20 points a team a game in the 1990s and early 2000s, rising to today's 23 by 2011, with sacks at each season's real rate. Settings > Scoring switches an old league to today's scoring. Old rosters sit on the same scale as today's, so a 1990s starter plays like a starter, and CPU clubs no longer run short of cash in early seasons." },
  { title: "Seasons grouped by era", text: "New game lists the seasons by era: today, the 2020 and 2011 deals, the 32 clubs before the wage scale, the 31 clubs before Houston, and the first years of the cap." },
  { title: "Start as far back as 1994", text: "The first years of the salary cap: the Rams and Raiders in Los Angeles, the Oilers in Houston, Carolina and Jacksonville opening in 1995, the Browns moving to Baltimore and the new Browns arriving in 1999. Every call on the field stands until replay returns in 1999. Real draft classes from 1995; defenders and kickers from the 1990s are rated from their real careers." },
  { title: "Start in 1999, 2000 or 2001", text: "The league before Houston: 31 clubs in six divisions, the Browns back in Cleveland, Seattle in the AFC West and at Husky Stadium, and the real draft classes from 2000. Houston's Texans open in February 2002 with Dom Capers, Charley Casserly and an expansion draft, and the league realigns into eight divisions of four. Stadiums go by the names they had each season." },
  { title: "Fairer ratings before 2012", text: "Rookies in the 2000s no longer rate above the league's veterans: before snap counts existed, the game reads how much each player was used from his stats, and every club's estimated deals fit under its cap." },
  { title: "Start as far back as 2002", text: "New game now offers every season from 2002, with that year's real rosters, schedule, stadiums, head coaches and cap, each player's real career back to 1999, the records as they stood, and the real draft classes from 2002 on. The 2000s play by their own rules: sudden-death overtime, 45 active on game day, small practice squads, big rookie deals before the wage scale, the uncapped 2010 year and the 2011 lockout." },
  { title: "Stats that hold for a decade", text: "Draft classes now turn out like real ones: first-rounders mostly become starters, day-three picks rarely do, and busts fade. Each position stays on the league's own scale, so 1,000-yard seasons, big sack years and league leaders look like NFL ones ten seasons in. Expanded leagues also schedule and reload reliably." },
  { title: "A quieter inbox", text: "Routine roster moves, practice-squad calls and medical follow-ups now come in the GM's weekly report and the Monday staff notes, so the inbox holds what needs you." },
  { title: "One look, front to back", text: "The title screen, new-game setup, owner's guide and sim overlay match the rest of the game, and phone layouts no longer break words." },
  { title: "A first hour that teaches itself", text: "The tutorial runs 22 lessons, now covering the hourly clock, live games, home-game prices, the locker room and the Stadium Lab. A new game gets a \"Your first season\" card on Today." },
  { title: "Long careers hold up", text: "Players' bodies and craft age the way real ones do, so sacks and interceptions stay at NFL levels for years. CPU extensions have to fit the next two caps, and an owner who keeps signings to themselves gets a free-agency plan to approve." },
  { title: "Sound and game feel", text: "Finals and achievements arrive as notices with a sound. The field view has a crowd and a whistle, and a season recap opens after the Super Bowl. The header has a mute button, and Settings has Off, Low and Full." },
  { title: "Lighter and faster", text: "The page is half its old size because the league's data ships compressed. Seasons sim a little faster, and saves grow more slowly." },
];

/** Where the real league comes from. Each line names the source and what the game takes from it. */
export const SOURCES: { name: string; what: string }[] = [
  { name: "nflverse", what: "Open NFL data: 2026 rosters, player bios and draft history, contracts (gathered from OverTheCap), the schedule, combine testing, weekly player stats since 1999 and snap counts. Historical starts from 1990 to 2025 come from the same files (season rosters before 2002; before about 1992 many players there have no id, so the game gives them one from name and birth date); contracts the archive lacks before about 2011 are estimated by the game." },
  { name: "FiveThirtyEight", what: "Game dates and results before 1999 (the NFL Elo game file): the 1990-1998 schedules and the early starts' waiver orders." },
  { name: "Pro Football Reference", what: "Season passing, rushing and receiving totals from 1987 to 1998, from the yearly tables kept in the open fantasydatapros/data repository on GitHub." },
  { name: "OverTheCap", what: "Contract details, and each club's 2026 cap space, dead money and adjusted cap (a snapshot from October 27, 2026)." },
  { name: "Pro Football Reference", what: "Career totals, Pro Bowls, first-team All-Pros and Hall of Fame status for every drafted player since 1980, by way of nflverse's draft table." },
  { name: "Pro Football Hall of Fame", what: "Every class from 1963 to 2026 and its enshrinees, plus hand-compiled careers for the people the draft table doesn't reach." },
  { name: "Wikipedia", what: "The 2026 FBS conferences and head coaches, and gaps in the historical record." },
  { name: "Team and venue sites, press coverage", what: "Each club's 2026 coaches, coordinators and general manager; stadium capacities, parking and leases." },
  { name: "OpenStreetMap contributors", what: "The outlines of the land around each stadium in the Stadium Lab and on the Grounds page (© OpenStreetMap contributors, ODbL)." },
];

/** What the game makes up. They're labeled in the code, and listed here so nobody takes them for real. */
export const MADE_UP = [
  "Hidden player, coach and executive ratings, read from real stats and reputations. The owner never sees them.",
  "Agents, reporters, outlets, the Huddle social platform and its accounts.",
  "The commissioner, committee members, minority partners, sponsors' contacts, investors and executives.",
  "Future draft prospects and recruits beyond the real classes, generated coaches, trainers and scouts.",
  "Everything that happens after camps open in July 2026.",
  "In historical starts: most contracts before about 2011 (priced from each player's standing, draft slot and the cap), coordinators, general managers and the preseason schedule; kickoff times before 2000; before 1999, expected points and target counts estimated from box scores; before 2002, the camp rosters are rebuilt from the season's roster; before 1994, the payroll ceiling, the owners' budgets, minimum salaries and practice-squad pay (approximate).",
];

export const BUILT_WITH = [
  { name: "React", what: "the pages" },
  { name: "three.js", what: "the 3D players on the field view" },
  { name: "Blender", what: "the room pictures, the player models and their moves" },
  { name: "Web Audio", what: "every sound, made in the browser" },
  { name: "Vite and Vitest", what: "the build and the tests" },
  { name: "Stadium Lab", what: "Ellis's 3D stadium designer, built into the game" },
  { name: "Claude Code", what: "written with Anthropic's coding agent" },
];
