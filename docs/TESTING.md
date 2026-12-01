# Testing Checklist — CepWebBrowser

The panel runs inside Premiere, so final verification is manual. This checklist
covers every acceptance item from [SPEC.md](SPEC.md). Check off in order;
§1–§3 are the core, §4–§6 are the conveniences.

## 0. Install

- [ ] `tools\install.bat` finishes without errors; files exist under
      `%APPDATA%\Adobe\CEP\extensions\CepWebBrowser\` (`CSXS\manifest.xml`,
      `index.html`, `js\`, `css\`, `.debug`)
- [ ] After restarting Premiere Pro: **Window → Extensions → CepWebBrowser**
      opens the panel; toolbar renders, viewer area shows the empty state

## 1. Opening & viewing (R1)

- [ ] Paste a **public Google Doc** link (`…/document/d/<id>/edit?usp=sharing`,
      doc shared as *anyone with the link → viewer*), press **Enter** → the
      document renders; the address bar now shows the `/preview` URL
- [ ] Paste the same doc's `/preview` URL directly → same result
- [ ] Paste a **Yandex Docs / Yandex 360 public link** → renders
      *(if it shows "refused to connect", record it — that is the site's
      framing policy, not a bug; see §3 and SPEC §4)*
- [ ] Paste a plain site, e.g. `https://example.com` → renders
- [ ] Type `example.com` (no scheme) → loads `https://example.com`
- [ ] Paste `ftp://example.com` and `javascript:alert(1)` → inline notice,
      nothing loads
- [ ] After closing and reopening the panel (and PPRO) → the last document
      reopens automatically

## 2. Zoom (R2)

- [ ] `+` / `−` buttons change zoom in 25 % steps; the label shows 25 %–300 %;
      values clamp at both ends
- [ ] At 200 %: page is larger **and scrollable to the bottom-right** (not
      clipped) — this validates the `100%/zoom` sizing
- [ ] `100 %` button resets
- [ ] Keyboard: focus the address bar, `Ctrl` `=` zooms in, `Ctrl` `−` zooms
      out, `Ctrl` `0` resets *(after clicking inside the document, keyboard zoom
      stops working — expected, use buttons)*
- [ ] Zoom persists: set 150 %, reopen panel → still 150 %

## 3. Refused-embed fallback (R5)

- [ ] Paste a known frame-blocked URL, e.g. `https://x.com` or
      `https://www.google.com` → CEF's "refused to connect" appears inside the
      viewer (this is the site's policy)
- [ ] **Open in browser** button opens that URL in the default browser
- [ ] A Google Doc *not* shared publicly (login-gated) → does not render;
      the empty-state hint is visible explaining what to do

## 4. Recents (N1)

- [ ] Open 3 different URLs, click **▾** next to the address bar → the 3 URLs
      listed, most recent first, no duplicates
- [ ] Pick one from the list → it loads
- [ ] Open 11 URLs → the list holds 10 (oldest dropped)

## 5. Navigation (N2)

- [ ] Open doc A, then doc B → **back** returns to A, **forward** returns to B
- [ ] Clicking a link **inside** an embedded page, then **back** returns to the
      previous page (joint session history works)

## 6. Theming (N3)

- [ ] Panel colors match the current Premiere theme (dark by default);
      switching Premiere appearance (Edit → Preferences → Appearance) and
      reopening the panel updates the colors
- [ ] All toolbar icons legible in both dark and the lightest theme

## 7. Developer checks

- [ ] With PPRO running and the panel open, open `http://localhost:8088` in
      desktop Chrome → the panel appears in the inspect list → **no console
      errors** on load, on navigation, on zoom
- [ ] `tools\build-zxp.bat cert` + `tools\build-zxp.bat` produce
      `dist\CepWebBrowser.zxp` that installs on a clean machine (or at least
      unpacks as a valid ZIP with the same files)

## 8. Matrix note

The panel targets PPRO 14.4–25.x (CEP 10–12). The critical behavioral
difference is Chromium 76 vs 88/99 for iframe policies — if you have several
PPRO versions available, repeat §1 and §3 on the oldest (2020) and the newest.
