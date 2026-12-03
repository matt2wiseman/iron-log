// Settings tab (docs/spec/ux.md §7): your plan, profile, goals, gym, data,
// units and about. Facts about you live here; anything that changes how the
// week is built stays in Program.
//
// The top of this screen is reserved for a future Account group (sign-in and
// sync). The spec says it isn't shown until it exists, so nothing renders here.

import { STATE, now, render, renderMain, activeProgram, blockWeekCount, trainingDayCount,
         persistProfile, runGoal } from "../state.js";
import { BODYWEIGHT_MIN, BODYWEIGHT_MAX } from "../store.js";
import { parseDecimal } from "../engine/inputs.js";
import { fmtTime, parseTime } from "../engine/paces.js";
import { ICONS, esc, relTime } from "./html.js";
import { t, opts } from "./strings.js";
import { snackbar } from "./sheet.js";
import { GEAR_GROUPS, GYM_PRESET_ITEMS, GYM_PRESET_ORDER, profileEquipment, itemChecked, checkedCount, toggleItem } from "./gear.js";
import { renderDataGroup, attachDataGroup } from "./data-card.js";

export const APP_VERSION = "2.0";
const STALE_BODYWEIGHT_DAYS = 56;   // 8 weeks

const SEX_VALUES = ["female", "male", null];
const HISTORY_VALUES = ["lt1", "1to3", "3plus", "compete"];
export const GOAL_DISTANCES = [5000, 10000, 21097.5];
export const goalDistanceLabel = m => opts("set.runGoal.dist")[GOAL_DISTANCES.indexOf(m)] || "10k";
export function goalText(g = runGoal()){ return `${goalDistanceLabel(g.distanceM)} in ${fmtTime(g.timeSec)}`; }

const presetName = key => {
  const full = opts("onb.gym.presets")[GYM_PRESET_ORDER.indexOf(key)] || opts("onb.gym.presets")[0];
  return full.replace(/\s*\(.*\)$/, "");
};

// Local editor state: the run goal being typed and any field error.
let goalDraft = null;      // { distanceM, text }
let fieldError = null;     // { key, text }
let gymAdjust = false;

const profile = () => STATE.profile || {};
function updateProfile(patch){ persistProfile({ ...profile(), ...patch }); }

function chevron(open){ return `<span class="chev-s ${open ? "open" : ""}">${ICONS.chevron}</span>`; }

// A tappable settings row that opens an inline editor below it.
function row(key, label, value, editorHtml, extraClass = ""){
  const open = STATE.settingsOpen === key;
  return `<div class="li-wrap ${open ? "open" : ""}" id="set-${key}">
    <button class="li li-btn" data-setrow="${key}" aria-expanded="${open}">
      <span class="k">${esc(label)}</span>
      <span class="v tab-num ${extraClass}">${value}${chevron(open)}</span>
    </button>
    ${open ? `<div class="li-edit">${editorHtml}</div>` : ""}
  </div>`;
}

function seg(name, values, labels, current){
  return `<div class="seg" role="radiogroup" style="grid-template-columns:repeat(${values.length > 3 ? 2 : values.length},1fr)">
    ${values.map((v, i) => `<button role="radio" aria-checked="${v === current}" class="${v === current ? "on" : ""}" data-seg="${name}" data-val="${v === null ? "" : esc(v)}">${esc(labels[i])}</button>`).join("")}
  </div>`;
}

function errorLine(key){
  return fieldError && fieldError.key === key ? `<div class="small warnc" role="alert" style="margin-top:8px">${esc(fieldError.text)}</div>` : "";
}

// ---------- Groups ----------
function planGroup(){
  const prog = activeProgram();
  return `<div class="grp-t">Your plan</div>
  <div class="list"><div class="li li-plan">
    <div><div class="k">${esc(prog.name)}</div><div class="sub2">${esc(`${trainingDayCount(prog)} days · ${blockWeekCount()}-week blocks`)}</div></div>
    <button class="linkbtn link-accent" id="plan-change">${esc(t("set.plan.change"))}${ICONS.chevron}</button>
  </div></div>`;
}

