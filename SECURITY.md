# Security Policy — Docs Viewer

## Reporting a vulnerability

Please do **not** open a public GitHub issue for a security problem.

Use GitHub's private vulnerability reporting on this repository
(**Security → Report a vulnerability** at
[github.com/k0v3R/DocsViewer](https://github.com/k0v3R/DocsViewer/security/advisories/new)).
If that is unavailable, contact the maintainer [@k0v3R](https://github.com/k0v3R)
directly and include:

- a description of the issue and its impact;
- steps to reproduce (a public Google Docs link that demonstrates it is ideal);
- the Premiere Pro / CEP version you tested on.

You will get a response as soon as possible. Please allow time for a fix
before any public disclosure.

## Supported versions

| Version | Supported |
|---|---|
| 0.3.x   | yes |
| < 0.3   | no |

## What is in scope

Docs Viewer renders remote Google content inside a CEP panel. Security
issues that matter here include, among others:

- **URL-gate bypass** — a crafted input that makes the panel load something
  other than a canonical `docs.google.com/…/d/<id>/preview` URL
  (`parseGoogleDoc()` in `js/main.js`).
- **Node leak into the remote page** — the viewer iframe must never gain
  `cep_node` / `require` (`disable-nodejs`, separate Node context).
- **Reader sandbox escape** — script execution from the exported document
  (the frame is `sandbox="allow-same-origin"` *without* `allow-scripts`;
  the sanitizer is defense in depth, not the guarantee).
- **XSS in panel chrome** — document titles, notices or appearance state
  reaching the panel DOM unescaped.
- **Local state injection** — a hand-edited `docsviewer.docs` store causing
  script execution or an unexpected load.

## What is not in scope

- Google's own cookies, tracking or account model in the `/preview` page —
  that is a normal browser request to Google, identical to opening the
  document in Chrome.
- Vulnerabilities in Adobe Premiere Pro, CEP, Chromium or Node themselves —
  report those to Adobe.
- Documents that require login (out of scope by design).
- Social engineering of the user into opening a malicious *document* (the
  panel never executes document scripts; content is text/media only).

## Design notes for reviewers

The load path is deliberately narrow:

1. Only `docs.google.com` hosts with `/document|spreadsheets|presentation|drawings/d/<id>`.
2. Every accepted URL is rewritten to `…/preview` (only `resourcekey` survives).
3. Titles and the optional HTML export are unauthenticated GETs via
   `cep_node` (`httpsGetText`): byte cap, timeout, redirect cap
   (docs.google.com targets only), no cookies.
4. The reader renders into `srcdoc` with `sandbox="allow-same-origin"`,
   `disable-nodejs`, and a sanitizer that drops `<script>`, `<noscript>`,
   `<iframe>`, `<link>`, `<meta>`, `<base>`, `on*` handlers, `javascript:`
   URLs and Google comments.
5. `index.html` pins a **CSP** (`default-src 'none'`): scripts strictly
   `'self'`, no connections, no forms, frames limited to `about:` (the
   panel's own blank/srcdoc navigations) and `docs.google.com`; styles
   keep `'unsafe-inline'` only because the srcdoc reader inherits the
   policy and is built entirely from inline `<style>` blocks — the
   sandbox without `allow-scripts` remains the actual script guarantee.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and
[ADR-0006](docs/adr/ADR-0006-google-docs-only-and-readonly.md) /
[ADR-0008](docs/adr/ADR-0008-reader-mode.md).
