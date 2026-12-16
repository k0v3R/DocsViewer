# Architecture — Docs Viewer

How the panel is put together and why. Decision *rationale* lives in the
[ADRs](adr/); this document describes the resulting structure.

## 1. Runtime model

A CEP panel is an HTML page rendered by the host application's embedded
browser, the **Chromium Embedded Framework (CEF)**. Premiere Pro ships:

| PPRO | CEP | Chromium | Node.js |
|---|---|---|---|
| 14.4 (2020) | 10 | 74 | 12.3 |
| 15.4 (2021) | 11 / 11.1 | 88 | 15.9 |
| 25 (2024+) | 12 | 99 | 17.7 |

(Values from Adobe's CEP 12 HTML Extension Cookbook; Premiere versions
between 15.4 and 25.0 are not listed there and ship a mix of CEP 11/12.)

The extension is plain HTML/CSS/JS loaded from disk — no bundler, no npm, no
third-party binaries. Since 0.1.1 the panel **uses Premiere's embedded Node
runtime** (`--enable-nodejs`) for unauthenticated GETs of Google pages:
document titles ([ADR-0006](adr/ADR-0006-google-docs-only-and-readonly.md))
and, with the reading view, the document's HTML export
([ADR-0008](adr/ADR-0008-reader-mode.md)). It is exposed in
a *separate context*: the panel sees it only as `window.cep_node` (never a bare
global `require`), and the viewer iframe carries the `disable-nodejs`
attribute, so the remote Google page has no Node access at all.

```
Premiere Pro
└── CEP runtime (CEF / Chromium + embedded Node)
    └── panel window  =  index.html
        ├── js/main.js        panel logic (vanilla ES2017)
        ├── js/CSInterface.js Adobe's official API wrapper (theming)
        ├── cep_node          embedded Node (title & export fetch)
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
mode enabled (`PlayerDebugMode`, see [INSTALL.md §6](INSTALL.md#6-debug-mode)); with
it, opening `http://localhost:8098` in Chrome inspects the live panel — the
primary way to diagnose embed/CSP/console issues (see
[TESTING.md](TESTING.md)).

### 2.3 `index.html` + `css/style.css`
One screen, no framework. The page pins a CSP meta (`default-src 'none'`:
scripts `'self'`, styles `'self' 'unsafe-inline'` — the srcdoc reader
inherits the policy and is built from inline `<style>` blocks —, frames
`about:` + `docs.google.com` only, no connections; see
[SECURITY.md](../SECURITY.md)). Toolbar row 1 has two modes; the start page replaces
the viewer:

```
#app (column flex)
├── #address-row (row 1, home mode)   address input · Go
├── #doc-bar     (row 1, doc mode)    type icon · document title · × (close)
├── #viewport (scroll container)
│   ├── #home    (start page)         #doc-list rows (icon · name · pin) · hint (empty state only)
│   └── #zoomer  ← transform: scale(--zoom), box = 100% * --zoom-fit
│       └── <iframe disable-nodejs>   Google preview — or (reader) about:srcdoc
│   └── #notice                       notice strip, absolute at the viewport's bottom edge
│                                     (overlay — never reflows the toolbars or the list)
├── #controls-row (bottom bar, both modes)
│     open-in-browser · reload · book (doc mode) — zoom−/label/zoom+ (preview, centered) —
│     Aa (reader) · release tag (start page)
├── #appearance-pop (reader only)     theme swatches · Sans/Serif/Mono · font size · line spacing
│                                     (equal-column grid rows filling the width)
└── #release-pop (start page only)    k0v3R · Releases links
```

The zoom group is absolutely positioned at the panel's midline
(`left:50%; translateX(-50%)`) — strictly centered in the panel, independent
of the button clusters at the edges. It shows in the Google preview only;
the reading view swaps zoom for the **font size** row in the Aa popover.

Theming: CSS custom properties (`--bg`, `--fg`, `--accent`, …) re-skinned by
`js/main.js` from `CSInterface.getHostEnvironment().appSkinInfo` — **uniform
surfaces**: input, toolbars and page share one host-matched background
([ADR-0007](adr/ADR-0007-uniform-surface-palette.md)); text/dim tones derive
from the skin's luminance, while the input inset and the separators stay
fixed dark (ADR-0007).

