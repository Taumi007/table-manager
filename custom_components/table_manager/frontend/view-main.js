// Overview (timeline), list, floor plan and print.
import { esc, I, chip } from "./util.js";
import { plan, size } from "./plan.js";
import { insp } from "./view-editor.js";
import { active, add, dn, dl, hm, EVENING } from "./logic.js";

export const STATE = { res: "Reserviert", here: "Da", late: "Überfällig", done: "Gegangen", noshow: "Nicht erschienen", cancel: "Storniert" };
const byTime = (a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : a.m - b.m);
const roomChips = (p, cur, a) => chip(a, "", !cur, "Alle Räume") + p.C.rooms.map((r) => chip(a, r.id, cur === r.id, esc(r.name) + (r.on ? "" : " (Saison aus)"))).join("");
export const wishes = (r) => [...r.w, r.note].filter(Boolean).join(", ");

// ------------------------------------------------------------------ overview
export function overview(p) {
  const { S, C, R, now, book } = p, days = Array.from({ length: S.days }, (_, i) => add(now.d, i)), set = new Set(days);
  const vis = R.filter((r) => set.has(r.d) && (active(r) || r.st === "done"));
  // visible hours: opening hours and everything that is reserved outside of them
  const iv = [...days.flatMap((d) => book.open(d)), ...vis.map((r) => [r.m, Math.min(r.m + r.dur, 1560)])];
  p.D0 = iv.length ? Math.floor((Math.min(...iv.map((x) => x[0])) - 15) / 60) * 60 : 600;
  p.D0 = Math.max(0, p.D0);
  p.D1 = iv.length ? Math.max(p.D0 + 240, Math.ceil((Math.max(...iv.map((x) => x[1])) + 15) / 60) * 60) : 1440;
  p.PX = 84;
  const { D0, D1, PX } = p, used = new Set(vis.map((r) => r.d));
  let x = 0;
  p.X = days.map((d) => { const o = book.open(d), shown = o.length || used.has(d) || !book.known(d), w = shown ? ((D1 - D0) / 60) * PX : 92, e = { d, x, w, o, shown }; x += w; return e; });
  const at = (o, m) => 130 + o.x + ((m - D0) / 60) * PX;
  let head = "", back = "";
  for (const o of p.X) {
    const note = book.note(o.d);
    head += `<div class="dl" style="left:${130 + o.x}px;width:${o.w}px"><b>${o.shown ? dl(o.d, false) + (note ? " · " + esc(note) : "") : dn(o.d)}</b></div>`;
    if (!o.shown) { back += `<div class="shade z" style="left:${130 + o.x}px;width:${o.w}px"><span>Geschlossen</span></div>`; continue; }
    for (let h = D0 + 60; h < D1; h += 60) { head += `<span class="h" style="left:${at(o, h)}px">${(h / 60) % 24}</span>`; back += `<div class="gridl" style="left:${at(o, h)}px"></div>`; }
    if (!o.o.length && !book.known(o.d)) continue;
    let a = D0;
    for (const [s, e] of [...o.o, [D1, D1]]) { if (s > a) back += `<div class="shade" style="left:${at(o, a)}px;width:${((s - a) / 60) * PX}px"></div>`; a = Math.max(a, e); }
  }
  const dayOf = new Map(p.X.map((o) => [o.d, o]));
  const block = (t, b, lanes, shared) => {
    const o = dayOf.get(b.d);
    let y = "";
    if (t.shape === "seats") { // several parties next to each other at the counter
      const from = b.d + hm(b.m);
      let l = lanes.findIndex((e) => e <= from);
      if (l < 0) l = lanes.length;
      lanes[l] = b.m + b.dur >= 1440 ? b.d + "24" : b.d + hm(b.m + b.dur);
      y = shared.length > 1 ? `top:${2 + (l % 3) * 10}px;height:20px;` : "";
    }
    const end = Math.min(b.m + b.dur, D1);
    return `<button class="bk ${book.state(b, now)}" data-a="show" data-id="${esc(b.id)}" style="${y}left:${at(o, b.m) + 1}px;width:${Math.max(24, ((end - b.m) / 60) * PX - 3)}px"><b>${b.p}</b><span>${esc(b.name)}<br><small>${hm(b.m)}${b.t.length > 1 ? " · mit " + esc(book.names(b.t.filter((i) => i !== t.id))) : ""}</small></span></button>`;
  };
  const rows = C.rooms.filter((r) => (S.room ? r.id === S.room : r.on || vis.some((b) => b.t.some((i) => book.table(i)?.room === r.id)))).flatMap((r) => [...C.areas.filter((a) => a.room === r.id), null].map((a) => {
    const ts = C.tables.filter((t) => t.room === r.id && t.area === (a ? a.id : null));
    if (!ts.length) return "";
    return `<div class="gl"><span>${esc(r.name)}${a ? " · " + esc(a.name) : ""}</span></div>` + ts.map((t) => {
      const l = vis.filter((b) => b.t.includes(t.id)).sort(byTime), lanes = [];
      return `<div class="tr" data-t="${esc(t.id)}"><div class="n"><span>${esc(t.n)}</span><small>${t.seats} Pl.</small></div>${l.map((b) => block(t, b, lanes, l.filter((z) => z.d === b.d))).join("")}</div>`;
    }).join("");
  })).join("");
  const today = R.filter((r) => r.d === now.d && (active(r) || r.st === "done")), noon = today.filter((r) => r.m < EVENING), eve = today.filter((r) => r.m >= EVENING);
  const next = today.filter((r) => r.st === "res").sort(byTime), g = (l) => l.reduce((s, r) => s + r.p, 0);
  const nowIn = now.m >= D0 && now.m <= D1 && p.X[0].shown;
  return `<div class="chips">${p.X.map((o) => chip("day", o.d, o.d === S.d, o.d === now.d ? "Heute" : dn(o.d), o.o.length || !book.known(o.d) ? "" : "zu")).join("")}${S.days < 90 ? `<button class="c" data-a="more">Weitere Tage</button>` : ""}</div><div class="chips">${roomChips(p, S.room, "room")}</div>
${p.H.error ? `<div class="al">Öffnungszeiten: ${esc(p.H.error)}</div>` : ""}
<div class="ov"><div class="card tl"><div class="tw" style="width:${x + 130}px"><div class="th"><div class="crn">Tisch</div>${head}</div>${back}${nowIn ? `<div class="now" style="left:${at(p.X[0], now.m)}px"></div>` : ""}${rows}</div></div>
<div class="card nx"><div class="kp"><div><b>${g(noon)}</b>Gäste mittags</div><div><b>${g(eve)}</b>Gäste abends</div></div><h3>Als Nächstes</h3>${next.map((r) => `<div class="ni"><b class="num" ${book.state(r, now) === "late" ? 'style="color:var(--warn)"' : ""}>${hm(r.m)}</b><span data-a="show" data-id="${esc(r.id)}"><b>${esc(r.name)}</b><br><span class="sm mut">${r.p} Pers. · Tisch ${esc(book.names(r.t))}</span></span><button class="b" data-a="status" data-v="here" data-id="${esc(r.id)}" aria-label="${esc(r.name)} ist da">Da</button></div>`).join("") || '<p class="mut">Keine weiteren Reservierungen heute.</p>'}</div></div>`;
}

