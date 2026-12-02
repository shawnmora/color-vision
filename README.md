# color-vision

A free web app that shows how people with color vision deficiency (CVD, daltonism) see the world, and helps them and the people around them. Spanish, Catalan and English. Working name; final name to be decided.

*Una app web gratuita que muestra cómo ven el mundo las personas con daltonismo y les ayuda, a ellas y a quienes las rodean.*

*Una app web gratuïta que mostra com veuen el món les persones amb daltonisme i les ajuda, a elles i a qui les envolta.*

## Status

The first implementation provides a landing page in Spanish, Catalan and English. The simulator and guides are still being built. Phase 1 is specified in [docs/PHASE1.md](docs/PHASE1.md). Overview in [docs/SPEC.md](docs/SPEC.md), decisions in [docs/DECISIONS.md](docs/DECISIONS.md).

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

This scaffold does not request the camera or implement the simulator. The See and Learn cards are clearly marked as coming soon. The first-visit language follows the browser's supported language preferences, falling back to Spanish; an explicit choice is remembered when browser storage is available.

## Translation review

All interface copy is in `src/i18n/{es,ca,en}.json`. T4 checks exact key parity and nonempty strings. Follow `src/i18n/TODO.md`; Catalan still needs a native-speaker review before the Phase 1 gate.

## Renderer check (work-plan step 3)

Open `/color-vision/#/test` to compare the CPU reference and WebGL output on the device being tested. The developer-only page runs all 384 cases, reads actual GPU pixels, reports the largest channel difference (must be at most 1), and requires exact zero-strength output. It also checks row orientation and original-left split comparison.

The preview shows the same 16 colors through CPU and GPU paths. Its frame counter counts actual draws at 1280×720, pauses while hidden, and does not claim camera performance. The page labels unavailable WebGL, precision fallback and context loss; a restored context rebuilds resources and repeats the checks.

A desktop pass does not close T2: Shawn still needs to open the deployed page in Android Chrome on the family's phones and record the result. The image-level CPU optimizations in Rafaela's PR #4 review remain for the later photo feature; the per-pixel CPU API remains the reference.
