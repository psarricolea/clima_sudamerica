/* =============================================================================
   Transiciones climáticas Köppen-Geiger · Sudamérica
   Visor estático (Leaflet + D3 Sankey). Datos generados por los scripts en R/.
   Descripciones de clases y escenarios en js/climas.js.
   ============================================================================= */
(() => {
"use strict";

const DATA = "data/";
const KG = window.KG;
const loc = d3.formatLocale({ decimal: ",", thousands: ".", grouping: [3], currency: ["", ""] });
const fmtKm = (v) => loc.format(",.0f")(v);
const fmtPct = (v) => (v >= 10 ? loc.format(".1f")(v) : v >= 0.1 ? loc.format(".2f")(v) : v >= 0.001 ? loc.format(".3f")(v) : v > 0 ? "<0,001" : "0") + "%";
const fmtPP = (v) => (v > 0 ? "+" : v < 0 ? "−" : "") + loc.format(".1f")(Math.abs(v)) + " pp";
const sspLabel = (s) => s ? `SSP${s[3]}-${s[4]}.${s[5]}` : "";
const perLabel = (p) => p.replace("_", "–");

const GROUPS = {
  A: { code: "A", name_es: "Tropical", hex: "#1f78ff" },
  B: { code: "B", name_es: "Árido", hex: "#f5a500" },
  C: { code: "C", name_es: "Templado", hex: "#6cc644" },
  D: { code: "D", name_es: "Frío (continental)", hex: "#b45ae6" },
  E: { code: "E", name_es: "Polar y alta montaña", hex: "#9aa0a6" },
};
const GROUP_ORDER = ["A", "B", "C", "D", "E"];
const PRESETS = [
  { label: "Cambio observado", f: "1901_1930", t: "1991_2020", title: "1901–1930 → 1991–2020" },
  { label: "Hoy → 2041–2070", f: "1991_2020", t: "2041_2070", title: "1991–2020 → 2041–2070" },
  { label: "Hoy → 2071–2099", f: "1991_2020", t: "2071_2099", title: "1991–2020 → 2071–2099" },
  { label: "Todo el periodo", f: "1901_1930", t: "2071_2099", title: "1901–1930 → 2071–2099" },
];
const MOBILE = matchMedia("(max-width: 860px)");

const S = {
  meta: null, units: null, mapsMeta: null, countriesGeo: null,
  regionGeo: {}, unitCache: {}, layerCache: {},
  country: "SA", region: "", fromIdx: 3, toIdx: 5, ssp: "ssp245",
  level: "all", highlight: true, thr: 0.05, mapLayer: "change", destColor: true,
  selection: null, current: null, tab: "cambios", allClasses: false, openClima: new Set(),
};
let legendById = {}, codeToId = {}, rgbToId = new Map();

/* ---------------------------------------------------------------- utilidades */
const $ = (s) => document.querySelector(s);
const $$ = (s) => document.querySelectorAll(s);
const json = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error(u + " " + r.status); return r.json(); };
const cssVar = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const dark = () => document.documentElement.dataset.theme === "dark";
const tooltip = $("#tooltip");
function showTip(html, ev) {
  tooltip.innerHTML = html; tooltip.classList.add("show");
  const pad = 14, w = tooltip.offsetWidth, h = tooltip.offsetHeight;
  let x = ev.clientX + pad, y = ev.clientY + pad;
  if (x + w > innerWidth - 8) x = ev.clientX - w - pad;
  if (y + h > innerHeight - 8) y = ev.clientY - h - pad;
  tooltip.style.left = Math.max(4, x) + "px"; tooltip.style.top = Math.max(4, y) + "px";
}
const hideTip = () => tooltip.classList.remove("show");
const row = (k, v) => `<div class="tt-row"><span>${k}</span><span>${v}</span></div>`;
const debounce = (f, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => f(...a), ms); }; };

const unitId = () => S.region || S.country;
const periods = () => S.meta.periods;
const isFuture = (p) => S.meta.layers.some((l) => l.period === p && l.future);
const layerId = (p) => isFuture(p) ? `${p}_${S.ssp}` : p;
const pairKey = () => `${layerId(periods()[S.fromIdx])}>${layerId(periods()[S.toIdx])}`;
const keyOf = (id) => S.level === "main" ? legendById[id].code[0] : legendById[id].code;
const info = (k) => S.level === "main" ? GROUPS[k] : legendById[codeToId[k]];
const orderOf = (k) => S.level === "main" ? GROUP_ORDER.indexOf(k) : codeToId[k];
const descOf = (k) => (S.level === "main" ? KG.groups[k] : KG.classes[k]) || { desc: "", crit: "", sa: "" };
const code = (k) => { const it = info(k); return `<span class="code"><span class="sw" style="background:${it.hex}"></span>${it.code}</span>`; };
const lname = (k) => { const n = info(k).name_es; return S.level === "main" ? n.toLowerCase() : n.charAt(0).toLowerCase() + n.slice(1); };

/* ------------------------------------------------------------------- inicio */
async function init() {
  const [meta, units, mapsMeta, countriesGeo] = await Promise.all([
    json(DATA + "meta.json"), json(DATA + "units.json"),
    json(DATA + "maps/maps.json"), json(DATA + "boundaries/countries.geojson"),
  ]);
  Object.assign(S, { meta, units, mapsMeta, countriesGeo });
  meta.legend.forEach((l) => {
    legendById[l.id] = l; codeToId[l.code] = l.id;
    const c = d3.rgb(l.hex); rgbToId.set((c.r << 16) | (c.g << 8) | c.b, l.id);
  });
  if (!meta.ssps.includes(S.ssp)) S.ssp = meta.ssps[0];
  S.toIdx = periods().length - 1;
  S.fromIdx = Math.max(0, periods().indexOf("1991_2020"));
  readHash();
  if (MOBILE.matches) $("#map-legend").open = false;
  buildUnitSelectors(); buildPeriods(); buildSsp(); bindControls(); initMap();
  await update(true);
}