function profileGroup(){
  const p = profile();
  const at = now();
  let bwValue = "-", bwClass = "";
  if(p.bodyweightKg != null){
    const days = p.bodyweightAt ? (at - new Date(p.bodyweightAt)) / 86400000 : 0;
    if(days > STALE_BODYWEIGHT_DAYS){ bwValue = esc(t("set.bw.stale", { kg: p.bodyweightKg })); bwClass = "warnc"; }
    else bwValue = esc(t("set.bw.row", { kg: p.bodyweightKg, relative: p.bodyweightAt ? relTime(p.bodyweightAt, at) : "-" }));
  }
  const bwEditor = `<div class="field-row">
      <input id="bw-input" class="inp tab-num" inputmode="decimal" autocomplete="off" aria-label="Bodyweight in kg"
        value="${esc(p.bodyweightKg ?? "")}" placeholder="kg"/>
      <span class="muted2">kg</span>
      <button class="btn btn-primary auto" id="bw-done">${esc(t("common.done"))}</button>
    </div>${errorLine("bodyweight")}`;
  const sexLabels = opts("onb.about.sex.opts");
  const sexValue = "sex" in p ? sexLabels[SEX_VALUES.indexOf(p.sex ?? null)] : "-";
  const histLabels = opts("onb.about.history.opts");
  const histValue = p.trainingHistory ? histLabels[HISTORY_VALUES.indexOf(p.trainingHistory)] : "-";
  return `<div class="grp-t">${esc(t("set.profile"))}</div>
  <div class="list">
    ${row("bodyweight", "Bodyweight", bwValue, bwEditor, bwClass)}
    ${row("sex", "Sex", esc(sexValue), seg("sex", SEX_VALUES, sexLabels, "sex" in p ? (p.sex ?? null) : undefined))}
    ${row("history", "Training history", esc(histValue), seg("history", HISTORY_VALUES, histLabels, p.trainingHistory))}
  </div>`;
}

function goalsGroup(){
  const g = runGoal();
  const draft = goalDraft || { distanceM: g.distanceM, text: fmtTime(g.timeSec) };
  const sec = parseTime(draft.text);
  const distLabels = opts("set.runGoal.dist").slice(0, GOAL_DISTANCES.length);
  const editor = `${seg("goaldist", GOAL_DISTANCES, distLabels, draft.distanceM)}
    <div class="field-row" style="margin-top:10px">
      <input id="goal-time" class="inp tab-num" type="text" inputmode="numeric" autocomplete="off" aria-label="Target time"
        value="${esc(draft.text)}" placeholder="45:00"/>
      <span class="muted2 tab-num" id="goal-pace">${esc(sec ? t("set.runGoal.pace", { pace: fmtTime(sec / (draft.distanceM / 1000)) }) : "")}</span>
      <button class="btn btn-primary auto" id="goal-done">${esc(t("common.done"))}</button>
    </div>
    ${errorLine("runGoal")}
    <div class="xs muted2 lh" style="margin-top:8px">${esc(t("set.runGoal.help"))}</div>`;
  return `<div class="grp-t">${esc(t("set.goals"))}</div>
  <div class="list">${row("runGoal", t("set.runGoal"), esc(goalText(g)), editor)}</div>`;
}

function gymGroup(){
  const p = profile();
  const equipment = profileEquipment(p);
  const preset = p.gymPreset || "full";
  const n = checkedCount(equipment);
  const names = opts("onb.gym.presets");
  const editor = `<div class="preset-grid" role="radiogroup" aria-label="${esc(t("set.gym"))}">
      ${GYM_PRESET_ORDER.map((k, i) => `<button class="opt ${k === preset ? "on" : ""}" role="radio" aria-checked="${k === preset}" data-preset="${k}">
        <span class="radio" aria-hidden="true"></span><span>${esc(names[i])}</span></button>`).join("")}
    </div>
    <button class="linkbtn" id="gym-adjust" aria-expanded="${gymAdjust}">${esc(t("onb.gym.adjust"))}</button>
    ${gymAdjust ? GEAR_GROUPS.map(g => `<fieldset class="gear-grp"><legend class="lbl">${esc(g.title)}</legend>
      ${g.items.map(it => `<label class="check-row"><input type="checkbox" data-gear="${esc(it.id)}" ${itemChecked(it, equipment) ? "checked" : ""}/><span>${esc(it.label)}</span></label>`).join("")}
    </fieldset>`).join("") : ""}
    <button class="btn btn-ghost" id="gym-done" style="margin-top:10px">${esc(t("common.done"))}</button>`;
  return `<div class="grp-t">${esc(t("set.gym"))}</div>
  <div class="list">${row("gym", "Equipment", esc(t("set.gym.row", { preset: presetName(preset), n })), editor)}</div>`;
}

