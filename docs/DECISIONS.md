# Decisions

Newest first. Each line: date · decision · who decided.

| Date | Decision | By |
| --- | --- | --- |
| 2026-12-03 | Valid links use Split for this visit when the saved mode is Original, leaving saved settings unchanged; saved Split/Full stay as chosen. Clear the newer-version note after the first simulation-control change | Shawn, following Rafaela's PR #11 review |
| 2026-12-03 | Step 5 (Freeze and Photo) passed on both family Android phones | Shawn |
| 2026-12-03 | Share this view sends only version, type and strength in the fragment, with translated approximation wording. Incoming links override type/strength without saving; comparison mode remains device-local. Clear the consumed query with replaceState | Shawn; compare-mode interpretation by Luciela |
| 2026-12-03 | Save type, strength and comparison mode only after a control changes; blocked storage must not interrupt use. Coalesce CPU control renders with requestAnimationFrame; hide Back to camera without live rendering and show each decode failure once | Shawn, following Rafaela's PR #10 review |
| 2026-12-03 | Step 4 passed on both family Android phones: camera, all modes, lock/unlock, Stop/Start, Home/back, landscape, full screen and Android Back | Shawn |
| 2026-12-03 | Freeze retains the last unprocessed frame before releasing tracks; frozen controls remain active; photos use local EXIF-aware decoding, 2 MP/texture limits, and an image-level CPU fallback | Shawn, following Rafaela's PR #4 note |
| 2026-12-03 | Distinguish unexpected camera stops from camera-busy errors; add the app favicon | Shawn |
| 2026-12-02 | Portrait fills width; landscape fits the whole frame; full screen on See. | Shawn |
| 2026-12-02 | Hold replaced by an Original option (Shawn). Original stays on until Split or Full is selected and shows "Original · no simulation"; controls disable text selection and touch callouts | Shawn |
| 2026-12-02 | Keep the preview visible while controls scroll independently; fill portrait width without distortion and contain split labels | Luciela, following Shawn's phone feedback |
| 2026-12-02 | Step 4 uploads video directly, disables WebGL browser color conversion, checks decoded still-video parity, and counts processed source frames for N1; no camera-frame cache | Luciela, following Rafaela's PR #5 review |
| 2026-12-02 | Freeze and photo recovery remain step 5; intermediate camera errors clearly say photo support comes next | Luciela, following the work-plan split |
| 2026-12-02 | T2 accepted on both family Android phones: 384/384, largest difference 1, highp (reported by Shawn); camera N1 remains a separate device check | Shawn |
| 2026-12-02 | Simulator wording: "Original"/"Full" slider ends, generic "Partial simulation"/"Full simulation" labels, and "Share simulation settings" (settings only, no image) | Luciela, Rafaela |
| 2026-12-02 | UI says "simulation strength", never "severity" | Luciela, Rafaela |
| 2026-12-02 | A valid share link wins over saved settings but doesn't overwrite them | Luciela, Rafaela |
| 2026-12-02 | Exact dependency versions for JavaScript, Actions and the Python generator | Luciela |
| 2026-12-02 | Translation files and parity test from the scaffold PR | Luciela |
| 2026-12-02 | Repository `color-vision`, public, MIT license | Shawn |
| 2026-12-02 | Hosting on GitHub Pages | Shawn, Rafaela |
| 2026-12-02 | Family testing on Android; iPhone checked separately | Shawn, Luciela |
| 2026-12-02 | Public from the start, with no identifying personal data | Shawn, Luciela |
| 2026-12-02 | Languages: Spanish, Catalan, English | Shawn |
| 2026-12-02 | Phase 1 includes protan, deutan, tritan, a severity slider and a share link | Shawn |
| 2026-12-02 | Screening moved to a separate research and regulatory track | Luciela, Shawn |
| 2026-12-02 | Three separate settings: clinically reported, simulator, Help | Luciela |
| 2026-12-02 | Help order: tap to name and find a color first; enhancement experimental | Luciela |
| 2026-12-02 | Stack: TypeScript, Vite, WebGL | Luciela |

## Open

- Final app name (working names: color-vision, Prisma)
