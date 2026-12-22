// Quick entry of a reservation.
import { esc, I, chip, dur } from "./util.js";
import { plan } from "./plan.js";
import { active, add, dl, dn, dt, hm, iso, nextDay, p2, parseTime, yearFor, MO, WL } from "./logic.js";

const ROUND = "Runder Tisch", WHOLE = "Ganzer Raum"; // these two influence the suggestion
const NEXT = { day: "time", mon: "time", time: "pers", pers: "name", name: "tel" };
const VIEW_KEY = "table_manager_view";

export function startBooking(p, o = {}) {
  let view = "list";
  try { view = localStorage.getItem(VIEW_KEY) || view; } catch (e) { /* private mode */ }
  p.$("#to").innerHTML = "";
  p.root.activeElement?.blur(); // otherwise Enter would press the button behind again
  p.B = { f: "day", day: "", mon: null, yr: null, mt: "", tm: "", m: null, pt: "", p: null, name: "", tel: "", dur: null, w: [], note: "", t: null, man: false, off: 0, view, zone: null, sys: false, ex: null, fresh: true, ...o };
  if (o.d) setDay(p.B, o.d);
  if (p.B.m !== null) p.B.tm = hm(p.B.m).replace(":", "");
  const tel = !p.B.ex && !p.B.tel && p.caller();
  if (tel) { p.B.tel = tel; p.B.call = true; }
  if (p.B.t?.length) p.B.zone = zoneOf(p, p.B.t);
  p.drawBooking();
}
const setDay = (b, s) => { const d = dt(s); b.day = p2(d.getDate()); b.mon = d.getMonth(); b.yr = d.getFullYear(); };
const dayOf = (b) => { if (!+b.day || b.mon === null) return null; const d = new Date(b.yr, b.mon, +b.day); return d.getDate() === +b.day ? iso(d) : null; };
const zoneOf = (p, ids) => { const t = ids.map((i) => p.book.table(i)), one = (k) => new Set(t.map((x) => x[k])).size === 1; return one("area") && t[0].area ? t[0].area : one("room") ? t[0].room : null; };

function go(p, f) { p.B.f = f; p.B.fresh = true; p.B.mt = ""; p.drawBooking(); }

/** One key of the pads or of a keyboard: digit, letter, "<" (delete), "E" (enter). */
export function press(p, k) {
  const b = p.B, now = p.now;
  if (k === "E") return b.f === "tel" ? store(p) : go(p, NEXT[b.f]);
  const edit = (s, max) => { if (k === "<") return b.fresh ? "" : s.slice(0, -1); return ((b.fresh ? "" : s) + k).slice(0, max); };
  if (b.f === "day") {
    b.day = edit(b.day, 2); b.man = false;
    if (+b.day > 31) b.day = k;
    const n = nextDay(b.day, now.d);
    b.mon = n ? n.mon : null; b.yr = n ? n.yr : null; b.fresh = false;
    if (k !== "<" && n && (b.day.length === 2 || +b.day > 3)) return go(p, "time");
  } else if (b.f === "mon") {
    b.mt = edit(b.mt, 2); b.man = false; b.fresh = false;
    const m = +b.mt;
    if (m >= 1 && m <= 12) { b.mon = m - 1; b.yr = yearFor(b.day, m - 1, now.d); }
    if (k !== "<" && m && (b.mt.length === 2 || m > 1)) return go(p, "time");
  } else if (b.f === "time") {
    b.tm = edit(b.tm, 4); b.man = false; b.fresh = false;
    b.m = parseTime(b.tm, p.book.open(dayOf(b) || now.d));
    if (k !== "<" && b.m !== null && (b.tm.length === 4 || (b.tm.length === 3 && +b.tm[0] > 2))) return go(p, "pers");
  } else if (b.f === "pers") { b.pt = edit(b.pt, 3); b.fresh = false; b.man = false; b.p = +b.pt || null; }
  else if (b.f === "tel") b.tel = k === "<" ? b.tel.slice(0, -1) : (b.tel + k).slice(0, 40);
  else if (b.f === "name") b.name = k === "<" ? b.name.slice(0, -1) : (b.name + ((!b.name || /[ -]$/.test(b.name)) && k !== "ß" ? k.toUpperCase() : k.toLowerCase())).slice(0, 100);
  p.drawBooking();
}

