// Settings (admins).
import { esc, I, step, dur } from "./util.js";
import { hm } from "./logic.js";

const VERSION = decodeURIComponent(new URL(".", import.meta.url).pathname.split("/").filter(Boolean).pop() || "");
const SECTIONS = [
  ["rooms", "Räume und Tische", "Saison, Grundriss"], ["combos", "Kombinationen", "Tische zusammenstellen"], ["prio", "Vorschläge", "Bevorzugte Bereiche"],
  ["booking", "Reservieren", "Dauer, Puffer, Wünsche"], ["hours", "Öffnungszeiten", "Kalender oder eigene Zeiten"], ["call", "Anrufer", "Telefonanlage"], ["receipt", "Bondrucker", "Schichtliste auf Bon"], ["data", "Daten", "Export, Import, Datenschutz"],
];
const DEMO = "+43 660 0000000";
const DAYS = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"];
const keyName = (p, k) => { const a = p.book.area(k), r = p.book.room(k); return a ? `${p.book.room(a.room).name} · ${a.name}` : r ? r.name + (p.C.areas.some((x) => x.room === k) ? " · ohne Bereich" : "") : k; };
const used = (p) => p.C.prio.filter(([k]) => p.C.tables.some((t) => (t.area || t.room) === k));
const week = (l) => l.map(([a, z]) => `${hm(a)}-${hm(z)}`).join(", ");
/** "11:30-14, 17-22:00" -> [[690, 840], [1020, 1320]]; null if not readable */
export function parseWeek(s) {
  if (!s.trim()) return [];
  const out = [];
  for (const part of s.split(/[,;]/)) {
    const m = part.trim().match(/^(\d{1,2})(?:[:.](\d{2}))?\s*(?:-|–|bis)\s*(\d{1,2})(?:[:.](\d{2}))?$/);
    if (!m) return null;
    const a = +m[1] * 60 + +(m[2] || 0);
    let z = +m[3] * 60 + +(m[4] || 0);
    if (a >= 1440 || z > 1440) return null;
    if (z <= a) z += 1440; // past midnight
    out.push([a, z]);
  }
  return out.sort((x, y) => x[0] - y[0]);
}

