# Device acceptance

## T2 — accepted before step 4

2026-12-02, reported by Shawn after PR #5: both family Android phones, Chrome, **384/384**, maximum channel difference **1**, fragment precision **highp**. Exact phone models were not supplied. This is the typed-array renderer check, not a camera-performance measurement.

## Step 4 — accepted on both Android phones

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

## Landscape and full screen

Shawn's next Android screenshot showed that landscape needed to contain the whole frame and leave more space for the picture. Landscape now contains the source without cropping. At 844 × 300, the toolbar measured 49 CSS pixels high, the side panel 286.95 px (34%), and the 1280 × 720 synthetic frame 446.22 × 250.98 px, wholly inside the preview. At 640 × 280, the panel used its 260 px minimum and the frame measured 380 × 213.75 px. Type buttons were 44 px high with subtitles hidden. There was no horizontal page overflow. The landscape screenshot shows all four corner markers.

A portrait source in landscape was also contained completely (141.19 × 251 px); rotating the viewport to 390 × 844 restored full-width portrait display (390 px), with vertical cropping and no stretching.

Full screen is requested only by button, using the standard API, with labels in all three languages. A simulated unavailable API hid the button; simulated entry, native-exit events and leaving See updated state and released owned full screen without changing the route/settings unnecessarily. The embedded desktop browser rejected an actual native request with `TypeError: not granted`; the app showed its translated retry message and the camera remained usable. Native Chrome verification could not be completed because app access timed out. At the time of this desktop check, native Android full-screen entry, Back-gesture exit and rotation were unverified. Shawn's subsequent physical-phone acceptance below resolves those functional checks.

- [x] On Android, enter Full screen, rotate, and check that landscape still shows the whole camera frame. (Shawn, both phones)
- [x] Press the Android Back gesture/button: full screen exits, See remains usable with the same settings, and Full screen can be entered again. (Shawn, both phones)
- [ ] Exit using the app button; then enter again and use Home: full screen exits and camera tracks stop.

## Step 4 phone acceptance — 2026-12-03

Shawn reported Step 4 passing on **both family Android phones**: camera, all comparison modes, lock/unlock, Stop/Start, Home and back, landscape, full screen and Android Back. These are physical-phone results, separate from the desktop simulations above. Phone models and new numerical FPS measurements were not supplied in this report.

## Step 5 - accepted on both Android phones

2026-12-03: Shawn reported **Step 5 (Freeze and Photo) passed on both family Android phones**. This records physical-phone acceptance separately from the desktop checks below. Phone models and individual edge-case measurements were not supplied; the detailed checklist remains available for targeted regression checks.

## Step 5 implementation verification

- All **863 unit tests**, ESLint, TypeScript and the pinned Vite production build passed in CI. The optimized image CPU function matched the per-pixel API on all 384 vectors (observed maximum difference 0); zero strength is exact. Tests also cover mixed RGBA/alpha, invalid input, sizing, decoder orientation options, cancellation and bitmap cleanup. The original per-pixel T1 API and vectors are unchanged.
- Desktop Chromium with synthetic 1280 × 720 video: Freeze preserved the last displayed simulated frame exactly (maximum pixel difference 0), stopped all tracks, and kept zero active tracks with no new requests after a hide/show cycle. Type, strength, Split / Full / Original remained usable; Resume made a new camera request. Frozen status remained explicit. Losing WebGL while frozen switched to the CPU backend with no camera restart.
- A real file-input selection opened a synthetic JPEG with EXIF orientation 6. Separate decode checks covered all eight EXIF orientations: every result was 240 × 400, with red at the top and blue at the bottom. A portrait EXIF-6 fixture is committed at `test/fixtures/portrait-exif6.jpg` (encoded pixels are 400 × 240, display orientation is 240 × 400).
- A 4000 × 3000 photo was reduced to **1632 × 1224** (1,997,568 pixels). With a simulated `MAX_TEXTURE_SIZE` of 512, it was reduced to **512 × 384**. Without WebGL, the complete 2 MP CPU output matched its reference exactly (maximum difference 0), and no camera request occurred.
- Unsupported-format input showed the JPEG/PNG/HEIC explanation while preserving an existing good image. Camera-denied and unavailable-WebGL states offered Use a photo. Back to camera resumed a live camera when WebGL was available. Unexpected track termination had its own message, separate from camera busy.
- Returning to camera or Home during a deliberately delayed decode discarded the late result and closed its bitmap; it could not replace the new view or reopen the camera. The favicon returned HTTP 200 in the local preview. The photo-view network check found zero off-origin requests and no unexpected console errors/warnings.
- Review screenshots use synthetic camera/photo fixtures. No physical camera permission or personal photo was used during development verification. These browser results do not close the phone checklist below.

