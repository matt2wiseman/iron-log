// WOD helpers: which movements take a load, and cleaning up a parsed WOD.

// ============================================================
// Weight-relevance detection
// ============================================================
// Machines, runs and bodyweight gymnastics don't take a load, so their
// weight field is suppressed rather than showing an empty box to skip past.

export const NO_WEIGHT_PATTERNS = [
  "run","running","row","rowing","erg","bike","bikeerg","assault bike","echo bike","ski","skierg",
  "swim","jump rope","double under","double-under","single under","skip",
  "burpee","push-up","pushup","push up","sit-up","situp","sit up","air squat","pistol",
  "pull-up","pullup","pull up","chin-up","chinup","toes-to-bar","toes to bar","t2b",
  "muscle-up","muscle up","handstand","hspu","ring dip","dip","box jump","box step",
  "mountain climber","plank","hollow","v-up","crunch","lunge walk","bear crawl",
  "broad jump","tuck jump","star jump","ring row","inverted row",
];

// These override the above - e.g. "weighted pull-up" DOES take load.
export const FORCE_WEIGHT_PATTERNS = ["weighted","dumbbell","db ","kettlebell","kb ","barbell","loaded","goblet","wall ball","wallball","med ball","medicine ball","sandbag","plate",
  "farmer","sled","yoke","chest-supported","chest supported","bent-over","bent over","pendlay","seal row","cable","t-bar","landmine","upright row"];

// A movement takes load unless it's a machine, a run, or bodyweight
// gymnastics - with an override list so "weighted pull-up" still asks for kg.
export function needsWeight(name){
  if(!name) return true;
  const n = String(name).toLowerCase().trim();
  if(FORCE_WEIGHT_PATTERNS.some(f=>n.includes(f))) return true;
  if(NO_WEIGHT_PATTERNS.some(p=>n.includes(p))) return false;
  return true;
}

// ============================================================
// Parsed WOD from the server
// ============================================================
// The parser is a language model, so its JSON is checked rather than trusted.
// Returns { wod } or { error } with a message fit to show the user.
//
// The server's load is the prescription exactly as written ("43/30kg",
// "95/65#", "24\"/20\""). Here a movement's load is the weight you used, in
// kg, so the prescription is kept as rx and load is only prefilled from it
// when the movement takes a weight and rxKg can read one without guessing.
// opts.sex ("male" | "female" | null, from the profile) picks a side of a
// male/female pair.
const text = v => (typeof v === "string" ? v.trim() : typeof v === "number" && isFinite(v) ? String(v) : "");

// "43/30kg", "43kg/30kg", "24/16 kg", "20kg", "22,5kg". The kg must be
// written: "95/65#" and a bare "95/65" are never read as kg.
const KG_RX = /^(\d+(?:[.,]\d+)?)\s*(?:kgs?)?(?:\s*\/\s*(\d+(?:[.,]\d+)?))?\s*kgs?$/i;

// The kg weight a prescription gives you, or "" when it can't be read without
// guessing: not in kg, more than a plain value or male/female pair (such as
// "2x22.5/15kg"), or a pair whose sides differ when your sex isn't known.
export function rxKg(rx, sex){
  const m = KG_RX.exec(text(rx));
  if(!m) return "";
  const male = m[1].replace(",", "."), female = (m[2] ?? m[1]).replace(",", ".");
  if(Number(male) === Number(female)) return male;
  return sex === "male" ? male : sex === "female" ? female : "";
}

export function normalizeParsedWod(p, opts = {}){
  if(!p || typeof p !== "object" || Array.isArray(p)) return { error: "The WOD reader didn't send back a workout." };
  const list = Array.isArray(p.movements) ? p.movements : [];
  const movements = list
    .filter(m => m && typeof m === "object" && text(m.name))
    .map(m => {
      const name = text(m.name), rx = text(m.load);
      const load = rx && needsWeight(name) ? rxKg(rx, opts.sex) : "";
      return { name, scheme: text(m.scheme), load, ...(rx ? { rx } : {}) };
    });
  if(!movements.length) return { error: "Couldn't pick out any movements from that." };
  return { wod: {
    title: text(p.title) || "Custom WOD",
    format: text(p.format) || null,
    timeCap: text(p.timeCap) || null,
    movements,
    notes: text(p.notes) || null,
  } };
}

// ============================================================
// WOD history
// ============================================================
// A day's saved WOD can be copied into the log once. The day WOD keeps the
// id of that log entry (historyLogId) so later edits update the same entry
// instead of leaving a stale copy or creating a second one.

export function wodLogFields(w){
  return { title: w.title || "Custom WOD", format: w.format || null, timeCap: w.timeCap || null,
           movements: Array.isArray(w.movements) ? w.movements : [], rawText: w.rawText || "", result: w.result || "" };
}

// The history entry a saved day WOD points to, if it still exists. WODs saved
// before historyLogId existed are matched on day and title within the week.
export function findWodHistoryLog(logs, day, w, isThisWeek){
  if(!w || !w.savedToHistory) return null;
  if(w.historyLogId) return logs.find(l => l.id === w.historyLogId && l.type === "customWod") || null;
  return logs.find(l => l.type === "customWod" && l.day === day && l.title === w.title && isThisWeek(l.date)) || null;
}
