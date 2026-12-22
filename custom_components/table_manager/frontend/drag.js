// Dragging: reservations in the timeline (fingers: hold first, so that swiping still scrolls) and objects in the editor.
import { active, hm } from "./logic.js";
import { plan } from "./plan.js";
import { floorState } from "./view-main.js";

export class Drag {
  constructor(panel) {
    this.p = panel; this.d = null; this.block = 0;
    const r = panel.root;
    r.addEventListener("pointerdown", (e) => this.down(e));
    r.addEventListener("pointermove", (e) => this.move(e));
    r.addEventListener("pointerup", () => this.end());
    r.addEventListener("pointercancel", () => this.cancel());
    r.addEventListener("touchmove", (e) => { if (this.d?.on) e.preventDefault(); }, { passive: false });
    r.addEventListener("contextmenu", (e) => { if (e.target.closest(".bk")) e.preventDefault(); });
  }
  get busy() { return !!this.d; }
  down(e) {
    const { p } = this, b = e.target.closest(".bk"), svg = e.target.closest("svg.m");
    if (e.button || !e.isPrimary) return;
    if (b) {
      const res = p.R.find((r) => r.id === b.dataset.id);
      if (!res || !active(res)) return;
      const q = b.getBoundingClientRect(), touch = e.pointerType !== "mouse";
      this.d = { k: "b", b, res, x: e.clientX, y: e.clientY, ox: e.clientX - q.left, oy: e.clientY - q.top, w: q.width, touch };
      if (touch) this.d.timer = setTimeout(() => this.d?.k === "b" && this.lift(), 280);
    } else if (svg && p.S.ed && !p.B) {
      const n = e.target.closest("[data-k]");
      if (!n) return;
      p.S.sel = { k: n.dataset.k[0], id: n.dataset.id };
      this.d = { k: "f", t: n.dataset.k, id: n.dataset.id, x: e.clientX, y: e.clientY, s: svg.getScreenCTM().a, old: JSON.stringify(p.C) };
      svg.setPointerCapture?.(e.pointerId);
    }
  }
  lift() {
    const { d } = this;
    d.on = true;
    d.b.classList.add("drag");
    d.g = d.b.cloneNode(true);
    d.g.classList.remove("drag"); d.g.classList.add("ghost");
    Object.assign(d.g.style, { width: d.w + "px", height: "37px" });
    this.p.root.append(d.g);
    this.place(d.x, d.y);
  }
  place(x, y) {
    const { p, d } = this, host = p.getBoundingClientRect(), { res } = d;
    d.g.style.left = x - d.ox - host.left + "px"; d.g.style.top = y - d.oy - host.top + "px";
    p.root.querySelectorAll(".dropok,.dropno").forEach((n) => n.classList.remove("dropok", "dropno"));
    d.to = null;
    const row = p.root.elementsFromPoint(x, y).map((n) => n.closest(".tr")).find(Boolean), day = p.X.find((o) => o.d === res.d);
    if (!row || !day) return;
    const raw = p.D0 + ((x - d.ox - row.getBoundingClientRect().left - 130 - day.x) / p.PX) * 60;
    const m = Math.abs(raw - res.m) < 25 ? res.m : Math.max(0, Math.min(1425, Math.round(raw / 15) * 15));
    const t = row.dataset.t, ids = res.t.length > 1 && res.t.includes(t) ? res.t : [t];
    const fits = ids === res.t || p.book.seats(ids) >= res.p, free = ids.every((i) => p.book.free(i, res.d, m, m + res.dur, res.p, res.id));
    row.classList.add(fits && free ? "dropok" : "dropno");
    d.g.querySelector("small").textContent = hm(m) + (free ? (fits ? "" : " · zu klein") : " · belegt");
    d.to = { ids, m, ok: fits && free };
  }
  move(e) {
    const { p, d } = this;
    if (!d) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (d.k === "b") {
      if (d.on) return this.place(e.clientX, e.clientY);
      if (Math.hypot(dx, dy) > 8) { if (d.touch) this.cancel(); else this.lift(); }
      return;
    }
    if (!d.on && Math.hypot(dx, dy) < 5) return;
    d.on = true;
    const C = JSON.parse(d.old), snap = (n) => Math.round(n / d.s / 5) * 5, mx = snap(dx), my = snap(dy), mv = (o) => { o.x += mx; o.y += my; };
    const by = (l) => l.find((o) => o.id === d.id);
    if (d.t === "t") mv(by(C.tables));
    if (d.t === "a") { mv(by(C.areas)); C.tables.filter((t) => t.area === d.id).forEach(mv); }
    if (d.t === "r") { mv(by(C.rooms)); C.areas.filter((a) => a.room === d.id).forEach(mv); C.tables.filter((t) => t.room === d.id).forEach(mv); }
    if (d.t === "as" || d.t === "rs") { const o = by(d.t === "as" ? C.areas : C.rooms); o.w = Math.max(60, o.w + mx); o.h = Math.max(50, o.h + my); }
    d.C = C;
    const rev = p.C.rev;
    p.C = { ...C, rev }; p.model();
    // redraw the content only and keep the visible section, otherwise the plan would jump under the finger
    const svg = p.$("svg.m"), tmp = document.createElement("div");
    tmp.innerHTML = plan(p.book, { state: floorState(p), room: p.S.froom, edit: true, sel: p.S.sel });
    svg.innerHTML = tmp.firstElementChild.innerHTML;
  }
  cancel() {
    const { d, p } = this;
    if (!d) return;
    clearTimeout(d.timer); d.g?.remove(); this.d = null;
    if (d.k === "f" && d.on) { p.C = JSON.parse(d.old); p.model(); }
    if (d.on) p.draw(); else if (p._late) p.softDraw();
  }
  end() {
    const { d, p } = this;
    if (!d) return;
    this.d = null; clearTimeout(d.timer);
    if (d.k === "f") {
      this.block = d.on ? Date.now() + 80 : 0;
      if (d.on) p.config((c) => Object.assign(c, d.C, { rev: c.rev })); else p.draw();
      return;
    }
    if (!d.on) { if (p._late) setTimeout(() => p.softDraw(), 0); return; }
    this.block = Date.now() + 350;
    d.g.remove();
    const { to, res } = d;
    if (to?.ok && (to.m !== res.m || to.ids.join() !== res.t.join())) p.put([{ id: res.id, t: to.ids, m: to.m }], `${res.name}: Tisch ${p.book.names(to.ids)}, ${hm(to.m)}`);
    else { p.draw(); if (to && !to.ok) p.toast("Dort ist kein Platz"); }
  }
}