export function settings(p) {
  const { C } = p, pr = used(p), h = C.hours, cals = Object.keys(p.hass.states).filter((e) => e.startsWith("calendar.")).sort();
  if (h.calendar && !cals.includes(h.calendar)) cals.unshift(h.calendar);
  if (!p.hook) { p.hook = { path: "", last: null }; p.ws("webhook").then((r) => { p.hook = r; p.softDraw(); }).catch(() => {}); }
  const opt = (v, t, on) => `<option value="${esc(v)}" ${on ? "selected" : ""}>${esc(t)}</option>`;
  const pages = {
    prio: () => `<div class="card"><h2>Bevorzugte Bereiche</h2><p class="sm mut">Von oben nach unten vorgeschlagen. Ohne Haken: nur auf Wunsch, nie automatisch.</p>${pr.map(([k, on], i) => `<div class="li"><input type="checkbox" data-s="prio" data-v="${esc(k)}" ${on ? "checked" : ""} aria-label="${esc(keyName(p, k))} automatisch vorschlagen"><span class="gr">${esc(keyName(p, k))}</span><button class="b" data-a="sprio" data-v="${esc(k)}" data-n="-1" aria-label="nach oben" ${i ? "" : "disabled"}>${I("up")}</button><button class="b" data-a="sprio" data-v="${esc(k)}" data-n="1" aria-label="nach unten" ${i < pr.length - 1 ? "" : "disabled"}>${I("dn")}</button></div>`).join("")}</div>`,
    hours: () => `<div class="card"><h2>Öffnungszeiten</h2><label class="fl">Quelle<select data-s="hmode">${opt("calendar", "Kalender aus Home Assistant", h.mode === "calendar")}${opt("manual", "Eigene Zeiten", h.mode === "manual")}</select></label>${h.mode === "calendar" ? `<label class="fl">Kalender<select data-s="hcal">${opt("", "Bitte wählen", !h.calendar)}${cals.map((c) => opt(c, `${p.hass.states[c]?.attributes.friendly_name || c}`, c === h.calendar)).join("")}</select></label><p class="sm mut">Jeder Termin im Kalender gilt als geöffnet, Tage ohne Termin als geschlossen.</p>` : DAYS.map((d, i) => `<label class="li"><span style="width:110px">${d}</span><input class="gr" data-s="week" data-i="${i}" value="${esc(week(h.week[i]))}" placeholder="geschlossen"></label>`).join("") + '<p class="sm mut">Beispiel: 11:30-14:00, 17:00-22:00. Leer bedeutet geschlossen.</p>'}${p.H.error ? `<div class="al">${esc(p.H.error)}</div>` : ""}</div>`,
    booking: () => `<div class="card"><h2>Aufenthaltsdauer</h2><p class="sm mut">Vorgabe je Gruppengröße, bei jeder Reservierung änderbar.</p>${C.dur.map(([n, m], i) => `<div class="li"><span class="gr">${i === C.dur.length - 1 ? `ab ${(C.dur[i - 1]?.[0] || 0) + 1}` : `${(C.dur[i - 1]?.[0] || 0) + 1} bis ${n}`} Personen</span>${step("sdur", dur(m), `data-i="${i}"`)}</div>`).join("")}<div class="li"><span class="gr">Puffer zwischen zwei Gästen</span>${step("sbuf", C.buf + " min")}</div></div><div class="card"><h2>Wünsche</h2><label class="fl">Auswahl beim Reservieren, mit Komma getrennt<input data-s="wishes" value="${esc(C.wishes.join(", "))}"></label></div>`,
    rooms: () => `<div class="card"><h2>Räume und Saison</h2>${C.rooms.map((r) => `<label class="li"><input type="checkbox" data-s="room" data-v="${esc(r.id)}" ${r.on ? "checked" : ""}><span class="gr">${esc(r.name)}</span><span class="sm mut">${C.tables.filter((t) => t.room === r.id).length} Tische · ${C.tables.filter((t) => t.room === r.id).reduce((s, t) => s + t.seats, 0)} Plätze</span></label>`).join("")}<div class="row" style="margin-top:10px"><button class="b" data-a="sedit">${I("ed")}Tische im Grundriss bearbeiten</button></div></div>`,
    combos: () => `<div class="card"><h2>Kombinationen</h2><p class="sm mut">Nachbartische werden im Grundriss verbunden. Hier lässt sich die Personenzahl anpassen, wenn alle zusammenstehen.</p>${C.combos.map((c, i) => `<div class="li"><span class="gr"><b>${esc(p.book.names(c.t))}</b>${c.name ? " · " + esc(c.name) : ""}<br><span class="sm mut">${c.all ? "nur alle zusammen" : "beliebige Nachbarn"}</span></span>${step("scombo", (c.max || p.book.seats(c.t)) + " P", `data-i="${i}"`)}<button class="b" data-a="scdel" data-v="${i}" aria-label="Kombination löschen">${I("bin")}</button></div>`).join("")}<div class="row" style="margin-top:10px"><button class="b" data-a="scnew">${I("plus")}Tafel aus bestimmten Tischen</button></div></div>`,
    call: () => `<div class="card"><h2>Anrufer erkennen</h2><p class="sm mut">Die Telefonanlage meldet die Nummer des Anrufers an diese Adresse (JSON, Formular oder URL-Parameter, nur aus dem lokalen Netz):</p><div class="url">${p.hook.path ? esc(location.origin + p.hook.path) : "…"}</div><div class="li" style="border:0;margin-top:8px"><span class="gr">Nummer übernehmen, wenn der Anruf höchstens so alt ist</span>${step("scall", C.call.minutes + " min")}</div><label class="fl">Feld mit der Nummer (leer: automatisch erkennen)<input data-s="field" value="${esc(C.call.field)}" placeholder="z. B. caller.number"></label><label class="fl">Nur Anrufe an diese Nummern (mit Komma getrennt, leer: alle)<input data-s="dialed" inputmode="tel" value="${esc((C.call.dialed || []).join(", "))}" placeholder="z. B. +43 5552 000000"></label><p class="sm mut">Verglichen wird mit der angerufenen Nummer (bei UniFi Talk <b>dialed_number</b>). Interne Gespräche an andere Nummern werden dann ignoriert.</p><div class="row" style="margin-bottom:8px"><h3 class="gr" style="margin:0">Zuletzt empfangen</h3><button class="b" data-a="shook">Aktualisieren</button></div><pre class="raw">${p.hook.last ? esc(p.hook.last) : "Noch nichts"}</pre>${p.hook.last && p.hook.ignored ? '<div class="al">Nicht übernommen: Die angerufene Nummer steht nicht in der Liste.</div>' : ""}</div>${simulator(p)}`,
    receipt: () => `<div class="card"><h2>Bondrucker</h2><p class="sm mut">Für Bondrucker im Netzwerk mit ESC/POS, zum Beispiel Epson TM-T88. Ist ein Drucker eingetragen, erscheint der Bon im Tab „Druck“.</p><label class="fl">IP-Adresse oder Name des Druckers<input data-s="rhost" value="${esc(C.receipt.host)}" placeholder="z. B. 192.168.1.50" autocapitalize="off" autocorrect="off" spellcheck="false"></label><label class="fl">Port (üblich: 9100)<input data-s="rport" inputmode="numeric" value="${C.receipt.port}"></label><label class="fl">Papier<select data-s="rcols">${opt(42, "80 mm, 42 Zeichen (Epson TM-T88)", C.receipt.cols === 42)}${opt(48, "80 mm, 48 Zeichen", C.receipt.cols === 48)}${opt(32, "58 mm, 32 Zeichen", C.receipt.cols === 32)}</select></label><label class="fl">Sortiert nach<select data-s="rorder">${opt("time", "Uhrzeit", C.receipt.order === "time")}${opt("table", "Tisch", C.receipt.order === "table")}</select></label><label class="li"><input type="checkbox" data-s="rtel" ${C.receipt.tel ? "checked" : ""}><span class="gr">Telefonnummern aufdrucken</span></label><div class="row" style="margin-top:10px"><button class="b" data-a="rtest" ${C.receipt.host && !p.S.rbusy ? "" : "disabled"}>${I("pr")}${p.S.rbusy ? "Wird gedruckt …" : "Testbon drucken"}</button></div></div><div class="card"><h2>Automatisch drucken</h2><div class="li" style="border:0"><span class="gr">Vor Beginn jeder Schicht</span>${step("rauto", C.receipt.auto ? C.receipt.auto + " min" : "Aus")}</div><p class="sm mut">Die Schichten ergeben sich aus den Öffnungszeiten. Ist der Drucker nicht erreichbar, erscheint eine Benachrichtigung in Home Assistant, und es wird bis zum Beginn der Schicht weiter versucht.</p></div>`,
    data: () => `<div class="card"><h2>Export und Import</h2><p class="sm mut">Reservierungen enthalten Namen und Telefonnummern.</p><div class="row"><button class="b" data-a="sexp" data-v="config">Tische exportieren</button><button class="b" data-a="sexp" data-v="all">Alles exportieren</button><button class="b" data-a="simp">Importieren</button><input id="file" type="file" accept=".json,application/json" data-s="file" hidden></div></div><div class="card"><h2>Datenschutz</h2><div class="li" style="border:0"><span class="gr">Vergangene Reservierungen löschen nach</span>${step("skeep", C.keep_days + " Tagen")}</div></div>`,
  };
  const cur = pages[p.S.se] ? p.S.se : "rooms";
  return `<div class="se"><div class="sn" role="tablist" aria-label="Einstellungen">${SECTIONS.map(([k, t, sub]) => `<button role="tab" data-a="stab" data-v="${k}" aria-selected="${k === cur}" class="${k === cur ? "on" : ""}"><b>${t}</b><small>${sub}</small></button>`).join("")}<small class="ver">Table Manager ${VERSION}</small></div><div class="sb" role="tabpanel">${pages[cur]()}</div></div>`;
}

