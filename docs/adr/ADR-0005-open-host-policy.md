# ADR-0005: Open host policy — any http(s) site, per-site transforms on demand

- **Status:** Superseded by [ADR-0006](ADR-0006-google-docs-only-and-readonly.md) (2026-12-01) — the product committed to a Google-Docs-only scope. Kept for the record: the reasoning below was sound while the panel was a generic viewer.
- ~~**Status:** Accepted (2026-12-01)~~
- **Context:** The panel exists to read Google Docs and Yandex Docs inside
  Premiere, which raises the question: should it *restrict* supported links to
  those doc hosts (a whitelist), adding other sites only when needed?
- **Decision:** **No whitelist.** The URL pipeline accepts any `http:`/`https:`
  link (scheme whitelist only — SPEC §3.1). Per-site URL transformations are
  added only when a site needs one to be frameable; today that is Google Docs
  (`/edit` → `/preview`, ADR-0002). Everything else loads unchanged, and sites
  that refuse framing are covered by the existing honest-fallback path (CEF's
  refusal notice + **Open in browser**).
- **Rationale:**
  - A whitelist would *add* code (a rejection path) while *removing* currently
    working behavior — the viewer already renders any frameable site correctly,
    including sites useful for editing workflows (wiki pages, task trackers,
    shared notes beyond the two doc suites).
  - The panel's failure mode for unsupported sites already degrades honestly:
    we cannot detect framing refusals cross-origin anyway (ADR-0002), so a
    whitelist could only pre-empt a message the panel cannot reliably produce
    for arbitrary sites.
  - Generality costs nothing at runtime and nothing in the UI; on-demand
    transforms are additive and localized to `transformUrl()`.
  - This is a personal tool: there is no abuse surface beyond ordinary
    browsing from the same machine.
- **Consequences:**
  - (+) New doc hosts that allow embedding work with zero changes; "supported
    by demand" reduces to "add a transform when a site needs one".
  - (+) Consistent UX: one behavior for every URL.
  - (−) Sites that block framing show CEF's refusal instead of a tailored
    message (mitigated by the empty-state hint and the **Open in browser**
    button).
  - (−) The name "Docs Viewer" describes the primary use, not a hard boundary —
    the engine underneath is a minimal web viewer (accepted).
