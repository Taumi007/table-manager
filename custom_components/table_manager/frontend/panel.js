// Table Manager – panel for Home Assistant. State, actions and frame; the views are in view-*.js.
import { STYLE } from "./style.js";
import { esc, I } from "./util.js";
import { plan } from "./plan.js";
import { Book, active, add, dn, hm, nowIn, samePhone, EVENING } from "./logic.js";
import { overview, list, floor, printing, floorState, bon as receiptPaper } from "./view-main.js";
import { settings, settingsActions, settingsChange } from "./view-settings.js";
import { editorActions, editorChange } from "./view-editor.js";
import { booking, bookingActions, press, startBooking } from "./view-booking.js";
import { modal, modalActions } from "./view-modal.js";
import { Drag } from "./drag.js";

const VERSION = decodeURIComponent(new URL(".", import.meta.url).pathname.split("/").filter(Boolean).pop() || "");
const TABS = [["ov", "Übersicht"], ["re", "Reservierungen"], ["fp", "Grundriss"], ["pr", "Druck"], ["se", "Einstellungen", true]];
const VIEWS = { ov: overview, re: list, fp: floor, pr: printing, se: settings };

class TableManagerPanel extends HTMLElement {
  constructor() {
    super();
    this.root = this.attachShadow({ mode: "open" });
    this.root.innerHTML = `<style>${STYLE}</style><div id="app"><header></header><main></main></div><div id="ov"></div><div id="md"></div><div id="cp" role="alert"></div><div id="to" role="status"></div>`;
    this.S = { tab: "ov", se: "rooms", room: "", d: "", q: "", range: "today", ft: null, ed: false, sel: null, froom: "", days: 14, pr: { span: "day", d: "", shift: "all", order: "time", url: "", out: "bon", bshift: "next", border: "", bon: null, busy: false } };
    this.B = null; // booking that is being entered
    this.M = null; // dialog
    this.pop = null; // message about a caller with a reservation
    this.X = []; // days of the timeline
    this.actions = { ...ACTIONS, ...bookingActions, ...modalActions, ...editorActions, ...settingsActions };
    this.drag = new Drag(this);
    this.root.addEventListener("click", (e) => this.onClick(e));
    this.root.addEventListener("input", (e) => this.onInput(e));
    this.root.addEventListener("change", (e) => this.onChange(e));
    this.root.addEventListener("focusout", () => { if (this._late) setTimeout(() => this.softDraw(), 50); });
    this.onKey = this.onKey.bind(this);
    new ResizeObserver(() => this.fit()).observe(this);
    this.refit = () => { this.style.height = ""; this.fit(); };
  }
  /** Layout by the size of the panel; one = booking in one column (portrait, phone). */
  fit() {
    const free = window.innerHeight - Math.max(0, this.getBoundingClientRect().top);
    // never taller than the window, even if the page around gives no height
    if (this.clientHeight > free + 1) this.style.height = free + "px";
    const w = this.clientWidth, h = this.clientHeight;
    for (const n of [10, 9, 6]) this.classList.toggle("w" + n, w <= n * 100);
    this.classList.toggle("one", w < 720 || (w <= 900 && h > w));
    this.space();
  }
  /** height available for the plan of a booking */
  space() { const e = this.$(".bg"); if (e) this.style.setProperty("--bgh", e.clientHeight + "px"); }
  $(q) { return this.root.querySelector(q); }

  // ------------------------------------------------------------------ Home Assistant
  set hass(hass) { this._hass = hass; if (this.isConnected) this.connect(); }
  get hass() { return this._hass; }
  set panel(p) { this.title_ = p?.config?.title; }
  set narrow(v) { if (v !== this._narrow) { this._narrow = v; if (this.book) this.header(); } }
  get admin() { return !!this._hass?.user?.is_admin; }