/* --------------------------------------------------------------- controles */
function buildUnitSelectors() {
  const sc = $("#sel-country");
  sc.innerHTML = S.units.map((u) => `<option value="${u.id}">${u.level === "continent" ? "🌎 " : ""}${u.name}</option>`).join("");
  sc.value = S.country;
  sc.onchange = () => setUnit(sc.value, "");
  fillRegions();
  $("#sel-region").onchange = (e) => { S.region = e.target.value; S.selection = null; update(true); };
}
function setUnit(country, region) {
  S.country = country; S.region = region; S.selection = null;
  $("#sel-country").value = country; fillRegions(); update(true);
}
function fillRegions() {
  const sr = $("#sel-region"), u = S.units.find((x) => x.id === S.country);
  if (!u || !u.regions) { sr.innerHTML = `<option value="">Región: todo el continente</option>`; sr.disabled = true; return; }
  sr.disabled = false;
  const regs = [...u.regions].sort((a, b) => a.name.localeCompare(b.name, "es"));
  sr.innerHTML = `<option value="">Todo el país</option>` + regs.map((r) => `<option value="${r.id}">${r.name}</option>`).join("");
  sr.value = S.region;
}

function buildPeriods() {
  const P = periods();
  const opt = (p, i) => `<option value="${i}">${perLabel(p)}</option>`;
  $("#sel-from").innerHTML = P.slice(0, -1).map(opt).join("");
  $("#sel-to").innerHTML = P.map(opt).join("");
  $("#sel-from").onchange = (e) => { S.fromIdx = +e.target.value; if (S.toIdx <= S.fromIdx) S.toIdx = S.fromIdx + 1; S.selection = null; update(); };
  $("#sel-to").onchange = (e) => { S.toIdx = +e.target.value; S.selection = null; update(); };
  $("#presets").innerHTML = PRESETS.filter((p) => P.includes(p.f) && P.includes(p.t))
    .map((p) => `<button data-f="${p.f}" data-t="${p.t}" title="${p.title}">${p.label}</button>`).join("");
  $$("#presets button").forEach((b) => b.onclick = () => {
    S.fromIdx = P.indexOf(b.dataset.f); S.toIdx = P.indexOf(b.dataset.t); S.selection = null; update();
  });
}
function paintPeriods() {
  const P = periods();
  $("#sel-from").value = S.fromIdx;
  $("#sel-to").value = S.toIdx;
  $$("#sel-to option").forEach((o) => (o.disabled = +o.value <= S.fromIdx));
  $$("#presets button").forEach((b) => b.classList.toggle("on", P.indexOf(b.dataset.f) === S.fromIdx && P.indexOf(b.dataset.t) === S.toIdx));
  const fut = isFuture(P[S.toIdx]);
  $("#ssp-block").classList.toggle("off", !fut);
  $("#sel-ssp").disabled = !fut;
  $("#ssp-desc").textContent = fut ? KG.ssp[S.ssp]?.desc || "" : "Solo aplica cuando el periodo final es una proyección (2041–2070 o 2071–2099).";
}
function buildSsp() {
  const el = $("#sel-ssp");
  el.innerHTML = S.meta.ssps.map((s) => `<option value="${s}">${sspLabel(s)} · ${KG.ssp[s]?.short || ""}</option>`).join("");
  el.value = S.ssp;
  el.onchange = () => { S.ssp = el.value; S.selection = null; update(); };
}
function setTab(t) {
  S.tab = t;
  $$(".tabs button").forEach((b) => b.classList.toggle("on", b.dataset.tab === t));
  $$(".tabpane").forEach((p) => (p.hidden = p.dataset.pane !== t));
  if (t === "diagrama") renderSankey();
}
function bindControls() {
  $$("#seg-level button").forEach((b) => b.onclick = () => {
    S.level = b.dataset.level; S.selection = null; S.openClima.clear(); update();
  });
  $$(".tabs button").forEach((b) => b.onclick = () => setTab(b.dataset.tab));
  $("#chk-highlight").onchange = (e) => { S.highlight = e.target.checked; renderSankey(); };
  $("#sel-thr").onchange = (e) => { S.thr = +e.target.value; renderSankey(); };
  $("#chk-allclasses").onchange = (e) => { S.allClasses = e.target.checked; renderClimas(); };
  $$(".map-ctl .seg button").forEach((b) => b.onclick = () => setMapLayer(b.dataset.layer));
  $("#rng-opacity").oninput = (e) => overlay && overlay.setOpacity(+e.target.value);
  $("#chk-dest").onchange = (e) => { S.destColor = e.target.checked; renderMap(); };
  $("#btn-csv").onclick = downloadCsv;
  $("#btn-about").onclick = () => $("#dlg-about").showModal();
  $("#btn-theme").onclick = () => setTheme(dark() ? "light" : "dark");
  $("#btn-share").onclick = async () => {
    const t = $("#btn-share .t"), old = t.textContent;
    try {
      if (navigator.share && MOBILE.matches) { await navigator.share({ title: document.title, url: location.href }); return; }
      await navigator.clipboard.writeText(location.href); t.textContent = "¡Copiado!"; $("#btn-share .i").textContent = "✓";
    } catch { t.textContent = "Copie la URL"; }
    setTimeout(() => { t.textContent = old; $("#btn-share .i").textContent = "🔗"; }, 1500);
  };
  $("#btn-expand").onclick = () => {
    const big = $(".layout").classList.toggle("map-big");
    $("#btn-expand").textContent = big ? "⤡" : "⤢";
    $("#btn-expand").setAttribute("aria-label", big ? "Reducir mapa" : "Ampliar mapa");
    setTimeout(() => map.invalidateSize(), 260);
  };
  addEventListener("resize", debounce(() => { if (S.tab === "diagrama") renderSankey(); map && map.invalidateSize(); }, 150));
}
function setMapLayer(l) {
  S.mapLayer = l;
  $$(".map-ctl .seg button").forEach((x) => x.classList.toggle("on", x.dataset.layer === l));
  renderMap();
}
function paintLevel() {
  $$("#seg-level button").forEach((x) => x.classList.toggle("on", x.dataset.level === S.level));
}

