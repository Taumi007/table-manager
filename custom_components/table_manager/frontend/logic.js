// Pure logic without DOM: dates, free tables, suggestions. Tested with "node --test tests/".
export const p2 = (n) => String(n).padStart(2, "0");
export const hm = (m) => p2(Math.floor(m / 60) % 24) + ":" + p2(m % 60);
export const iso = (d) => d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate());
export const dt = (s) => { const [a, b, c] = s.split("-").map(Number); return new Date(a, b - 1, c); };
export const add = (s, n) => { const d = dt(s); d.setDate(d.getDate() + n); return iso(d); };
export const WD = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];
export const WL = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];
export const MO = ["Jänner", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
export const dn = (s) => { const d = dt(s); return `${WD[d.getDay()]} ${p2(d.getDate())}.${p2(d.getMonth() + 1)}.`; };
export const dl = (s, year = true) => { const d = dt(s); return `${WL[d.getDay()]}, ${d.getDate()}. ${MO[d.getMonth()]}${year ? " " + d.getFullYear() : ""}`; };
export const EVENING = 960;

/** Date and minute of the day in the time zone of Home Assistant. */
export function nowIn(zone, at = new Date()) {
  try {
    const f = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(at).map((x) => [x.type, x.value]));
    return { d: `${f.year}-${f.month}-${f.day}`, m: +f.hour * 60 + +f.minute };
  } catch (e) { return { d: iso(at), m: at.getHours() * 60 + at.getMinutes() }; }
}

/** Only a day was typed: the next month in which this day is still ahead. */
export function nextDay(day, today) {
  const n = +day, t = dt(today);
  if (!n || n > 31) return null;
  for (let i = 0; i < 14; i++) {
    const d = new Date(t.getFullYear(), t.getMonth() + i, n);
    if (d.getDate() === n && iso(d) >= today) return { mon: d.getMonth(), yr: d.getFullYear() };
  }
  return null;
}
/** Day and month typed: this year, or next year if that is already over. */
export function yearFor(day, mon, today) {
  const y = dt(today).getFullYear();
  return day && iso(new Date(y, mon, +day)) < today ? y + 1 : y;
}
/** "7" -> 19:00, "730" -> 19:30, "12" -> 12:00. Before 10 the evening is meant, unless it is open in the morning. */
export function parseTime(s, open = []) {
  if (!s) return null;
  const h = +(s.length <= 2 ? s : s.slice(0, -2)), m = s.length <= 2 ? 0 : +s.slice(-2);
  if (h > 23 || m > 59) return null;
  const t = h * 60 + m, inside = (x) => open.some(([a, z]) => x >= a && x < z);
  return h < 10 && s[0] !== "0" && !inside(t) ? t + 720 : t;
}

export const active = (r) => r.st === "res" || r.st === "here";
const digits = (s) => String(s || "").replace(/\D/g, "");
/** Same number, written with or without country code. */
export const samePhone = (a, b) => { const x = digits(a), y = digits(b); return x.length > 5 && y.length > 5 && (x === y || (x.length > 8 && y.length > 8 && x.slice(-9) === y.slice(-9))); };

const dayDiff = (a, b) => Math.round((dt(a) - dt(b)) / 864e5) * 1440;

/** Questions about configuration + reservations. */
export class Book {
  constructor(cfg, res, hours) { this.cfg = cfg; this.res = res; this.hours = hours || { days: {} }; this.byId = new Map(cfg.tables.map((t) => [t.id, t])); }
  table(id) { return this.byId.get(id); }
  room(id) { return this.cfg.rooms.find((r) => r.id === id); }
  area(id) { return this.cfg.areas.find((a) => a.id === id); }
  open(d) { return this.hours.days[d]?.iv || []; }
  note(d) { return this.hours.days[d]?.note || ""; }
  /** opening hours are only known for the coming year */
  known(d) { const k = Object.keys(this.hours.days); return k.length > 0 && d <= k.reduce((a, b) => (a > b ? a : b)); }
  place(t) { if (!t) return ""; const a = t.area && this.area(t.area); return (this.room(t.room)?.name || "") + (a ? " · " + a.name : ""); }
  places(ids) {
    const l = ids.map((i) => this.table(i)).filter(Boolean), same = new Set(l.map((t) => t.room + "/" + t.area)).size === 1;
    if (!l.length) return "";
    return same ? this.place(l[0]) : [...new Set(l.map((t) => this.room(t.room)?.name))].join(", ");
  }
  names(ids) { return ids.map((i) => this.table(i)?.n || "?").join(" + "); }
  stay(p) { const l = this.cfg.dur; return (l.find((x) => p <= x[0]) || l[l.length - 1])[1]; }

