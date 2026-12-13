# Releasing — Docs Viewer

The checklist for cutting a release. Docs Viewer keeps no release
branches: a release is a commit on `main` (with every version spot in
sync), a `vX.Y.Z` tag, and a GitHub Release carrying the built `.zxp`.

## 1. Prepare

- [ ] Merge the release work into `CHANGELOG.md` under a new
      `## [X.Y.Z] - YYYY-MM-DD` heading (Keep a Changelog format).
- [ ] Keep the version spots in sync — CI enforces them:
      `com.docsviewer/CSXS/manifest.xml` (bundle + extension),
      `scripts/build-zxp.ps1` (`$Version` default),
      `com.docsviewer/js/main.js` (`CURRENT_VERSION`),
      `com.docsviewer/index.html` cache-busters (`?v=XYZ` — digits only),
      the README version badge, `docs/SPEC.md`.

## 2. Verify

```powershell
node --check com.docsviewer/js/main.js
```

CI repeats that plus the ES2017-baseline grep, the XML checks and the
version-sync check on every push.

- [ ] Manual pass inside Premiere: [TESTING.md](TESTING.md) §0–§3 and §7
      (install, URL pipeline, titles, read-only rule, reading view), plus
      any section the release touched.
- [ ] `docs/screenshots/` match the release UI — refresh them manually if
      the UI changed (there is no automated screenshot suite).

## 3. Build

```powershell
powershell -ExecutionPolicy Bypass -File scripts\build-zxp.ps1
```

Produces `dist\DocsViewer-<version>.zxp` (gitignored) from a `%TEMP%`
staging copy (`.debug` excluded, so the debug port never ships). The
script verifies the signature itself; for an extra check, unpack the
`.zxp` (it is a ZIP) and confirm the manifest carries the release
version.

## 4. Publish

- [ ] Commit the release (`docs/`, `CHANGELOG.md`, version spots,
      screenshots if intended), e.g. `chore: release X.Y.Z`.
- [ ] Tag: `git tag vX.Y.Z && git push origin main --tags`.
- [ ] GitHub Release: `gh release create vX.Y.Z dist\DocsViewer-X.Y.Z.zxp
      --title "X.Y.Z" --notes-file <notes>` with the notes taken from the
      matching CHANGELOG section.
- [ ] Optional: attach a SHA-256 checksum file next to the `.zxp`.

## 5. One-time repository settings

After the repository goes public:

- [ ] Description + topics (e.g. `premiere-pro`, `cep`, `google-docs`).
- [ ] **Private vulnerability reporting** enabled (Security → Advisories) —
      [SECURITY.md](../SECURITY.md) points reporters there.
- [ ] Social preview image (Repo settings → Social preview —
      `.github/assets/social-preview.png`).
- [ ] Issues enabled (the templates live in `.github/ISSUE_TEMPLATE/`).
