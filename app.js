import { TEAMS, scheduleUrl, scoreboardUrl, standingsUrl, summarize, game, divisionTable, record, ordinal } from "./logic.js";

const $ = id => document.getElementById(id);
const LIVE_EVERY = 30e3, IDLE_EVERY = 10 * 60e3;
let cache = {};
try { cache = JSON.parse(localStorage.getItem("gd-cache") || "{}"); } catch {}
let timer = null;

const getJSON = async url => { const r = await fetch(url, { cache: "no-store" }); if (!r.ok) throw new Error(r.status); return r.json(); };

async function load(t) {
  const [sched, stand] = await Promise.all([getJSON(scheduleUrl(t)), getJSON(standingsUrl(t)).catch(() => null)]);
  const sum = summarize(sched.events, t.abbr);
  sum.off = sched.season?.type === 4; // offseason: standings are last season's
  // The schedule feed lags during games; the scoreboard has the live score.
  const g = sum.live || sum.next;
  if (g && !g.tbd && Date.parse(g.date) - Date.now() < 15 * 60e3) {
    const board = await getJSON(scoreboardUrl(t)).catch(() => null);
    const ev = board?.events?.find(e => e.id === g.id);
    if (ev) {
      const fresh = game(ev, t.abbr);
      if (fresh.state === "in") { sum.live = fresh; if (sum.next?.id === fresh.id) sum.next = null; }
      if (fresh.state === "post") { sum.last = fresh; sum.live = null; if (sum.next?.id === fresh.id) sum.next = null; }
    }
  }
  return { sum, div: stand ? divisionTable(stand, t.abbr) : cache[t.key]?.div || null, at: Date.now() };
}

const dayFmt = new Intl.DateTimeFormat([], { weekday: "short", month: "short", day: "numeric" });
const timeFmt = new Intl.DateTimeFormat([], { hour: "numeric", minute: "2-digit" });
function when(g) {
  const d = new Date(g.date);
  if (g.tbd) return new Intl.DateTimeFormat([], { weekday: "short", month: "short", day: "numeric", timeZone: "America/New_York" }).format(d) + " · time TBD";
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const diff = Math.round((new Date(d).setHours(0, 0, 0, 0) - today) / 864e5);
  const day = diff === 0 ? "Today" : diff === 1 ? "Tomorrow" : dayFmt.format(d);
  return day + " · " + timeFmt.format(d);
}
const vs = g => (g.home ? "vs " : "at ") + g.opp;
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

function card(t, data) {
  const c = el("section", "card"); c.style.setProperty("--team", t.color); c.style.setProperty("--accent", t.accent);
  const head = el("div", "head");
  head.append(el("h2", null, t.name));
  const me = data?.div?.rows[data.div.place - 1];
  if (me) head.append(el("div", "rec", record(me) + " · " + ordinal(data.div.place) + " in " + data.div.name.replace("National League", "NL").replace("American League", "AL") + (data.sum.off ? " (last season)" : "")));
  c.append(head);
  if (!data) { c.append(el("p", "dim", "Couldn't load yet.")); return c; }
  const { live, next, last } = data.sum;
  if (live) {
    const b = el("div", "live");
    b.append(el("div", "tag", "● LIVE · " + live.detail));
    const sc = el("div", "score");
    sc.append(el("span", null, t.name + " " + live.us), el("span", "dim", " – "), el("span", null, live.them + " " + live.opp));
    b.append(sc);
    if (live.tv) b.append(el("div", "dim", live.tv));
    c.append(b);
  }
  if (next) {
    const b = el("div", "row");
    b.append(el("div", "lbl", "Next"), el("div", "big", vs(next)), el("div", null, when(next) + (next.tv ? " · " + next.tv : "")));
    c.append(b);
  }
  if (last) {
    const b = el("div", "row");
    const res = last.won ? "W" : last.lost ? "L" : "T";
    const r = el("div", "big"); r.append(el("span", "res " + res, res), document.createTextNode(" " + last.us + "–" + last.them + " " + vs(last)));
    b.append(el("div", "lbl", "Last"), r, el("div", "dim", dayFmt.format(new Date(last.date))));
    c.append(b);
  }
  if (data.div) {
    const d = el("details"); d.append(el("summary", null, data.div.name + " standings"));
    const tb = el("table"); const hr = el("tr"); ["", "W-L", "GB"].forEach(h => hr.append(el("th", null, h))); tb.append(hr);
    data.div.rows.forEach(r => { const tr = el("tr", r.abbr === t.abbr ? "me" : ""); tr.append(el("td", null, r.name), el("td", null, record(r)), el("td", null, r.gb)); tb.append(tr); });
    d.append(tb); c.append(d);
  }
  return c;
}

// Live games first, then whoever plays soonest; a team with nothing scheduled goes last.
const sortKey = d => !d ? 9e15 : d.sum.live ? 0 : d.sum.next ? Date.parse(d.sum.next.date) : 8e15;

function render(offline) {
  const list = TEAMS.map(t => [t, cache[t.key]]).sort((a, b) => sortKey(a[1]) - sortKey(b[1]));
  $("cards").replaceChildren(...list.map(([t, d]) => card(t, d)));
  const at = Math.min(...TEAMS.map(t => cache[t.key]?.at || 0));
  $("updated").textContent = (offline ? "No connection. Showing " : "Updated ") + (at ? timeFmt.format(new Date(at)) : "never");
}

async function refresh() {
  clearTimeout(timer);
  $("refresh").disabled = true;
  const results = await Promise.allSettled(TEAMS.map(load));
  results.forEach((r, i) => { if (r.status === "fulfilled") cache[TEAMS[i].key] = r.value; });
  try { localStorage.setItem("gd-cache", JSON.stringify(cache)); } catch {}
  render(results.every(r => r.status === "rejected"));
  $("refresh").disabled = false;
  const anyLive = TEAMS.some(t => cache[t.key]?.sum.live);
  if (document.visibilityState === "visible") timer = setTimeout(refresh, anyLive ? LIVE_EVERY : IDLE_EVERY);
}

$("refresh").onclick = refresh;
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") refresh(); else clearTimeout(timer); });
render(false);
refresh();
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
