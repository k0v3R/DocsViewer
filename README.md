# Docs Viewer

A minimal **CEP panel for Adobe Premiere Pro** that is a focused, **read-only
Google Docs reader**: paste a public Google Docs link and read the document
right inside the editing UI — no window switching, no setup.

```
Start page                            Document open
┌────────────────────────────────┐   ┌────────────────────────────────┐
│ [ Paste a Google Docs link  Go ] │   │ [ 📄 Shot list v2 ………… × ] │  title + close
├────────────────────────────────┤   ├────────────────────────────────┤
│  📄 Shot list v2        ★      │   │                                │
│  📗 Budget 2026         ★      │   │   the document                 │  read-only
│                                │   │   (reading view by default)    │  rendering
│  Paste a link above…           │   │                                │
└────────────────────────────────┘   ├────────────────────────────────┤
  no bottom bar                       │ ⧉ ↻   A− 12 px A+   Aa 📖 │  bottom bar
                                     └────────────────────────────────┘  (doc only)
```

## Why

Editing with a script, brief or shot-list open in a browser tab means constant
alt-tabbing. This panel puts the document *inside* Premiere, docked next to the
timeline or the project panel. The prime rule: **documents are read-only
here** — every link is loaded in Google's read-only `/preview` form, so
nothing can be edited from the panel.

## Features

- **Google Docs only, read-only by construction** — any docs.google.com link
  (`/edit`, `/view`, …) is rewritten to the canonical `/preview` form; other
  hosts are rejected ([ADR-0006](docs/adr/ADR-0006-google-docs-only-and-readonly.md))
- **All four doc types** — documents, spreadsheets, presentations, drawings,
  each with its Google-colored icon
- **Real document titles** — resolved via Premiere's built-in Node runtime
  (nothing to install); the title replaces the address bar, **×** closes the
  document
- **Start page with recent documents** — names, last 10; hover a row for a
  **×** (remove from recents) and a **★** (pin — pinned documents never
  expire and always stay on top)
- **Page zoom** 25 %–300 % — buttons, keyboard (`Ctrl` `=` / `−` / `0`), persists between sessions
- **Reading view** (documents only, **the default way documents open**) — the
  document re-rendered with the panel's own stylesheet: theme presets
  (**Dark** default / Light / Sepia), font size 10–32 px (default 12),
  **Serif** default, line spacing 1–3 (default 1.5, step 0.25);
  bold/italic/strikethrough, lists, tables and images stay as in the
  original, and the document itself is never modified
  ([ADR-0008](docs/adr/ADR-0008-reader-mode.md))
- **Compact bottom bar** (document open only) — open in browser · reload on
  the left, zoom / font size exactly centered, reading view · Aa on the right
  (no back/forward: previews are single-page, recall is the start page's job)
- **Premiere look, uniform surfaces** — panel colors auto-match the host
  theme, and all surfaces share one background
  ([ADR-0007](docs/adr/ADR-0007-uniform-surface-palette.md))
- **"Open in browser"** fallback button
- Zero external dependencies: pure HTML/CSS/JS on CEP's built-in Chromium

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
2. Paste it on the start page, press **Enter** / **Go** — the address field
   becomes the document title; **×** (or the home button) closes it.
3. Zoom with `−` / `+` buttons or `Ctrl` `=` / `−` / `0`; click the percentage to reset to 100 %.
4. Documents open **in the reading view** — Dark theme, serif text at 12 px
   with wide margins; the **book button** switches between it and Google's raw
   preview, **Aa** offers the theme presets (Dark / Light / Sepia), the
   Serif/Sans switch and the line-spacing control (1–3, step 0.25); `A−` /
   `A+` change the text size.
5. Pin the documents you always need — they stay on the start page no matter
   how many others you open.

> Only Google Docs links are supported (all four doc types). Documents must be
> link-shared; login-required documents are out of scope by design — and the
> panel never opens an editable URL, only Google's read-only `/preview`.

## Known limitations

- Sites other than Google Docs are rejected by design
  ([ADR-0006](docs/adr/ADR-0006-google-docs-only-and-readonly.md))
- Documents render in Google's read-only preview — formatting is close to, but
  not identical to, the full editor
- Keyboard zoom shortcuts work while the panel UI has focus; after clicking
  inside the document use the toolbar buttons
- Reading view is documents-only and shows a snapshot (Reload re-fetches);
  documents whose owner disallows downloads fall back to the Google preview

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
│   ├── css/style.css      # host-matched theme, uniform surfaces
│   └── js/                # CSInterface.js (Adobe API) + main.js (all logic)
├── scripts/               # install / uninstall / ZXP build (PowerShell)
└── docs/                  # documentation set
```

## References

- [Adobe-CEP/CEP-Resources](https://github.com/Adobe-CEP/CEP-Resources) — official docs, CSInterface.js, ZXPSignCMD
- [CEP 12 HTML Extension Cookbook](https://github.com/Adobe-CEP/CEP-Resources/blob/master/CEP_12.x/Documentation/CEP%2012%20HTML%20Extension%20Cookbook.md)
- [Adobe-CEP/Samples](https://github.com/Adobe-CEP/Samples) — PProPanel, Redirect samples

## License

MIT — see [LICENSE](LICENSE).
