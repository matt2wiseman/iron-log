// Validation for typed numbers. Pure: takes the raw strings from the form
// and returns numbers or a message, so nothing is silently converted.

export const LIMITS = {
  repsMax: 100,        // whole reps per set
  unitMax: 1000,       // metres or seconds per set (carries, holds)
  weightMax: 500,      // kg on the bar or in hand
  oneRMMax: 500,       // kg
};

// "12", "12.5", "0.5", ".5", "12." and "12,5" (comma keyboards) are numbers;
// "12.5.5", "1e3", "abc" and "-5" are not. Empty is reported separately.
export function parseDecimal(raw){
  const s = String(raw ?? "").trim().replace(",", ".");
  if(s === "") return { empty: true, value: null, valid: true };
  if(!/^(\d+\.?\d*|\.\d+)$/.test(s)) return { empty: false, value: NaN, valid: false };
  return { empty: false, value: parseFloat(s), valid: true };
}

// Reps for one set. Metres and seconds may be decimals and run higher.
export function checkReps(raw, repUnit){
  const p = parseDecimal(raw);
  if(p.empty) return { value: null };
  if(!p.valid) return { error: `"${String(raw).trim()}" isn't a number` };
  if(repUnit === "m" || repUnit === "s"){
    const what = repUnit === "m" ? "metres" : "seconds";
    if(p.value <= 0 || p.value > LIMITS.unitMax) return { error: `${what} must be between 1 and ${LIMITS.unitMax}` };
    return { value: p.value };
  }
  if(!Number.isInteger(p.value)) return { error: "reps must be a whole number" };
  if(p.value < 1 || p.value > LIMITS.repsMax) return { error: `reps must be between 1 and ${LIMITS.repsMax}` };
  return { value: p.value };
}

export function checkWeight(raw){
  const p = parseDecimal(raw);
  if(p.empty) return { value: 0 };
  if(!p.valid) return { error: `"${String(raw).trim()}" isn't a weight` };
  if(p.value > LIMITS.weightMax) return { error: `weight must be ${LIMITS.weightMax} kg or less` };
  return { value: p.value };
}

export function checkOneRM(raw){
  const p = parseDecimal(raw);
  if(p.empty) return { value: 0 };
  if(!p.valid) return { error: `"${String(raw).trim()}" isn't a number` };
  if(p.value > LIMITS.oneRMMax) return { error: `a max must be ${LIMITS.oneRMMax} kg or less` };
  return { value: p.value };
}

// Which rows a Log press records: only the ticked ones when some (but not
// all) are ticked, otherwise every row. With onlyTicked (Update on a logged
// card, where a tick means "this set is in the log") only the ticked rows,
// none when none are. A tick may be true or "logged".
export function rowsToLog(rowCount, ticks, onlyTicked = false){
  const all = Array.from({ length: rowCount }, (_, i) => i);
  const ticked = all.filter(i => ticks && ticks[i]);
  if(onlyTicked) return ticked;
  return ticked.length && ticked.length < rowCount ? ticked : all;
}

// Turn the raw rows of a set card into set details.
//   rows:  [{ reps: "5", weight: "100" }]  (weight undefined for bodyweight)
//   opts:  { repUnit, ticks, onlyTicked, weightRequired }  ticks when logging,
//          and with onlyTicked when updating (rowsToLog); weightRequired: a set with reps but a blank weight
//          is an error, not 0 kg (REVIEW "a blank weight is saved as 0"); an
//          explicit 0 is still accepted
// Returns { sets, errors, used } where errors are { row, field, message } and
// row is the 0-based index; an empty result carries one { row: null } error.
export function readSets(rows, opts = {}){
  const used = opts.ticks ? rowsToLog(rows.length, opts.ticks, !!opts.onlyTicked) : rows.map((_, i) => i);
  const sets = [], errors = [];
  used.forEach(i => {
    const r = rows[i] || {};
    const reps = checkReps(r.reps, opts.repUnit);
    const blankWeight = opts.weightRequired && r.weight !== undefined && String(r.weight).trim() === "" && reps.value != null;
    const weight = r.weight === undefined ? { value: 0 } : blankWeight ? { error: "enter the weight (type 0 if there was none)" } : checkWeight(r.weight);
    if(reps.error) errors.push({ row: i, field: "reps", message: `Set ${i + 1}: ${reps.error}` });
    if(weight.error) errors.push({ row: i, field: "weight", message: `Set ${i + 1}: ${weight.error}` });
    if(!reps.error && !weight.error && reps.value != null) sets.push({ reps: reps.value, weight: weight.value });
  });
  if(!errors.length && !sets.length){
    errors.push({ row: null, field: "reps", message: opts.onlyTicked && !used.length ? "Tick the sets you did, or use the bin to delete this entry."
      : used.length < rows.length ? "The ticked sets have no reps entered." : "Enter reps for at least one set." });
  }
  return { sets, errors, used };
}