/** Test call: sends the same messages to the webhook as a UniFi Talk console. */
function simulator(p) {
  const s = (p.S.sim ||= { tel: DEMO, id: "", msg: "" }), seen = new Set(), known = [];
  for (const r of p.R.filter((r) => r.tel && r.st === "res" && r.d >= p.now.d).sort((a, b) => (a.d === b.d ? a.m - b.m : a.d < b.d ? -1 : 1))) if (!seen.has(r.tel) && known.length < 4) { seen.add(r.tel); known.push(r); }
  const pick = (tel, t) => `<button class="c ${s.tel === tel ? "on" : ""}" data-a="simnr" data-v="${esc(tel)}" aria-pressed="${s.tel === tel}" ${s.id ? "disabled" : ""}>${t}</button>`;
  return `<div class="card"><h2>Testanruf</h2><p class="sm mut">Schickt einen Anruf wie UniFi Talk an die Adresse oben. Er erscheint auf allen Geräten, auf denen das Panel offen ist.</p><label class="fl">Nummer des Anrufers<input id="simtel" type="tel" data-s="sim" value="${esc(s.tel)}" ${s.id ? "disabled" : ""}></label><div class="wi" style="margin-bottom:12px">${pick(DEMO, "Demo-Nummer")}${known.map((r) => pick(r.tel, `${esc(r.name)} · mit Reservierung`)).join("")}</div>${known.length ? "" : '<p class="sm mut">Für die Meldung mit Reservierung zuerst eine Reservierung mit der Demo-Nummer als Telefon anlegen.</p>'}<div class="sim"><button class="b g" data-a="simcall" ${s.id || !p.hook.path ? "disabled" : ""}>${I("tel")}Anrufen</button><button class="b d" data-a="simend" ${s.id ? "" : "disabled"}>Auflegen</button><span class="gr" role="status">${esc(s.msg)}</span></div></div>`;
}
async function simulate(p, event) {
  const s = p.S.sim;
  const r = await fetch(p.hook.path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ event, call_id: s.id, direction: "in", caller_number: s.tel, caller_name: "Testanruf", dialed_number: p.C.call.dialed?.[0] || "", timestamp: Date.now() }) });
  if (!r.ok) throw new Error(`Home Assistant antwortet mit Fehler ${r.status}`);
}

