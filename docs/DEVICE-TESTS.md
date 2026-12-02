# Device acceptance

## T2 — accepted before step 4

2026-12-02, reported by Shawn after PR #5: both family Android phones, Chrome, **384/384**, maximum channel difference **1**, fragment precision **highp**. Exact phone models were not supplied. This is the typed-array renderer check, not a camera-performance measurement.

## Step 4 — pending on physical phones

After Rafaela's code review and Shawn's merge, open the deployed site in Chrome on each phone. Select **Open camera**. Camera access requires HTTPS. Do not treat a desktop or synthetic-video pass as phone acceptance.

- [ ] Rear camera opens. Approximation label remains visible. Default Deutan / 100% / Split.
- [ ] All three types and strengths 0, 50 and 100 work. Strength 0 shows the original.
- [ ] Split divider follows a finger. Original is left; simulation is right. Try portrait and landscape.
- [ ] Full shows simulation. Original stays unprocessed after tapping it and says "Original · no simulation" without type/strength. Split/Full restore the chosen settings and divider.
- [ ] Portrait preview fills the available width without stretching. Labels remain inside. Scroll controls to change settings while the camera remains visible. Long-press controls: no text selection or touch callout.
- [ ] Stop camera releases the camera indicator; Start camera resumes it.
- [ ] Leaving See stops the camera. Re-entering works repeatedly.
- [ ] Lock/unlock and switching apps release the camera while hidden, then resume once on return.
- [ ] Denied permission shows the explanation and does not prompt again by itself. Explicit retry works after allowing permission.
- [ ] No-camera / camera-busy states explain the problem and allow manual retry (where the browser reports those errors).
- [ ] Camera details reports **at least 24 processed frames/s**, with a real **1280 × 720 or 720 × 1280** source and output, sustained for 10 seconds on each phone (N1). Record the range and resolutions, not just a peak.
- [ ] On `#/test`, all 384 cases still pass and the new synthetic still-video upload comparison passes. An unavailable comparison remains unverified.
- [ ] Only app assets appear in Network; camera frames stay on the device.

Record browser, source/output dimensions, FPS range and any failures with each phone's result. The photo fallback, freeze, share links and iPhone acceptance remain later Phase 1 gates.

## Step 4 implementation verification

Desktop Chromium, local bundle of the same source, using a synthetic 1280 × 720 canvas video (no physical camera permission): all 384 GPU reference cases passed with maximum difference 0, highp; the same decoded still frame through video and typed-array uploads matched with maximum difference 0 for 3 types × 3 strengths. Orientation and split checks passed. Browser console showed no errors or warnings during that renderer check.

The See smoke checks covered manual stop/start; pagehide/pageshow release/resume; denied permission without repeat requests; no-camera messaging; explicit retry; one unexpected-track-end restart followed by a manual-retry state; WebGL loss/restoration; navigation during a delayed permission response; type/strength controls; keyboard divider movement; and portrait (390 × 844) / landscape (844 × 390) layouts without horizontal overflow. The local synthetic harness is not shipped. The screenshot in this PR uses synthetic video.

CI runs the pinned Vite production build, ESLint, TypeScript and 465 unit tests, including lifecycle race and frame-deduplication tests. This verification does **not** close the physical-phone checklist or N1.

## Original option and portrait corrections

Following Shawn's phone feedback, Hold was replaced by persistent Split / Full / Original. Desktop Chromium with synthetic 720 × 1280 portrait video: Original matched Full at zero strength exactly (maximum channel difference 0); returning to Full restored Tritan / 60% and changed the pixels back to simulation. Original's status read exactly "Original · no simulation" in English and "Original · sin simulación" in Spanish. Returning to Split preserved a divider position of 55%.

At 390 × 844 and 320 × 640, the portrait canvas filled the preview width (390 and 320 CSS pixels respectively), both split labels stayed inside, and there was no horizontal page overflow. At 320 × 640 the controls scrolled independently to the strength slider and camera details while the preview remained visible. At 844 × 390, controls sat beside the preview; a 1280 × 720 synthetic source retained its aspect ratio. Controls reported `user-select: none`; `-webkit-touch-callout: none` is included for touch browsers. No Hold control or hint remained in the DOM, and no console errors/warnings were recorded.

The updated screenshot uses synthetic portrait video. Tall source frames are centre-cropped vertically to fill the preview width without stretching. These browser checks do not replace checking Android long-press behavior, real camera use or N1 on the phones.
