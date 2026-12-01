# Architecture — Docs Viewer

How the panel is put together and why. Decision *rationale* lives in the
[ADRs](adr/); this document describes the resulting structure.

## 1. Runtime model

A CEP panel is an HTML page rendered by the host application's embedded
browser, the **Chromium Embedded Framework (CEF)**. Premiere Pro ships:

| PPRO | CEP | Chromium | Node.js |
|---|---|---|---|
| 14.4 (2020) | 10 | 76 | 12 |
| 15.4 (2021) | 11 / 11.1 | 88 | 14 |
| 22–25 | 12 | 99 | 17 |

The extension is plain HTML/CSS/JS loaded from disk — no bundler, no npm, no
third-party binaries. Since 0.1.1 the panel **uses Premiere's embedded Node
runtime** (`--enable-nodejs`) for exactly one job: fetching document titles
([ADR-0006](adr/ADR-0006-google-docs-only-and-readonly.md)). It is exposed in
a *separate context*: the panel sees it only as `window.cep_node` (never a bare
global `require`), and the viewer iframe carries the `disable-nodejs`
attribute, so the remote Google page has no Node access at all.

```
Premiere Pro
└── CEP runtime (CEF / Chromium + embedded Node)
    └── panel window  =  index.html
        ├── js/main.js        panel logic (vanilla ES2017)
        ├── js/CSInterface.js Adobe's official API wrapper (theming)
        ├── cep_node          embedded Node (title fetch only)
        └── <iframe disable-nodejs>   the embedded document (cross-origin)
```

## 2. Extension anatomy

### 2.1 `CSXS/manifest.xml`
Registers the panel: bundle `com.docsviewer`, one panel extension
`com.docsviewer.panel`, host `PPRO [14.4, 99.9]`, CSXS manifest
version 5.0 with `RequiredRuntime` 6.0 (understood by every CEP ≥ 6, so one
manifest covers all target hosts). Includes:

```xml
<CEFCommandLine>
  <Parameter>--disable-features=SameSiteByDefaultCookies,CookiesWithoutSameSiteMustBeSecure,NetworkService</Parameter>
  <Parameter>--disable-site-isolation-trials</Parameter>
  <Parameter>--enable-nodejs</Parameter>
</CEFCommandLine>
```

The first two are **Adobe-documented workarounds** for cross-site iframes
(CEP 11.x cookbook & Issues): SameSite cookie behavior restoration and
site-isolation UI-glitch avoidance. `--enable-nodejs` activates the embedded
Node runtime (separate context; deliberately **no** `--mixed-context` — a bare
global `require` must never appear, and the iframe's `disable-nodejs` keeps
the remote page away from Node entirely).

