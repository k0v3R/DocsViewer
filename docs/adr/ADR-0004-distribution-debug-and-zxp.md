# ADR-0004: Distribution via debug install (primary) + ZXPSignCMD package (secondary)

- **Status:** Accepted (2026-12-01)
- **Context:** The panel is a personal tool, but must be installable both on
  the author's machine (fast iteration) and on other machines without enabling
  debug mode there. CEP offers two mechanisms: unsigned extensions loaded with
  `PlayerDebugMode`, and signed `.zxp` packages verified by the host.
- **Decision:** Ship **both** paths from the same source tree:
  1. `tools/install.bat` — robocopy the extension to the per-user
     `%APPDATA%\Adobe\CEP\extensions\CepWebBrowser` and set
     `PlayerDebugMode=1` (HKCU, CSXS 9–12). Primary day-to-day path.
  2. `tools/build-zxp.bat` — pack & sign a `dist/CepWebBrowser.zxp` with Adobe's
     ZXPSignCMD using a locally generated self-signed certificate
     (`cert/cewbr.p12`, git-ignored). For machines where debug mode is not an
     option.
  The `.debug` file (remote-debug port mapping) ships with both — it is inert
  unless debug mode is on.
- **Rationale:**
  - `PlayerDebugMode` under HKCU needs no admin rights and no certificate, and
    the CEP 11/12 cookbook documents it as the standard way to load personal
    unsigned panels; `.debug`-based DevTools inspection rides on the same flag.
  - A self-signed `.zxp` installs through the normal extension flow while
    keeping the repo free of secrets and binaries (cert + ZXPSignCMD are
    git-ignored).
  - Swapping the self-signed certificate for a purchased code-signing one later
    changes nothing in the build script — only trust prompts disappear.
- **Consequences:**
  - (+) One source tree, two audiences; no secrets or binaries in git.
  - (−) Debug mode also relaxes signature checks for *other* extensions on the
    development machine — an accepted trade-off for a personal workstation,
    which is why the ZXP path exists for anyone else.
  - (−) Self-signed ZXP shows an unverified-publisher warning on third-party
    machines (expected; a real certificate is a drop-in upgrade).
