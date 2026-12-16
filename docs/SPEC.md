# Functional Specification — Docs Viewer

Version: 0.3.3 · Status: implemented · Panel ID: `com.docsviewer.panel`

## 1. Purpose

A minimal CEP panel for Adobe Premiere Pro (Windows, PPRO 14.4+) that renders
**Google Docs** (documents, spreadsheets, presentations, drawings) inside the
application UI. The goal is *reading scripts, voiceover texts, briefs and other
reference material while editing, without leaving Premiere*. The panel is
deliberately narrow: Google Docs only for now (other document sources may be
added in the future), read-only, no site sign-in.

## 2. Requirements

### 2.1 Must have
| # | Requirement |
|---|---|
| R1 | Open a Google Docs link pasted into the address bar and render it in the panel; reject every other host with a clear notice |
| R2 | **Prime rule: read-only.** Documents are loaded exclusively in their `/preview` (read-only) form — the panel cannot open an editable URL ([ADR-0006](adr/ADR-0006-google-docs-only-and-readonly.md)) |
| R3 | Show the document's real title in place of the address bar while a document is open, with a **×** that closes it |
| R4 | Start page listing recent documents by name (last 10, plus pins that never expire and always sort first) |
| R5 | Zoom the rendered page between 25 % and 300 % |
| R6 | **Reading view** for documents: the document's own text rendered with the panel's stylesheet — adjustable background theme, font size and font family, original formatting preserved ([ADR-0008](adr/ADR-0008-reader-mode.md)) |

### 2.2 Also included (per product decision)
| # | Requirement |
|---|---|
| N1 | Bottom control bar (both modes): open-in-browser + reload (left, document only) · zoom (panel-centered, preview only) · appearance (Aa) + reading view (right, reader only) · release tag (right, start page only); font size lives in the Aa popover |
| N2 | Uniform surface palette: toolbars and page share one host-matched background; the address input stays a fixed dark inset ([ADR-0007](adr/ADR-0007-uniform-surface-palette.md)) |
| N3 | Local debug install script + signed ZXP build script |
| N4 | Reading appearance, **on by default for documents**: theme presets (Dark default / Light / Sepia), Sans/Serif/Mono font switch (default Serif), font size 10–32 px (default 12 px), line spacing 1–3 in 0.25 steps (default 1.5) — all in the **Aa** popover, persisted |

### 2.3 Out of scope
- Any host other than `docs.google.com` ([ADR-0006](adr/ADR-0006-google-docs-only-and-readonly.md) supersedes the earlier open-host policy)
- **Editing documents from the panel** — impossible by construction (only `/preview` URLs are ever loaded)
- Reading view for spreadsheets, presentations and drawings — only Google Docs documents can be re-rendered from their export ([ADR-0008](adr/ADR-0008-reader-mode.md))
- Site login / account access inside the panel
- Tabs, bookmarks, downloads, history search
- Support for hosts other than Premiere Pro

## 3. Functional behavior

> **Notices** (rejected links, reader state, …) render as a strip
> **overlaying the bottom of the viewport, directly above the bottom
> bar** — they never reflow or shift the toolbars or the document list —
> and **auto-hide after 3 seconds**. The only exception is *Loading
> reader view…*, which stays until the reading view is ready or falls
> back to the preview. Errors announce as `role="alert"`, informational
> notices as `role="status"` (screen-reader semantics).

### 3.1 URL input
- Input is trimmed; a value without a scheme is prefixed with `https://`.
- A **×** at the right edge of the input (visible while it has text) clears
  the input and refocuses it.
- Only links to `docs.google.com` containing `/document|spreadsheets|presentation|drawings/d/<id>`
  are accepted. Anything else (other hosts, other Google services, non-http(s)
  schemes, published-doc links of the shape `/document/d/e/<token>/pub` —
  their read-only `/preview` form does not exist) is rejected with the notice
  *Only Google Docs links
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
- Reading view **hides the zoom group**: the reading view always presents
  the document at 100 % and restores the saved zoom when the user leaves it
  (§3.8). Text size there is changed with the **font size** in the Aa
  popover, not with zoom.

### 3.5 Start page, closing and resume
- **Start page** (shown when no document is open): the list of recent
  documents — type-colored icon + file name (never a URL). Clicking a row
  opens the document. The start page is chrome: its text **cannot be
  selected** and **right-click does nothing**; the address input keeps its
  normal menu (paste) and the document area keeps normal
  selection/context behavior.
- The **hint block** (paste a link above · all Google Docs types work ·
  links must be shared as "anyone with the link") is the empty state:
  while the list has no entries it fills the remaining height,
  **vertically centered**. It **disappears as soon as a first document is
  added** and returns when the last entry is removed — there is no
  separate empty-state placeholder.
