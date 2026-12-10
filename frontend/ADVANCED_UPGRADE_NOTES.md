# BloodLink — Advanced upgrade notes

## Preserved
- Existing screen layouts, colour tokens, typography, navigation, and component styling were not changed.
- Existing no-demo-data policy remains in place. No donor, patient, hospital, request, or community records were fabricated.
- The app remains frontend-first and continues to use the configured external BloodLink API for shared donor/request data.

## Added in this update
- Explainable donor matching: every ranked donor now carries a score breakdown for availability and proximity, alongside the existing total score, rank, and match reason.
- Defensive matching: invalid recipient/radius input, invalid donor blood groups, empty IDs, and invalid/negative/out-of-radius distances are excluded from results.
- Stable ranking: equal scores and distances are resolved consistently by donor ID.
- Additional automated tests for score transparency, invalid radii, and stable tie-breaking.

## Important safety boundary
The ranking is only a search-order aid. It uses red-cell blood-group compatibility as a first filter and cannot determine clinical suitability. The treating blood bank must verify component-specific compatibility, donor eligibility, and availability before any transfusion. Approximate donor location should remain private until an appropriate consent/acceptance flow.

## Still needs external setup
- Configure `VITE_BLOODLINK_API_URL` to a real, trusted BloodLink network API for live donor and request data.
- Configure authentication, notification push credentials/service worker, and server-side request escalation if those shared-user workflows are required.
- Install dependencies and run `npm test`, `npm run lint`, and `npm run build` locally. Dependency installation timed out in this environment, so test/build success has not been claimed.
