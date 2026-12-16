<div align="center">

# Docs Viewer

**A focused, read-only script & document reader for Adobe Premiere Pro.**

Paste a public Google Docs link and read scripts, briefs or notes right inside
the editing UI — no window switching, no sign-in, no clutter.

[![Version](https://img.shields.io/badge/version-0.3.3-2d8ceb?style=flat-square)](https://github.com/k0v3R/DocsViewer/releases)
[![CI](https://github.com/k0v3R/DocsViewer/actions/workflows/ci.yml/badge.svg)](https://github.com/k0v3R/DocsViewer/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/license-MIT-2d8ceb?style=flat-square)](LICENSE)
[![Platform](https://img.shields.io/badge/platform-Windows-0078D4?style=flat-square)](docs/INSTALL.md)
[![Premiere Pro](https://img.shields.io/badge/Premiere%20Pro-14.4%2B-2d8ceb?style=flat-square)](docs/INSTALL.md)
[![CEP](https://img.shields.io/badge/CEP-10--12-8f8f8f?style=flat-square)](docs/ARCHITECTURE.md)
[![No dependencies](https://img.shields.io/badge/dependencies-none-3fb950?style=flat-square)](com.docsviewer/js/main.js)

[Quick start](#quick-start) ·
[Screenshots](#screenshots) ·
[Usage](#usage) ·
[How it works](#how-it-works) ·
[Privacy](#privacy--security) ·
[Documentation](#documentation) ·
[Contributing](#contributing)

</div>

## Why

Editing with a script, voiceover text, brief or shot list open in a browser tab
means constant alt-tabbing. Docs Viewer puts the document *inside* Premiere Pro,
docked next to the timeline or the project panel, with a clean reading view
tuned for long editing sessions.

Currently the panel supports **Google Docs** (documents, spreadsheets,
presentations and drawings), with support for other document sources possible in
future releases.

The prime rule: **documents are read-only here.** Every link is loaded in
Google's read-only `/preview` form (or re-rendered from its HTML export in the
reading view), so nothing can be accidentally edited from the panel — by
construction, not by policy.

## Features

| | Feature | What you get |
|---|---|---|
| 🔒 | **Read-only by construction** | Only `docs.google.com` links of the four doc types; every URL is rewritten to its canonical `/preview` form. Other hosts are rejected with a clear notice. |
| 📄 | **All four doc types** | Documents, spreadsheets, presentations, drawings — each with its Google-colored icon. |
| 🕐 | **Start page with recents & pins** | Real document titles, last 10 unpinned; pinned documents never expire and always stay on top. Hover a row for **×** (remove) and **★** (pin). |
| 📖 | **Reading view** (documents, on by default) | The document re-rendered with the panel's own stylesheet: **Dark** (default) / Light / Sepia, Sans/Serif/Mono, font size 10–32 px, line spacing 1–3 — all in the **Aa** popover. Bold, italic, lists, tables and images stay as in the original. |
| 🔍 | **Page zoom 25–300 %** | Buttons or `Ctrl` `=` / `−` / `0`; persists between sessions. In reading view the same keys change the font size. |
| 🎨 | **Premiere look** | Panel colors auto-match the host theme; all surfaces share one background. |
| 🌐 | **Open in browser** | Escape hatch on the bottom bar. |
| 📦 | **Zero dependencies** | Pure HTML/CSS/JS on CEP's built-in Chromium. No npm, no bundler, no native binaries. |

## Quick start

Requirements: **Windows 10/11**, **Premiere Pro 2020 (14.4) or newer**.

**Option A — install from source (recommended):**

```powershell
git clone https://github.com/k0v3R/DocsViewer.git
cd DocsViewer
powershell -ExecutionPolicy Bypass -File scripts\install.ps1
```

The script copies the panel to `%APPDATA%\Adobe\CEP\extensions\com.docsviewer`
and enables `PlayerDebugMode` for CEP 9–14 (required to run unsigned
extensions). Then **restart Premiere Pro** and open
**Window → Extensions → Docs Viewer**.

**Option B — install a `.zxp` package:** download the latest `.zxp` from
[GitHub Releases](https://github.com/k0v3R/DocsViewer/releases) and install it
with a ZXP installer (e.g. `ExManCmd` or Anastasiy's Extension Manager).

To remove: `scripts\uninstall.ps1`. For ZXP packaging details see
[docs/INSTALL.md](docs/INSTALL.md).

## Screenshots

*Panel UI in Chromium. Document titles and the live Google export need
Premiere's embedded Node; the reading-view shots use a sample document.*

| Start page | Reading view |
|---|---|
| <img src="docs/screenshots/start-page.png" width="400" alt="Start page with recent documents and pins"> | <img src="docs/screenshots/reader-dark.png" width="400" alt="Reading view, dark theme"> |

| Appearance popover | Non-Google link rejected |
|---|---|
| <img src="docs/screenshots/appearance-popover.png" width="400" alt="Appearance popover: theme, font, font size, line spacing"> | <img src="docs/screenshots/rejected-link.png" width="400" alt="Only Google Docs links can be opened"> |

**Reading themes.** Dark and Sepia recolor the text; Light keeps the
document's original colors.

![Dark, Light and Sepia reading themes](docs/screenshots/themes.png)

## Usage

1. Copy a link to a document shared as *"anyone with the link can view"*.
2. Paste it on the start page, press **Enter** / **Go** — the address field
   becomes the document title; **×** closes the document and returns to the
   start page.
3. Documents open **in the reading view** — Dark theme, serif text. The
   **book button** switches between it and Google's raw preview; **Aa** opens
   theme presets (Dark / Light / Sepia), the Sans/Serif/Mono switch, the
   font-size stepper (`A−` / `A+`, click the value to reset) and the
   line-spacing control.
4. Zoom the Google preview with `−` / `+` or `Ctrl` `=` / `−` / `0`; click the
   percentage to reset to 100 %.
5. Pin the documents you always need — they stay on the start page no matter
   how many others you open.
6. The **release button** on the start page's bottom bar shows the running
   version; clicking it opens a popover with links to the author's GitHub
   profile and the releases page.

> Currently only Google Docs links are supported (all four doc types; other
> document providers may be added in the future). Documents must be
> link-shared; login-required documents are out of scope by design — and the
> panel never opens an editable URL, only Google's read-only `/preview` or a
> sanitized HTML export.

## How it works

A CEP panel is an HTML page in Premiere's embedded Chromium. Docs Viewer
keeps its own UI (start page, document bar, controls) and renders the
document in an `<iframe>`:

- **Google preview** — cross-origin, so it cannot be restyled; zoom is a CSS
  transform of the frame itself.
- **Reading view** — the document's HTML export is fetched once through
  Premiere's embedded Node runtime, sanitized (scripts stripped,
  `sandbox="allow-same-origin"` without `allow-scripts`, `disable-nodejs` on
  the frame) and re-rendered with the panel's stylesheet. The original
  document is never modified.

Document titles are resolved with one unauthenticated GET of the `/preview`
page via the same embedded Node runtime. The remote Google page never gains
Node access.

The full design, including the ADRs that record *why*, lives in
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Privacy & security

**No analytics, no telemetry, no accounts.** State (recents, pins, zoom,
appearance) stays in the extension's local CEP profile and never leaves the
machine. See [docs/PRIVACY.md](docs/PRIVACY.md) for the exact network calls.

Per opened document the panel itself performs at most two unauthenticated
GETs (no cookies, no credentials):

1. the `/preview` page, to read the document title;
2. the HTML export (`…/export?format=html`) — only when the reading view is
   used.

Rendering the Google preview is a normal browser request to Google, as in any
browser. The reading view runs remote content with scripts disabled, in a
sandboxed same-origin frame, with `disable-nodejs`; scripts, event handlers
and `javascript:` URLs are stripped as defense in depth.

## Known limitations

- Currently only Google Docs is supported; other hosts are rejected until
  explicitly added
  ([ADR-0006](docs/adr/ADR-0006-google-docs-only-and-readonly.md)).
- Documents render in Google's read-only preview or in the reading-view
  snapshot — formatting is close to, but not identical to, the full editor.
- Keyboard zoom shortcuts work while the panel UI has focus; after clicking
  inside the Google preview use the toolbar buttons. In the reading view the
  keys are forwarded from the frame and keep working.
- Reading view is documents-only and shows a snapshot (Reload re-fetches);
  documents whose owner disallows downloads fall back to the Google preview.
- Windows only (the install/build scripts are PowerShell). The panel itself
  is plain HTML/JS and would load on macOS with a manual copy + debug mode.

## Documentation

| Document | Purpose |
|---|---|
| [docs/SPEC.md](docs/SPEC.md) | Functional specification & known limitations |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | How the panel works inside CEP/CEF |
| [docs/INSTALL.md](docs/INSTALL.md) | Install, debug mode, ZXP packaging & signing |
| [docs/TESTING.md](docs/TESTING.md) | Manual verification checklist |
| [docs/PRIVACY.md](docs/PRIVACY.md) | Network activity, local state, what is *not* collected |
| [docs/adr/](docs/adr/) | Architecture Decision Records (0001–0008) |
| [CHANGELOG.md](CHANGELOG.md) | Release history |
| [CONTRIBUTING.md](CONTRIBUTING.md) | Development setup, conventions, ADR process |
| [SECURITY.md](SECURITY.md) | Reporting a vulnerability; supported scope |
| [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) | Community standards |
| [docs/RELEASING.md](docs/RELEASING.md) | Release checklist (for the maintainer) |

## Project structure

```
├── com.docsviewer/        # the extension itself — folder name = extension ID
│   ├── CSXS/manifest.xml  # CEP extension manifest (panel registration)
│   ├── .debug             # remote-debugging ports (Chrome DevTools)
│   ├── index.html         # panel UI
│   ├── css/style.css      # host-matched theme, uniform surfaces
│   └── js/                # CSInterface.js (Adobe API) + main.js (all logic)
├── scripts/               # install / uninstall / ZXP build (PowerShell)
├── docs/                  # documentation set, ADRs, RELEASING.md + screenshots
├── .github/               # issue/PR templates, CI, social preview
└── LICENSE · NOTICE · CHANGELOG · CONTRIBUTING · SECURITY · CODE_OF_CONDUCT
```

## Contributing

Pull requests are welcome. Please read
[CONTRIBUTING.md](CONTRIBUTING.md) first — it covers the ES2017/Chromium-74
baseline, the no-bundler rule, the ADR process for architectural changes and
the manual test checklist. For security issues, see
[SECURITY.md](SECURITY.md) — please do not open a public issue.

## Legal

Docs Viewer is an independent open-source panel. It is **not affiliated with,
endorsed by, or sponsored by Adobe Inc. or Google LLC.**

Adobe, Premiere Pro, Google, Google Docs, Google Sheets, Google Slides and
Google Drawings are trademarks of their respective owners. Google Docs
type icons in this panel are original approximations, not Google brand
artwork.

Third-party components remain under their own terms — see [NOTICE](NOTICE).
`js/CSInterface.js` is Adobe's file, included unmodified from
[Adobe-CEP/CEP-Resources](https://github.com/Adobe-CEP/CEP-Resources).

## License

Copyright (c) 2026 [k0v3R](https://github.com/k0v3R).
Original code is released under the [MIT License](LICENSE).

## Acknowledgements

- [Adobe-CEP/CEP-Resources](https://github.com/Adobe-CEP/CEP-Resources) —
  official docs, CSInterface.js, ZXPSignCmd
- [CEP 12 HTML Extension Cookbook](https://github.com/Adobe-CEP/CEP-Resources/blob/master/CEP_12.x/Documentation/CEP%2012%20HTML%20Extension%20Cookbook.md)
- [Adobe-CEP/Samples](https://github.com/Adobe-CEP/Samples) — PProPanel, Redirect samples
- [Feather](https://feathericons.com/) — start-page row icons (MIT)
