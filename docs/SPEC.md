# Functional Specification — Docs Viewer

Version: 0.1.0 · Status: implemented · Panel ID: `com.docsviewer.panel`

## 1. Purpose

A minimal CEP panel for Adobe Premiere Pro (Windows, PPRO 14.4+) that renders
public web documents — primarily **Google Docs** and **Yandex Docs** — inside the
application UI. The goal is *reading reference material while editing*, not
general-purpose browsing and not site sign-in.

## 2. Requirements

### 2.1 Must have
| # | Requirement |
|---|---|
| R1 | Open a URL pasted into the address bar and render it in the panel |
| R2 | Zoom the rendered page between 25 % and 300 % |
| R3 | Run entirely on CEP's built-in engine — no bundled browser, no Node.js, no build step |
| R4 | Public links only; no credential entry flows |
| R5 | Degrade honestly when a site refuses embedding (see §4) |

### 2.2 Nice to have (all included, per product decision)
| # | Requirement |
|---|---|
| N1 | Recent-links dropdown (last 10 URLs, persisted locally) |
| N2 | Back / forward navigation |
| N3 | Auto-match the panel colors to the Premiere theme (`appSkinColor`) |
| N4 | Local debug install script + signed ZXP build script |

### 2.3 Out of scope
- Site login / account access inside the panel
- Editing embedded documents (Google Docs render in read-only *preview* mode)
- Tabs, bookmarks, downloads, history search
- Support for hosts other than Premiere Pro

## 3. Functional behavior

### 3.1 URL input
- Input is trimmed; a value without a scheme is prefixed with `https://`.
- Only `http:` and `https:` are accepted. `file:`, `javascript:`, `data:`, `chrome:`
  and any other scheme are rejected with a brief inline notice.
- Enter key and **Go** button both submit.

### 3.2 Google Docs transformation
Links to `docs.google.com` in the shapes
`/{document|spreadsheets|presentation|drawings}/d/<id>/{edit|view|copy}` are
rewritten to `/{…}/d/<id>/preview` before loading. Query parameters
(including `resourcekey`, required for some public docs) are preserved.
The address bar always shows the URL actually loaded. Everything else loads
as-is.

### 3.3 Viewing
- The page renders in an `<iframe>` filling the panel below the toolbar.
- If a site sends `X-Frame-Options` / CSP `frame-ancestors` that forbids
  framing, CEF shows its own "refused to connect" notice inside the iframe —
  the panel cannot read cross-origin frames to detect this, so the empty state
  carries a permanent hint and the toolbar has an **Open in browser** button
  (`cep.util.openURLInDefaultBrowser`).
- No cookies, storage or credentials are managed by the panel.

### 3.4 Zoom
- Range **25 %–300 %**, step 25 %. Controls: `−` / `+` buttons, `100 %` button
  resets, keyboard `Ctrl` `=` / `Ctrl` `−` / `Ctrl` `0` while the panel UI has focus.
- Implemented as a CSS scale of the iframe element (see
  [ADR-0003](adr/ADR-0003-css-transform-zoom.md)) so it works for cross-origin
  content. Zoomed in, the document keeps its layout width and appears larger
  (the viewer pans the overflow); zoomed out, it reflows wider and shows more
  content — like desktop browser zoom in both directions.
- The value persists across panel reopen / application restarts (localStorage).

### 3.5 Navigation
- **Back / forward** call the joint session history
  (`window.history.back()/forward()`), which covers both URLs loaded via the
  address bar and navigations triggered by clicking links inside the document.
- **Reload** re-assigns the iframe `src`.
- Buttons are always enabled; pressing them with no history is a harmless no-op
  (available history depth is not observable cross-origin).

### 3.6 Recents
- Every successfully submitted URL is stored (deduplicated, most recent first,
  capped at 10) in localStorage under a `docsviewer.`-prefixed key.
- The `▾` button next to the address bar opens the list; picking an entry loads
  it. The list is local to the machine and never leaves it.

### 3.7 Theming
- Default palette mirrors Premiere's dark UI. On load the panel reads
  `CSInterface.getHostEnvironment().appSkinColor` and adjusts its CSS custom
  properties (background, text, borders) to the host theme; a luminance check
  keeps toolbar icons legible on light themes.

## 4. Error & edge behavior

| Situation | Behavior |
|---|---|
| Site refuses framing | CEF's refusal notice inside the viewer; hint + **Open in browser** fallback |
| Non-http(s) scheme | Inline notice, nothing loads |
| Document requires login | Google shows its sign-in redirect, which will refuse to render (expected; out of scope) |
| Back / forward used | The address bar keeps showing the last URL you opened — the live frame location cannot be read cross-origin, so it cannot be synced |
| Empty address bar on Go | No-op |
| localStorage unavailable | Panel works; recents/zoom persistence silently disabled |
| Panel too narrow | Toolbar icons stay; address input shrinks; toolbar wraps to two rows |

## 5. Target environment

| Item | Value |
|---|---|
| Host | Premiere Pro (PPRO) `[14.4, 99.9]` (CEP 10–12) |
| Manifest | CSXS version 5.0, `RequiredRuntime` CSXS 6.0 |
| Engine | CEP's CEF: Chromium 76 (CEP 10) … Chromium 99 (CEP 12) |
| JS baseline | ES2017 — no optional chaining / nullish coalescing (Chromium < 80) |
| OS | Windows 10/11 (PowerShell install/build scripts) |

## 6. Privacy

The panel sends nothing anywhere by itself. Loading a URL is a normal browser
request from the local machine to that URL's servers (subject to the site's own
tracking, as in any browser). State (recents, zoom, last URL) stays in the
extension's local CEP profile.