// ------------------------------------------------------------------ state of the entry
function calc(p) {
  const b = p.B, d = dayOf(b), len = b.dur || p.book.stay(b.p || 2), ready = !!(d && b.m !== null && b.p);
  const list = ready ? p.book.candidates(d, b.m, len, b.p, { round: b.w.includes(ROUND), wholeRoom: b.w.includes(WHOLE), ex: b.ex }) : [];
  if (!b.man) b.t = list[0]?.ids || null;
  const sel = (b.t || []).filter((i) => p.book.table(i)), whole = b.w.includes(WHOLE);
  // a table that is needed again later is booked for a shorter time
  const until = ready && sel.length ? p.book.until(sel, d, b.m, b.ex) : null, end = until !== null && until < b.m + len ? until : null;
  const blocked = ready ? sel.filter((i) => !isFree(p, i, d, b.m, len)) : [];
  return { b, d, len, ready, list, sel, seats: whole ? sel.reduce((n, i) => n + p.book.table(i).seats, 0) : p.book.seats(sel), end, blocked, check: d ? p.book.check(d, b.m, p.now) : null };
}
function isFree(p, id, d, m, len) {
  const t = p.book.table(id), b = p.B;
  return p.book.room(t.room).on && p.book.free(id, d, m, m + Math.min(len, 45), Math.min(b.p || 1, t.seats), b.ex);
}

