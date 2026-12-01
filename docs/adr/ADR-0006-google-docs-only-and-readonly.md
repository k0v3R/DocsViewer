# ADR-0006: Google-Docs-only scope, read-only prime rule, titles via embedded Node

- **Status:** Accepted (2026-12-01) · Supersedes [ADR-0005](ADR-0005-open-host-policy.md) · Amended by [ADR-0008](ADR-0008-reader-mode.md) (reading view adds one optional export GET)
- **Context:** Development will concentrate on functionality specific to Google
  Docs, so a generic web viewer is the wrong shape. Additionally, the requested
  UX needs **document titles**: after opening, the address field becomes the
  document name (with a close ×), and the start page lists recent documents by
  name. The cross-origin viewer iframe hides its `<title>` completely
  (same-origin policy, strictly enforced since CEP 11.1), so no in-frame read
  can ever produce a name. The alternatives considered: Google Drive API with
  a free API key (5-minute one-time cloud-console setup, structured data), or
  parsing the `/preview` HTML with Premiere's **embedded Node runtime**. The
  user chose Node: zero setup — CEP 12 embeds Node 17.7.1 inside Premiere
  itself; `--enable-nodejs` merely activates it. Nothing is installed.
- **Decision:**
  1. **Scope:** only `docs.google.com` links of the four doc types
     (document, spreadsheets, presentation, drawings) are accepted; any other
     host or scheme is rejected with an inline notice.
  2. **Prime rule — read-only:** every accepted link is rewritten to its
     canonical `https://docs.google.com/<type>/d/<id>/preview` form (only the
     `resourcekey` query parameter survives). The panel therefore *cannot*
     open an editable URL — view-only is enforced by construction, not by
     policy.
  3. **Titles:** one unauthenticated `https.get` of the `/preview` page per
     opened document (≤ 256 KB, 8 s timeout, up to 3 redirects), `<title>`
      extracted and stripped of the ` - Google …` suffix; fallback title
     `Untitled document`. Node is exposed to the panel as `cep_node`
     (`--enable-nodejs`, separate context — never a bare global `require`, no
     mixed context), and the viewer iframe carries the `disable-nodejs`
     attribute so the remote Google page can never reach Node.
- **Rationale:**
  - A whitelist matches the product's actual direction; per ADR-0005 the
    generic path was cheap, but the product is now explicitly a Google Docs
    reader, and a focused rejection message beats a silent embed failure.
  - Preview-only rewriting was already the load path (ADR-0002); stating it as
    the prime rule just makes the existing, enforced behavior contractual.
  - Node over Drive API: no credentials to create/store/leak; scraping the
    well-known `<title>` is a small surface. The trade-off (markup may change,
    Node enabled) is recorded here consciously.
- **Consequences:**
  - (+) A crisp product boundary and a rejection notice users can act on.
  - (+) Real file names in the title bar and on the start page; pins operate
    on documents, not URLs.
  - (−) Node is now part of the extension's contract (ADR-0001 amended);
    title parsing depends on Google's page markup.
  - (−) Unauthenticated fetch works only for link-shared ("anyone with the
    link") documents — already the panel's access model.
  - (−) Titles unavailable outside CEP (dev-browser testing shows the
    fallback; the run-inside-Premiere check lives in TESTING.md).