- The **bottom control bar is visible in both modes**. With a document
  open: **Open in browser** and reload at the left edge, the zoom group
  **anchored exactly at the panel's center line** (not centered between the
  button clusters; Google preview only), and **Aa** with the **reading
  view** toggle at the right (reading view only) — the two are mutually
  exclusive and swap with the mode. On the start page only the **release
  tag** remains (§3.9). There
  is no back/forward — previews are single-page, and recall between
  documents is the start page's job.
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
  line. Row actions appear **on hover only** (the space is always reserved so
  names never shift): a **×** removes the document from recents and a
  **★** toggles the pin (filled in the accent color when pinned). Both icons
  change the state immediately and persist it.
- The list is local to the machine and never leaves it.
- Rows are **keyboard-reachable**: the focused row opens with
  **Enter/Space** (the row's own ×/★ buttons keep their native keys and
  never double-fire).

### 3.7 Theming
- The panel follows the host appearance: on load (and live, on
  `ThemeColorChanged`) it reads `CSInterface.getHostEnvironment().appSkinInfo`
  and re-skins itself — **all surfaces share one background** (the host panel
  color; see [ADR-0007](adr/ADR-0007-uniform-surface-palette.md)), while
  text/dim tones derive from the skin's luminance so icons stay legible
  in dark and light Premiere themes. The document area itself is Google's own
  white page.
- Two chrome elements are **fixed dark**, independent of the theme: the
  address input (fill `#000000`, text `#d0d0d0`, outline `#303030`,
  `#4b4b4b` on hover, 2 px accent ring on focus) and all separators
  (`--border: #0e0e0e`) — the separators' designed 0.1.0 value; the black
  input fill dates from the final design pass
  ([ADR-0007](adr/ADR-0007-uniform-surface-palette.md)).

### 3.8 Reading view (documents only)

- The **reading view** renders the document's text with the panel's own
  stylesheet instead of Google's preview ([ADR-0008](adr/ADR-0008-reader-mode.md)).
  It is the **default way documents open** — opening a Google Docs
  **document** goes straight into the reading view; the **book button** on the
  right of the bottom bar toggles it off (Google preview) and back on. The
  choice is remembered and applied to documents opened later. The button is
  disabled for spreadsheets, presentations and drawings.
- Content comes from **one unauthenticated GET of the HTML export**
  (`…/export?format=html`; ≤ 3 redirects, 4 MB cap, 15 s timeout). It is
  re-rendered in a sandboxed same-origin frame (`sandbox="allow-same-origin"`,
  deliberately without scripts) carrying `disable-nodejs`: the original
  document is never modified and the remote content cannot execute code.
  Links inside the reading view open in the default browser; in-document `#`
  anchors (a table of contents) scroll within the view. The keyboard `Ctrl`
  `=` / `−` / `0` and `Escape` are forwarded from the same-origin reader
  frame, so they keep working after clicking into the text. The browser's
  **context menu is suppressed** there (Back/Forward/Print/View source are
  meaningless) — except on **selected text**, where right-clicking keeps the
  selection and the Copy menu works.
- **Formatting is preserved** (bold, italic, strikethrough, headings, lists,
  tables, images); the export's own page geometry is **ignored**: its page
  margins and its fixed page width (`max-width` on the body class) are
  overridden — the text always spans the panel with the panel's **7 % side
  and 5 % top/bottom margins**; **line spacing is 1.5 by default and
  adjustable** (1–3 in 0.25 steps in the **Aa** popover, applied to the
  whole text) and the **gap between paragraphs 1.5 em** (the export's own
  paragraph spacing is overridden). **Google Docs comments are removed** — neither the superscript
  `[a]` markers nor the comment blocks at the end of the export are shown.
  The reader scrollbar is styled like Premiere's (thin, **square**, flat, no
  arrow buttons); the panel changes only:
  - **theme** — Dark (default), Light, Sepia; Dark and Sepia also recolor the
    text to the theme's foreground, while **Light keeps the document's
    original colors** (only the typography and page background change);
  - **font family** — Serif (Georgia, default), Sans (system UI) or
    Mono (Consolas);
  - **font size** — 10–32 px in 1 px steps, default 12 px, applied
    **uniformly to the whole text** — fragments that carry their own sizes in
    the export are normalized, and the label is the real rendered size, with
    `A−` / `label` / `A+` in the **Aa** popover (clicking the label resets
    to 12 px) and `Ctrl` `=` / `−` / `0`;
  - **line spacing** — 1–3 in 0.25 steps, default 1.5, set in the **Aa**
    popover (`−` / value / `+`, the value resets to 1.5) with the same
    whole-text effect.
