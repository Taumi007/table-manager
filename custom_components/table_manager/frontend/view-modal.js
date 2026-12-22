// Dialogs: reservation, change of table, table, new combination.
import { esc, I, chip } from "./util.js";
import { active, dl, dn, hm } from "./logic.js";
import { STATE } from "./view-main.js";
import { startBooking } from "./view-booking.js";

const head = (t, extra = "") => `<div class="row" style="margin-bottom:10px"><h2 class="gr" style="font-size:22px;margin:0">${t}</h2>${extra}<button class="b" data-a="mclose" aria-label="Schließen">${I("x")}</button></div>`;

/** reservations that can swap tables with r */
function swaps(p, r) {
  const { book } = p, cap = (x) => book.seats(x.t);
  const ok = (ids, x, a, b) => ids.every((i) => !p.R.some((o) => o.id !== a.id && o.id !== b.id && active(o) && o.d === x.d && o.t.includes(i) && o.m < x.m + x.dur && o.m + o.dur > x.m));
  return p.R.filter((x) => x.id !== r.id && x.st === r.st && x.d === r.d && x.m < r.m + r.dur && x.m + x.dur > r.m && !x.t.some((i) => r.t.includes(i) || book.table(i)?.shape === "seats") && !r.t.some((i) => book.table(i)?.shape === "seats") && cap(x) >= r.p && cap(r) >= x.p && ok(x.t, r, r, x) && ok(r.t, x, r, x));
}

export function modal(p) {
  const { M, book, now } = p, r = M.id && p.R.find((x) => x.id === M.id), id = r && `data-id="${esc(r.id)}"`;
  if (M.k === "show" && r) {
    const s = book.state(r, now), st = (v, t, c = "") => `<button class="b ${c}" data-a="status" data-v="${v}" ${id}>${t}</button>`;
    return `${head(esc(r.name), `<span class="pill ${s}">${STATE[s]}</span>`)}<dl><dt>Wann</dt><dd>${dl(r.d)}, <b>${hm(r.m)}</b> bis ${hm(r.m + r.dur)}</dd><dt>Personen</dt><dd>${r.p}</dd><dt>Tisch</dt><dd><b>${esc(book.names(r.t))}</b> · ${esc(book.places(r.t))}</dd>${r.tel ? `<dt>Telefon</dt><dd><a href="tel:${esc(r.tel.replace(/[^\d+]/g, ""))}" style="color:var(--acc)">${esc(r.tel)}</a></dd>` : ""}${r.w.length ? `<dt>Wünsche</dt><dd>${esc(r.w.join(", "))}</dd>` : ""}</dl><label class="fl">Notiz<input id="note" maxlength="500" value="${esc(r.note)}"></label>
<div class="row">${r.st === "res" ? st("here", "Gast ist da", "g") : ""}${r.st === "here" ? st("done", "Gegangen, Tisch frei", "g") : ""}${active(r) ? `<button class="b" data-a="move" ${id}>Tisch wechseln</button><button class="b" data-a="editres" ${id}>Ändern</button>` : st("res", "Wieder auf reserviert setzen")}${r.st === "res" ? st("noshow", "Nicht erschienen") + st("cancel", "Stornieren", "d") : ""}</div>`;
  }
  if (M.k === "move" && r) {
    const l = book.candidates(r.d, r.m, r.dur, r.p, { ex: r.id }).filter((c) => !c.short && c.ids.join() !== r.t.join()), sw = swaps(p, r);
    return `${head(`${esc(r.name)} umsetzen`)}<p class="mut">${r.p} Personen, derzeit Tisch ${esc(book.names(r.t))}, ${dn(r.d)} ${hm(r.m)}</p><h3>Freie Tische</h3><div class="ls" style="max-height:300px;margin-bottom:12px">${l.slice(0, 20).map((c) => `<button class="t" data-a="moveto" ${id} data-v="${esc(c.ids.join())}"><b>${esc(c.name || book.names(c.ids))}</b><span>${esc(book.places(c.ids))}</span><span>${c.cap} Plätze</span></button>`).join("") || "<p>Kein passender Tisch frei.</p>"}</div>${sw.length ? `<h3>Tauschen mit</h3><div class="wi" style="margin-bottom:12px">${sw.map((x) => `<button class="b" data-a="swap" ${id} data-v="${esc(x.id)}">${esc(x.name)} · Tisch ${esc(book.names(x.t))}</button>`).join("")}</div>` : ""}<button class="b" data-a="editres" data-plan="1" ${id}>Im Plan auswählen</button>`;
  }
  if (M.k === "table" && book.table(M.t)) {
    const t = book.table(M.t), { d, ft } = p.S, l = p.R.filter((x) => x.d === d && x.t.includes(t.id) && active(x)).sort((a, b) => a.m - b.m), busy = !book.free(t.id, d, ft, ft + 15, 1);
    return `${head((/^\d/.test(t.n) ? "Tisch " : "") + esc(t.n))}<p class="mut">${esc(book.place(t))} · ${t.seats} Plätze · ${dn(d)}</p>${l.map((x) => `<div class="li"><b class="num">${hm(x.m)}</b><span class="gr">${esc(x.name)}, ${x.p} Pers. <span class="pill ${book.state(x, now)}">${STATE[book.state(x, now)]}</span></span><button class="b" data-a="show" data-id="${esc(x.id)}">Öffnen</button></div>`).join("") || "<p>An diesem Tag noch keine Reservierung.</p>"}<div class="row" style="margin-top:14px">${busy ? "" : `<button class="b p" data-a="bookat" data-v="${esc(t.id)}">Für ${hm(ft)} reservieren</button>`}${d === now.d && book.free(t.id, d, now.m, now.m + 30, 1) ? `<button class="b" data-a="walkin" data-v="${esc(t.id)}">Laufkundschaft: jetzt besetzen</button>` : ""}</div>`;
  }
  if (M.k === "combo") {
    const n = book.seats(M.t);
    return `${head("Neue Tafel")}<p class="mut">Tische antippen, die nur gemeinsam zu einer Tafel gestellt werden. Die Personenzahl lässt sich danach anpassen.</p><label class="fl">Name (optional)<input id="cname" value="${esc(M.name || "")}"></label>${p.C.rooms.map((r) => `<h3>${esc(r.name)}</h3><div class="wi" style="margin-bottom:10px">${p.C.tables.filter((t) => t.room === r.id && t.shape !== "seats").map((t) => chip("ctable", t.id, M.t.includes(t.id), esc(t.n))).join("")}</div>`).join("")}<button class="b p" data-a="cstore" ${M.t.length > 1 ? "" : "disabled"}>Anlegen · ${n} Plätze</button>`;
  }
  return "";
}

