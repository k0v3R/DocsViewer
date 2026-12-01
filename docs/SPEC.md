# Functional Specification — Docs Viewer

Version: 0.1.1 · Status: implemented · Panel ID: `com.docsviewer.panel`

## 1. Purpose

A minimal CEP panel for Adobe Premiere Pro (Windows, PPRO 14.4+) that renders
**Google Docs** (documents, spreadsheets, presentations, drawings) inside the
application UI. The goal is *reading reference material while editing*. The
panel is deliberately narrow: Google Docs only, read-only, no site sign-in.

## 2. Requirements

### 2.1 Must have
| # | Requirement |
|---|---|
| R1 | Open a Google Docs link pasted into the address bar and render it in the panel; reject every other host with a clear notice |
| R2 | **Prime rule: read-only.** Documents are loaded exclusively in their `/preview` (read-only) form — the panel cannot open an editable URL ([ADR-0006](adr/ADR-0006-google-docs-only-and-readonly.md)) |
| R3 | Show the document's real title in place of the address bar while a document is open, with a **×** that closes it |
| R4 | Start page listing recent documents by name (last 10, plus pins that never expire and always sort first) |
| R5 | Zoom the rendered page between 25 % and 300 % |

### 2.2 Also included (per product decision)
| # | Requirement |
|---|---|
| N1 | Bottom control bar: reload (left) · zoom (center) · open-in-browser (right) |
| N2 | Uniform surface palette: address input, toolbars and page share one host-matched background ([ADR-0007](adr/ADR-0007-uniform-surface-palette.md)) |
| N3 | Local debug install script + signed ZXP build script |

### 2.3 Out of scope
- Any host other than `docs.google.com` ([ADR-0006](adr/ADR-0006-google-docs-only-and-readonly.md) supersedes the earlier open-host policy)
- **Editing documents from the panel** — impossible by construction (only `/preview` URLs are ever loaded)
- Site login / account access inside the panel
- Tabs, bookmarks, downloads, history search
- Support for hosts other than Premiere Pro

## 3. Functional behavior

### 3.1 URL input
- Input is trimmed; a value without a scheme is prefixed with `https://`.
- Only links to `docs.google.com` containing `/document|spreadsheets|presentation|drawings/d/<id>`
  are accepted. Anything else (other hosts, other Google services, non-http(s)
  schemes) is rejected with the notice *Only Google Docs links
  (docs.google.com/…/d/…) can be opened here.*
- Enter key and **Go** button both submit. The input lives on the start page only.

### 3.2 Canonical (read-only) form
Any accepted link — `/edit`, `/view`, `/preview`, `/copy`, no suffix — is
rewritten to `https://docs.google.com/<type>/d/<id>/preview` before loading.
Only the `resourcekey` query parameter survives the rewrite (required by some
public docs); everything else (`usp`, tracking junk) is dropped. Because only
`/preview` URLs are ever constructed, the read-only prime rule holds by
construction.

### 3.3 Document bar and titles
- While a document is open, the address field is replaced by the **document
  bar**: a type-colored Google Docs icon + the document title + an **×** that
  closes the document (returns to the start page).
- The real title is resolved with one unauthenticated GET of the `/preview`
  page via Premiere's **embedded Node runtime** (`cep_node`, CEP 12 = Node 17;
  nothing to install): `<title>` is read from the first 256 KB (8 s timeout,
  up to 3 redirects), the ` - Google …` suffix stripped. Until resolved (or
  outside CEP) the fallback title `Untitled document` is shown
  ([ADR-0006](adr/ADR-0006-google-docs-only-and-readonly.md)).
- The viewer iframe carries the `disable-nodejs` attribute — the remote Google
  page never gains Node access.
- If a document refuses rendering, CEF shows its "refused to connect" notice
  inside the frame; the toolbar **Open in browser** button is the escape hatch.

### 3.4 Zoom
- Range **25 %–300 %**, step 25 %. Controls: `−` / `+` buttons, `100 %` button
  resets, keyboard `Ctrl` `=` / `Ctrl` `−` / `Ctrl` `0` while the panel UI has focus.
