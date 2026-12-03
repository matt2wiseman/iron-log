// Swap sheet (docs/spec/ux.md §4): pick a substitute for one planned
// exercise, choose where it applies, see the estimated starting weight, and
// apply it through the engine (swapCandidates / resolveSwap).
//
// openSwapSheet({ exercise, slotId, planDate, origin })
//   exercise  LIB id currently done in the slot (the substitute if swapped)
//   slotId    `${program}:${sessionKey}:${partId}` (a ":test" suffix is fine)
//   planDate  "YYYY-MM-DD" the slot is planned on (Today's card date; for the
//             Program tab, any date in the current week the session falls on)
//   origin    "today" | "program" (scope choices differ, ux §4.2 / §3.4)

export function openSwapSheet({ exercise, slotId, planDate, origin = "today" } = {}){
  // Filled in by the next commit; the signature is fixed for callers.
  void exercise; void slotId; void planDate; void origin;
  return null;
}