export function settingsChange(p, el) {
  const v = el.value, k = el.dataset.s;
  if (k === "prio") p.config((C) => { C.prio.find((x) => x[0] === el.dataset.v)[1] = el.checked; });
  if (k === "room") p.config((C) => { C.rooms.find((r) => r.id === el.dataset.v).on = el.checked; });
  if (k === "hmode") p.config((C) => { C.hours.mode = v; });
  if (k === "hcal") p.config((C) => { C.hours.calendar = v; });
  if (k === "wishes") p.config((C) => { C.wishes = [...new Set(v.split(",").map((x) => x.trim().slice(0, 60)).filter(Boolean))].slice(0, 30); });
  if (k === "field") p.config((C) => { C.call.field = v.trim(); });
  if (k === "dialed") {
    const l = [...new Set(v.split(/[,;]/).map((x) => x.trim()).filter(Boolean))];
    if (l.some((x) => !/^[+\d\s()/.-]*\d[+\d\s()/.-]*$/.test(x) || x.length > 30) || l.length > 20) return p.toast("Bitte nur Telefonnummern eingeben, mit Komma getrennt");
    p.config((C) => { C.call.dialed = l; });
  }
  if (k === "rhost") { const h = v.trim(); if (!/^([A-Za-z0-9]([A-Za-z0-9._:-]{0,251}[A-Za-z0-9])?)?$/.test(h)) return p.toast("Bitte nur die IP-Adresse oder den Namen eingeben"); p.config((C) => { C.receipt.host = h; }); }
  if (k === "rport") { if (!/^\d+$/.test(v.trim()) || +v < 1 || +v > 65535) return p.toast("Der Port ist eine Zahl zwischen 1 und 65535"); p.config((C) => { C.receipt.port = +v; }); }
  if (k === "rcols") p.config((C) => { C.receipt.cols = +v; });
  if (k === "rorder") { p.S.pr.border = v; p.config((C) => { C.receipt.order = v; }); }
  if (k === "rtel") p.config((C) => { C.receipt.tel = el.checked; });
  if (k === "week") { const l = parseWeek(v); if (!l) return p.toast("Bitte so eingeben: 11:30-14:00, 17:00-22:00"); p.config((C) => { C.hours.week[+el.dataset.i] = l; }); }
  if (k === "file" && el.files[0]) importFile(p, el.files[0]);
}
async function importFile(p, file) {
  let o;
  try { o = JSON.parse(await file.text()); } catch (e) { return p.toast("Das ist keine gültige JSON-Datei"); }
  const cfg = o.config || o;
  if (!cfg.rooms || !cfg.tables || !cfg.areas) return p.toast("In der Datei ist keine Tischkonfiguration");
  await p.flushConfig();
  try {
    // what the file does not contain stays as it is
    await p.ws("import", { config: { ...p.C, combos: [], prio: [], ...cfg }, ...(o.reservations ? { reservations: o.reservations } : {}) });
    p.toast(o.reservations ? `Konfiguration und ${o.reservations.length} Reservierungen importiert` : "Tischkonfiguration importiert");
  } catch (e) { p.toast(e.message || "Import fehlgeschlagen"); }
}