### 2.2 `.debug`
Maps the extension to a Chrome DevTools remote-debugging port
(`PPRO → 8098`). Remote debugging takes effect when the host runs with debug
mode enabled (`PlayerDebugMode`, see [INSTALL.md](INSTALL.md#debug-mode)); with
it, opening `http://localhost:8098` in Chrome inspects the live panel — the
primary way to diagnose embed/CSP/console issues (see
[TESTING.md](TESTING.md)).

### 2.3 `index.html` + `css/style.css`
One screen, no framework. Toolbar row 1 has two modes; the start page replaces
the viewer:

```
#app (column flex)
├── #address-row (row 1, home mode)   address input · Go
├── #doc-bar     (row 1, doc mode)    type icon · document title · × (close)
├── #notice                           inline status line (rejected links)
├── #viewport (scroll container)
│   ├── #home    (start page)         #doc-list rows (icon · name · pin) · hint
│   └── #zoomer  ← transform: scale(--zoom), box = 100% * --zoom-fit
│       └── <iframe disable-nodejs>
└── #controls-row (bottom bar)        reload · zoom−/label/zoom+ · open-in-browser
```

Theming: CSS custom properties (`--bg`, `--fg`, `--accent`, …) re-skinned by
`js/main.js` from `CSInterface.getHostEnvironment().appSkinInfo` — **uniform
surfaces**: input, toolbars and page share one host-matched background
([ADR-0007](adr/ADR-0007-uniform-surface-palette.md)); text/dim/border tones
derive from the skin's luminance.

### 2.4 `js/main.js`
Single vanilla ES2017 module, no dependencies. Areas:

| Area | Notes |
|---|---|
| URL pipeline | `parseGoogleDoc()` — docs.google.com only, extracts `<type>/<id>`, builds the canonical read-only `/preview` URL (only `resourcekey` survives); rejects everything else |
| Docs store | `getDocs/persistDocs/normalizeDocs` — entries `{id, type, title, url, pinned, openedAt}`; pinned first, most-recent rest, unpinned capped at 10 |
| Session stack | `historyStack`/`histPos` — kept internally so reload and open-in-browser always reference the document on screen |
| Title fetch | `fetchDocTitle()` — `cep_node.require('https')` GET of the preview page, `<title>` extraction (256 KB cap, 8 s timeout, ≤ 3 redirects), entity decoding, `- Google …` suffix strip |
| Zoom | `setZoom(z)` writes the `--zoom`/`--zoom-fit` CSS vars; range 25–300 %, persisted |
| Fallback | `cep.util.openURLInDefaultBrowser(url)` |
| Theming | `applyHostTheme()` via CSInterface — uniform surfaces, live on `ThemeColorChanged` |

`CSInterface.js` is Adobe's wrapper over the CEP runtime's `window.cep` /
`window.__adobe_cep__` objects, used for theming here.

## 3. The embedding model (core design)

The document renders in an `<iframe>` while our own page keeps the UI — that
is what makes the doc bar, zoom and the start page possible at all. Consequences:

1. **Only the remote site's policy decides embeddability.** Since CEP 11.1 CEF
   enforces `X-Frame-Options`/CSP `frame-ancestors` strictly; the panel's own
   code cannot bypass a site that refuses framing (Google's `/preview` allows
   it — that is the supported form, ADR-0002).
2. **Cross-origin means opaque.** The panel cannot read the iframe's document,
   detect load failure, or observe its history. Consequences: the panel keeps
   its own session stack (back/forward), resolves titles via an out-of-band
   Node GET (ADR-0006), and offers an always-visible **Open in browser**
   escape hatch.
3. **View-only by construction.** Only canonical `/preview` URLs are ever
   assigned to the frame — there is no code path that could open an editable
   document (ADR-0006 prime rule).

## 4. The zoom model

Cross-origin page content cannot be re-styled from outside, so zoom is a
**CSS transform of the iframe element itself** (ADR-0003), with `--zoom-fit`
(`1 / min(zoom, 1)`, set by JS alongside `--zoom`) controlling the box:

```css
#zoomer {
  width:  calc(100% * var(--zoom-fit));
  height: calc(100% * var(--zoom-fit));
  transform: scale(var(--zoom));
  transform-origin: 0 0;
}
```

Zoomed **in**, the box stays panel-sized: the document keeps its 100 % layout
width and simply appears larger — critical for paginated documents like Google
Docs `/preview`, which re-render to fit the iframe width (a shrinking box
would cancel the scale out; that failure mode is recorded in ADR-0003).
Zoomed **out**, the box is counter-widened so the document reflows wider and
shows more content, like desktop browser zoom. The `overflow: auto` viewport
pans the overflow.

## 5. Data & persistence

All state is in the extension's CEP localStorage profile (per-user, on disk):

| Key | Content |
|---|---|
| `docsviewer.docs` | JSON array of document entries `{id, type, title, url, pinned, openedAt}`; pinned first, most-recent rest, unpinned capped at 10 |
| `docsviewer.lastDoc` | id of the document to resume on panel open (cleared by ×/Home) |
| `docsviewer.zoom` | last zoom factor |

(The pre-0.1.1 `recents`/`lastUrl` keys are removed on startup.)

Network activity: rendering a document is its normal browser request to
Google; the panel itself performs exactly one extra request per opened
document — the unauthenticated title fetch (§2.4). No cookies, no credentials.

## 6. Distribution model

Two paths ([ADR-0004](adr/ADR-0004-distribution-debug-and-zxp.md)), following
the EffectsFinder project's layout:

1. **Debug install** — `scripts/install.ps1` copies `com.docsviewer/` to
   `%APPDATA%\Adobe\CEP\extensions\com.docsviewer` (folder name = extension
   ID) and sets `PlayerDebugMode=1` (HKCU, CSXS 9–14), the standard way to run
   personal unsigned panels.
2. **ZXP** — `scripts/build-zxp.ps1` signs `com.docsviewer/` into a
   `dist\DocsViewer-<version>.zxp` with Adobe's ZXPSignCmd (auto-downloaded,
   self-signed cert cached in `%TEMP%`) for machines where debug mode is not
   an option.

Both installs contain identical extension code; the ZXP route additionally
requires a certificate (self-signed is fine for personal use).

## 7. Compatibility notes

- JS is written for **Chromium 76** (CEP 10, the oldest supported host): ES2017
  syntax, no optional chaining (`?.`), no nullish coalescing (`??`), no
  `Array.flat*` reliance.
- The manifest is deliberately conservative (version 5.0 / runtime 6.0) so the
  same build loads across PPRO 14.4 → 25.x.
- CEF 9/10 ignore the newer CEFCommandLine parameters harmlessly; CEP 11.1+
  requires them for best iframe behavior.
- `disable-nodejs` on the viewer iframe is honored since CEP 10 (cookbook).
