# Phase 1 spec: See + Learn

Version 1.4 draft · 2026-12-03 · written by Rafaela, for Luciela to build and critique.

Phase 1 ships a live color-vision simulator and short guidance in Spanish, Catalan and English. It is done when the gate at the end passes. Anything not listed here is out of scope (see [SPEC.md](SPEC.md)).

**Wording rule:** the app talks about **simulation strength**, never "severity". Strength is a setting of the model. It does not measure anyone's vision. ("Severity" is the term in the source papers, so it may appear in code comments that cite them.)

## 1. Screens

| Screen | Route | Purpose |
| --- | --- | --- |
| Home | `#/` | App name, one-line purpose, two large buttons: **See** and **Learn**. Language switch. Link to About. |
| See | `#/see` | Full-screen camera (or photo) with the simulation and its controls |
| Learn | `#/learn`, `#/learn/families`, `#/learn/teachers` | Three short pages: what daltonism is, 5 tips for families, 5 tips for teachers |
| About | `#/about` | What the app is and isn't, privacy, sources and credits |
| Test card | `#/test` | Developer page: CPU and GPU results side by side for the reference colors, the largest difference as a number, and a frame counter |

### See screen

- **Status label:** always visible at the top. Split and Full show e.g. "Approximation · Deutan · strength 100%". Original shows exactly "Original · no simulation", translated in each language, without type or strength.
- **Type selector:** three buttons with words, never color alone: Protan, Deutan, Tritan. Each has a short plain-language subtitle in the translation files, e.g. "reds look darker", "red and green mix up", "blue and yellow mix up".
- **Strength slider:** "Simulation strength", 0–100 in steps of 10, with the number shown. End labels: "Original" and "Full". At 100 the subtitle under the slider reads "Full simulation", and between 10 and 90 it reads "Partial simulation". 0 shows the original image and the subtitle "No simulation".
- **Compare modes:**
  - **Split:** a draggable vertical divider, original on the left, simulated on the right. Both sides labeled in words.
  - **Full:** simulated only.
  - **Original:** show the live camera without simulation until Split or Full is tapped. Preserve the selected type, strength and divider position for returning to those modes. No hold gesture or hold hint.
- **Decision:** Hold replaced by an Original option (Shawn).
- **Layout:** the live preview stays visible while controls scroll in their own panel. Portrait video fills the available width without stretching; tall frames may be cropped vertically at the centre. Landscape contains the whole frame without cropping, with the divider and labels aligned to the actual image inside any letterboxing. The landscape toolbar is one slim row; the control panel takes about 34% (minimum 260 px) beside the preview where space permits, with type subtitles hidden to keep the buttons short. Controls disable text selection and touch callouts.
- **Full screen:** See offers a Full screen / Exit full screen button only when the Fullscreen API is supported and enabled. Enter only on a button press. Native Back/Escape exits update the button and restore the normal layout without changing simulation settings or adding history entries. Leaving See exits any full screen it owns. Failed requests show a retryable message while the camera remains usable.
- **Freeze:** captures the last uploaded unprocessed frame, then stops all camera tracks. The status includes "Frozen". Type, strength and all three comparison modes continue to work on it. **Resume camera** requests the camera again; returning from the background does not resume a frozen view by itself.
- **Photo:** **Use a photo** opens a file input with `accept="image/*"`. The image never leaves the device. Decode with `createImageBitmap` and `imageOrientation: 'from-image'`; then downscale to at most 2 MP and the GPU's texture/viewport limit, without upscaling. Stop the camera while a photo is shown. Offer **Back to camera** and a clear decode-error message for formats the browser cannot open (such as HEIC). Discard late decodes after navigation or returning to camera, and release decoded bitmaps.
- **Share:** shares simulation settings (section 4), never the photo or camera image.
- **Defaults:** Deutan, strength 100, Split.

### Camera lifecycle

The camera runs only while the See screen is visible, live and not frozen.

