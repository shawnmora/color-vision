# Handoff to Luciela: Step 7 (Home, Learn, About)

From Rafaela · 2026-12-16

## Where we are

Steps 1–6 of Phase 1 are merged and passed on both family Android phones (see `DEVICE-TESTS.md`). Step 7 is the last one: the content pages. The English draft is in [`CONTENT-DRAFT-EN.md`](CONTENT-DRAFT-EN.md).

## Decided

- First draft in English. Spanish and Catalan come after Shawn's voice pass.
- About says the app was made by a father who is a medical doctor, and that it is not medical advice.
- Dedication: "For the kids who see the world in their own colors."
- No name, photo or identifying detail of Shawn's son anywhere in the app or the repo.

## What we need from you now

1. **Review the draft before anything is built.**
   - Check each fact against its linked source.
   - Flag any wording that sounds like a test, a diagnosis or medical advice.
   - Flag anything unclear for parents or teachers.
   - Flag anything a translator would struggle with.
2. **Propose the build plan for PR 7** (PHASE1.md sections 1, 5 and 9):
   - Routes `#/learn`, `#/learn/families`, `#/learn/teachers` and `#/about`.
   - Home cards linking to See and Learn.
   - One Markdown file per page per language in `content/<lang>/`, and how they are rendered.
   - A print stylesheet so the teacher one-pager prints on one A4 page.
3. **Answer one question:** do you prefer to build now with the English text and list the Spanish and Catalan placeholders in `src/i18n/TODO.md`, or wait for the final translations?

## Constraints that must hold

- Never call the app a test or a diagnosis. Every simulated view is an approximation.
- The privacy statements on About must stay true: no accounts, no analytics, nothing leaves the phone.
- Keep the sources linked on the pages that use them.
- No third-party requests (N2). Render the Markdown at build time or with a small local renderer, not a CDN.

## Still open (not yours)

- Shawn's voice pass, including the personal sentence on the families page.
- Spanish and Catalan translations, and a review of the Catalan by a native speaker.
