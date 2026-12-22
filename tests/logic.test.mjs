import test from "node:test";
import assert from "node:assert/strict";
import { Book, nextDay, yearFor, parseTime, samePhone, nowIn } from "../custom_components/table_manager/frontend/logic.js";
import { parseWeek } from "../custom_components/table_manager/frontend/view-settings.js";

const table = (id, seats, area = "a1", shape = "rect") => ({ id, n: id.slice(1), room: "r1", area, shape, seats, x: 0, y: 0, rot: false });
const cfg = { rooms: [{ id: "r1", name: "R", on: true }], areas: [{ id: "a1", room: "r1", name: "A" }, { id: "a2", room: "r1", name: "B" }], tables: [table("t1", 2), table("t2", 4), table("t3", 4), table("t4", 4), table("t5", 5, "a2", "seats")], combos: [{ t: ["t2", "t3", "t4"], max: 14, all: false, name: "" }], prio: [["a1", true], ["a2", false]], dur: [[2, 105], [4, 120], [999, 180]], buf: 0 };
const D = "2030-01-10", hours = { days: { [D]: { iv: [[690, 840], [1020, 1320]], note: "" }, "2030-01-12": { iv: [[690, 840]], note: "" } } };
const r = (id, t, m, p = 2, dur = 120) => ({ id, d: D, m, dur, p, name: id, tel: "", t, st: "res", w: [], note: "" });
const book = (res = []) => new Book(cfg, res, hours);

test("day, month and year", () => {
  assert.deepEqual(nextDay("3", "2026-12-22"), { mon: 0, yr: 2027 });
  assert.deepEqual(nextDay("22", "2026-12-22"), { mon: 11, yr: 2026 });
  assert.deepEqual(nextDay("31", "2027-02-01"), { mon: 2, yr: 2027 });
  assert.equal(yearFor("3", 0, "2026-12-22"), 2027);
  assert.equal(nowIn("Europe/Vienna", new Date("2026-12-22T23:30:00Z")).d, "2026-12-23");
});
test("time", () => {
  assert.equal(parseTime("7"), 1140); assert.equal(parseTime("730"), 1170); assert.equal(parseTime("12"), 720);
  assert.equal(parseTime("1830"), 1110); assert.equal(parseTime("2570"), null);
  assert.equal(parseTime("8", [[420, 660]]), 480);
});
test("suggestions", () => {
  assert.deepEqual(book().candidates(D, 1140, 105, 2)[0].ids, ["t1"]);
  assert.deepEqual(book([r("x", ["t1"], 1140)]).candidates(D, 1140, 105, 2)[0].ids, ["t2"]);
  assert.deepEqual(book().candidates(D, 1140, 180, 7)[0].ids, ["t2", "t3"]);
  assert.deepEqual(book().candidates(D, 1140, 180, 13)[0].ids, ["t2", "t3", "t4"]);
  assert.equal(book().candidates(D, 1140, 180, 15).length, 0);
  assert.equal(book([r("x", ["t1"], 1230)]).candidates(D, 1140, 105, 2).find((c) => c.ids[0] === "t1").short, true);
  assert.equal(book().candidates(D, 1140, 105, 2).at(-1).ids[0], "t5"); // only on request
});
test("group by tapping", () => {
  const b = book();
  let s = b.toggle(["t1"], "t2", 10, false); assert.deepEqual(s, ["t2"]); // replaces the suggestion
  s = b.toggle(s, "t3", 10, true); assert.equal(b.seats(s), 8);
  s = b.toggle(s, "t1", 10, true); assert.equal(b.seats(s), 10); assert.equal(b.combinable(s), false);
  s = b.toggle(s, "t1", 10, true); assert.deepEqual(s, ["t2", "t3"]);
  assert.equal(b.seats(["t4", "t2", "t3"]), 14);
  assert.deepEqual(b.toggle(["t2"], "t3", 3, true), ["t3"]); // one table is enough: change it
});
test("shared seats", () => {
  const b = book([r("x", ["t5"], 1140, 3)]);
  assert.equal(b.free("t5", D, 1140, 1200, 2), true); assert.equal(b.free("t5", D, 1140, 1200, 3), false);
});
test("opening hours", () => {
  const now = { d: "2030-01-09", m: 600 };
  assert.equal(book().check(D, 1140, now), null);
  assert.equal(book().check(D, 930, now).level, "error");
  assert.equal(book().check(D, 1290, now).level, "warn");
  assert.equal(book().check("2030-01-11", 1140, now).next, "2030-01-12");
  assert.equal(book().check("2031-01-11", 1140, now), null); // unknown
  assert.deepEqual(parseWeek("11:30-14, 17-1"), [[690, 840], [1020, 1500]]);
  assert.deepEqual(parseWeek(""), []); assert.equal(parseWeek("abends"), null);
});
test("phone numbers", () => {
  assert.equal(samePhone("+43 660 0000000", "0660/0000000"), true);
  assert.equal(samePhone("", ""), false);
});
