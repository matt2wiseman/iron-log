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