- **Aa** opens the appearance popover — theme swatches, the font switch,
  the font-size row and line spacing, top to bottom; the settings persist
  under `docsviewer.appearance` and apply to every document. The popover is
  compact (172 px) and its rows are equal-column grids: every row fills the
  popover's full width evenly — no leftover space on the right. On short
  panels the popover scrolls instead of spilling off the top.
  The popover closes on **any click outside it** — on the panel chrome, in the
  document area (the reader frame reports clicks back to the panel) — and on
  Escape. Opening it moves the focus into the popover (**Tab** cycles inside,
  Escape or an outside click returns the focus to the trigger button); the
  **Aa** and release buttons carry `aria-expanded`, the theme/font/book
  toggles carry `aria-pressed`.
  An older saved **Panel** preset value migrates to Dark.
- The reading view always shows at 100 % zoom; leaving it restores the
  preview zoom.
- **Reload** re-fetches the export — the view is a snapshot of the moment it
  was opened.
- If the export is unavailable (owner disallows downloads, offline, malformed,
  larger than 4 MB) the panel shows a notice and falls back to the Google
  preview. Outside Adobe Premiere (no embedded Node) a built-in demo document
  is rendered so the interface can be exercised in the dev browser.

### 3.9 Release button & links
- On the **start page only**, the bottom bar's right side holds a
  **release button** (tag icon; hidden while a document is open). Its
  tooltip shows the running version (*Docs Viewer vX.Y.Z*). Clicking it
  opens a small popover (like the Aa one, anchored bottom-right) — it does
  not navigate anywhere by itself.
- The popover holds two link buttons side by side: **k0v3R** (the author's
  GitHub profile, `github.com/k0v3R`) and **Releases**
  (`github.com/k0v3R/DocsViewer/releases`). Both open in the default
  browser. There is no update check and no network request from the panel
  itself.

## 4. Error & edge behavior

| Situation | Behavior |
|---|---|
| Non-Google link pasted | Inline notice *Only Google Docs links…*, nothing loads |
| Google Docs link of an unknown shape (folders, forms, short links, published `/d/e/…` URLs) | Same rejection notice |
| Site refuses framing | CEF's refusal notice inside the viewer; **Open in browser** fallback |
| Document not shared publicly | Google answers the private document with a sign-in interstitial (a 401/403, or a redirect the panel refuses to follow); the panel covers the viewer with an explanatory *This document is not shared publicly…* panel — the sign-in form is never rendered (login inside the panel is out of scope). **Reload** after fixing the sharing opens the document |
| Title fetch fails / times out | The entry keeps showing `Untitled document`; a fresh open retries |
| Empty address bar on Go | No-op |
| Reading view requested for a non-document | Button disabled, explanatory tooltip |
| Export unavailable (forbidden, offline, malformed, > 4 MB) | Notice *Reader view is unavailable…*, the Google preview loads instead |
| localStorage unavailable | Panel works; recents/zoom/appearance persistence silently disabled |
| Panel too narrow | Toolbar icons stay; address input shrinks; the 240 px minimum width keeps the bottom-bar center group clear of the edge buttons. On short panels (220 px minimum height) the Aa / release popovers scroll instead of spilling off the top |

## 5. Target environment

| Item | Value |
|---|---|
| Host | Premiere Pro (PPRO) `[14.4, 99.9]` (CEP 10–12) |
| Manifest | CSXS version 5.0, `RequiredRuntime` CSXS 6.0 |
| Engine | CEP's CEF: Chromium 74 (CEP 10) … Chromium 99 (CEP 12) + embedded Node 12–17 (`--enable-nodejs`) |
| JS baseline | ES2017 — no optional chaining / nullish coalescing (Chromium < 80) |
| OS | Windows 10/11 (PowerShell install/build scripts) |

## 6. Privacy

The panel itself performs at most two network operations per opened document:
an unauthenticated GET of its `/preview` page (via the embedded Node runtime)
to read its title, and — only when the reading view is enabled — one GET of
its HTML export (`…/export?format=html`), which is rendered locally inside the
panel's sandboxed frame. No cookies are attached and no credentials are
involved — link-shared public documents only. Redirects are followed only
while they stay on `docs.google.com`; Google's sign-in redirect (a
non-public document) is never followed — it is detected and shown as a
notice. Rendering the document in the
preview is a normal browser request to Google (subject to Google's own
tracking, as in any browser). The release popover's links (§3.9) open in the
default browser; the panel itself performs no other network requests — no
update check, no telemetry. State (documents, pins, zoom, appearance) stays
in the extension's local CEP profile and never leaves the machine.