/* -------------------------------------------------------------------- tema */
function setTheme(t) {
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem("kg-theme", t); } catch (e) { /* sin almacenamiento */ }
  document.querySelector('meta[name="theme-color"]').content = t === "dark" ? "#171a1e" : "#ffffff";
  setBasemap();
  if (S.current) { updateMapUnit(false); renderMap(); if (S.tab === "diagrama") renderSankey(); }
}

/* -------------------------------------------------------------- estado/hash */
function writeHash() {
  const h = new URLSearchParams({ u: unitId(), f: periods()[S.fromIdx], t: periods()[S.toIdx], s: S.ssp, n: S.level });
  history.replaceState(null, "", "#" + h.toString());
}
function readHash() {
  const h = new URLSearchParams(location.hash.slice(1));
  const P = periods();
  if (h.get("f") && P.includes(h.get("f"))) S.fromIdx = P.indexOf(h.get("f"));
  if (h.get("t") && P.includes(h.get("t"))) S.toIdx = P.indexOf(h.get("t"));
  if (S.fromIdx >= S.toIdx) { S.fromIdx = 0; S.toIdx = P.length - 1; }
  if (h.get("s") && S.meta.ssps.includes(h.get("s"))) S.ssp = h.get("s");
  if (h.get("n") === "main") S.level = "main";
  const u = h.get("u");
  if (u) {
    if (S.units.some((x) => x.id === u)) { S.country = u; S.region = ""; }
    else { const c = S.units.find((x) => x.regions && x.regions.some((r) => r.id === u)); if (c) { S.country = c.id; S.region = u; } }
  }
}

/* ------------------------------------------------------------------ datos */
async function loadUnit(id) {
  if (!S.unitCache[id]) S.unitCache[id] = await json(`${DATA}transitions/${id}.json`);
  return S.unitCache[id];
}
function computeFlows(unit) {
  const raw = unit.flows[pairKey()] || [];
  const m = new Map(); let total = 0;
  const fromT = new Map(), toT = new Map();
  let changedClass = 0, changedGroup = 0;
  for (const [a, b, area] of raw) {
    total += area;
    if (a !== b) changedClass += area;
    if (legendById[a].code[0] !== legendById[b].code[0]) changedGroup += area;
    const ka = keyOf(a), kb = keyOf(b), k = ka + ">" + kb;
    m.set(k, (m.get(k) || 0) + area);
    fromT.set(ka, (fromT.get(ka) || 0) + area);
    toT.set(kb, (toT.get(kb) || 0) + area);
  }
  const flows = [...m].map(([k, area]) => { const [from, to] = k.split(">"); return { from, to, area }; });
  return { flows, total, fromT, toT, changedClass, changedGroup };
}
function netChanges(c) {
  const keys = new Set([...c.fromT.keys(), ...c.toT.keys()]), t = c.total || 1;
  return [...keys].map((k) => ({ k, a: c.fromT.get(k) || 0, b: c.toT.get(k) || 0, d: (((c.toT.get(k) || 0) - (c.fromT.get(k) || 0)) / t) * 100 }));
}

/* ----------------------------------------------------------------- update */
async function update(refit = false) {
  paintPeriods(); paintLevel(); writeHash();
  const unit = await loadUnit(unitId());
  S.current = { unit, ...computeFlows(unit) };
  renderSummary(); renderKpis(); renderSelBox(); renderTable(); renderClimas();
  if (S.tab === "diagrama") renderSankey();
  await updateMapUnit(refit);
  renderMap();
}

function ctxLine() {
  const F = perLabel(periods()[S.fromIdx]), T = perLabel(periods()[S.toIdx]);
  const fut = isFuture(periods()[S.toIdx]);
  return { F, T, fut, txt: `${F} → ${T}${fut ? ` · ${sspLabel(S.ssp)} (${KG.ssp[S.ssp]?.short.toLowerCase() || ""})` : ""}` };
}

function renderSummary() {
  const c = S.current, t = c.total || 1, { F, T, txt } = ctxLine();
  if (!c.total) { $("#summary").innerHTML = `<span class="unit">${c.unit.name}</span><span class="ctx">${txt}</span>Sin datos para esta combinación.`; return; }
  const top = c.flows.filter((f) => f.from !== f.to).sort((a, b) => b.area - a.area)[0];
  const net = netChanges(c).sort((a, b) => b.d - a.d);
  const up = net[0], down = net[net.length - 1];
  const pc = (S.level === "main" ? c.changedGroup : c.changedClass) / t * 100;
  let s = `<span class="unit">${c.unit.name}</span><span class="ctx">${txt} · ${fmtKm(c.total)} km²</span>`;
  s += `Entre ${F} y ${T}, el <b>${fmtPct(pc)}</b> del territorio cambia de ${S.level === "main" ? "grupo climático" : "clima"}. `;
  if (top) s += `El cambio más extenso es de ${code(top.from)} (${lname(top.from)}) a ${code(top.to)} (${lname(top.to)}), en el ${fmtPct(top.area / t * 100)} del territorio. `;
  if (up && up.d > 0.05) s += `Se expande sobre todo ${code(up.k)} (${fmtPP(up.d)})`;
  if (down && down.d < -0.05) s += `${up && up.d > 0.05 ? " y" : ""} retrocede ${code(down.k)} (${fmtPP(down.d)})`;
  if ((up && up.d > 0.05) || (down && down.d < -0.05)) s += ".";
  $("#summary").innerHTML = s;
}

function renderKpis() {
  const c = S.current, t = c.total || 1;
  const pc = (c.changedClass / t) * 100, pg = (c.changedGroup / t) * 100;
  const net = netChanges(c).sort((a, b) => b.d - a.d);
  const up = net[0], down = net[net.length - 1];
  const kv = (x, cls, lbl) => x && Math.abs(x.d) > 0.005
    ? `<div class="kpi"><div class="v">${code(x.k)}</div><div class="k">${lbl}: <b class="${cls}">${fmtPP(x.d)}</b></div></div>`
    : `<div class="kpi"><div class="v">—</div><div class="k">${lbl}</div></div>`;
  $("#kpis").innerHTML = `
    <div class="kpi"><div class="v">${fmtPct(pc)}</div><div class="k">cambia de clase climática</div><div class="bar"><i style="width:${Math.min(100, pc)}%"></i></div></div>
    <div class="kpi"><div class="v">${fmtPct(pg)}</div><div class="k">cambia de grupo (A/B/C/D/E)</div><div class="bar"><i style="width:${Math.min(100, pg)}%"></i></div></div>
    ${kv(up && up.d > 0 ? up : null, "up", "más se expande")}${kv(down && down.d < 0 ? down : null, "down", "más retrocede")}`;
}

