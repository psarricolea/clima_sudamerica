/* =============================================================================
   Transiciones climáticas Köppen-Geiger · Sudamérica
   Visor estático (Leaflet + D3 Sankey). Datos generados por los scripts en R/.
   ============================================================================= */
(() => {
"use strict";

const DATA = "data/";
const loc = d3.formatLocale({ decimal: ",", thousands: ".", grouping: [3], currency: ["", ""] });
const fmtKm = (v) => loc.format(",.0f")(v);
const fmtPct = (v) => (v >= 10 ? loc.format(".1f")(v) : v >= 0.1 ? loc.format(".2f")(v) : loc.format(".3f")(v)) + "%";
const fmtPP = (v) => (v > 0 ? "+" : "") + loc.format(".1f")(v) + " pp";
const sspLabel = (s) => s ? `SSP${s[3]}-${s[4]}.${s[5]}` : "";
const perLabel = (p) => p.replace("_", "–");

const GROUPS = {
  A: { code: "A", name_es: "Tropical", hex: "#1f78ff" },
  B: { code: "B", name_es: "Árido", hex: "#f5a500" },
  C: { code: "C", name_es: "Templado", hex: "#8fe05a" },
  D: { code: "D", name_es: "Frío (continental)", hex: "#b45ae6" },
  E: { code: "E", name_es: "Polar", hex: "#b2b2b2" },
};
const GROUP_ORDER = ["A", "B", "C", "D", "E"];

const S = {
  meta: null, units: null, mapsMeta: null, countriesGeo: null,
  regionGeo: {}, unitCache: {}, layerCache: {},
  country: "SA", region: "", fromIdx: 3, toIdx: 5, ssp: "ssp245",
  level: "all", highlight: true, thr: 0.05, mapLayer: "change", destColor: true,
  selection: null, current: null,
};
let legendById = {}, rgbToId = new Map();

/* ---------------------------------------------------------------- utilidades */
const $ = (s) => document.querySelector(s);
const json = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error(u + " " + r.status); return r.json(); };
const tooltip = $("#tooltip");
function showTip(html, ev) {
  tooltip.innerHTML = html; tooltip.classList.add("show");
  const pad = 14, w = tooltip.offsetWidth, h = tooltip.offsetHeight;
  let x = ev.clientX + pad, y = ev.clientY + pad;
  if (x + w > innerWidth - 8) x = ev.clientX - w - pad;
  if (y + h > innerHeight - 8) y = ev.clientY - h - pad;
  tooltip.style.left = x + "px"; tooltip.style.top = y + "px";
}
const hideTip = () => tooltip.classList.remove("show");
const row = (k, v) => `<div class="tt-row"><span>${k}</span><span>${v}</span></div>`;

const unitId = () => S.region || S.country;
const periods = () => S.meta.periods;
const isFuture = (p) => S.meta.layers.some((l) => l.period === p && l.future);
const layerId = (p) => isFuture(p) ? `${p}_${S.ssp}` : p;
const pairKey = () => `${layerId(periods()[S.fromIdx])}>${layerId(periods()[S.toIdx])}`;
const keyOf = (id) => S.level === "main" ? legendById[id].code[0] : legendById[id].code;
const info = (k) => S.level === "main" ? GROUPS[k] : legendById[codeToId[k]];
let codeToId = {};
const orderOf = (k) => S.level === "main" ? GROUP_ORDER.indexOf(k) : codeToId[k];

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
  buildUnitSelectors(); buildRange(); buildSsp(); bindControls(); initMap();
  await update(true);
}

/* --------------------------------------------------------------- controles */
function buildUnitSelectors() {
  const sc = $("#sel-country");
  sc.innerHTML = S.units.map((u) => `<option value="${u.id}">${u.level === "continent" ? "🌎 " : ""}${u.name}</option>`).join("");
  sc.value = S.country;
  sc.onchange = () => { S.country = sc.value; S.region = ""; S.selection = null; fillRegions(); update(true); };
  fillRegions();
  $("#sel-region").onchange = (e) => { S.region = e.target.value; S.selection = null; update(true); };
}
function fillRegions() {
  const sr = $("#sel-region"), u = S.units.find((x) => x.id === S.country);
  if (!u || !u.regions) { sr.innerHTML = `<option value="">— todo el continente —</option>`; sr.disabled = true; return; }
  sr.disabled = false;
  const regs = [...u.regions].sort((a, b) => a.name.localeCompare(b.name, "es"));
  sr.innerHTML = `<option value="">Todo el país</option>` + regs.map((r) => `<option value="${r.id}">${r.name}</option>`).join("");
  sr.value = S.region;
}