## Step 5 phone checklist

- [ ] Freeze in a moving scene: image stops and the camera indicator switches off. Check Frozen status, all types, strengths and Split / Full / Original.
- [ ] Lock/unlock and switch apps while frozen: image and controls remain available; the camera stays off until Resume.
- [ ] Resume requests the camera. Repeat Freeze/Resume and leave See while frozen.
- [ ] Use a photo from the gallery: try a portrait camera photo and the EXIF fixture. Both appear upright. Check controls and portrait/landscape/full-screen layout.
- [ ] Try a large photo; camera details/output dimensions stay within 2 MP and the device texture limit. Back to camera works.
- [ ] Deny camera access and use a photo instead. Cancel a file choice and choose the same photo again.
- [ ] An unsupported image shows the clear error. A previous valid image remains usable; a new valid image can still be selected.
- [ ] Leave See or choose Back to camera while a large photo opens: no late photo replaces the new view, and no camera remains active off-screen.

## Step 6 implementation verification

- GitHub Actions passed ESLint, TypeScript, the pinned Vite production build and **965 tests**, including **100 T3 cases** and two animation-frame scheduling checks. T3 covers all three types at every supported strength, version handling, missing/invalid fields, clamping/rounding, first duplicate wins, ignored fields, URL privacy, link precedence, replaceState, reload preferences, storage failures, translated payloads, native sharing/cancellation, copy fallback and clipboard denial. After Rafaela's review, three added cases verify each saved compare mode: Original becomes Split for the linked visit, Split/Full stay as chosen, and all saved preferences remain unchanged with zero writes.
- Desktop Chromium: an incoming Protan / 53 link rounded to Protan / 50 and cleared its query. After the review correction, a Protan / 50 link with saved Tritan / 30 / Original opened **Split**, showing the approximation status; reload restored Original / Tritan / 30. T3 verifies that applying the link makes **zero settings writes**. Explicit mode, type and strength changes still save their current combined values.
- An unsupported version opened Deutan / 100 / Split, displayed the newer-version message and left the saved settings unchanged. With storage blocked, controls, photos and sharing remained usable.
- The newer-version message now disappears after the first simulation-control change, including divider movement. Desktop checks separately verified dismissal after a type, strength and comparison-mode change; the message text was cleared as well as hidden. No console errors/warnings were recorded.
- Native-share success, cancellation and failure were exercised with injected browser services, as were clipboard success and denial. Shared payloads contained only translated approximation text and the canonical settings URL; generated URLs dropped the outer query. Clipboard success displayed Link copied; denial displayed a selectable link; native cancellation did not copy. Catalan payload wording was also checked in the UI. No messages were sent to another person.
- Without WebGL, Back to camera stayed hidden after loading a photo. Five slider inputs in one browser task produced **one CPU draw**, using the final 80% setting. An unsupported image produced exactly one visible decode explanation, both with no previous photo and while preserving an existing photo. Console errors/warnings: none.
- At 390 × 844, 844 × 390 and 320 × 640, the share controls and manual link caused no horizontal overflow; the preview remained visible while controls scrolled. The review screenshot uses the synthetic EXIF fixture and a simulated successful clipboard service. Native Android sharing and cross-phone opening remain unverified until the checklist below is completed.

![Share this view and Link copied, using a synthetic photo](screenshots/see-share.jpg)

## Step 6 phone checklist — pending

- [ ] On each phone, change type, strength and compare mode. Reload or return from Home: all three return. Repeat with Original selected.
- [ ] Share this view from the live camera, a frozen view and a photo. The shared content contains approximation text and a settings-only link; it contains no image or language.
- [ ] Open the link on the other phone: its type and strength win. Saved Original opens Split for this visit; saved Split or Full stays as chosen. Reload before changing a control: the earlier saved preferences (including Original) return. Change a control, reload: the new combined settings return.
- [ ] Try `#/see?t=protan&s=53`: it opens Protan / 50 and clears the query. Try `#/see?v=2&t=protan&s=20`: it opens defaults with the newer-version message.
- [ ] Confirm native Android sharing works; cancel it without an unwanted copy. Where native sharing is unavailable, confirm Link copied and paste the link into another app. Blocked storage/clipboard remain desktop-tested unless reproduced on a phone.