const near = (v, dir, s, lo, hi) => Math.max(lo, Math.min(hi, v + +dir * s));
export const settingsActions = {
  stab(p, v) { p.S.se = v; p.draw(); const b = p.$(".sb"); if (b) b.scrollTop = 0; p.$(".sn .on")?.scrollIntoView({ block: "nearest", inline: "nearest" }); },
  sprio(p, v, e) { const l = used(p), i = l.findIndex((x) => x[0] === v), o = l[i + +e.dataset.n]; if (o) p.config((C) => { const a = C.prio.findIndex((x) => x[0] === v), b = C.prio.findIndex((x) => x[0] === o[0]); [C.prio[a], C.prio[b]] = [C.prio[b], C.prio[a]]; }); },
  sdur(p, v, e) { p.config((C) => { const x = C.dur[+e.dataset.i]; x[1] = near(x[1], v, 15, 15, 720); }); },
  sbuf(p, v) { p.config((C) => { C.buf = near(C.buf, v, 5, 0, 120); }); },
  skeep(p, v) { p.config((C) => { C.keep_days = near(C.keep_days, v, 30, 30, 3650); }); },
  scall(p, v) { p.config((C) => { C.call.minutes = near(C.call.minutes, v, 1, 1, 60); }); },
  scombo(p, v, e) { p.config((C) => { const c = C.combos[+e.dataset.i]; c.max = near(c.max || p.book.seats(c.t), v, 1, 2, 999); }); },
  scdel(p, v) { p.config((C) => { C.combos.splice(+v, 1); }, "Kombination gelöscht"); },
  scnew(p) { p.M = { k: "combo", t: [] }; p.drawModal(); },
  sedit(p) { p.S.tab = "fp"; p.S.ed = true; p.S.sel = null; p.draw(); },
  shook(p) { p.ws("webhook").then((r) => { p.hook = r; p.draw(); }).catch((e) => p.toast(e.message)); },
  simnr(p, v) { p.S.sim.tel = v; p.draw(); },
  async simcall(p) {
    const s = p.S.sim, old = p.call?.key, i = p.$("#simtel");
    if (s.id) return;
    s.tel = i.value.trim(); i.blur();
    if (s.tel.replace(/\D/g, "").length < 5) return p.toast("Bitte eine Telefonnummer eingeben");
    s.id = "test-" + Date.now() + "-" + Math.random().toString(36).slice(2, 8);
    s.msg = "Wird gesendet …"; p.draw();
    try {
      await p.flushConfig(); // a number just entered has to be stored first
      await simulate(p, "call_started");
      for (let n = 0; n < 25 && (!p.call || p.call.key === old); n++) await new Promise((r) => setTimeout(r, 100));
      if (!p.call || p.call.key === old) throw new Error("Nicht angekommen. Der Webhook nimmt Anrufe nur aus dem lokalen Netz an, bitte das Panel über die lokale Adresse öffnen und das Feld mit der Nummer prüfen.");
      s.msg = "Anruf läuft";
    } catch (e) { s.id = ""; s.msg = e.message; }
    p.softDraw();
  },
  async simend(p) {
    const s = p.S.sim;
    if (!s.id) return;
    try { await simulate(p, "call_completed"); s.id = ""; s.msg = "Aufgelegt"; } catch (e) { s.msg = e.message; }
    p.softDraw();
  },
  rauto(p, v) { p.config((C) => { C.receipt.auto = near(C.receipt.auto, v, 15, 0, 240); }); },
  async rtest(p) {
    if (p.S.rbusy) return;
    p.S.rbusy = true; p.draw();
    try { await p.flushConfig(); await p.ws("receipt", { shift: "test", print: true }); p.toast("Testbon gedruckt"); } catch (e) { p.toast(e.message || "Drucken fehlgeschlagen"); }
    p.S.rbusy = false; p.softDraw();
  },
  simp(p) { p.$("#file").click(); },
  sexp(p, v) {
    const { rev, ...config } = p.C, data = { type: "table_manager", config, ...(v === "all" ? { reservations: p.R } : {}) };
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], { type: "application/json" }));
    a.download = `table-manager-${v === "all" ? "alles" : "tische"}-${p.now.d}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  },
};
