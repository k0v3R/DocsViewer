# Changelog

All notable changes to this project are documented in this file.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/).

## [0.1.0] — 2026-12-01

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
  the document), reload, and an "Open in default browser" escape hatch for
  sites that refuse embedding
- Panel theming that matches the Premiere appearance via `appSkinColor`,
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
