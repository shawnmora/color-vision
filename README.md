# color-vision

A free web app that shows how people with color vision deficiency (CVD, daltonism) see the world, and helps them and the people around them. Spanish, Catalan and English. Working name; final name to be decided.

*Una app web gratuita que muestra cómo ven el mundo las personas con daltonismo y les ayuda, a ellas y a quienes las rodean.*

*Una app web gratuïta que mostra com veuen el món les persones amb daltonisme i les ajuda, a elles i a qui les envolta.*

## Status

The app provides a landing page, live camera simulator and developer renderer check in Spanish, Catalan and English. Freeze and local photos, including a CPU fallback, are implemented. Sharing and guides remain in later steps. Phase 1 is specified in [docs/PHASE1.md](docs/PHASE1.md). Overview in [docs/SPEC.md](docs/SPEC.md), decisions in [docs/DECISIONS.md](docs/DECISIONS.md).

## Principles

- **Nothing leaves the phone.** No accounts, no tracking, no uploads. The camera feed is processed on the device.
- **Approximation, not diagnosis.** Simulations model color confusions; they cannot show exactly what one person sees. The app makes no screening or diagnostic claims.
- **Never color alone.** Every color in the app's own interface is paired with words, icons or patterns.

## Team

- Shawn Mora: owner and final decisions
- Rafaela (Claude): product design, color science, specs, code review
- Luciela (ChatGPT): code

## License

MIT. See [LICENSE](LICENSE).

## Development

Use Node `24.22.2` (see `.nvmrc`). From the repository directory:

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite, including `/color-vision/`. Run `npm run check` for ESLint, translation/language tests and the production build. `npm run preview` serves the production build locally.

## Review and publishing

Every change goes through a pull request. Checks run on branches and pull requests. Only a merge to `main` (or a manual run targeting `main`) can deploy to GitHub Pages, and deployment runs the same checks first.

One-time owner setup: in **Settings → Pages → Build and deployment → Source**, select **GitHub Actions**. After this pull request is merged and deployment passes, the page will be at https://shawnmora.github.io/color-vision/.

Choose **Open camera** to enter See; camera permission is requested only there. Learn remains marked as coming soon. The first-visit language follows the browser's supported language preferences, falling back to Spanish; an explicit choice is remembered when browser storage is available.

## Translation review

All interface copy is in `src/i18n/{es,ca,en}.json`. T4 checks exact key parity and nonempty strings. Follow `src/i18n/TODO.md`; Catalan still needs a native-speaker review before the Phase 1 gate.

## Renderer check (work-plan step 3)

Open `/color-vision/#/test` to compare the CPU reference and WebGL output on the device being tested. The developer-only page runs all 384 cases, reads actual GPU pixels, reports the largest channel difference (must be at most 1), and requires exact zero-strength output. It also checks row orientation and original-left split comparison.

The preview shows the same 16 colors through CPU and GPU paths. Its frame counter counts actual draws at 1280×720, pauses while hidden, and does not claim camera performance. The page labels unavailable WebGL, precision fallback and context loss; a restored context rebuilds resources and repeats the checks.

Shawn reported T2 passing on both family Android phones in Chrome: 384/384, maximum difference 1, highp. See [device checks](docs/DEVICE-TESTS.md). The image-level CPU path requested in Rafaela's PR #4 review is implemented for static images in step 5; the per-pixel CPU API remains the reference.

The card also compares a paused synthetic video frame uploaded through `HTMLVideoElement` against the same decoded frame uploaded as RGBA bytes, for all three types at strengths 0, 0.53 and 1. This uses canvas capture, never camera permission. Unsupported capture/playback is explicitly **unverified**, not a pass. Browser color conversion is disabled on WebGL uploads. The numerical 384-case result remains separately visible.

## Camera and See (work-plan step 4)

Open `/color-vision/#/see` over HTTPS (or localhost during development). Defaults are Deutan, strength 100%, Split. Type buttons, a strength slider and Split / Full / Original work on the live video. Drag the divider or use its Left/Right/Home/End keys. Original stays unprocessed until Split or Full is selected and shows "Original · no simulation" instead of type/strength. Returning to Split or Full preserves those settings. There is no hold gesture. The preview stays visible while controls scroll independently; portrait video fills the width, with centred vertical cropping when needed, without stretching. Landscape contains the whole frame with no crop; the one-row toolbar and narrower side panel leave more room for the picture. Type subtitles are hidden in landscape. Split labels and the divider stay inside the actual image and controls disable text selection/touch callouts. **Stop camera** releases the camera; **Start camera** requests it again.