function unitsGroup(){
  return `<div class="grp-t">${esc(t("set.units"))}</div>
  <div class="list"><div class="li">
    <div><div class="k">${esc(t("set.units.row").split(" · ")[0])}</div><div class="sub2">${esc(t("set.units.help"))}</div></div>
    <span class="v">kg</span>
  </div></div>`;
}

function aboutGroup(){
  return `<div class="grp-t">About</div>
  <div class="list"><div class="li">
    <div><div class="k">Iron Log ${esc(APP_VERSION)}</div><div class="sub2">${esc(t("set.about"))}</div></div>
  </div></div>`;
}

export function renderSettings(){
  return `<h2 class="disp page-title">${esc(t("tab.settings"))}</h2>
    ${planGroup()}
    ${profileGroup()}
    ${goalsGroup()}
    ${gymGroup()}
    <div class="grp-t">${esc(t("set.data"))}</div>
    ${renderDataGroup()}
    ${unitsGroup()}
    ${aboutGroup()}
    <p class="xs muted2 lh" style="margin:12px 4px 0">${esc(t("set.data.where"))}</p>`;
}

// ---------- Handlers ----------
function openRow(key){
  STATE.settingsOpen = STATE.settingsOpen === key ? null : key;
  fieldError = null;
  goalDraft = null;
  if(key === "gym") gymAdjust = false;
  renderMain();
  const el = document.getElementById(`set-${key}`);
  if(el && STATE.settingsOpen){
    el.scrollIntoView({ block: "nearest" });
    const input = el.querySelector("input.inp");
    if(input) input.focus({ preventScroll: true });
  }
}
function closeRows(){ STATE.settingsOpen = null; fieldError = null; goalDraft = null; renderMain(); }

function saveBodyweight(){
  const input = document.getElementById("bw-input");
  if(!input) return true;
  const raw = input.value.trim();
  if(raw === ""){
    if(profile().bodyweightKg != null) updateProfile({ bodyweightKg: null, bodyweightAt: null });
    return true;
  }
  const p = parseDecimal(raw);
  if(!p.valid || p.value < BODYWEIGHT_MIN || p.value > BODYWEIGHT_MAX){
    fieldError = { key: "bodyweight", text: t("input.bodyweight.range") };
    return false;
  }
  const kg = Math.round(p.value * 10) / 10;
  if(kg !== profile().bodyweightKg || !profile().bodyweightAt) updateProfile({ bodyweightKg: kg, bodyweightAt: now().toISOString() });
  else updateProfile({ bodyweightAt: now().toISOString() });   // "Still 82 kg?" -> confirmed
  return true;
}

// Digits only, with ":" placed from the right: "4500" -> "45:00", "14500" -> "1:45:00".
export function formatTimeDigits(raw){
  const d = String(raw).replace(/\D/g, "").replace(/^0+(?=\d{3})/, "").slice(0, 6);
  if(d.length <= 2) return d;
  if(d.length <= 4) return `${d.slice(0, -2)}:${d.slice(-2)}`;
  return `${d.slice(0, -4)}:${d.slice(-4, -2)}:${d.slice(-2)}`;
}

function saveGoal(){
  const input = document.getElementById("goal-time");
  const draft = goalDraft || { distanceM: runGoal().distanceM, text: input ? input.value : "" };
  const text = (input ? input.value : draft.text).trim();
  const prev = profile().runGoal || null;
  if(text === ""){
    // Clearing the field goes back to the default goal, with Undo.
    if(prev){
      updateProfile({ runGoal: null });
      snackbar(t("lifts.goal", { distance: goalDistanceLabel(runGoal().distanceM), time: fmtTime(runGoal().timeSec) }), {
        label: t("common.undo"), onClick: () => { updateProfile({ runGoal: prev }); renderMain(); snackbar(t("common.undone")); } });
    }
    return true;
  }
  const sec = parseTime(text);
  const pace = sec ? sec / (draft.distanceM / 1000) : 0;
  // A pace outside 2:30-15:00 per km is almost certainly a typo.
  if(!sec || pace < 150 || pace > 900){ fieldError = { key: "runGoal", text: t("input.time.format") }; return false; }
  if(!prev || prev.distanceM !== draft.distanceM || prev.timeSec !== sec) updateProfile({ runGoal: { distanceM: draft.distanceM, timeSec: sec } });
  return true;
}