function buildRange() {
  const el = $("#period-range"), P = periods(), n = P.length;
  el.innerHTML = `<div class="track"></div><div class="fill"></div>` +
    P.map((p, i) => `<div class="stop" style="left:${(i / (n - 1)) * 100}%"></div>
      <div class="tick ${isFuture(p) ? "fut" : ""}" data-i="${i}" style="left:${(i / (n - 1)) * 100}%">${perLabel(p)}</div>`).join("") +
    `<div class="thumb" data-t="from" tabindex="0" role="slider" aria-label="Periodo inicial"></div>
     <div class="thumb" data-t="to" tabindex="0" role="slider" aria-label="Periodo final"></div>`;
  const idxAt = (clientX) => {
    const r = el.getBoundingClientRect();
    return Math.round(Math.min(1, Math.max(0, (clientX - r.left) / r.width)) * (n - 1));
  };
  const setIdx = (which, i) => {
    if (which === "from") i = Math.min(i, S.toIdx - 1); else i = Math.max(i, S.fromIdx + 1);
    i = Math.max(0, Math.min(n - 1, i));
    if ((which === "from" ? S.fromIdx : S.toIdx) === i) return false;
    which === "from" ? (S.fromIdx = i) : (S.toIdx = i);
    return true;
  };
  el.querySelectorAll(".thumb").forEach((th) => {
    th.addEventListener("pointerdown", (e) => {
      th.setPointerCapture(e.pointerId);
      const move = (ev) => { if (setIdx(th.dataset.t, idxAt(ev.clientX))) { paintRange(); } };
      const up = () => { th.removeEventListener("pointermove", move); th.removeEventListener("pointerup", up); S.selection = null; update(); };
      th.addEventListener("pointermove", move); th.addEventListener("pointerup", up);
    });
    th.addEventListener("keydown", (e) => {
      const d = e.key === "ArrowRight" || e.key === "ArrowUp" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowDown" ? -1 : 0;
      if (!d) return; e.preventDefault();
      const cur = th.dataset.t === "from" ? S.fromIdx : S.toIdx;
      if (setIdx(th.dataset.t, cur + d)) { paintRange(); S.selection = null; update(); }
    });
  });
  el.querySelectorAll(".tick").forEach((t) => t.addEventListener("click", () => {
    const i = +t.dataset.i;
    const which = Math.abs(i - S.fromIdx) <= Math.abs(i - S.toIdx) && i < S.toIdx ? "from" : "to";
    if (setIdx(which, i)) { paintRange(); S.selection = null; update(); }
  }));
  paintRange();
}
function paintRange() {
  const el = $("#period-range"), n = periods().length;
  const a = (S.fromIdx / (n - 1)) * 100, b = (S.toIdx / (n - 1)) * 100;
  el.querySelector('[data-t="from"]').style.left = a + "%";
  el.querySelector('[data-t="to"]').style.left = b + "%";
  el.querySelector('[data-t="from"]').setAttribute("aria-valuetext", perLabel(periods()[S.fromIdx]));
  el.querySelector('[data-t="to"]').setAttribute("aria-valuetext", perLabel(periods()[S.toIdx]));
  Object.assign(el.querySelector(".fill").style, { left: a + "%", width: b - a + "%" });
  el.querySelectorAll(".tick").forEach((t) => t.classList.toggle("in", +t.dataset.i === S.fromIdx || +t.dataset.i === S.toIdx));
  $("#period-label").textContent = `${perLabel(periods()[S.fromIdx])} → ${perLabel(periods()[S.toIdx])}`;
  const fut = isFuture(periods()[S.toIdx]);
  $("#ssp-buttons").classList.toggle("disabled", !fut);
  $("#ssp-note").textContent = fut ? "" : "(solo aplica a periodos futuros)";
}
function buildSsp() {
  const el = $("#ssp-buttons");
  el.innerHTML = S.meta.ssps.map((s) => `<button data-s="${s}" class="${s === S.ssp ? "on" : ""}">${sspLabel(s)}</button>`).join("");
  el.querySelectorAll("button").forEach((b) => b.onclick = () => {
    S.ssp = b.dataset.s; el.querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b));
    S.selection = null; update();
  });
}
function bindControls() {
  document.querySelectorAll(".card .seg button").forEach((b) => b.onclick = () => {
    S.level = b.dataset.level; b.parentElement.querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b));
    S.selection = null; update();
  });
  document.querySelectorAll(".card .seg button").forEach((x) => x.classList.toggle("on", x.dataset.level === S.level));
  $("#chk-highlight").onchange = (e) => { S.highlight = e.target.checked; renderSankey(); };
  $("#sel-thr").onchange = (e) => { S.thr = +e.target.value; renderSankey(); };
  document.querySelectorAll(".map-ctl .seg button").forEach((b) => b.onclick = () => {
    S.mapLayer = b.dataset.layer; b.parentElement.querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b));
    renderMap();
  });
  $("#rng-opacity").oninput = (e) => overlay && overlay.setOpacity(+e.target.value);
  $("#chk-dest").onchange = (e) => { S.destColor = e.target.checked; renderMap(); };
  $("#btn-csv").onclick = downloadCsv;
  $("#btn-about").onclick = () => $("#dlg-about").showModal();
  $("#btn-share").onclick = async () => {
    try { await navigator.clipboard.writeText(location.href); $("#btn-share").textContent = "¡Copiado!"; }
    catch { $("#btn-share").textContent = "Copie la URL"; }
    setTimeout(() => ($("#btn-share").textContent = "Copiar enlace"), 1500);
  };
  addEventListener("resize", debounce(renderSankey, 150));
}
const debounce = (f, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => f(...a), ms); }; };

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

