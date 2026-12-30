// Public API of the program generator (engine.md §j). Pure ES modules; time
// comes in as `now`/`date`, program data defaults to js/gen/data.
export { defaultData, dataOf } from "./context.js";
export { expandLibrary, exerciseOf, exerciseName } from "./library.js";
export { loadPct, e1rm, roundDown, prescribeKg, incrementFor } from "./loadtable.js";
export { weekIdAt, planDateKey, dateKeyOf, addDays, addWeeks, weeksBetween, weekdayOf, mondayOf, localDateKey } from "./dates.js";
export { weekLayout, distributeWeeks, selectPhases, allocatePhases, buildWeekPlan } from "./phases.js";
export { planBlock, blockShape, describeLayout, WEEK_KIND } from "./planner.js";
export { sessionTags, partsForTier, sessionAvailable, templateFor as templateForProgram, templateLayout, planTestWeek, evaluateWeek, sessionLabel } from "./adjacency.js";
export { defaultLayout, arrange, suggestWeekdays, evaluateLayout, checkLayout, validateMove, swapDays, dayFatigueChips, validDayCounts, layoutKey, weekLayoutKey } from "./scheduler.js";
export { positionAt, settingsAt, dayLayoutFor } from "./position.js";
export { paces, vdotFrom, raceTime, latestTimeTrial, fillPaceTokens } from "./paces.js";
export { trainingMaxes, updateTrainingMax, trainingMaxFold, personalRecords } from "./tm.js";
export { resolveSwap, resolveSwapEstimate, swapCandidates, blockEndReview, activeSwaps, findSwap, swapKey, hasEquipment, upgradeSwapKeys, upgradeProgramStateSwaps } from "./swaps.js";
export { prescribeLift, prescribeAccessory, prescribeConditioning, prescribeRun, prescribeSkill, nextLoad, liftText } from "./prescribe.js";
export { sessionsForDate, stillToDo, planText, unitOptions, testWeekPlan, tmCtxFor, liftExercises, WEEK_LABEL } from "./sessions.js";
export { defaultProfile, defaultProgramSettings, newProgramState, suggestLevel, HISTORY_LEVEL, HISTORY_CAP, startingMax, estimateEvent, templateOffer, dismissOffer,
  acceptTemplateOffer, previewPlanChange, applyPlanChange, saveLayout, resetLayout, dayNoteFor, pauseProgram, resumeProgram, RESUME_WITHIN_WEEKS, effectiveWeekFor } from "./profile.js";
export { migrate, isMigrated, ARCHIVE_KEY } from "./migrate.js";
export { isLinear, cleanSessionStreak } from "./progress.js";
export { courseWeek, coursePhase, courseVersion } from "./course.js";
export { condSwapKey, convertAmount, findMovements, partMovements, rewriteMovement, swapMovements, stationOf, movementCandidates, raceStandard, amountText } from "./cond-swap.js";
export { RECOMMENDED_BLOCK_WEEKS, recommendedBlockWeeks, DAY_WORDS, sessionItems, describeDays } from "./guidance.js";
export { GEAR_CHECKLIST, GEAR_IDS, ALWAYS_AVAILABLE, NOT_ON_CHECKLIST, isFullGym, expandEquipment, missingEquipment, checklistFor } from "./equipment.js";