/* --------------------------------------------------- detalle de selección */
function climaBlock(k, full) {
  const it = info(k), d = descOf(k);
  return `<div class="cl"><div class="nm"><span class="sw" style="background:${it.hex}"></span>${it.code} · ${it.name_es}</div>
    <div>${d.desc}</div>${full ? `${d.crit ? `<div class="muted">Criterio: ${d.crit}</div>` : ""}${d.sa ? `<div class="muted">En Sudamérica: ${d.sa}</div>` : ""}` : ""}</div>`;
}
function renderSelBox() {
  const el = $("#selbox"), sel = S.selection, c = S.current;
  if (!sel || !c.total) { el.hidden = true; el.innerHTML = ""; return; }
  const { F, T } = ctxLine(), t = c.total;
  let h;
  if (sel.type === "link") {
    const f = c.flows.find((x) => x.from === sel.from && x.to === sel.to), a = f ? f.area : 0;
    h = `<h4>${code(sel.from)}<span class="arrow">→</span>${code(sel.to)}</h4>
      <div class="stats"><div><span>Superficie:</span> <b>${fmtKm(a)} km²</b></div>
      <div><span>Del territorio:</span> <b>${fmtPct(a / t * 100)}</b></div>
      <div><span>Del ${info(sel.from).code} de ${F}:</span> <b>${fmtPct(a / (c.fromT.get(sel.from) || 1) * 100)}</b></div></div>
      ${climaBlock(sel.from, false)}${climaBlock(sel.to, false)}`;
  } else {
    const a = c.fromT.get(sel.k) || 0, b = c.toT.get(sel.k) || 0;
    const kept = (c.flows.find((x) => x.from === sel.k && x.to === sel.k) || {}).area || 0;
    h = `<h4>${code(sel.k)} · ${info(sel.k).name_es}</h4>
      <div class="stats"><div><span>${F}:</span> <b>${fmtPct(a / t * 100)}</b></div><div><span>${T}:</span> <b>${fmtPct(b / t * 100)}</b></div>
      <div><span>Cambio neto:</span> <b>${fmtPP((b - a) / t * 100)}</b></div>
      ${a ? `<div><span>Se mantiene:</span> <b>${fmtPct(kept / a * 100)}</b></div>` : ""}</div>
      ${climaBlock(sel.k, true)}
      <div class="muted" style="font-size:12px;margin-top:6px">${sel.side === "L" ? `El mapa muestra a qué clima pasa la superficie ${info(sel.k).code} de ${F}.` : `El mapa muestra de qué clima proviene la superficie ${info(sel.k).code} de ${T}.`}</div>`;
  }
  el.innerHTML = `<button class="x" aria-label="Quitar selección">Quitar ✕</button>${h}`;
  el.hidden = false;
  el.querySelector(".x").onclick = () => toggleSel(S.selection);
}
function toggleSel(s, reveal) {
  const cur = S.selection;
  const same = cur && s && cur.type === s.type && cur.from === s.from && cur.to === s.to && cur.side === s.side && cur.k === s.k;
  S.selection = same || !s ? null : s;
  renderSelBox(); renderTable(); renderMap();
  if (S.tab === "diagrama") renderSankey();
  if (reveal && S.selection) $("#selbox").scrollIntoView({ block: "nearest", behavior: "smooth" });
}

