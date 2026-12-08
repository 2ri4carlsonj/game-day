// Pure data helpers (no DOM), shared by the app and the tests.
export const TEAMS = [
  { key: "bears", name: "Bears", path: "football/nfl", abbr: "CHI", color: "#0b162a", accent: "#c83803" },
  { key: "bucks", name: "Bucks", path: "basketball/nba", abbr: "MIL", color: "#00471b", accent: "#eee1c6" },
  { key: "cubs", name: "Cubs", path: "baseball/mlb", abbr: "CHC", color: "#0e3386", accent: "#cc3433" },
];
const API = "https://site.api.espn.com/apis";
export const scheduleUrl = t => `${API}/site/v2/sports/${t.path}/teams/${t.abbr.toLowerCase()}/schedule`;
export const scoreboardUrl = t => `${API}/site/v2/sports/${t.path}/scoreboard`;
export const standingsUrl = t => `${API}/v2/sports/${t.path}/standings?level=3`;

const num = s => (s && typeof s === "object" ? s.displayValue : s) ?? "";

// One game from the team's point of view.
export function game(event, abbr) {
  const c = event.competitions[0];
  const us = c.competitors.find(x => x.team.abbreviation === abbr);
  const them = c.competitors.find(x => x !== us);
  const st = c.status.type;
  return {
    id: event.id,
    date: event.date,
    tbd: c.timeValid === false, // start time not set yet (e.g. next season)
    state: st.state, // "pre" | "in" | "post"
    detail: st.shortDetail || st.detail || "",
    home: us.homeAway === "home",
    opp: them.team.shortDisplayName || them.team.displayName,
    oppAbbr: them.team.abbreviation,
    us: num(us.score), them: num(them.score),
    won: us.winner === true, lost: them.winner === true,
    tv: [...new Set((c.broadcasts || []).map(b => b.media?.shortName || b.names?.[0]).filter(Boolean))].join(", "),
  };
}

// Pick the live game, the next game and the last finished game from a schedule.
export function summarize(events, abbr) {
  const games = events.map(e => game(e, abbr)).sort((a, b) => a.date.localeCompare(b.date));
  return {
    live: games.find(g => g.state === "in") || null,
    next: games.find(g => g.state === "pre") || null,
    last: games.filter(g => g.state === "post").pop() || null,
  };
}

// The team's division table, best record first.
export function divisionTable(standings, abbr) {
  let found = null;
  (function walk(n) {
    const entries = n.standings?.entries;
    if (entries?.some(e => e.team.abbreviation === abbr)) found = { name: n.name, entries };
    (n.children || []).forEach(walk);
  })(standings);
  if (!found) return null;
  const stat = (e, k) => e.stats.find(s => s.name === k);
  const rows = found.entries.map(e => ({
    abbr: e.team.abbreviation,
    name: e.team.shortDisplayName || e.team.abbreviation,
    w: +(stat(e, "wins")?.value ?? 0), l: +(stat(e, "losses")?.value ?? 0), t: +(stat(e, "ties")?.value ?? 0),
    pct: +(stat(e, "winPercent")?.value ?? 0),
    gb: stat(e, "gamesBehind")?.displayValue ?? "",
    streak: stat(e, "streak")?.displayValue ?? "",
  })).sort((a, b) => b.pct - a.pct || b.w - a.w);
  return { name: found.name, rows, place: rows.findIndex(r => r.abbr === abbr) + 1 };
}

export const record = r => r.w + "-" + r.l + (r.t ? "-" + r.t : "");
export const ordinal = n => n + (["th", "st", "nd", "rd"][(n % 100 - 20) % 10] || ["th", "st", "nd", "rd"][n % 100] || "th");
