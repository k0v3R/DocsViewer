# ADR-0001: No external browser engine — build on CEP's built-in CEF

- **Status:** Accepted (2026-12-01) · Amended same day (see below)
- **Amendment (ADR-0006):** the extension now enables Premiere's **embedded** Node runtime
  (`--enable-nodejs`, separate context, viewer iframe `disable-nodejs`) to resolve document
  titles. The decision below still stands in everything essential: no *external* engine, no
  bundler, no npm, no third-party binaries — the Node that ships inside Premiere is part of
  the host platform, exactly like CEF itself.
- **Context:** The panel's core job is rendering web documents inside Premiere. A standalone engine could be bundled (CEF offscreen, WebView2 via node module, Electron-style npm packages), or the host's own runtime could be used.
- **Decision:** Use the CEP runtime's embedded Chromium (CEF) as-is. The extension is plain HTML/CSS/JS loaded from disk: an `<iframe>` for the remote document, `window.cep` / CSInterface for the few CEP APIs needed. **No Node.js integration** (`--enable-nodejs` deliberately absent), no bundler, no npm, no third-party binaries.
- **Rationale:**
  - CEF *is* already a minimal Chromium — shipping a second engine inside an extension would multiply size, break signature rules for ZXP distribution, and add a maintenance surface (native binaries per host/OS) for zero benefit.
  - Chromium 76–99 (CEP 10–12) fully covers Google Docs / Yandex Docs public rendering.
  - Killing Node eliminates the CEP 11/12 Node-version migration failures documented in the cookbook ("require is not a function" etc.).
- **Consequences:**
  - (+) ~40 KB of first-party code; nothing to build; the same source loads across PPRO 14.4–25.x.
  - (+) ZXP signing stays simple — no native code.
  - (−) The engine is whatever the host ships; we cannot upgrade it (see ADR-0002 for the embed-policy consequences, and SPEC §5 for the ES2017/Chromium-76 JS baseline).
