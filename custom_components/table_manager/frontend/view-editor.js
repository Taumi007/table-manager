// Editor of the floor plan (admins).
import { esc, I, step, chip } from "./util.js";
import { active } from "./logic.js";

const find = (C, s) => s && ({ t: C.tables, a: C.areas, r: C.rooms }[s.k] || []).find((o) => o.id === s.id);
const newId = (k) => k + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
const roomOf = (p) => { const o = find(p.C, p.S.sel); return p.book.room(o ? (p.S.sel.k === "r" ? o.id : o.room) : p.S.froom) || p.C.rooms[0]; };
/** index of the chain in which a and b are neighbours */
const chain = (C, a, b) => C.combos.findIndex((c) => !c.all && c.t.some((x, n) => (x === a && c.t[n + 1] === b) || (x === b && c.t[n + 1] === a)));

export function insp(p) {
  const { S, C } = p, o = find(C, S.sel), line = '<hr style="border:0;border-top:1px solid var(--line);margin:14px 0">';
  const adds = `<div class="row"><button class="b" data-a="addt">${I("plus")}Tisch</button><button class="b" data-a="adda">${I("plus")}Bereich</button><button class="b" data-a="addr">${I("plus")}Raum</button></div>`;
  if (!o) return `<h2>Editor</h2><p class="mut">Tisch, Bereich oder Raum antippen, um ihn zu bearbeiten.</p>${adds}`;
  if (S.sel.k !== "t") return `<h2>${S.sel.k === "a" ? "Bereich" : "Raum"}</h2><label class="fl">Name<input id="ename" data-e="name" maxlength="60" value="${esc(o.name)}"></label>${S.sel.k === "r" ? `<label class="row" style="margin-bottom:12px"><input id="eon" type="checkbox" data-e="on" ${o.on ? "checked" : ""}>Derzeit buchbar (Saison)</label>` : ""}<button class="b d" data-a="edel">Löschen</button>${line}${adds}`;
  const near = C.tables.filter((t) => t.id !== o.id && t.room === o.room && t.shape !== "seats").sort((a, b) => Math.hypot(a.x - o.x, a.y - o.y) - Math.hypot(b.x - o.x, b.y - o.y)).slice(0, 6);
  const opt = (v, t, on) => `<option value="${esc(v)}" ${on ? "selected" : ""}>${esc(t)}</option>`;
  return `<h2>Tisch ${esc(o.n)}</h2><label class="fl">Nummer oder Name<input id="ename" data-e="n" maxlength="60" value="${esc(o.n)}"></label><div class="fl">Personen${step("eseat", o.seats)}</div>
<label class="fl">Form<select id="eshape" data-e="shape">${[["square", "Quadratisch"], ["rect", "Rechteckig"], ["round", "Rund"], ["seats", "Einzelplätze (Theke)"]].map(([k, t]) => opt(k, t, o.shape === k)).join("")}</select></label>
<label class="fl">Bereich<select id="earea" data-e="area">${opt("", "Kein Bereich", !o.area)}${C.areas.filter((a) => a.room === o.room).map((a) => opt(a.id, a.name, o.area === a.id)).join("")}</select></label>
${o.shape === "seats" || !near.length ? "" : `<div class="fl">Kombinierbar mit<div class="wi">${near.map((t) => chip("elink", t.id, chain(C, o.id, t.id) >= 0, esc(t.n))).join("")}</div></div>`}
<div class="row"><button class="b" data-a="erot">Drehen</button><button class="b" data-a="ecopy">Kopieren</button><button class="b d" data-a="edel">Löschen</button></div>${line}${adds}`;
}

export function editorChange(p, el) {
  const k = el.dataset.e, v = k === "on" ? el.checked : k === "area" ? el.value || null : el.value.trim(), { sel } = p.S;
  if ((k === "n" || k === "name") && !v) { p.toast("Der Name darf nicht leer sein"); return p.draw(); }
  if (k === "n" && p.C.tables.some((t) => t.id !== sel.id && t.n.toLowerCase() === v.toLowerCase())) { p.toast("Diese Nummer gibt es schon"); return p.draw(); }
  p.config((C) => { find(C, sel)[k] = v; });
}
function addTable(p, o) {
  let n = 1;
  while (p.C.tables.some((t) => t.n === String(n))) n++;
  const id = newId("t");
  p.S.sel = { k: "t", id };
  p.config((C) => C.tables.push({ ...o, id, n: String(n) }));
}

