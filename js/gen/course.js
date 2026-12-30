// Fixed-length courses (Intro to Lifting): a program with `course` in its data
// runs for a set number of weeks and changes what it asks for as they pass,
// instead of repeating one block shape. Pure helpers the engine shares.
//
// program.course = { weeks, repeatFrom, versions, phases, next }. A session
// part can carry `weeks: [1, 2]` (only those course weeks) and
// `byWeek: { "3": {...} }` (changes for that week). Anyone who stays on after
// the last week repeats from week `repeatFrom`.

// The course week (1-based) a position is in, or null for other programs. A
// test week is always the last week; a test still open trains as the week before.
export function courseWeek(program, pos) {
  const c = program?.course;
  if (!c || !pos || pos.weekIndex == null) return null;
  if (pos.weekType === "X") return c.weeks;
  return Math.min(pos.weekIndex + 1, c.weeks - 1);
}

// The week index the next block starts from once a course's tests are done.
export const nextBlockIndex = (program) => (program?.course ? Math.max(0, (program.course.repeatFrom || 1) - 1) : 0);

// A session's parts as they stand in one course week.
export function partsForWeek(parts, week) {
  if (week == null) return parts;
  return parts.filter((p) => !p.weeks || p.weeks.includes(week)).map((p) => (p.byWeek?.[week] ? { ...p, ...p.byWeek[week] } : p));
}

// The phase a course week falls in: { from, to, label, text }.
export const coursePhase = (program, week) => (week == null ? null : (program?.course?.phases || []).find((p) => week >= p.from && week <= p.to) || null);

// The version (template set) settings follow: { id, name, blurb }, or null.
export const courseVersion = (program, settings) => (program?.course?.versions || []).find((v) => v.id === (settings?.templateSet || "standard")) || null;
