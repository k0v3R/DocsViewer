# Testing Checklist — Docs Viewer

The panel runs inside Premiere, so final verification is manual. This checklist
covers every acceptance item from [SPEC.md](SPEC.md). Check off in order;
§1–§3 are the core, §4–§6 are the conveniences.

## 0. Install

- [ ] `scripts\install.ps1` finishes without errors; files exist under
      `%APPDATA%\Adobe\CEP\extensions\com.docsviewer\` (`CSXS\manifest.xml`,
      `index.html`, `js\`, `css\`, `.debug`)
- [ ] After restarting Premiere Pro: **Window → Extensions → Docs Viewer**
      opens the panel; the start page shows the hint and an empty
      "No documents yet." list
- [ ] Visual: the start page does **not** cover the toolbars — the address row
      (input + Go) stays on top; the **bottom bar** (reload · zoom ·
      open-in-browser) sits below the viewer; with a document open only the
      doc bar (icon + title + ×) replaces the address row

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

## 2. Titles (R3) — Premiere only (uses embedded Node)

- [ ] Open a link-shared document → after a moment the doc bar and the start
      page show the **real file name** (not "Untitled document")
- [ ] A document with a **Cyrillic name** shows it correctly (no `Ð¡Ñ…`
      garbage); previously garbled entries heal on the next open of that doc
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
- [ ] **Pin** two entries → they stay on top; open more docs until unpinned
      roll over → pinned ones remain
- [ ] Visual: a **divider line** separates the pinned block from the rest of
      the list (absent when nothing is pinned)
- [ ] **Unpin** → the entry returns to normal recency order and can be dropped
      by the cap again
- [ ] Pins survive panel reopen and Premiere restart
- [ ] Clicking a row opens that document

## 5. Resume (N1)

- [ ] Close Premiere with a document open → reopen → the same document resumes;
      close it with **×** first → the panel resumes to the start page instead
- [ ] Bottom bar: **reload** re-opens the current document, **open in browser**
      opens its canonical `/preview` URL in the default browser

## 6. Zoom (R5)

- [ ] `+` / `−` buttons change zoom in 25 % steps (25 %–300 %, clamped)
- [ ] At 200 %: page is larger **and scrollable to the bottom-right** (not clipped)
- [ ] `100 %` button resets; zoom persists across panel reopen
- [ ] Keyboard: focus the address bar, `Ctrl` `=` / `−` / `0` work *(after
      clicking inside the document, keyboard zoom stops — expected; use buttons)*

## 7. Developer checks

- [ ] With PPRO running and the panel open, open `http://localhost:8098` in
      desktop Chrome → the panel appears in the inspect list → **no console
      errors** on load, on navigation, on zoom
- [ ] In DevTools console: `window.cep_node` exists; the viewer iframe does NOT
      expose Node (`document.getElementById('view').contentWindow.cep_node` is
      inaccessible/undefined — `disable-nodejs` works)
- [ ] `scripts\build-zxp.ps1` produces `dist\DocsViewer-0.1.1.zxp`, passes the
      script's `-verify` check, and unpacks as a valid ZIP with the same files

## 8. Matrix note

The panel targets PPRO 14.4–25.x (CEP 10–12). The critical behavioral
difference is Chromium 76 vs 88/99 for iframe policies — if you have several
PPRO versions available, repeat §1 and §3 on the oldest (2020) and the newest.
