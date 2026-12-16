# Testing Checklist — Docs Viewer

The panel runs inside Premiere, so final verification is manual. This checklist
covers every acceptance item from [SPEC.md](SPEC.md). Check off in order;
§0–§3 and §7 are the core (§7 covers R6, the default document mode),
§4–§6 are the conveniences, §8–§9 the developer checks.

## 0. Install

- [ ] `scripts\install.ps1` finishes without errors; files exist under
      `%APPDATA%\Adobe\CEP\extensions\com.docsviewer\` (`CSXS\manifest.xml`,
      `index.html`, `js\`, `css\`, `.debug`)
- [ ] After restarting Premiere Pro: **Window → Extensions → Docs Viewer**
      opens the panel; the empty start page shows the **centered hint block**
      and the bottom bar with the **release tag** (no "No documents yet."
      text anywhere)
- [ ] Visual: the start page does **not** cover the toolbars — the address row
      (input + Go) stays on top and the bottom bar shows **only the release
      tag**; with a document open the doc bar (icon + title + ×) replaces the
      address row and the bottom bar appears below the viewer with the tag
      hidden — in the reading view: open-in-browser · reload · **Aa** · book;
      in the Google preview: open-in-browser · reload · **zoom** · book

## 1. Google-Docs-only pipeline (R1, R2)

- [ ] Paste a **public Google Doc** link (`…/document/d/<id>/edit?usp=sharing`,
      doc shared as *anyone with the link → viewer*), press **Enter** → the
      document renders in its read-only preview; no editing controls anywhere
- [ ] The address field is replaced by the **document bar**: type-colored icon
      + document title + **×**
- [ ] Paste the same doc's `/preview` URL directly → same result
- [ ] Links of all four types open: document, spreadsheets (`…/spreadsheets/d/…`),
      presentation, drawings — each icon in its Google color
- [ ] Paste a **non-Google link** (`example.com`, `https://evil.example.com/document/d/X/edit`)
      → inline notice *Only Google Docs links…*, nothing loads
- [ ] Paste a Google link of a foreign service (`mail.google.com`, Google Forms)
      → same rejection
- [ ] A link with `resourcekey` loads correctly (the param survives); `usp`/junk
      params are dropped from the canonical URL
- [ ] A **published-doc link** (`…/document/d/e/<token>/pub`) → the same
      rejection notice as a non-Google link (never a broken preview)
- [ ] The **×** at the right edge of the address input appears when the input
      has text, clears it and keeps the focus; it stays hidden while empty

## 2. Titles (R3) — Premiere only (uses embedded Node)

- [ ] Open a link-shared document → after a moment the doc bar and the start
      page show the **real file name** (not "Untitled document")
- [ ] A document with a **Cyrillic name** shows it correctly (no `Ð¡Ñ…`
      garbage); previously garbled entries heal on the next open of that doc
- [ ] A document that is **not shared publicly** (login required) → the
      viewer area shows the *This document is not shared publicly* panel —
      no Google sign-in form, no garbled page, and no request leaves
      docs.google.com; **Reload** after fixing the sharing opens the document
- [ ] If a title fails to resolve (offline, private doc), the entry keeps
      `Untitled document` and the panel works fine

## 3. Read-only prime rule (R2)

- [ ] Open the same document in a normal browser and edit it there → the
      panel's preview shows the change (read-only mirror), but there is no way
      to edit from the panel itself
- [ ] Confirm the loaded URL is always `…/preview` (via `http://localhost:8098`
      DevTools: `view.src`), never `/edit`

## 4. Start page: recents & pins (R4)

- [ ] **×** in the doc bar returns to the start page; the list shows the
      documents opened so far — **names with icons**, no URLs
- [ ] Open 12+ documents → unpinned entries hold at 10 (oldest dropped)
- [ ] Start page: text cannot be selected and **right-click does nothing**;
      the address input still has the normal paste menu
- [ ] Start-page layout: an empty list shows the hint block **vertically
      centered**; once a document is added the hint is **gone** (it returns
      after the last entry is removed with the row ×)
- [ ] Notices (e.g. a rejected link) appear as a strip **directly above the
      bottom bar** and never push the document list down; they auto-hide
      after **3 seconds**
- [ ] **Release tag** (start page only): the tooltip shows *Docs Viewer
      v<version>*; a click opens a small popover with **k0v3R** and
      **Releases** buttons (each opens the default browser); the popover
      closes on an outside click and on Escape, and the tag is hidden while
      a document is open
- [ ] Hover a row → a **×** and a **★** fade in (Feather icons), the name
      does not shift; click **★** twice → the row pins (filled star) and
      unpins
- [ ] Click the row's **×** → the document disappears from the list and from
      localStorage; other rows are untouched
- [ ] **Pin** two entries → they stay on top; open more docs until unpinned
      roll over → pinned ones remain
- [ ] Visual: a **divider line** separates the pinned block from the rest of
      the list (absent when nothing is pinned)
- [ ] **Unpin** → the entry returns to normal recency order and can be dropped
      by the cap again
- [ ] Pins survive panel reopen and Premiere restart
- [ ] Clicking a row opens that document
- [ ] Keyboard: **Tab** reaches the rows; **Enter** / **Space** on a focused
      row opens it; **Enter** on the row's **×**/★ buttons still does only
      their own action (no double-fire)

## 5. Resume (N1)

- [ ] Close Premiere with a document open → reopen → the same document resumes;
      close it with **×** first → the panel resumes to the start page instead
- [ ] Bottom bar: **reload** re-opens the current document, **open in browser**
      opens its canonical `/preview` URL in the default browser

## 6. Zoom (R5)