// ------------------------------------------------------------------ list
export function list(p) {
  const { S, R, now, book } = p, q = S.q.trim().toLowerCase(), tom = add(now.d, 1), end = { today: now.d, tom, week: add(now.d, 6) }[S.range] || "9999";
  const from = S.range === "tom" ? tom : S.range === "past" ? "0000" : now.d;
  const l = R.filter((r) => (S.range === "past" ? r.d < now.d : r.d >= from && r.d <= end) && (!q || [r.name, r.tel, r.tel.replace(/\D/g, ""), r.note, book.names(r.t)].join(" ").toLowerCase().includes(q))).sort(byTime);
  if (S.range === "past") l.reverse();
  const cnt = l.filter((r) => active(r) || r.st === "done");
  return `<div class="row"><div class="chips">${[["today", "Heute"], ["tom", "Morgen"], ["week", "7 Tage"], ["all", "Alle kommenden"], ["past", "Vergangene"]].map(([k, t]) => chip("range", k, S.range === k, t)).join("")}</div><input id="q" class="gr" type="search" placeholder="Name, Telefon oder Tisch suchen" aria-label="Suchen" value="${esc(S.q)}"></div>
<div class="card scroll" style="flex:none"><table><thead><tr><th>Datum</th><th>Zeit</th><th>Pers.</th><th>Name</th><th>Tisch</th><th class="hide">Bereich</th><th class="hide">Wünsche</th><th class="hide">Telefon</th><th>Status</th></tr></thead><tbody>${l.slice(0, 400).map((r) => `<tr data-a="show" data-id="${esc(r.id)}" style="cursor:pointer"><td class="num" style="white-space:nowrap">${dn(r.d)}</td><td class="num"><b>${hm(r.m)}</b></td><td class="num">${r.p}</td><td><b>${esc(r.name)}</b></td><td><button class="b" data-a="move" data-id="${esc(r.id)}" title="Tisch wechseln" ${active(r) ? "" : "disabled"}>${esc(r.t.length > 4 ? r.t.length + " Tische" : book.names(r.t))}</button></td><td class="sm hide">${esc(book.places(r.t))}</td><td class="sm hide">${esc(wishes(r))}</td><td class="num sm hide" style="white-space:nowrap">${esc(r.tel)}</td><td><span class="pill ${book.state(r, now)}">${STATE[book.state(r, now)]}</span></td></tr>`).join("")}</tbody></table>${l.length ? "" : '<p class="mut" style="padding:12px">Keine Reservierungen gefunden.</p>'}</div>
<p class="mut sm">${cnt.length} Reservierungen · ${cnt.reduce((s, r) => s + r.p, 0)} Gäste. Auf die Tischnummer tippen, um den Tisch zu wechseln oder zu tauschen.</p>`;
}

