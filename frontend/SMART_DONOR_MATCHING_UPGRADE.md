# BloodLink upgrade 01 — Smart donor matching

This upgrade preserves the existing project and adds a client-side matching/ranking layer for real donor records returned by the configured BloodLink network API.

## What changed
- Added `src/lib/donor-matching.ts` with compatibility filtering, radius filtering, availability-first ranking, distance tie-breaking, and stable ordering.
- Updated `src/services/donorService.ts` to normalize API donor coordinates, defensively filter/rank real records, and attach `matchRank`, `matchScore`, and `matchReason`.
- Added `src/test/donor-matching.test.ts` for compatibility/radius filtering, ranking, and empty results.

## Important limits
- This does not create or simulate donor data.
- It requires the existing external API configured with `VITE_BLOODLINK_API_URL` to return real donor records.
- The ranking uses red-cell blood-group compatibility as a first filter. Component-specific compatibility and final donor suitability must be verified by the treating blood bank.
- Cross-user automatic contact/escalation still requires a trusted server/API to send requests, track responses, and promote the next donor. A frontend-only app cannot reliably do this between different users.

## Validation
Run `npm install`, then `npm test` and `npm run build` from the project folder. This source package was not installed or built in this environment, so those commands still need to be run locally.

## Upgrade 02 — Explainable and defensive matching
- Added a transparent score breakdown separating availability points from proximity points.
- Exposed the score breakdown on each ranked donor record so the existing UI can explain why a result ranked highly without changing its visual design.
- Added defensive checks for invalid blood-group/radius input and malformed donor identity, blood-group, and distance fields.
- Expanded automated coverage for score explanations, invalid radius values, and deterministic tie-breaking.

The score is an operational sorting aid, not a medical score or guarantee of donor suitability. Donor availability and all compatibility decisions must be confirmed by the blood bank.