// ------------------------------------------------------------------ left side
function month(p, c, o) {
  const t = dt(p.now.d), a = new Date(t.getFullYear(), t.getMonth() + o, 1), n = new Date(a.getFullYear(), a.getMonth() + 1, 0).getDate(), { off } = p.B;
  let h = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"].map((x) => `<i>${x}</i>`).join("") + "<span></span>".repeat((a.getDay() + 6) % 7);
  for (let i = 1; i <= n; i++) {
    const d = iso(new Date(a.getFullYear(), a.getMonth(), i)), g = p.R.filter((r) => r.d === d && active(r)).reduce((s, r) => s + r.p, 0), shut = p.book.known(d) && d >= p.now.d && !p.book.open(d).length;
    h += `<button data-a="bday" data-v="${d}" ${d < p.now.d ? "disabled" : ""} class="${d === c.d ? "on" : ""} ${shut ? "zu" : ""} ${d === p.now.d ? "td" : ""} ${g ? "ld" : ""}" style="--l:${Math.min(26, 4 + g / 3)}px" aria-label="${dl(d)}${shut ? ", geschlossen" : ""}">${i}</button>`;
  }
  return `<div><div class="ct">${o === off ? `<button class="b" data-a="bmonth" data-v="-1" aria-label="Monat zurück" ${off ? "" : "disabled"}>${I("l")}</button>` : "<span></span>"}<span>${MO[a.getMonth()]} ${a.getFullYear()}</span>${o === off + 1 ? `<button class="b" data-a="bmonth" data-v="1" aria-label="Monat vor">${I("r")}</button>` : "<span></span>"}</div><div class="cal">${h}</div></div>`;
}
function times(p, c) {
  const { b } = c, d = c.d || p.now.d, open = p.book.open(d);
  if (!open.length) return `<h3>Uhrzeit</h3><p class="mut">${p.book.known(d) ? "An diesem Tag ist geschlossen." : "Für diesen Tag sind keine Öffnungszeiten bekannt."} Die Uhrzeit lässt sich am Nummernblock trotzdem eingeben.</p>`;
  const day = p.R.filter((r) => r.d === d && active(r) && r.id !== b.ex);
  return open.map(([a, z]) => {
    const stepBy = z - a > 200 ? 30 : 15, first = Math.ceil(a / stepBy) * stepBy, l = [];
    for (let m = first; m <= z - 30; m += stepBy) l.push(m);
    return `<h3>${hm(a)} bis ${hm(z)}</h3><div class="slots">${l.map((m) => { const g = day.filter((r) => r.m <= m && r.m + r.dur > m).reduce((s, r) => s + r.p, 0); return `<button class="b ${b.m === m ? "on" : ""}" data-a="btime" data-v="${m}" ${d === p.now.d && m < p.now.m - 15 ? "disabled" : ""}>${hm(m)}<small>${g} Gäste</small></button>`; }).join("")}</div>`;
  }).join("") + '<p class="sm mut">Am Nummernblock: „7“ und Weiter ergibt 19:00, „730“ ergibt 19:30.</p>';
}
const extras = (p, c) => `<div class="row" style="margin-bottom:9px"><span class="gr">Dauer</span><span class="st"><button data-a="bdur" data-v="-15" aria-label="kürzer">−</button><b class="num">${dur(c.len)}</b><button data-a="bdur" data-v="15" aria-label="länger">+</button></span></div><div class="wi">${[...p.C.wishes.filter((w) => w !== ROUND && w !== WHOLE), ROUND, WHOLE].map((w) => chip("bwish", w, c.b.w.includes(w), esc(w))).join("")}</div>`;
const note = (b) => `<label class="fl" style="margin:14px 0 0">Notiz<input id="bnote" maxlength="500" value="${esc(b.note)}" placeholder="z. B. Allergien, eigene Torte"></label>`;
function chooser(p, c) {
  const { b } = c;
  if (b.f === "day" || b.f === "mon") return `<div class="cals">${month(p, c, b.off)}${month(p, c, b.off + 1)}</div>`;
  if (b.f === "time") return times(p, c);
  if (b.f === "pers") return `<h3>Personen</h3><div class="slots">${Array.from({ length: 20 }, (_, i) => i + 1).map((n) => `<button class="b ${b.p === n ? "on" : ""}" data-a="bpers" data-v="${n}">${n}</button>`).join("")}</div>`;
  const g = b.call && !b.name && p.guest(b.tel), name = b.f === "name";
  return `<div class="row" style="margin-bottom:10px">${g ? `<button class="b p" data-a="bguest" data-v="${esc(g.name)}">Anrufer: ${esc(g.name)}</button>` : `<h3 style="margin:0">${name ? "Name" : "Telefon (optional)"}</h3>`}<span class="gr"></span><button class="b" data-a="bsys">${b.sys ? "Eigene Tastatur" : "Gerätetastatur"}</button></div>${b.sys ? `<input id="sys" type="${name ? "text" : "tel"}" autocomplete="off" autocapitalize="words" maxlength="${name ? 100 : 40}" style="width:100%;margin-bottom:12px" aria-label="${name ? "Name" : "Telefon"}" value="${esc(name ? b.name : b.tel)}">` : ""}${name || b.sys ? extras(p, c) : ""}${note(b)}`;
}
const numpad = (b) => `<div class="pad">${[7, 8, 9, "<", 4, 5, 6, "n", 1, 2, 3, "E", 0].map((k) => (k === "<" ? `<button data-a="k" data-v="<" aria-label="Löschen">${I("del")}</button>` : k === "E" ? `<button class="en" data-a="k" data-v="E">${b.f === "tel" ? "Fertig" : "Weiter"}</button>` : k === "n" ? `<button data-a="bback" aria-label="Feld zurück">${I("l")}</button>` : `<button class="${k === 0 ? (b.f === "time" ? "z" : "z w3") : ""}" data-a="k" data-v="${k}">${k}</button>`)).join("")}${b.f === "time" ? '<button data-a="k00" style="font-size:18px">:00</button>' : ""}</div>`;
function letters(b) {
  const up = !b.name || /[ -]$/.test(b.name), K = (k) => `<button data-a="k" data-v="${k}">${up && k !== "ß" ? k.toUpperCase() : k}</button>`;
  return `<div class="qw"><div>${[..."qwertzuiopü"].map(K).join("")}</div><div>${[..."asdfghjklöä"].map(K).join("")}</div><div>${[..."yxcvbnmß-"].map(K).join("")}<button class="w" data-a="k" data-v="<" aria-label="Löschen">${I("del")}</button></div><div><button class="w" data-a="bback">Zurück</button><button class="sp" data-a="k" data-v=" ">Leerzeichen</button><button class="en" data-a="k" data-v="E">Weiter</button></div></div>`;
}