  connectedCallback() {
    window.addEventListener("keydown", this.onKey, true);
    window.addEventListener("resize", this.refit);
    this.tick = setInterval(() => { const o = this.now.m; this.time(); if (this.book && this.now.m !== o) this.softDraw(); }, 15000);
    if (this._hass) this.connect();
  }
  disconnectedCallback() {
    window.removeEventListener("keydown", this.onKey, true);
    window.removeEventListener("resize", this.refit);
    clearInterval(this.tick);
    this.flushConfig();
    this._sub?.then((u) => u()).catch(() => {});
    this._sub = null;
  }
  connect() {
    if (this._sub) return;
    this.time();
    this._sub = this._hass.connection.subscribeMessage((e) => this.receive(e), { type: "table_manager/subscribe" });
    this._sub.catch((e) => { this._sub = null; this.$("main").innerHTML = `<div class="card">Laden fehlgeschlagen: ${esc(e.message || e.code)}</div>`; });
  }
  ws(type, data = {}) { return this._hass.connection.sendMessagePromise({ type: "table_manager/" + type, ...data }); }
  time() { this.now = nowIn(this._hass?.config?.time_zone); }

  receive(e) {
    if (e.version && e.version !== VERSION) this.outdated = true;
    if (e.config) {
      // while own changes are on their way only take over the revision
      if (this._cfgBusy) this.C.rev = e.config.rev;
      else this.C = e.config;
    }
    if (e.reservations) { this.R = e.reservations; this._server = e.reservations; }
    if (e.hours) this.H = e.hours;
    if ("call" in e) this.call = e.call ? { ...e.call, at: Date.now() - e.call.age * 1000 } : null;
    this.model();
    if ("call" in e) this.incoming();
    this.S.pr.border ||= this.C.receipt.order;
    if (!this.S.d) { this.S.d = this.S.pr.d = this.now.d; this.S.ft = this.now.m - (this.now.m % 15); }
    this.softDraw();
  }
  model() { this.book = new Book(this.C, this.R, this.H); }

  // ------------------------------------------------------------------ saving
  /** Show at once, then store; the server refuses double bookings. */
  async put(changes, text) {
    const before = changes.map((c) => this.R.find((r) => r.id === c.id)).filter(Boolean).map((r) => ({ ...r }));
    const next = changes.map((c) => ({ ...this.R.find((r) => r.id === c.id), ...c }));
    const map = new Map(next.map((r) => [r.id, r]));
    this.R = this.R.map((r) => map.get(r.id) || r);
    this.model(); this.draw();
    try {
      await this.ws("save", { reservations: next });
      this.toast(text, () => this.ws("save", { reservations: before }).catch((e) => this.toast(e.message)));
    } catch (e) { this.R = this._server; this.model(); this.draw(); this.toast(e.message || "Nicht gespeichert"); }
  }
  /** Change the configuration (admins); several quick changes are sent together. */
  config(fn, undoText) {
    const old = undoText && JSON.stringify(this.C);
    this.C = JSON.parse(JSON.stringify(this.C));
    fn(this.C);
    this._cfgBusy = true; this._cfgDirty = true;
    this.model(); this.draw();
    clearTimeout(this._cfgT);
    this._cfgT = setTimeout(() => this.flushConfig(), 600);
    if (undoText) this.toast(undoText, () => this.config((c) => Object.assign(c, JSON.parse(old), { rev: c.rev })));
  }
  async flushConfig() {
    clearTimeout(this._cfgT);
    if (!this._cfgDirty || this._cfgSending) return;
    this._cfgSending = true; this._cfgDirty = false;
    try {
      this.C.rev = (await this.ws("config", { config: this.C })).rev;
      this._cfgSending = false;
      if (this._cfgDirty) return this.flushConfig();
      this._cfgBusy = false;
    } catch (e) {
      this._cfgSending = this._cfgBusy = this._cfgDirty = false;
      this.toast(e.message || "Nicht gespeichert");
      this._sub?.then((u) => u()).catch(() => {}); // fetch the stored state again
      this._sub = null; this.connect();
    }
  }