- Implemented as a CSS scale of the iframe element (see
  [ADR-0003](adr/ADR-0003-css-transform-zoom.md)) so it works for cross-origin
  content. Zoomed in, the document keeps its layout width and appears larger
  (the viewer pans the overflow); zoomed out, it reflows wider and shows more
  content — like desktop browser zoom in both directions.
- The value persists across panel reopen / application restarts (localStorage).

### 3.5 Start page, closing and resume
- **Start page** (shown when no document is open): the list of recent
  documents — type-colored icon + file name (never a URL). Clicking a row
  opens the document. Below the list: a short hint (Google Docs only ·
  read-only · paste a link above).
- The **bottom control bar** holds reload (left), the zoom group (center) and
  **Open in browser** (right); there is no back/forward — previews are
  single-page, and recall between documents is the start page's job.
- **× / close** shows the start page: the frame goes to `about:blank` and
  `lastDoc` is cleared, making the start page the resume point.
- On reopen the panel resumes the last opened document (by id, if still in the
  store) — unless it was closed with ×.

### 3.6 Recent documents and pins
- Every opened document is stored as an entry
  `{ id, type, title, url, pinned, openedAt }` (deduplicated by id) in
  localStorage under a `docsviewer.`-prefixed key. The list shows **names**,
  most recent first.
- Unpinned entries are capped at **10**; **pinned** entries never expire and
  always sort to the top of the list, separated from the rest by a divider
  line. The pin toggle (right of each name) flips the state immediately and
  persists it.
- The list is local to the machine and never leaves it.

### 3.7 Theming
- The panel follows the host appearance: on load (and live, on
  `ThemeColorChanged`) it reads `CSInterface.getHostEnvironment().appSkinInfo`
  and re-skins itself — **all surfaces share one background** (the host panel
  color; see [ADR-0007](adr/ADR-0007-uniform-surface-palette.md)), while
  text/dim tones derive from the skin's luminance so icons stay legible
  in dark and light Premiere themes. The document area itself is Google's own
  white page.
- Two chrome elements are **fixed dark**, independent of the theme: the
  address input (fill `#000000`, text `#d0d0d0`) and all separators
  (`--border: #0e0e0e`) — the designed 0.1.0 values.

## 4. Error & edge behavior

| Situation | Behavior |
|---|---|
| Non-Google link pasted | Inline notice *Only Google Docs links…*, nothing loads |
| Google Docs link of an unknown shape (folders, forms, short links) | Same rejection notice |
| Site refuses framing | CEF's refusal notice inside the viewer; **Open in browser** fallback |
| Document requires login | Google shows its sign-in redirect, which refuses to render (expected; out of scope) |
| Title fetch fails / times out | The entry keeps showing `Untitled document`; a fresh open retries |
| Empty address bar on Go | No-op |
| localStorage unavailable | Panel works; recents/zoom persistence silently disabled |
| Panel too narrow | Toolbar icons stay; address input shrinks; toolbar wraps to two rows |

## 5. Target environment

| Item | Value |
|---|---|
| Host | Premiere Pro (PPRO) `[14.4, 99.9]` (CEP 10–12) |
| Manifest | CSXS version 5.0, `RequiredRuntime` CSXS 6.0 |
| Engine | CEP's CEF: Chromium 76 (CEP 10) … Chromium 99 (CEP 12) + embedded Node 12–17 (`--enable-nodejs`) |
| JS baseline | ES2017 — no optional chaining / nullish coalescing (Chromium < 80) |
| OS | Windows 10/11 (PowerShell install/build scripts) |

## 6. Privacy

The panel itself performs exactly one network operation per opened document:
an unauthenticated GET of that document's `/preview` page (via the embedded
Node runtime) to read its title. No cookies are attached and no credentials
are involved — link-shared public documents only. Rendering the document is a
normal browser request to Google (subject to Google's own tracking, as in any
browser). State (documents, pins, zoom) stays in the extension's local CEP
profile and never leaves the machine.