/* ----------------------------------------------------------------- update */
async function update(refit = false) {
  paintRange(); writeHash();
  const unit = await loadUnit(unitId());
  S.current = { unit, ...computeFlows(unit) };
  renderKpis(); renderSankey(); renderTable();
  await updateMapUnit(refit);
  renderMap();
}

function renderKpis() {
  const c = S.current, t = c.total || 1;
  const pc = (c.changedClass / t) * 100, pg = (c.changedGroup / t) * 100;
  let best = null;
  const keys = new Set([...c.fromT.keys(), ...c.toT.keys()]);
  keys.forEach((k) => {
    const d = (((c.toT.get(k) || 0) - (c.fromT.get(k) || 0)) / t) * 100;
    if (!best || d > best.d) best = { k, d };
  });
  const bi = best ? info(best.k) : null;
  $("#kpis").innerHTML = `
    <div class="kpi"><div class="v">${fmtPct(pc)}</div><div class="k">del territorio cambia de clase climática</div><div class="bar"><i style="width:${Math.min(100, pc)}%"></i></div></div>
    <div class="kpi"><div class="v">${fmtPct(pg)}</div><div class="k">cambia de grupo principal (A/B/C/D/E)</div><div class="bar"><i style="width:${Math.min(100, pg)}%"></i></div></div>
    <div class="kpi"><div class="v">${bi && best.d > 0 ? `<span class="sw" style="background:${bi.hex}"></span>${bi.code}` : "—"}</div>
      <div class="k">${bi && best.d > 0 ? `mayor expansión: ${fmtPP(best.d)} (${bi.name_es})` : "sin expansión neta"}</div></div>`;
}

