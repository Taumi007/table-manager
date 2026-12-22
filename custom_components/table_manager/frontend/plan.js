// Floor plan as SVG. The same drawing is used for the plan, its editor and the table selection of a booking.
import { esc } from "./util.js";

export function size(t) {
  let w, h;
  if (t.shape === "round") w = h = Math.min(110, t.seats > 4 ? 50 + t.seats * 2 : 46);
  else if (t.shape === "square") w = h = t.seats > 2 ? 50 : 40;
  else if (t.shape === "seats") { w = t.seats * 30 + 10; h = 26; }
  else { w = 34 + t.seats * 7; h = 42; }
  return t.rot ? [h, w] : [w, h];
}

function tableSvg(t, cls, sub, clickable) {
  const seats = t.shape === "seats";
  const label = seats && sub ? `${t.n} · ${sub}` : t.n;
  if (seats) sub = "";
  const [w, h] = size(t), n = t.seats, k = [], K = (x, y) => k.push(`<circle class="k" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="6"/>`);
  if (t.shape === "round") for (let i = 0; i < n; i++) { const a = (i / n) * 2 * Math.PI - Math.PI / 2; K(Math.cos(a) * (w / 2 + 4), Math.sin(a) * (w / 2 + 4)); }
  else if (seats) for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * 30; t.rot ? K(-w / 2 - 7, o) : K(o, -h / 2 - 7); }
  else if (t.shape === "square" && n <= 4) [[-w / 2 - 3, 0], [w / 2 + 3, 0], [0, -h / 2 - 3], [0, h / 2 + 3]].slice(0, n).forEach((c) => K(...c));
  else { const a = Math.ceil(n / 2), L = t.rot ? h : w; for (let i = 0; i < n; i++) { const f = i < a, c = f ? a : n - a, o = (((f ? i : i - a) + 0.5) / c) * L - L / 2; t.rot ? K(f ? -w / 2 - 3 : w / 2 + 3, o) : K(o, f ? -h / 2 - 3 : h / 2 + 3); } }
  const rot = seats && t.rot ? "rotate(-90)" : "";
  return `<g class="tb ${cls}" ${clickable ? `data-a="tbl"` : ""} data-id="${esc(t.id)}" data-k="t" transform="translate(${t.x} ${t.y})">${k.join("")}${t.shape === "round" ? `<circle class="s" r="${w / 2}"/>` : `<rect class="s" x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="6"/>`}<text text-anchor="middle" transform="${rot}" y="${sub ? -1 : 5}" font-size="${String(label).length > 5 && !seats ? 11 : 16}" font-weight="600">${esc(label)}</text>${sub ? `<text text-anchor="middle" transform="${rot}" y="13" font-size="12.5">${esc(sub)}</text>` : ""}</g>`;
}

const box = (list, pad) => {
  const x = Math.min(...list.map((o) => o.x)), y = Math.min(...list.map((o) => o.y));
  return [x - pad, y - pad, Math.max(...list.map((o) => o.x + o.w)) - x + 2 * pad, Math.max(...list.map((o) => o.y + o.h)) - y + 2 * pad];
};

/**
 * o: {state(t) -> [class, small text], room?, zone? (area or room id shown large), edit?, sel?, zones?(id) -> {text, loose, has}, cls}
 * zones without zone: overview for choosing an area.
 */