  // ------------------------------------------------------------------ drawing
  toast(text, undo) {
    clearTimeout(this._toT);
    this._undo = undo || null;
    this.$("#to").innerHTML = `<span>${esc(text)}</span>${undo ? '<button data-a="undo">Rückgängig</button>' : ""}`;
    this._toT = setTimeout(() => { this.$("#to").innerHTML = ""; }, undo ? 8000 : 4000);
  }
  /** update from outside: never while dragging or typing */
  softDraw() {
    const f = this.root.activeElement;
    this._late = !!(this.drag.busy || (f && /INPUT|TEXTAREA|SELECT/.test(f.tagName) && f.type !== "checkbox" && !(f.id === "q")));
    if (!this._late) this.draw();
  }
  header() {
    this.$("header").innerHTML = `${this._narrow ? `<button class="ib" data-a="menu" aria-label="Menü">${I("menu")}</button>` : "<span></span>"}<h1>${esc(this.title_ || "Table Manager")}</h1>
<nav>${TABS.filter((t) => !t[2] || this.admin).map(([k, t]) => `<button data-a="tab" data-v="${k}" class="${this.S.tab === k ? "on" : ""}">${t}</button>`).join("")}</nav><button class="new" data-a="new" aria-label="Neue Reservierung">${I("plus")}<span>Reservierung</span></button>`;
    const nav = this.$("nav"), on = this.$("nav .on");
    if (on && nav.scrollWidth > nav.clientWidth) nav.scrollLeft = on.offsetLeft - nav.offsetLeft - 20;
  }
  draw() {
    if (!this.book) return;
    this._late = false;
    const { S } = this, main = this.$("main"), q = this.$(".tl"), sc = q && [q.scrollLeft, q.scrollTop], top = main.scrollTop, inner = [".sb", ".sn"].map((q) => { const e = this.$(q); return e && [e.scrollLeft, e.scrollTop]; }), same = main.dataset.t === S.tab;
    const f = this.root.activeElement, caret = f?.id === "q" ? f.selectionStart : null;
    this.header();
    main.innerHTML = (this.outdated ? `<div class="upd"><span class="gr">Eine neue Version ist da.</span><button class="b p" data-a="reload">Neu laden</button></div>` : "") + this.callBar() + VIEWS[S.tab](this);
    main.dataset.t = S.tab;
    if (same) { main.scrollTop = top; [".sb", ".sn"].forEach((q, i) => { const e = this.$(q); if (e && inner[i]) [e.scrollLeft, e.scrollTop] = inner[i]; }); }
    if (caret !== null && this.$("#q")) { this.$("#q").focus(); this.$("#q").setSelectionRange(caret, caret); }
    if (S.tab === "ov") {
      const e = this.$(".tl");
      if (sc) [e.scrollLeft, e.scrollTop] = sc; else this.scrollToDay(S.d, false);
      e.addEventListener("scroll", () => this.followScroll(e), { passive: true });
    }
    if (S.tab === "pr") { if (this.$("iframe")) this.loadPrint(); else this.loadReceipt(); }
    this.drawBooking();
    this.drawModal();
    this.drawPop();
  }
  drawBooking() {
    this.$("#app").inert = !!this.B;
    const top = this.$(".ls")?.scrollTop || 0, all = this.$(".bg")?.scrollTop || 0;
    // a focused note field keeps its text and focus
    const note = this.root.activeElement?.id === "bnote" ? this.root.activeElement.selectionStart : null;
    this.$("#ov").innerHTML = this.B ? booking(this) : "";
    if (!this.B) return;
    this.space();
    this.$(".bg").scrollTop = all;
    if (this.$(".ls")) this.$(".ls").scrollTop = top;
    if (note !== null && this.$("#bnote")) { this.$("#bnote").focus(); this.$("#bnote").setSelectionRange(note, note); }
    if (this.B.sys && this.$("#sys")) { const e = this.$("#sys"); e.focus(); if (e.type === "text") e.setSelectionRange(e.value.length, e.value.length); }
  }
  drawModal() { const h = this.M ? modal(this) : ""; this.$("#md").innerHTML = h ? `<div class="mb" data-a="mb"><div class="mo" role="dialog" aria-modal="true">${h}</div></div>` : ""; }