/* ----------------------------------------------------------------- Sankey */
function renderSankey() {
  const c = S.current, el = $("#sankey");
  const F = perLabel(periods()[S.fromIdx]), T = perLabel(periods()[S.toIdx]);
  const fut = isFuture(periods()[S.toIdx]);
  $("#sankey-sub").textContent = `${c.unit.name} · ${F} → ${T}${fut ? " · " + sspLabel(S.ssp) : ""} · ${fmtKm(c.total)} km²`;
  el.innerHTML = "";
  if (!c.total) { el.innerHTML = `<div class="empty">Sin datos para esta combinación.</div>`; $("#sankey-foot").textContent = ""; return; }

  const thr = (S.thr / 100) * c.total;
  const shown = c.flows.filter((f) => f.area >= thr);
  const hiddenArea = c.flows.filter((f) => f.area < thr).reduce((s, f) => s + f.area, 0);
  const nodes = [], seen = new Set();
  const addNode = (side, k) => { const id = side + ":" + k; if (!seen.has(id)) { seen.add(id); nodes.push({ id, side, k, order: orderOf(k) }); } };
  shown.forEach((f) => { addNode("L", f.from); addNode("R", f.to); });
  const links = shown.map((f) => ({ source: "L:" + f.from, target: "R:" + f.to, value: f.area, f }));

  const W = el.clientWidth || 520;
  const nMax = Math.max(nodes.filter((n) => n.side === "L").length, nodes.filter((n) => n.side === "R").length);
  const H = Math.max(300, Math.min(900, nMax * 24 + 60));
  const m = { t: 26, r: 108, b: 8, l: 108 };
  const sankey = d3.sankey().nodeId((d) => d.id).nodeWidth(14).nodePadding(S.level === "main" ? 14 : 6)
    .nodeSort((a, b) => a.order - b.order).linkSort(null)
    .extent([[m.l, m.t], [W - m.r, H - m.b]]);
  const g = sankey({ nodes: nodes.map((d) => ({ ...d })), links: links.map((d) => ({ ...d })) });
  g.links.sort((a, b) => (a.f.from === a.f.to) - (b.f.from === b.f.to) || b.value - a.value);

  const svg = d3.select(el).append("svg").attr("viewBox", `0 0 ${W} ${H}`).attr("height", H)
    .attr("role", "img").attr("aria-label", `Diagrama de transiciones climáticas ${F} a ${T}`);
  svg.append("text").attr("class", "period-h").attr("x", m.l).attr("y", 14).text(F);
  svg.append("text").attr("class", "period-h").attr("x", W - m.r + 14).attr("y", 14).attr("text-anchor", "end").text(fut ? `${T} · ${sspLabel(S.ssp)}` : T);

  const sel = S.selection;
  const linkActive = (l) => !sel || (sel.type === "link" ? l.f.from === sel.from && l.f.to === sel.to
    : sel.side === "L" ? l.f.from === sel.k : l.f.to === sel.k);
  const baseOpacity = (l) => {
    const same = l.f.from === l.f.to;
    if (sel) return linkActive(l) ? (same ? 0.5 : 0.85) : 0.06;
    if (!S.highlight) return 0.45;
    return same ? 0.22 : 0.7;
  };
  const linkColor = (l) => (S.highlight && l.f.from === l.f.to) ? "#5a616b" : info(l.f.from).hex;

  svg.append("g").selectAll("path").data(g.links).join("path")
    .attr("class", "link").attr("d", d3.sankeyLinkHorizontal())
    .attr("stroke", linkColor).attr("stroke-opacity", baseOpacity)
    .attr("stroke-width", (d) => Math.max(1, d.width))
    .on("mousemove", (ev, d) => {
      const a = info(d.f.from), b = info(d.f.to);
      showTip(`<b><span class="sw" style="background:${a.hex}"></span>${a.code} → <span class="sw" style="background:${b.hex}"></span>${b.code}</b>
        <div class="muted">${a.name_es} → ${b.name_es}</div>
        ${row("Área", fmtKm(d.value) + " km²")}${row("% del territorio", fmtPct((d.value / c.total) * 100))}
        ${row(`% de ${a.code} en ${F}`, fmtPct((d.value / c.fromT.get(d.f.from)) * 100))}
        ${row(`% de ${b.code} en ${T}`, fmtPct((d.value / c.toT.get(d.f.to)) * 100))}
        ${d.f.from === d.f.to ? `<div class="muted">Persistencia (sin cambio)</div>` : ""}`, ev);
    })
    .on("mouseleave", hideTip)
    .on("click", (ev, d) => toggleSel({ type: "link", from: d.f.from, to: d.f.to }));

  const node = svg.append("g").selectAll("g").data(g.nodes).join("g").attr("class", "node");
  node.append("rect").attr("x", (d) => d.x0).attr("y", (d) => d.y0)
    .attr("width", (d) => d.x1 - d.x0).attr("height", (d) => Math.max(1, d.y1 - d.y0))
    .attr("rx", 2).attr("fill", (d) => info(d.k).hex)
    .attr("opacity", (d) => !sel || (sel.type === "node" && sel.side === d.side && sel.k === d.k) ||
      (sel.type === "link" && ((d.side === "L" && d.k === sel.from) || (d.side === "R" && d.k === sel.to))) ? 1 : 0.35)
    .on("mousemove", (ev, d) => {
      const it = info(d.k), tot = (d.side === "L" ? c.fromT : c.toT).get(d.k) || 0;
      const kept = c.flows.find((f) => f.from === d.k && f.to === d.k);
      const keptA = kept ? kept.area : 0;
      showTip(`<b><span class="sw" style="background:${it.hex}"></span>${it.code}</b> · ${it.name_es}
        ${row("Periodo", d.side === "L" ? F : T)}${row("Área", fmtKm(tot) + " km²")}${row("% del territorio", fmtPct((tot / c.total) * 100))}
        ${d.side === "L" ? row("Se mantiene", fmtPct((keptA / tot) * 100)) + row("Cambia a otra clase", fmtPct(((tot - keptA) / tot) * 100))
          : row("Ya era " + it.code, fmtPct((keptA / tot) * 100)) + row("Proviene de otras clases", fmtPct(((tot - keptA) / tot) * 100))}
        <div class="muted">Clic para ver en el mapa</div>`, ev);
    })
    .on("mouseleave", hideTip)
    .on("click", (ev, d) => toggleSel({ type: "node", side: d.side, k: d.k }));

  const lbl = node.filter((d) => d.y1 - d.y0 >= 0 || true).append("text")
    .attr("x", (d) => d.side === "L" ? d.x0 - 6 : d.x1 + 6)
    .attr("y", (d) => (d.y0 + d.y1) / 2).attr("dy", "0.35em")
    .attr("text-anchor", (d) => d.side === "L" ? "end" : "start");
  lbl.append("tspan").text((d) => info(d.k).code + " ");
  lbl.append("tspan").attr("class", "pct").text((d) => fmtPct((((d.side === "L" ? c.fromT : c.toT).get(d.k) || 0) / c.total) * 100));
  // Evita superposición: oculta etiquetas de nodos demasiado juntos
  ["L", "R"].forEach((side) => {
    let last = -Infinity;
    lbl.filter((d) => d.side === side).sort((a, b) => a.y0 - b.y0).each(function (d) {
      const y = (d.y0 + d.y1) / 2;
      if (y - last < 11) d3.select(this).attr("display", "none"); else last = y;
    });
  });

  $("#sankey-foot").textContent = (hiddenArea > 0 ? `Flujos ocultos bajo el umbral: ${fmtPct((hiddenArea / c.total) * 100)} del área. ` : "") +
    (S.highlight ? "Gris = superficie que mantiene su clase; color = clase de origen que cambia." : "Color = clase de origen.") +
    " Clic en un nodo o flujo para filtrar el mapa.";
}