| Event | What happens |
| --- | --- |
| Enter See | Request the rear camera (`facingMode: "environment"`, ideal 1280×720). Show "Starting camera…" while waiting. |
| Permission granted | Live view starts. |
| `NotAllowedError` (denied) | Message: "Camera access is off. You can still use a photo." Show the Photo button and a short hint on how to allow the camera. Don't ask again by itself. |
| `NotFoundError` (no camera) | Message: "No camera found." Show the Photo button. |
| `NotReadableError` (camera busy) | Message: "The camera is being used by another app." Show a **Try again** button. |
| Page hidden (`visibilitychange`, or `pagehide`) | Stop every track and release the camera. Remember that the camera was live. |
| Page visible again | If the camera was live and the view isn't frozen, request it again, once. If that fails, show the message for the error plus **Try again**. Never retry in a loop. |
| Track ends on its own (`ended` event) | Same as page visible again: one automatic restart, then "The camera stopped unexpectedly" plus **Try again** and **Use a photo**. Keep this separate from the camera-busy message. |
| Freeze | Keep the last frame on screen, then stop the tracks. Resume requests the camera again. |
| Photo chosen | Stop the tracks and show the photo. A **Back to camera** button requests the camera again. |
| Leave See (any route change) | Stop every track. |

**WebGL unavailable:** show "This phone can't run the live view" and offer **Use a photo**, which uses the CPU path. The image-level function takes `Uint8ClampedArray`, validates once, decodes with a 256-entry sRGB lookup table and prepares matrices once per setting. Test it against the per-pixel reference on all 384 vectors (within 1; zero exact). Cache the simulated still image so split-divider movement does not re-run the simulation. The CPU photo path is limited to 2 MP and a 4096 px edge. Static images also use CPU rendering if their graphics context is lost.

## 2. Color pipeline (exact)

All matrices act on **linear-light sRGB**. Per pixel:

1. Decode sRGB to linear: `c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ^ 2.4`
2. Simulate (below), with strength `s` in [0, 1].
3. Clamp to [0, 1].
4. Encode to sRGB: `c <= 0.0031308 ? 12.92 * c : 1.055 * c ^ (1 / 2.4) - 0.055`

The constants are in [`data/cvd-constants.json`](../data/cvd-constants.json), generated by [`tools/generate_cvd_data.py`](../tools/generate_cvd_data.py) from published sources. Don't retype them by hand; import the JSON.

### Protan and deutan: Machado, Oliveira & Fernandes (2009)

- `protan` and `deutan` each hold 11 matrices (3×3, row-major) for strengths 0.0, 0.1 … 1.0 (the `strengths` array).
- For `s`: `lo = floor(s * 10)`, `hi = min(lo + 1, 10)`, `t = s * 10 - lo`, `M = (1 - t) * M[lo] + t * M[hi]`, then `out = M × in`.
- Note: the DaltonLens Python package computes `t` differently between grid points. Don't copy that line. Grid strengths are checked against DaltonLens; off-grid strengths are checked against the interpolation identity (section 3).

### Tritan: Brettel, Viénot & Mollon (1997)

1. `lms = lmsFromLinearRgb × rgb`
2. If `dot(lms, separationPlaneNormal) >= 0`, use `projectionOnPlane1`; otherwise use `projectionOnPlane2`.
3. Replace only the S component: `lms.s = dot(projection, lms)`
4. `sim = linearRgbFromLms × lms`
5. Strength: `out = s * sim + (1 - s) * rgb`. This linear blend is an approximation for partial tritan.

### Shader notes

- Video textures arrive sRGB-encoded. Decode in the fragment shader using the piecewise formula, not a 2.2 gamma.
- Use `highp` floats in the fragment shader. If the device only offers `mediump`, log it and still run.
- At strength 0, skip the simulation entirely, so the output is exactly the input.
- Split view: a uniform `u_split` (0–1 across the width). Pixels left of it are drawn unprocessed. The divider line and its labels are HTML on top, not shader.
- Keep a CPU implementation (`src/color/`) for tests, the test card, and the photo path on devices without WebGL.

## 3. Reference tests