  // ------------------------------------------------------------------ timeline
  scrollToDay(d, smooth = true) {
    const i = this.X.find((o) => o.d === d), el = this.$(".tl");
    if (!i || !el) return;
    const at = d === this.now.d ? this.now.m - 60 : (i.o.filter(([, z]) => z > EVENING).at(-1) || i.o[0] || [this.D0])[0] - 45;
    el.scrollTo({ left: i.x + (i.o.length ? Math.max(0, ((at - this.D0) / 60) * this.PX) : 0), behavior: smooth ? "smooth" : "auto" });
  }
  followScroll(e) {
    const i = this.X.findLast((o) => o.x <= e.scrollLeft + 150);
    if (!i || i.d === this.S.d) return;
    this.S.d = i.d;
    this.root.querySelectorAll("[data-a=day]").forEach((b) => b.classList.toggle("on", b.dataset.v === i.d));
  }

  // ------------------------------------------------------------------ caller
  caller() { return this.call && Date.now() - this.call.at < this.C.call.minutes * 60000 ? this.call.tel : null; }
  guest(tel) { return this.R.filter((r) => samePhone(r.tel, tel)).sort((a, b) => (a.d < b.d ? 1 : -1))[0]; }
  /** open reservations of a number, next one first */
  upcoming(tel) { return this.R.filter((r) => active(r) && r.d >= this.now.d && samePhone(r.tel, tel)).sort((a, b) => (a.d === b.d ? a.m - b.m : a.d < b.d ? -1 : 1)); }
  /** The state of the call changed: callers with a reservation get a message. */
  incoming() {
    const c = this.call;
    if (this.S.tab === "se" && this.S.se === "call") this.ws("webhook").then((r) => { this.hook = r; this.softDraw(); }).catch(() => {});
    if (!c) this.closePop();
    else if (c.key !== this._callKey) {
      this._callKey = c.key;
      this.closePop();
      if (!c.ended && c.age < 60 && this.upcoming(c.tel).length) this.pop = { tel: c.tel };
    } else if (c.ended && this.pop && !this.pop.ended) {
      this.pop.ended = true;
      this._popT = setTimeout(() => this.closePop(), 15000); // time to open the reservation after hanging up
    }
    this.drawPop();
  }
  closePop() { clearTimeout(this._popT); this.pop = null; this.drawPop(); }
  drawPop() {
    const c = this.pop, l = c ? this.upcoming(c.tel) : [];
    this.$("#cp").innerHTML = l.length ? `<div class="row"><span class="ring ${c.ended ? "" : "on"}">${I("tel")}</span><span class="gr"><b class="nm">${esc(l[0].name)}</b><br><span class="mut">${c.ended ? "hat aufgelegt" : "ruft an"} · ${esc(c.tel)}</span></span><button class="b" data-a="popx" aria-label="Meldung schließen">${I("x")}</button></div>${l.slice(0, 3).map((r) => `<div class="pr1"><span class="gr"><b>${dn(r.d)} ${hm(r.m)}</b> · ${r.p} Pers. · Tisch ${esc(this.book.names(r.t))}${r.w.length || r.note ? `<br><span class="sm mut">${esc([...r.w, r.note].filter(Boolean).join(", "))}</span>` : ""}</span><button class="b" data-a="show" data-id="${esc(r.id)}">Öffnen</button><button class="b p" data-a="editres" data-id="${esc(r.id)}">Ändern</button></div>`).join("")}${l.length > 3 ? `<p class="sm mut">und ${l.length - 3} weitere</p>` : ""}${this.B ? "" : `<div class="pr1"><span class="gr"></span><button class="b" data-a="new">${I("plus")}Neue Reservierung</button></div>`}` : "";
  }
  callBar() {
    const tel = this.caller();
    if (!tel) return "";
    const g = this.guest(tel), n = this.upcoming(tel)[0];
    return `<div class="call">${I("tel")}<span class="gr"><b>${g ? esc(g.name) : "Neuer Anrufer"} · ${esc(tel)}</b><br><span class="sm">${n ? `Hat reserviert: ${dn(n.d)} ${hm(n.m)}, ${n.p} Pers., Tisch ${esc(this.book.names(n.t))}` : "Keine offene Reservierung"}</span></span>${n ? `<button class="b" data-a="show" data-id="${esc(n.id)}">Reservierung öffnen</button>` : ""}<button class="b p" data-a="new">Neu aufnehmen</button><button class="b" data-a="callx" aria-label="Anruf ausblenden">${I("x")}</button></div>`;
  }