/* ----------------------------------------------------------------- Sankey */
function renderSankey() {
  const c = S.current, el = $("#sankey");
  if (!c) return;
  const { F, T, fut, txt } = ctxLine();
  $("#sankey-sub").textContent = `${c.unit.name} · ${txt} · ${fmtKm(c.total)} km²`;
  $("#sankey-howto").textContent = MOBILE.matches ? "Toque una franja o un clima para ver el detalle y filtrar el mapa." : "Pase el cursor para ver cifras; haga clic para ver el detalle y filtrar el mapa.";
  el.innerHTML = "";
  if (!c.total) { el.innerHTML = `<div class="empty">Sin datos para esta combinación.</div>`; $("#sankey-foot").textContent = ""; return; }

  const thr = (S.thr / 100) * c.total;
  const shown = c.flows.filter((f) => f.area >= thr);
  const hiddenArea = c.flows.filter((f) => f.area < thr).reduce((s, f) => s + f.area, 0);
  const nodes = [], seen = new Set();
  const addNode = (side, k) => { const id = side + ":" + k; if (!seen.has(id)) { seen.add(id); nodes.push({ id, side, k, order: orderOf(k) }); } };
  shown.forEach((f) => { addNode("L", f.from); addNode("R", f.to); });
  const links = shown.map((f) => ({ source: "L:" + f.from, target: "R:" + f.to, value: f.area, f }));

  const W = el.clientWidth || 460, narrow = W < 480;
  const nMax = Math.max(nodes.filter((n) => n.side === "L").length, nodes.filter((n) => n.side === "R").length);
  const H = Math.max(280, Math.min(900, nMax * (narrow ? 22 : 24) + 60));
  const m = { t: 26, r: narrow ? 76 : 100, b: 8, l: narrow ? 76 : 100 };
  const sankey = d3.sankey().nodeId((d) => d.id).nodeWidth(narrow ? 12 : 14).nodePadding(S.level === "main" ? 14 : 6)
    .nodeSort((a, b) => a.order - b.order).linkSort(null)
    .extent([[m.l, m.t], [W - m.r, H - m.b]]);
  const g = sankey({ nodes: nodes.map((d) => ({ ...d })), links: links.map((d) => ({ ...d })) });
  g.links.sort((a, b) => (a.f.from === a.f.to) - (b.f.from === b.f.to) || b.value - a.value);

  const svg = d3.select(el).append("svg").attr("viewBox", `0 0 ${W} ${H}`).attr("height", H)
    .attr("role", "img").attr("aria-label", `Diagrama de transiciones climáticas ${F} a ${T}`);
  svg.append("text").attr("class", "period-h").attr("x", m.l).attr("y", 14).text(F);
  svg.append("text").attr("class", "period-h").attr("x", W - m.r + 14).attr("y", 14).attr("text-anchor", "end").text(fut && !narrow ? `${T} · ${sspLabel(S.ssp)}` : T);

  const sel = S.selection, keep = cssVar("--keep");
  const linkActive = (l) => !sel || (sel.type === "link" ? l.f.from === sel.from && l.f.to === sel.to
    : sel.side === "L" ? l.f.from === sel.k : l.f.to === sel.k);
  const baseOpacity = (l) => {
    const same = l.f.from === l.f.to;
    if (sel) return linkActive(l) ? (same ? 0.55 : 0.85) : 0.06;
    if (!S.highlight) return 0.5;
    return same ? (dark() ? 0.22 : 0.45) : 0.72;
  };
  const linkColor = (l) => (S.highlight && l.f.from === l.f.to) ? keep : info(l.f.from).hex;
  const isMouse = (ev) => ev.pointerType === "mouse";

  svg.append("g").selectAll("path").data(g.links).join("path")
    .attr("class", "link").attr("d", d3.sankeyLinkHorizontal())
    .attr("stroke", linkColor).attr("stroke-opacity", baseOpacity)
    .attr("stroke-width", (d) => Math.max(1, d.width))
    .on("pointermove", (ev, d) => {
      if (!isMouse(ev)) return;
      const a = info(d.f.from), b = info(d.f.to);
      showTip(`<b>${code(d.f.from)} → ${code(d.f.to)}</b>
        <div class="tt-d">${a.name_es} → ${b.name_es}</div>
        ${row("Área", fmtKm(d.value) + " km²")}${row("% del territorio", fmtPct((d.value / c.total) * 100))}
        ${row(`% de ${a.code} en ${F}`, fmtPct((d.value / c.fromT.get(d.f.from)) * 100))}
        ${d.f.from === d.f.to ? `<div class="muted">Se mantiene (sin cambio)</div>` : ""}`, ev);
    })
    .on("pointerleave", hideTip)
    .on("click", (ev, d) => { hideTip(); toggleSel({ type: "link", from: d.f.from, to: d.f.to }, true); });

  const node = svg.append("g").selectAll("g").data(g.nodes).join("g").attr("class", "node");
  node.append("rect").attr("x", (d) => d.x0).attr("y", (d) => d.y0)
    .attr("width", (d) => d.x1 - d.x0).attr("height", (d) => Math.max(1, d.y1 - d.y0))
    .attr("rx", 2).attr("fill", (d) => info(d.k).hex)
    .attr("opacity", (d) => !sel || (sel.type === "node" && sel.side === d.side && sel.k === d.k) ||
      (sel.type === "link" && ((d.side === "L" && d.k === sel.from) || (d.side === "R" && d.k === sel.to))) ? 1 : 0.35)
    .on("pointermove", (ev, d) => {
      if (!isMouse(ev)) return;
      const it = info(d.k), tot = (d.side === "L" ? c.fromT : c.toT).get(d.k) || 0;
      showTip(`<b>${code(d.k)}</b> · ${it.name_es}<div class="tt-d">${descOf(d.k).desc}</div>
        ${row("Periodo", d.side === "L" ? F : T)}${row("% del territorio", fmtPct((tot / c.total) * 100))}
        <div class="muted">Clic para ver el detalle</div>`, ev);
    })
    .on("pointerleave", hideTip)
    .on("click", (ev, d) => { hideTip(); toggleSel({ type: "node", side: d.side, k: d.k }, true); });

  const lbl = node.append("text")
    .attr("x", (d) => d.side === "L" ? d.x0 - 5 : d.x1 + 5)
    .attr("y", (d) => (d.y0 + d.y1) / 2).attr("dy", "0.35em")
    .attr("text-anchor", (d) => d.side === "L" ? "end" : "start")
    .style("font-size", narrow ? "10.5px" : null);
  lbl.append("tspan").text((d) => info(d.k).code + " ");
  lbl.append("tspan").attr("class", "pct").text((d) => fmtPct((((d.side === "L" ? c.fromT : c.toT).get(d.k) || 0) / c.total) * 100));
  ["L", "R"].forEach((side) => {
    let last = -Infinity;
    lbl.filter((d) => d.side === side).sort((a, b) => a.y0 - b.y0).each(function (d) {
      const y = (d.y0 + d.y1) / 2;
      if (y - last < 11) d3.select(this).attr("display", "none"); else last = y;
    });
  });

  $("#sankey-foot").textContent = (hiddenArea > 0 ? `Flujos ocultos bajo el umbral: ${fmtPct((hiddenArea / c.total) * 100)} del área. ` : "") +
    (S.highlight ? "Gris = superficie que mantiene su clima; color = clima de origen que cambia." : "Color = clima de origen.");
}

/* ---------------------------------------------------- lista de cambios */
function renderTable() {
  const c = S.current, list = $("#chg-list");
  const ch = c.flows.filter((f) => f.from !== f.to).sort((a, b) => b.area - a.area).slice(0, 12);
  if (!ch.length) { list.innerHTML = `<li class="muted" style="display:block">Sin cambios de clima en esta combinación.</li>`; return; }
  const max = ch[0].area;
  list.innerHTML = ch.map((f, i) => {
    const a = info(f.from), b = info(f.to);
    const on = S.selection && S.selection.type === "link" && S.selection.from === f.from && S.selection.to === f.to;
    return `<li data-f="${f.from}" data-t="${f.to}" class="${on ? "sel" : ""}" tabindex="0">
      <span class="n">${i + 1}</span>
      <span class="h">${code(f.from)}<span class="arrow">→</span>${code(f.to)}</span>
      <span class="p">${fmtPct((f.area / c.total) * 100)}</span>
      <span class="d">${a.name_es} → ${b.name_es}</span>
      <span class="a">${fmtKm(f.area)} km² · ${fmtPct((f.area / c.fromT.get(f.from)) * 100)} de ${a.code}</span>
      <span class="bar"><i style="width:${(f.area / max) * 100}%;background:${b.hex}"></i></span></li>`;
  }).join("");
  list.querySelectorAll("li[data-f]").forEach((li) => {
    const go = () => toggleSel({ type: "link", from: li.dataset.f, to: li.dataset.t }, true);
    li.onclick = go; li.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } };
  });
}