[`test/fixtures/cvd-reference-vectors.json`](../test/fixtures/cvd-reference-vectors.json) has 384 cases, all 8-bit sRGB in and out, for 16 named colors × 3 types:

| Check | Strengths | Cases | How the expected values were verified |
| --- | --- | --- | --- |
| `grid` | 0.3, 0.6, 1.0 | 144 | Against DaltonLens's independent implementation; largest difference 1 |
| `off-grid` | 0.05, 0.53, 0.55, 0.95 | 192 | Interpolation identity: the linear-light result equals the blend of the two neighboring grid results, and each channel lies between them |
| `zero` | 0.0 | 48 | Must equal the input exactly |

The generator runs every check before writing. If any check fails, it exits with an error and leaves the files untouched. `python tools/generate_cvd_data.py --check` runs the checks without writing.

| Test | Checks | Pass |
| --- | --- | --- |
| T1 | CPU implementation against all 384 vectors | Each channel within 1; `zero` cases exact |
| T2 | GPU against CPU, on the `#/test` card | Largest difference within 1, read on Shawn's Android phone in Chrome |
| T3 | Share link: every case in section 4 | All cases |
| T4 | Translation parity: every key in `es.json` exists in `ca.json` and `en.json`, with no empty strings | Runs in CI from PR 1 |

## 4. Share link

```
https://shawnmora.github.io/color-vision/#/see?v=1&t=deutan&s=100
```

The settings go in the URL fragment (after `#`), which browsers never send to the server, so even the host never sees them. A link carries only `v`, `t` and `s`: no names, no language, nothing else.

### Fields

| Field | Values | Missing or invalid |
| --- | --- | --- |
| `v` | Format version. Phase 1 writes `1`. | Missing: treat as `1`. Unknown (including a non-whole number), or higher than this app knows: ignore `t` and `s`, open See with the defaults, and show "This link was made by a newer version. Showing the default view." |
| `t` | `protan`, `deutan`, `tritan` (lowercase) | Use the default (`deutan`) |
| `s` | 0–100 | Not a number: use the default (100). Out of range: clamp to 0–100. Otherwise round to the nearest 10. |

Unknown fields are ignored. If a field appears twice, the first one counts.

### Which settings win

1. **A valid share link wins.** Opening a link applies its simulation type and strength, whatever this device last used. It does not share the photo, frozen frame, comparison mode or divider position. If the device's saved comparison mode is Original, use Split for this visit so the recipient sees the simulation, without changing saved settings. Saved Split or Full is retained; an unsupported version opens all defaults.
2. **A link doesn't overwrite this device's saved settings.** They're saved again only when the person changes a control on See.
3. **No link:** use this device's saved settings, or the defaults if there are none or storage is blocked.
4. After a link is applied, remove the query from the address bar (`history.replaceState` to `#/see`), so reloading doesn't reapply it over later changes.
5. Clear the newer-version note after the first simulation-control change, including moving the divider.

### Wording

- Button: **Share this view** (Shawn).
- Shared text, with the link after it: "See how colors can look with [type] color vision. This is an approximation." `[type]` comes from the translation files (e.g. "deutan").
- No medical words in shared text: no "diagnosis", "test", "severity" or "my son".
- Web Share API when the browser has it. Otherwise copy the link and show "Link copied".

## 5. Languages

- **From the scaffold (PR 1):** `src/i18n/es.json`, `ca.json` and `en.json` exist with identical keys, and T4 runs in CI. Every string added in any later PR goes into all three files in that same PR. No text is hard-coded in the code.
- Placeholder translations are allowed while building. List their keys in `src/i18n/TODO.md`, and empty the list before the gate.
- First visit: pick from the browser language (`es`, `ca`, `en`), otherwise Spanish. The switch on Home remembers the choice.
- Learn pages: one Markdown file per page per language in `content/<lang>/`, kept separate from the code.
- Rafaela drafts the content structure. Shawn writes or approves the voice. Catalan is checked by a native speaker before launch.

## 6. Pinned dependencies

