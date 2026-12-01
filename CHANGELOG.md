# Changelog

All notable changes to this project are documented in this file.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/).

## [0.1.0] — 2026-12-01

First working version: a minimal web-viewer panel for Premiere Pro.

### Changed (same working session, before any distribution)
- Renamed the panel **CepWebBrowser → DocsViewer**: bundle/extension IDs
  (`com.k0v3r.docsviewer[.panel]`), the Premiere menu entry, install folder,
  ZXP artifact and the localStorage prefix (`docsviewer.*`)
- Moved the extension source into its own folder: `plugin/DocsViewer/`;
  tools and docs updated accordingly (install.bat also removes the
  pre-rename installed copy automatically)

### Added
- CEP panel (`com.k0v3r.docsviewer.panel`) targeting Premiere Pro 14.4–25.x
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
- `tools/install.bat` / `tools/uninstall.bat` (debug install with
  `PlayerDebugMode`) and `tools/build-zxp.bat` (signed ZXP packaging with
  ZXPSignCMD) ([ADR-0004](docs/adr/ADR-0004-distribution-debug-and-zxp.md))
- Documentation set: README, SPEC, ARCHITECTURE, INSTALL, TESTING and four ADRs
- Remote-debug `.debug` mapping (PPRO → port 8088) for DevTools inspection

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