export function attachSettingsHandlers(){
  document.querySelectorAll("[data-setrow]").forEach(b => { b.onclick = () => openRow(b.dataset.setrow); });
  const plan = document.getElementById("plan-change");
  if(plan) plan.onclick = () => {
    STATE.tab = "program";
    render();
    const el = document.getElementById("plan-settings");
    if(el) el.scrollIntoView({ block: "start" });
  };

  // Bodyweight
  const bw = document.getElementById("bw-input");
  if(bw){
    const done = () => { if(saveBodyweight()) closeRows(); else renderMain(); };
    document.getElementById("bw-done").onclick = done;
    bw.onkeydown = e => { if(e.key === "Enter") done(); };
    bw.addEventListener("input", () => { bw.value = bw.value.replace(/,/g, ".").replace(/[^0-9.]/g, ""); });
  }

  // Segmented choices: sex, training history, goal distance
  document.querySelectorAll("[data-seg]").forEach(b => {
    b.onclick = () => {
      const v = b.dataset.val === "" ? null : b.dataset.val;
      if(b.dataset.seg === "sex"){ updateProfile({ sex: v }); closeRows(); }
      else if(b.dataset.seg === "history"){ updateProfile({ trainingHistory: v }); closeRows(); }
      else if(b.dataset.seg === "goaldist"){
        const input = document.getElementById("goal-time");
        goalDraft = { distanceM: Number(v), text: input ? input.value : "" };
        fieldError = null;
        renderMain();
        document.getElementById("goal-time")?.focus({ preventScroll: true });
      }
    };
  });

  // Run goal
  const goal = document.getElementById("goal-time");
  if(goal){
    const paceEl = document.getElementById("goal-pace");
    goal.addEventListener("input", () => {
      const v = formatTimeDigits(goal.value);
      if(goal.value !== v) goal.value = v;
      const dist = (goalDraft && goalDraft.distanceM) || runGoal().distanceM;
      goalDraft = { distanceM: dist, text: v };
      const sec = parseTime(v);
      paceEl.textContent = sec ? t("set.runGoal.pace", { pace: fmtTime(sec / (dist / 1000)) }) : "";
    });
    const done = () => { if(saveGoal()) closeRows(); else renderMain(); };
    document.getElementById("goal-done").onclick = done;
    goal.onkeydown = e => { if(e.key === "Enter") done(); };
  }

  // Gym
  document.querySelectorAll("[data-preset]").forEach(b => {
    b.onclick = () => { updateProfile({ gymPreset: b.dataset.preset, equipment: [...GYM_PRESET_ITEMS[b.dataset.preset]] }); renderMain(); };
  });
  const adj = document.getElementById("gym-adjust");
  if(adj) adj.onclick = () => { gymAdjust = !gymAdjust; renderMain(); };
  document.querySelectorAll("[data-gear]").forEach(box => {
    box.onchange = () => {
      const p = profile();
      updateProfile({ gymPreset: p.gymPreset || "full", equipment: toggleItem(profileEquipment(p), box.dataset.gear, box.checked) });
      const v = document.querySelector('[data-setrow="gym"] .v');
      if(v) v.firstChild.textContent = t("set.gym.row", { preset: presetName(profile().gymPreset), n: checkedCount(profileEquipment(profile())) });
    };
  });
  const gymDone = document.getElementById("gym-done");
  if(gymDone) gymDone.onclick = () => { gymAdjust = false; closeRows(); };

  attachDataGroup();
}

// Open Settings on one row (used by "Edit" on the Lifts running card).
export function openSettingsRow(key){
  STATE.tab = "settings";
  STATE.settingsOpen = key;
  fieldError = null; goalDraft = null;
  render();
  const el = document.getElementById(`set-${key}`);
  if(el) el.scrollIntoView({ block: "center" });
}
