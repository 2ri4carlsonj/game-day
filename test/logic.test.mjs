import { test } from "node:test";
import assert from "node:assert/strict";
import { TEAMS, scheduleUrl, standingsUrl, summarize, divisionTable, record, ordinal } from "../logic.js";

test("ordinal", () => {
  assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21, 22].map(ordinal), ["1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st", "22nd"]);
});

test("summarize picks live, next and last", () => {
  const ev = (id, date, state, us, them, win) => ({ id, date, competitions: [{ status: { type: { state, shortDetail: state } },
    competitors: [{ homeAway: "home", team: { abbreviation: "CHI", shortDisplayName: "Bears" }, score: { displayValue: us }, winner: win },
                  { homeAway: "away", team: { abbreviation: "GB", shortDisplayName: "Packers" }, score: { displayValue: them }, winner: !win }] }] });
  const s = summarize([ev("3", "2026-12-20T18:00Z", "pre"), ev("1", "2026-12-06T18:00Z", "post", "27", "9", true), ev("2", "2026-12-13T18:00Z", "in", "7", "3")], "CHI");
  assert.equal(s.live.id, "2"); assert.equal(s.next.id, "3"); assert.equal(s.last.id, "1");
  assert.equal(s.last.won, true); assert.equal(s.last.us, "27"); assert.equal(s.next.opp, "Packers"); assert.equal(s.next.home, true);
});

// Live check against ESPN, so a change in their data shows up here first.
for (const t of TEAMS) {
  test(`ESPN data still has what the app needs: ${t.name}`, async () => {
    const sched = await (await fetch(scheduleUrl(t))).json();
    const s = summarize(sched.events, t.abbr);
    assert.ok(s.next || s.last, "has a next or last game");
    const g = s.next || s.last;
    assert.ok(g.opp && g.date);
    const div = divisionTable(await (await fetch(standingsUrl(t))).json(), t.abbr);
    assert.ok(div && div.place >= 1 && div.rows.length >= 4, "division table found");
    console.log(`  ${t.name}: ${record(div.rows[div.place - 1])}, ${ordinal(div.place)} in ${div.name}; next: ${s.next ? s.next.date + " vs " + s.next.opp + " " + s.next.tv : "none"}`);
  });
}
