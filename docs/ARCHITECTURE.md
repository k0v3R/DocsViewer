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

Docs Viewer deliberately uses **none of the Node.js integration**: the
extension is plain HTML/CSS/JS loaded from disk. That makes it as lightweight
as a CEP panel can be and immune to Node/CEF version churn.

```
Premiere Pro
└── CEP runtime (CEF / Chromium)
    └── panel window  =  index.html
        ├── js/main.js        panel logic (vanilla ES2017)
        ├── js/CSInterface.js Adobe's official API wrapper
        └── <iframe>         the embedded document (cross-origin)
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
</CEFCommandLine>
```

Both parameters are **Adobe-documented workarounds** for cross-site iframes
(CEP 11.x cookbook & Issues): the first restores pre-CEP-11 SameSite cookie
behavior so embedded sites keep working cookies; the second avoids the UI
glitches site isolation causes for cross-origin iframes in panels. No
`--enable-nodejs` — Node stays off.

### 2.2 `.debug`
Maps the extension to a Chrome DevTools remote-debugging port
(`PPRO → 8098`). Remote debugging takes effect when the host runs with debug
mode enabled (`PlayerDebugMode`, see [INSTALL.md](INSTALL.md#debug-mode)); with
it, opening `http://localhost:8098` in Chrome inspects the live panel — the
primary way to diagnose embed/CSP/console issues (see
[TESTING.md](TESTING.md)).

### 2.3 `index.html` + `css/style.css`
One screen, no framework:

```
#app (column flex)
├── #toolbar (row 1)  back · forward · reload · address input · recents(▾) · Go
│                    (row 2)  zoom− · zoom label · zoom+ · open-in-browser
└── #viewport (scroll container)
    └── #zoomer   ← width/height = 100%/zoom, transform: scale(zoom)
        └── <iframe>
└── #notice       inline status line (scheme errors, hints)
```

Theming: CSS custom properties (`--bg`, `--fg`, `--accent`, …). Defaults are
Premiere-dark; `js/main.js` overrides them from
`CSInterface.getHostEnvironment().appSkinColor` (relative luminance check for
icon color).

### 2.4 `js/main.js`
Single vanilla ES2017 module (~350 lines), no dependencies. Areas:

| Area | Notes |
|---|---|
| URL pipeline | `normalizeUrl()` (scheme whitelist) → `transformUrl()` (Google `/preview` rewrite) → `load()` |
| Zoom | `setZoom(z)` writes the `--zoom` CSS var; range 25–300 %, persisted |
| Navigation | `window.history.back()/forward()` — joint session history covers in-iframe link clicks |
| Recents | localStorage (`docsviewer.*` keys), cap 10, dedupe |
| Fallback | `cep.util.openURLInDefaultBrowser(url)` |
| Theming | `applyHostTheme()` via CSInterface |

`CSInterface.js` is Adobe's wrapper over the CEP runtime's `window.cep` /
`window.__adobe_cep__` objects, used only for theming here.

## 3. The embedding model (core design)

The document renders in an `<iframe>` while our own page keeps the toolbar —
that is what makes zoom and the address bar possible at all. Consequences:

1. **Only the remote site's policy decides embeddability.** Since CEP 11.1 CEF
   enforces `X-Frame-Options`/CSP `frame-ancestors` strictly; the panel's own
   code cannot bypass a site that refuses framing.
2. **Cross-origin means opaque.** The panel cannot read the iframe's document,
   detect load failure, or count history entries. Hence: always-enabled back/
   forward buttons, an empty-state hint about refused embeds, and an always-
   visible "Open in browser" escape hatch.
3. **Google Docs** refuse `/edit` framing; public `/preview` URLs are the
   supported embed form, so `/edit|/view|/copy` links are rewritten
   automatically (ADR-0002).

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
| `docsviewer.lastUrl` | URL restored on next open |
| `docsviewer.zoom` | last zoom factor |
| `docsviewer.recents` | JSON array of ≤ 10 URLs |

No network calls are made by the panel itself; only iframe navigations hit the
network.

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