export const editorActions = {
  edit(p) { p.S.ed = !p.S.ed; p.S.sel = null; p.draw(); },
  eseat(p, v) { p.config((C) => { const t = find(C, p.S.sel); t.seats = Math.max(1, Math.min(99, t.seats + +v)); }); },
  erot(p) { p.config((C) => { const t = find(C, p.S.sel); t.rot = !t.rot; }); },
  ecopy(p) { const t = find(p.C, p.S.sel); addTable(p, { ...t, x: t.x + 60, y: t.y + 20 }); },
  addt(p) { const r = roomOf(p), a = p.S.sel?.k === "a" ? find(p.C, p.S.sel) : null, b = a || r; addTable(p, { room: r.id, area: a?.id || null, shape: "square", seats: 4, x: Math.round(b.x + b.w / 2), y: Math.round(b.y + b.h / 2), rot: false }); },
  adda(p) { const r = roomOf(p), id = newId("a"); p.S.sel = { k: "a", id }; p.config((C) => { C.areas.push({ id, room: r.id, name: "Neuer Bereich", x: r.x + 20, y: r.y + 40, w: Math.min(160, r.w - 40), h: Math.min(120, Math.max(50, r.h - 60)) }); C.prio.push([id, true]); }); },
  addr(p) { const id = newId("r"), y = Math.max(...p.C.rooms.map((r) => r.y + r.h)) + 20; p.S.sel = { k: "r", id }; p.S.froom = ""; p.config((C) => { C.rooms.push({ id, name: "Neuer Raum", x: 0, y, w: 400, h: 200, on: true }); C.prio.push([id, true]); }); },
  elink(p, v) {
    const a = p.S.sel.id;
    p.config((C) => {
      const i = chain(C, a, v);
      if (i >= 0) { // cut the chain between the two
        const c = C.combos[i], k = c.t.findIndex((x, n) => [a, v].includes(x) && [a, v].includes(c.t[n + 1])) + 1;
        C.combos.splice(i, 1, ...[c.t.slice(0, k), c.t.slice(k)].filter((t) => t.length > 1).map((t) => ({ t, max: 0, all: false, name: "" })));
        return;
      }
      const c = C.combos.find((x) => !x.all && ((x.t[0] === a || x.t.at(-1) === a) && !x.t.includes(v)));
      if (c) { if (c.t.at(-1) === a) c.t.push(v); else c.t.unshift(v); c.max = 0; } else C.combos.push({ t: [a, v], max: 0, all: false, name: "" });
    });
  },
  edel(p) {
    const s = p.S.sel, o = find(p.C, s), ids = p.C.tables.filter((t) => (s.k === "t" ? t.id === s.id : s.k === "r" && t.room === s.id)).map((t) => t.id);
    if (s.k === "r" && p.C.rooms.length === 1) return p.toast("Mindestens ein Raum ist nötig");
    if (p.R.some((r) => active(r) && r.d >= p.now.d && r.t.some((i) => ids.includes(i)))) return p.toast("Hier gibt es kommende Reservierungen. Bitte zuerst umsetzen.");
    p.S.sel = null;
    if (p.S.froom === s.id) p.S.froom = "";
    p.config((C) => {
      C.tables = C.tables.filter((t) => !ids.includes(t.id));
      C.combos = C.combos.filter((c) => !c.t.some((i) => ids.includes(i)));
      if (s.k === "a") { C.areas = C.areas.filter((a) => a.id !== s.id); C.tables.forEach((t) => { if (t.area === s.id) t.area = null; }); }
      if (s.k === "r") { C.rooms = C.rooms.filter((r) => r.id !== s.id); C.areas = C.areas.filter((a) => a.room !== s.id); }
    }, `„${o.n || o.name}“ gelöscht`);
  },
};
