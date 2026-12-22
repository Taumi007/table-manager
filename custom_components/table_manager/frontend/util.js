// Small helpers shared by the views.
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
const P = {
  tel: "M5 3h4l2 5-3 2a12 12 0 0 0 6 6l2-3 5 2v4a2 2 0 0 1-2 2A17 17 0 0 1 3 5a2 2 0 0 1 2-2z",
  menu: "M3 6h18M3 12h18M3 18h18", plus: "M12 5v14M5 12h14", x: "M6 6l12 12M18 6L6 18", l: "M15 5l-7 7 7 7", r: "M9 5l7 7-7 7",
  up: "M6 15l6-6 6 6", dn: "M6 9l6 6 6-6", del: "M21 5H9l-6 7 6 7h12zM12 9l6 6M18 9l-6 6",
  pr: "M7 9V3h10v6M7 17H4V9h16v8h-3M7 14h10v7H7z", ed: "M4 20l1-5L16 4l4 4L9 19z", bin: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13",
};
export const I = (n) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${P[n]}"/></svg>`;
export const chip = (a, v, on, text, cls = "") => `<button class="c ${on ? "on" : ""} ${cls}" data-a="${a}" data-v="${esc(v)}" aria-pressed="${!!on}">${text}</button>`;
export const step = (a, text, attrs = "") => `<span class="st"><button data-a="${a}" data-v="-1" ${attrs} aria-label="weniger">−</button><b class="num">${text}</b><button data-a="${a}" data-v="1" ${attrs} aria-label="mehr">+</button></span>`;
export const dur = (m) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")} h`;