### 2.4 `js/main.js`
Single vanilla ES2017 module, no dependencies. Areas:

| Area | Notes |
|---|---|
| URL pipeline | `parseGoogleDoc()` — docs.google.com only, extracts `<type>/<id>`, builds the canonical read-only `/preview` URL (only `resourcekey` survives); rejects everything else |
| Docs store | `getDocs/persistDocs/normalizeDocs` — entries `{id, type, title, url, pinned, openedAt}`; pinned first, most-recent rest, unpinned capped at 10 |
| Session state | `currentEntry` — the document on screen; reload and open-in-browser reference it |
| Title fetch | `fetchDocTitle()` — `cep_node.require('https')` GET of the preview page, `<title>` extraction (256 KB cap, 8 s timeout, ≤ 3 redirects — docs.google.com only; a sign-in redirect or a 401/403 means the document is not public → the `#doc-error` interstitial), entity decoding, `- Google …` suffix strip |
| Zoom | `setZoom(z)` writes the `--zoom`/`--zoom-fit` CSS vars; range 25–300 %, persisted |
| Reading view | `enterReader()/clearReaderState()/setReader()` — export GET, sanitize, `srcdoc` sandbox, appearance vars, one global font size (§5) |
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
   detect load failure, or observe its history. Consequences: the panel tracks
   the open document itself (`currentEntry`), resolves titles via an out-of-band
   Node GET (ADR-0006), and offers an always-visible **Open in browser**
   escape hatch.
3. **View-only by construction.** Only canonical `/preview` URLs are ever
   assigned to the frame — there is no code path that could open an editable
   document (ADR-0006 prime rule).
4. **Exception — the reading view (§5).** Instead of framing Google, the
   reading view renders the document's export as a **same-origin `srcdoc`**
   with scripts disabled, which is what makes restyling possible at all
   (ADR-0008).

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

## 5. Reading view pipeline

Google's `/preview` is cross-origin, so a real CSS override is impossible;
reading view instead re-renders the document's **HTML export**
([ADR-0008](adr/ADR-0008-reader-mode.md)):

```
enterReader()
  └─ httpsGetText('…/export?format=html')      cep_node, ≤3 docs.google.com redirects, 4 MB, 15 s
       └─ sanitizeExport()                     keep <body> + <style>, strip scripts/handlers
                 └─ buildReaderDocument()           export CSS + READER_CSS, theme vars inline
                 └─ view.srcdoc                sandbox="allow-same-origin", disable-nodejs
                      └─ onReaderFrameLoad()   --rd-bg/--rd-fg, rd-serif/rd-mono, font size, links, keys
```

- **Sandbox**: `allow-same-origin` without `allow-scripts` — the parent can
  style the reader document, but the exported content's scripts never run;
  sanitizing `<script>`, `<noscript>`, `<iframe>`, `<link>`, `<meta>`,
  `on*` attributes and
  `javascript:` URLs is defense in depth. Links are intercepted and open in
  the default browser.
- **Formatting**: the export's class CSS is kept (bold/italic/strikethrough
  are class rules); `READER_CSS` overrides only `color`, `font-family`, the
  page background (`!important`) and the content inset — the export's own
  page margins and its fixed page width (`max-width` on the body class,
  ~451 pt) are overridden, and the body gets **7 % side / 5 % top-bottom
  padding**, driven by CSS vars on the reader's `<html>`. Typography is
  normalized too: **`line-height: var(--rd-line, 1.5) !important`** on every
  element (adjustable 1–3 in 0.25 steps in the Aa popover) and a **1.5 em
  gap between top-level blocks** (the export's own paragraph padding is
  zeroed; horizontal list indents stay). Colors: `--rd-fg` is
  forced onto every element only when the reader's `<html>` carries
  **`rd-recolor`** (Dark/Sepia); the **Light** theme leaves the document's
  own text colors alone. **Comments are stripped**
  by the sanitizer (`#cmnt` superscript markers + the comment blocks at the
  end of the export). The reader's scrollbar is themed like Premiere's
  (`::-webkit-scrollbar`, 10 px, flat **square** thumb, no buttons).