// ------------------------------------------------------------------ floor plan
export const floorState = (p) => (t) => {
  const { S, book, now } = p;
  if (S.ed) return [S.sel?.k === "t" && S.sel.id === t.id ? "sel" : "", t.seats + " P"];
  const on = p.R.filter((r) => r.d === S.d && active(r) && r.t.includes(t.id) && r.m <= S.ft && r.m + r.dur > S.ft);
  if (t.shape === "seats") { const n = on.reduce((s, r) => s + r.p, 0); return [n ? "res" : "", n ? `${n} / ${t.seats}` : ""]; }
  if (on[0]) return [on[0].st === "here" ? "here" : S.d === now.d && S.ft <= now.m ? book.state(on[0], now) : "res", on[0].name.slice(0, size(t)[0] < 46 ? 5 : 7)];
  const u = book.until([t.id], S.d, S.ft);
  return u !== null && u - S.ft <= 90 ? ["soon", (size(t)[0] < 56 ? "" : "ab ") + hm(u)] : ["", ""];
};
export function floor(p) {
  const { S, book } = p, o = book.open(S.d), lo = o.length ? Math.min(...o.map((x) => x[0])) - 30 : 600, hi = o.length ? Math.max(...o.map((x) => x[1])) : 1425;
  S.ft = Math.max(lo, Math.min(hi, S.ft));
  const lg = (t, s) => `<span><i style="${s}"></i>${t}</span>`;
  return `<div class="row"><div class="chips gr">${roomChips(p, S.froom, "froom")}</div>${p.admin ? `<button class="b ${S.ed ? "p" : ""}" data-a="edit">${I("ed")}${S.ed ? "Fertig" : "Bearbeiten"}</button>` : ""}</div>
<div class="fp ${S.ed ? "ed" : ""}"><div class="card">${plan(book, { state: floorState(p), room: S.froom, edit: S.ed, sel: S.sel })}</div>${S.ed ? `<div class="card in">${insp(p)}</div>` : ""}</div>
${S.ed ? '<p class="sm mut">Tische, Bereiche und Räume ziehen. Rote Ecke: Größe ändern. Blaue Linien: kombinierbare Nachbartische.</p>' : `<div class="card" style="flex:none"><div class="row" style="margin-bottom:6px"><button class="b" data-a="fd" data-v="-1" aria-label="Tag zurück">${I("l")}</button><button class="b" data-a="fd" data-v="0">Heute</button><button class="b" data-a="fd" data-v="1" aria-label="Tag vor">${I("r")}</button><b>${dl(S.d)}</b><span class="gr"></span><div class="lg">${lg("Frei", "")}${lg("Bald belegt", "border-color:var(--acc);border-style:dashed")}${lg("Reserviert", "border-color:var(--acc);background:var(--soft)")}${lg("Da", "border-color:var(--ok);background:var(--oks)")}${lg("Überfällig", "border-color:var(--warn);background:var(--warns)")}</div></div>
${o.length || !book.known(S.d) ? "" : '<p style="color:var(--err)">An diesem Tag ist geschlossen.</p>'}<div class="sl"><b class="num" id="fl" style="font-size:20px">${hm(S.ft)}</b><input id="ft" type="range" min="${lo}" max="${hi}" step="15" value="${S.ft}" aria-label="Uhrzeit"><span id="fc" class="sm">${p.occupied()}</span></div></div>`}`;
}