export function plan(book, o) {
  const { cfg } = book, area = o.zone && book.area(o.zone), room = area ? area.room : o.zone || o.room;
  const list = room ? [book.room(room)] : o.zones ? cfg.rooms.filter((r) => r.on) : cfg.rooms;
  const vb = box(area ? [area] : list.length ? list : cfg.rooms, area ? 4 : 6), scale = (o.width || 560) / vb[2];
  const hit = (k, id) => (o.edit && o.sel?.k === k && o.sel.id === id ? "selr" : "");
  const label = (z, name, sub, top = 0) => {
    const f = Math.max(10 / scale, Math.min(17 / scale, (z.w * 1.7) / Math.max(name.length, sub.length, 4), (z.h - top) / 2.6)), x = z.x + z.w / 2, y = z.y + top + (z.h - top) / 2 - f * 0.15;
    return `<g pointer-events="none"><text x="${x}" y="${y}" text-anchor="middle" font-size="${f}" font-weight="600">${esc(name)}</text><text x="${x}" y="${y + f * 1.15}" text-anchor="middle" font-size="${f * 0.88}">${esc(sub)}</text></g>`;
  };
  // choosing an area: only rooms and areas, no tables
  if (o.zones && !o.zone) {
    const btn = (id, name, z, extra) => `<rect class="zone ${extra} ${o.zones(id).has ? "has" : ""}" data-a="zone" data-v="${esc(id)}" tabindex="0" role="button" aria-label="${esc(name)}: ${o.zones(id).text}" x="${z.x}" y="${z.y}" width="${z.w}" height="${z.h}" rx="8"/>`;
    return `<svg class="m" viewBox="${vb.join(" ")}" role="group" aria-label="Bereiche">${list.map((r) => {
      const areas = cfg.areas.filter((a) => a.room === r.id), loose = cfg.tables.some((t) => t.room === r.id && !t.area), z = o.zones(r.id);
      if (!areas.length) return btn(r.id, r.name, r, "pickable") + label(r, r.name, z.text);
      const f = Math.min(13 / scale, 26);
      return `<g class="room">${btn(r.id, r.name, r, "rm")}<text x="${r.x + 10}" y="${r.y + f * 1.1}" font-size="${f}" font-weight="600" pointer-events="none">${esc(r.name)}${loose ? ` · ${z.loose}` : ""}</text>${areas.map((a) => btn(a.id, a.name, a, "pickable") + label(a, a.name, o.zones(a.id).text)).join("")}</g>`;
    }).join("")}</svg>`;
  }
  const rooms = list.map((r) => {
    const areas = area ? [area] : cfg.areas.filter((a) => a.room === r.id), tables = cfg.tables.filter((t) => t.room === r.id && (!area || t.area === area.id));
    return `<g ${r.on || o.edit ? "" : 'opacity=".45"'}>
${area ? "" : `<rect class="rm ${hit("r", r.id)}" data-k="r" data-id="${esc(r.id)}" x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" rx="4"/><text class="rl" x="${r.x + 12}" y="${r.y + 23}" pointer-events="none">${esc(r.name)}${r.on ? "" : " · Saison aus"}</text>`}
${areas.map((a) => `<rect class="ar ${hit("a", a.id)}" data-k="a" data-id="${esc(a.id)}" x="${a.x}" y="${a.y}" width="${a.w}" height="${a.h}" rx="8"/>${area ? "" : `<text class="lb" x="${a.x + 9}" y="${a.y + 17}" pointer-events="none">${esc(a.name)}</text>`}`).join("")}
${o.edit ? cfg.combos.filter((c) => !c.all).flatMap((c) => c.t.slice(1).map((id, n) => [book.table(c.t[n]), book.table(id)])).filter(([p, q]) => p && q && p.room === r.id).map(([p, q]) => `<line class="cl" x1="${p.x}" y1="${p.y}" x2="${q.x}" y2="${q.y}"/>`).join("") : ""}
${tables.map((t) => tableSvg(t, ...o.state(t), !o.edit)).join("")}</g>`;
  }).join("");
  const handle = (l, k) => l.filter((x) => o.sel?.k === k && o.sel.id === x.id).map((x) => `<rect data-k="${k}s" data-id="${esc(x.id)}" x="${x.x + x.w - 24}" y="${x.y + x.h - 24}" width="24" height="24" class="hd"/>`).join("");
  return `<svg class="m ${o.cls || ""}" ${o.zone ? `style="max-width:${Math.round(vb[2] * 1.35)}px"` : ""} viewBox="${vb.join(" ")}" role="group" aria-label="Grundriss">${rooms}${o.edit ? handle(cfg.rooms, "r") + handle(cfg.areas, "a") : ""}</svg>`;
}