/* ---------------------------------------------------- guía de climas */
function renderClimas() {
  const c = S.current, t = c.total || 1, main = S.level === "main";
  const { F, T } = ctxLine();
  $("#howto").innerHTML = main
    ? `<p>Köppen-Geiger agrupa los climas en <b>cinco grandes grupos</b> según la temperatura y la disponibilidad de agua. Cambie a «30 clases climáticas» para ver los subtipos.</p>`
    : `<p>Cada código Köppen-Geiger combina hasta tres letras:</p><dl>${KG.letters.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join("")}</dl>`;
  const net = new Map(netChanges(c).map((x) => [x.k, x]));
  let keys = main ? GROUP_ORDER.slice() : S.meta.legend.map((l) => l.code);
  if (!S.allClasses) keys = keys.filter((k) => net.has(k) && (net.get(k).a > 0 || net.get(k).b > 0));
  $("#climas-sub").textContent = S.allClasses
    ? `Todas las ${main ? "categorías" : "clases"} Köppen-Geiger. Porcentajes para ${c.unit.name}, ${F} → ${T}.`
    : `${keys.length} ${main ? "grupos presentes" : "climas presentes"} en ${c.unit.name} (${F} → ${T}). Toque uno para leer su descripción.`;
  let html = "", lastG = null;
  keys.forEach((k) => {
    const it = info(k), d = descOf(k), n = net.get(k) || { a: 0, b: 0, d: 0 };
    if (!main && k[0] !== lastG) { lastG = k[0]; html += `<div class="grp-h"><span class="sw" style="background:${GROUPS[lastG].hex}"></span>${lastG} · ${GROUPS[lastG].name_es} <small>— ${KG.groups[lastG].desc.split(":")[0]}</small></div>`; }
    const dcls = Math.abs(n.d) < 0.05 ? "eq" : n.d > 0 ? "up" : "down";
    const tr = n.a || n.b ? `${fmtPct(n.a / t * 100)} → ${fmtPct(n.b / t * 100)} del territorio` : "No presente en este territorio";
    html += `<details class="clima" data-k="${k}" ${S.openClima.has(k) ? "open" : ""}>
      <summary><span class="sw big" style="background:${it.hex}"></span>
        <span class="nm">${it.code} <span>${it.name_es}</span></span>
        <span class="dl ${dcls}">${n.a || n.b ? (dcls === "eq" ? "≈ 0" : fmtPP(n.d)) : ""}</span>
        <span class="tr">${tr}</span></summary>
      <div class="body"><p>${d.desc}</p>
        ${d.crit ? `<p><span class="k">Criterio:</span> ${d.crit}</p>` : ""}
        ${d.sa ? `<p><span class="k">Dónde se encuentra en Sudamérica:</span> ${d.sa}</p>` : ""}
        ${n.a || n.b ? `<button class="small" data-show="${k}">Ver en el mapa</button>` : ""}</div></details>`;
  });
  const list = $("#climas-list");
  list.innerHTML = html;
  list.querySelectorAll("details.clima").forEach((dt) => dt.addEventListener("toggle", () => {
    dt.open ? S.openClima.add(dt.dataset.k) : S.openClima.delete(dt.dataset.k);
  }));
  list.querySelectorAll("button[data-show]").forEach((b) => b.onclick = () => showClassOnMap(b.dataset.show));
}
function showClassOnMap(k) {
  const c = S.current, inEnd = (c.toT.get(k) || 0) > 0;
  setMapLayer(inEnd ? "to" : "from");
  S.selection = null;
  toggleSel({ type: "node", side: inEnd ? "R" : "L", k }, false);
  if (MOBILE.matches) $("#panel").scrollTo({ top: 0, behavior: "smooth" });
}

