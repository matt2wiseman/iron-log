// One exercise's history: its max, an estimate from the last four weeks, a
// chart over time, and every session (tap one to correct it). Opens from a
// card on Today, a row on the Lifts tab, or a logged entry.

import * as G from "../gen/index.js";
import { STATE, now, maxes, engineProfile } from "../state.js";
import { cardFor } from "../engine/logbook.js";
import { logsFor, bestSet, setText } from "../engine/history.js";
import { metricsFor, trendPoints, recentBest, niceTicks, daysAgo, lowerIsBetter } from "../engine/trend.js";
import { fmtTime, fmtPace } from "../engine/paces.js";
import { esc, fmtDate, pretty } from "./html.js";
import { openSheet } from "./sheet.js";
import { entryRow, openEntry, dayHeading } from "./entry-sheet.js";
import { t } from "./strings.js";

const LIST_MAX = 30;
const libOf = id => G.defaultData().library.byId[id];
const SET_LOGS = ["strength", "accessory"];

// Where a max comes from, in words.
export function sourceLine(m){
  if(!m) return t("lifts.none");
  if(m.estimate) return t("lifts.src.estimate");
  if(m.source === "test") return t("lifts.src.tested", { date: fmtDate(m.updatedAt) });
  if(m.source === "training") return t("lifts.src.sets");
  if(m.source === "migration") return t("lifts.src.carried");
  return t("lifts.src.user", { date: fmtDate(m.updatedAt) });
}

// What the plan asked for on the day of a log: { reps, rir, kg, factor }, or null.
function askedFor(log){
  if(typeof log.findRir === "number") return { reps: null, rir: log.findRir, kg: null };
  const state = STATE.programStates[log.programKey];
  if(!state || !log.planDate || !log.exerciseId) return null;
  try{
    const day = G.sessionsForDate(state, engineProfile(), null, STATE.logs, log.planDate, {});
    for(const s of day.sessions) for(const p of s.parts){
      if(p.slotId !== log.exerciseId || p.exercise !== log.exercise) continue;
      const c = cardFor(day, s, p);
      return { reps: c.reps, rir: c.rx.rir, kg: c.kind === "lift" ? c.rx.kg : null, factor: c.rx.loadFactor };
    }
  }catch{ /* an old or removed plan: estimate without it */ }
  return null;
}

// ---------- The chart ----------
const plain = n => (Math.round(n * 10) / 10).toLocaleString("en-GB");
const show = (metric, v, added) => metric === "pace" ? fmtPace(v)
  : metric === "km" ? `${plain(v)} km`
  : metric === "metres" ? `${plain(v)} m`
  : metric === "seconds" ? `${plain(v)} s`
  : metric === "reps" ? `${plain(v)} rep${v === 1 ? "" : "s"}`
  : `${added && metric !== "volume" ? "+" : ""}${plain(v)} kg`;
const tickText = (metric, v) => metric === "pace" ? fmtTime(v) : v.toLocaleString("en-GB");
const shortDate = (d, year) => new Date(d).toLocaleDateString(undefined, { day: "numeric", month: "short", ...(year ? { year: "2-digit" } : {}) });

const RANGES = [["3m", 92], ["1y", 366], ["all", Infinity]];

