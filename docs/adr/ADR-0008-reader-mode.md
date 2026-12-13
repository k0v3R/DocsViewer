# ADR-0008: Reading view — the document export re-rendered with our own CSS

- **Status:** Accepted (2026-12-01) · Amends the read-only model of [ADR-0006](ADR-0006-google-docs-only-and-readonly.md) with a second, optional network read
- **Context:** The Google `/preview` page renders in a **cross-origin iframe**, so
  its CSS cannot be injected or overridden (`syncViewMode`, ARCHITECTURE §3).
  The product need is a comfortable reading mode: the panel's own colors,
  adjustable font size and font family, with the document's original text
  formatting (bold, italic, strikethrough, headings, lists, tables, images)
  intact — and without ever editing the original document.
  A link-shared document's **HTML export**
  (`…/export?format=html`) is readable without auth and contains the full,
  class-styled body — verified against a link-shared test document.
- **Decision:**
  1. **Reading view for Documents only.** Spreadsheets, presentations and
     drawings keep the Google preview; the reader button is disabled for them.
  2. **Fetch once per open through the embedded Node runtime** — the same
     no-cookie GET used for titles, now shared as `httpsGetText()` (≤ 3
     redirects, 4 MB cap, 15 s timeout). This is the **only** additional
     network operation; the export is a snapshot, re-fetched by Reload.
  3. **Render into the existing `#view` frame as `srcdoc`** with
     `sandbox="allow-same-origin"` (deliberately **no** `allow-scripts`) and the
     existing `disable-nodejs`. The parent can style the same-origin reader
     document, while the remote content can never execute code. Scripts,
     event handlers and `javascript:` URLs are additionally stripped by a
     sanitizer (defence in depth).
  4. **Preserve formatting, override only the look.** The export's `<style>`
     blocks (its class rules for bold/italic/strikethrough/alignment) are kept;
     our stylesheet overrides `color`, `font-family`, the line spacing, the
     **font size** and the background on `html, body`. The size is **one
     global value**: `font-size: var(--rd-size) !important` on every
     element, so the chosen size applies to the whole text uniformly —
     document fragments with their own sizes are normalized too (no
     per-element scaling, no leftover odd sizes). Line spacing is the same
     kind of global value (`--rd-line`), adjustable in the Aa popover.
  5. **Appearance model**: presets **Dark** (default), **Light**, **Sepia**;
     **Serif** (Georgia, default) / **Sans** / **Mono** (Consolas); font size
     10–32 px (default 12, `A−` / label / `A+` in the Aa popover); line
     spacing 1–3 in 0.25 steps (default 1.5).
     The export's own page geometry and paragraph spacing are **ignored**: our
     stylesheet zeroes `html/body` margins with `!important`, cancels the
     export's fixed page width (`max-width: none` — the body class caps the
     page at 451.4 pt, which used to freeze the right margin on wide panels),
     gives the body **7 % side and 5 % top/bottom padding** — the only page
     inset — sets **`line-height: var(--rd-line)` everywhere** (default
     **1.5**, adjustable 1–3 in 0.25 steps from the Aa popover) and replaces
     the document's paragraph spacing with a **1.5 em gap between top-level
     blocks** (horizontal list indents kept). Text **color is overridden
     only on Dark and Sepia**; the Light preset keeps the document's own
     colors. **Google Docs comments are not
     document content**: the sanitizer drops the in-text `[a]` superscript
     markers and the comment blocks appended at the end of the export. The
     reader document's scrollbar is styled like Premiere's (10 px, **square**
     flat theme-aware thumb, no arrow buttons). **Reading view is the default mode for documents.**
     Persisted under `docsviewer.appearance`; the reading view always starts
     at 100 % zoom, and the preview's zoom is restored when leaving it.
     (An initial **Panel** preset that mirrored the host colors live was
     replaced by the fixed Dark default — one less concept, and the reading
     surface stays stable across host theme edits.)
  6. **Failure is non-destructive**: if the export is forbidden (downloads
     disabled by the owner), times out or is malformed, the panel shows a
     notice and loads the normal Google preview.
  7. Outside CEP (design browser, no `cep_node`) a built-in demo document is
     rendered so the reader UI can be exercised without Premiere.
- **Rationale:** This is the only way to genuinely override typography of a
  third-party cross-origin page without proxying or disabling web security.
  Keeping the export's class CSS preserves the author's intent while a small
  override layer provides the reading experience; the sandbox makes the
  untrusted content inert even though it is same-origin for styling.
- **Consequences:**
  - (+) True control of background, font size and font family; formatting
    preserved; documents remain read-only by construction (an export is a
    copy — there is no edit path).
  - (+) No security regression: scripts are disabled inside the reader frame
    and links leave the panel through the existing external-browser path.
  - (−) Documents only; spreadsheets/presentations/drawings keep the preview.
  - (−) The reading view shows a **snapshot** (Reload re-fetches); very large
    exports (> 4 MB) fall back to the preview.
  - (−) A second unauthenticated GET per document when the reading view is
    enabled — documented in SPEC §6.
