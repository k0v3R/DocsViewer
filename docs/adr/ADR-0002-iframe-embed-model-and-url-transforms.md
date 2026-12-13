# ADR-0002: iframe embed model with Google Docs `/preview` transformation

- **Status:** Accepted (2026-12-01) · Amended by [ADR-0006](ADR-0006-google-docs-only-and-readonly.md) — the query is no longer preserved wholesale (only `resourcekey` survives the `/preview` rewrite) and every non-Google-Docs host is rejected. Yandex Docs references in this ADR and in ADR-0001/0005 predate the Google-only scope — see ADR-0006.
- **Context:** The document must render inside the panel *while our toolbar
  (address, zoom, recents) stays visible*, and the panel offers no login flows.
  Google Docs regular `/edit` URLs send `X-Frame-Options: SAMEORIGIN` and since
  CEP 11.1 CEF enforces frame policies strictly, so naive embedding of a pasted
  Google Docs link fails. An alternative pattern (Adobe's own `Redirect`
  sample) navigates the panel page itself to the remote URL — embedding always
  works, but the toolbar disappears, taking zoom/recents/navigation with it.
- **Decision:** The document loads in an **`<iframe>`**; the toolbar lives in
  the parent page. Pasted Google Docs links of the shape
  `/{document|spreadsheets|presentation|drawings}/d/<id>/{edit|view|copy}` are
  **rewritten to `/preview`** before loading (query, incl. `resourcekey`,
  preserved). Everything else passes through unchanged. The manifest carries
  Adobe's documented cross-site-iframe CEFCommandLine workarounds:
  `--disable-features=SameSiteByDefaultCookies,CookiesWithoutSameSiteMustBeSecure,NetworkService`
  and `--disable-site-isolation-trials`.
- **Rationale:**
  - `/preview` is Google's supported read-only embed form for link-shared
    docs — matches the product goal (viewing, not editing).
  - Keeping the parent page is the only way to satisfy the hard requirement of
    in-panel zoom (ADR-0003 depends on scaling the iframe from outside).
  - The workarounds address Adobe-documented CEP 11 pain for exactly this
    layout: SameSite=Lax defaults breaking framed cookies, and site-isolation
    breaking iframe UI events inside panels.
  - *Validation (v0.1.0, desktop Chromium):* `docs.google.com/…/preview`
    renders inside the iframe — Google's own response (its "file not found"
    page for a made-up id) framed fine, proving the headers permit embedding;
    the `/edit` → `/preview` rewrite preserved the query string. Live checks
    inside Premiere remain in [TESTING.md](../TESTING.md).
- **Consequences:**
  - (+) Toolbar and zoom always available; one consistent UX for every site.
  - (+) Read-only preview mode also prevents accidental edits to source docs.
  - (−) Embeddability is decided by the remote site's headers; we cannot fix
    sites that refuse framing (out of the panel's control, by design). Fallback
    is the **Open in browser** button; detection is impossible cross-origin,
    so the empty state carries a permanent hint.
  - (−) No login inside the panel: Google's auth pages refuse framing anyway;
    public sharing is the supported access model.
  - (−) Yandex Docs framing is not documented; verified empirically
    ([TESTING §1](../TESTING.md)) and handled by the same fallback if refused.