// ------------------------------------------------------------------ print
export function printing(p) {
  const o = p.S.pr, set = (k, l) => `<div class="wi">${l.map(([v, t]) => `<button class="c ${o[k] === v ? "on" : ""}" data-a="prset" data-k="${k}" data-v="${v}">${t}</button>`).join("")}</div>`, h = (t) => `<h3 style="margin-top:14px">${t}</h3>`;
  const kind = p.C.receipt.host ? `<h3>Ausgabe</h3>${set("out", [["bon", "Bon"], ["page", "Seite A4"]])}` : "";
  if (kind && o.out === "bon") return `<div class="pr"><div class="card">${kind}${h("Schicht")}${set("bshift", [["next", "Nächste Schicht"], ["all", "Ganzer Tag"], ["noon", "Mittag"], ["evening", "Abend"]])}${o.bshift === "next" ? "" : `${h("Datum")}<div class="row"><button class="b" data-a="prday" data-v="-1" aria-label="Tag zurück">${I("l")}</button><b>${dn(o.d)}</b><button class="b" data-a="prday" data-v="1" aria-label="Tag vor">${I("r")}</button><button class="b" data-a="prday" data-v="0">Heute</button></div>`}${h("Sortiert nach")}${set("border", [["time", "Uhrzeit"], ["table", "Tisch"]])}<button class="b p" style="width:100%;margin-top:18px" data-a="bonprint" ${o.busy ? "disabled" : ""}>${I("pr")}${o.busy ? "Wird gedruckt …" : "Bon drucken"}</button></div><div class="bw">${bon(o.bon)}</div></div>`;
  return `<div class="pr"><div class="card">${kind}${kind ? '<h3 style="margin-top:14px">Zeitraum</h3>' : "<h3>Zeitraum</h3>"}${set("span", [["day", "Tag"], ["week", "Woche"]])}${h("Ab Datum")}<div class="row"><button class="b" data-a="prday" data-v="-1" aria-label="Tag zurück">${I("l")}</button><b>${dn(o.d)}</b><button class="b" data-a="prday" data-v="1" aria-label="Tag vor">${I("r")}</button><button class="b" data-a="prday" data-v="0">Heute</button></div>${h("Schicht")}${set("shift", [["all", "Ganzer Tag"], ["noon", "Mittag"], ["evening", "Abend"]])}${h("Sortiert nach")}${set("order", [["time", "Uhrzeit"], ["table", "Tisch"]])}<button class="b p" style="width:100%;margin-top:18px" data-a="print">${I("pr")}Drucken</button></div><iframe title="Druckvorschau"></iframe></div>`;
}
/** Paper of the receipt printer, lines come from the server. */
export const bon = (r) => (r ? `<div class="bon" style="width:calc(${r.cols}ch + 32px)" role="img" aria-label="Vorschau des Bons">${r.lines.map(([s, t]) => (s === "-" ? "<hr>" : `<p class="x${s}">${esc(t)}</p>`)).join("")}</div>` : "");