function drawChart(box, points, { metric, max, added, label, pick }){
  const W = Math.max(240, box.clientWidth), H = 176, top = 14, bottom = 24;
  const vals = points.map(p => p.value), flip = lowerIsBetter(metric);
  const ref = metric === "max" && max ? max : null;
  let lo = Math.min(...vals, ...(ref ? [ref] : [])), hi = Math.max(...vals, ...(ref ? [ref] : []));
  const pad = Math.max((hi - lo) * 0.12, metric === "pace" ? 4 : hi * 0.01, 0.5);
  const ticks = niceTicks(Math.max(0, lo - pad), hi + pad, { time: metric === "pace", whole: metric === "reps" });
  lo = ticks[0]; hi = ticks[ticks.length - 1];
  const left = Math.max(...ticks.map(v => tickText(metric, v).length)) * 7 + 10, right = 10;
  const t0 = +new Date(points[0].date), t1 = +new Date(points[points.length - 1].date);
  const x = d => left + (t1 > t0 ? (+new Date(d) - t0) / (t1 - t0) : 0.5) * (W - left - right);
  const y = v => { const f = (v - lo) / (hi - lo); return top + (flip ? f : 1 - f) * (H - top - bottom); };
  const xy = points.map(p => [x(p.date), y(p.value)]);
  const path = xy.map(([a, b], i) => `${i ? "L" : "M"}${a.toFixed(1)} ${b.toFixed(1)}`).join("");
  const year = new Date(t0).getFullYear() !== new Date(t1).getFullYear() && t1 - t0 > 200 * 864e5;
  const dots = points.length <= 24;
  const mid = new Date((t0 + t1) / 2);
  const base = H - bottom;
  // The max's label goes where the line isn't: either end, above or below.
  const refText = ref ? `${t("hist.max")} ${show("max", ref, added)}` : "", rw = refText.length * 7;
  const spot = ref ? [[left + 2, -7], [W - right - rw - 2, -7], [left + 2, 16], [W - right - rw - 2, 16]].map(([a, dy]) => {
    const cy = y(ref) + dy - 4;
    let gap = cy < top || cy > base ? 0 : 99;
    for(let i = 1; i < xy.length || i === 1; i++) for(let k = 0; k <= 8; k++){
      const p = xy[i - 1], q = xy[i] || p, px = p[0] + (q[0] - p[0]) * k / 8, py = p[1] + (q[1] - p[1]) * k / 8;
      if(px > a - 8 && px < a + rw + 8) gap = Math.min(gap, Math.abs(py - cy));
    }
    return { a, ty: y(ref) + dy, gap };
  }).reduce((a, b) => b.gap > a.gap + 4 ? b : a) : null;
  box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" tabindex="0" aria-label="${esc(label)}">
    ${ticks.map(v => `<line class="g" x1="${left}" x2="${W - right}" y1="${y(v)}" y2="${y(v)}"/><text class="ax" x="${left - 8}" y="${y(v) + 4}" text-anchor="end">${esc(tickText(metric, v))}</text>`).join("")}
    <text class="ax" x="${left}" y="${H - 5}">${esc(shortDate(t0, year))}</text>
    ${t1 - t0 > 60 * 864e5 ? `<text class="ax" x="${x(mid)}" y="${H - 5}" text-anchor="middle">${esc(shortDate(mid, year))}</text>` : ""}
    <text class="ax" x="${W - right}" y="${H - 5}" text-anchor="end">${esc(shortDate(t1, year))}</text>
    ${ref ? `<line class="ref" x1="${left}" x2="${W - right}" y1="${y(ref)}" y2="${y(ref)}"/>` : ""}
    ${points.length > 1 ? `<path class="area" d="${path}L${xy[xy.length - 1][0].toFixed(1)} ${base}L${xy[0][0].toFixed(1)} ${base}Z"/><path class="ln" d="${path}"/>` : ""}
    <line class="cross" y1="${top}" y2="${base}"/>
    ${dots ? xy.map(([a, b]) => `<circle class="dot" cx="${a}" cy="${b}" r="4"/>`).join("") : ""}
    ${ref ? `<text class="ref-t" x="${spot.a}" y="${spot.ty}">${esc(refText)}</text>` : ""}
    <circle class="dot on" r="6"/></svg>`;
  const svg = box.firstElementChild, cross = svg.querySelector(".cross"), on = svg.querySelector(".dot.on");
  let cur = -1;
  const select = i => {
    const k = Math.max(0, Math.min(points.length - 1, i));
    if(k === cur) return;
    cur = k;
    cross.setAttribute("x1", xy[k][0]); cross.setAttribute("x2", xy[k][0]);
    on.setAttribute("cx", xy[k][0]); on.setAttribute("cy", xy[k][1]);
    pick(points[k]);
  };
  // The nearest session to the finger; a vertical drag still scrolls the sheet.
  const at = e => {
    const px = e.clientX - svg.getBoundingClientRect().left;
    select(xy.reduce((a, [v], i) => Math.abs(v - px) < Math.abs(xy[a][0] - px) ? i : a, 0));
  };
  svg.onpointerdown = at;
  svg.onpointermove = at;
  svg.onkeydown = e => {
    const to = { ArrowLeft: cur - 1, ArrowRight: cur + 1, Home: 0, End: points.length - 1 }[e.key];
    if(to != null){ e.preventDefault(); select(to); }
  };
  select(points.length - 1);
}

// "Up 2.5 kg since 7 Dec" across the points shown.
function changeLine(points, metric, added){
  const a = points[0], b = points[points.length - 1], d = b.value - a.value, date = shortDate(a.date);
  const size = Math.abs(d);
  if(metric === "pace") return size < 1 ? t("hist.same", { date }) : t(d < 0 ? "hist.faster" : "hist.slower", { by: fmtTime(Math.round(size)), date });
  // Under 2% is the plates rounding, not a change.
  if(size < 0.05 || metric === "max" && size < a.value * 0.02) return t("hist.same", { date });
  return t(d > 0 ? "hist.up" : "hist.down", { by: show(metric, size, false), date });
}

// ---------- The sheet ----------
// { exercise } for a lift or accessory (library id), or { name, types } for
// runs, conditioning and skills, which have no id. plan: this week's line.
let last = null;   // the metric chosen for each kind of exercise, this visit
export function openHistory({ exercise = null, name = null, types = null, title = null, plan = "" }){
  const lib = exercise ? libOf(exercise) : null;
  const logs = logsFor(STATE.logs, exercise ? { exercise, types: SET_LOGS } : { name, types });
  const added = !!(lib && lib.bodyweight && lib.addedLoad), m = exercise ? maxes()[exercise] : null;
  const body = STATE.profile.bodyweightKg ?? null;
  const heading = title || (lib ? G.exerciseName(G.defaultData().library, exercise) : name || (logs[0] && logs[0].exerciseName) || "");
  const asked = new Map();
  const opts = { added, bodyweightKg: body, askedFor: l => { if(!asked.has(l.id)) asked.set(l.id, askedFor(l)); return asked.get(l.id); } };
  let metrics = metricsFor(logs, { estimate: !(lib && lib.estimateMax === false) && !(added && !(body > 0)) });
  const pointsOf = metric => trendPoints(logs, metric, opts);
  // An added-load max is bodyweight + added in the engine, so show what's added.
  const maxKg = m ? (added ? (m.addedKg ?? m.kg) : m.kg) : null;

  const tile = (label, value, sub) => `<div><span class="lbl">${esc(label)}</span><b>${esc(value)}</b><span class="xs muted">${esc(sub)}</span></div>`;
  const setLine = p => p.set ? pretty(setText({ ...p.set, repUnit: null }, { added })) : "";
  const tiles = [];
  if(m) tiles.push(tile(t("hist.max"), show("max", maxKg, added), sourceLine(m)));
  if(metrics.includes("max")){
    const r = recentBest(pointsOf("max"), now());
    tiles.push(r ? tile(t("hist.est"), show("max", r.value, added), t("hist.est.from", { set: setLine(r), date: fmtDate(r.date) })) : tile(t("hist.est"), "-", t("hist.est.none")));
  }
  const best = exercise ? bestSet(logs) : null;
  if(best) tiles.push(tile(t("hist.best"), pretty(setText(best, { added })), fmtDate(best.date)));
  if(metrics.includes("pace")){
    const fast = pointsOf("pace").reduce((a, p) => !a || p.value < a.value ? p : a, null), far = pointsOf("km").reduce((a, p) => !a || p.value > a.value ? p : a, null);
    tiles.push(tile(t("hist.fastest"), fmtPace(fast.value), fmtDate(fast.date)), tile(t("hist.longest"), show("km", far.value), fmtDate(far.date)));
  }

  const charted = metrics.filter(k => pointsOf(k).length >= 2);
  let metric = charted.includes(last) ? last : charted[0];
  const span = logs.length ? daysAgo(logs[logs.length - 1].date, now()) : 0;
  const ranges = RANGES.filter(([, days], i) => i === 0 || span > RANGES[i - 1][1]);
  let range = ranges[0][0];
  const inRange = () => {
    const days = RANGES.find(r => r[0] === range)[1], all = pointsOf(metric), some = all.filter(p => daysAgo(p.date, now()) <= days);
    return some.length >= 2 ? some : all;
  };
  if(ranges.length > 1 && metric && pointsOf(metric).filter(p => daysAgo(p.date, now()) <= 92).length < 2) range = ranges[ranges.length - 1][0];

  const chart = () => `<div class="chart">
      ${charted.length > 1 ? `<div class="seg" role="group" aria-label="${esc(t("hist.show"))}">${charted.map(k => `<button type="button" data-metric="${k}" class="${k === metric ? "on" : ""}" aria-pressed="${k === metric}">${esc(t(`hist.m.${k}`))}</button>`).join("")}</div>` : ""}
      <div class="chart-h"><div class="chart-v" aria-live="polite"><b></b><span class="small muted"></span></div>
        ${ranges.length > 1 ? `<div class="chart-r" role="group" aria-label="${esc(t("hist.range"))}">${ranges.map(([k]) => `<button type="button" data-range="${k}" class="${k === range ? "on" : ""}" aria-pressed="${k === range}">${esc(t(`hist.r.${k}`))}</button>`).join("")}</div>` : ""}</div>
      <div class="chart-b"></div>
      <p class="xs muted chart-n"></p></div>`;

  const root = openSheet({ title: heading, className: "hist-sheet", body: `${plan ? `<p class="small muted" style="margin-bottom:12px">${esc(pretty(plan))}</p>` : ""}
    ${tiles.length ? `<div class="facts n${Math.min(tiles.length, 3)}">${tiles.join("")}</div>` : ""}
    ${charted.length ? `<div class="chart-w">${chart()}</div>` : logs.length && metrics.length ? `<p class="small muted chart-one">${esc(t("hist.one"))}</p>` : ""}
    ${logs.length ? `<h3 class="ex-sub">${esc(t("hist.sessions"))}</h3><div class="list flat">${logs.slice(0, LIST_MAX).map(l => entryRow(l, { date: true })).join("")}</div>` : `<p class="empty">${esc(t("lifts.never"))}</p>`}
    ${logs.length > LIST_MAX ? `<p class="xs muted" style="margin-top:10px">${esc(t("lifts.history.more", { n: logs.length - LIST_MAX }))}</p>` : ""}` });

  const again = () => openHistory({ exercise, name, types, title, plan });
  root.querySelectorAll("[data-entry]").forEach(b => { b.onclick = () => openEntry(b.dataset.entry, { back: again }); });

  const wrap = root.querySelector(".chart-w");
  if(!wrap) return root;
  const draw = focus => {
    wrap.innerHTML = chart();
    const pts = inRange(), v = wrap.querySelector(".chart-v b"), s = wrap.querySelector(".chart-v span");
    const change = changeLine(pts, metric, added);
    wrap.querySelector(".chart-n").textContent = [`${change}.`, metric === "max" ? t("hist.est.how") : ""].filter(Boolean).join(" ");
    drawChart(wrap.querySelector(".chart-b"), pts, { metric, max: maxKg, added,
      label: t("hist.aria", { name: heading, metric: t(`hist.m.${metric}`), n: pts.length, change }),
      pick: p => {
        v.textContent = show(metric, p.value, added);
        const detail = metric === "max" || metric === "weight" ? setLine(p) : "";
        s.textContent = [dayHeading(p.date), detail, p.test ? t("hist.test") : ""].filter(Boolean).join(" \u00b7 ");
      } });
    wrap.querySelectorAll("[data-metric]").forEach(b => { b.onclick = () => { metric = last = b.dataset.metric; draw(`[data-metric="${metric}"]`); }; });
    wrap.querySelectorAll("[data-range]").forEach(b => { b.onclick = () => { range = b.dataset.range; draw(`[data-range="${range}"]`); }; });
    if(focus) wrap.querySelector(focus)?.focus({ preventScroll: true });
  };
  draw();
  const resize = () => { if(root.isConnected) draw(); else window.removeEventListener("resize", resize); };
  window.addEventListener("resize", resize);
  return root;
}