// ------------------------------------------------------------------ right side
function counter(p, c) {
  const { b, sel, seats } = c, left = Math.max(0, b.p - seats), full = !left && sel.length;
  const dots = b.p <= 40 ? `<div class="dots" aria-hidden="true">${Array.from({ length: b.p }, (_, i) => `<i class="${i < seats ? "on" : ""}"></i>`).join("")}</div>` : "";
  const hint = !sel.length ? "Tische antippen, bis alle Platz haben" : left ? `noch ${left} ${left === 1 ? "Person" : "Personen"} ohne Platz` : c.end !== null ? `nur frei bis ${hm(c.end)}` : p.book.combinable(sel) || b.w.includes(WHOLE) ? "alle haben Platz" : "alle haben Platz, aber nicht als kombinierbar hinterlegt";
  return `<div class="cnt ${full ? "full" : ""}" role="status"><div class="top"><b class="num">${Math.min(seats, b.p)} von ${b.p}</b><span>${sel.length ? `Tisch ${esc(sel.length > 5 ? sel.length + " Tische" : p.book.names(sel))}` : ""}</span><span class="sm">${hint}</span></div>${dots}</div>`;
}
function tables(p, c) {
  const { b, sel, list, d, len } = c, key = [...sel].sort().join();
  const free = (t) => isFree(p, t.id, d, b.m, len);
  if (b.view === "plan") {
    const state = (t) => [sel.includes(t.id) ? "pick" : free(t) ? "" : "no", t.seats + " Pl."];
    const n = (f) => { const k = p.C.tables.filter((t) => f(t) && free(t)).length; return k ? `${k} frei` : "belegt"; };
    const zones = (id) => { const inside = (t) => (p.book.area(id) ? t.area === id : t.room === id); return { text: n(inside), loose: n((t) => t.room === id && !t.area), has: sel.some((i) => { const t = p.book.table(i); return p.book.area(id) ? t.area === id : t.room === id && !t.area; }) }; };
    const z = b.zone && (p.book.area(b.zone) || p.book.room(b.zone)) ? b.zone : null, name = z && (p.book.area(z)?.name || p.book.room(z).name);
    return `<div class="pv">${z ? `<div class="row"><button class="b" data-a="zone" data-v="">${I("l")}Alle Bereiche</button><b>${esc(name)}</b><span class="mut sm">${zones(z).text}</span></div>` : '<span class="mut sm">Bereich antippen, um seine Tische groß zu sehen</span>'}${plan(p.book, z ? { state, zone: z } : { state, zones, width: p.classList.contains("one") ? p.clientWidth - 24 : p.clientWidth * 0.46 })}</div>`;
  }
  const item = (x, first) => `<button class="t ${first ? "sg" : ""} ${[...x.ids].sort().join() === key ? "on" : ""}" data-a="pick" data-v="${esc(x.ids.join())}"><b>${esc(x.name || p.book.names(x.ids))}</b><span>${first ? '<span class="tag">Vorschlag</span><br>' : ""}${esc(p.book.places(x.ids))}${x.short ? `<br><span style="color:var(--warn)">nur frei bis ${hm(x.until)}</span>` : ""}</span><span>${x.cap} Plätze</span></button>`;
  return `<div class="ls">${list.length ? list.slice(0, 30).map((x, i) => item(x, !i)).join("") : other(p, c)}</div>`;
}
function other(p, c) {
  const { b, d, len } = c, l = [];
  for (let k = 15; k <= 150 && l.length < 4; k += 15) for (const m of [b.m - k, b.m + k]) if (p.book.open(d).some(([a, z]) => m >= a && m < z - 45) && !(d === p.now.d && m < p.now.m) && p.book.candidates(d, m, len, b.p, { round: b.w.includes(ROUND), wholeRoom: b.w.includes(WHOLE), ex: b.ex }).some((x) => !x.short)) l.push(m);
  return `<p>Kein passender Tisch frei. Im <b>Plan</b> lassen sich mehrere Tische zu einer Gruppe antippen.</p>${l.length ? `<p>Andere Zeiten mit freiem Tisch:</p><div class="wi">${l.sort((a, z) => a - z).map((m) => `<button class="b" style="font-size:18px" data-a="btime" data-v="${m}">${hm(m)}</button>`).join("")}</div>` : ""}`;
}

