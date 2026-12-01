# Docs Viewer

A minimal **CEP panel for Adobe Premiere Pro** that acts as a lightweight web viewer:
paste a public **Google Docs** or **Yandex Docs** link and read it right inside the
editing UI — no window switching, no Node.js, no build step.

```
┌────────────────────────────────────────┐
│ ◀ ▶ ↻  [ https://docs.google.com/… ▾] ─│  toolbar: nav · address · recents
│                         🔍− 100% 🔍+  ⇱ │           zoom · open in browser
├────────────────────────────────────────┤
│                                        │
│           embedded document            │
│                                        │
└────────────────────────────────────────┘
```

## Why

Editing with a script, brief or shot-list open in a browser tab means constant
alt-tabbing. This panel puts the document *inside* Premiere, docked next to the
timeline or the project panel, with just enough features: **open, view, zoom**.

## Features

- **Open & view** public links (Google Docs, Yandex Docs, any site that allows embedding)
- **Automatic Google Docs conversion**: `/edit` links are transparently converted to the
  embeddable `/preview` form (read-only mode, keeps `resourcekey` query intact)
- **Page zoom** 25 %–300 % — buttons, keyboard (`Ctrl` `=` / `−` / `0`), persists between sessions
- **Recent links** dropdown (last 10 URLs, stored locally)
- **Back / forward** navigation covering both typed URLs and links clicked inside the document
- **Premiere look**: panel colors auto-match the host theme (dark by default)
- **"Open in browser"** fallback button for sites that refuse to be embedded
- Zero runtime dependencies: pure HTML/CSS/JS on CEP's built-in Chromium (CEF)

## Quick start (local, unsigned)

Requirements: Windows, Premiere Pro 2020 (14.4) or newer.

```powershell
powershell -ExecutionPolicy Bypass -File scripts\install.ps1
```

The script copies the panel to `%APPDATA%\Adobe\CEP\extensions\com.docsviewer`
and enables `PlayerDebugMode` for CEP 9–14 (required to run unsigned
extensions). Then restart Premiere Pro and open
**Window → Extensions → Docs Viewer**.

To remove: `scripts\uninstall.ps1`. For ZXP packaging see
[docs/INSTALL.md](docs/INSTALL.md).

## Usage

1. Copy a link to a document shared as *"anyone with the link can view"*.
2. Paste it into the address bar, press **Enter** / **Go**.
3. Zoom with `−` / `+` buttons or `Ctrl` `=` / `−` / `0`; click the percentage to reset to 100 %.

> Google Docs are converted to `/preview` automatically — the document must be
> link-shared for this to work. Login-required documents are out of scope by design.

## Documentation

| Document | Purpose |
|---|---|
| [docs/SPEC.md](docs/SPEC.md) | Functional specification & known limitations |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | How the panel works inside CEP/CEF |
| [docs/INSTALL.md](docs/INSTALL.md) | Install, debug mode, ZXP packaging & signing |
| [docs/TESTING.md](docs/TESTING.md) | Manual verification checklist |
| [docs/adr/](docs/adr/) | Architecture Decision Records |
| [CHANGELOG.md](CHANGELOG.md) | Release history |

## Project structure

```
├── com.docsviewer/        # the extension itself — folder name = extension ID
│   ├── CSXS/manifest.xml  # CEP extension manifest (panel registration)
│   ├── .debug             # remote-debugging ports (Chrome DevTools)
│   ├── index.html         # panel UI
│   ├── css/style.css      # dark theme, matches host via appSkinColor
│   └── js/                # CSInterface.js (Adobe API) + main.js (all logic)
├── scripts/               # install / uninstall / ZXP build (PowerShell)
└── docs/                  # documentation set
```

## Known limitations

- A site can refuse to be framed by its own `X-Frame-Options` / CSP headers —
  this is the site's policy, not a panel bug. The panel cannot detect it
  programmatically (cross-origin), so a blank viewer usually means "blocked":
  use the **Open in browser** button.
- No site login inside the panel (out of scope by design; Google's login page
  blocks embedding anyway).
- Keyboard zoom shortcuts work while the panel UI has focus; after clicking
  inside the document use the toolbar buttons.
- Yandex Docs embeddability is not guaranteed by their headers — verified
  empirically, see [docs/TESTING.md](docs/TESTING.md).

## References

- [Adobe-CEP/CEP-Resources](https://github.com/Adobe-CEP/CEP-Resources) — official docs, CSInterface.js, ZXPSignCMD
- [CEP 12 HTML Extension Cookbook](https://github.com/Adobe-CEP/CEP-Resources/blob/master/CEP_12.x/Documentation/CEP%2012%20HTML%20Extension%20Cookbook.md)
- [Adobe-CEP/Samples](https://github.com/Adobe-CEP/Samples) — PProPanel, Redirect samples

## License

MIT — see [LICENSE](LICENSE).
