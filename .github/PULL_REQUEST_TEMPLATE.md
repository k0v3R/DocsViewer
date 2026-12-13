<!-- Thank you for the PR. Please fill in every section; a PR that does not
     say what it changes and how it was tested is hard to merge. -->

## What

<!-- One paragraph: what this PR changes, and why. Link issues with Fixes #N. -->

## Type

- [ ] Bug fix
- [ ] Feature
- [ ] Docs / screenshots
- [ ] Refactor (no behavior change)
- [ ] Chore / CI

## Ground rules check

- [ ] No bundler / npm / framework added
- [ ] JS stays ES2017 (no `?.`, no `??`) — required for Chromium 74 / CEP 10
- [ ] `js/CSInterface.js` untouched
- [ ] Read-only prime rule intact (panel still never loads an editable URL)
- [ ] Viewer iframe still has `disable-nodejs`; no mixed-context `require`
- [ ] Architectural changes come with an ADR under `docs/adr/`

## How it was tested

<!-- Walk the relevant sections of docs/TESTING.md. Paste the result:
     what you ran, what passed, what you skipped and why.
     “It should work” is not a test result. -->

- Premiere Pro version:
- [ ] docs/TESTING.md §0–§3 (install, URL pipeline, titles, read-only)
- [ ] Sections touched by this change: §__
- [ ] Panel console clean via http://localhost:8098 (Premiere running) — or
      dev-browser check (`index.html` opened directly)

**Notes / screenshots**

<!-- UI changes: before/after screenshots. -->
