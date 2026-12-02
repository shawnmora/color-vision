# Device acceptance

## T2 — accepted before step 4

2026-12-02, reported by Shawn after PR #5: both family Android phones, Chrome, **384/384**, maximum channel difference **1**, fragment precision **highp**. Exact phone models were not supplied. This is the typed-array renderer check, not a camera-performance measurement.

## Step 4 — pending on physical phones

After Rafaela's code review and Shawn's merge, open the deployed site in Chrome on each phone. Select **Open camera**. Camera access requires HTTPS. Do not treat a desktop or synthetic-video pass as phone acceptance.

- [ ] Rear camera opens. Approximation label remains visible. Default Deutan / 100% / Split.
- [ ] All three types and strengths 0, 50 and 100 work. Strength 0 shows the original.
- [ ] Split divider follows a finger. Original is left; simulation is right. Try portrait and landscape.
- [ ] Full fills the image with simulation. Hold shows original only while pressed, including when a gesture is cancelled.
- [ ] Stop camera releases the camera indicator; Start camera resumes it.
- [ ] Leaving See stops the camera. Re-entering works repeatedly.
- [ ] Lock/unlock and switching apps release the camera while hidden, then resume once on return.
- [ ] Denied permission shows the explanation and does not prompt again by itself. Explicit retry works after allowing permission.
- [ ] No-camera / camera-busy states explain the problem and allow manual retry (where the browser reports those errors).
- [ ] Camera details reports **at least 24 processed frames/s**, with a real **1280 × 720 or 720 × 1280** source and output, sustained for 10 seconds on each phone (N1). Record the range and resolutions, not just a peak.
- [ ] On `#/test`, all 384 cases still pass and the new synthetic still-video upload comparison passes. An unavailable comparison remains unverified.
- [ ] Only app assets appear in Network; camera frames stay on the device.

Record browser, source/output dimensions, FPS range and any failures with each phone's result. The photo fallback, freeze, share links and iPhone acceptance remain later Phase 1 gates.
