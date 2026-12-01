# CepWebBrowser — CEP web-viewer panel for Premiere Pro

## Context

The user needs a minimal CEP panel for Premiere Pro that opens **Google Docs / Yandex Docs links** inside the app: paste link → view → zoom. Public links only, no site login support. Project starts from an empty directory: git repo + full documentation from day one.

**Key research findings (official Adobe-CEP sources):**
- No external browser engine is needed — CEP itself runs on embedded **CEF (Chromium)**: Chromium 99 in PPRO 24/25 (CEP 12). This is already the most lightweight option: pure HTML/CSS/JS, **no Node.js, no build step, no npm**.
- Iframing a third‑party site from a panel is allowed; only the **remote site's own** `X-Frame-Options`/CSP can block it (CEP 11.1+ cookbook). Adobe documents CEFCommandLine workarounds for cross-site iframe cookie/SameSite and site-isolation glitches — we adopt them.
- Google Docs `/edit` links refuse framing; public links converted to **`/preview`** are the standard embeddable form. Yandex Docs framing headers are unverified — panel handles refusal gracefully (honest fallback: "Open in browser"). To be confirmed with real links at test time.
- Zoom for cross-origin content is only reliably possible via **CSS `transform: scale()`** on the iframe element.
- Reference samples: Adobe-CEP/Samples `PProPanel` (manifest structure) and `Redirect` (external-site loading).

**User decisions:** include all conveniences (recent links, back/forward, Premiere dark-theme matching) · local debug install **plus** ZXP build script · **English** UI and documentation.

## Target file structure

```
CepWebBrowser/
├── .git/                          # git init -b main
├── .gitignore                     # *.zxp, certs, binaries, OS junk
├── .debug                         # remote-debug port (PPRO 8088)
├── README.md                      # overview, features, quick start
├── CHANGELOG.md                    # Keep a Changelog; 0.1.0
├── CSXS/manifest.xml
├── index.html                     # panel UI (vanilla)
├── css/style.css
├── js/CSInterface.js              # copied from CEP_12.x (theming APIs)
├── js/main.js                     # all logic, ES2017 (no ?. / ??)
├── docs/
│   ├── SPEC.md                    # functional spec + limitations
│   ├── ARCHITECTURE.md            # CEP/CEF model, embed/zoom design
│   ├── INSTALL.md                 # debug install, PlayerDebugMode, ZXP
│   ├── TESTING.md                 # manual verification checklist
│   └── adr/                       # ADR-0001 no external engine · ADR-0002
│                                  # iframe embed + URL transforms ·
│                                  # ADR-0003 css-transform zoom ·
│                                  # ADR-0004 debug+ZXP distribution
└── tools/
    ├── install.bat                # copy to %APPDATA%\Adobe\CEP\extensions
    │                              # + set PlayerDebugMode for CSXS 9..12 (HKCU)
    ├── uninstall.bat
    └── build-zxp.bat              # ZXPSignCMD pack+sign (self-signed cert guide in INSTALL.md)
```

## Manifest essentials (CSXS/manifest.xml)

- `ExtensionManifest Version="5.0"`, BundleId `com.k0v3r.cepwebbrowser`, ext id `com.k0v3r.cepwebbrowser.panel`
- `<Host Name="PPRO" Version="[14.4,99.9]"/>` (PPRO 2020+ / CEP 10+), `RequiredRuntime CSXS 6.0` (max host compatibility)
- Panel UI, `Menu` = "CepWebBrowser", mandatory `<Size>` 420×560 + Min/Max
- Under `Resources`:
  ```xml
  <CEFCommandLine>
    <Parameter>--disable-features=SameSiteByDefaultCookies,CookiesWithoutSameSiteMustBeSecure,NetworkService</Parameter>
    <Parameter>--disable-site-isolation-trials</Parameter>
  </CEFCommandLine>
  ```
  (Adobe-documented workarounds for cross-site iframes; no `--enable-nodejs` — deliberately no Node.)
- No Icons section (like PProPanel sample) — ADR documents the choice.

## UI (index.html + css/style.css)