  // ------------------------------------------------------------------ print
  async loadPrint() {
    const p = this.S.pr, path = (btn) => `/api/table_manager/print/${p.span}/${p.d}/${p.shift}/${p.order}/${btn}`, key = path(0);
    const sign = (x) => this._hass.callWS({ type: "auth/sign_path", path: x, expires: 3600 });
    try {
      const [a, b] = await Promise.all([sign(path(0)), sign(path(1))]);
      if (this.S.tab !== "pr" || path(0) !== key) return;
      p.url = b.path;
      const f = this.$("iframe");
      if (f) f.src = a.path;
    } catch (e) { this.toast(e.message || "Vorschau nicht möglich"); }
  }

  receiptArgs() { const p = this.S.pr; return { shift: p.bshift, order: p.border, ...(p.bshift === "next" ? {} : { date: p.d }) }; }
  async loadReceipt() {
    const args = this.receiptArgs(), key = JSON.stringify(args);
    try {
      const r = await this.ws("receipt", args);
      if (this.S.tab !== "pr" || JSON.stringify(this.receiptArgs()) !== key || JSON.stringify(r) === JSON.stringify(this.S.pr.bon)) return;
      this.S.pr.bon = r;
      const w = this.$(".bw");
      if (w) w.innerHTML = receiptPaper(r);
    } catch (e) { this.toast(e.message || "Vorschau nicht möglich"); }
  }

