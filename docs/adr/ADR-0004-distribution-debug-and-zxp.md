# ADR-0004: Distribution via debug install (primary) + ZXPSignCmd package (secondary)

- **Status:** Accepted (2026-12-01); revised the same day — switched to the
  EffectsFinder project's PowerShell build/install layout. **Amended in
  0.3.1:** signing now runs in a `%TEMP%` staging copy that excludes
  `.debug`, so the ZXP no longer contains the remote-debug port mapping —
  see the amendment in the Rationale.
- **Context:** The panel is a personal tool, but must be installable both on
  the author's machine (fast iteration) and on other machines without enabling
  debug mode there. CEP offers two mechanisms: unsigned extensions loaded with
  `PlayerDebugMode`, and signed `.zxp` packages verified by the host. The
  sibling EffectsFinder project already runs this exact split and its
  conventions should carry across projects.
- **Decision:** Ship **both** paths from the same source tree:
  1. `scripts/install.ps1` — copies the extension to the per-user
     `%APPDATA%\Adobe\CEP\extensions\com.docsviewer` and sets
     `PlayerDebugMode=1` (HKCU, CSXS 9–14). Primary day-to-day path;
     `-Uninstall` switch and a thin `scripts/uninstall.ps1` remove it.
  2. `scripts/build-zxp.ps1` — packs & signs a `dist/DocsViewer-<version>.zxp`
     with Adobe ZXPSignCmd (auto-downloaded to `%TEMP%` on first run) using a
     self-signed certificate cached in `%TEMP%\dv-signing.p12`. For machines
     where debug mode is not an option.
  The extension folder itself is named **`com.docsviewer`** — after the
  extension ID, the CEP naming convention EffectsFinder follows
  (`com.effectsfinder`) — and the same name is used for the installed copy.
  The `.debug` file (remote-debug port mapping, PPRO → 8098) ships with the
  debug-install path — it is inert unless debug mode is on, and since 0.3.1
  it is excluded from the ZXP.
- **Rationale:**
  - `PlayerDebugMode` under HKCU needs no admin rights and no certificate, and
    the CEP 11/12 cookbook documents it as the standard way to load personal
    unsigned panels; `.debug`-based DevTools inspection rides on the same flag.
  - A self-signed `.zxp` installs through the normal extension flow while
    keeping the repo free of secrets and binaries (the cert and ZXPSignCmd
    live in `%TEMP%`, never in git).
  - Signing happens in a `%TEMP%` staging copy (since 0.3.1; originally it
    signed straight from `com.docsviewer/`):
    ZXPSignCmd's signature-verification step (`-verify`) guards the result;
    the `mimetype`/`META-INF` files it writes land in the staging copy, never
    in the repository, and `.debug` is left out of the package.
  - No `-tsa` timestamp: with ZXPSignCmd 4.1.103 the timestamp step aborts the
    whole signing, and a short-lived personal cert does not need one.
- **Consequences:**
  - (+) One source tree, two audiences; no secrets or binaries in git; one
    layout across our CEP projects.
  - (−) Debug mode also relaxes signature checks for *other* extensions on the
    development machine — an accepted trade-off for a personal workstation,
    which is why the ZXP path exists for anyone else.
  - (−) Self-signed ZXP shows an unverified-publisher warning on third-party
    machines (expected; a real certificate is a drop-in upgrade).
