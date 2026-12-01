# ADR-0003: Page zoom via CSS transform of the iframe

- **Status:** Accepted (2026-12-01)
- **Context:** Zoom (25 %–300 %) is a hard requirement. The zoomed content is
  cross-origin (the embedded document), so its inner styles cannot be touched,
  and CEP exposes no per-frame zoom API (`--remote-debugging-port`, the DevTools
  route, is filtered out by CEP). CEF's own Ctrl+wheel zoom is not reliably
  forwarded to panels and cannot be driven from toolbar buttons.
- **Decision:** Scale the **iframe element itself** with a CSS transform, driven
  by a `--zoom` custom property on a wrapper:

  ```css
  #zoomer {
    transform: scale(var(--zoom));
    transform-origin: 0 0;
    width:  calc(100% / var(--zoom));   /* keep scroll geometry correct */
    height: calc(100% / var(--zoom));
  }
  ```

  The wrapper sits inside a normal `overflow: auto` viewport div. Controls:
  toolbar buttons (always available), `Ctrl` `=`/`−`/`0` keyboard shortcuts bound
  on our own document, 25 % steps, persisted in localStorage.
- **Rationale:**
  - Only mechanism that works for cross-origin content: we style *our* DOM
    (the iframe element), never the framed page.
  - `transform` (not CSS `zoom`) is predictable across Chromium 76–99 and keeps
    a single rendering path; the `100%/zoom` counter-sizing makes the scroll
    container expose the full scaled document instead of clipping it.
- **Consequences:**
  - (+) Deterministic, symmetric zoom in/out on any site; zero cooperation
    needed from the framed page.
  - (−) Visual-only scale: layout inside the document does not reflow at
    higher zoom (a native browser's zoom re-renders). For reading documents
    this is the expected behavior.
  - (−) Keyboard shortcuts only fire while our page has focus; after clicking
    into the document, events go to the iframe — toolbar buttons remain the
    always-working path (documented in SPEC §3.4).
