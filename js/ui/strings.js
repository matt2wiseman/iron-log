// User-facing strings from docs/spec/ux.md §8, keyed as the spec suggests.
// Only the strings the current screens use are here; add more as screens
// are built. t(key, vars) fills {placeholders}.

export const STRINGS = {
  // §8.1 Global
  "tab.today": "Today", "tab.program": "Program", "tab.lifts": "Lifts", "tab.log": "Log", "tab.settings": "Settings",
  "common.undo": "Undo",
  "common.undone": "Undone.",
  "common.cancel": "Cancel",
  "common.done": "Done",
  "common.edit": "Edit",
  "common.change": "Change",
  "common.showAll": "Show all",
  "common.showMore": "Show {n} more",
  "save.fail.title": "Couldn't save your last change.",
  "save.fail.body": "Your phone may be out of space for Iron Log, or private browsing is on. Download a backup now so nothing is lost.",
  "save.fail.download": "Download backup",
  "save.fail.retry": "Try again",
  "save.recovered": "Saved. All caught up.",
  "input.bodyweight.range": "Enter your bodyweight in kg, from 30 to 250.",
  "input.time.format": "Use minutes and seconds, like 45:00.",

  // §8.2 Onboarding controls reused by Settings
  "onb.about.sex.opts": "Female / Male / Prefer not to say",
  "onb.about.history.opts": "Less than 1 year / 1-3 years / 3+ years / I compete",
  "onb.gym.presets": "Full gym / CrossFit box / Home gym (barbell, rack, dumbbells) / Minimal (bodyweight and bands)",
  "onb.gym.adjust": "Adjust the list",

  // §8.4 Program
  "prog.day.notes": "Day notes",
  "change.confirm": "Confirm",

  // §8.6 Today
  "copy.workout": "Copy workout",
  "copy.plan": "Copy plan",
  "copy.done": "Copied",
  "copy.fail": "Couldn't copy. Long-press the text below to copy it instead.",
  "rest.body": "Rest day. Recover, eat, sleep.",

  // §8.7 Day notes
  "notes.title": "Warm-up & rehab",
  "notes.empty": "+ Add warm-up or rehab notes for {weekday}s",
  "notes.placeholder": "e.g. 5 min bike, 90/90 hips 2 × 8. Left knee: Spanish squat holds before squats.",
  "notes.counter": "{n} / 1000",
  "notes.copyTo": "Copy to other days",
  "notes.copyTo.confirm": "Replace notes on {days}?",
  "notes.copyTo.done": "Notes copied to {days}.",
  "notes.copyHeader": "Warm-up & rehab:",

  // §8.9 Settings and Data
  "set.plan.change": "Change in Program",
  "set.profile": "Profile",
  "set.bw.row": "{kg} kg · updated {relative}",
  "set.bw.stale": "Still {kg} kg?",
  "set.goals": "Goals",
  "set.runGoal": "Run goal",
  "set.runGoal.dist": "5k / 10k / Half / Marathon / Other",
  "set.runGoal.pace": "= {pace}/km",
  "set.runGoal.help": "Your training paces come from your current time. The goal is what you're working toward.",
  "set.gym": "Your gym",
  "set.gym.row": "{preset} · {n} items",
  "set.data": "Data",
  "set.data.ok": "Saved on this phone · {relative}",
  "set.data.bad": "Not saved: see the message at the top",
  "set.data.download": "Download backup",
  "set.data.restore": "Restore from file",
  "set.data.includes": "Includes your plan, every log, maxes, notes and settings.",
  "set.data.where": "Your data is stored only on this phone. Download a backup before you clear your browser or change phones.",
  "imp.invalid": "This file isn't an Iron Log backup, or it's damaged. Nothing was changed.",
  "imp.newer": "This backup is from a newer version of Iron Log. Update the app, then try again. Nothing was changed.",
  "imp.title": "Restore this backup?",
  "imp.col.file": "In the file",
  "imp.col.phone": "On this phone now",
  "imp.rows": "Saved / Program / Logged sessions / PRs / Journal notes / Maxes",
  "imp.body": "This replaces everything on this phone with the file. We'll back up your current data first, so you can undo this from Automatic backups.",
  "imp.unsaved": "You have unsaved sets on Today. They'll be lost.",
  "imp.confirm": "Replace my data",
  "imp.done": "Backup restored. {n} sessions loaded.",
  "bak.title": "Automatic backups",
  "bak.help": "One a day, kept for 7 days.",
  "bak.row": "{when} · {n} sessions · {position}",
  "bak.safety": "Before {reason} · {date}",
  "set.data.repaired": "Fixed {n} damaged saved values when the app opened. A backup of the originals was saved first.",
  "bak.restore": "Restore",
  "bak.empty": "No backups yet. The first one is made today.",
  "set.units": "Units",
  "set.units.row": "Weight · kg",
  "set.units.help": "Iron Log uses kilograms only.",
  "set.about": "Made for training with mates.",

  // §8.10 Lifts
  "lifts.goal": "Goal: {distance} in {time}",
};

export function t(key, vars){
  const s = STRINGS[key];
  if(s === undefined) return key;
  if(!vars) return s;
  return s.replace(/\{(\w+)\}/g, (m, k) => (k in vars && vars[k] != null) ? String(vars[k]) : m);
}

// The parts of a "A / B / C" option string.
export function opts(key){ return t(key).split(" / "); }