Single toolbar (icon buttons, inline SVG, no external assets): `back · forward · reload` | address input with recents dropdown (▾) + **Go** | `zoom-out · zoom% (click = reset) · zoom-in` | `open-in-browser`. Below: viewport area `div.viewport (overflow:auto) > div.zoomer > iframe`. Empty-state placeholder explains public links and the automatic Google `/preview` conversion.

Dark theme default, auto-adjusted to host via `CSInterface.getHostEnvironment().appSkinColor` (luminance check → CSS custom properties).

## Logic (js/main.js, vanilla ES2017)

- **normalizeUrl**: trim; bare input → `https://`; only http/https allowed (file:, javascript: etc. rejected).
- **transformUrl**: `docs.google.com/{document,spreadsheets,presentation,drawings}/d/<id>/{edit|view|copy}` → `/preview`, preserving query (`resourcekey`); other hosts pass through.
- **load(url)**: set iframe.src, sync address bar, recents update (dedupe, max 10, localStorage).
- **zoom**: CSS var `--zoom` on `.zoomer` (`transform: scale(var(--zoom)); transform-origin:0 0`), sized `calc(100%/var(--zoom))` so scrolling works at any scale; range 25%–300%, step 25%; buttons + Ctrl+=/-/0; persisted.
- **back/forward**: `window.history.back()/forward()` (joint session history — covers in-iframe link clicks too); buttons always enabled (no-op when empty), limitation documented.
- **openInBrowser**: `cep.util.openURLInDefaultBrowser()` (guarded).
- localStorage keys prefixed `cewbr.` (last URL, zoom, recents).
- Compatibility note: no optional chaining/nullish coalescing (Chromium 76 in CEP 10 hosts).

## Implementation steps

1. **Git init** (`git init -b main`), `.gitignore`, initial commit.
2. **Docs skeleton**: README, docs/SPEC.md, ARCHITECTURE.md, INSTALL.md, TESTING.md, 4 ADRs — capturing the research-based decisions above (commit `docs:`).
3. **Extension core**: `CSXS/manifest.xml`, `.debug`, download `js/CSInterface.js` from `Adobe-CEP/CEP-Resources/CEP_12.x/CSInterface.js` (commit `feat:`).
4. **UI**: `index.html` + `css/style.css` (commit `feat:`).
5. **Logic**: `js/main.js` complete (commit `feat:`).
6. **Tools**: `tools/install.bat` (robocopy to `%APPDATA%\Adobe\CEP\extensions\CepWebBrowser`, `reg add` PlayerDebugMode for CSXS 9–12), `uninstall.bat`, `build-zxp.bat` + ZXP/self-signed-cert instructions in INSTALL.md (commit `feat:`/`chore:`).
7. **CHANGELOG 0.1.0**, final docs pass, closing commit.

## Verification

- Structural (automated): XML well-formedness of `manifest.xml`/`.debug` (PowerShell `[xml]` check), `node --check js/main.js` syntax pass, install.bat dry logic review.
- In Premiere (manual checklist in docs/TESTING.md, run by user):
  1. `tools/install.bat` → panel appears under Window > Extensions > CepWebBrowser.
  2. Public Google Doc `/edit` link → auto-converted to `/preview` and renders; zoom 25–300% works, scrollable, persists after reopen.
  3. Yandex Docs public link → renders (or refusal shown → "Open in browser" fallback works).
  4. Known frame-blocked URL (e.g. x.com) → CEF refusal visible inside iframe, fallback button works.
  5. Recents dropdown lists history; back/forward navigate between opened docs.
  6. Remote debugging via `.debug` port 8088 in Chrome — no console errors.
  7. `tools/build-zxp.bat` produces a signed `.zxp` with a self-signed cert.

## Known limitations (documented in SPEC.md, not hidden)

- Sites may refuse embedding by their own headers (notably Google Docs `/edit` without preview conversion, Google login pages); no login inside the panel.
- Programmatic detection of a refused frame is impossible cross-origin — mitigation: hint in empty-state + always-visible "Open in browser".
- Keyboard zoom works only when our UI (not the iframe content) has focus — buttons always work.
- Yandex Docs embeddability to be confirmed with a real link at test time.
