// Shared HTML helpers: escaping, icons and small fragments. Colours live in
// css/app.css as tokens; markup uses classes, not hex values.
// Pure string builders - safe to import in Node.

// Escape text for HTML content and quoted attribute values alike.
export function esc(s){
  return (s==null?"":String(s))
    .replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;")
    .replace(/"/g,"&quot;").replace(/'/g,"&#39;").replace(/\u00a0/g,"&nbsp;");
}

export function fmtDate(d){
  const x = new Date(d);
  return isNaN(x.getTime()) ? "" : x.toLocaleDateString(undefined,{month:"short",day:"numeric"});
}

// "just now", "5 min ago", "3 h ago", "yesterday", "4 days ago", "3 weeks ago".
// Unknown dates read "No date", never "Invalid Date".
export function relTime(date, now = new Date()){
  const d = new Date(date);
  if(isNaN(d.getTime())) return "No date";
  const sec = Math.max(0, (now - d) / 1000);
  if(sec < 60) return "just now";
  if(sec < 3600) return `${Math.floor(sec / 60)} min ago`;
  const midnight = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((midnight(now) - midnight(d)) / 86400000);
  if(days <= 0) return `${Math.floor(sec / 3600)} h ago`;
  if(days === 1) return "yesterday";
  if(days < 14) return `${days} days ago`;
  if(days < 61) return `${Math.floor(days / 7)} weeks ago`;
  return `${Math.floor(days / 30)} months ago`;
}

// "Today 06:12", "Yesterday 06:03", "Sat 28 Nov 07:40".
export function fmtWhen(date, now = new Date()){
  const d = new Date(date);
  if(isNaN(d.getTime())) return "No date";
  const time = d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
  const key = x => `${x.getFullYear()}-${x.getMonth()}-${x.getDate()}`;
  const y = new Date(now); y.setDate(y.getDate() - 1);
  if(key(d) === key(now)) return `Today ${time}`;
  if(key(d) === key(y)) return `Yesterday ${time}`;
  return `${d.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })} ${time}`;
}

// "28 Nov" (or "28 Nov 2025" outside this year).
export function fmtDay(date, now = new Date()){
  const d = new Date(date);
  if(isNaN(d.getTime())) return "No date";
  const o = { day: "numeric", month: "short" };
  if(d.getFullYear() !== new Date(now).getFullYear()) o.year = "numeric";
  return d.toLocaleDateString(undefined, o);
}

export const ICONS = {
  calendar: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>`,
  chevron: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18l6-6-6-6"/></svg>`,
  chart:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 4v14a2 2 0 0 0 2 2h14"/><path d="m8 14 3.5-4 3 2.5L20 7"/></svg>`,
  plan: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6h10M4 12h16M4 18h7"/><path d="m17 16 2 2 3-4"/></svg>`,
  more: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h.01M12 12h.01M19 12h.01"/></svg>`,
  dumbbell: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6.5 7v10M17.5 7v10M3 9.5v5M21 9.5v5M6.5 12h11"/></svg>`,
  notebook: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 6a2 2 0 0 1 2-2h13a1 1 0 0 1 1 1v15a1 1 0 0 1-1 1H4a2 2 0 0 1-2-2V6z"/><path d="M6 4v18"/></svg>`,
  flame: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8.5 14.5A2.5 2.5 0 0 0 11 17a2.5 2.5 0 0 0 2.5-2.5c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7.5 7.5 0 1 1-15 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/></svg>`,
  plus: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14"/></svg>`,
  pencil: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/></svg>`,
  search: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>`,
  sparkles: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3-1.9 4.1L6 9l4.1 1.9L12 15l1.9-4.1L18 9l-4.1-1.9L12 3zM5 3v4M3 5h4M19 17v4M17 19h4"/></svg>`,
  copy: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`,
  check: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>`,
  refresh: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 0 1 15-6.7L21 8M21 3v5h-5M21 12a9 9 0 0 1-15 6.7L3 16M3 21v-5h5"/></svg>`,
  trend: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 7 13.5 15.5 8.5 10.5 2 17M16 7h6v6"/></svg>`,
  gear: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/></svg>`,
  x: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18M6 6l12 12"/></svg>`,
  download: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/></svg>`,
  upload: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/></svg>`,
  alert: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4M12 17h.01"/></svg>`,
  trash: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/></svg>`,
};

export function iconSpan(name, size, color = "currentColor"){
  return `<span style="width:${size}px;height:${size}px;color:${color};display:inline-flex">${ICONS[name]}</span>`;
}

// The small chevron that turns when its row opens.
export const chev = (open = false) => `<span class="chev-s ${open ? "open" : ""}" aria-hidden="true">${ICONS.chevron}</span>`;

// The title at the top of a tab, with an optional line under it and a control
// on the right.
export function pageHead(title, sub = "", right = ""){
  return `<header class="page-h"><div><h1>${esc(title)}</h1>${sub ? `<p>${esc(sub)}</p>` : ""}</div>${right}</header>`;
}

// The engine's prescription and log text in the app's typography: "5 x 4 @
// 72.5kg (RIR 2.5)" reads "5 \u00d7 4 @ 72.5 kg". Effort has its own line on the
// card, in plain words. Copied text keeps the engine's plain characters.
export function pretty(text){
  return String(text ?? "")
    .replace(/\s*\(RIR [^)]*\)/g, "")
    .replace(/(\d) ?x (?=\d)/g, "$1 \u00d7 ")
    .replace(/(\d) ?@ ?(?=\+?\d)/g, "$1 @ ")
    .replace(/(\d)kg\b/g, "$1 kg")
    .replace(/ kg x (?=\d)/g, " kg \u00d7 ")
    .replace(/reps in reserve/g, "reps left in the tank")
    .replace(/ - (?=find your|aim for)/g, " \u00b7 ");
}

// Numeric input tuned for phones: decimal keypad, no spinner, no leading zero.
export function numInput(cls, value, placeholder, extra){
  return `<input inputmode="decimal" class="tab-num numfield ${cls}" value="${esc(value===null||value===undefined?'':value)}"
    placeholder="${esc(placeholder||'')}" ${extra||''}/>`;
}

// Collapsible section.
export function section(key, title, subtitle, bodyHtml, open){
  return `<div class="section">
    <button type="button" class="section-head" data-section="${esc(key)}" aria-expanded="${!!open}">
      <span class="titles"><span class="t">${title}</span><span class="s">${subtitle}</span></span>
      <span class="chev ${open?'open':''}" aria-hidden="true">${ICONS.chevron}</span>
    </button>
    ${open ? `<div class="section-body">${bodyHtml}</div>` : ''}
  </div>`;
}
