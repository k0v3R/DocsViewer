# Installation & Packaging — Docs Viewer

## 1. Requirements

- Windows 10/11
- Adobe Premiere Pro 2020 (14.4) or newer (CEP 10–12)
- PowerShell 5.1 (built into Windows; no admin rights needed)
- For ZXP signing only: Adobe `ZXPSignCmd` — downloaded automatically on the
  first build (see §4)

## 2. Quick install (recommended for personal use)

Run from the repository root:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\install.ps1
```

What it does:

1. Removes pre-rename copies of the panel (`CepWebBrowser`, `DocsViewer`),
   if present.
2. Replaces `%APPDATA%\Adobe\CEP\extensions\com.docsviewer` with a fresh copy
   of the extension (`CSXS/`, `index.html`, `css/`, `js/`, `.debug`) — the
   folder is named after the extension ID, per CEP convention; a previous
   copy is removed first, so no stale files linger.
3. Sets `PlayerDebugMode = "1"` (string) under
   `HKEY_CURRENT_USER\Software\Adobe\CSXS.9` … `CSXS.14`, which allows
   unsigned extensions to load.

Then **restart Premiere Pro** and open the panel:
**Window → Extensions → Docs Viewer**.

To re-install after pulling changes, just run the script again — it
overwrites. To remove the panel:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\uninstall.ps1
```

(removes the copied folder; leaves `PlayerDebugMode` registry values alone
because other personal extensions may rely on them — manual removal shown in
§3.2).

## 3. Manual steps (reference)

### 3.1 Copy the extension

Any of these locations works; the per-user one needs no admin rights:

```
%APPDATA%\Adobe\CEP\extensions\com.docsviewer\    (per-user, recommended)
C:\Program Files (x86)\Common Files\Adobe\CEP\extensions\com.docsviewer\   (all users)
```

Copy `CSXS/`, `index.html`, `css/`, `js/`, `.debug` from `com.docsviewer/`
into that folder (nothing to skip — since 0.3.1 the ZXP build signs a
`%TEMP%` staging copy, so the signer's `META-INF/` and `mimetype` leftovers
never appear in the repository).

### 3.2 Enable debug mode (unsigned extensions)

`regedit` → for each version your Premiere uses:

```
HKEY_CURRENT_USER\Software\Adobe\CSXS.10   (PPRO 14.4 / 2020)
HKEY_CURRENT_USER\Software\Adobe\CSXS.11   (PPRO 15.x / 2021–22)
HKEY_CURRENT_USER\Software\Adobe\CSXS.12   (PPRO 23+ / current)
```

New → **String Value** → name `PlayerDebugMode`, value `1`.
macOS equivalent (for reference):
`defaults write com.adobe.CSXS.12 PlayerDebugMode 1`.

Which CSXS version matches your Premiere: check `%APPDATA%\Adobe\CEP\` logs
(`CEP*-PPRO.log`) or simply set all of them — it is harmless.

## 4. ZXP packaging (distribution without debug mode)

A `.zxp` is a signed ZIP that installs via the Extensions system, so target
machines do **not** need `PlayerDebugMode`.

### 4.1 Build

```powershell
powershell -ExecutionPolicy Bypass -File scripts\build-zxp.ps1
```

The script:

1. Downloads Adobe `ZXPSignCmd` (4.1.103, win64) to `%TEMP%` on the first run
   and **verifies its pinned SHA-256** before the binary is ever executed
   (an already-cached copy is re-verified too).
2. Creates a self-signed certificate once (`%TEMP%\dv-signing.p12`,
   password `docsviewer-2026` by default).
3. Signs a staging copy of `com.docsviewer/` — `.debug` excluded (the
   remote-debug port mapping never ships), `LICENSE` and `NOTICE` included
   (the license text travels with the package) — into
   `dist\DocsViewer-<version>.zxp`, validates `-Version` against the
   manifest, verifies the signature with `-verify`, and removes the
   staging folder on every outcome; a signing or verification failure
   fails the build.

The default certificate password is a build convenience for a **personal
self-signed** cert (it is in the public repository). A self-signed cert is
not a user-data secret; it only signs the package.

Note: since 0.3.1 signing happens in a `%TEMP%` staging copy, so the
`mimetype` and `META-INF/` the signer writes never touch the repository. No
`-tsa` timestamp is applied: ZXPSignCmd 4.1.103 aborts signing when the
timestamp step fails, and a self-signed personal cert does not need one.

### 4.2 Install the ZXP

Options on a target machine:
- **ExManCmd** (Adobe Extension Manager command line, bundled with CEP
  development): `ExManCmd.exe /install dist\DocsViewer-<version>.zxp`
- Any third-party ZXP installer (e.g. Anastasiy's Extension Manager)
- Manual: a `.zxp` is a ZIP — for personal debug installs §2 is simpler.

### 4.3 A note on trust

Self-signed certificates trigger an "unverified publisher" warning on other
people's machines. For public distribution you would buy a code-signing
certificate and re-run the same script — nothing else changes.

## 5. Troubleshooting

| Symptom | Fix |
|---|---|
| Panel not in Window → Extensions | Restart PPRO after install; check the folder was copied to the right `extensions\` dir; check `PlayerDebugMode` under the CSXS version your PPRO uses |
| Panel shows blank/white | Open `http://localhost:8098` in Chrome (`.debug` port) and check the console |
| Document area blank with "refused to connect" | The site blocks embedding (see SPEC §4) — use **Open in browser**; for Google Docs make sure the link is `/preview` (automatic) and the doc is link-shared |
| Panel looks wrong after theme change | Reopen the panel; theme is applied on load |

## 6. Debug mode

`PlayerDebugMode` does two things, both standard for CEP development:
allows **unsigned** extensions to load, and activates the `.debug` file so the
panel can be inspected from a desktop Chrome via `http://localhost:8098`
(DevTools work on the panel exactly as on a normal page). Port 8098 was
chosen to avoid the common 8088 used by other CEP development panels.