export function booking(p) {
  const c = calc(p), { b, d, ready, sel, check, blocked } = c, left = ready ? Math.max(0, b.p - c.seats) : 0;
  const field = (k, label, v, ph) => `<button class="f ${b.f === k ? "on" : ""}" data-a="bfield" data-v="${k}"><small>${label}</small><b class="${v ? "" : "ph"}">${v ? esc(v) : ph}</b></button>`;
  const missing = [!d && "Datum", b.m === null && "Uhrzeit", !b.p && "Personenzahl"].filter(Boolean);
  const names = sel.length > 4 ? sel.length + " Tische" : "Tisch " + p.book.names(sel);
  const label = !ready || !sel.length ? "Reservieren" : `${check?.level === "error" || left ? "Trotzdem " : ""}${b.ex ? "speichern" : "reservieren"} · ${names}${b.name.trim() ? "" : " (Name fehlt)"}`;
  return `<div id="bk" role="dialog" aria-label="Reservierung erfassen"><header><button class="ib" data-a="bclose" aria-label="Schließen">${I("x")}</button><h1>${b.ex ? "Reservierung ändern" : "Neue Reservierung"}</h1><span class="gr"></span><button class="new" data-a="bday" data-v="${p.now.d}">Heute</button><button class="new" data-a="bday" data-v="${add(p.now.d, 1)}">Morgen</button></header>
<div class="fs"><div class="f dt ${b.f === "day" || b.f === "mon" ? "on" : ""}"><button data-a="bfield" data-v="day" class="${b.f === "day" ? "on" : ""}"><small>Tag</small><b class="${b.day ? "" : "ph"}">${b.day || "TT"}.</b></button><button data-a="bfield" data-v="mon" class="${b.f === "mon" ? "on" : ""}"><small>Monat</small><b class="${b.mon === null ? "ph" : ""}">${b.mon === null ? "MM" : p2(b.mon + 1)}.</b></button><span class="wd">${d ? `${WL[dt(d).getDay()]}<br>${b.yr}` : b.day && b.mon !== null ? "gibt es nicht" : ""}</span></div>
${field("time", "Uhrzeit", b.m !== null ? hm(b.m) : b.tm, "--:--")}${field("pers", "Personen", b.p, "?")}${field("name", "Name", b.name, "Name")}${field("tel", b.call && b.tel ? "Telefon · vom Anruf" : "Telefon", b.tel, "optional")}</div>
<div class="bg"><div class="lf"><div class="card ch">${chooser(p, c)}</div>${b.sys && (b.f === "name" || b.f === "tel") ? "" : b.f === "name" ? letters(b) : `<div class="kb">${numpad(b)}<div class="card" style="padding:10px;overflow:auto;max-height:234px">${extras(p, c)}</div></div>`}</div>
<div class="rt">${check ? `<div class="al ${check.level === "error" ? "e" : ""}">${esc(check.text)}${check.next ? `<br><button class="b" data-a="bday" data-v="${check.next}">Nächster offener Tag: ${dn(check.next)}</button>` : ""}</div>` : ""}
${ready ? `<div class="row"><h3 class="gr" style="margin:0">Tische · ${dn(d)} ${hm(b.m)}</h3>${chip("bview", "list", b.view === "list", "Liste")}${chip("bview", "plan", b.view === "plan", "Plan")}</div>${blocked.length ? `<div class="al">Tisch ${esc(p.book.names(blocked))} ist zu dieser Zeit nicht frei.</div>` : ""}${counter(p, c)}${tables(p, c)}` : `<div class="card" style="flex:1"><h3>Freie Tische</h3><p class="mut">Noch offen: ${missing.join(", ")}. Danach erscheint hier der Vorschlag.</p></div>`}
<button class="b p sv" data-a="bstore" ${ready && sel.length && !blocked.length && b.name.trim() && !b.saving ? "" : "disabled"}>${esc(label[0].toUpperCase() + label.slice(1))}</button></div></div></div>`;
}

