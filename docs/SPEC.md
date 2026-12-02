# Spec (public version)

Version 0.3 · 2026-12-02. The private project brief holds personal context; this file holds only what the code needs.

## Goal

Someone who uses the app changes one concrete thing for a person with CVD: a marker color, a worksheet, a game.

## Modules

| Module | What it does | Phase |
| --- | --- | --- |
| See | Live camera simulation of protan, deutan and tritan, with a simulation-strength slider (weaker to full) | 1 |
| Learn | Short guides for people with CVD, families and teachers | 1 (short), 4 (full) |
| Help | Tap to name a color, find a color on screen, experimental enhancement | 2 |
| Screening | Separate research track. Not in the build until checked against established clinical tests and reviewed for regulation. | 3 (research) |

## Phase 1 scope

Full detail in [PHASE1.md](PHASE1.md).

**In:**
- Simulation of protan, deutan and tritan with a simulation-strength slider
- Live camera, plus photo upload as a fallback
- Compare view: original and simulated, side by side or by swipe
- Freeze frame
- "Share simulation settings" link that carries only type and strength, no personal data or images
- Interface and short guidance in Spanish, Catalan and English

**Out (later):**
- Monochromacy, gallery of everyday scenes
- Help module
- Screening
- Full guides, install polish

**Gate to finish Phase 1:** reference tests pass, the app works on the family's Android phones, and a family member or teacher names one useful change.

## Color science

- **Simulation:** Machado, Oliveira & Fernandes (2009) for protan and deutan, interpolating the published matrices across strength 0–1. Brettel, Viénot & Mollon (1997) for tritan.
- **Pipeline:** decode sRGB to linear light, apply the simulation matrix, encode back to sRGB.
- **Naming and finding colors (Phase 2):** in a perceptual space (OKLCH). Allow uncertain names such as "blue or purple". Finding uses hue plus lightness and chroma thresholds.
- **Labeling:** every simulated view is labeled an approximation.
- **Validation:** automated reference tests compare our output with published values. Feedback from people with CVD is a signal to investigate, not a pass/fail test.

## Settings model

Three settings, kept separate and stored only on the device:

1. What was clinically reported (optional, user-entered)
2. What the simulator shows (type, strength). Strength is a model setting, not a measurement of anyone's vision.
3. What Help uses (Phase 2)

Only setting 2 goes into a share link.

## Architecture

- Static web app that can be installed to the home screen. No backend.
- TypeScript, Vite and WebGL. Plain HTML and CSS for the interface, no large framework.
- Camera via `getUserMedia` (needs HTTPS). Test the camera after the phone locks or switches apps.
- One translation file per language.
- Hosting on GitHub Pages from this repository.

## Privacy and safety

- No accounts, analytics or uploads.
- No personal or identifying data in the repository, the app or share links.
- Help must not be the only check for safety-critical colors (traffic lights, medication, warning labels); the app says so.
- No Ishihara plates, no copyrighted characters, only our own images.

## Open questions for Phase 1

1. Reference values and tolerance for the matrix tests
2. Share link URL format that stays stable across versions
3. Deploy: GitHub Pages with automatic deploys from `main`