function toggleSel(s) {
  const cur = S.selection;
  const same = cur && cur.type === s.type && cur.from === s.from && cur.to === s.to && cur.side === s.side && cur.k === s.k;
  S.selection = same ? null : s;
  renderSankey(); renderTable(); renderMap();
}

/* ------------------------------------------------------------------ tabla */
function renderTable() {
  const c = S.current;
  const ch = c.flows.filter((f) => f.from !== f.to).sort((a, b) => b.area - a.area).slice(0, 12);
  const tb = $("#tbl-top tbody");
  if (!ch.length) { tb.innerHTML = `<tr><td colspan="4" class="muted">Sin cambios de clase.</td></tr>`; return; }
  tb.innerHTML = ch.map((f) => {
    const a = info(f.from), b = info(f.to);
    const on = S.selection && S.selection.type === "link" && S.selection.from === f.from && S.selection.to === f.to;
    return `<tr data-f="${f.from}" data-t="${f.to}" class="${on ? "sel" : ""}" title="${a.name_es} → ${b.name_es}">
      <td><span class="sw" style="background:${a.hex}"></span>${a.code}<span class="arrow">→</span><span class="sw" style="background:${b.hex}"></span>${b.code}</td>
      <td class="num">${fmtKm(f.area)}</td><td class="num">${fmtPct((f.area / c.total) * 100)}</td>
      <td class="num">${fmtPct((f.area / c.fromT.get(f.from)) * 100)}</td></tr>`;
  }).join("");
  tb.querySelectorAll("tr").forEach((tr) => tr.onclick = () => toggleSel({ type: "link", from: tr.dataset.f, to: tr.dataset.t }));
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
let map, overlay, countriesLyr, regionsLyr, maskLyr, outlineLyr;
function initMap() {
  map = L.map("map", { zoomControl: false, minZoom: 2, maxZoom: 10, worldCopyJump: false, preferCanvas: false })
    .setView([-20, -60], 3);
  L.control.zoom({ position: "bottomright" }).addTo(map);
  L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}", {
    attribution: 'Tiles &copy; Esri &mdash; Esri, HERE, Garmin, &copy; OpenStreetMap contributors', maxZoom: 16 }).addTo(map);
  map.createPane("labels"); map.getPane("labels").style.zIndex = 450; map.getPane("labels").style.pointerEvents = "none";
  L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}", { pane: "labels", maxZoom: 16 }).addTo(map);
  overlay = L.imageOverlay("data:image/gif;base64,R0lGODlhAQABAAAAACwAAAAAAQABAAA=", S.mapsMeta.bounds,
    { opacity: +$("#rng-opacity").value, className: "kg-overlay" }).addTo(map);
  overlay.getElement().style.imageRendering = "pixelated";
  countriesLyr = L.geoJSON(S.countriesGeo, {
    style: { color: "#cfd5dc", weight: 0.8, opacity: 0.6, fill: true, fillOpacity: 0 },
    onEachFeature: (f, l) => {
      l.bindTooltip(f.properties.name, { sticky: true, className: "unit-tt" });
      l.on("click", () => { if (S.country !== f.properties.id) { S.country = f.properties.id; S.region = ""; S.selection = null; $("#sel-country").value = S.country; fillRegions(); update(true); } });
    },
  }).addTo(map);
}