async function store(p) {
  const c = calc(p), { b, d } = c, missing = [!d && "Datum", b.m === null && "Uhrzeit", !b.p && "Personen", !b.name.trim() && "Name", c.ready && !c.sel.length && "Tisch"].filter(Boolean);
  if (missing.length) return p.toast("Bitte noch ausfüllen: " + missing.join(", "));
  if (c.blocked.length) return p.toast(`Tisch ${p.book.names(c.blocked)} ist nicht frei`);
  if (b.saving) return;
  const old = b.ex && p.R.find((r) => r.id === b.ex), len = c.end !== null ? Math.max(15, c.end - b.m) : c.len;
  const res = { ...(old || { st: "res" }), d, m: b.m, dur: len, p: b.p, name: b.name.trim(), tel: b.tel.trim(), t: c.sel, w: b.w, note: b.note.trim() };
  b.saving = true;
  p.drawBooking();
  try {
    const [saved] = await p.ws("save", { reservations: [res] });
    if (p.B === b) p.B = null;
    if (b.call && p.call) { p.call = null; p.ws("clear_call").catch(() => {}); }
    p.S.d = d;
    const ahead = Math.round((dt(d) - dt(p.now.d)) / 864e5);
    if (ahead >= p.S.days) p.S.days = Math.min(90, ahead + 7);
    p.draw();
    p.scrollToDay(d);
    p.toast(`${saved.name}, ${saved.p} Pers., ${dn(d)} ${hm(saved.m)}, Tisch ${p.book.names(saved.t)}`, () => (old ? p.ws("save", { reservations: [old] }) : p.ws("delete", { reservation_id: saved.id })).catch((e) => p.toast(e.message)));
  } catch (e) { b.saving = false; p.drawBooking(); p.toast(e.message || "Nicht gespeichert"); }
}

/** one column: bring the plan completely into view */
function showPlan(p) { if (p.classList.contains("one")) p.$(".bg").scrollTop = p.$(".rt").offsetTop - p.$(".bg").offsetTop; }

export const bookingActions = {
  bclose(p) { p.B = null; p.draw(); },
  bfield(p, v) { go(p, v); },
  k(p, v) { press(p, v); },
  k00(p) { press(p, "0"); if (p.B?.f === "time") press(p, "0"); },
  bback(p) { const l = ["day", "time", "pers", "name", "tel"]; go(p, l[Math.max(0, l.indexOf(p.B.f) - 1)]); },
  bmonth(p, v) { p.B.off = Math.max(0, p.B.off + +v); p.drawBooking(); },
  bday(p, v) { const b = p.B; setDay(b, v); if (!b.ex) b.man = false; go(p, b.m === null ? "time" : !b.p ? "pers" : b.name ? b.f : "name"); },
  btime(p, v) { const b = p.B; b.m = +v; b.tm = hm(b.m).replace(":", ""); if (!b.ex) b.man = false; go(p, !b.p ? "pers" : b.name ? b.f : "name"); },
  bpers(p, v) { const b = p.B; b.p = +v; b.pt = v; if (!b.man || !b.t || p.book.seats(b.t) < b.p) b.man = false; go(p, b.name ? b.f : "name"); },
  bdur(p, v) { const b = p.B; b.dur = Math.min(720, Math.max(15, (b.dur || p.book.stay(b.p || 2)) + +v)); p.drawBooking(); },
  bwish(p, v) { const b = p.B; b.w = b.w.includes(v) ? b.w.filter((x) => x !== v) : [...b.w, v]; if (v === ROUND || v === WHOLE) b.man = false; p.drawBooking(); },
  bview(p, v) { p.B.view = v; try { localStorage.setItem(VIEW_KEY, v); } catch (e) { /* private mode */ } p.drawBooking(); if (v === "plan") showPlan(p); },
  zone(p, v) { p.B.zone = v || null; p.drawBooking(); showPlan(p); },
  pick(p, v) { p.B.t = v.split(","); p.B.man = true; p.drawBooking(); },
  pickTable(p, id) {
    const b = p.B, c = calc(p), t = p.book.table(id);
    if (!c.sel.includes(id) && !isFree(p, id, c.d, b.m, c.len)) { const o = p.book.overlapping(id, c.d, b.m, b.m + 45, b.ex)[0]; return p.toast(o ? `Tisch ${t.n} ist belegt: ${o.name}, ${hm(o.m)}` : `Tisch ${t.n} ist nicht buchbar`); }
    b.t = p.book.toggle(b.t, id, b.p, b.man); b.man = true;
    p.drawBooking();
  },
  bsys(p) { p.B.sys = !p.B.sys; p.drawBooking(); },
  bguest(p, v) { p.B.name = v; p.drawBooking(); },
  bstore(p) { store(p); },
};