function downloadCsv() {
  const c = S.current, F = periods()[S.fromIdx], T = periods()[S.toIdx];
  const lines = [["unidad", "periodo_inicio", "periodo_fin", "escenario", "clase_inicio", "nombre_inicio", "clase_fin", "nombre_fin", "area_km2", "pct_territorio", "pct_clase_inicio"].join(",")];
  [...c.flows].sort((a, b) => b.area - a.area).forEach((f) => {
    const a = info(f.from), b = info(f.to);
    lines.push([`"${c.unit.name}"`, F, T, isFuture(T) ? sspLabel(S.ssp) : "", a.code, `"${a.name_es}"`, b.code, `"${b.name_es}"`,
      f.area.toFixed(2), ((f.area / c.total) * 100).toFixed(4), ((f.area / c.fromT.get(f.from)) * 100).toFixed(4)].join(","));
  });
  const blob = new Blob(["﻿" + lines.join("\n")], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `transiciones_${unitId()}_${F}_${T}${isFuture(T) ? "_" + S.ssp : ""}_${S.level}.csv`;
  a.click(); URL.revokeObjectURL(a.href);
}

/* -------------------------------------------------------------------- mapa */
let map, overlay, baseLyr, refLyr, countriesLyr, regionsLyr, maskLyr, outlineLyr, unitClicked = false;
const ESRI = "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/";
function setBasemap() {
  if (!map) return;
  const v = dark() ? "Dark_Gray" : "Light_Gray";
  if (baseLyr) map.removeLayer(baseLyr);
  if (refLyr) map.removeLayer(refLyr);
  baseLyr = L.tileLayer(`${ESRI}World_${v}_Base/MapServer/tile/{z}/{y}/{x}`, {
    attribution: "Tiles &copy; Esri &mdash; Esri, HERE, Garmin, &copy; OpenStreetMap", maxZoom: 16 }).addTo(map);
  refLyr = L.tileLayer(`${ESRI}World_${v}_Reference/MapServer/tile/{z}/{y}/{x}`, { pane: "labels", maxZoom: 16 }).addTo(map);
  baseLyr.bringToBack();
  if (countriesLyr) countriesLyr.setStyle(countryStyle());
}
const countryStyle = () => ({ color: dark() ? "#cfd5dc" : "#55606c", weight: 0.8, opacity: 0.6, fill: true, fillOpacity: 0 });

function initMap() {
  map = L.map("map", { zoomControl: false, minZoom: 2, maxZoom: 10, worldCopyJump: false, tap: true })
    .setView([-20, -60], 3);
  L.control.zoom({ position: "bottomright" }).addTo(map);
  map.createPane("labels"); map.getPane("labels").style.zIndex = 450; map.getPane("labels").style.pointerEvents = "none";
  setBasemap();
  overlay = L.imageOverlay("data:image/gif;base64,R0lGODlhAQABAAAAACwAAAAAAQABAAA=", S.mapsMeta.bounds,
    { opacity: +$("#rng-opacity").value, className: "kg-overlay" }).addTo(map);
  overlay.getElement().style.imageRendering = "pixelated";
  countriesLyr = L.geoJSON(S.countriesGeo, {
    style: countryStyle,
    onEachFeature: (f, l) => {
      if (!MOBILE.matches) l.bindTooltip(f.properties.name, { sticky: true, className: "unit-tt" });
      l.on("click", () => { if (S.country !== f.properties.id) { unitClicked = true; setUnit(f.properties.id, ""); } });
    },
  }).addTo(map);
  map.on("click", (e) => { if (unitClicked) { unitClicked = false; return; } pointInfo(e.latlng); });
}

async function pointInfo(latlng) {
  const fromId = layerId(periods()[S.fromIdx]), toId = layerId(periods()[S.toIdx]);
  const [A, B] = await Promise.all([loadLayerClasses(fromId), loadLayerClasses(toId)]);
  const b = overlay.getBounds();
  const nw = map.latLngToLayerPoint(b.getNorthWest()), se = map.latLngToLayerPoint(b.getSouthEast()), p = map.latLngToLayerPoint(latlng);
  const x = Math.floor(((p.x - nw.x) / (se.x - nw.x)) * A.w), y = Math.floor(((p.y - nw.y) / (se.y - nw.y)) * A.h);
  if (x < 0 || y < 0 || x >= A.w || y >= A.h) return;
  const a = A.cls[y * A.w + x], bb = B.cls[y * B.w + x];
  if (!a || !bb) return;
  const ka = keyOf(a), kb = keyOf(bb), { F, T } = ctxLine();
  const r = (k, per) => { const it = info(k); return `<div class="pt-row"><span class="sw" style="background:${it.hex}"></span><div><b>${it.code}</b> · ${it.name_es}<small>${per}</small></div></div>`; };
  L.popup({ autoPan: true, maxWidth: 260 }).setLatLng(latlng).setContent(
    `<div class="pt-h">Clima en este punto</div>${r(ka, F)}${r(kb, T)}
     <div class="muted" style="margin-top:4px">${ka === kb ? "Mantiene su clima." : "<b>Cambia de clima.</b>"} Toque «Guía de climas» para más detalle.</div>`).openOn(map);
}

async function getRegionsGeo(iso) {
  if (!S.regionGeo[iso]) S.regionGeo[iso] = await json(`${DATA}boundaries/${iso}.geojson`);
  return S.regionGeo[iso];
}

async function updateMapUnit(refit) {
  if (regionsLyr) { map.removeLayer(regionsLyr); regionsLyr = null; }
  if (maskLyr) { map.removeLayer(maskLyr); maskLyr = null; }
  if (outlineLyr) { map.removeLayer(outlineLyr); outlineLyr = null; }
  const dk = dark();
  let features;
  if (S.country === "SA") {
    features = S.countriesGeo.features;
  } else {
    const geo = await getRegionsGeo(S.country);
    regionsLyr = L.geoJSON(geo, {
      style: (f) => ({ color: dk ? "#cfd5dc" : "#55606c", weight: f.properties.id === S.region ? 2 : 0.5, opacity: 0.6, fill: true, fillOpacity: 0 }),
      onEachFeature: (f, l) => {
        if (!MOBILE.matches) l.bindTooltip(f.properties.name, { sticky: true, className: "unit-tt" });
        l.on("click", () => {
          if (S.region === f.properties.id) return;
          unitClicked = true; S.region = f.properties.id; S.selection = null; $("#sel-region").value = S.region; update(false);
        });
      },
    }).addTo(map);
    features = S.region ? geo.features.filter((f) => f.properties.id === S.region)
      : S.countriesGeo.features.filter((f) => f.properties.id === S.country);
  }
  // "Spotlight": atenúa todo lo que queda fuera de la unidad
  const holes = [];
  const addGeom = (g) => {
    if (!g) return;
    if (g.type === "Polygon") holes.push(g.coordinates[0].map(([x, y]) => [y, x]));
    else if (g.type === "MultiPolygon") g.coordinates.forEach((p) => holes.push(p[0].map(([x, y]) => [y, x])));
    else if (g.type === "GeometryCollection") g.geometries.forEach(addGeom);
  };
  features.forEach((f) => addGeom(f.geometry));
  const world = [[-89, -179.9], [-89, 179.9], [89, 179.9], [89, -179.9]];
  maskLyr = L.polygon([world, ...holes], { stroke: false, fillColor: dk ? "#05070a" : "#ffffff", fillOpacity: dk ? 0.6 : 0.65, interactive: false }).addTo(map);
  outlineLyr = L.geoJSON({ type: "FeatureCollection", features }, { style: { color: dk ? "#ffffff" : "#1b2430", weight: 1.6, opacity: 0.9, fill: false }, interactive: false }).addTo(map);
  if (regionsLyr) regionsLyr.bringToFront();
  if (refit || S.region) {
    const u = S.region ? S.units.find((x) => x.id === S.country).regions.find((r) => r.id === S.region)
      : S.units.find((x) => x.id === S.country);
    const b = u.bbox; map.fitBounds([[b[1], b[0]], [b[3], b[2]]], { padding: MOBILE.matches ? [12, 12] : [30, 30], maxZoom: 8 });
  }
}

function loadLayerClasses(id) {
  if (S.layerCache[id]) return S.layerCache[id];
  S.layerCache[id] = new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => {
      const cv = document.createElement("canvas"); cv.width = img.width; cv.height = img.height;
      const ctx = cv.getContext("2d", { willReadFrequently: true });
      ctx.drawImage(img, 0, 0);
      const px = ctx.getImageData(0, 0, img.width, img.height).data;
      const cls = new Uint8Array(img.width * img.height);
      for (let i = 0, j = 0; i < cls.length; i++, j += 4) {
        if (px[j + 3] < 128) continue;
        cls[i] = rgbToId.get((px[j] << 16) | (px[j + 1] << 8) | px[j + 2]) || 0;
      }
      res({ w: img.width, h: img.height, cls });
    };
    img.onerror = rej;
    img.src = `${DATA}maps/${id}.png`;
  });
  return S.layerCache[id];
}