- **Font size**: one global value — `READER_CSS` sets
  `font-size: var(--rd-size) !important` on every element and
  `applyReaderFontSize()` writes `--rd-size` from `appearance.fontSize`
  (10–32 px, default 12; `A−` / label / `A+` in the Aa popover). The chosen
  size therefore applies to the whole text; export fragments with their own
  sizes are normalized.
- **Font family**: `appearance.font` (`sans` / `serif` / `mono`,
  whitelist-validated; the pre-Mono boolean `serif` migrates) maps to the
  `rd-serif` / `rd-mono` classes on the reader's `<html>` — `READER_CSS`
  overrides the family only for those; `sans` is the implicit default.
- **Line spacing**: the same pattern — `--rd-line` (default 1.5, step 0.25,
  range 1–3) is written by `applyReaderTheme()`/`setLineHeight()` from the
  Aa popover; `--rd-line` drives `line-height` on every element.
- **Defaults**: documents open **in the reading view** (Dark preset, Serif,
  12 px); an explicit off-toggle is what persists a document in the preview.
- **State**: `readerActive`, `readerRequestSeq` (stale-fetch guard),
  `readerPrevZoom` (preview zoom restored on exit); appearance persisted as
  `docsviewer.appearance`.
- **Fallback**: without `cep_node` a demo document renders (dev browser); a
  failed export inside CEP falls back to the preview with a notice.

## 6. Data & persistence

All state is in the extension's CEP localStorage profile (per-user, on disk):

| Key | Content |
|---|---|
| `docsviewer.docs` | JSON array of document entries `{id, type, title, url, pinned, openedAt}`; pinned first, most-recent rest, unpinned capped at 10 |
| `docsviewer.lastDoc` | id of the document to resume on panel open (cleared by ×/Home) |
| `docsviewer.zoom` | last zoom factor |
| `docsviewer.appearance` | reading view settings `{ reader, theme, fontSize, lineHeight, font }`, defaults `{ true, dark, 12, 1.5, serif }` |

(The pre-0.1.1 `recents`/`lastUrl` keys are removed on startup.)

Network activity: rendering a document in the preview is its normal browser
request to Google; the panel itself performs one or two extra requests per
opened document — the unauthenticated title fetch (§2.4) and, only with the
reading view enabled, one HTML-export fetch (§5). No cookies, no credentials.

## 7. Distribution model

Two paths ([ADR-0004](adr/ADR-0004-distribution-debug-and-zxp.md)), following
a conventional CEP project layout:

1. **Debug install** — `scripts/install.ps1` copies `com.docsviewer/` to
   `%APPDATA%\Adobe\CEP\extensions\com.docsviewer` (folder name = extension
   ID) and sets `PlayerDebugMode=1` (HKCU, CSXS 9–14), the standard way to run
   personal unsigned panels.
2. **ZXP** — `scripts/build-zxp.ps1` signs a `%TEMP%` staging copy of
   `com.docsviewer/` (the `.debug` file stays out of the package, and the
   signer's leftovers land in the staging copy, not the repository) into a
   `dist\DocsViewer-<version>.zxp` with Adobe's ZXPSignCmd (auto-downloaded
   from a pinned commit, self-signed cert cached in `%TEMP%`) for machines
   where debug mode is not an option.

Both installs contain identical extension code; the ZXP route additionally
requires a certificate (self-signed is fine for personal use).

## 8. Compatibility notes

- JS is written for **Chromium 74** (CEP 10, the oldest supported host): ES2017
  syntax, no optional chaining (`?.`), no nullish coalescing (`??`), no
  `Array.flat*` reliance.
- The manifest is deliberately conservative (version 5.0 / runtime 6.0) so the
  same build loads across PPRO 14.4 → 25.x.
- CEP 9/10 ignore the newer CEFCommandLine parameters harmlessly; CEP 11.1+
  requires them for best iframe behavior.
- `disable-nodejs` on the viewer iframe is honored since CEP 10 (cookbook).
