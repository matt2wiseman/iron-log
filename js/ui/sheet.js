// Bottom sheets (in place of native confirm()) and snackbars.
// One sheet and one snackbar at a time. Sheets trap focus, close with the X,
// the scrim or Escape, and hand focus back to whatever opened them.

import { ICONS, esc } from "./html.js";
import { t } from "./strings.js";

let open = null;   // { root, onClose, returnTo, onKey }

// actions: [{ label, kind: "primary" | "ghost" | "danger", onClick(close) }]
// An action's onClick gets close(); return false from it to keep the sheet open.
export function openSheet({ title, body = "", actions = [], onClose, className = "" }){
  closeSheet();
  const returnTo = document.activeElement;
  const root = document.createElement("div");
  root.className = "sheet-layer";
  root.innerHTML = `<div class="scrim" data-sheet-close></div>
    <div class="sheet ${esc(className)}" role="dialog" aria-modal="true" aria-labelledby="sheet-title">
      <div class="grab" aria-hidden="true"></div>
      <div class="sheet-h">
        <h2 class="t" id="sheet-title">${esc(title)}</h2>
        <button class="iconbtn" data-sheet-close aria-label="Close">${ICONS.x}</button>
      </div>
      <div class="sheet-b">${body}</div>
      ${actions.length ? `<div class="sheet-f">${actions.map((a, i) =>
        `<button class="btn btn-${esc(a.kind || "ghost")}" data-sheet-action="${i}">${esc(a.label)}</button>`).join("")}</div>` : ""}
    </div>`;
  document.body.appendChild(root);
  document.body.classList.add("sheet-open");
  root.querySelectorAll("[data-sheet-close]").forEach(el => { el.onclick = () => closeSheet(); });
  root.querySelectorAll("[data-sheet-action]").forEach(btn => {
    btn.onclick = async () => {
      const a = actions[Number(btn.dataset.sheetAction)];
      const keep = a && a.onClick ? await a.onClick(closeSheet) : undefined;
      if(keep !== false) closeSheet();
    };
  });
  const onKey = e => {
    if(e.key === "Escape"){ e.preventDefault(); closeSheet(); return; }
    if(e.key !== "Tab") return;
    const items = [...root.querySelectorAll('button, [href], input, textarea, select, [tabindex]:not([tabindex="-1"])')]
      .filter(el => !el.disabled && el.offsetParent !== null);
    if(!items.length) return;
    const first = items[0], last = items[items.length - 1];
    if(e.shiftKey && document.activeElement === first){ e.preventDefault(); last.focus(); }
    else if(!e.shiftKey && document.activeElement === last){ e.preventDefault(); first.focus(); }
  };
  document.addEventListener("keydown", onKey);
  open = { root, onClose, returnTo, onKey };
  const focusFirst = root.querySelector(".sheet-f .btn, .sheet-b button, .sheet-b textarea, [data-sheet-close].iconbtn");
  if(focusFirst) focusFirst.focus({ preventScroll: true });
  return root;
}

export function closeSheet(){
  if(!open) return;
  const { root, onClose, returnTo, onKey } = open;
  open = null;
  document.removeEventListener("keydown", onKey);
  root.remove();
  document.body.classList.remove("sheet-open");
  if(returnTo && document.body.contains(returnTo) && returnTo.focus) returnTo.focus({ preventScroll: true });
  if(onClose) onClose();
}

export function sheetIsOpen(){ return !!open; }

// A short message at the bottom of the screen, with an optional action
// (usually Undo). Undo snackbars stay 8 s, plain ones 4 s.
let snackTimer = null;
export function snackbar(text, action){
  let el = document.getElementById("snackbar");
  if(!el){
    el = document.createElement("div");
    el.id = "snackbar"; el.className = "snackbar"; el.setAttribute("role", "status");
    document.body.appendChild(el);
  }
  el.innerHTML = `<span class="snack-t">${esc(text)}</span>${action ? `<button class="snack-a">${esc(action.label || t("common.undo"))}</button>` : ""}`;
  el.hidden = false;
  if(action){
    el.querySelector(".snack-a").onclick = async () => { hideSnackbar(); await action.onClick(); };
  }
  clearTimeout(snackTimer);
  snackTimer = setTimeout(hideSnackbar, action ? 8000 : 4000);
}
export function hideSnackbar(){
  const el = document.getElementById("snackbar");
  if(el) el.hidden = true;
  clearTimeout(snackTimer);
}