let mapToken = 0;
async function renderMap() {
  const tok = ++mapToken;
  const st = $("#map-status"); st.textContent = "Calculando mapa…"; st.classList.add("show");
  const fromId = layerId(periods()[S.fromIdx]), toId = layerId(periods()[S.toIdx]);
  const [A, B] = await Promise.all([loadLayerClasses(fromId), loadLayerClasses(toId)]);
  if (tok !== mapToken) return;
  const cv = document.createElement("canvas"); cv.width = A.w; cv.height = A.h;
  const ctx = cv.getContext("2d"); const out = ctx.createImageData(A.w, A.h); const o = out.data;
  const main = S.level === "main";
  const colOf = {};
  const col = (id) => colOf[id] || (colOf[id] = (() => { const c = d3.rgb(main ? GROUPS[legendById[id].code[0]].hex : legendById[id].hex); return [c.r, c.g, c.b]; })());
  const kk = (id) => main ? legendById[id].code[0] : legendById[id].code;
  const sel = S.selection, CH = d3.rgb(cssVar("--change")), CHc = [CH.r, CH.g, CH.b];
  const GREY = dark() ? [74, 80, 88, 150] : [196, 201, 208, 175];
  const present = new Map();
  for (let i = 0, j = 0; i < A.cls.length; i++, j += 4) {
    const a = A.cls[i], b = B.cls[i];
    if (!a || !b) continue;
    const ka = kk(a), kb = kk(b);
    let c = null, alpha = 255;
    if (S.mapLayer === "from") { c = col(a); if (sel && !matchSel(sel, ka, kb)) alpha = 35; else present.set(ka, a); }
    else if (S.mapLayer === "to") { c = col(b); if (sel && !matchSel(sel, ka, kb)) alpha = 35; else present.set(kb, b); }
    else {
      const changed = ka !== kb;
      const hit = sel ? matchSel(sel, ka, kb) && (sel.type === "link" || changed) : changed;
      if (hit) {
        const useOrigin = sel && sel.type === "node" && sel.side === "R";
        c = S.destColor || sel ? col(useOrigin ? a : b) : CHc;
        present.set(useOrigin ? ka : kb, useOrigin ? a : b);
      } else { c = GREY; alpha = GREY[3]; }
    }
    o[j] = c[0]; o[j + 1] = c[1]; o[j + 2] = c[2]; o[j + 3] = alpha;
  }
  ctx.putImageData(out, 0, 0);
  if (tok !== mapToken) return;
  overlay.setUrl(cv.toDataURL());
  st.classList.remove("show");
  renderLegend(present);
}
function matchSel(sel, ka, kb) {
  if (sel.type === "link") return ka === sel.from && kb === sel.to;
  return sel.side === "L" ? ka === sel.k : kb === sel.k;
}

function renderLegend(present) {
  const sel = S.selection, { F, T } = ctxLine();
  let title;
  if (S.mapLayer === "from") title = `Clima ${F}`;
  else if (S.mapLayer === "to") title = `Clima ${T}`;
  else if (sel && sel.type === "link") title = `Transición ${info(sel.from).code} → ${info(sel.to).code}`;
  else if (sel && sel.side === "L") title = `A qué clima pasa ${info(sel.k).code}`;
  else if (sel) title = `De dónde proviene el nuevo ${info(sel.k).code}`;
  else title = S.destColor ? `Zonas que cambian de clima · color = clima en ${T}` : "Zonas que cambian de clima";
  const keys = [...present.keys()].sort((a, b) => orderOf(a) - orderOf(b));
  const side = S.mapLayer === "from" ? "L" : "R";
  const items = (S.mapLayer === "change" && !S.destColor && !sel)
    ? `<span class="chip"><span class="sw" style="background:${cssVar("--change")}"></span>Cambia de clima</span>`
    : keys.map((k) => { const it = info(k); return `<button class="chip" data-k="${k}" title="${it.name_es}"><span class="sw" style="background:${it.hex}"></span>${it.code}${S.level === "main" ? " " + it.name_es : ""}</button>`; }).join("");
  const grey = S.mapLayer === "change" ? `<span class="chip"><span class="sw" style="background:rgb(${dark() ? "74,80,88" : "196,201,208"})"></span><span class="muted">${sel ? "Resto" : "Sin cambio"}</span></span>` : "";
  const lg = $("#map-legend");
  lg.innerHTML = `<summary>${title}</summary><div class="items">${items}${grey}</div>${keys.length && !(S.mapLayer === "change" && !S.destColor && !sel) ? `<div class="note">Toque un color para ver la descripción del clima.</div>` : ""}`;
  lg.querySelectorAll("button.chip").forEach((b) => b.onclick = () => toggleSel({ type: "node", side, k: b.dataset.k }, true));
}

init().catch((e) => {
  console.error(e);
  document.body.insertAdjacentHTML("beforeend", `<div style="position:fixed;bottom:10px;right:10px;background:#400;color:#fff;padding:10px;border-radius:8px;z-index:9999">
    Error al cargar datos: ${e.message}. Si abrió el archivo directamente, sirva la carpeta <code>docs/</code> con un servidor local.</div>`);
});
})();
