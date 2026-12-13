# Contributing — Docs Viewer

Thanks for considering a contribution. This is a small, focused panel —
the fastest way to get a PR merged is to keep it that way.

## Code of conduct

Be civil. See [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).

## Development setup

Requirements: Windows 10/11, Premiere Pro 14.4+ (CEP 10–12), PowerShell 5.1.

```powershell
# install (debug mode) and restart Premiere
powershell -ExecutionPolicy Bypass -File scripts\install.ps1

# inspect the live panel in desktop Chrome while Premiere is running
# http://localhost:8098
```

There is **no build step**. Edit the files in `com.docsviewer/`, re-run
`scripts\install.ps1` (it overwrites), restart the panel. A dev browser
(open `com.docsviewer/index.html` directly) works for UI work; title
resolution and the real reading-view export require Premiere's embedded
Node (`cep_node`) and fall back to a demo document outside CEP.

## Ground rules

- **No bundler, no npm, no frameworks.** The extension is plain
  HTML/CSS/JS loaded from disk. Do not add a `package.json` to the runtime.
- **JS baseline is Chromium 74 / ES2017** (CEP 10, the oldest supported
  host). No optional chaining (`?.`), no nullish coalescing (`??`).
- **Do not modify `js/CSInterface.js`.** It is Adobe's file, vendored
  unmodified (see NOTICE).
- **Keep the read-only prime rule.** The panel must never load an editable
  Google Docs URL. `parseGoogleDoc()` is the single URL gate.
- **Keep Node out of the remote page.** `--enable-nodejs` is separate-context
  only (`cep_node`); the viewer iframe keeps `disable-nodejs`.

## Architectural changes

If a PR changes *how* the panel works (embedding model, URL policy, reader
sandbox, distribution), add an ADR under `docs/adr/` following the existing
numbering and format (Context / Decision / Rationale / Consequences), and
link it from the affected docs. Cosmetic and bug-fix PRs do not need an ADR.

## Testing

Final verification is manual, inside Premiere. Before opening a PR, walk
[docs/TESTING.md](docs/TESTING.md) — at minimum §0–§3 (install, URL
pipeline, titles, read-only rule) plus any section your change touches.
Paste the result in the PR description: what you ran, what passed, what you
skipped and why.

## Commit messages

History follows Conventional Commits in spirit:

```
feat(reader): add line-spacing control to the Aa popover
fix: empty-state detection for cross-origin frames
docs: display name 'Docs Viewer' in Premiere menu
chore: exclude agent session state from repository
```

## Pull requests

Use the PR template. Keep the diff focused; do not mix a feature with a
reformat of unrelated files. Screenshots or a short capture help a lot for
UI changes.

## Reporting bugs / proposing features

Use the issue templates. For security issues, follow
[SECURITY.md](SECURITY.md) — do not open a public issue.