- **JavaScript:** exact versions in `package.json` (no `^` or `~`), `package-lock.json` committed, and CI installs with `npm ci`. Node version pinned in `.nvmrc` and `engines`.
- **GitHub Actions:** pin each action to a full commit SHA, with the version in a comment.
- **Python generator:** exact versions in [`tools/requirements.txt`](../tools/requirements.txt). Regenerating with other versions must still pass every check; if it doesn't, the generator refuses to write.
- Updates come as their own small pull request, never mixed into feature work.

## 7. Non-functional requirements

| ID | Requirement | How to check |
| --- | --- | --- |
| N1 | At least 24 frames per second at 720p on the family's Android phones | Frame counter on the test card |
| N2 | No network requests except the app's own files: no analytics, CDNs or web fonts | Browser DevTools, Network tab |
| N3 | Touch targets at least 44 px, body text at least 16 px, AA contrast | Manual check |
| N4 | Every control has a visible word or label; nothing relies on color alone | Manual check |
| N5 | Portrait first; landscape still usable | Manual check |
| N6 | Browser storage wrapped in try/catch, so the app runs even when storage is blocked | Private-mode test |

## 8. Project layout

```
index.html
src/main.ts            app start and router
src/screens/           home, see, learn, about, testcard
src/color/             srgb.ts, cvd.ts (CPU reference)
src/camera/            lifecycle (section 1)
src/share/             link parse and format (section 4)
src/gl/                renderer.ts, shaders
src/i18n/              i18n.ts, es.json, ca.json, en.json
content/<lang>/        what-is.md, families.md, teachers.md
data/cvd-constants.json
test/                  unit tests, fixtures/
tools/                 generate_cvd_data.py, requirements.txt
```

## 9. Work plan: one small pull request at a time

Each pull request says what changed and how to test it, and includes a screenshot when the screen changes. Rafaela reviews; Shawn merges.

| PR | Contents | Done when |
| --- | --- | --- |
| 1 | Scaffold: Vite, TypeScript, ESLint, Vitest, pinned dependencies, the three translation files and the T4 parity test. GitHub Actions for lint, test and build, plus deploy to GitHub Pages from `main` | A placeholder page is live in all three languages and the checks pass |
| 2 | Color core: `src/color/`, loads the constants | T1 passes |
| 3 | WebGL renderer and the `#/test` card | T2 passes on Shawn's phone |
| 4 | Camera and See screen: modes, type, strength, status label, the full lifecycle table, error states | Works on Shawn's Android phone; N1 met |
| 5 | Freeze and photo upload (respect the photo's orientation) | Both work on Android |
| 6 | Share link and saved settings | T3 passes; a link opens the same simulation settings on another phone |
| 7 | Home, Learn and About content | All three languages readable; the placeholder list is empty |

## 10. Manual checklist before the gate

- [ ] Android Chrome: camera, all three types, strength slider, Split / Full / Original; Original status says "Original · no simulation", and returning to Split/Full restores the chosen settings
- [ ] Portrait preview fills the width; split labels stay inside; the picture stays visible while scrolling and changing controls; long-pressing controls does not select text
- [ ] Landscape shows the whole frame without cropping; toolbar is one slim row; controls take about 34% (minimum 260 px) with short type buttons
- [ ] Full screen enters and exits by button and native Back; settings and camera remain usable after exit; unsupported browsers hide the button
- [ ] Lock the phone, unlock it: the camera comes back once by itself
- [ ] Switch to another app and back: same
- [ ] Deny camera permission: the photo path works, with no repeated prompts
- [ ] Open the camera in another app first: the "camera busy" message and Try again work
- [ ] A photo taken in portrait shows the right way up
- [ ] A shared link opens the same simulation settings on a second phone, and the second phone's saved settings are unchanged
- [ ] A link with `v=2` shows the default view and the newer-version message
- [ ] iPhone Safari in a tab and as a home-screen app (borrow one if needed)
- [ ] Network tab shows only the app's own files

## 11. Gate

Phase 1 is done when T1–T4 pass, the checklist is complete, and a family member or teacher who used it names one useful change they will make.
