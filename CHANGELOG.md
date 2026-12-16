# Changelog

All notable changes to this project are documented in this file.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/).

[Unreleased]: https://github.com/k0v3R/DocsViewer/compare/v0.3.3...HEAD
[0.3.3]: https://github.com/k0v3R/DocsViewer/releases/tag/v0.3.3
[0.3.2]: https://github.com/k0v3R/DocsViewer/releases/tag/v0.3.2
[0.3.1]: https://github.com/k0v3R/DocsViewer/releases/tag/v0.3.1
[0.3.0]: https://github.com/k0v3R/DocsViewer/releases/tag/v0.3.0
[0.2.0]: https://github.com/k0v3R/DocsViewer/releases/tag/v0.2.0
[0.1.1]: https://github.com/k0v3R/DocsViewer/releases/tag/v0.1.1
[0.1.0]: https://github.com/k0v3R/DocsViewer/releases/tag/v0.1.0

## [0.3.3] - 2026-12-16

Second post-release patch: build/packaging hardening from the 2026-12-16
audit (ZXPSignCmd SHA-256 pin, LICENSE/NOTICE in the ZXP, a CSP), an
accessibility pass mirroring the sibling Notes Maker set, and two
correctness fixes in the URL gate and the export fetch.

### Added
- **CSP** in `index.html`, adapted to this panel: scripts strictly
  `'self'`, no connections, no forms, `frame-src` limited to
  `about:` (the panel's own `about:blank`/`srcdoc` frame navigations) and
  `docs.google.com` (the preview); styles keep `'unsafe-inline'` because
  the srcdoc reader inherits the policy and is built entirely from inline
  `<style>` blocks (SECURITY.md, "Design notes")
- **SHA-256 pin for ZXPSignCmd**: the build verifies the downloaded — and
  the already-cached `%TEMP%` — binary against the pinned hash before it
  is ever executed
- **LICENSE and NOTICE now ship inside the ZXP** — the MIT text and the
  third-party notices travel with the distributed package
- **Accessibility** (mirrors the Notes Maker audit set): recent-document
  rows are keyboard-focusable (**Enter/Space** open; the row's own buttons
  keep their keys), notices announce as `role="status"` (info) /
  `role="alert"` (errors), the **Aa**/**release** buttons carry
  `aria-expanded`, the book/theme/font toggles carry `aria-pressed`,
  opening a popover moves focus into it, closing (Escape / outside click)
  returns focus to its trigger, **Tab** cycles inside, and
  `:focus-visible` rings appear on newer hosts

### Fixed
- Published-doc links (`…/document/d/e/<token>/pub`) are **rejected with
  the clear notice** instead of opening a broken `…/d/e/preview` — the
  URL gate no longer accepts the literal id `e`
- A synchronous throw inside `httpsGetText()` could report its error
  twice (timer firing after the catch callback): the catch path now marks
  the fetch finished and drops the timer/request first
- The reader sanitizer also removes `<base>` (a base tag would re-anchor
  every relative URL inside the reader)

### Changed
- `build-zxp.ps1` validates `-Version` against the manifest and always
  removes its `%TEMP%` staging folder — including on failures
- CI pins its Actions by commit SHA and verifies `CSInterface.js` by its
  full-file SHA-256 (not just the Adobe header); `.gitignore` covers
  `*.p12`/`*.pfx`/`*.pem`/`*.key`/`.env*`
- The notice color follows the host theme: `--danger` darkens on light
  Premiere skins so the text stays readable
- The build docs no longer advertise a certificate-password override — the
  build runs on its documented default, matching the sibling Effects Finder
  project (`docs/PRIVACY.md`, `docs/INSTALL.md`)
- RELEASING.md documents the actual release flow (GitHub REST API with a
  token from `git credential fill` — `gh` is not installed here)

## [0.3.2] - 2026-12-16

### Added
- Reading appearance: a **Mono** font preset (Consolas) alongside
  Sans / Serif
- **Release button** on the bottom bar (start page only; hidden while a
  document is open): its tooltip shows the running version, and a click
  opens a small popover (like Aa) with two link buttons — **k0v3R** and
  **Releases** — opening the author's GitHub profile and the releases page
  in the default browser. No version check, no network requests from the
  panel itself

### Changed
- **Font size moved into the Aa popover** — its own `A−` / label / `A+`
  row between Font and Line spacing (the label resets to 12 px; `Ctrl`
  `=` / `−` / `0` keep working). The bottom bar now keeps the zoom group
  (preview only) at the center and Aa · book at the right
- Notices (rejected links, reader state, …) render as a strip **overlaying
  the bottom of the viewport, directly above the bottom bar** — showing one
  never moves the document list or the toolbars, and all of them auto-hide
  after **3 seconds**. The only exception is *Loading reader view…*, which
  stays until the reading view is ready or falls back to the preview
- The **bottom control bar is visible on the start page too**: it hosts the
  release tag there; the document controls (open-in-browser · reload ·
  zoom · reading-view toggle) appear only while a document is open
- Start page: the hint block shows **only while the list is empty** — it
  disappears as soon as a first document is added and returns when the
  last one is removed

### Fixed
- Closing a document could leave the panel on an **empty viewer** instead
  of the start page: the iframe's `load` event for the `about:blank`
  navigation can fire while the frame has **no document yet** (no
  `contentDocument`, and its window location throws), which the blank
  check misread as cross-origin "real content". The check now falls back
  to the iframe's `src` attribute — while it points at `about:blank`,
  nothing cross-origin can be on screen

### Removed
- The *No documents yet.* placeholder (the hint block is the empty state
  now)

## [0.3.1] - 2026-12-04

First post-release patch: hardening from a full-project audit, an honest
error state for documents that are not shared publicly, and the
address-input ×.

### Added
- Address input: a **×** at the right edge (visible while the input has
  text) clears the input and refocuses it
- Documents that are **not shared publicly** get an explanatory
  *This document is not shared publicly* panel over the viewer — Google's
  sign-in form is never rendered; **Reload** after fixing the sharing opens
  the document
- **Resume/store hardening**: entries read from `docsviewer.docs` are
  re-derived through `parseGoogleDoc()` on every read — a hand-edited store
  can no longer open a non-canonical (e.g. editable) URL or an arbitrary host
  (SECURITY.md, "Local state injection")
- Exports **larger than 4 MB** now fail with a notice and fall back to the
  Google preview, as SPEC §4 always said, instead of rendering a truncated page
- The reader sanitizer works on the parsed DOM (DOMParser) — ordinary text
  that merely looks like markup (`" one=1"`, `JavaScript: …`) is no longer
  stripped from documents
- Start page: no more spurious divider when **all** documents are pinned
- Titles: hex entities (`&#x…;`) decode; emoji and astral characters survive
  (`fromCodePoint` instead of `fromCharCode`)
- Multi-account links (`…/document/u/1/d/<id>/…`) are accepted
- Reading view: in-document `#` anchors (table of contents) scroll again;
  `Ctrl` `=` / `−` / `0` and `Escape` keep working after clicking into the
  text (keys are forwarded from the frame); a stray `about:blank` load no
  longer hides the *Loading reader view…* notice early
- `.notice-info` styling actually exists now (info notices rendered in the
  danger-red color before)
- Hover overlays and scrollbar thumbs follow the host theme (visible on
  light Premiere skins)
- Minimum panel width raised to 240 px — the centered zoom/font group no
  longer overlaps the edge buttons
- `build-zxp.ps1` fails on signing/verification errors and pins the
  ZXPSignCmd download to a fixed commit; the ZXP no longer contains the
  `.debug` file (built from a `%TEMP%` staging copy);
  `install.ps1` replaces the installed folder wholesale (no stale files) and
  delegates `-Uninstall` to `uninstall.ps1` (no duplicated logic)

### Changed
- Removed the dead session-stack leftovers (`historyStack`/`histPos`) —
  back/forward was removed in 0.1.1; `reload()` and titles work off
  `currentEntry`
- `httpsGetText()` decodes UTF-8 incrementally (`string_decoder`), follows
  only https redirects resolved via `new URL(relative, base)` (not the
  deprecated `url.resolve`), and no longer re-concatenates the whole buffer
  on every chunk
- Removed unused screenshots (`reader-light`, `reader-sepia`,
  `start-page-hover`); removed redundant `.hidden` CSS overrides; one shared
  `CSInterface` instance instead of per-call construction
- CI now checks the ES2017 baseline (`?.` / `??` absent) and the version
  strings in `index.html` (`?v=`), the README badge and SPEC

## [0.3.0] - 2026-12-04

Reading-view and start-page refinements on top of 0.2.0, plus the
publication-ready repository set. This is the **first public release**.

### Added
- Reading appearance: **line spacing** control in the **Aa** popover —
  1–3 in 0.25 steps, default **1.5**, applied to the whole text and
  persisted with the other appearance settings
- Start-page row actions (**Feather** icons): **×** removes a document from
  recents, **★** toggles the pin (filled in the accent color when pinned);
  both fade in on row hover and the space is always reserved so names never
  shift
- The reading view suppresses the browser context menu (Back/Forward/Print/
  View source) — except on **selected text**, where right-clicking keeps the
  selection and Copy works
- GitHub community set: contributing guide, security policy, code of
  conduct, issue/PR templates, static CI, social preview
- docs/PRIVACY.md — exact network activity and local state
- NOTICE — third-party terms (Adobe CSInterface.js, Feather icons)
- README screenshots of the actual panel UI

### Changed
- **Font size is one global value** (default **12 px**) applied to the whole
  text — headings and odd-sized fragments from the export included. The old
  per-element scaling that preserved the document's size differences is gone
- The pin icon is now a **star** (the pin itself is unchanged)
- Start page: text cannot be selected and right-click does nothing; the hint
  block is vertically centered in the leftover space and pushed below a long
  list (never overlapped); the empty-list message is centered
- Versions: manifest bundle/extension, ZXP build script and docs are 0.3.0
- LICENSE no longer claims `js/CSInterface.js` is MIT-relicensed: the Adobe
  file is included unmodified and remains under Adobe's own terms (NOTICE)
- The **Aa** popover is compact (172 px) and its rows fill its width evenly:
  the theme swatches and the line-spacing controls use aligned equal columns
  and Sans/Serif split their row in half — no leftover space on the right

## [0.2.0] - 2026-12-01

Adds a **reading view** for Google Docs documents with our own stylesheet over
the exported document ([ADR-0008](docs/adr/ADR-0008-reader-mode.md)) — the
original document is never modified.

### Added
- **Reading view** (documents only — and **the default way documents open**):
  the document's HTML export — readable without auth for link-shared docs — is
  fetched once through the embedded Node runtime and re-rendered in a
  sandboxed same-origin frame with the panel's own CSS. Original formatting
  (bold, italic, strikethrough, headings, lists, tables, images) is preserved;
  only colors, font size and the font family change; the export's page
  geometry and paragraph spacing are ignored — the text spans the panel with
  **7 % side / 5 % top-bottom margins** (the export's ~451 pt page-width cap
  is overridden), **line spacing 1.25** and a **1.5 em paragraph gap**;
  **Google Docs comments are stripped** (the `[a]` markers and the comment
  blocks at the end of the export); scrollbars are square like Premiere's
- Appearance defaults: **Dark** theme, **Serif** font, **14 px**; presets
  Dark / Light / Sepia and the Serif / Sans switch persist across sessions
  (`docsviewer.appearance`)
- The book toggle sits at the right of the bottom bar; in reading view the
  zoom controls are replaced by **font-size** controls (10–32 px,
  `Ctrl` `=` / `−` / `0`), and the preview's zoom is restored on exit
- Appearance popover (**Aa**): theme swatches and the Serif / Sans switch;
  **Light** keeps the document's original text colors (Dark/Sepia recolor);
  the popover closes on any click outside it, **including in the document**
- Reader links open in the default browser; a document whose export is
  forbidden or unavailable falls back to the Google preview with a notice

### Changed
- The Node GET logic moved into a shared `httpsGetText()` helper (redirects,
  byte cap, timeout) used by both title fetching and the export fetch
- Bottom bar reordered: **Open in browser** and reload at the left edge; the
  zoom / font-size group is anchored exactly at the panel's center line
- Versions: manifest bundle/extension and the ZXP build script are 0.2.0

### Security
- Reader content runs with `sandbox="allow-same-origin"` (no scripts) and
  `disable-nodejs`; scripts, event handlers and `javascript:` URLs are stripped
  as defense in depth — the remote document can never execute code in the panel

## [0.1.1] - 2026-12-01

The panel becomes a focused, read-only Google Docs reader
([ADR-0006](docs/adr/ADR-0006-google-docs-only-and-readonly.md), superseding
[ADR-0005](docs/adr/ADR-0005-open-host-policy.md)).

### Changed
- **Google Docs only**: links outside `docs.google.com` (all four doc types:
  documents, spreadsheets, presentations, drawings) are rejected with an
  explicit notice; the earlier open-host policy is withdrawn
- **Read-only prime rule**: every accepted link is rewritten to its canonical
  `…/preview` form (only `resourcekey` survives from the query) — the panel
  cannot open an editable URL, by construction
- The address bar is replaced while a document is open: type-colored Google
  icon + **real document title** + **×** to close it (returns to the start
  page)
- **Control bar moved to the bottom** of the panel and simplified to
  reload · zoom · open-in-browser; back/forward removed — previews are
  single-page, recall between documents is the start page's job
- Recents moved from the address-bar dropdown to the **start page**: a list of
  document names (no URLs), most recent first, unpinned entries capped at 10

### Added
- **Document titles** resolved via Premiere's embedded Node runtime
  (`cep_node`, CEP 12 = Node 17 — nothing to install): one unauthenticated GET
  of the `/preview` page per opened document, `<title>` parsed (256 KB cap,
  8 s timeout, ≤ 3 redirects), `- Google …` suffix stripped; fallback title
  `Untitled document` ([ADR-0006](docs/adr/ADR-0006-google-docs-only-and-readonly.md))
- **Pins** on every start-page entry: pinned documents never expire and always
  sort to the top, regardless of the recents cap
- Type-colored Google Docs icons (document blue, sheets green, slides yellow,
  drawings red) in the doc bar and the start-page list
- `--enable-nodejs` in the manifest (separate context, `cep_node` only) and
  `disable-nodejs` on the viewer iframe — the remote Google page never gains
  Node access ([ADR-0001](docs/adr/ADR-0001-no-external-browser-engine.md) amended)

### Fixed
- Start-page list ordering/cap are normalized on read as well as on write, so
  the invariant holds no matter how the store was touched
- **Cyrillic (non-Latin) titles were garbled**: the preview page was
  accumulated as Latin-1 (`toString('binary')`), corrupting UTF-8. Response
  bytes are now Buffer-concatenated and decoded as UTF-8; titles already
  stored in the corrupted form are detected and re-fetched on the next
  document open

## [0.1.0] - 2026-12-01

First working version: a minimal web-viewer panel for Premiere Pro.

### Changed (same working session, before any distribution)
- Renamed the panel **CepWebBrowser → Docs Viewer**: the Premiere menu entry,
  the bundle display name and all docs use the two-word form, following the
  "Effects Finder" convention; unspaced forms stay for the machine names —
  bundle/extension IDs (`com.docsviewer[.panel]`), the install folder
  (`com.docsviewer`), the ZXP artifact (`DocsViewer-<version>.zxp`) and the
  localStorage prefix (`docsviewer.*`)
- Moved the extension source into `com.docsviewer/` — the folder is named
  after the extension ID, matching the CEP naming convention used by our
  EffectsFinder project; install/uninstall remove the pre-rename copies
- Build tooling switched to PowerShell following the same project:
  `scripts/install.ps1` (with `-Uninstall`), `scripts/uninstall.ps1` and
  `scripts/build-zxp.ps1` (ZXPSignCmd auto-downloaded to %TEMP%, self-signed
  cert cached in %TEMP%, signing verified); the debug port moved to 8098 to
  avoid clashing with EffectsFinder's 8088

### Added
- CEP panel (`com.docsviewer.panel`) targeting Premiere Pro 14.4–25.x
  (CEP 10–12), manifest v5.0 / runtime CSXS 6.0, no Node.js integration
  ([ADR-0001](docs/adr/ADR-0001-no-external-browser-engine.md))
- Address bar with URL normalization (bare input → `https://`, http/https only)
- Automatic Google Docs transformation: `/edit`, `/view`, `/copy` links are
  rewritten to the embeddable read-only `/preview` form, preserving the query
  string (`resourcekey`, `usp`, …) ([ADR-0002](docs/adr/ADR-0002-iframe-embed-model-and-url-transforms.md))
- Page zoom 25 %–300 % via CSS transform of the iframe, with toolbar buttons
  and `Ctrl` `=` / `−` / `0` shortcuts; panel-sized box when zoomed in (no
  reflow — paginated documents really get bigger), counter-widened box when
  zoomed out (document reflows wider, like desktop zoom)
  ([ADR-0003](docs/adr/ADR-0003-css-transform-zoom.md))
- Recent-links dropdown (last 10 URLs, deduplicated, stored locally)
- Back / forward via the joint session history (covers links clicked inside
  the document), reload, a **Home** button for the start page (the previous
  document stays reachable via Back), and an "Open in default browser" escape
  hatch for sites that refuse embedding
- Open host policy: any http(s) link loads; per-site URL transforms are added
  on demand only ([ADR-0005](docs/adr/ADR-0005-open-host-policy.md))
- Panel theming that matches the Premiere appearance via `appSkinInfo`,
  including live re-theming on appearance change
- State persistence (last URL, zoom, recents) across panel reopenings
- `scripts/install.ps1` / `scripts/uninstall.ps1` (debug install with
  `PlayerDebugMode` for CSXS 9–14) and `scripts/build-zxp.ps1` (signed ZXP
  packaging with ZXPSignCmd) ([ADR-0004](docs/adr/ADR-0004-distribution-debug-and-zxp.md))
- Documentation set: README, SPEC, ARCHITECTURE, INSTALL, TESTING and four ADRs
- Remote-debug `.debug` mapping (PPRO → port 8098) for DevTools inspection

### Fixed during v0.1.0 browser verification
- Empty-state detection: a cross-origin `iframe.contentDocument` is `null`
  (not an exception), so successfully loaded documents were misdetected as
  "nothing loaded" and the placeholder reappeared over them
- Zoom model replaced after testing: the original `100%/zoom` counter-sizing
  made paginated docs (Google Docs `/preview` fits the page to the iframe
  width) re-render narrower and cancel the scale out — see ADR-0003
  "Discovery"

### Known limitations
- Sites refusing embedding (their own `X-Frame-Options`/CSP) cannot be shown;
  the panel cannot detect this programmatically and offers **Open in browser**
- No site login inside the panel; public/link-shared documents only
- Keyboard zoom works while the panel UI has focus; inside the document the
  toolbar buttons remain the reliable path
