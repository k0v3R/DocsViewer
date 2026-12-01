# ADR-0003: Page zoom via CSS transform of the iframe

- **Status:** Accepted (2026-12-01) · Updated in v0.1.0 after visual testing (see "Discovery")
- **Context:** Zoom (25 %–300 %) is a hard requirement. The zoomed content is
  cross-origin (the embedded document), so its inner styles cannot be touched,
  and CEP exposes no per-frame zoom API (`--remote-debugging-port`, the DevTools
  route, is filtered out by CEP). CEF's own Ctrl+wheel zoom is not reliably
  forwarded to panels and cannot be driven from toolbar buttons.
- **Decision:** Scale the **iframe element itself** with a CSS transform, driven
  by `--zoom` / `--zoom-fit` custom properties set by `js/main.js`:

  ```css
  #zoomer {
    width:  calc(100% * var(--zoom-fit));
    height: calc(100% * var(--zoom-fit));
    transform: scale(var(--zoom));
    transform-origin: 0 0;
  }
  ```

  with `--zoom-fit = 1 / min(zoom, 1)`. The two directions behave differently,
  both mimicking desktop browser zoom:

  - **Zoomed in** (`--zoom-fit = 1`): the box stays panel-sized, so the page
    renders at the *same layout width as 100 %* and the transform simply
    enlarges it; the `overflow: auto` container pans the overflow.
  - **Zoomed out** (`--zoom-fit = 1/zoom`): the box is counter-widened, the
    document reflows into the wider viewport and appears smaller, showing more
    content — exactly like zooming out in a desktop browser.

  Controls: toolbar buttons (always available), `Ctrl` `=`/`−`/`0` keyboard
  shortcuts bound on our own document, 25 % steps, persisted in localStorage.

- **Rationale:**
  - Only mechanism that works for cross-origin content: we style *our* DOM
    (the iframe element), never the framed page.
  - `transform` (not CSS `zoom`) is predictable across Chromium 76–99 and keeps
    a single rendering path.
- **Discovery (why the naive version was replaced):** the first implementation
  counter-sized the box with `calc(100% / zoom)` in *both* directions. Visual
  testing showed that paginated documents (Google Docs `/preview` fits the page
  to the iframe width) re-render at the narrower width, so the ×1.5 scale
  canceled the narrower layout — text stayed the same size and zoom appeared to
  do nothing for exactly the primary use case. The final model keeps the
  layout width constant when zooming in, which makes the zoom real for
  paginated docs.
- **Consequences:**
  - (+) Deterministic, symmetric zoom in/out on any site; zero cooperation
    needed from the framed page.
  - (+) Zooming in preserves the document's layout (no reflow) — ideal for
    reading.
  - (−) Visual-only scale: layout inside the document does not reflow at higher
    zoom (a native browser's zoom re-renders). For reading documents this is
    the expected behavior.
  - (−) When zoomed in, the frame's own scrollbar sits at the scaled frame's
    visual edge: panning the outer container exposes it. Wheel events over
    the document still scroll the document internally (normal reading flow);
    the outer scrollbars pan the zoomed canvas.
  - (−) Keyboard shortcuts only fire while our page has focus; after clicking
    into the document, events go to the iframe — toolbar buttons remain the
    always-working path (documented in SPEC §3.4).