- [ ] `+` / `−` buttons change zoom in 25 % steps (25 %–300 %, clamped)
- [ ] At 200 %: page is larger **and scrollable to the bottom-right** (not clipped)
- [ ] `100 %` button resets; zoom persists across panel reopen
- [ ] Keyboard: click the panel chrome (e.g. the zoom buttons), then
      `Ctrl` `=` / `−` / `0` work *(after clicking inside the document,
      keyboard zoom stops — expected; use the toolbar buttons)*

## 7. Reading view (R6, N4) — documents only

- [ ] Open a link-shared **document** → it opens **directly in the reading
      view** (default): the document's text on the **Dark** preset background,
      Serif font, 12 px, **7 % side / 5 % top-bottom margins** (the export's
      own page margins are ignored), no Google chrome; the **book button** on
      the right of the bottom bar toggles back to the Google preview
- [ ] Line spacing defaults to **1.5**; in the **Aa** popover `−` / `+` step
      it by **0.25** from 1 to 3 (buttons disable at the ends), the value
      resets to 1.5 — the change is instant and applies to the whole text
- [ ] The gap between paragraphs stays a consistent **1.5 em**, regardless
      of the original document's paragraph spacing; list indents still line up
- [ ] A document with **comments** shows no `[a]`/`[b]` markers and no
      comment text at the end — comments are ignored entirely
- [ ] Widen the panel: the text keeps reflowing to the full width — the
      right margin keeps growing (the export's ~451 pt page-width cap is
      overridden)
- [ ] Long document → the reader's vertical scrollbar is thin, dark and
      **square** (no rounded thumb, no light track, no arrow buttons); in
      Light/Sepia themes the thumb darkens to stay visible
- [ ] Bottom bar order: **open-in-browser · reload** at the left edge, the
      zoom group exactly at the panel's center line, **Aa · book** at the
      right (the release tag is hidden while a document is open)
- [ ] Formatting survives: **bold**, *italic*, ~~strikethrough~~, headings,
      numbered/bulleted lists, tables and images look as in the original
- [ ] The **Aa** popover switches Light / Sepia / Dark and **Sans / Serif /
      Mono** live (no Panel preset; an older saved Panel value comes up as
      Dark); **Light keeps the document's original text colors** (colored
      text stays colored), Dark/Sepia recolor it
- [ ] **Mono** renders the text in a monospace family (Consolas); a store
      saved by an older version with Sans (`serif: false`) comes up as Sans
- [ ] The **Aa** popover closes on **any click outside it** — on the panel
      chrome **and inside the document area** — and on Escape; opening it
      moves the focus into the popover, **Tab** cycles inside it, and
      Escape / an outside click return the focus to the **Aa** button
      (DevTools: `#btn-appearance` gets `aria-expanded="true"` while open)
- [ ] The **Aa** popover is compact and its rows fill its width evenly — no
      empty strip on the right (theme swatches, the font trio and the
      font-size / line-spacing steppers share the same three columns)
- [ ] Font size (in the **Aa** popover): `A−` / `A+` step 10–32 px, the
      label shows e.g. `12 px` and **all text uses that size** — headings
      and any odd-sized fragments from the original included; clicking the
      label resets to 12; `Ctrl` `=` / `−` / `0` do the same
- [ ] In reading view the zoom group is hidden (text size lives in the Aa
      popover); leaving the view restores the zoom group and the saved zoom
      (e.g. 150 %)
- [ ] **Reload** re-fetches the export (new edits in Google appear)
- [ ] Links inside the document open in the default browser, not inside the panel
- [ ] A document with a table of contents: clicking an `#…` link scrolls
      inside the reading view (in-document anchors are not intercepted)
- [ ] Click into the reader text → `Ctrl` `=` / `−` / `0` and `Escape` still
      work (keys are forwarded from the same-origin reader frame)
- [ ] Right-click the document **background** → no browser menu (no
      Back/Forward/Print/View source); **select text and right-click it** →
      the menu appears and the selection stays (Copy works)
- [ ] Toggle reading view off → the normal Google `/preview` returns
- [ ] Switch to a spreadsheet / presentation / drawing → the book button is
      disabled (tooltip explains reading view is for documents only)
- [ ] A document whose owner disallows downloads (or an offline run) → notice
      *Reader view is unavailable…* + the Google preview loads
- [ ] The reading view choice and appearance settings survive panel reopen
- [ ] Dev browser only (no Premiere): reading view shows the built-in demo
      document (formatting, themes, font size, Serif and Mono all work)

## 8. Developer checks

- [ ] With PPRO running and the panel open, open `http://localhost:8098` in
      desktop Chrome → the panel appears in the inspect list → **no console
      errors** on load, on navigation, on zoom, on entering/leaving the reading view — in particular **no CSP violation reports** (the panel sets a
      `default-src 'none'` CSP in `index.html`)
- [ ] In DevTools console: `window.cep_node` exists; the viewer iframe does NOT
      expose Node (`document.getElementById('view').contentWindow.cep_node` is
      inaccessible/undefined — `disable-nodejs` works)
- [ ] Notice semantics: a **rejected link** shows `#notice[role="alert"]`,
      the *Loading reader view…* strip shows `#notice[role="status"]`
- [ ] In reading view: `view.getAttribute('sandbox') === 'allow-same-origin'`
      and `view.contentDocument` is readable; leaving the view removes the
      `sandbox` attribute (the Google preview needs its scripts)
- [ ] `scripts\build-zxp.ps1` produces `dist\DocsViewer-<version>.zxp`, passes the
      script's `-verify` check, and unpacks as a valid ZIP with the same files

## 9. Matrix note

The panel targets PPRO 14.4–25.x (CEP 10–12). The critical behavioral
difference is Chromium 74 vs 88/99 for iframe policies — if you have several
PPRO versions available, repeat §1 and §3 on the oldest (2020) and the newest.