const close = (p) => { p.M = null; p.drawModal(); };
const res = (p, e) => p.R.find((r) => r.id === e.dataset.id);
export const modalActions = {
  show(p, v, e) { p.closePop(); p.M = { k: "show", id: e.dataset.id }; p.drawModal(); },
  move(p, v, e) { p.M = { k: "move", id: e.dataset.id }; p.drawModal(); },
  mclose: close,
  mb(p, v, e, ev) { if (ev.target === e) close(p); },
  status(p, v, e) { p.M = null; const r = res(p, e); p.put([{ id: r.id, st: v }], `${r.name}: ${STATE[v]}`); },
  moveto(p, v, e) { p.M = null; const t = v.split(","), r = res(p, e); p.put([{ id: r.id, t }], `${r.name}: Tisch ${p.book.names(t)}`); },
  swap(p, v, e) { p.M = null; const a = res(p, e), b = p.R.find((r) => r.id === v); p.put([{ id: a.id, t: b.t }, { id: b.id, t: a.t }], "Tische getauscht"); },
  editres(p, v, e) {
    const r = res(p, e), old = p.B;
    p.closePop();
    close(p);
    startBooking(p, { ...r, id: undefined, st: undefined, ex: r.id, pt: String(r.p), t: [...r.t], w: [...r.w], man: true, f: "time", ...(e.dataset.plan ? { view: "plan", f: "name", zone: null } : {}) });
    // a caller interrupted another entry
    if (old) p.toast("Angefangene Eingabe geschlossen", () => { p.B = old; p.drawBooking(); });
  },
  bookat(p, v) { close(p); startBooking(p, { d: p.S.d, m: p.S.ft, t: [v], man: true, f: "pers" }); },
  async walkin(p, v) {
    const t = p.book.table(v), m = p.now.m - (p.now.m % 5), u = p.book.until([v], p.now.d, p.now.m), n = t.shape === "seats" ? 1 : Math.min(2, t.seats);
    close(p);
    try {
      const [r] = await p.ws("save", { reservations: [{ d: p.now.d, m, dur: Math.max(15, Math.min(p.book.stay(n), (u ?? 9999) - m)), p: n, name: "Laufkundschaft", t: [v], st: "here" }] });
      p.toast(`Tisch ${t.n} besetzt`, () => p.ws("delete", { reservation_id: r.id }).catch((e) => p.toast(e.message)));
    } catch (e) { p.toast(e.message); }
  },
  ctable(p, v) { p.M.name = p.$("#cname").value; p.M.t = p.M.t.includes(v) ? p.M.t.filter((x) => x !== v) : [...p.M.t, v]; p.drawModal(); },
  cstore(p) { const c = { t: p.M.t, max: 0, all: true, name: p.$("#cname").value.trim() }; p.M = null; p.config((C) => C.combos.push(c)); },
};