  /** reservations of a table which overlap [a, b) on day d (also from the evening before) */
  overlapping(id, d, a, b, ex) {
    const buf = this.cfg.buf;
    return this.res.filter((r) => {
      if (r.id === ex || !active(r) || !r.t.includes(id)) return false;
      const s = r.m + (r.d === d ? 0 : dayDiff(r.d, d));
      return s < b + buf && s + r.dur + buf > a;
    });
  }
  free(id, d, a, b, p, ex) {
    const t = this.table(id), o = this.overlapping(id, d, a, b, ex);
    return t.shape === "seats" ? !o.length || o.reduce((s, r) => s + r.p, 0) + p <= t.seats : !o.length;
  }
  /** minute at which the first of the tables is needed again */
  until(ids, d, m, ex) {
    const n = this.res.filter((r) => r.id !== ex && active(r) && r.d === d && r.m >= m && r.t.some((i) => ids.includes(i) && this.table(i)?.shape !== "seats")).map((r) => r.m);
    return n.length ? Math.min(...n) - this.cfg.buf : null;
  }
  /** seats of tables put together; a stored combination may have its own number */
  seats(ids) {
    const sum = ids.reduce((n, i) => n + (this.table(i)?.seats || 0), 0);
    if (ids.length < 2) return sum;
    const key = [...ids].sort().join();
    const c = this.cfg.combos.find((x) => x.max && x.t.length === ids.length && [...x.t].sort().join() === key);
    return c ? c.max : sum;
  }
  /** all single tables and stored combinations (chains: every part of neighbours) */
  sets() {
    const out = this.cfg.tables.map((t) => ({ ids: [t.id] })), seen = new Set();
    for (const c of this.cfg.combos) {
      const parts = [];
      if (c.all) parts.push(c.t);
      else for (let i = 0; i < c.t.length; i++) for (let j = i + 2; j <= c.t.length; j++) parts.push(c.t.slice(i, j));
      for (const ids of parts) {
        const key = [...ids].sort().join();
        if (!seen.has(key)) { seen.add(key); out.push({ ids, name: c.name && ids.length === c.t.length ? c.name : "" }); }
      }
    }
    return out;
  }
  /** Free tables, best first. opt: {round, wholeRoom, ex} */
  candidates(d, m, dur, p, opt = {}) {
    const { cfg } = this;
    const list = opt.wholeRoom
      ? cfg.rooms.map((r) => ({ ids: cfg.tables.filter((t) => t.room === r.id).map((t) => t.id), name: r.name + " (ganzer Raum)", whole: true }))
      : this.sets();
    const out = [];
    for (const c of list) {
      if (!c.ids.length) continue;
      const ts = c.ids.map((i) => this.table(i)), cap = c.whole ? ts.reduce((n, t) => n + t.seats, 0) : this.seats(c.ids);
      if (cap < p || ts.some((t) => !this.room(t.room).on)) continue;
      if (opt.round && !c.whole && ts.some((t) => t.shape !== "round")) continue;
      // offer a table that is needed again later, too, if at least 45 minutes remain
      if (!c.ids.every((i) => this.free(i, d, m, m + Math.min(dur, 45), p, opt.ex))) continue;
      const u = this.until(c.ids, d, m, opt.ex), short = u !== null && u < m + dur;
      const pos = Math.max(...ts.map((t) => { const i = cfg.prio.findIndex((x) => x[0] === (t.area || t.room)); return i < 0 ? 12 : i; }));
      const auto = c.whole || ts.every((t) => cfg.prio.find((x) => x[0] === (t.area || t.room))?.[1] !== false);
      out.push({ ...c, cap, until: u, short, auto, cost: pos * 4 + (cap - p) * 3 + (c.ids.length - 1) * 6 + (short ? 60 : 0) + (auto ? 0 : 200) });
    }
    return out.sort((a, b) => a.cost - b.cost);
  }
  /**
   * Tap on a table in the plan. A tapped table replaces the suggestion or a single table that is large enough,
   * otherwise it is added to the group; a second tap removes it.
   */
  toggle(sel, id, p, manual) {
    const cur = sel || [];
    if (manual && cur.includes(id)) return cur.filter((x) => x !== id);
    if (!manual || !cur.length || (cur.length === 1 && this.seats(cur) >= p)) return [id];
    return [...cur, id];
  }
  /** are the tables stored as combinable? */
  combinable(ids) {
    if (ids.length < 2) return true;
    const key = [...ids].sort().join();
    return this.sets().some((s) => s.ids.length === ids.length && [...s.ids].sort().join() === key);
  }
  /** opening check: null | {level: "error"|"warn", text, next?} */
  check(d, m, now) {
    const o = this.open(d);
    if (this.known(d) && !o.length) {
      let n = d;
      for (let i = 0; i < 60 && !this.open(n).length; i++) n = add(n, 1);
      return { level: "error", text: `${dn(d)} ist geschlossen.`, next: this.open(n).length ? n : null };
    }
    if (m === null || m === undefined) return null;
    if (d < now.d || (d === now.d && m < now.m - 15)) return { level: "error", text: `${hm(m)} Uhr ist heute schon vorbei.` };
    if (!o.length) return null;
    const iv = o.find(([a, z]) => m >= a && m < z);
    if (!iv) return { level: "error", text: `${hm(m)} Uhr liegt außerhalb der Öffnungszeiten (${o.map(([a, z]) => `${hm(a)} bis ${hm(z)}`).join(" und ")}).` };
    if (iv[1] - m < 60) return { level: "warn", text: `Nur ${iv[1] - m} Minuten bis zum Schließen (${hm(iv[1])}).` };
    return null;
  }
  state(r, now) { return r.st === "res" && r.d === now.d && r.m + 15 < now.m ? "late" : r.st; }
}