`src/camera/controller.ts` owns every stream, stops all tracks on route exit/backgrounding, handles late permission responses safely, resumes once on return, and allows one automatic restart after an unexpected track end. Permission denial never triggers automatic retries. Camera and graphics errors have explicit retry messages in all three languages. Camera errors now offer **Use a photo**, including when camera access is denied, no camera is found, or WebGL is unavailable.

Video frames go directly to `texImage2D`: no CPU frame copies or retained camera images. On context restoration the next video frame repopulates the texture. Rendering preserves aspect ratio and caps the longest output edge at 1280 without upscaling smaller sources. Camera constraints are ideal, so inspect the actual resolution before claiming 720p performance.

Expand **Camera details** on See for distinct camera frames processed per second, source resolution and output resolution. This uses `requestVideoFrameCallback` where available; the fallback deduplicates decoded frame counts. If neither source-frame API is available, media time drives drawing but FPS is explicitly unavailable: an advancing clock cannot prove distinct frames. Control redraws never inflate the counter. Unlike the synthetic renderer preview, measurable source-frame FPS is appropriate for N1. Phone acceptance is still required: see [the device checklist](docs/DEVICE-TESTS.md).

Use **Full screen** on See to hide browser chrome where the standard Fullscreen API is supported and enabled. The button changes to **Exit full screen**. Native Back/Escape updates the button and normal layout without changing simulation settings; leaving See exits the full screen it owns. Unsupported browsers hide the button; a rejected request leaves the camera usable and shows a retry message.

## Freeze and Photo (work-plan step 5)

**Freeze** captures the last uploaded, unprocessed camera texture before stopping every track. The status says **Frozen**; type, strength, Split / Full / Original remain usable. **Resume camera** makes a new camera request. Frozen and photo views do not restart the camera when returning from the background.

**Use a photo** opens an `accept="image/*"` file input. `createImageBitmap` applies `imageOrientation: 'from-image'` before resizing to at most 2,000,000 pixels and the renderer's texture/viewport limit. Smaller images are not upscaled. Decode failures (including unsupported HEIC) have a translated message. **Back to camera** releases the image and requests the camera again. Original file blobs and decoded bitmaps are not retained; late decode results after navigation or a return to camera are discarded. No file or pixel data is uploaded or placed in browser storage.

`src/color/image.ts` supplies the static-image CPU fallback: one validation, a 256-entry sRGB lookup table, and matrices prepared once per setting, including both tritan planes. The per-pixel API stays unchanged as the independent reference. The image API preserves alpha and input bytes, and exact zero strength. CPU rendering caches the simulated image; moving the divider only composites original and simulated canvases. Without WebGL, the image is limited to 2 MP and a 4096 px edge. Frozen/photos also fall back to CPU if their WebGL context is lost. Live camera processing still requires WebGL.

Steps 4 and 5 passed on both family Android phones, as reported by Shawn in [DEVICE-TESTS.md](docs/DEVICE-TESTS.md).

## Share links and saved settings (work-plan step 6)

**Share this view** uses native sharing when available, otherwise copies a settings-only link and says **Link copied**. If clipboard access is blocked, a selectable link is shown. Cancelling native sharing does not copy anything. The translated shared text calls the view an approximation. Neither photos nor camera frames are shared.

Links have the format `#/see?v=1&t=deutan&s=100`. Only the fragment carries settings; generated links remove any existing outer query. Incoming links override type and strength without overwriting local preferences. If the saved compare mode is Original, the link uses Split for this visit so the simulation is visible; saved Split or Full stays as chosen. Unknown versions show all defaults and the translated newer-version message; the first simulation-control change clears that note. After applying a link, `replaceState` clears its query to `#/see`; reloading then uses saved settings. T3 covers parsing, duplicates, rounding, precedence, URL contents, sharing and blocked storage.

Type, strength and Split / Full / Original are saved only when a control changes, inside try/catch. Language remains a separate preference. CPU still-image control draws coalesce through requestAnimationFrame; live video processing is unchanged. Back to camera is hidden without live rendering, and an initial decode error appears only once.