async function getRegionsGeo(iso) {
  if (!S.regionGeo[iso]) S.regionGeo[iso] = await json(`${DATA}boundaries/${iso}.geojson`);
  return S.regionGeo[iso];
}

async function updateMapUnit(refit) {
  if (regionsLyr) { map.removeLayer(regionsLyr); regionsLyr = null; }
  if (maskLyr) { map.removeLayer(maskLyr); maskLyr = null; }
  if (outlineLyr) { map.removeLayer(outlineLyr); outlineLyr = null; }
  let features;
  if (S.country === "SA") {
    features = S.countriesGeo.features;
  } else {
    const geo = await getRegionsGeo(S.country);
    regionsLyr = L.geoJSON(geo, {
      style: (f) => ({ color: "#cfd5dc", weight: f.properties.id === S.region ? 2 : 0.5, opacity: 0.55, fill: true, fillOpacity: 0 }),
      onEachFeature: (f, l) => {
        l.bindTooltip(f.properties.name, { sticky: true, className: "unit-tt" });
        l.on("click", (e) => { L.DomEvent.stopPropagation(e);
          S.region = S.region === f.properties.id ? "" : f.properties.id; S.selection = null; $("#sel-region").value = S.region; update(false); });
      },
    }).addTo(map);
    features = S.region ? geo.features.filter((f) => f.properties.id === S.region)
      : S.countriesGeo.features.filter((f) => f.properties.id === S.country);
  }
  // "Spotlight": oscurece todo lo que queda fuera de la unidad
  const holes = [];
  const addGeom = (g) => {
    if (!g) return;
    if (g.type === "Polygon") holes.push(g.coordinates[0].map(([x, y]) => [y, x]));
    else if (g.type === "MultiPolygon") g.coordinates.forEach((p) => holes.push(p[0].map(([x, y]) => [y, x])));
    else if (g.type === "GeometryCollection") g.geometries.forEach(addGeom);
  };
  features.forEach((f) => addGeom(f.geometry));
  const world = [[-89, -179.9], [-89, 179.9], [89, 179.9], [89, -179.9]];
  maskLyr = L.polygon([world, ...holes], { stroke: false, fillColor: "#05070a", fillOpacity: 0.6, interactive: false }).addTo(map);
  outlineLyr = L.geoJSON({ type: "FeatureCollection", features }, { style: { color: "#ffffff", weight: 1.6, opacity: 0.9, fill: false }, interactive: false }).addTo(map);
  if (regionsLyr) regionsLyr.bringToFront();
  if (refit || S.region) {
    const u = S.region ? S.units.find((x) => x.id === S.country).regions.find((r) => r.id === S.region)
      : S.units.find((x) => x.id === S.country);
    const b = u.bbox; map.fitBounds([[b[1], b[0]], [b[3], b[2]]], { padding: [30, 30], maxZoom: 8 });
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
  const sel = S.selection, CH = [255, 107, 87];
  const present = new Map();
  for (let i = 0, j = 0; i < A.cls.length; i++, j += 4) {
    const a = A.cls[i], b = B.cls[i];
    if (!a || !b) continue;
    const ka = kk(a), kb = kk(b);
    let c = null, alpha = 255;
    if (S.mapLayer === "from") { c = col(a); if (sel && !matchSel(sel, ka, kb)) alpha = 40; present.set(ka, a); }
    else if (S.mapLayer === "to") { c = col(b); if (sel && !matchSel(sel, ka, kb)) alpha = 40; present.set(kb, b); }
    else {
      const changed = ka !== kb;
      const hit = sel ? matchSel(sel, ka, kb) && (sel.type === "link" || changed) : changed;
      if (hit) {
        const useOrigin = sel && sel.type === "node" && sel.side === "R";
        c = S.destColor || sel ? col(useOrigin ? a : b) : CH;
        present.set(useOrigin ? ka : kb, useOrigin ? a : b);
      } else { c = [74, 80, 88]; alpha = 150; }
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
  const sel = S.selection;
  let title;
  if (S.mapLayer === "from") title = `Clima ${perLabel(periods()[S.fromIdx])}`;
  else if (S.mapLayer === "to") title = `Clima ${perLabel(periods()[S.toIdx])}`;
  else if (sel && sel.type === "link") title = `Transición ${sel.from} → ${sel.to}`;
  else if (sel && sel.side === "L") title = `Destino de la superficie ${sel.k} que cambia`;
  else if (sel) title = `Origen de la nueva superficie ${sel.k}`;
  else title = S.destColor ? "Superficie que cambia de clase (color = clase de destino)" : "Superficie que cambia de clase";
  const keys = [...present.keys()].sort((a, b) => orderOf(a) - orderOf(b));
  const items = (S.mapLayer === "change" && !S.destColor && !sel)
    ? `<div class="chip"><span class="sw" style="background:#ff6b57"></span>Cambia de clase</div>`
    : keys.map((k) => { const it = info(k); return `<div class="chip" title="${it.name_es}"><span class="sw" style="background:${it.hex}"></span>${it.code}${S.level === "main" ? " " + it.name_es : ""}</div>`; }).join("");
  const grey = S.mapLayer === "change" ? `<div class="chip"><span class="sw" style="background:#4a5058"></span><span class="muted">${sel ? "Resto" : "Sin cambio"}</span></div>` : "";
  $("#map-legend").innerHTML = `<div class="t">${title}</div><div class="items">${items}${grey}</div>`;
}

init().catch((e) => {
  console.error(e);
  document.body.insertAdjacentHTML("beforeend", `<div style="position:fixed;bottom:10px;right:10px;background:#400;padding:10px;border-radius:8px;z-index:9999">
    Error al cargar datos: ${e.message}. Si abrió el archivo directamente, sirva la carpeta <code>docs/</code> con un servidor local.</div>`);
});
})();
