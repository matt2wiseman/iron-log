// Intro to Lifting on the Today and Program tabs: where someone is in the
// course, and once its tests are done, their results and which program to
// move on to. The course itself is data (js/gen/data/intro.js).

import * as G from "../gen/index.js";
import { STATE, activeKey, activeProgram, settingsFor, position, weekPlan, thisWeekId, persistMeta } from "../state.js";
import { programDef } from "../programs.js";
import { ICONS, esc } from "./html.js";
import { t } from "./strings.js";

// The phase line for a course week: { label, text }, or null.
export const phaseOf = week => G.coursePhase(activeProgram(), week);

// The newest rep max tested on each main lift: [{ lift, name, kg, reps }].
export function courseResults(program, logs){
  const out = [];
  for(const lift of Object.keys(program.lifts || {})){
    const log = logs.filter(l => l.isTest && l.programKey === program.key && l.lift === lift && (l.setDetails || []).some(s => s.reps > 0))
      .sort((a, b) => String(b.date).localeCompare(String(a.date)))[0];
    if(!log) continue;
    const best = log.setDetails.filter(s => s.reps > 0).sort((a, b) => G.e1rm(b.weight || 0, b.reps) - G.e1rm(a.weight || 0, a.reps) || b.reps - a.reps)[0];
    out.push({ lift, name: log.exerciseName || G.exerciseName(G.defaultData().library, log.exercise), kg: best.weight || 0, reps: best.reps });
  }
  return out;
}

// Are the course's tests behind them: done or skipped, this week or before?
export function courseFinished(){
  const program = activeProgram();
  if(!program || !program.course) return false;
  const pos = position();
  if(!pos) return false;
  if(pos.courseDone || pos.testSkipped) return true;
  if(pos.weekType !== "X") return false;
  const lifts = new Set(weekPlan().flatMap(d => d.sessions.flatMap(x => x.parts.filter(p => p.isTest && p.lift).map(p => p.lift))));
  const week = thisWeekId();
  return lifts.size > 0 && [...lifts].every(lift => STATE.logs.some(l => l.isTest && l.programKey === program.key && l.lift === lift && G.weekIdAt(l.planDate || G.dateKeyOf(l.date)) === week));
}

// Programs to suggest next, best first.
export function nextPrograms(){
  const c = activeProgram().course;
  return (c.next[settingsFor().templateSet || "standard"] || c.next.standard).map(key => ({ key, name: programDef(key).name, why: t(`course.next.${key}`) }));
}

// "You've finished": the results, then two programs to move on to. On Today
// it can be put away; the Program tab keeps it.
export function finishedCard({ dismissable = false } = {}){
  if(!courseFinished()) return "";
  const mark = `${activeKey()}:${(position() || {}).block ?? 0}`;
  if(dismissable && (STATE.meta || {}).courseCardDismissed === mark) return "";
  const res = courseResults(activeProgram(), STATE.logs);
  const testWeek = (position() || {}).weekType === "X";
  return `<div class="card course-done">
    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">
      <div class="disp" style="font-size:18px;font-weight:600;text-transform:uppercase">${esc(t("course.done.title"))}</div>
      ${dismissable ? `<button class="iconbtn" data-course-dismiss="${esc(mark)}" aria-label="${esc(t("course.done.dismiss"))}" style="margin:-8px -8px 0 0">${ICONS.x}</button>` : ""}</div>
    ${res.length ? `<div class="course-res">${res.map(r => `<div class="course-res-row"><span class="small">${esc(r.name)}</span><span class="small tab-num">${r.kg > 0 ? `<b>${esc(String(r.kg))} kg</b> × ${esc(String(r.reps))}` : `<b>${esc(String(r.reps))}</b> reps`}</span></div>`).join("")}</div>` : ""}
    <p class="small lh" style="margin:8px 0 0">${esc(t(testWeek ? "course.done.bodyTestWeek" : "course.done.body"))}</p>
    ${nextPrograms().map((p, i) => `<button class="opt course-next" data-course-next="${esc(p.key)}"><span class="course-next-b"><span class="nm">${esc(p.name)}${i === 0 ? ` <span class="chip good">${esc(t("course.next.best"))}</span>` : ""}</span><span class="how">${esc(p.why)}</span></span></button>`).join("")}
    <button class="linkbtn link-accent" data-course-next="">${esc(t("course.next.all"))}</button>
    <p class="xsmall muted lh" style="margin:8px 0 0">${esc(t(testWeek ? "course.done.stay" : "course.done.stayNow"))}</p>
  </div>`;
}

// `open(key | null)` opens the program sheet, on that program when given.
export function attachFinishedCard(open, redraw){
  document.querySelectorAll("[data-course-next]").forEach(b => { b.onclick = () => open(b.dataset.courseNext || null); });
  document.querySelectorAll("[data-course-dismiss]").forEach(b => { b.onclick = () => { persistMeta({ ...STATE.meta, courseCardDismissed: b.dataset.courseDismiss }); redraw(); }; });
}
