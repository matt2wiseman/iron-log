// Program tab (docs/spec/ux.md §3): the plan summary, the block card, the
// classic CrossFit week offer, "Your week" (the day editor) and Plan
// settings. The pieces live in day-editor.js (the week, moving days, undo)
// and program-plan.js (summary, block card, offer, plan-change sheets); the
// pure helpers behind both are in program-model.js.

import { renderWeek, attachWeek, weekCtx, isMoving } from "./day-editor.js";
import { renderSummary, renderMoveHeader, renderBlock, renderOffer, renderPlanSettings, attachPlan } from "./program-plan.js";

let last = null;   // the context the last render used, for its handlers

export function renderProgram(){
  const ctx = weekCtx();
  last = ctx;
  const moving = isMoving();
  let h = `<div id="prog-root" class="prog ${moving ? "is-moving" : ""}">`;
  // #week-control and #plan-settings are the anchors Today and Settings link to.
  h += moving ? renderMoveHeader(ctx) : renderSummary(ctx) + `<div id="week-control">${renderBlock(ctx)}</div>` + renderOffer(ctx);
  h += renderWeek(ctx);
  h += `<div id="plan-settings" class="${moving ? "dim" : ""}" ${moving ? "inert" : ""}>${renderPlanSettings(ctx)}</div>`;
  return h + `</div>`;
}

export function attachProgramHandlers(){
  const ctx = last || weekCtx();
  attachWeek(ctx);
  attachPlan(ctx);
}