  // ------------------------------------------------------------------ events
  onClick(e) {
    if (Date.now() < this.drag.block) return;
    const b = e.target.closest("[data-a]");
    if (b) { if (!b.disabled) this.actions[b.dataset.a]?.(this, b.dataset.v, b, e); return; }
    const row = e.target.closest(".tr");
    if (!row) return;
    const x = e.clientX - row.getBoundingClientRect().left - 130, day = this.X.findLast((o) => o.x <= x);
    if (!day || x < 0) return;
    startBooking(this, { d: day.d, m: day.o.length ? this.D0 + Math.floor(((x - day.x) / this.PX) * 2) * 30 : null, t: [row.dataset.t], man: true, f: day.o.length ? "pers" : "time" });
  }
  onInput(e) {
    const t = e.target;
    if (t.id === "q") { this.S.q = t.value; this.draw(); }
    if (t.id === "sys") { this.B[this.B.f] = t.value; this.B.typed = true; const b = this.$(".f.on b"); b.textContent = t.value || "…"; b.classList.remove("ph"); }
    if (t.id === "bnote") this.B.note = t.value;
    if (t.id === "simtel") this.S.sim.tel = t.value.trim(); // no redraw: it would swallow a click on "Anrufen"
    if (t.id === "ft") {
      this.S.ft = +t.value;
      this.$("#fl").textContent = hm(this.S.ft);
      this.$("svg.m").outerHTML = plan(this.book, { state: floorState(this), room: this.S.froom });
      this.$("#fc").textContent = this.occupied();
    }
  }
  occupied() {
    const { S } = this, on = this.R.filter((r) => r.d === S.d && active(r) && r.m <= S.ft && r.m + r.dur > S.ft);
    return `${on.length} Reservierungen · ${on.reduce((s, r) => s + r.p, 0)} Gäste`;
  }
  onChange(e) {
    const t = e.target;
    if (t.id === "sys") this.drawBooking();
    else if (t.id === "note" && this.M) this.put([{ id: this.M.id, note: t.value }], "Notiz gespeichert");
    else if (t.dataset.e) editorChange(this, t);
    else if (t.dataset.s) settingsChange(this, t);
  }
  /** Physical keyboard. Captured, because Home Assistant has shortcuts on single letters. */
  onKey(e) {
    if (e.key === "Escape" && this.pop) { e.stopImmediatePropagation(); this.closePop(); return; }
    if (!this.B && !this.M) return;
    const t = e.composedPath()[0], typing = /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName);
    if (e.key === "Escape") { e.stopImmediatePropagation(); if (this.M) { this.M = null; this.drawModal(); } else { this.B = null; this.drawBooking(); } return; }
    if (!this.B || this.M || e.ctrlKey || e.metaKey || e.altKey) return;
    e.stopImmediatePropagation();
    if ((e.key === "Enter" || e.key === " ") && t.classList?.contains("zone")) { e.preventDefault(); this.actions.zone(this, t.dataset.v); return; }
    if (typing) { if (e.key === "Enter") { e.preventDefault(); if (t.id === "sys") press(this, "E"); } return; }
    if (e.key === "Enter") { if (t.tagName === "BUTTON" && t.closest("#ov, #cp") && t.matches(":focus-visible")) return; e.preventDefault(); press(this, "E"); }
    else if (e.key === "Backspace") { e.preventDefault(); press(this, "<"); }
    else if (this.B.f === "name" ? /^[\p{L} .'-]$/u.test(e.key) : /^\d$/.test(e.key)) { e.preventDefault(); press(this, e.key); }
  }
}

const ACTIONS = {
  menu(p) { p.dispatchEvent(new Event("hass-toggle-menu", { bubbles: true, composed: true })); },
  reload() { location.reload(); },
  tab(p, v) { p.S.tab = v; p.S.ed = false; p.draw(); },
  new(p) { p.closePop(); startBooking(p); },
  undo(p) { const u = p._undo; p.$("#to").innerHTML = ""; p._undo = null; u?.(); },
  popx(p) { p.closePop(); },
  callx(p) { p.closePop(); p.call = null; p.draw(); p.ws("clear_call").catch(() => {}); },
  day(p, v) { p.scrollToDay(v); },
  more(p) { p.S.days += 14; p.draw(); },
  room(p, v) { p.S.room = v; p.draw(); },
  range(p, v) { p.S.range = v; p.draw(); },
  froom(p, v) { p.S.froom = v; p.draw(); },
  fd(p, v) { p.S.d = v === "0" ? p.now.d : add(p.S.d, +v); p.draw(); },
  prset(p, v, e) { p.S.pr[e.dataset.k] = v; p.draw(); },
  prday(p, v) { p.S.pr.d = v === "0" ? p.now.d : add(p.S.pr.d, +v); p.draw(); },
  async bonprint(p) {
    const o = p.S.pr;
    if (o.busy) return;
    o.busy = true; p.draw();
    try { await p.ws("receipt", { ...p.receiptArgs(), print: true }); p.toast("Bon gedruckt"); } catch (e) { p.toast(e.message || "Drucken fehlgeschlagen"); }
    o.busy = false; p.softDraw();
  },
  print(p) {
    const app = window.webkit?.messageHandlers?.getExternalAuth || window.externalApp || window.externalAppV2;
    // the companion apps cannot print: open the page in the browser of the device
    if (app) window.open(p.S.pr.url, "_blank"); else { const w = p.$("iframe").contentWindow; w.focus(); w.print(); }
  },
  tbl(p, v, e) {
    if (p.S.ed && !p.B) return;
    if (p.B) p.actions.pickTable(p, e.dataset.id);
    else { p.M = { k: "table", t: e.dataset.id }; p.drawModal(); }
  },
};
if (!customElements.get("table-manager-panel")) customElements.define("table-manager-panel", TableManagerPanel);

