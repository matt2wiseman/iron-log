// Running paces from VDOT (engine.md §d.7, D15). All paces in s/km.
import { dateKeyOf } from "./dates.js";
const pad = (n) => String(n).padStart(2, "0");

export const VDOT_MIN = 20, VDOT_MAX = 85, VDOT_ESTIMATED_BELOW = 30;
export const TT_MIN_M = 3000, TT_MAX_M = 21097.5;
export const CONFIRM_DROP = 1.5;
export const DISTANCES = { "5k": 5000, "10k": 10000, half: 21097.5, marathon: 42195 };

const vo2 = (v) => -4.6 + 0.182258 * v + 0.000104 * v * v;
const frac = (t) => 0.8 + 0.1894393 * Math.exp(-0.012778 * t) + 0.2989558 * Math.exp(-0.1932605 * t);
export const vdotFrom = (m, sec) => vo2(m / (sec / 60)) / frac(sec / 60);
const speedAt = (o) => (-0.182258 + Math.sqrt(0.182258 ** 2 + 4 * 0.000104 * (o + 4.6))) / (2 * 0.000104);
export const paceAt = (vd, f) => 60000 / speedAt(vd * f);
export function raceTime(vd, m) {
  let lo = 60, hi = 36000;
  for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (vdotFrom(m, mid) > vd) lo = mid; else hi = mid; }
  return (lo + hi) / 2;
}
export const mmss = (s) => `${Math.floor(Math.round(s) / 60)}:${pad(Math.round(s) % 60)}`;
export const hmmss = (s) => { const r = Math.round(s); return r >= 3600 ? `${Math.floor(r / 3600)}:${pad(Math.floor((r % 3600) / 60))}:${pad(r % 60)}` : mmss(r); };

// A run as { distanceM, timeSec }: accepts that shape or a run log ({ km, sec }).
export function runOf(x) {
  if (!x) return null;
  const distanceM = x.distanceM ?? (x.km != null ? x.km * 1000 : null);
  const timeSec = x.timeSec ?? x.sec ?? null;
  return distanceM > 0 && timeSec > 0 ? { distanceM, timeSec } : null;
}
// Whether a run can set paces: 3-21.0975 km and VDOT 20-85 (§k.15).
export function validRun(x) {
  const r = runOf(x);
  if (!r || r.distanceM < TT_MIN_M || r.distanceM > TT_MAX_M + 0.5) return false;
  const v = vdotFrom(r.distanceM, r.timeSec);
  return v >= VDOT_MIN && v <= VDOT_MAX;
}

// The most recent valid time trial or race among run logs (test logs, or
// logs marked race), as { distanceM, timeSec, date, id }.
export function latestTimeTrial(logs = [], beforeDate = null) {
  let best = null;
  for (const l of logs) {
    if (l?.type !== "run" || !(l.isTest || l.race || l.testProtocol === "timeTrial")) continue;
    if (beforeDate && dateKeyOf(l.date) > dateKeyOf(beforeDate)) continue;
    if (!validRun(l)) continue;
    if (!best || l.date >= best.date) best = { ...runOf(l), date: l.date, id: l.id };
  }
  return best;
}

// paces(goal, recent, { hyroxGoalSec, currentVdot }) -> paces (§d.7).
// goal = profile.runGoal ({ distanceM, timeSec }); recent = the latest valid
// time trial (optional). Returns { rejected, reason } when neither is usable.
export function paces(goal, recent = null, { hyroxGoalSec = null, currentVdot = null } = {}) {
  const g = runOf(goal);
  const r = recent && validRun(recent) ? runOf(recent) : null;
  const src = r ?? g;
  if (!src) return { rejected: true, reason: "no goal or time trial" };
  const vd = vdotFrom(src.distanceM, src.timeSec);
  if (!(vd >= VDOT_MIN && vd <= VDOT_MAX)) return { rejected: true, reason: `VDOT ${Math.round(vd * 10) / 10} is outside ${VDOT_MIN}-${VDOT_MAX}` };
  const I = paceAt(vd, 0.975), T = paceAt(vd, 0.88);
  const H = raceTime(vd, 21097.5) / 21.0975, M = raceTime(vd, 42195) / 42.195;
  const goalRef = g ?? src;
  const out = { vdot: Math.round(vd * 10) / 10, estimated: vd < VDOT_ESTIMATED_BELOW,
    E: [Math.round(paceAt(vd, 0.73)), Math.round(paceAt(vd, 0.63))], M: Math.round(M), H: Math.round(H), T: Math.round(T),
    S: [Math.round(T), Math.round(H)], I: Math.round(I), R: Math.round(I - 15), G: Math.round(goalRef.timeSec / (goalRef.distanceM / 1000)),
    HR: Math.round(hyroxGoalSec > 0 ? (hyroxGoalSec * 0.52) / 8 : T * 1.1) };
  out.text = Object.fromEntries(Object.entries(out).filter(([k]) => "EMHTSIRGHR".includes(k) && k !== "vdot")
    .map(([k, v]) => [k, Array.isArray(v) ? v.map(mmss).join("-") + "/km" : mmss(v) + "/km"]));
  out.equivalents = { "5k": Math.round(raceTime(vd, 5000)), "10k": Math.round(raceTime(vd, 10000)), half: Math.round(raceTime(vd, 21097.5)) };
  if (r && currentVdot != null && vd < currentVdot - CONFIRM_DROP) out.confirm = true;
  if (r) out.source = "timeTrial"; else out.source = "goal";
  return out;
}

// Replace {E}, {T}, {I}... pace tokens in a prescription.
export function fillPaceTokens(text, p) {
  if (!p || p.rejected) return text;
  return String(text).replace(/\{(HR|E|M|H|T|S|I|R|G)\}/g, (m, k) => p.text?.[k] ?? m);
}
